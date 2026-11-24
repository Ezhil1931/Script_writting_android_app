import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { deleteScriptForever, restoreScript, TRASH_RETENTION } from '../db/scripts';
import { formatLook } from '../format/formatTheme';
import { formatShortLabel } from '../format/scriptFormats';
import { useTrash } from '../hooks/useScripts';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { daysRemaining, formatDay, relativeTime } from '../utils/datetime';

const CONTENT_MAX_WIDTH = 560;

export default function TrashScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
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

      {/* Pinned above the list so only the scripts scroll. */}
      <View style={[styles.noteWrap, { maxWidth: CONTENT_MAX_WIDTH }]}>
        <View style={styles.note}>
          <Ionicons name="information-circle-outline" size={18} color={colors.inkMuted} />
          <Text style={styles.noteText}>
            Scripts are permanently deleted {TRASH_RETENTION.days} days after being moved to Trash.
          </Text>
        </View>
      </View>

      <FlatList
        data={scripts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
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
          const look = formatLook(colors, item.format);
          const urgent = days <= 2;
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={[styles.cardIcon, { backgroundColor: look.bg }]}>
                  <Ionicons name={look.icon} size={20} color={look.fg} />
                </View>
                <View style={styles.cardBody}>
                  <View style={styles.titleRow}>
                    <Text style={styles.cardTitle} numberOfLines={1}>
                      {item.title || 'Untitled'}
                    </Text>
                    <View style={[styles.formatPill, { backgroundColor: look.bg }]}>
                      <Text style={[styles.formatPillText, { color: look.fg }]} numberOfLines={1}>
                        {formatShortLabel(item.format)}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.cardMeta} numberOfLines={1}>
                    Deleted {relativeTime(item.deletedAt)} · {formatDay(item.deletedAt)}
                  </Text>
                  <View style={[styles.daysChip, urgent && styles.daysChipUrgent]}>
                    <Ionicons name="time-outline" size={12} color={urgent ? colors.danger : colors.inkMuted} />
                    <Text style={[styles.daysText, urgent && styles.daysTextUrgent]}>
                      {days > 0 ? `${days} day${days === 1 ? '' : 's'} left` : 'Deleting…'}
                    </Text>
                  </View>
                </View>
              </View>
              <View style={styles.cardActions}>
                <Pressable
                  style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
                  onPress={() => handleRestore(item.id)}
                  accessibilityRole="button"
                >
                  <Ionicons name="arrow-undo-outline" size={16} color={colors.ink} />
                  <Text style={styles.btnText}>Restore</Text>
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
                  onPress={() => confirmDelete(item)}
                  accessibilityRole="button"
                >
                  <Ionicons name="trash-outline" size={16} color={colors.ink} />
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

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: 96,
  },
  noteWrap: {
    width: '100%',
    alignSelf: 'center',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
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
  cardTop: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    color: c.ink,
  },
  formatPill: {
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 0,
  },
  formatPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  cardMeta: {
    fontSize: 12,
    color: c.inkMuted,
  },
  daysChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 2,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  daysChipUrgent: {
    backgroundColor: c.dangerSoft,
  },
  daysText: {
    fontSize: 11,
    fontWeight: '600',
    color: c.inkMuted,
  },
  daysTextUrgent: {
    color: c.danger,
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.md,
    paddingVertical: 10,
    backgroundColor: c.surfaceMuted,
  },
  btnPressed: {
    opacity: 0.7,
  },
  btnText: {
    color: c.ink,
    fontWeight: '700',
    fontSize: 13,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
