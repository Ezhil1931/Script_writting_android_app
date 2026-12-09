import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ProPassAddButton } from '../components/ProPassAddButton';
import { useProPassActive } from '../hooks/useProPassActive';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { deleteCharacter, getCharacters } from '../db/characters';
import { getScript } from '../db/scripts';
import { formatLook } from '../format/formatTheme';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;

export default function CharactersScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { script: scriptId } = useLocalSearchParams();
  const passActive = useProPassActive();
  const [script, setScript] = useState(null);
  const [characters, setCharacters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const reloadRef = useRef(null);

  const reload = useCallback(async () => {
    if (!scriptId) return;
    try {
      setLoading(true);
      const [s, rows] = await Promise.all([getScript(db, scriptId), getCharacters(db, scriptId)]);
      setScript(s);
      setCharacters(rows);
    } catch (_e) {
      Alert.alert('Could not load characters', 'Please try again.', [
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

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteCharacter(db, deleteTarget.id);
      setDeleteTarget(null);
      await reload();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <AppHeader
        title="Characters"
        subtitle={script?.title}
        onBack={() => router.back()}
      />

      <FlatList
        data={characters}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={colors.accent} style={styles.loading} />
          ) : (
            <EmptyState
              ionIcon="people-outline"
              title={script ? `No characters in ${script.title}` : 'No characters yet'}
              message="Add character profiles to build your cast."
            />
          )
        }
        renderItem={({ item }) => {
          const look = formatLook(colors, script?.format ?? 'film');
          const rows = [
            ['Role', item.role],
            ['Age', item.age],
            ['Relationship', item.relationship],
            ['Personality', item.details],
          ].filter(([, value]) => value);
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={[styles.avatar, { backgroundColor: look.bg }]}>
                  <Text style={[styles.avatarText, { color: look.fg }]}>
                    {String(item.name).trim().charAt(0).toUpperCase() || '?'}
                  </Text>
                </View>
                <View style={styles.cardHead}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>
                </View>
                <Pressable
                  onPress={() => router.push(`/character-form?script=${scriptId}&id=${item.id}`)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${item.name}`}
                >
                  <Ionicons name="pencil" size={16} color={colors.inkMuted} />
                </Pressable>
                <Pressable
                  onPress={() => setDeleteTarget(item)}
                  hitSlop={8}
                  style={({ pressed }) => [styles.iconBtn, styles.iconBtnDanger, pressed && styles.iconBtnPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.name}`}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </Pressable>
              </View>

              {rows.length > 0 ? (
                <View style={styles.rows}>
                  {rows.map(([label, value]) => (
                    <View key={label} style={styles.infoRow}>
                      <Text style={[styles.sectionLabel, { color: look.fg }]}>{label}</Text>
                      <Text style={[styles.sectionValue, label === 'Role' && styles.roleValue]}>{value}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        }}
      />

      {/* A footer bar of its own under the list (not floating over it), so the
          cards scroll up to the bar and never slide behind the button. */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
        <View style={styles.fabStack}>
          {!loading && passActive === false ? (
            <Text style={styles.freeHint}>
              {characters.length === 0
                ? 'First one free · More with Pro Pass'
                : 'Pro Pass to add more'}
            </Text>
          ) : null}
          <ProPassAddButton label="+ Add Character" style={styles.fab} textStyle={styles.fabText}
            free={characters.length === 0} disabled={!scriptId}
            onAdd={() => router.push(`/character-form?script=${scriptId}`)} />
        </View>
      </View>

      <ConfirmDialog
        visible={!!deleteTarget}
        title="Delete character?"
        message={`"${deleteTarget?.name}" will be permanently removed from this script's characters.`}
        cancelLabel="Cancel"
        confirmLabel="Delete"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        confirmBusy={deleting}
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
  loading: {
    marginTop: spacing.xl,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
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
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '800',
  },
  cardHead: {
    flex: 1,
    gap: 8,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: c.ink,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
    color: c.inkMuted,
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  iconBtnDanger: {
    backgroundColor: c.dangerSoft,
  },
  iconBtnPressed: {
    opacity: 0.7,
  },
  rows: {
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
    gap: spacing.sm,
  },
  infoRow: {
    gap: 1,
  },
  // Labels are small, spaced capitals in the format colour; the data under them
  // is larger, regular-weight ink, so the two never read alike.
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: c.accentDeep,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 2,
  },
  sectionValue: {
    fontSize: 14,
    fontWeight: '400',
    color: c.ink,
    lineHeight: 20,
  },
  // Role is the main line of a character, so it reads larger than the rest.
  roleValue: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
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
  fabText: {
    color: c.surface,
    fontSize: 15,
    fontWeight: '700',
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
