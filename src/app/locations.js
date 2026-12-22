// Locations overview — scene-based view.
// Locations are NOT a standalone list; they exist because scenes reference them.
// This screen shows every location that at least one scene uses, with the list
// of scenes that use it. Editing a location's details (note, INT/EXT, day/night)
// is supported here, but the relationship itself is controlled from the scene.
import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ProPassAddButton } from '../components/ProPassAddButton';
import { useProPassActive } from '../hooks/useProPassActive';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { getLocations, deleteLocation } from '../db/locations';
import { getScript } from '../db/scripts';
import { getAllSceneMetadataForScript } from '../db/sceneMetadata';
import { formatLook } from '../format/formatTheme';
import { getScriptFormat } from '../format/scriptFormats';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;

export default function LocationsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { script: scriptId } = useLocalSearchParams();
  const passActive = useProPassActive();
  const [script, setScript] = useState(null);
  // Each item: { location, scenes: [{num, name, id}] }
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  // The script's format colour tints the small parts; text stays black.
  const look = formatLook(colors, script?.format ?? 'film');
  const panel = getScriptFormat(script?.format).panel;
  const noun = panel.headingLabel;
  const label = panel.location === 'Set' ? 'Set' : 'Location';
  const term = label.toLowerCase();

  const openForm = (id) => router.push({
    pathname: '/location-form',
    params: { script: scriptId, format: script?.format ?? 'film', ...(id ? { id } : {}) },
  });

  const reloadRef = useRef(null);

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
        (b) => b.type === getScriptFormat(s?.format).headingKey && b.text.trim()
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
      Alert.alert('Could not load locations', 'Please try again.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Retry', onPress: () => reloadRef.current?.() },
      ]);
    } finally {
      setLoading(false);
    }
  }, [db, scriptId]);

  useEffect(() => {
    reloadRef.current = reload;
  }, [reload]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteLocation(db, deleteTarget.id);
    setDeleteTarget(null);
    reload();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <AppHeader title={`${label}s`} subtitle={script?.title} onBack={() => router.back()} />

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
            <View style={styles.hint}>
              <Ionicons name="information-circle-outline" size={15} color={look.fg} />
              <Text style={styles.hintText} numberOfLines={1}>
                Choose a {term} per {noun.toLowerCase()} — tap a {noun.toLowerCase()}.
              </Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={styles.loading} />
          ) : (
            <EmptyState
              ionIcon="location-outline"
              title={`No ${term}s in use`}
              message={`Open a scene from the Scene Navigator and choose its ${term} in Scene Details.`}
            />
          )
        }
        renderItem={({ item }) => {
          const { location, scenes } = item;
          const hasTags = !!(location.intExt || location.dayNight);
          const usageText = scenes.length === 0
            ? `Not used in any ${noun.toLowerCase()}`
            : `Used in ${scenes.length} ${noun.toLowerCase()}${scenes.length === 1 ? '' : 's'}`;
          return (
            <View style={styles.card}>
              {/* Header */}
              <View style={styles.cardHeader}>
                <View style={[styles.iconWrap, { backgroundColor: look.bg }]}>
                  <Ionicons name="location" size={20} color={look.fg} />
                </View>
                <View style={styles.titleBlock}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{location.name}</Text>
                </View>
                <View style={styles.actionBtns}>
                  <Pressable
                    onPress={() => openForm(location.id)}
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
              {hasTags ? (
                <View style={styles.tagRow}>
                  {location.intExt ? (
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>{location.intExt}</Text>
                    </View>
                  ) : null}
                  {location.dayNight ? (
                    <View style={styles.tagPill}>
                      <Text style={styles.tagPillText}>{location.dayNight}</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {location.note ? (
                <Text style={styles.noteText} numberOfLines={3}>{location.note}</Text>
              ) : null}

              {/* Divider + scenes */}
              <View style={styles.divider} />
              <View style={styles.usageRow}>
                <Text style={[styles.usageText, { color: look.fg }]}>{usageText}</Text>
              </View>
              {scenes.length > 0 ? (
                <View style={styles.pillsRow}>
                  {scenes.map((sc) => (
                    <Pressable
                      key={sc.id}
                      onPress={() => router.push(`/editor/${scriptId}?scene=${sc.id}`)}
                      style={({ pressed }) => [styles.scenePill, { backgroundColor: look.bg }, pressed && styles.scenePillPressed]}
                    >
                      <Text style={[styles.scenePillText, { color: look.fg }]}>{noun} {sc.num}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
      />

      <ConfirmDialog
        visible={!!deleteTarget}
        title={`Remove ${term}?`}
        message={`"${deleteTarget?.name}" will be removed from this script.\n${noun}s using it will be unlinked.`}
        icon="location-outline"
        cancelLabel="Cancel"
        confirmLabel="Remove"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      {/* A footer bar of its own under the list (not floating over it), so the
          cards scroll up to the bar and never slide behind the button. */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <View style={styles.fabStack}>
          {!loading && passActive === false ? (
            <Text style={styles.freeHint}>
              {items.length === 0
                ? 'First one free · More with Pro Pass'
                : 'Pro Pass to add more'}
            </Text>
          ) : null}
          <ProPassAddButton label={`+ Add ${label}`} style={styles.fab} textStyle={styles.fabText}
            free={items.length === 0} disabled={!script} onAdd={() => openForm()} />
        </View>
      </View>
    </SafeAreaView>
  );
}

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  safe: { flex: 1, backgroundColor: c.background },
  loading: { marginTop: spacing.xl },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, paddingTop: spacing.sm },
  // Soft info banner, as wide as the cards below it.
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  hintText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
    color: c.inkMuted,
  },
  // Card
  card: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  titleBlock: { flex: 1, gap: 4 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: c.ink },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  tagPill: {
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  },
  tagPillText: { fontSize: 13, fontWeight: '700', color: c.inkMuted, letterSpacing: 0.3 },
  actionBtns: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  circleBtn: {
    width: 34, height: 34,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
    alignItems: 'center', justifyContent: 'center',
  },
  circleBtnDanger: { backgroundColor: c.dangerSoft },
  circleBtnPressed: { opacity: 0.6 },
  noteText: { fontSize: 14, color: c.ink, lineHeight: 20, marginBottom: spacing.sm },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginVertical: spacing.sm },
  usageRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, marginBottom: spacing.sm },
  usageText: { flexShrink: 1, fontSize: 11, fontWeight: '800', color: c.inkMuted, textTransform: 'uppercase', letterSpacing: 0.8 },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  scenePill: {
    backgroundColor: c.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
  },
  scenePillPressed: { opacity: 0.7 },
  scenePillText: { fontSize: 12, color: c.accentDeep, fontWeight: '600' },
  footer: {
    backgroundColor: c.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  fabStack: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH - spacing.md * 2,
    minWidth: 220,
  },
  freeHint: {
    fontSize: 11,
    lineHeight: 15,
    color: c.inkMuted,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  fab: {
    backgroundColor: c.ink,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  fabText: { color: c.surface, fontSize: 15, fontWeight: '700' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: c.scrim },
  sheetAnchor: { flex: 1, justifyContent: 'flex-end' },
  formScroll: { flexShrink: 1 },
  formContent: { flexGrow: 1, paddingBottom: spacing.sm },
  sheet: {
    backgroundColor: c.surface,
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
  sheetTitle: { fontSize: 18, fontWeight: '700', color: c.ink },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 12, fontWeight: '600', color: c.inkMuted, marginTop: spacing.md, marginBottom: 6 },
  input: {
    backgroundColor: c.background,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    color: c.ink,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  segmentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  segment: {
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    backgroundColor: c.surface,
  },
  segmentSelected: { backgroundColor: c.ink, borderColor: c.ink },
  segmentText: { fontSize: 13, color: c.inkMuted },
  segmentTextSelected: { color: c.surface, fontWeight: '600' },
  sheetActions: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.lg },
  cancelBtn: {
    flex: 1,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: c.ink },
  saveBtn: {
    flex: 1,
    backgroundColor: c.ink,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnDisabled: { opacity: 0.4 },
  saveText: { fontSize: 15, fontWeight: '700', color: c.surface },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
