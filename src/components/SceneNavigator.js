import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Animated, FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { getScript, updateScriptBlocks } from '../db/scripts';
import { useScript, useScripts } from '../hooks/useScripts';
import { parseBlocks, ELEMENTS } from '../models/screenplay';
import { colors, radius, spacing, shadow } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;

// Scene navigator: lists each Scene Heading in the screenplay. Tapping a scene
// opens the editor showing only that scene; the pencil renames the scene.
export function SceneNavigator({ scriptId }) {
  if (!scriptId) {
    return <ScriptPicker />;
  }
  return <SceneList scriptId={String(scriptId)} />;
}

function ScriptPicker() {
  const { scripts, loading } = useScripts();
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Scene Navigator</Text>
           <Text style={styles.countLabel}>Scripts</Text>
        </View>
        <View style={styles.headerSpacer} />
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
              <Ionicons name="film-outline" size={20} color={colors.accentDeep} />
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

function SceneList({ scriptId }) {
  const db = useSQLiteContext();
  const { script, loading, reload } = useScript(scriptId);
  const blocks = script ? parseBlocks(script.content) : [];
  const scenes = blocks
    .map((b, index) => ({ b, index }))
    .filter(({ b }) => b.type === ELEMENTS.SCENE_HEADING && b.text.trim());

  const [renameBlock, setRenameBlock] = useState(null);
  const [renameText, setRenameText] = useState('');

  // Tapping a scene opens the editor showing only that scene; the scene stays
  // connected to the original screenplay so edits save back to it.
  const openScene = (blockId) => {
    router.push(`/editor/${scriptId}?scene=${blockId}`);
  };

  const openRename = (block, num) => {
    setRenameText(block.name || `Scene ${num}`);
    setRenameBlock(block);
  };

  const closeRename = () => setRenameBlock(null);

  // Renames the scene's display title only (the screenplay's Scene Heading
  // text and content stay untouched). The scene number stays unchanged.
  const saveRename = async () => {
    const block = renameBlock;
    const name = renameText.trim();
    if (!block || !name) return;
    try {
      const current = await getScript(db, scriptId);
      if (current) {
        const next = current.content.map((b) =>
          b.id === block.id ? { ...b, name } : b
        );
        await updateScriptBlocks(db, scriptId, next);
        await reload();
      }
    } catch (e) {
      console.warn('rename error', e);
    } finally {
      setRenameBlock(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>Scene Navigator</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{script?.title || (loading ? 'Loading…' : 'Untitled')}</Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.countWrap}>
        <Text style={styles.countLabel}> Total scenes: {scenes.length}</Text>
      </View>

      <FlatList
        data={scenes}
        keyExtractor={({ b }) => b.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="film-outline" size={26} color={colors.inkMuted} />
            </View>
            <Text style={styles.emptyTitle}>No scene headings yet</Text>
            <Text style={styles.emptyMessage}>Add Scene Heading elements to build a navigable scene list.</Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={styles.sceneRow}>
            <Pressable
              style={({ pressed }) => [styles.scene, pressed && styles.cardPressed]}
              onPress={() => openScene(item.b.id)}
            >
              <View style={styles.sceneNum}>
                <Text style={styles.sceneNumText}>{index + 1}</Text>
              </View>
              <View style={styles.sceneBody}>
                <Text style={styles.sceneTitle} numberOfLines={1}>
                  {item.b.name || `Scene ${index + 1}`}
                </Text>
                <Text style={styles.sceneText} numberOfLines={2}>
                  {item.b.text}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.inkFaint} />
            </Pressable>
            <Pressable
              onPress={() => openRename(item.b, index + 1)}
              hitSlop={8}
              style={({ pressed }) => [styles.renameBtn, pressed && styles.renameBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel={`Rename scene ${index + 1}`}
            >
              <Ionicons name="pencil" size={16} color={colors.inkMuted} />
            </Pressable>
          </View>
        )}
      />

      <RenameDialog
        visible={renameBlock != null}
        value={renameText}
        onChangeText={setRenameText}
        sceneNumber={renameBlock ? scenes.findIndex(({ b }) => b.id === renameBlock.id) + 1 : 0}
        onCancel={closeRename}
        onSave={saveRename}
      />
    </SafeAreaView>
  );
}

function RenameDialog({ visible, value, sceneNumber, onChangeText, onCancel, onSave }) {
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));

  useEffect(() => {
    if (!visible) return;
    fade.setValue(0);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible, fade, scale]);

  const canSave = typeof value === 'string' && value.trim().length > 0;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <Animated.View style={[styles.dialogBackdrop, { opacity: fade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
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
            selectionColor={colors.accent}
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
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  headerTitleWrap: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '600', color: colors.ink },
  headerSub: { fontSize: 12, color: colors.inkMuted },
  headerSpacer: { width: 40 },
  countWrap: {
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  countLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkMuted,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  list: { padding: spacing.md, paddingBottom: 48, maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    ...shadow.card,
  },
  cardPressed: { backgroundColor: colors.surfacePressed },
  cardIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { flex: 1, fontSize: 15, fontWeight: '600', color: colors.ink },
  sceneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  renameBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  renameBtnPressed: { backgroundColor: colors.surfacePressed },
  scene: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    ...shadow.card,
  },
  sceneNum: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.accentDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sceneNumText: { color: colors.surface, fontWeight: '700', fontSize: 13 },
  sceneBody: { flex: 1 },
  sceneTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkMuted,
    marginBottom: 2,
  },
  sceneText: {
    fontFamily: 'CourierPrime-Bold',
    fontSize: 12,
    color: colors.editorInk,
    textTransform: 'uppercase',
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: spacing.xl,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
    marginBottom: 4,
  },
  emptyMessage: {
    fontSize: 13,
    color: colors.inkMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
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
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  dialogMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkMuted,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  dialogInput: {
    width: '100%',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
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
  dialogCancelBtn: {
    backgroundColor: colors.surfaceMuted,
  },
  dialogCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  dialogSaveBtn: {
    backgroundColor: colors.accent,
  },
  dialogSaveText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.surface,
  },
});