import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AndroidSoftInputModes, KeyboardController } from 'react-native-keyboard-controller';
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
  const insets = useSafeAreaInsets();
  // The "+ New Script" button sits at the bottom of the screen. On this screen the
  // window is told NOT to resize for the keyboard (see the focus effect below), so
  // the button never moves: it just stays at the bottom edge, under the keyboard,
  // and is there again the moment the keyboard closes. No hiding, no showing, so
  // nothing can flicker. The list gets the keyboard's height as bottom padding
  // instead, so every result can still be scrolled into view.
  const searchRef = useRef(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const closeSearch = () => {
    setSearch('');
    searchRef.current?.blur();
    setSearchFocused(false);
    Keyboard.dismiss();
  };
  const contentWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.md * 2);

  // Coming back from a screen that left the keyboard open (e.g. New Script),
  // make sure no stale keyboard state hides the footer or shrinks the list.
  useFocusEffect(
    useCallback(() => {
      KeyboardController.dismiss();
      // Keep the window at full size while the keyboard is up (this screen only).
      KeyboardController.setInputMode(AndroidSoftInputModes.SOFT_INPUT_ADJUST_NOTHING);
      return () => KeyboardController.setDefaultMode();
    }, [])
  );

  // The Edit Info popup is its own window and lifts itself above the keyboard
  // the normal way, so the window may resize while it is open.
  useEffect(() => {
    if (editingScript) KeyboardController.setDefaultMode();
    else KeyboardController.setInputMode(AndroidSoftInputModes.SOFT_INPUT_ADJUST_NOTHING);
  }, [editingScript]);

  const toggleExpanded =useCallback((id) => {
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
        brand
        subtitle="Screenwriting on the go"
        items={[
          { key: 'import', icon: 'download-outline', label: 'Import script', onPress: () => router.push('/import-pick') },
          { key: 'trash', icon: 'trash-outline', label: 'Trash', onPress: () => router.push('/trash') },
          { key: 'about', icon: 'information-circle-outline', label: 'About', onPress: () => router.push('/about') },
        ]}
      />

      {/* The window already resizes for the keyboard (softwareKeyboardLayoutMode
          "resize"), so a padding KeyboardAvoidingView here double-shrank the list
          and stayed shrunk when the keyboard closed during navigation. */}
      <View style={styles.flex}>
        <View style={[styles.searchWrap, { width: contentWidth }]}>
          <TextInput
            ref={searchRef}
            style={styles.search}
            placeholder="Search scripts…"
            placeholderTextColor={colors.inkFaint}
            value={search}
            onChangeText={setSearch}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            autoCorrect={false}
          />
          {searchFocused || search ? (
            <Pressable
              onPress={closeSearch}
              hitSlop={10}
              style={styles.searchClose}
              accessibilityRole="button"
              accessibilityLabel="Close search"
            >
              <Ionicons name="close" size={16} color={colors.inkMuted} />
            </Pressable>
          ) : null}
        </View>

        <FlatList
          data={searchResults()}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[
            styles.list,
            { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' },
            keyboardHeight > 0 && { paddingBottom: keyboardHeight + spacing.md },
          ]}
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
              onScriptDetails={() => router.push(`/script-details?script=${item.id}`)}
              onTrash={() => setTrashTarget(item)}
            />
          )}
        />
      </View>

      {/* A footer bar of its own under the list (not floating over it), so the
          scripts scroll up to the bar and never slide behind the button. */}
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
          <View style={styles.fabStack}>
            <Pressable style={styles.fab} onPress={() => router.push('/new-script')}>
              <Text style={styles.fabText}>+ New Script</Text>
            </Pressable>
          </View>
      </View>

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
  searchWrap: {
    alignSelf: 'center',
    marginBottom: spacing.md,
    justifyContent: 'center',
  },
  search: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: 44,
    paddingVertical: 14,
    fontSize: 14,
    color: colors.ink,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  searchClose: {
    position: 'absolute',
    right: 10,
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  footer: {
    backgroundColor: colors.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  fabStack: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH - spacing.md * 2,
    minWidth: 220,
  },
  fab: {
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  fabText: { color: colors.surface, fontSize: 15, fontWeight: '700' },
});
