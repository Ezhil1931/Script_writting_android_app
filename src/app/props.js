// Props overview — scene-based view.
// Props exist because scenes reference them. This screen shows every prop
// referenced by at least one scene, with the scenes that use it.
// Props are added from inside scenes; editing details is done here.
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
import { getProps, deleteProp } from '../db/props';
import { getScript } from '../db/scripts';
import { getAllSceneMetadataForScript } from '../db/sceneMetadata';
import { formatLook } from '../format/formatTheme';
import { getScriptFormat } from '../format/scriptFormats';
import {
  normalizePropStatus,
  propStatusLabel,
} from '../models/props';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;

export default function PropsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { script: scriptId } = useLocalSearchParams();
  const passActive = useProPassActive();
  const [script, setScript] = useState(null);
  // Each item: { prop, scenes: [{num, name, id}] }
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  // The script's format colour tints the small parts; text stays black.
  const look = formatLook(colors, script?.format ?? 'film');
  const noun = getScriptFormat(script?.format ?? 'film').panel.headingLabel;

  const reloadRef = useRef(null);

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
        (b) => b.type === getScriptFormat(s?.format).headingKey && b.text.trim()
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
      Alert.alert('Could not load props', 'Please try again.', [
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
            <View style={styles.hint}>
              <Ionicons name="information-circle-outline" size={15} color={look.fg} />
              <Text style={styles.hintText} numberOfLines={1}>
                Props are added inside scenes — tap a scene.
              </Text>
            </View>
          ) : null
        }
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={styles.loading} />
          ) : (
            <EmptyState
              ionIcon="cube-outline"
              title="No props in use"
              message="Open a scene from the Scene Navigator and add props from Scene Details."
            />
          )
        }
        renderItem={({ item }) => {
          const { prop, scenes } = item;
          const st = normalizePropStatus(prop.status);
          const usageText = scenes.length === 0
            ? `Not used in any ${noun.toLowerCase()}`
            : `Used in ${scenes.length} ${noun.toLowerCase()}${scenes.length === 1 ? '' : 's'}`;
          return (
            <View style={styles.card}>
              {/* Top: icon + name + status badge */}
              <View style={styles.cardHeader}>
                <View style={[styles.iconWrap, { backgroundColor: look.bg }]}>
                  <Ionicons name="cube-outline" size={18} color={look.fg} />
                </View>
                <View style={styles.titleBlock}>
                  <Text style={styles.cardTitle} numberOfLines={1}>{prop.name}</Text>
                </View>
                <View style={styles.actionBtns}>
                  <Pressable
                    onPress={() => router.push(`/prop-form?script=${scriptId}&id=${prop.id}`)}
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
              <View style={styles.usageRow}>
                <Text style={[styles.usageText, styles.usageFlex, { color: look.fg }]}>{usageText}</Text>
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
        title="Remove prop?"
        message={`"${deleteTarget?.name}" will be removed from this script.\n${noun}s using it will be unlinked.`}
        icon="cube-outline"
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
          <ProPassAddButton label="+ Add Prop" style={styles.fab} textStyle={styles.fabText}
            free={items.length === 0} disabled={!scriptId}
            onAdd={() => router.push(`/prop-form?script=${scriptId}`)} />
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
  statusBadge: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: 3 },
  statusNotReady: { backgroundColor: c.accentSoft },
  statusReady: { backgroundColor: c.successSoft },
  statusNA: { backgroundColor: c.surfaceMuted },
  statusText: { fontSize: 11, fontWeight: '600' },
  statusTextNotReady: { color: c.accentDeep },
  statusTextReady: { color: c.success },
  statusTextNA: { color: c.inkMuted },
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
  usageFlex: { flex: 1, marginBottom: 0 },
  usageText: { fontSize: 11, fontWeight: '800', color: c.inkMuted, marginBottom: spacing.sm, textTransform: 'uppercase', letterSpacing: 0.8 },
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
  segmentRow: { flexDirection: 'row', gap: spacing.sm },
  segment: {
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    paddingVertical: 8,
    paddingHorizontal: spacing.lg,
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
