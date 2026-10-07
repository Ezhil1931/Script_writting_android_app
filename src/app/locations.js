// Locations overview — scene-based view.
// Locations are NOT a standalone list; they exist because scenes reference them.
// This screen shows every location that at least one scene uses, with the list
// of scenes that use it. Editing a location's details (note, INT/EXT, day/night)
// is supported here, but the relationship itself is controlled from the scene.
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
import { getLocations, updateLocation, deleteLocation, createLocation } from '../db/locations';
import { getScript } from '../db/scripts';
import { getAllSceneMetadataForScript } from '../db/sceneMetadata';
import { ELEMENTS } from '../models/screenplay';
import { colors, radius, spacing, shadow } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;
const INT_EXT = ['', 'INT.', 'EXT.', 'INT./EXT.'];
const DAY_NIGHT = ['', 'DAY', 'NIGHT', 'DAWN', 'DUSK', 'CONTINUOUS'];

export default function LocationsScreen() {
  const db = useSQLiteContext();
  const { script: scriptId } = useLocalSearchParams();
  const [script, setScript] = useState(null);
  // Each item: { location, scenes: [{num, name, id}] }
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState(null);
  const [createVisible, setCreateVisible] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const reload = useCallback(async () => {
    if (!scriptId) return;
    try {
      setLoading(true);
      const [s, locs, metaMap] = await Promise.all([
        getScript(db, scriptId),
        getLocations(db, scriptId),
        getAllSceneMetadataForScript(db, scriptId),
      ]);
      setScript(s);

      // Build scene number map from screenplay blocks
      const blocks = s ? s.content : [];
      const sceneHeadings = blocks.filter(
        (b) => b.type === ELEMENTS.SCENE_HEADING && b.text.trim()
      );
      // sceneId → { num, name }
      const sceneInfo = {};
      sceneHeadings.forEach((b, i) => {
        sceneInfo[b.id] = { num: i + 1, name: b.name || b.text || `Scene ${i + 1}`, id: b.id };
      });

      // For each location, find which scenes reference it — show all locations
      const result = [];
      for (const loc of locs) {
        const scenesUsing = Object.entries(metaMap)
          .filter(([, meta]) => meta.locationId === loc.id)
          .map(([sceneId]) => sceneInfo[sceneId])
          .filter(Boolean)
          .sort((a, b) => a.num - b.num);
        result.push({ location: loc, scenes: scenesUsing });
      }
      setItems(result);
    } catch (_e) {
    } finally {
      setLoading(false);
    }
  }, [db, scriptId]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const handleEditSave = async ({ name, note, intExt, dayNight }) => {
    if (!editTarget) return;
    try {
      await updateLocation(db, editTarget.id, { name, note, intExt, dayNight });
      setEditTarget(null);
      reload();
    } catch (error) {
      console.error('Error updating location:', error);
      Alert.alert('Error', 'Failed to update location. Please try again.');
    }
  };

  const handleCreate = async ({ name, note, intExt, dayNight }) => {
    try {
      await createLocation(db, scriptId, { name, note, intExt, dayNight });
      setCreateVisible(false);
      reload();
    } catch (error) {
      console.error('Error creating location:', error);
      Alert.alert('Error', 'Failed to create location. Please try again.');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteLocation(db, deleteTarget.id);
    setDeleteTarget(null);
    reload();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <AppHeader title="Locations" subtitle={script?.title} onBack={() => router.back()} />

      <FlatList
        data={items}
        keyExtractor={(item) => item.location.id}
        contentContainerStyle={[
          styles.list,
          { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' },
        ]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          items.length > 0 ? (
            <Text style={styles.hint}>
              Locations are set from inside each scene. Tap a scene to open it.
            </Text>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={styles.loading} />
          ) : (
            <EmptyState
              icon="📍"
              title="No locations in use"
              message="Open a scene from the Scene Navigator and set its location from Scene Details."
            />
          )
        }
        renderItem={({ item }) => {
          const { location, scenes } = item;
          const badge = [location.intExt, location.dayNight].filter(Boolean).join(' · ');
          const usageText = scenes.length === 0
            ? 'Not used in any scene'
            : `Used in ${scenes.length} scene${scenes.length === 1 ? '' : 's'}`;
          return (
            <View style={styles.card}>
              {/* Header */}
              <View style={styles.cardHeader}>
                <View style={styles.iconWrap}>
                  <Ionicons name="location" size={20} color={colors.accentDeep} />
                </View>
                <View style={styles.titleBlock}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{location.name}</Text>
                  {badge ? (
                    <View style={styles.badgePill}>
                      <Text style={styles.badgePillText}>{badge}</Text>
                    </View>
                  ) : null}
                </View>
                <View style={styles.actionBtns}>
                  <Pressable
                    onPress={() => setEditTarget(location)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.circleBtn, pressed && styles.circleBtnPressed]}
                  >
                    <Ionicons name="pencil" size={15} color={colors.inkMuted} />
                  </Pressable>
                  <Pressable
                    onPress={() => setDeleteTarget(location)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.circleBtn, styles.circleBtnDanger, pressed && styles.circleBtnPressed]}
                  >
                    <Ionicons name="trash-outline" size={15} color={colors.danger} />
                  </Pressable>
                </View>
              </View>

              {/* Note */}
              {location.note ? (
                <Text style={styles.noteText} numberOfLines={3}>{location.note}</Text>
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

      {/* Edit sheet */}
      <LocationEditSheet
        visible={!!editTarget}
        initial={editTarget}
        onCancel={() => setEditTarget(null)}
        onSave={handleEditSave}
      />

      {/* Create sheet */}
      <LocationEditSheet
        visible={createVisible}
        initial={null}
        onCancel={() => setCreateVisible(false)}
        onSave={handleCreate}
      />

      <ConfirmDialog
        visible={!!deleteTarget}
        title="Remove location?"
        message={`"${deleteTarget?.name}" will be removed and scenes using it will have no location set.`}
        icon="location-outline"
        cancelLabel="Cancel"
        confirmLabel="Remove"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      <View style={styles.fabStack}>
        <Pressable style={styles.fab} onPress={() => setCreateVisible(true)}>
          <Text style={styles.fabText}>+ Add Location</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

// Edit-only sheet — no "Add" mode here, locations come from scenes
function LocationEditSheet({ visible, initial, onCancel, onSave }) {
  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [intExt, setIntExt] = useState('');
  const [dayNight, setDayNight] = useState('');
  const [mounted, setMounted] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(320));
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboardHeight = useKeyboardState((state) => state.height);
  const [closedHeight, setClosedHeight] = useState(height);
  if (keyboardHeight === 0 && closedHeight !== height) setClosedHeight(height);
  const kbFill = Math.max(0, keyboardHeight - Math.max(0, closedHeight - height));
  const [wasVisible, setWasVisible] = useState(false);
  if (visible && !wasVisible) {
    setWasVisible(true);
    setName(initial?.name ?? '');
    setNote(initial?.note ?? '');
    setIntExt(initial?.intExt ?? '');
    setDayNight(initial?.dayNight ?? '');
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
            <Text style={styles.sheetTitle}>{initial ? 'Edit Location' : 'Add Location'}</Text>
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
            placeholder="e.g. Coffee Shop"
            placeholderTextColor={colors.inkFaint}
            autoFocus
          />
          <Text style={styles.label}>INT. / EXT.</Text>
          <View style={styles.segmentRow}>
            {INT_EXT.map((v) => {
              const selected = intExt === v;
              return (
                <Pressable
                  key={v || 'none'}
                  style={[styles.segment, selected && styles.segmentSelected]}
                  onPress={() => setIntExt(selected && v !== '' ? '' : v)}
                >
                  <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                    {v || 'None'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.label}>Time of Day</Text>
          <View style={styles.segmentRow}>
            {DAY_NIGHT.map((v) => {
              const selected = dayNight === v;
              return (
                <Pressable
                  key={v || 'none'}
                  style={[styles.segment, selected && styles.segmentSelected]}
                  onPress={() => setDayNight(selected && v !== '' ? '' : v)}
                >
                  <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                    {v || 'None'}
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
            onPress={() => canSave && onSave({ name, note, intExt, dayNight })}
            disabled={!canSave}
          >
            <Text style={styles.saveText}>{initial ? 'Save Changes' : 'Add Location'}</Text>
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
  // Card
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
  badgePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  badgePillText: { fontSize: 11, fontWeight: '600', color: colors.inkMuted },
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
  segmentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  segment: {
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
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
