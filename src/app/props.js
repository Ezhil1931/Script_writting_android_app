// Props overview — scene-based view.
// Props exist because scenes reference them. This screen shows every prop
// referenced by at least one scene, with the scenes that use it.
// Props are added from inside scenes; editing details is done here.
import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  Animated,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { AppHeader } from '../components/AppHeader';
import { KeyboardScrollView } from '../components/KeyboardScrollView';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { getProps, updateProp, deleteProp, createProp } from '../db/props';
import { getScript } from '../db/scripts';
import { getAllSceneMetadataForScript } from '../db/sceneMetadata';
import { ELEMENTS } from '../models/screenplay';
import {
  PROP_STATUSES,
  PROP_STATUS_LABELS,
  DEFAULT_PROP_STATUS,
  normalizePropStatus,
  propStatusLabel,
} from '../models/props';
import { colors, radius, spacing, shadow } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;

export default function PropsScreen() {
  const db = useSQLiteContext();
  const { script: scriptId } = useLocalSearchParams();
  const [script, setScript] = useState(null);
  // Each item: { prop, scenes: [{num, name, id}] }
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState(null);
  const [createVisible, setCreateVisible] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const reload = useCallback(async () => {
    if (!scriptId) return;
    try {
      setLoading(true);
      const [s, prps, metaMap] = await Promise.all([
        getScript(db, scriptId),
        getProps(db, scriptId),
        getAllSceneMetadataForScript(db, scriptId),
      ]);
      setScript(s);

      // Build scene number map from screenplay blocks
      const blocks = s ? s.content : [];
      const sceneHeadings = blocks.filter(
        (b) => b.type === ELEMENTS.SCENE_HEADING && b.text.trim()
      );
      const sceneInfo = {};
      sceneHeadings.forEach((b, i) => {
        sceneInfo[b.id] = { num: i + 1, name: b.name || b.text || `Scene ${i + 1}`, id: b.id };
      });

      const result = [];
      for (const prop of prps) {
        const scenesUsing = Object.entries(metaMap)
          .filter(([, meta]) => meta.propIds.includes(prop.id))
          .map(([sceneId]) => sceneInfo[sceneId])
          .filter(Boolean)
          .sort((a, b) => a.num - b.num);
        // Show all props, not just scene-used ones
        result.push({ prop, scenes: scenesUsing });
      }
      setItems(result);
    } catch (_e) {
    } finally {
      setLoading(false);
    }
  }, [db, scriptId]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const handleEditSave = async ({ name, note, status }) => {
    if (!editTarget) return;
    try {
      await updateProp(db, editTarget.id, { name, note, status });
      setEditTarget(null);
      reload();
    } catch (error) {
      console.error('Error updating prop:', error);
      Alert.alert('Error', 'Failed to update prop. Please try again.');
    }
  };

  const handleCreate = async ({ name, note, status }) => {
    try {
      await createProp(db, scriptId, { name, note, status });
      setCreateVisible(false);
      reload();
    } catch (error) {
      console.error('Error creating prop:', error);
      Alert.alert('Error', 'Failed to create prop. Please try again.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteProp(db, deleteTarget.id);
    setDeleteTarget(null);
    reload();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <AppHeader title="Props" subtitle={script?.title} onBack={() => router.back()} />

      <FlatList
        data={items}
        keyExtractor={(item) => item.prop.id}
        contentContainerStyle={[
          styles.list,
          { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' },
        ]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          items.length > 0 ? (
            <Text style={styles.hint}>
              Props are added from inside each scene. Tap a scene to open it.
            </Text>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={styles.loading} />
          ) : (
            <EmptyState
              icon="🎭"
              title="No props in use"
              message="Open a scene from the Scene Navigator and add props from Scene Details."
            />
          )
        }
        renderItem={({ item }) => {
          const { prop, scenes } = item;
          const st = normalizePropStatus(prop.status);
          const usageText = scenes.length === 0
            ? 'Not used in any scene'
            : `Used in ${scenes.length} scene${scenes.length === 1 ? '' : 's'}`;
          return (
            <View style={styles.card}>
              {/* Top: icon + name + status badge */}
              <View style={styles.cardHeader}>
                <View style={styles.iconWrap}>
                  <Ionicons name="cube-outline" size={18} color={colors.accentDeep} />
                </View>
                <View style={styles.titleBlock}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{prop.name}</Text>
                  <View style={[styles.statusBadge,
                    st === 'ready' ? styles.statusReady :
                    st === 'not_available' ? styles.statusNA :
                    styles.statusNotReady
                  ]}>
                    <Text style={[styles.statusText,
                      st === 'ready' ? styles.statusTextReady :
                      st === 'not_available' ? styles.statusTextNA :
                      styles.statusTextNotReady
                    ]}>
                      {propStatusLabel(st)}
                    </Text>
                  </View>
                </View>
                <View style={styles.actionBtns}>
                  <Pressable
                    onPress={() => setEditTarget(prop)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.circleBtn, pressed && styles.circleBtnPressed]}
                  >
                    <Ionicons name="pencil" size={15} color={colors.inkMuted} />
                  </Pressable>
                  <Pressable
                    onPress={() => setDeleteTarget(prop)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.circleBtn, styles.circleBtnDanger, pressed && styles.circleBtnPressed]}
                  >
                    <Ionicons name="trash-outline" size={15} color={colors.danger} />
                  </Pressable>
                </View>
              </View>

              {/* Note */}
              {prop.note ? (
                <Text style={styles.noteText} numberOfLines={3}>{prop.note}</Text>
              ) : null}

              {/* Divider + scenes */}
              <View style={styles.divider} />
              <Text style={styles.usageText}>{usageText}</Text>
              {scenes.length > 0 ? (
                <View style={styles.pillsRow}>
                  {scenes.map((sc) => (
                    <Pressable
                      key={sc.id}
                      onPress={() => router.push(`/editor/${scriptId}?scene=${sc.id}`)}
                      style={({ pressed }) => [styles.scenePill, pressed && styles.scenePillPressed]}
                    >
                      <Text style={styles.scenePillText}>Scene {sc.num}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

            </View>
          );
        }}
      />

      <PropEditSheet
        visible={!!editTarget}
        initial={editTarget}
        onCancel={() => setEditTarget(null)}
        onSave={handleEditSave}
      />

      <PropEditSheet
        visible={createVisible}
        initial={null}
        onCancel={() => setCreateVisible(false)}
        onSave={handleCreate}
      />

      <ConfirmDialog
        visible={!!deleteTarget}
        title="Remove prop?"
        message={`"${deleteTarget?.name}" will be removed and scenes using it will have this prop unlinked.`}
        icon="cube-outline"
        cancelLabel="Cancel"
        confirmLabel="Remove"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <View style={styles.fabStack}>
        <Pressable style={styles.fab} onPress={() => setCreateVisible(true)}>
          <Text style={styles.fabText}>+ Add Prop</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function PropEditSheet({ visible, initial, onCancel, onSave }) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [status, setStatus] = useState('');
  const [mounted, setMounted] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(320));
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardState((state) => state.height);
  const [closedHeight, setClosedHeight] = useState(height);
  if (keyboardHeight === 0 && closedHeight !== height) setClosedHeight(height);
  const kbFill = Math.max(0, keyboardHeight - Math.max(0, closedHeight - height));
  // Freeze the mode (edit vs add) at open time so the title doesn't flip
  // to "Add Prop" while the close animation is still running.
  const [isEditing, setIsEditing] = useState(false);
  const [wasVisible, setWasVisible] = useState(false);
  if (visible && !wasVisible) {
    setWasVisible(true);
    setIsEditing(!!initial);
    setName(initial?.name ?? '');
    setNote(initial?.note ?? '');
    setStatus(normalizePropStatus(initial?.status));
  } else if (!visible && wasVisible) {
    setWasVisible(false);
  }

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      opacity.stopAnimation();
      translateY.stopAnimation();
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 240, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, opacity, translateY]);

  useEffect(() => {
    if (visible || !mounted) return;
    const raf = requestAnimationFrame(() => {
      opacity.stopAnimation();
      translateY.stopAnimation();
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 320, duration: 180, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, translateY]);

  if (!visible && !mounted) return null;

  const canSave = name.trim().length > 0;

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
      </Animated.View>
      <View style={[styles.sheetAnchor, { paddingBottom: kbFill }]}>
        <Animated.View
          style={[
            styles.sheet,
            {
              opacity,
              transform: [{ translateY }],
              maxHeight: Math.min(height * 0.85, height - kbFill - insets.top - 8),
              paddingBottom: Math.max(insets.bottom, spacing.md),
            },
          ]}
        >
          <View style={styles.sheetHeader}>
            <Text style={styles.sheetTitle}>{isEditing ? 'Edit Prop' : 'Add Prop'}</Text>
            <Pressable onPress={onCancel} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>
          <KeyboardScrollView
            enabled={false}
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled"
            bounces={false}
            showsVerticalScrollIndicator
          >
          <Text style={styles.label}>Name *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Phone"
            placeholderTextColor={colors.inkFaint}
            autoFocus
          />
          <Text style={styles.label}>Status</Text>
          <View style={styles.segmentRow}>
            {PROP_STATUSES.map((s) => {
              const selected = status === s;
              return (
                <Pressable
                  key={s}
                  style={[styles.segment, selected && styles.segmentSelected]}
                  onPress={() => setStatus(s)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                    {PROP_STATUS_LABELS[s]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>Note (optional)</Text>
          <TextInput
            style={[styles.input, styles.multiline]}
            value={note}
            onChangeText={setNote}
            placeholder="Short description…"
            placeholderTextColor={colors.inkFaint}
            multiline
          />
        </KeyboardScrollView>
        <View style={styles.sheetActions}>
          <Pressable style={styles.cancelBtn} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable
            style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
            onPress={() => canSave && onSave({ name, note, status })}
            disabled={!canSave}
          >
            <Text style={styles.saveText}>{isEditing ? 'Save Changes' : 'Add Prop'}</Text>
          </Pressable>
        </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  loading: { marginTop: spacing.xl },
  list: { paddingHorizontal: spacing.md, paddingBottom: 120, paddingTop: spacing.sm },
  hint: {
    fontSize: 12,
    color: colors.inkMuted,
    marginBottom: spacing.md,
    lineHeight: 17,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    ...shadow.card,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleBlock: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  statusBadge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  statusNotReady: { backgroundColor: colors.accentSoft },
  statusReady: { backgroundColor: colors.successSoft },
  statusNA: { backgroundColor: colors.surfaceMuted },
  statusText: { fontSize: 11, fontWeight: '600' },
  statusTextNotReady: { color: colors.accentDeep },
  statusTextReady: { color: colors.success },
  statusTextNA: { color: colors.inkMuted },
  actionBtns: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  circleBtn: {
    width: 34, height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  circleBtnDanger: { backgroundColor: colors.dangerSoft },
  circleBtnPressed: { opacity: 0.6 },
  noteText: { fontSize: 13, color: colors.inkFaint, lineHeight: 19, marginBottom: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line, marginVertical: spacing.sm },
  usageText: { fontSize: 12, color: colors.inkMuted, marginBottom: spacing.sm },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  scenePill: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
  },
  scenePillPressed: { opacity: 0.7 },
  scenePillText: { fontSize: 12, color: colors.accentDeep, fontWeight: '600' },
  fabStack: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.lg,
    alignSelf: 'center',
    maxWidth: CONTENT_MAX_WIDTH - spacing.md * 2,
    minWidth: 220,
  },
  fab: {
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabText: { color: colors.surface, fontSize: 15, fontWeight: '700' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrim },
  sheetAnchor: { flex: 1, justifyContent: 'flex-end' },
  formScroll: { flexShrink: 1 },
  formContent: { flexGrow: 1, paddingBottom: spacing.sm },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12, fontWeight: '600', color: colors.inkMuted, marginTop: spacing.md, marginBottom: 6 },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.ink,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  segmentRow: { flexDirection: 'row', gap: spacing.sm },
  segment: {
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
  },
  segmentSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
  segmentText: { fontSize: 13, color: colors.inkMuted },
  segmentTextSelected: { color: colors.surface, fontWeight: '600' },
  sheetActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  cancelBtn: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  saveBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveText: { fontSize: 15, fontWeight: '700', color: colors.surface },
});
