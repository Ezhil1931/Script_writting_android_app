import { useSQLiteContext } from 'expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../../components/AppHeader';
import { CharactersSection } from '../../components/CharactersSection';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EditorSearchBar } from '../../components/EditorSearchBar';
import { ElementToolbar } from '../../components/ElementToolbar';
import { ExportSheet } from '../../components/ExportSheet';
import { MenuSheet } from '../../components/MenuSheet';
import { NavDrawer } from '../../components/NavDrawer';
import { ScriptInfoSheet } from '../../components/ScriptInfoSheet';
import { updateScriptBlocks, updateScriptMeta, moveScriptToTrash } from '../../db/scripts';
import { exportScript } from '../../exporters/exportService';
import { SCREENPLAY_FORMATS, buildBlockStyle } from '../../format/screenplayFormats';
import { useHistory } from '../../hooks/useHistory';
import { useScript } from '../../hooks/useScripts';
import {
  applyCapitalization,
  buildSearchSegments,
  createBlock,
  ELEMENTS,
  extractCharacters,
  findMatches,
  parseBlocks,
  SMART_NEXT,
} from '../../models/screenplay';
import { colors, radius, spacing, shadow } from '../../theme/colors';

const SAVE_DELAY = 500;
const PAGE_MAX_WIDTH = 460;
const TOOLBAR_HEIGHT = 56;

// In scene-only mode the editor shows a single scene: its Scene Heading plus
// everything up to the next Scene Heading. These helpers slice that scene out
// and re-merge it back into the full screenplay so edits persist in place
// without creating a separate copy or touching other scenes.
function sliceScene(blocks, sceneId) {
  const start = blocks.findIndex((b) => b.id === sceneId);
  if (start < 0) return blocks;
  const end = blocks.findIndex(
    (b, i) => i > start && b.type === ELEMENTS.SCENE_HEADING && b.text.trim()
  );
  return blocks.slice(start, end < 0 ? blocks.length : end);
}

function mergeScene(full, sceneId, sceneBlocks) {
  const start = full.findIndex((b) => b.id === sceneId);
  if (start < 0) return full;
  const end = full.findIndex(
    (b, i) => i > start && b.type === ELEMENTS.SCENE_HEADING && b.text.trim()
  );
  const next = end < 0 ? full.length : end;
  return [...full.slice(0, start), ...sceneBlocks, ...full.slice(next)];
}

export default function EditorScreen() {
  const db = useSQLiteContext();
  const { id, focus, scene } = useLocalSearchParams();
  const scriptId = String(id);
  const sceneId = scene ? String(scene) : null;
  const { script, loading } = useScript(scriptId);
  const { width } = useWindowDimensions();
  const pageWidth = Math.min(PAGE_MAX_WIDTH, width - spacing.md * 2);

  const history = useHistory([]);
  const blocks = history.value;

  // Per-screenplay unique character list, recomputed whenever blocks change
  // so add/remove/rename automatically updates the list.
  const characters = useMemo(() => extractCharacters(blocks), [blocks]);
  const [charactersExpanded, setCharactersExpanded] = useState(false);
  const toggleCharacters = useCallback(() => {
    setCharactersExpanded((v) => !v);
  }, []);

  const [focusedIndex, setFocusedIndex] = useState(0);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [exporting, setExporting] = useState(null);
  const [exportVisible, setExportVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [infoVisible, setInfoVisible] = useState(false);
  const [trashConfirmVisible, setTrashConfirmVisible] = useState(false);
  const [infoTitle, setInfoTitle] = useState('');
  const [infoDesc, setInfoDesc] = useState('');
  const [infoAuthor, setInfoAuthor] = useState('');
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatch, setActiveMatch] = useState(0);
  const [kbHeight, setKbHeight] = useState(0);
  const keyboardBottom = Platform.OS === 'ios' ? kbHeight : 0;

  const inputRefs = useRef({});
  const blockYs = useRef({});
  const scrollRef = useRef(null);
  const blocksRef = useRef(blocks);
  const fullRef = useRef(null);
  const saveTimer = useRef(null);
  const savePending = useRef(false);
  const seqRef = useRef(0);
  const focusBlockRef = useRef(focus ? String(focus) : null);

  const nextSeq = () => (seqRef.current += 1);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const resetHistory = history.reset;

  useEffect(() => {
    if (!loading && script) {
      const parsed = parseBlocks(script.content);
      fullRef.current = parsed;
      const working = sceneId ? sliceScene(parsed, sceneId) : parsed;
      resetHistory(working);
      const initialise = () => {
        setFocusedIndex(0);
        setSaveState('idle');
        setInfoTitle(script.title || '');
        setInfoDesc(script.description || '');
        setInfoAuthor(script.author || '');
        if (focusBlockRef.current) {
          const idx = working.findIndex((b) => b.id === focusBlockRef.current);
          focusBlockRef.current = null;
          if (idx >= 0) {
            setFocusedIndex(idx);
            setTimeout(() => {
              const y = blockYs.current[idx];
              if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 80), animated: false });
            }, 180);
          }
        }
      };
      const raf = requestAnimationFrame(initialise);
      return () => cancelAnimationFrame(raf);
    }
  }, [loading, script, resetHistory, sceneId]);

  const persist = useCallback(async () => {
    savePending.current = true;
    setSaveState('saving');
    try {
      let payload = blocksRef.current;
      if (sceneId && fullRef.current) {
        fullRef.current = mergeScene(fullRef.current, sceneId, blocksRef.current);
        payload = fullRef.current;
      }
      await updateScriptBlocks(db, scriptId, payload);
      savePending.current = false;
      setSaveState('saved');
    } catch (e) {
      console.warn('save error', e);
      savePending.current = false;
      setSaveState('error');
    }
  }, [db, scriptId, sceneId]);

  const scheduleSave = useCallback(() => {
    setSaveState('saving');
    savePending.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persist, SAVE_DELAY);
  }, [persist]);

  const flushSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (savePending.current) persist();
  }, [persist]);

  // Save on app background, navigation leave and keyboard close.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flushSave();
    });
    const kb = Keyboard.addListener('keyboardDidHide', flushSave);
    return () => {
      sub.remove();
      kb.remove();
      flushSave();
    };
  }, [flushSave]);

  // Track the on-screen keyboard height so the element toolbar always sits
  // just above it, on every platform and screen size.
  useEffect(() => {
    const show = (e) => setKbHeight(e?.endCoordinates?.height ?? 0);
    const hide = () => setKbHeight(0);
    const subs = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
    ];
    return () => {
      subs.forEach((s) => s.remove());
    };
  }, []);

  const commitBlocks = useCallback(
    (updater, session) => {
      const next = typeof updater === 'function' ? updater(blocksRef.current) : updater;
      blocksRef.current = next;
      history.setValue(next, { session });
      scheduleSave();
    },
    [history, scheduleSave]
  );

  const updateBlockText = (index, text) => {
    commitBlocks(
      (prev) => prev.map((b, i) => (i === index ? { ...b, text } : b)),
      `text:${index}:${prevTextSessionId(blocks[index])}`
    );
  };

  // Session key: same block id keeps one undo step per typing burst.
  const prevTextSessionId = (block) => block?.id ?? 'none';

  const changeElement = (type) => {
    const idx = blocks.length ? Math.min(focusedIndex, blocks.length - 1) : -1;
    if (idx < 0) {
      commitBlocks((prev) => [...prev, createBlock(type)], `new:${type}`);
      setFocusedIndex(0);
      return;
    }
    commitBlocks(
      (prev) =>
        prev.map((b, i) =>
          i === idx ? { ...b, type, text: applyCapitalization(type, b.text) } : b
        ),
      `type:${idx}:${nextSeq()}`
    );
  };

  const focusInput = (blockId) => {
    requestAnimationFrame(() => {
      const ref = inputRefs.current[blockId];
      ref?.focus?.();
    });
  };

  const handleEnterAt = (index, rightText = '') => {
    const current = blocks[index];
    if (!current) return;
    const nextType = SMART_NEXT[current.type] ?? ELEMENTS.ACTION;
    let newBlock;
    let newIndex = index + 1;
    commitBlocks(
      (prev) => {
        newBlock = createBlock(nextType, applyCapitalization(nextType, rightText));
        const out = prev.slice();
        out.splice(newIndex, 0, newBlock);
        return out;
      },
      `enter:${index}:${nextSeq()}`
    );
    setFocusedIndex(newIndex);
    focusInput(newBlock?.id);
  };

  const handleBackspaceOnEmpty = (index) => {
    if (index === 0) return;
    commitBlocks((prev) => prev.filter((_, i) => i !== index), `merge:${index}:${nextSeq()}`);
    const targetIndex = index - 1;
    const target = blocks[targetIndex];
    setFocusedIndex(targetIndex);
    focusInput(target?.id);
    onFocusBlock(targetIndex);
  };

  const onFocusBlock = (index) => {
    setFocusedIndex(index);
    setTimeout(() => {
      const y = blockYs.current[index];
      if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 100), animated: true });
    }, 60);
  };

  const handleUndo = () => {
    if (!history.canUndo) return;
    flushSave();
    history.undo();
    setFocusedIndex((i) => Math.max(0, i - 1));
    scheduleSave();
  };
  const handleRedo = () => {
    if (!history.canRedo) return;
    flushSave();
    history.redo();
    setFocusedIndex((i) => Math.min(blocksRef.current.length - 1, i + 1));
    scheduleSave();
  };

  const activeIndex = blocks.length ? Math.min(focusedIndex, blocks.length - 1) : -1;
  const activeElement = activeIndex >= 0 ? blocks[activeIndex].type : ELEMENTS.ACTION;

  const searchQ = searchQuery.trim();
  const searchMatches = useMemo(
    () => (searchVisible && searchQ ? findMatches(blocks, searchQ) : []),
    [searchVisible, searchQ, blocks]
  );

  // Clamp the active match for the current result set; the underlying counter
  // keeps wiring simple while rendering always uses this safe value.
  const safeActiveMatch = Math.min(
    Math.max(activeMatch, 0),
    Math.max(0, searchMatches.length - 1)
  );

  const blockOverlays = useMemo(() => {
    if (!searchVisible || !searchQ || searchMatches.length === 0) return {};
    const active = searchMatches[safeActiveMatch] ?? null;
    const byBlock = {};
    for (const m of searchMatches) {
      (byBlock[m.blockIndex] ??= []).push(m);
    }
    const result = {};
    for (const key of Object.keys(byBlock)) {
      const bi = Number(key);
      const ranges = byBlock[key];
      result[bi] = buildSearchSegments(blocks[bi]?.text ?? '', ranges).map((seg) =>
        seg.match
          ? {
              ...seg,
              active: active != null && seg.start === active.start && seg.end === active.end,
            }
          : seg
      );
    }
    return result;
  }, [searchVisible, searchQ, searchMatches, safeActiveMatch, blocks]);

  const openSearch = useCallback(() => {
    setSearchVisible(true);
    setSearchQuery('');
    setActiveMatch(0);
  }, []);

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearchVisible(false);
    setSearchQuery('');
    setActiveMatch(0);
  }, []);

  const changeSearchQuery = useCallback((q) => {
    setSearchQuery(q);
    setActiveMatch(0);
  }, []);

  const goPrevMatch = useCallback(() => {
    if (!searchMatches.length) return;
    setActiveMatch(safeActiveMatch <= 0 ? searchMatches.length - 1 : safeActiveMatch - 1);
  }, [searchMatches.length, safeActiveMatch]);

  const goNextMatch = useCallback(() => {
    if (!searchMatches.length) return;
    setActiveMatch(
      safeActiveMatch >= searchMatches.length - 1 ? 0 : safeActiveMatch + 1
    );
  }, [searchMatches.length, safeActiveMatch]);

  // Scroll the editor so the active match is visible.
  useEffect(() => {
    if (!searchVisible || searchMatches.length === 0) return;
    const m = searchMatches[safeActiveMatch];
    if (!m) return;
    const y = blockYs.current[m.blockIndex];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 100), animated: true });
  }, [searchVisible, searchMatches, safeActiveMatch]);

  const formatLabelSafe = (format) => {
    switch (format) {
      case 'pdf': return 'PDF';
      case 'fdx': return 'Final Draft (FDX)';
      case 'fountain': return 'Fountain';
      default: return String(format);
    }
  };

  const handleExport = async (format) => {
    if (handledFormatRef.current === format || exporting) return;
    handledFormatRef.current = format;
    setExportVisible(false);
    const snapshot = blocksRef.current.map((b) => ({ ...b }));
    if (!snapshot.some((b) => b.text.trim())) {
      setExporting(null);
      Alert.alert('Nothing to export', 'Add some screenplay content before exporting.');
      return;
    }
    setExporting(formatLabelSafe(format));
    try {
      await exportScript(script, snapshot, format);
    } catch (e) {
      console.warn('export error', e);
      Alert.alert('Export failed', e?.message || 'Something went wrong while exporting.');
    } finally {
      setExporting(null);
    }
  };

  const handledFormatRef = useRef(null);

  const openExportMenu = () => {
    setMenuVisible(false);
    handledFormatRef.current = null;
    setExportVisible(true);
  };

  const confirmTrash = () => {
    setMenuVisible(false);
    setTrashConfirmVisible(true);
  };

  const saveInfo = async () => {
    try {
      await updateScriptMeta(db, scriptId, { title: infoTitle, description: infoDesc, author: infoAuthor });
      setInfoVisible(false);
    } catch (_e) {
      Alert.alert('Could not save', 'Please try again.');
    }
  };

  // Renames a character everywhere it appears as a Character cue in the
  // screenplay (extensions like "(V.O.)" are kept), saving to the same data.
  const renameCharacter = useCallback(
    (oldName, newName) => {
      const target = String(oldName).trim().toUpperCase();
      const next = applyCapitalization(ELEMENTS.CHARACTER, String(newName).trim());
      if (!target || !next || next === target) return;
      commitBlocks(
        (prev) =>
          prev.map((b) => {
            if (b.type !== ELEMENTS.CHARACTER) return b;
            const m = b.text.match(/^([^(\[]+)(.*)$/);
            if (!m || m[1].trim().toUpperCase() !== target) return b;
            return { ...b, text: next + m[2] };
          }),
        `renameChar:${target}:${nextSeq()}`
      );
      // The rename dialog's own input had focus; once the modal unmounts the
      // OS can hand focus straight back to an editor field, dropping the
      // cursor into the typing area. Release it so the rename just closes.
      setTimeout(() => {
        Keyboard.dismiss();
        Object.values(inputRefs.current).forEach((ref) => ref?.blur?.());
      }, 120);
    },
    [commitBlocks]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader
        title={
          searchVisible ? (
            <EditorSearchBar
              query={searchQuery}
              onChangeQuery={changeSearchQuery}
              matchIndex={safeActiveMatch}
              matchTotal={searchMatches.length}
              onPrev={goPrevMatch}
              onNext={goNextMatch}
              onClose={closeSearch}
            />
          ) : (
            script?.title || 'Untitled'
          )
        }
        left={
          <Pressable onPress={() => setDrawerVisible(true)} hitSlop={8} style={styles.menuBtn} accessibilityLabel="Open menu">
            <Ionicons name="menu" size={22} color={colors.ink} />
          </Pressable>
        }
        right={
          searchVisible ? null : (
            <View style={styles.topRight}>
              <SaveBadge state={saveState} />
              <IconBtn name="arrow-undo" onPress={handleUndo} disabled={!history.canUndo} />
              <IconBtn name="arrow-redo" onPress={handleRedo} disabled={!history.canRedo} />
              <IconBtn name="search" onPress={openSearch} />
              <IconBtn name="ellipsis-horizontal" onPress={() => setMenuVisible(true)} />
            </View>
          )
        }
      />

<View style={styles.flex}>
          <View style={styles.charactersWrap}>
            <View style={{ width: pageWidth }}>
              <CharactersSection
                characters={characters}
                expanded={charactersExpanded}
                onToggle={toggleCharacters}
                onRenameCharacter={renameCharacter}
              />
            </View>
          </View>
          <ScrollView
          ref={scrollRef}
          style={styles.editorScroll}
          contentContainerStyle={styles.editorContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentInset={{ bottom: keyboardBottom + TOOLBAR_HEIGHT }}
          scrollIndicatorInsets={{ bottom: keyboardBottom + TOOLBAR_HEIGHT }}
        >
          <View style={[styles.page, { width: pageWidth }]}>
            {blocks.length === 0 ? (
              <Pressable onPress={() => changeElement(ELEMENTS.ACTION)} style={styles.startEmpty}>
                <Text style={styles.startEmptyText}>Tap here and start typing…</Text>
              </Pressable>
            ) : (
              blocks.map((block, index) => (
                <BlockRow
                  key={block.id}
                  block={block}
                  index={index}
                  blockStyles={buildBlockStyle(block.type, pageWidth)}
                  focused={index === activeIndex}
                  onFocus={() => onFocusBlock(index)}
                  onChangeText={(t) => updateBlockText(index, t)}
                  onEnter={(rightText) => handleEnterAt(index, rightText)}
                  onBackspaceOnEmpty={() => handleBackspaceOnEmpty(index)}
                  onLayout={(y) => {
                    blockYs.current[index] = y + spacing.md;
                  }}
                  registerRef={(node) => {
                    inputRefs.current[block.id] = node;
                  }}
                  overlay={blockOverlays[index] ?? null}
                />
              ))
            )}
          </View>
        </ScrollView>

        <ElementToolbar active={activeElement} onSelect={changeElement} bottomInset={keyboardBottom} />
      </View>

      <MenuSheet
        visible={menuVisible}
        onClose={() => setMenuVisible(false)}
        title={script?.title}
        options={[
          { label: 'Export…', onPress: openExportMenu },
          { label: 'Script information', onPress: () => { setMenuVisible(false); setInfoVisible(true); } },
        ]}
      />

      <NavDrawer
        visible={drawerVisible}
        onRequestClose={() => setDrawerVisible(false)}
        title={script?.title || 'Key Scripts'}
        items={[
          { key: 'router', icon: 'map-outline', label: 'Scene Navigator', onPress: () => router.push(`/router/${scriptId}`) },
          { key: 'trash', icon: 'trash-outline', label: 'Move to Trash', destructive: true, onPress: confirmTrash },
          { key: 'about', icon: 'information-circle-outline', label: 'About', onPress: () => router.push('/about') },
        ]}
      />

      <ExportSheet
        visible={exportVisible}
        onClose={() => {
          handledFormatRef.current = null;
          setExportVisible(false);
        }}
        onExport={handleExport}
      />

      <ScriptInfoSheet
        visible={infoVisible}
        title={infoTitle}
        description={infoDesc}
        author={infoAuthor}
        onChangeTitle={setInfoTitle}
        onChangeDescription={setInfoDesc}
        onChangeAuthor={setInfoAuthor}
        onCancel={() => setInfoVisible(false)}
        onSave={saveInfo}
      />

      <ConfirmDialog
        visible={trashConfirmVisible}
        title="Move to Trash?"
        message="The script will be kept in Trash for 10 days."
        confirmLabel="Move to Trash"
        onCancel={() => setTrashConfirmVisible(false)}
        onConfirm={async () => {
          await moveScriptToTrash(db, scriptId);
          router.back();
        }}
      />

      {exporting ? (
        <View style={styles.exportOverlay} pointerEvents="none">
          <Text style={styles.exportText}>Exporting {exporting}…</Text>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function SaveBadge({ state }) {
  const label =
    state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'error' ? 'Error' : '';
  const color = state === 'error' ? colors.danger : state === 'saved' ? colors.success : colors.inkMuted;
  if (!label) return null;
  return (
    <View style={styles.saveBadge}>
      <Text style={[styles.saveBadgeText, { color }]}>{label}</Text>
    </View>
  );
}

function IconBtn({ name, onPress, disabled }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      style={({ pressed }) => [
        styles.iconBtn,
        pressed && styles.iconBtnPressed,
        disabled && styles.iconBtnDisabled,
      ]}
    >
      <Ionicons name={name} size={22} color={disabled ? colors.inkFaint : colors.ink} />
    </Pressable>
  );
}

// Render highlighted match spans over a match-free TextInput. The overlay uses
// exactly the same typography so the highlight lines up with the real text,
// while non-matched text stays invisible (transparent). Never edits the block.
function SearchOverlay({ segments, inputStyles }) {
  return (
    <Text
      style={[styles.searchOverlay, inputStyles]}
      pointerEvents="none"
      allowFontScaling={false}
    >
      {segments.map((seg, i) => (
        <Text
          key={i}
          allowFontScaling={false}
          style={
            seg.match
              ? { backgroundColor: seg.active ? colors.searchMatchActive : colors.searchMatch }
              : null
          }
        >
          {seg.text}
        </Text>
      ))}
    </Text>
  );
}

function BlockRow({
  block,
  blockStyles,
  onFocus,
  onChangeText,
  onEnter,
  onBackspaceOnEmpty,
  onLayout,
  registerRef,
  overlay,
}) {
  const handleKey = (e) => {
    if (e.nativeEvent.key === 'Backspace' && block.text === '') {
      onBackspaceOnEmpty();
    }
  };
  const handleChange = (t) => {
    if (t.includes('\n')) {
      const idx = t.indexOf('\n');
      const left = t.slice(0, idx);
      const right = t.slice(idx + 1);
      onChangeText(left);
      onEnter(right);
    } else {
      onChangeText(t);
    }
  };

  const isParenthetical = block.type === ELEMENTS.PARENTHETICAL;
  const { marginTop, marginBottom, paddingLeft, paddingRight, ...inputStyles } = blockStyles;
  const inputPlaceholder = isParenthetical ? 'quietly' : '';

  const overlayNode = overlay ? <SearchOverlay segments={overlay} inputStyles={inputStyles} /> : null;

  const input = (
    <View style={styles.inputWrap}>
      <TextInput
        ref={(node) => registerRef(node)}
        style={[styles.blockInput, inputStyles]}
        value={block.text}
        multiline
        scrollEnabled={false}
        onFocus={onFocus}
        onChangeText={handleChange}
        onKeyPress={handleKey}
        selectionColor={colors.accent}
        placeholder={inputPlaceholder}
        placeholderTextColor={colors.editorMuted}
        autoCorrect={false}
        allowFontScaling={false}
      />
      {overlayNode}
    </View>
  );

  return (
    <View
      style={[styles.blockRow, { marginTop, marginBottom }]}
      onLayout={(e) => onLayout(e.nativeEvent.layout.y)}
    >
      {isParenthetical ? (
        <View style={[styles.parentheticalRow, { paddingLeft, paddingRight }]}>
          <Text style={[styles.parenChar, { fontFamily: blockStyles.fontFamily, fontSize: blockStyles.fontSize, lineHeight: blockStyles.lineHeight }]}>(</Text>
          {input}
          <Text style={[styles.parenChar, { fontFamily: blockStyles.fontFamily, fontSize: blockStyles.fontSize, lineHeight: blockStyles.lineHeight }]}>)</Text>
        </View>
      ) : (
        input
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  menuBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  saveBadge: {
    paddingHorizontal: 6,
  },
  saveBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  iconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    marginLeft: 2,
  },
  iconBtnPressed: { backgroundColor: colors.surfacePressed },
  iconBtnDisabled: { opacity: 0.5 },
  inputWrap: {
    flex: 1,
  },
  searchOverlay: {
    ...StyleSheet.absoluteFillObject,
    color: 'transparent',
    minHeight: 24,
    paddingTop: 0,
    paddingBottom: 0,
    textAlignVertical: 'top',
  },
  editorScroll: { flex: 1 },
  charactersWrap: {
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  editorContent: { padding: spacing.md, alignItems: 'center', paddingBottom: spacing.xl + TOOLBAR_HEIGHT },
  page: {
    minHeight: 300,
    backgroundColor: colors.editorPage,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    ...shadow.card,
  },
  startEmpty: {
    paddingVertical: 40,
    paddingHorizontal: spacing.md,
  },
  startEmptyText: {
    fontFamily: SCREENPLAY_FORMATS[ELEMENTS.ACTION].fontFamily,
    fontSize: 12,
    color: colors.editorMuted,
  },
  blockRow: {
    width: '100%',
  },
  parentheticalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  parenChar: {
    color: colors.editorMuted,
  },
  blockInput: {
    flex: 1,
    minHeight: 24,
    paddingTop: 0,
    paddingBottom: 0,
    color: colors.editorInk,
    textAlignVertical: 'top',
  },
  exportOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportText: {
    color: colors.surface,
    fontSize: 16,
    fontWeight: '600',
    backgroundColor: colors.scrim,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
});