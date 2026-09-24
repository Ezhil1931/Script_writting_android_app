import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { deleteScriptForever, restoreScript, TRASH_RETENTION } from '../db/scripts';
import { useTrash } from '../hooks/useScripts';
import { colors, radius, spacing, shadow } from '../theme/colors';
import { daysRemaining, formatDay, relativeTime } from '../utils/datetime';

const CONTENT_MAX_WIDTH = 560;

export default function TrashScreen() {
  const db = useSQLiteContext();
  const { scripts, loading, reload } = useTrash();
  const [deleteTarget, setDeleteTarget] = useState(null);

  const confirmDelete = (script) => {
    setDeleteTarget(script);
  };

  const handleRestore = async (id) => {
    await restoreScript(db, id);
    reload();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader title="Trash" onBack={() => router.back()} />

      <FlatList
        data={scripts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
        ListHeaderComponent={
          <Text style={styles.note}>
            Scripts are permanently deleted {TRASH_RETENTION.days} days after being moved to Trash.
          </Text>
        }
        ListEmptyComponent={
          loading ? null : (
            <EmptyState
              icon="🗑"
              title="Trash is empty"
              message="Deleted scripts will appear here and are removed after 10 days."
            />
          )
        }
        renderItem={({ item }) => {
          const days = daysRemaining(item.deletedAt);
          return (
            <View style={styles.card}>
              <View style={styles.cardBody}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.title || 'Untitled'}
                </Text>
                <Text style={styles.cardMeta}>
                  Deleted {relativeTime(item.deletedAt)} · {formatDay(item.deletedAt)}
                </Text>
                <Text style={[styles.cardMeta, days === 0 && { color: colors.danger }]}>
                  {days > 0 ? `${days} day${days === 1 ? '' : 's'} left before permanent deletion` : 'Deleting…'}
                </Text>
              </View>
              <View style={styles.cardActions}>
                <Pressable style={[styles.btn, styles.restoreBtn]} onPress={() => handleRestore(item.id)}>
                  <Text style={styles.restoreText}>Restore</Text>
                </Pressable>
                <Pressable style={[styles.btn, styles.deleteBtn]} onPress={() => confirmDelete(item)}>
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
        message={`"${deleteTarget?.title}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete Forever"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteScriptForever(db, deleteTarget.id);
          setDeleteTarget(null);
          reload();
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