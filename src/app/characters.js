import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { deleteCharacter, getCharacters } from '../db/characters';
import { getScript } from '../db/scripts';
import { colors, radius, spacing, shadow } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;

function metaParts(char) {
  const parts = [];
  if (char.gender) parts.push(char.gender);
  if (char.age) parts.push(char.age);
  return parts;
}

export default function CharactersScreen() {
  const db = useSQLiteContext();
  const { script: scriptId } = useLocalSearchParams();
  const [script, setScript] = useState(null);
  const [characters, setCharacters] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const reload = useCallback(async () => {
    if (!scriptId) return;
    try {
      setLoading(true);
      const [s, rows] = await Promise.all([getScript(db, scriptId), getCharacters(db, scriptId)]);
      setScript(s);
      setCharacters(rows);
    } catch (_e) {
      // Keep last known state; list will retry on next focus.
    } finally {
      setLoading(false);
    }
  }, [db, scriptId]);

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
              icon="🧑‍🎤"
              title={script ? `No characters in ${script.title}` : 'No characters yet'}
              message={'Tap "+ New Character" to start building the cast.'}
            />
          )
        }
        renderItem={({ item }) => {
          const meta = metaParts(item);
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.cardIcon}>
                  <Ionicons name="person-outline" size={20} color={colors.accentDeep} />
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  {item.name}
                </Text>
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
                  style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.name}`}
                >
                  <Ionicons name="trash-outline" size={16} color={colors.danger} />
                </Pressable>
              </View>

              {meta.length > 0 ? (
                <Text style={styles.meta} numberOfLines={1}>
                  {meta.join(' • ')}
                </Text>
              ) : null}
              
              <View style={styles.sectionContainer}>
                {item.role ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>ROLE</Text>
                    <Text style={styles.sectionValue}>{item.role}</Text>
                  </View>
                ) : null}
                
                {item.relationship ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>RELATIONSHIP</Text>
                    <Text style={styles.sectionValue}>{item.relationship}</Text>
                  </View>
                ) : null}
                
                {item.details ? (
                  <View style={styles.section}>
                    <Text style={styles.sectionLabel}>PERSONALITY</Text>
                    <Text style={styles.sectionValue}>{item.details}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        }}
      />

      <View style={styles.fabStack}>
        <Pressable
          style={styles.fab}
          onPress={() => scriptId && router.push(`/character-form?script=${scriptId}`)}
        >
          <Text style={styles.fabText}>+ New Character</Text>
        </Pressable>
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

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  loading: {
    marginTop: spacing.xl,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: 168,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadow.card,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  name: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  iconBtnPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  meta: {
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: spacing.sm,
    marginLeft: spacing.md + 36,
  },
  details: {
    fontSize: 13,
    lineHeight: 18,
    color: colors.inkFaint,
    marginTop: 4,
    marginLeft: spacing.md + 36,
  },
  relationship: {
    fontSize: 13,
    color: colors.inkMuted,
    marginTop: 4,
    marginLeft: spacing.md + 36,
  },
  sectionContainer: {
    marginTop: spacing.sm,
    marginLeft: spacing.md + 36,
  },
  section: {
    marginBottom: spacing.sm,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
    textDecorationLine: 'underline',
  },
  sectionValue: {
    fontSize: 13,
    color: colors.ink,
    lineHeight: 18,
  },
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
  fabText: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: '700',
  },
});