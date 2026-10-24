import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { NavDrawer } from '../components/NavDrawer';

import { ScriptCard } from '../components/ScriptCard';
import { ScriptInfoSheet } from '../components/ScriptInfoSheet';
import { moveScriptToTrash, updateScriptMeta } from '../db/scripts';
import { useOnboarding } from '../hooks/useOnboarding';
import { useScripts } from '../hooks/useScripts';
import { colors, radius, spacing } from '../theme/colors';
import { OnboardingFlow } from '../components/OnboardingFlow';

const CONTENT_MAX_WIDTH = 560;

export default function HomeScreen() {
  const db = useSQLiteContext();
  const { scripts, loading, search, setSearch, reload } = useScripts();
  const [refreshing, setRefreshing] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [trashTarget, setTrashTarget] = useState(null);
  const [editingScript, setEditingScript] = useState(null);
  const [infoTitle, setInfoTitle] = useState('');
  const [infoDesc, setInfoDesc] = useState('');
  const [infoAuthor, setInfoAuthor] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const { visible: onboardingVisible, complete: completeOnboarding } = useOnboarding();
  const { width } = useWindowDimensions();
  // The "+ New Script" button is pinned to the screen bottom (outside the
  // keyboard-avoiding area), so while the keyboard is up it would sit on top of
  // the keyboard and appear to jump up. Hide it until the keyboard closes.
  const keyboardVisible = useKeyboardState((state) => state.isVisible);
  const contentWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.md * 2);

  const toggleExpanded = useCallback((id) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const searchResults = useCallback(() => {
    const q = search.trim().toLowerCase();
    if (!q) return scripts;
    return scripts.filter(
      (s) =>
        (s.title || '').toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q) ||
        (s.author || '').toLowerCase().includes(q)
    );
  }, [scripts, search]);

  const startEdit = (script) => {
    setEditingScript(script);
    setInfoTitle(script?.title || '');
    setInfoDesc(script?.description || '');
    setInfoAuthor(script?.author || '');
  };

  const saveInfo = async () => {
    if (!editingScript) return;
    try {
      await updateScriptMeta(db, editingScript.id, {
        title: infoTitle,
        description: infoDesc,
        author: infoAuthor,
      });
      setEditingScript(null);
      reload();
    } catch (_e) {
      Alert.alert('Could not save', 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <AppHeader
        title="My Scripts"
        left={
          <Pressable onPress={() => setMenuVisible(true)} hitSlop={8} style={styles.menuBtn} accessibilityLabel="Open menu">
            <Ionicons name="menu" size={22} color={colors.ink} />
          </Pressable>
        }
      />

      <NavDrawer
        visible={menuVisible}
        onRequestClose={() => setMenuVisible(false)}
        title="Key Scripts"
        items={[
          { key: 'import', icon: 'download-outline', label: 'Import script', onPress: () => router.push('/import-pick') },
          { key: 'trash', icon: 'trash-outline', label: 'Trash', onPress: () => router.push('/trash') },
          { key: 'about', icon: 'information-circle-outline', label: 'About', onPress: () => router.push('/about') },
        ]}
      />

      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.flex}>
        <TextInput
          style={[styles.search, { width: contentWidth, alignSelf: 'center' }]}
          placeholder="Search scripts…"
          placeholderTextColor={colors.inkFaint}
          value={search}
          onChangeText={setSearch}
          autoCorrect={false}
        />

        <FlatList
          data={searchResults()}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
          keyboardShouldPersistTaps="handled"
          onRefresh={async () => {
            setRefreshing(true);
            await reload();
            setRefreshing(false);
          }}
          refreshing={refreshing}
          ListEmptyComponent={
            loading ? null : (
              <EmptyState
                icon="✎"
                title={search ? 'No matching scripts' : 'No scripts yet'}
                message={
                  search
                    ? 'Try a different search.'
                    : 'Tap "+ New Script" to start writing your first screenplay.'
                }
              />
            )
          }
          renderItem={({ item }) => (
            <ScriptCard
              script={item}
              expanded={expandedId === item.id}
              onToggle={() => toggleExpanded(item.id)}
              onOpen={() => router.push(`/editor/${item.id}`)}
              onEdit={() => startEdit(item)}
              onCharacters={() => router.push(`/characters?script=${item.id}`)}
              onLocations={() => router.push(`/locations?script=${item.id}`)}
              onProps={() => router.push(`/props?script=${item.id}`)}
              onSceneBreakdown={() => router.push(`/router/${item.id}`)}
              onTrash={() => setTrashTarget(item)}
            />
          )}
        />
      </KeyboardAvoidingView>

      {keyboardVisible ? null : (
        <View style={styles.fabStack}>
          <Pressable style={styles.fab} onPress={() => router.push('/new-script')}>
            <Text style={styles.fabText}>+ New Script</Text>
          </Pressable>
        </View>
      )}

      <ConfirmDialog
        visible={!!trashTarget}
        title="Move to Trash?"
        message={`"${trashTarget?.title}" will be kept in Trash for 10 days before permanent deletion.`}
        cancelLabel="Cancel"
        confirmLabel="Move to Trash"
        onCancel={() => setTrashTarget(null)}
        onConfirm={async () => {
          if (!trashTarget) return;
          await moveScriptToTrash(db, trashTarget.id);
          setTrashTarget(null);
          reload();
        }}
      />

      <ScriptInfoSheet
        visible={!!editingScript}
        title={infoTitle}
        description={infoDesc}
        author={infoAuthor}
        onChangeTitle={setInfoTitle}
        onChangeDescription={setInfoDesc}
        onChangeAuthor={setInfoAuthor}
        onCancel={() => setEditingScript(null)}
        onSave={saveInfo}
      />
      <OnboardingFlow visible={onboardingVisible} onComplete={completeOnboarding} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  menuBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  search: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    fontSize: 14,
    color: colors.ink,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: 168,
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
  fabText: { color: colors.surface, fontSize: 15, fontWeight: '700' },
});
