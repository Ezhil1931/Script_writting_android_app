import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Reanimated, {
  scrollTo,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { getScript, updateScriptBlocks } from '../db/scripts';
import { trashScene } from '../db/scenes';
import { useScript, useScripts } from '../hooks/useScripts';
import { getScriptFormat } from '../format/scriptFormats';
import { formatLook } from '../format/formatTheme';
import { AppHeader } from './AppHeader';
import { ConfirmDialog } from './ConfirmDialog';
import { SceneListSkeleton } from './SceneListSkeleton';
import { radius, spacing } from '../theme/colors';
import { KeyboardAvoidingView, useWindowDimensions } from 'react-native-keyboard-controller';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;
// Reorder list geometry. Rows have one fixed height, so where a row sits is
// plain arithmetic (slot x ROW_PITCH) and nothing has to be measured, which is
// what kept the rows from lining up after a drop.
const CARD_H = 72;
const ROW_GAP = spacing.sm;
const ROW_PITCH = CARD_H + ROW_GAP;
const LIST_PAD = spacing.md;
const EDGE_AUTOSCROLL = 70;
// Only the scene cards near the screen are mounted (a script with hundreds
// of scenes used to mount every card, each with its own gestures and
// animations). Cards are mounted in bands of ROW_BAND around the view, with
// ROW_BUFFER extra cards above and below.
const ROW_BAND = 10;
const ROW_BUFFER = 25;
const AUTOSCROLL_SPEED = 9;

// Per-script cache of the last list this screen built, kept for the whole app
// session. Reopening a script paints its previous scene list instantly while
// the full script is re-read in the background, instead of showing the shimmer
// and re-parsing a large script before anything appears.
const sceneCache = new Map();


// ---------------------------------------------------------------------------
// Screenplay helpers
// ---------------------------------------------------------------------------

function groupSceneRanges(content, headingKey) {
  const leading = [];
  const groups = new Map();
  let current = null;
  for (const b of content) {
    if (b.type === headingKey && b.text.trim()) {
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

function applySceneOrder(content, orderedHeadingIds, headingKey) {
  const { leading, groups } = groupSceneRanges(content, headingKey);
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
      <AppHeader title="Scene Breakdown" onBack={() => router.back()} />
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
  // This screen runs its own focus reload below, so the hook does not reload
  // too (the script used to be read and parsed twice on every open).
  const { script, loading, reload } = useScript(scriptId, { reloadOnFocus: false });
  // Seed from the cache so a reopening paints the previous list at once; the
  // fresh read below replaces it when it arrives.
  const [cachedScript] = useState(() => sceneCache.get(scriptId) ?? null);
  const viewScript = script ?? cachedScript;
  // Only a genuine first-ever open (no cache and nothing read yet) shows the
  // shimmer; later opens keep the cached list on screen.
  const firstLoad = loading && !viewScript;
  // Film/TV/AV/Stage break down by Scene Heading; Audio Drama by Section.
  const profile = getScriptFormat(viewScript?.format ?? 'film');
  const headingKey = profile.headingKey;
  const noun = profile.panel.headingLabel;
  const nounLower = noun.toLowerCase();
  // Number badges wear the script format's colour. Memoised so the memoised
  // rows below are not re-rendered by a new (but equal) badge object.
  const badgeLook = formatLook(colors, viewScript?.format ?? 'film');
  const badgeBg = badgeLook.bg;
  const badgeFg = badgeLook.fg;
  const badge = useMemo(() => ({ bg: badgeBg, fg: badgeFg }), [badgeBg, badgeFg]);

  const [optimisticBlocks, setOptimisticBlocks] = useState(null);

  const blocks = useMemo(() => {
    // Already parsed for its format when the script was read (or from the cache).
    const loaded = viewScript ? viewScript.content : [];
    if (optimisticBlocks && !sameBlockOrder(loaded, optimisticBlocks)) return optimisticBlocks;
    return loaded;
  }, [viewScript, optimisticBlocks]);

  // Keep the cache in step with what is on screen, including an optimistic
  // reorder, so the next open shows exactly the list it last showed.
  useEffect(() => {
    if (!viewScript) return;
    sceneCache.set(scriptId, { ...viewScript, content: blocks });
  }, [viewScript, blocks, scriptId]);

  const scenes = useMemo(
    () =>
      blocks
        .filter((b) => b.type === headingKey && b.text.trim())
        .map((b) => ({ b })),
    [blocks, headingKey]
  );

  const contentRef = useRef([]);
  useEffect(() => {
    contentRef.current = blocks;
  }, [blocks]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      // Deferred so the cached list (or the shimmer on a first-ever open) is
      // painted and the slide-in finishes before the full script is re-read and
      // re-parsed on the JS thread.
      const timer = setTimeout(() => {
        reload().then(() => {
          if (!cancelled) setOptimisticBlocks(null);
        });
      }, 80);
      return () => { cancelled = true; clearTimeout(timer); };
    }, [reload])
  );

  const [renameBlock, setRenameBlock] = useState(null);
  const [renameText, setRenameText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);



  // Called once, when a drag is released, with every heading id in its new
  // order. The script blocks are rewritten to match; nothing else is touched.
  const commitOrder = useCallback(
    (orderedHeadingIds) => {
      const newBlocks = applySceneOrder(contentRef.current, orderedHeadingIds, headingKey);
      if (newBlocks.length === 0 || sameBlockOrder(contentRef.current, newBlocks)) return;
      const previous = contentRef.current;
      contentRef.current = newBlocks;
      setOptimisticBlocks(newBlocks);
      // The new order is shown at once; the saved order is built on the
      // LATEST stored script (re-read here), so text the editor saved a moment
      // ago is never overwritten by the copy this screen read when it opened.
      getScript(db, scriptId)
        .then((latest) => {
          const base = latest ? latest.content : newBlocks;
          return updateScriptBlocks(db, scriptId, applySceneOrder(base, orderedHeadingIds, headingKey));
        })
        .catch((e) => {
        // The new order could not be saved: put the list back to the order
        // that is really stored, and say so (it used to fail silently).
        console.warn('scene reorder error', e);
        contentRef.current = previous;
        setOptimisticBlocks(null);
        reload();
        Alert.alert(
          `Could not save the new ${nounLower} order`,
          `${e?.message || 'Something went wrong while saving.'}\n\nThe ${nounLower}s were put back in their last saved order.`
        );
      });
    },
    [db, scriptId, headingKey, reload, nounLower]
  );

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const openScene = useCallback(
    (blockId) => router.push(`/editor/${scriptId}?scene=${blockId}`),
    [scriptId]
  );

  const openRename = useCallback((block, num) => {
    setRenameText(block.name || `${noun} ${num}`);
    setRenameBlock(block);
  }, [noun]);

  const openDelete = useCallback((block, num) => setDeleteTarget({ block, num }), []);

  const confirmDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    setDeleteTarget(null);
    setOptimisticBlocks(null);
    try {
      const current = await getScript(db, scriptId);
      const content = current ? current.content : contentRef.current;
      // Trash + remove from the script happen together, or not at all.
      await trashScene(db, {
        scriptId,
        content,
        headingId: target.block.id,
        position: target.num - 1,
        headingKey,
      });
      await reload();
    } catch (e) {
      console.warn('scene trash error', e);
      Alert.alert(`Could not delete the ${nounLower}`, e?.message || 'Something went wrong.');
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
      Alert.alert(`Could not rename the ${nounLower}`, e?.message || 'Something went wrong.');
    }
  };

  const closeRename = useCallback(() => setRenameBlock(null), []);
  const closeDelete = useCallback(() => setDeleteTarget(null), []);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader
        title={`${noun} Breakdown`}
        subtitle={viewScript?.title || (loading ? 'Loading…' : 'Untitled')}
        onBack={() => router.back()}
        right={
          <Pressable
            onPress={() => router.push(`/scene-trash?script=${scriptId}`)}
            hitSlop={8}
            style={({ pressed }) => [styles.headerBtn, pressed && styles.renameBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Deleted ${noun}s`}
          >
            <Ionicons name="trash-outline" size={18} color={colors.inkMuted} />
          </Pressable>
        }
      />

      {firstLoad ? (
        // The script is still being read (a big one takes a moment): shimmer
        // cards instead of an empty list or "No headings yet".
        <View style={styles.listArea}>
          <SceneListSkeleton maxWidth={CONTENT_MAX_WIDTH} />
        </View>
      ) : (
      <>
      <View style={styles.countWrap}>
        <View style={[styles.countPill, { backgroundColor: badge.bg }]}>
          <Text style={[styles.countPillText, { color: badge.fg }]}>
            {scenes.length} {nounLower}{scenes.length === 1 ? '' : 's'}
          </Text>
        </View>
        {scenes.length > 1 ? (
          <View style={styles.countHintRow}>
            <Ionicons name="swap-vertical" size={14} color={colors.inkMuted} />
            <Text style={styles.countHint} numberOfLines={1}>
              Long-press and drag to reorder
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.listArea}>
        {scenes.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="film-outline" size={26} color={colors.inkMuted} />
            </View>
            <Text style={styles.emptyTitle}>No {nounLower} headings yet</Text>
            <Text style={styles.emptyMessage}>
              Add a {nounLower} heading in the script to build this list.
            </Text>
          </View>
        ) : (
          <SortableScenes
            scenes={scenes}
            noun={noun}
            badge={badge}
            onOpenScene={openScene}
            onRename={openRename}
            onDelete={openDelete}
            onReorder={commitOrder}
          />
        )}
      </View>
      </>
      )}

      <RenameDialog
        visible={renameBlock != null}
        value={renameText}
        onChangeText={setRenameText}
        noun={noun}
        sceneNumber={renameBlock ? scenes.findIndex(({ b }) => b.id === renameBlock.id) + 1 : 0}
        onCancel={closeRename}
        onSave={saveRename}
      />

      <ConfirmDialog
        visible={deleteTarget != null}
        title={`Move ${nounLower} to Trash?`}
        message={`"${deleteTarget?.block?.name || `${noun} ${deleteTarget?.num}`}" will be moved to Deleted ${noun}s. It can be restored for 10 days.`}
        icon="trash-outline"
        confirmLabel="Move to Trash"
        onCancel={closeDelete}
        onConfirm={confirmDelete}
      />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// SortableScenes - long-press a scene, drag it, release to drop it in place.
// Every row sits at `slot * ROW_PITCH`. While dragging, the held row follows the
// finger and the rows it passes glide one slot up or down; on release the held
// row settles into its slot and the new order is saved once.
// ---------------------------------------------------------------------------

// Memoised: the parent re-renders on every keystroke in the Rename dialog and
// on other dialog state; with stable props the list (and its hundreds of rows)
// is left alone.
const SortableScenes = memo(function SortableScenes({ scenes, noun, badge, onOpenScene, onRename, onDelete, onReorder }) {
  const styles = useStyles();
  const ids = useMemo(() => scenes.map(({ b }) => b.id), [scenes]);
  const idsKey = ids.join('|');
  const idsRef = useRef(ids);
  useEffect(() => {
    idsRef.current = ids;
  }, [ids]);

  const scrollRef = useAnimatedRef();
  const positions = useSharedValue({});
  const count = useSharedValue(ids.length);
  const activeId = useSharedValue('');
  const releasing = useSharedValue(false);
  const releaseY = useSharedValue(0);
  const startTop = useSharedValue(0);
  const startScroll = useSharedValue(0);
  const translationY = useSharedValue(0);
  const grab = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const viewportH = useSharedValue(0);

  // Keep the slot map in step with the list (first render, add, delete, reload).
  useEffect(() => {
    const next = {};
    ids.forEach((id, i) => {
      next[id] = i;
    });
    positions.set(next);
    count.set(ids.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  // Where the held row is, in list coordinates, kept inside the list.
  const dragY = useDerivedValue(() => {
    const raw = startTop.get() + translationY.get() + (scrollY.get() - startScroll.get());
    return Math.min(Math.max(raw, 0), Math.max(0, (count.get() - 1) * ROW_PITCH));
  });

  // When the held row crosses into another slot, the rows in between shift by one.
  useAnimatedReaction(
    () => dragY.get(),
    (y) => {
      const id = activeId.get();
      if (id === '' || releasing.get()) return;
      const pos = positions.get();
      const from = pos[id];
      if (from === undefined) return;
      const to = Math.min(Math.max(Math.round(y / ROW_PITCH), 0), count.get() - 1);
      if (to === from) return;
      const next = {};
      for (const key in pos) {
        let slot = pos[key];
        if (key === id) slot = to;
        else if (from < to && slot > from && slot <= to) slot -= 1;
        else if (from > to && slot >= to && slot < from) slot += 1;
        next[key] = slot;
      }
      positions.set(next);
    }
  );

  // Scroll the list while the finger is held near its top or bottom edge.
  useFrameCallback(() => {
    if (activeId.get() === '' || releasing.get()) return;
    const viewport = viewportH.get();
    const finger = LIST_PAD + dragY.get() + grab.get() - scrollY.get();
    const maxScroll = Math.max(0, LIST_PAD + count.get() * ROW_PITCH + 48 - viewport);
    let next = scrollY.get();
    if (finger < EDGE_AUTOSCROLL) next -= AUTOSCROLL_SPEED;
    else if (finger > viewport - EDGE_AUTOSCROLL) next += AUTOSCROLL_SPEED;
    next = Math.min(Math.max(next, 0), maxScroll);
    if (next !== scrollY.get()) {
      scrollY.set(next);
      scrollTo(scrollRef, 0, next, false);
    }
  });

  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });

  // Which band of cards the view is in. Changes only every ROW_BAND cards,
  // so scrolling re-renders the list rarely. Also follows the auto-scroll
  // while a card is dragged near the edge.
  const [band, setBand] = useState(0);
  useAnimatedReaction(
    () => Math.max(0, Math.floor((scrollY.get() - LIST_PAD) / ROW_PITCH / ROW_BAND)),
    (next, prev) => {
      if (next !== prev) scheduleOnRN(setBand, next);
    }
  );
  // The card being held stays mounted wherever it is dragged.
  const [heldId, setHeldId] = useState('');
  useAnimatedReaction(
    () => activeId.get(),
    (next, prev) => {
      if (next !== prev) scheduleOnRN(setHeldId, next);
    }
  );
  const { height: windowH } = useWindowDimensions();
  const rowsOnScreen = Math.ceil(windowH / ROW_PITCH);
  const mountFrom = Math.max(0, band * ROW_BAND - ROW_BUFFER);
  const mountTo = band * ROW_BAND + rowsOnScreen + ROW_BUFFER;

  // The list must not scroll under the finger while a row is held.
  const scrollProps = useAnimatedProps(() => ({ scrollEnabled: activeId.get() === '' }));

  const finishDrag = useCallback(
    (order) => {
      const same = order.length === idsRef.current.length && order.every((id, i) => id === idsRef.current[i]);
      if (!same) onReorder(order);
    },
    [onReorder]
  );

  // Shared values are stable for the component's life; memoised so the rows
  // see the same `dnd` object across renders and can skip re-rendering.
  const dnd = useMemo(
    () => ({
      positions,
      activeId,
      releasing,
      releaseY,
      startTop,
      startScroll,
      translationY,
      grab,
      scrollY,
      dragY,
      finishDrag,
    }),
    [positions, activeId, releasing, releaseY, startTop, startScroll, translationY, grab, scrollY, dragY, finishDrag]
  );

  return (
    <Reanimated.ScrollView
      ref={scrollRef}
      onScroll={onScroll}
      scrollEventThrottle={16}
      animatedProps={scrollProps}
      onLayout={(e) => viewportH.set(e.nativeEvent.layout.height)}
      contentContainerStyle={styles.sortList}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ height: ids.length * ROW_PITCH }}>
        {scenes.map((scene, index) =>
          (index >= mountFrom && index <= mountTo) || scene.b.id === heldId ? (
            <SceneRow
              key={scene.b.id}
              scene={scene}
              index={index}
              noun={noun}
              badge={badge}
              dnd={dnd}
              onOpenScene={onOpenScene}
              onRename={onRename}
              onDelete={onDelete}
            />
          ) : null
        )}
      </View>
    </Reanimated.ScrollView>
  );
});

// ---------------------------------------------------------------------------
// SceneRow
// ---------------------------------------------------------------------------

// Memoised: a row only re-renders when its own scene, position or the shared
// list props change — not when another row or a dialog updates.
const SceneRow = memo(function SceneRow({ scene, index, noun = 'Scene', badge, dnd, onOpenScene, onRename, onDelete }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const id = scene.b.id;
  const { positions, activeId, releasing, releaseY, startTop, startScroll, translationY, grab, scrollY, dragY, finishDrag } = dnd;

  // The number follows the row's slot live, so it changes as you drag past.
  const [num, setNum] = useState(index + 1);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNum(index + 1);
  }, [index]);
  useAnimatedReaction(
    () => positions.get()[id],
    (slot, prev) => {
      if (slot !== undefined && slot !== prev) scheduleOnRN(setNum, slot + 1);
    }
  );

  const pan = Gesture.Pan()
    .activateAfterLongPress(250)
    .onStart((e) => {
      const slot = positions.get()[id];
      startTop.set((slot === undefined ? index : slot) * ROW_PITCH);
      startScroll.set(scrollY.get());
      translationY.set(0);
      grab.set(e.y);
      releasing.set(false);
      activeId.set(id);
    })
    .onUpdate((e) => {
      translationY.set(e.translationY);
    })
    .onFinalize(() => {
      if (activeId.get() !== id || releasing.get()) return;
      const slot = positions.get()[id];
      releaseY.set(dragY.get());
      releasing.set(true);
      releaseY.set(
        withTiming((slot === undefined ? index : slot) * ROW_PITCH, { duration: 160 }, () => {
          const pos = positions.get();
          const order = Object.keys(pos).sort((a, b) => pos[a] - pos[b]);
          activeId.set('');
          releasing.set(false);
          scheduleOnRN(finishDrag, order);
        })
      );
    });

  const { accent, accentSoft, line, surface } = colors;
  const rowStyle = useAnimatedStyle(() => {
    if (activeId.get() === id) {
      return {
        zIndex: 10,
        transform: [{ translateY: releasing.get() ? releaseY.get() : dragY.get() }, { scale: 1.02 }],
      };
    }
    const slot = positions.get()[id];
    const target = (slot === undefined ? index : slot) * ROW_PITCH;
    return {
      zIndex: 0,
      transform: [{ translateY: withTiming(target, { duration: 160 }) }, { scale: 1 }],
    };
  });
  const cardStyle = useAnimatedStyle(() => {
    const held = activeId.get() === id;
    return {
      backgroundColor: held ? accentSoft : surface,
      borderColor: held ? accent : line,
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <Reanimated.View style={[styles.sceneRow, rowStyle]}>
        <Reanimated.View style={[styles.scene, cardStyle]}>
          {/* Main tap area opens the scene in the editor */}
          <Pressable
            style={styles.sceneTap}
            onPress={() => onOpenScene(id)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${noun.toLowerCase()} ${num}`}
          >
            <View style={[styles.sceneNum, badge && { backgroundColor: badge.bg }]}>
              <Text style={[styles.sceneNumText, badge && { color: badge.fg }]}>{num}</Text>
            </View>
            <View style={styles.sceneBody}>
              <Text style={styles.sceneTitle} numberOfLines={1}>
                {scene.b.name || `${noun} ${num}`}
              </Text>
              <Text style={styles.sceneText} numberOfLines={1}>
                {scene.b.text}
              </Text>
            </View>
            <Ionicons name="reorder-two-outline" size={20} color={colors.inkFaint} />
          </Pressable>
          <Pressable
            onPress={() => onRename(scene.b, num)}
            hitSlop={8}
            style={({ pressed }) => [styles.renameBtn, pressed && styles.renameBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Rename ${noun.toLowerCase()} ${num}`}
          >
            <Ionicons name="pencil" size={16} color={colors.inkMuted} />
          </Pressable>
          <Pressable
            onPress={() => onDelete(scene.b, num)}
            hitSlop={8}
            style={({ pressed }) => [styles.deleteBtn, pressed && styles.deleteBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${noun.toLowerCase()} ${num}`}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
          </Pressable>
        </Reanimated.View>
      </Reanimated.View>
    </GestureDetector>
  );
});

// ---------------------------------------------------------------------------
// RenameDialog
// ---------------------------------------------------------------------------

function RenameDialog({ visible, value, noun = 'Scene', sceneNumber, onChangeText, onCancel, onSave }) {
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
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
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
              {sceneNumber > 0 ? `Rename ${noun} ${sceneNumber}` : `Rename ${noun}`}
            </Text>
            <Text style={styles.dialogMessage}>Enter a custom name for this {noun.toLowerCase()}.</Text>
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
    // Same width and side padding as the list below it, so the count lines up
    // with the left edge of the cards and the hint with their right edge.
    countWrap: {
      width: '100%',
      maxWidth: CONTENT_MAX_WIDTH,
      alignSelf: 'center',
      paddingHorizontal: LIST_PAD,
      paddingBottom: spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    countPill: {
      borderRadius: radius.pill,
      paddingHorizontal: 10,
      paddingVertical: 4,
    },
    countPillText: {
      fontSize: 12,
      fontWeight: '800',
    },
    countHintRow: {
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    countHint: {
      flexShrink: 1,
      fontSize: 12,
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
      borderWidth: 1,
      borderColor: c.line,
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
    // Every row is placed by the list at slot * ROW_PITCH, all with one height.
    sortList: {
      padding: LIST_PAD,
      paddingBottom: 48,
      maxWidth: CONTENT_MAX_WIDTH,
      width: '100%',
      alignSelf: 'center',
    },
    sceneRow: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      height: CARD_H,
    },
    scene: {
      height: CARD_H,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      paddingLeft: spacing.md,
      paddingRight: spacing.sm,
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
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sceneNumText: { color: c.accentDeep, fontWeight: '800', fontSize: 15 },
    sceneBody: { flex: 1, gap: 2 },
    sceneTitle: {
      fontSize: 15,
      fontWeight: '700',
      color: c.ink,
    },
    sceneText: {
      fontFamily: 'CourierPrime-Bold',
      fontSize: 12,
      lineHeight: 16,
      color: c.inkMuted,
      textTransform: 'uppercase',
    },
    renameBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    renameBtnPressed: { backgroundColor: c.surfacePressed },
    deleteBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: c.dangerSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    deleteBtnPressed: { opacity: 0.7 },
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
      // No shadow/elevation: it stays visible as a grey block while the popup
      // fades out. The scrim behind the card already gives it contrast.
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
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
