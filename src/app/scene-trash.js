import { useSQLiteContext } from 'expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { TRASH_RETENTION } from '../db/scripts';
import { deleteSceneFromTrashForever, listSceneTrash, purgeExpiredSceneTrash, restoreSceneFromTrash } from '../db/scenes';
import { colors, radius, spacing, shadow } from '../theme/colors';
import { daysRemaining, formatDay, relativeTime } from '../utils/datetime';

const CONTENT_MAX_WIDTH = 560;

export default function SceneTrashScreen() {
  const db = useSQLiteContext();
  const { script } = useLocalSearchParams();
  const scriptId = typeof script === 'string' ? script : '';
  const [items, setItems] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);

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

  const handleRestore = async (id) => {
    if (busyId) return;
    setBusyId(id);
    try {
      await restoreSceneFromTrash(db, id);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = (item) => setDeleteTarget(item);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader
        title="Deleted Scenes"
        onBack={() => router.back()}
        right={
          <Pressable onPress={refresh} hitSlop={8} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel="Refresh">
            <Ionicons name="refresh" size={18} color={colors.inkMuted} />
          </Pressable>
        }
      />

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
        ListHeaderComponent={
          <Text style={styles.note}>
            Deleted scenes are kept for {TRASH_RETENTION.days} days and can be restored to their original position.
          </Text>
        }
        ListEmptyComponent={
          loaded ? (
            <EmptyState
              icon="🗑"
              title="No deleted scenes"
              message="Scenes you delete will appear here and can be restored for 10 days."
            />
          ) : null
        }
        renderItem={({ item }) => {
          const days = daysRemaining(item.deletedAt);
          return (
            <View style={styles.card}>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.name || item.heading || 'Untitled scene'}
                </Text>
                <Text style={styles.cardHeading} numberOfLines={1}>{item.heading}</Text>
                <Text style={styles.cardMeta}>
                  Scene {item.position + 1} · Deleted {relativeTime(item.deletedAt)} · {formatDay(item.deletedAt)}
                </Text>
                <Text style={[styles.cardMeta, days === 0 && { color: colors.danger }]}>
                  {days > 0 ? `${days} day${days === 1 ? '' : 's'} left before permanent deletion` : 'Deleting…'}
                </Text>
              </View>
              <View style={styles.cardActions}>
                <Pressable
                  style={[styles.btn, styles.restoreBtn, busyId === item.id && styles.btnDisabled]}
                  onPress={() => handleRestore(item.id)}
                  disabled={busyId != null}
                >
                  <Text style={styles.restoreText}>Restore</Text>
                </Pressable>
                <Pressable
                  style={[styles.btn, styles.deleteBtn, busyId === item.id && styles.btnDisabled]}
                  onPress={() => confirmDelete(item)}
                  disabled={busyId != null}
                >
                  <Text style={styles.deleteText}>Delete Forever</Text>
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

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    padding: spacing.md,
    paddingBottom: 96,
  },
  note: {
    fontSize: 12,
    color: colors.inkMuted,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadow.card,
  },
  cardBody: {
    marginBottom: spacing.sm,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 2,
  },
  cardHeading: {
    fontFamily: 'CourierPrime-Bold',
    fontSize: 12,
    color: colors.editorInk,
    textTransform: 'uppercase',
  },
  cardMeta: {
    fontSize: 12,
    color: colors.inkMuted,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    borderRadius: radius.sm,
    paddingVertical: 10,
  },
  btnDisabled: { opacity: 0.5 },
  restoreBtn: {
    backgroundColor: colors.accentSoft,
  },
  restoreText: {
    color: colors.accentDeep,
    fontWeight: '700',
    fontSize: 13,
  },
  deleteBtn: {
    backgroundColor: colors.dangerSoft,
  },
  deleteText: {
    color: colors.danger,
    fontWeight: '700',
    fontSize: 13,
  },
});