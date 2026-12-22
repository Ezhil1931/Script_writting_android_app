import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AndroidSoftInputModes, KeyboardController } from 'react-native-keyboard-controller';
import { AppHeader } from '../components/AppHeader';
import { ProPassBadge } from '../components/ProPassBadge';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { HomeListSkeleton } from '../components/HomeListSkeleton';
import { NavDrawer } from '../components/NavDrawer';

import { ScriptCard } from '../components/ScriptCard';
import { ScriptInfoSheet } from '../components/ScriptInfoSheet';
import { moveScriptToTrash, updateScriptMeta } from '../db/scripts';
import { useOnboarding } from '../hooks/useOnboarding';
import { useScripts } from '../hooks/useScripts';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { OnboardingFlow } from '../components/OnboardingFlow';
// HOME NATIVE AD — remove these imports (and the marked lines) to take the ad out.
import { HOME_AD_INDEX, HomeNativeAd, canShowHomeAd, useHomeNativeAd, withHomeAd } from '../components/HomeNativeAd';
import { requestHomeNativeAd } from '../services/nativeAdService';

const CONTENT_MAX_WIDTH = 560;

export default function HomeScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const { scripts, loading, loaded, search, setSearch, reload } = useScripts();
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

  // HOME NATIVE AD — ad requests come ONLY from explicit user actions:
  //   * a Home visit (first app open, or returning from another screen):
  //     at most ONE request per visit, made once the list can show the ad
  //     (2+ scripts, so index 2 exists);
  //   * pull-to-refresh (see onRefresh below).
  // The service applies the 60-second cooldown, so an early return or refresh
  // simply keeps the current ad. No timers, no polling.
  const homeAd = useHomeNativeAd();
  const adEligible = scripts.length >= HOME_AD_INDEX && canShowHomeAd();
  const adVisitPendingRef = useRef(false);
  // A new visit starts on every focus (first open or return) and ends on blur.
  useFocusEffect(
    useCallback(() => {
      adVisitPendingRef.current = true;
      return () => {
        adVisitPendingRef.current = false;
      };
    }, [])
  );
  // Spend this visit's single request as soon as the ad can be shown (on the
  // first open the script list finishes loading a moment after focus).
  useFocusEffect(
    useCallback(() => {
      if (!adEligible || !adVisitPendingRef.current) return;
      adVisitPendingRef.current = false;
      requestHomeNativeAd();
    }, [adEligible])
  );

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
        right={<ProPassBadge />}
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
        showThemeToggle
        subtitle="Screenwriting on the go"
        items={[
          { key: 'pro-pass', icon: 'diamond-outline', label: 'Pro Pass', onPress: () => router.push('/pro-pass') },
          { key: 'import', icon: 'download-outline', label: 'Import script', hint: '.fdx or .keyscript', onPress: () => router.push('/import-pick') },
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
          // HOME NATIVE AD — one ad card, always at index 2 (the 3rd item).
          // Only once an ad has loaded, only with 2+ scripts, never inside
          // search results.
          data={
            !search.trim() && canShowHomeAd() && homeAd
              ? withHomeAd(searchResults())
              : searchResults()
          }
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
            // HOME NATIVE AD — pull-to-refresh is an explicit user action
            // (still subject to the 60-second cooldown).
            if (adEligible) requestHomeNativeAd();
          }}
          refreshing={refreshing}
          ListEmptyComponent={
            // First read of the list: shimmer cards instead of a blank screen.
            !loaded ? <HomeListSkeleton /> : loading ? null : (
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
          renderItem={({ item }) => item.__homeAd ? <HomeNativeAd /> /* HOME NATIVE AD */ : (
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
        message={`"${trashTarget?.title}" will stay in Trash for 10 days.\nAfter that, it is permanently deleted.`}
        cancelLabel="Cancel"
        confirmLabel="Move"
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

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  safe: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1 },
  menuBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  searchWrap: {
    alignSelf: 'center',
    marginBottom: spacing.md,
    justifyContent: 'center',
  },
  search: {
    backgroundColor: c.surface,
    borderRadius: radius.md,
    paddingLeft: spacing.md,
    paddingRight: 44,
    paddingVertical: 14,
    fontSize: 14,
    color: c.ink,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
  },
  searchClose: {
    position: 'absolute',
    right: 10,
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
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
  fab: {
    backgroundColor: c.ink,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  fabText: { color: c.surface, fontSize: 15, fontWeight: '700' },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
