import { useSQLiteContext } from 'expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { getScript, TRASH_RETENTION } from '../db/scripts';
import { getScriptFormat } from '../format/scriptFormats';
import { deleteSceneFromTrashForever, listSceneTrash, purgeExpiredSceneTrash, restoreSceneFromTrash } from '../db/scenes';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { daysRemaining, formatDay, relativeTime } from '../utils/datetime';

const CONTENT_MAX_WIDTH = 560;

export default function SceneTrashScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const { script } = useLocalSearchParams();
  const scriptId = typeof script === 'string' ? script : '';
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [scriptInfo, setScriptInfo] = useState(null);
  // Audio calls them sections; every other format says scene.
  const noun = getScriptFormat(scriptInfo?.format ?? 'film').panel.headingLabel;
  const nounLower = noun.toLowerCase();

  const refresh = useCallback(() => {
    if (!scriptId) return Promise.resolve();
    return listSceneTrash(db, scriptId).then((rows) => {
      setItems(rows);
      setLoaded(true);
    });
  }, [db, scriptId]);

  useEffect(() => {
    purgeExpiredSceneTrash(db).then(refresh).catch(() => {});
  }, [db, refresh]);

  useEffect(() => {
    if (!scriptId) return;
    getScript(db, scriptId)
      .then(setScriptInfo)
      .catch(() => {});
  }, [db, scriptId]);

  const handleRestore = async (id) => {
    if (busyId) return;
    setBusyId(id);
    try {
      const restored = await restoreSceneFromTrash(db, id);
      if (!restored) {
        Alert.alert(
          `Could not restore the ${nounLower}`,
          `Its script no longer exists, or the saved ${nounLower} could not be read.`
        );
      }
      await refresh();
    } catch (e) {
      Alert.alert(`Could not restore the ${nounLower}`, e?.message || 'Something went wrong.');
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = (item) => setDeleteTarget(item);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader
        title={`Deleted ${noun}s`}
        subtitle={scriptInfo?.title}
        onBack={() => router.back()}
      />

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
        ListHeaderComponent={
          <View style={styles.note}>
            <Ionicons name="information-circle-outline" size={18} color={colors.inkMuted} />
            <Text style={styles.noteText}>
              Deleted {nounLower}s are kept for {TRASH_RETENTION.days} days and can be restored to their original position.
            </Text>
          </View>
        }
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              icon="🗑"
              title={`No deleted ${nounLower}s`}
              message={`${noun}s you delete will appear here and can be restored for 10 days.`}
            />
          ) : null
        }
        renderItem={({ item }) => {
          const days = daysRemaining(item.deletedAt);
          const urgent = days <= 2;
          const hasName = !!(item.name && item.name.trim());
          const place = Number.isFinite(item.position) ? item.position + 1 : null;
          return (
            <View style={styles.card}>
              <Text style={styles.kicker}>{place ? `${noun} ${place}` : noun}</Text>
              <Text style={styles.cardTitle} numberOfLines={2}>
                {hasName ? item.name : item.heading || `Untitled ${nounLower}`}
              </Text>
              {hasName && item.heading ? (
                <Text style={styles.cardHeading} numberOfLines={1}>
                  {item.heading}
                </Text>
              ) : null}
              <Text style={styles.cardMeta}>
                Deleted {relativeTime(item.deletedAt)} · {formatDay(item.deletedAt)}
              </Text>
              {/* Own line under the details, so a long title or heading never
                  pushes it around. */}
              <View style={[styles.daysChip, urgent && styles.daysChipUrgent]}>
                <Text style={[styles.days, urgent && styles.daysUrgent]}>
                  {days > 0 ? `${days} day${days === 1 ? '' : 's'} left` : 'Deleting…'}
                </Text>
              </View>
              <View style={styles.cardActions}>
                <Pressable
                  style={({ pressed }) => [styles.btn, busyId === item.id && styles.btnDisabled, pressed && styles.btnPressed]}
                  onPress={() => handleRestore(item.id)}
                  disabled={busyId != null}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnText}>Restore</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.btn, busyId === item.id && styles.btnDisabled, pressed && styles.btnPressed]}
                  onPress={() => confirmDelete(item)}
                  disabled={busyId != null}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnText}>Delete Forever</Text>
                </Pressable>
              </View>
            </View>
          );
        }}
      />

      <ConfirmDialog
        visible={!!deleteTarget}
        title="Delete Forever?"
        message={`"${deleteTarget?.name || deleteTarget?.heading || 'This scene'}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete Forever"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteSceneFromTrashForever(db, deleteTarget.id);
          setDeleteTarget(null);
          await refresh();
        }}
      />
    </SafeAreaView>
  );
}

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  list: {
    padding: spacing.md,
    paddingBottom: 96,
  },
  // Soft info banner, as wide as the cards below it.
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  noteText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: c.inkMuted,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
  },
  daysChip: {
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  daysChipUrgent: {
    backgroundColor: c.dangerSoft,
  },
  kicker: {
    marginBottom: 4,
    fontSize: 11,
    fontWeight: '800',
    color: c.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  days: {
    fontSize: 12,
    fontWeight: '600',
    color: c.inkMuted,
  },
  daysUrgent: {
    color: c.danger,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: c.ink,
    lineHeight: 22,
  },
  cardHeading: {
    fontFamily: 'CourierPrime-Bold',
    fontSize: 12,
    color: c.inkMuted,
    textTransform: 'uppercase',
    marginTop: 2,
  },
  cardMeta: {
    fontSize: 12,
    color: c.inkMuted,
    marginTop: 6,
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: 10,
    backgroundColor: c.surfaceMuted,
  },
  btnPressed: { opacity: 0.7 },
  btnDisabled: { opacity: 0.5 },
  btnText: {
    color: c.ink,
    fontWeight: '700',
    fontSize: 13,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
