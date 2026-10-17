import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Animated, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import DraggableFlatList from 'react-native-draggable-flatlist';
import { getScript, updateScriptBlocks } from '../db/scripts';
import { addSceneToTrash, removeSceneRange, sceneRange } from '../db/scenes';
import { useScript, useScripts } from '../hooks/useScripts';
import { parseBlocks, ELEMENTS } from '../models/screenplay';
import { ConfirmDialog } from './ConfirmDialog';
import { radius, spacing, shadow } from '../theme/colors';
import { KeyboardAvoidingView, useWindowDimensions } from 'react-native-keyboard-controller';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;
const EDGE_AUTOSCROLL = 44;

// ---------------------------------------------------------------------------
// Live drag position — shared with every row via useSyncExternalStore so scene
// numbers update in real time without re-rendering the list container.
// ---------------------------------------------------------------------------

let dragState = { start: null, index: null };
const dragListeners = new Set();
function subscribeDrag(cb) {
  dragListeners.add(cb);
  return () => dragListeners.delete(cb);
}
function getDragSnapshot() { return dragState; }
function updateDragState(start, index) {
  dragState = { start, index };
  dragListeners.forEach((l) => l());
}

function computeNum(index, isActive, state) {
  const i = Number.isFinite(index) ? index : 0;
  if (state.start != null && state.index != null) {
    if (isActive) return state.index + 1;
    if (state.index > state.start && i > state.start && i <= state.index) return i;
    if (state.index < state.start && i >= state.index && i < state.start) return i + 2;
  }
  return i + 1;
}

// ---------------------------------------------------------------------------
// Screenplay helpers
// ---------------------------------------------------------------------------

function groupSceneRanges(content) {
  const leading = [];
  const groups = new Map();
  let current = null;
  for (const b of content) {
    if (b.type === ELEMENTS.SCENE_HEADING && b.text.trim()) {
      current = [b];
      groups.set(b.id, current);
    } else if (current) {
      current.push(b);
    } else {
      leading.push(b);
    }
  }
  return { leading, groups };
}

function applySceneOrder(content, orderedHeadingIds) {
  const { leading, groups } = groupSceneRanges(content);
  const out = [...leading];
  for (const id of orderedHeadingIds) {
    const group = groups.get(id);
    if (group) out.push(...group);
  }
  if (out.length !== content.length) {
    const placed = new Set(out);
    for (const b of content) if (!placed.has(b)) out.push(b);
  }
  return out;
}

function sameBlockOrder(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i]?.id !== b[i]?.id) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------

export function SceneNavigator({ scriptId }) {
  if (!scriptId) return <ScriptPicker />;
  return <SceneList scriptId={String(scriptId)} />;
}

// ---------------------------------------------------------------------------
// ScriptPicker
// ---------------------------------------------------------------------------

function ScriptPicker() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { scripts, loading } = useScripts();
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Scene Breakdown</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>
      <FlatList
        data={scripts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          loading ? null : (
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons name="film-outline" size={26} color={colors.inkMuted} />
              </View>
              <Text style={styles.emptyTitle}>No screenplays</Text>
              <Text style={styles.emptyMessage}>Create a screenplay to see its scene list.</Text>
            </View>
          )
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
            onPress={() => router.push(`/router/${item.id}`)}
          >
            <View style={styles.cardIcon}>
              <Ionicons name="document-text-outline" size={20} color={colors.accentDeep} />
            </View>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.title || 'Untitled'}
            </Text>
            <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} />
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// SceneList
// ---------------------------------------------------------------------------

function SceneList({ scriptId }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const { script, loading, reload } = useScript(scriptId);

  const [optimisticBlocks, setOptimisticBlocks] = useState(null);

  const blocks = useMemo(() => {
    const loaded = script ? parseBlocks(script.content) : [];
    if (optimisticBlocks && !sameBlockOrder(loaded, optimisticBlocks)) return optimisticBlocks;
    return loaded;
  }, [script, optimisticBlocks]);

  const scenes = useMemo(
    () =>
      blocks
        .filter((b) => b.type === ELEMENTS.SCENE_HEADING && b.text.trim())
        .map((b) => ({ b })),
    [blocks]
  );

  const contentRef = useRef([]);
  useEffect(() => {
    contentRef.current = blocks;
  }, [blocks]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        await reload();
        if (!cancelled) setOptimisticBlocks(null);
      })();
      return () => { cancelled = true; };
    }, [reload])
  );

  const [renameBlock, setRenameBlock] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);



  // -------------------------------------------------------------------------
  // Post-drop fade: list fades out while DraggableFlatList finishes its own
  // cleanup, then fades back in showing the new order. No elevation/shadow
  // means no gray outline can appear during the transition.
  // -------------------------------------------------------------------------

  const LIST_HIDE_FADE = 200;
  const LIST_SHOW_FADE = 260;

  const [listVeil] = useState(() => new Animated.Value(1));
  const listDepth = useRef(0);
  const listHiddenAt = useRef(0);
  const listTimer = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (listTimer.current) clearTimeout(listTimer.current);
    };
  }, []);

  const hideList = useCallback(() => {
    listDepth.current += 1;
    if (listDepth.current > 1) return;
    if (listTimer.current) { clearTimeout(listTimer.current); listTimer.current = null; }
    listHiddenAt.current = Date.now() + LIST_HIDE_FADE;
    listVeil.stopAnimation();
    Animated.timing(listVeil, { toValue: 0, duration: LIST_HIDE_FADE, useNativeDriver: true }).start();
  }, [listVeil]);

  const showList = useCallback(() => {
    listDepth.current = Math.max(0, listDepth.current - 1);
    if (listDepth.current > 0) return;
    const wait = Math.max(0, listHiddenAt.current - Date.now());
    listTimer.current = setTimeout(() => {
      listTimer.current = null;
      if (!mounted.current) return;
      Animated.timing(listVeil, { toValue: 1, duration: LIST_SHOW_FADE, useNativeDriver: true }).start();
    }, wait);
  }, [listVeil]);

  const handleDragBegin = useCallback((index) => {
    updateDragState(index, index);
  }, []);

  const handlePlaceholderChange = useCallback((index) => {
    updateDragState(dragState.start, index);
  }, []);

  const handleDragEnd = useCallback(
    ({ data, from, to }) => {
      updateDragState(null, null);
      if (from === to) return;

      const orderedHeadingIds = data.map((d) => d.b.id);
      const newBlocks = applySceneOrder(contentRef.current, orderedHeadingIds);
      if (newBlocks.length === 0) return;

      hideList();

      (async () => {
        try {
          const msUntilHidden = Math.max(0, listHiddenAt.current - Date.now());
          await new Promise((r) => setTimeout(r, msUntilHidden));
          contentRef.current = newBlocks;
          setOptimisticBlocks(newBlocks);
          await updateScriptBlocks(db, scriptId, newBlocks);
        } catch (e) {
          console.warn('scene reorder error', e);
        } finally {
          showList();
        }
      })();
    },
    [db, scriptId, hideList, showList]
  );

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const openScene = useCallback(
    (blockId) => router.push(`/editor/${scriptId}?scene=${blockId}`),
    [scriptId]
  );

  const openRename = useCallback((block, num) => {
    setRenameText(block.name || `Scene ${num}`);
    setRenameBlock(block);
  }, []);

  const openDelete = useCallback((block, num) => setDeleteTarget({ block, num }), []);

  const confirmDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    setDeleteTarget(null);
    setOptimisticBlocks(null);
    try {
      const current = await getScript(db, scriptId);
      const content = current ? current.content : contentRef.current;
      const r = sceneRange(content, target.block.id);
      if (!r) return;
      const group = content.slice(r.start, r.end);
      await addSceneToTrash(db, {
        scriptId,
        group,
        headingId: target.block.id,
        position: target.num - 1,
      });
      await updateScriptBlocks(db, scriptId, removeSceneRange(content, target.block.id));
      await reload();
    } catch (e) {
      console.warn('scene trash error', e);
    }
  };

  const saveRename = async () => {
    const block = renameBlock;
    const text = renameText.trim();
    if (!block || !text) return;
    try {
      const current = await getScript(db, scriptId);
      const content = current ? current.content : contentRef.current;
      const updated = content.map((b) => (b.id === block.id ? { ...b, name: text } : b));
      await updateScriptBlocks(db, scriptId, updated);
      await reload();
      setRenameBlock(null);
    } catch (e) {
      console.warn('rename error', e);
    }
  };

  const closeRename = useCallback(() => setRenameBlock(null), []);
  const closeDelete = useCallback(() => setDeleteTarget(null), []);

  // renderItem identity is stable — no state in deps that changes during drag.
  const renderItem = useCallback(
    ({ item, getIndex, drag, isActive }) => (
      <SceneRow
        scene={item}
        index={getIndex()}
        isActive={isActive}
        drag={drag}
        onOpenScene={openScene}
        onRename={openRename}
        onDelete={openDelete}
      />
    ),
    [openScene, openRename, openDelete]
  );

  // Stable identity so the placeholder is not remounted mid-drag.
  const renderPlaceholder = useCallback(
    () => <View style={styles.ghostPlaceholder} />,
    [styles]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>Scene Breakdown</Text>
          <Text style={styles.headerSub} numberOfLines={1}>
            {script?.title || (loading ? 'Loading…' : 'Untitled')}
          </Text>
        </View>
        <Pressable
          onPress={() => router.push(`/scene-trash?script=${scriptId}`)}
          hitSlop={8}
          style={({ pressed }) => [styles.headerBtn, pressed && styles.renameBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel="Deleted Scenes"
        >
          <Ionicons name="trash-outline" size={18} color={colors.inkMuted} />
        </Pressable>
      </View>

      <View style={styles.countWrap}>
        {scenes.length > 0 ? (
          <Text style={styles.countHint}>Long-press and drag a scene to move it.</Text>
        ) : null}
        <Text style={styles.countLabel}>{scenes.length} scene{scenes.length === 1 ? '' : 's'}</Text>
      </View>

      <Animated.View style={[styles.listArea, { opacity: listVeil }]} collapsable={false}>
        <DraggableFlatList
          data={scenes}
          keyExtractor={(item) => item.b.id}
          renderItem={renderItem}
          onDragBegin={handleDragBegin}
          onPlaceholderIndexChange={handlePlaceholderChange}
          onDragEnd={handleDragEnd}
          renderPlaceholder={renderPlaceholder}
          autoscrollThreshold={EDGE_AUTOSCROLL}
          autoscrollSpeed={150}
          contentContainerStyle={styles.list}
          containerStyle={styles.listWrap}
          dragItemOverflow={false}
          animationConfig={{ duration: 0, easing: (t) => t }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={styles.emptyIcon}>
                <Ionicons name="film-outline" size={26} color={colors.inkMuted} />
              </View>
              <Text style={styles.emptyTitle}>No scene headings yet</Text>
              <Text style={styles.emptyMessage}>
                Add Scene Heading elements to build a navigable scene list.
              </Text>
            </View>
          }
        />
      </Animated.View>

      <RenameDialog
        visible={renameBlock != null}
        value={renameText}
        onChangeText={setRenameText}
        sceneNumber={renameBlock ? scenes.findIndex(({ b }) => b.id === renameBlock.id) + 1 : 0}
        onCancel={closeRename}
        onSave={saveRename}
      />

      <ConfirmDialog
        visible={deleteTarget != null}
        title="Move scene to Trash?"
        message={`"${deleteTarget?.block?.name || `Scene ${deleteTarget?.num}`}" will be moved to Deleted Scenes. It can be restored for 10 days.`}
        icon="trash-outline"
        confirmLabel="Move to Trash"
        onCancel={closeDelete}
        onConfirm={confirmDelete}
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// SceneRow
// ---------------------------------------------------------------------------

const SceneRow = memo(function SceneRow({
  scene,
  index,
  isActive,
  drag,
  onOpenScene,
  onRename,
  onDelete,
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const dragPos = useSyncExternalStore(subscribeDrag, getDragSnapshot);
  const num = computeNum(index, isActive, dragPos);
  return (
    <View style={styles.sceneRow}>
      <View style={[styles.scene, isActive && styles.sceneActive]}>
        {/* Main tap area — opens editor */}
        <Pressable
          style={styles.sceneTap}
          onPress={() => !isActive && onOpenScene(scene.b.id)}
          onLongPress={drag}
          delayLongPress={250}
          disabled={isActive}
          accessibilityRole="button"
          accessibilityLabel={`Open scene ${num}`}
        >
          <View style={styles.sceneNum}>
            <Text style={styles.sceneNumText}>{num}</Text>
          </View>
          <View style={styles.sceneBody}>
            <Text style={styles.sceneTitle} numberOfLines={1}>
              {scene.b.name || `Scene ${num}`}
            </Text>
            <Text style={styles.sceneText} numberOfLines={2}>
              {scene.b.text}
            </Text>
          </View>
        </Pressable>
        <Pressable
          onPress={() => onRename(scene.b, num)}
          hitSlop={8}
          style={({ pressed }) => [styles.renameBtn, pressed && styles.renameBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel={`Rename scene ${num}`}
        >
          <Ionicons name="pencil" size={16} color={colors.inkMuted} />
        </Pressable>
        {/* Delete */}
        <Pressable
          onPress={() => onDelete(scene.b, num)}
          hitSlop={8}
          style={({ pressed }) => [styles.deleteBtn, pressed && styles.deleteBtnPressed]}
          accessibilityRole="button"
          accessibilityLabel={`Delete scene ${num}`}
        >
          <Ionicons name="trash-outline" size={16} color={colors.danger} />
        </Pressable>
      </View>
    </View>
  );
});

// ---------------------------------------------------------------------------
// RenameDialog
// ---------------------------------------------------------------------------

function RenameDialog({ visible, value, sceneNumber, onChangeText, onCancel, onSave }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [mounted, setMounted] = useState(false);
  // The dialog stays its own size, so the keyboard only lifts the card by the
  // amount it is actually covered. The offset cancels the KAV's window height
  // against the measured backdrop, and `position` (not `padding`) is used so the
  // KAV frame never grows while typing — that keeps it from jittering.
  const { height: screenHeight } = useWindowDimensions();
  const [dialogH, setDialogH] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      fade.setValue(0);
      scale.setValue(0.92);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, fade, scale]);

  useEffect(() => {
    if (visible || !mounted) return;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.92, duration: 160, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, fade, scale]);

  const canSave = typeof value === 'string' && value.trim().length > 0;

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      {/* Full-screen scrim: a direct child of the Modal so it always fills the
          screen. The keyboard only moves the card, never shrinks the scrim. */}
      <Animated.View
        style={[styles.dialogBackdrop, { opacity: fade }]}
        onLayout={(e) => setDialogH(e.nativeEvent.layout.height)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        {/* Sits inside the scrim so only the card is lifted, stopping just above
            the keyboard, instead of the whole scrim being pushed toward the top. */}
        <KeyboardAvoidingView
          behavior="position"
          automaticOffset
          keyboardVerticalOffset={dialogH > 0 ? screenHeight - dialogH + spacing.sm : 0}
          pointerEvents="box-none"
          style={styles.keyboardArea}
          contentContainerStyle={styles.keyboardArea}
        >
          <Animated.View style={[styles.dialogCard, { transform: [{ scale }] }]}>
            <View style={styles.dialogIcon}>
              <Ionicons name="pencil" size={24} color={colors.accent} />
            </View>
            <Text style={styles.dialogTitle}>
              {sceneNumber > 0 ? `Rename Scene ${sceneNumber}` : 'Rename Scene'}
            </Text>
            <Text style={styles.dialogMessage}>Enter a custom name for this scene.</Text>
            <TextInput
              style={styles.dialogInput}
              value={value}
              onChangeText={onChangeText}
              autoFocus
              autoCorrect={false}
              placeholder="Scene name"
              placeholderTextColor={colors.editorMuted}
              selectionColor={colors.selection}
              returnKeyType="done"
              onSubmitEditing={() => canSave && onSave()}
            />
            <View style={styles.dialogActions}>
              <Pressable
                style={({ pressed }) => [styles.dialogBtn, styles.dialogCancelBtn, pressed && styles.dialogBtnPressed]}
                onPress={onCancel}
                accessibilityRole="button"
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.dialogBtn, styles.dialogSaveBtn, pressed && styles.dialogBtnPressed]}
                onPress={onSave}
                disabled={!canSave}
                accessibilityRole="button"
              >
                <Text style={styles.dialogSaveText}>Save</Text>
              </Pressable>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function useStyles() {
  return useThemedStyles((c) => ({
    safe: { flex: 1, backgroundColor: c.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.lg + 4,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    backBtn: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
    },
    headerTitleWrap: { flex: 1 },
    headerTitle: { fontSize: 18, fontWeight: '700', color: c.ink, letterSpacing: -0.3 },
    headerSub: { fontSize: 13, color: c.inkMuted, marginTop: 1 },
    headerBtn: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
    },
    countWrap: {
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    countHint: {
      flex: 1,
      fontSize: 12,
      color: c.inkMuted,
    },
    countLabel: {
      fontSize: 13,
      color: c.inkMuted,
    },
    list: {
      padding: spacing.md,
      paddingBottom: 48,
      maxWidth: CONTENT_MAX_WIDTH,
      width: '100%',
      alignSelf: 'center',
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      backgroundColor: c.surface,
      borderRadius: radius.md,
      padding: spacing.md,
      marginBottom: spacing.sm,
      ...shadow.card,
    },
    cardPressed: { backgroundColor: c.surfacePressed },
    cardIcon: {
      width: 38,
      height: 38,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: c.ink },
    listArea: { flex: 1 },
    listWrap: { flex: 1 },
    ghostPlaceholder: {
      flex: 1,
      marginHorizontal: spacing.md,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: c.accent,
      borderRadius: radius.md,
      backgroundColor: c.accentSoft,
    },
    sceneRow: {
      // Space lives inside the cell (padding, not margin) so the drag library's
      // measured cell size includes it — otherwise shifted rows move short and
      // overlap the row beside them.
      paddingBottom: spacing.sm,
    },
    scene: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: c.surface,
      borderRadius: radius.md,
      padding: spacing.md,
      borderWidth: 1,
      borderColor: c.line,
    },
    sceneActive: {
      borderColor: c.accent,
      backgroundColor: c.accentSoft,
    },
    sceneTap: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    sceneNum: {
      width: 30,
      height: 30,
      borderRadius: radius.pill,
      backgroundColor: c.accentDeep,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sceneNumText: { color: c.surface, fontWeight: '700', fontSize: 13 },
    sceneBody: { flex: 1 },
    sceneTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: c.inkMuted,
      marginBottom: 2,
    },
    sceneText: {
      fontFamily: 'CourierPrime-Bold',
      fontSize: 12,
      color: c.editorInk,
      textTransform: 'uppercase',
    },
    renameBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    renameBtnPressed: { backgroundColor: c.surfacePressed },
    deleteBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deleteBtnPressed: { backgroundColor: c.surfacePressed },
    empty: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: spacing.xl,
    },
    emptyIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    emptyTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: c.ink,
      textAlign: 'center',
      marginBottom: 4,
    },
    emptyMessage: {
      fontSize: 13,
      color: c.inkMuted,
      textAlign: 'center',
      lineHeight: 18,
    },
    keyboardArea: {
      alignSelf: 'stretch',
      alignItems: 'center',
    },
    dialogBackdrop: {
      flex: 1,
      backgroundColor: c.scrim,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    dialogCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: spacing.xl,
      alignItems: 'center',
      ...shadow.card,
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 12,
    },
    dialogIcon: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    dialogTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: c.ink,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    dialogMessage: {
      fontSize: 14,
      lineHeight: 20,
      color: c.inkMuted,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
    dialogInput: {
      width: '100%',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 12,
      fontSize: 15,
      color: c.ink,
      fontFamily: 'CourierPrime-Bold',
      marginBottom: spacing.lg,
    },
    dialogActions: {
      flexDirection: 'row',
      width: '100%',
      gap: spacing.sm,
    },
    dialogBtn: {
      flex: 1,
      alignItems: 'center',
      borderRadius: radius.md,
      paddingVertical: 12,
    },
    dialogBtnPressed: { opacity: 0.85 },
    dialogCancelBtn: { backgroundColor: c.surfaceMuted },
    dialogCancelText: { fontSize: 15, fontWeight: '600', color: c.ink },
    dialogSaveBtn: { backgroundColor: c.accent },
    dialogSaveText: { fontSize: 15, fontWeight: '700', color: c.surface },
  }));
}
