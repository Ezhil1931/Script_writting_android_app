import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EmptyState } from '../components/EmptyState';
import { MenuSheet } from '../components/MenuSheet';
import { NavDrawer } from '../components/NavDrawer';
import { ScriptCard } from '../components/ScriptCard';
import { ScriptInfoSheet } from '../components/ScriptInfoSheet';
import { moveScriptToTrash, updateScriptMeta } from '../db/scripts';
import { useScripts } from '../hooks/useScripts';
import { importScriptFromDocumentPicker } from '../importers/importService';
import { colors, radius, spacing } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;

export default function HomeScreen() {
  const db = useSQLiteContext();
  const { scripts, loading, search, setSearch, reload } = useScripts();
  const [menuScript, setMenuScript] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [importing, setImporting] = useState(false);
  const [trashTarget, setTrashTarget] = useState(null);
  const [editingScript, setEditingScript] = useState(null);
  const [infoTitle, setInfoTitle] = useState('');
  const [infoDesc, setInfoDesc] = useState('');
  const [infoAuthor, setInfoAuthor] = useState('');
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.md * 2);

  const handleImport = async () => {
    if (importing) return;
    setImporting(true);
    try {
      const id = await importScriptFromDocumentPicker(db);
      if (id) {
        reload();
        router.push(`/editor/${id}`);
      }
    } catch (e) {
      Alert.alert('Import failed', (e && e.message) || 'Please try again.');
    } finally {
      setImporting(false);
    }
  };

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

  const confirmTrash = (script) => {
    setMenuScript(null);
    setTrashTarget(script);
  };

  const startEdit = (script) => {
    setMenuScript(null);
    setEditingScript(script);
    setInfoTitle(script?.title || '');
    setInfoDesc(script?.description || '');
    setInfoAuthor(script?.author || '');
  };

  // Saves the edited information to the same script and refreshes the list so
  // the updates appear immediately on this page (and everywhere it loads).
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
          { key: 'router', icon: 'map-outline', label: 'Scene Navigator', onPress: () => router.push('/router') },
          { key: 'trash', icon: 'trash-outline', label: 'Trash', onPress: () => router.push('/trash') },
          { key: 'about', icon: 'information-circle-outline', label: 'About', onPress: () => router.push('/about') },
        ]}
      />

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
            onOpen={() => router.push(`/editor/${item.id}`)}
            onMenu={() => setMenuScript(item)}
          />
        )}
      />

      <View style={styles.fabStack} pointerEvents={importing ? 'box-none' : 'auto'}>
        <Pressable style={styles.fab} onPress={() => router.push('/new-script')}>
          <Text style={styles.fabText}>+ New Script</Text>
        </Pressable>

        <Pressable
          style={[styles.fab, importing && styles.fabDisabled]}
          onPress={handleImport}
          disabled={importing}
          accessibilityRole="button"
          accessibilityLabel="Import Script"
        >
          {importing ? (
            <View style={styles.importRow}>
              <ActivityIndicator size="small" color={colors.surface} />
              <Text style={styles.fabText}>Importing…</Text>
            </View>
          ) : (
            <View style={styles.importRow}>
              <Ionicons name="document-outline" size={18} color={colors.surface} />
              <Text style={styles.fabText}>Import Script</Text>
            </View>
          )}
        </Pressable>
      </View>

      <MenuSheet
        visible={!!menuScript}
        onClose={() => setMenuScript(null)}
        title={menuScript?.title}
        options={[
          {
            label: 'Open',
            onPress: () => menuScript && router.push(`/editor/${menuScript.id}`),
          },
          { label: 'Move to Trash', destructive: true, onPress: () => confirmTrash(menuScript) },
          { label: 'Edit', onPress: () => startEdit(menuScript) },
        ]}
      />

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
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  trashBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  trashText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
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
    paddingVertical: 10,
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
    gap: spacing.sm,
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
  fabDisabled: {
    opacity: 0.85,
  },
  importRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fabText: {
    color: colors.surface,
    fontSize: 15,
    fontWeight: '700',
  },
});