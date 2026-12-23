import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import {
  KeyboardEvents,
  KeyboardStickyView,
  useKeyboardState,
} from 'react-native-keyboard-controller';
import { AppHeader } from '../../components/AppHeader';
import { CharactersSection } from '../../components/CharactersSection';
import { EditorSearchBar } from '../../components/EditorSearchBar';
import { EditorSkeleton } from '../../components/EditorSkeleton';
import { ElementToolbar } from '../../components/ElementToolbar';
import { ExportSheet } from '../../components/ExportSheet';
import { FilenameDialog } from '../../components/FilenameDialog';
import { NavDrawer } from '../../components/NavDrawer';
import { SceneDetailsSection } from '../../components/SceneDetailsSection';
import { saveCurrentScriptVersion } from '../../db/versions';
import { clearDraftClip, getDraftClip, subscribeDraftClip } from '../../utils/draftClipboard';
import { exportScript, exportProject, EXPORT_FORMATS } from '../../exporters/exportService';
import { SCREENPLAY_FORMATS, buildBlockStyle } from '../../format/screenplayFormats';
import { formatLook } from '../../format/formatTheme';
import { getScriptFormat } from '../../format/scriptFormats';
import { useHistory } from '../../hooks/useHistory';
import { useScript } from '../../hooks/useScripts';
import { getScript, updateScriptBlocks } from '../../db/scripts';
import {
  applyCapitalization,
  buildSearchSegments,
  createBlock,
  ELEMENTS,
  extractCharacters,
  findMatches,
  isUppercaseElement,
  nextElementFor,
} from '../../models/screenplay';
import { radius, spacing } from '../../theme/colors';
import { useTheme, useThemedStyles } from '../../theme/ThemeProvider';

// Autosave waits for a pause in typing. Saving serialises the whole script, so
// a slightly longer pause keeps low-end phones from stuttering mid-sentence;
// leaving the screen, backgrounding the app or closing the keyboard still
// saves immediately (flushSave).
const SAVE_DELAY = 1200;

// Save status lives outside React state: the badge subscribes to it on its
// own, so "saving" → "saved" no longer re-renders the whole editor twice per
// save.
function createSaveStatus() {
  let state = 'idle'; // idle | saving | saved | error
  const listeners = new Set();
  return {
    get: () => state,
    set: (next) => {
      if (next === state) return;
      state = next;
      listeners.forEach((l) => l());
    },
    subscribe: (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

const NO_KEYS = [];

// Keeps the previous array when the new one has the same items, so components
// fed by it do not re-render when nothing visible changed.
function sameStrings(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}
const PAGE_MAX_WIDTH = 460;
// Two-column (Video | Audio) scripts use the full phone width instead.
const AV_PAGE_MAX_WIDTH = 900;
const TOOLBAR_HEIGHT = 56;

// Performance for very large scripts — the MOVING WINDOW. Only a window of
// lines around where the writer is looking is mounted (at most WINDOW_MAX
// rows). Lines above the window are replaced by one empty spacer of the same
// height, lines below it are simply not drawn yet. Scrolling slides the window
// WINDOW_STEP rows at a time; Top / End / scene / search jumps move it straight
// to the target, so a 10,000-line script costs the same as a 300-line one.
// The script data itself (save, undo, search, export) always stays complete.
const WINDOW_MAX = 240;
const WINDOW_STEP = 60;
// Rows mounted by a far jump, and how many of them sit above the target.
const JUMP_ROWS = 120;
const JUMP_LEAD = 40;
// Slide the window when the view is within this distance of its edge.
const WINDOW_EDGE_PX = 1200;
// Rows mounted for the very first paint, then the first full chunk.
const RENDER_FIRST = 12;
const RENDER_CHUNK = 60;
// Pause after typing before the character list is rebuilt from the script.
const CHARACTERS_DELAY = 400;
// Height (px) assumed for a line that has never been on screen, until the
// average of the measured lines is known.
const EST_ROW_HEIGHT = 30;

// In scene-only mode the editor shows a single scene: its Scene Heading plus
// everything up to the next Scene Heading. These helpers slice that scene out
// and re-merge it back into the full screenplay so edits persist in place
// without creating a separate copy or touching other scenes.
// The scene starting at `start` (its heading index in the full script).
function sliceScene(blocks, start, headingKey = ELEMENTS.SCENE_HEADING) {
  const end = blocks.findIndex(
    (b, i) => i > start && b.type === headingKey && b.text.trim()
  );
  return blocks.slice(start, end < 0 ? blocks.length : end);
}

// Writes the edited scene back over the range it occupied in the full script:
// `sceneLen` blocks from index `start` (as sliced, then as last merged). The
// range is tracked by position, not by finding the heading's id again — that
// silently dropped every edit once the heading id was no longer there.
// (Finding the end by "next heading" instead broke when the writer added a
// heading inside the scene, duplicating the old tail.)
function mergeScene(full, start, sceneBlocks, sceneLen) {
  const from = Math.max(0, Math.min(start, full.length));
  const next = Math.min(full.length, from + Math.max(0, sceneLen));
  return [...full.slice(0, from), ...sceneBlocks, ...full.slice(next)];
}

export default function EditorScreen() {
  const db = useSQLiteContext();
  const { id, focus, scene } = useLocalSearchParams();
  const scriptId = String(id);
  const sceneId = scene ? String(scene) : null;
  const { script, loading } = useScript(scriptId, { defer: 80 });
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useStyles();
  // The script's writing format decides the toolbar, Enter flow, typography and
  // which side panels apply. Film is the default until the script has loaded.
  const formatId = script?.format ?? 'film';
  const profile = getScriptFormat(formatId);
  const isAv = !!profile.print.twoColumn;
  const headingKey = profile.headingKey;
  const pageWidth = Math.min(isAv ? AV_PAGE_MAX_WIDTH : PAGE_MAX_WIDTH, width - spacing.md * 2);
  // AV rows split the page in two equal cells; the page keeps a slimmer side
  // padding so each column gets as much of the phone width as possible.
  const pagePadH = isAv ? spacing.sm : spacing.lg;
  const avCellWidth = Math.floor((pageWidth - pagePadH * 2) / 2);

  const history = useHistory([]);
  const blocks = history.value;

  // Per-screenplay unique character list. It scans the whole script, so it is
  // refreshed shortly after typing pauses (immediately on first load) rather
  // than on every keystroke, and keeps the same array while the names are
  // unchanged — so the Characters / Scene Details panels do not re-render
  // while the writer types.
  const [characters, setCharacters] = useState([]);
  const charactersReadyRef = useRef(false);
  useEffect(() => {
    const delay = charactersReadyRef.current ? CHARACTERS_DELAY : 0;
    const t = setTimeout(() => {
      charactersReadyRef.current = true;
      const next = extractCharacters(blocks);
      setCharacters((prev) => (sameStrings(prev, next) ? prev : next));
    }, delay);
    return () => clearTimeout(t);
  }, [blocks]);
  // Bumped to close the Characters / Scene Breakdown cards (each keeps its own
  // open state, so opening one never re-renders the script).
  const [collapseSignal, setCollapseSignal] = useState(0);

  const [focusedIndex, setFocusedIndex] = useState(0);
  // The moving window: rows [start, end) are mounted, `spacer` is the height
  // standing in for the rows above `start`. Every feature that works on the
  // full array (save, undo, characters, scene navigation, search) still sees
  // all blocks.
  const [win, setWin] = useState({ start: 0, end: RENDER_FIRST, spacer: 0 });
  // Light lines: only the line being edited is a real text field; every
  // other line is drawn as plain text (much lighter) until it is tapped.
  // `keepInputId` keeps the previous field alive until the new one has the
  // focus, so the keyboard never closes and re-opens between lines.
  const [inputId, setInputId] = useState(null);
  const [keepInputId, setKeepInputId] = useState(null);
  // Top/End button direction: true = "go to top", false = "go to end".
  const [showTop, setShowTop] = useState(false);
  const showTopRef = useRef(false);
  const [navReady, setNavReady] = useState(false);
  // True once the script's blocks have been loaded from the database and put
  // into the store. Until then the editing area shows a loading state instead
  // of the ("Tap here and start typing…") empty state, which only makes sense
  // for a genuinely empty script.
  const [loaded, setLoaded] = useState(false);
  // Position (in the heading list) of the scene at the top of the screen;
  // -1 = above the first heading. Drives the scene buttons and their label.
  const [scenePos, setScenePos] = useState(-1);
  const [saveStatus] = useState(createSaveStatus);
  const [exporting, setExporting] = useState(null);
  const [exportPhase, setExportPhase] = useState(null);
  const [exportAlert, setExportAlert] = useState(null);
  const [exportVisible, setExportVisible] = useState(false);
  const [filenameVisible, setFilenameVisible] = useState(false);
  // True while a Scene Breakdown popup (Location / Props / Notes) is open. Those
  // popups own their keyboard, so the editor treats them exactly like the
  // filename dialog: the Script Elements toolbar is not lifted and the editing
  // area is neither scrolled nor re-focused while they are open.
  const [scenePopupOpen, setScenePopupOpen] = useState(false);
  // True while the Characters section's Rename dialog is open. Like the Scene
  // Breakdown popups it owns its keyboard, so the editor treats it the same way.
  const [characterPopupOpen, setCharacterPopupOpen] = useState(false);
  // Any editor section popup (Characters rename / Scene Breakdown Location /
  // Props / Notes) that takes over the keyboard.
  const editorPopupOpen = scenePopupOpen || characterPopupOpen;
  const dialogOpen = filenameVisible || editorPopupOpen;
  // Keeps the Script Elements toolbar in its hidden, un-lifted state for the
  // whole time a Scene Breakdown popup owns the keyboard AND while that keyboard
  // is still dismissing. Without it the toolbar swaps back into its lifted
  // holder mid-dismiss and visibly jumps up before settling back down.
  const [hideToolbar, setHideToolbar] = useState(false);
  const [filenameValue, setFilenameValue] = useState('');
  const [filenameFormat, setFilenameFormat] = useState('pdf');
  // PDF-only option: print a page number on every content page. Off by
  // default so the export looks exactly as it did before the option existed.
  const [pdfPageNumbers, setPdfPageNumbers] = useState(false);
  // 'save' writes to the device via the folder picker, 'share' opens the
  // native share sheet. Chosen by the two action buttons in the Export sheet.
  const [filenameMode, setFilenameMode] = useState('save');
  const [drawerVisible, setDrawerVisible] = useState(false);
  const draftClip = useSyncExternalStore(subscribeDraftClip, getDraftClip);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [activeMatch, setActiveMatch] = useState(0);
  // (The custom scrollbar's geometry state used to live here. The bar itself
  // is never drawn, but recomputing it re-rendered the whole editor whenever
  // the content height changed — every wrapped line or Enter — so it is gone.)
  // True while the soft keyboard is on screen, taken straight from Keyboard
  // Controller. Used to re-frame the focused block once the editing area has
  // resized; no keyboard height is read or calculated here.
  const keyboardVisible = useKeyboardState((state) => state.isVisible);
  // Real keyboard frame height as measured natively by Keyboard Controller
  // (never hardcoded). Only used to know how much of the scroll viewport the
  // keyboard covers, so the focused block can be framed in the screen area that
  // is still visible above it.
  const keyboardHeight = useKeyboardState((state) => state.height);
  // Space added under the script while the script keyboard is open (the same
  // amount the keyboard-aware scroll view used to add: keyboard + toolbar).
  const editorKeyboardSpace =
    keyboardVisible && !dialogOpen && !hideToolbar ? keyboardHeight + TOOLBAR_HEIGHT : 0;

  const inputRefs = useRef({});
  // Top of each two-column row (relative to the page), so a cell can report
  // its block's position inside the scroll content.
  const avRowYs = useRef({});
  const getAvRowY = useCallback((key) => avRowYs.current[key] ?? 0, []);
  const setAvRowY = useCallback((key, y) => {
    avRowYs.current[key] = y;
  }, []);
  const blockYs = useRef({});
  const blockHs = useRef({});
  const scrollRef = useRef(null);
  const viewportHRef = useRef(0);
  const contentHRef = useRef(0);
  const scrollYRef = useRef(0);
  const pendingFocusIdRef = useRef(null);
  const blocksRef = useRef(blocks);
  const fullRef = useRef(null);
  const saveTimer = useRef(null);
  const savePending = useRef(false);
  // Bumped on every edit. A save only clears "pending" if no edit arrived
  // while it was writing — otherwise those newer edits would be skipped by a
  // flush on Back / background and lost.
  const editVersionRef = useRef(0);
  // Saves run strictly one after another (never two writes racing).
  const saveChainRef = useRef(Promise.resolve());
  // `updatedAt` of the version this editor last loaded or wrote. A newer one
  // in the database means another screen (Scene Breakdown, a scene editor,
  // scene trash) changed the script while this editor sat underneath it.
  const lastSyncedAtRef = useRef(0);
  // Scene-only mode: how many blocks the scene occupies in `fullRef`.
  const sceneLenRef = useRef(0);
  // Scene-only mode: where the scene starts in `fullRef`.
  const sceneStartRef = useRef(0);
  // Scene-only mode: the scene no longer exists (deleted on another screen).
  const sceneGoneRef = useRef(false);
  // Tells the writer the opened scene is gone and leaves the scene editor
  // (instead of silently showing — or dropping edits to — the wrong text).
  const leaveMissingScene = useCallback(() => {
    if (sceneGoneRef.current) return;
    sceneGoneRef.current = true;
    savePending.current = false;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    Alert.alert(
      'Scene not found',
      'This scene was deleted or moved to Deleted Scenes, so it can no longer be edited here.',
      [{ text: 'OK', onPress: () => router.back() }],
      { cancelable: false }
    );
  }, []);
  // Moving window bookkeeping (see the "Moving window" section below).
  const winRef = useRef(win);
  const isAvRef = useRef(isAv);
  // Measured height of each line that has been on screen (by block id), and
  // their running average for lines never seen yet.
  const heightByIdRef = useRef(new Map());
  const heightStatsRef = useRef({ sum: 0, count: 0 });
  // While true the window is settling after a slide or jump, and scroll
  // events do not slide it again.
  const slideBusyRef = useRef(false);
  const slideTimerRef = useRef(null);
  const slideRecheckRef = useRef(null);
  // Row kept in place while lines are added above it (see handleBlockLayout).
  const anchorRef = useRef(null);
  const revealBlockRef = useRef(null);
  // Light lines bookkeeping.
  const keyboardVisibleRef = useRef(false);
  const inputIdRef = useRef(null);
  // A plain-text line that was tapped: focus its field (at this caret
  // position) as soon as the field exists.
  const pendingTapRef = useRef(null);
  // Backspace merge waiting for the line above to take the keyboard.
  const pendingMergeRef = useRef(null);
  useEffect(() => {
    keyboardVisibleRef.current = keyboardVisible;
    inputIdRef.current = inputId;
    isAvRef.current = isAv;
  }, [keyboardVisible, inputId, isAv]);
  // True from the moment the keyboard starts to open until it starts to
  // close (Keyboard Controller reports the start of the animation; the
  // `isVisible` state above only flips once it has finished).
  const keyboardComingRef = useRef(false);
  useEffect(() => {
    const subs = [
      KeyboardEvents.addListener('keyboardWillShow', () => {
        keyboardComingRef.current = true;
      }),
      KeyboardEvents.addListener('keyboardWillHide', () => {
        keyboardComingRef.current = false;
      }),
      KeyboardEvents.addListener('keyboardDidHide', () => {
        keyboardComingRef.current = false;
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  // Makes this line the text field (light lines).
  const setEditing = useCallback((blockId) => {
    inputIdRef.current = blockId;
    setInputId(blockId);
  }, []);
  const seqRef = useRef(0);
  const focusBlockRef = useRef(focus ? String(focus) : null);

  const nextSeq = () => (seqRef.current += 1);

  useEffect(() => {
    blocksRef.current = blocks;
  }, [blocks]);

  const resetHistory = history.reset;
  const historySetValue = history.setValue;
  const initKeyRef = useRef(null);

  useEffect(() => {
    const initKey = `${scriptId}:${sceneId ?? ''}`;
    if (!loading && script && initKeyRef.current !== initKey) {
      initKeyRef.current = initKey;
      // Already parsed for this format when the script was read, so it is used
      // as is (parsing a big script a second time only delayed the first paint).
      const parsed = script.content;
      fullRef.current = parsed;
      lastSyncedAtRef.current = script.updatedAt ?? 0;
      const sceneAt = sceneId ? parsed.findIndex((b) => b.id === sceneId) : -1;
      if (sceneId && sceneAt < 0) {
        leaveMissingScene();
        return undefined;
      }
      sceneStartRef.current = Math.max(0, sceneAt);
      const working = sceneId ? sliceScene(parsed, sceneAt, profile.headingKey) : parsed;
      sceneLenRef.current = working.length;
      // A brand-new project is opened ready to write: its first line is an
      // empty Scene Heading with the cursor already in it. This only happens
      // when the script has no typed content at all, so opening a script that
      // already has text never steals focus or moves the reading position.
      const blankNew = !sceneId && !working.some((b) => b.text.trim());
      // An empty/new project always opens on a Scene Heading line (default
      // element), even if an empty placeholder block of another type exists.
      const initial = blankNew
        ? working.length === 0
          ? [createBlock(getScriptFormat(script.format).elements[0], '', script.format)]
          : working.map((b, i) =>
              i === 0 ? { ...b, type: getScriptFormat(script.format).elements[0] } : b
            )
        : working;
      resetHistory(initial);
      // Mark loading as done and size the initial mounted window. Normally it is
      // the first chunk, but if a deep-linked block (?focus=) lies further down
      // we mount up to and including it so its row exists to be scrolled to.
      // First window: the top of the script (a deep-linked line is reached by
      // a jump below, which moves the window there).
      blockYs.current = {};
      blockHs.current = {};
      const firstWin = { start: 0, end: Math.min(initial.length, RENDER_FIRST), spacer: 0 };
      winRef.current = firstWin;
      // Must be in place before the first rows render for this script.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWin(firstWin);
      let readyRaf = null;
      const growTimer = setTimeout(() => {
        const w = winRef.current;
        if (w.start === 0) {
          const next = { ...w, end: Math.max(w.end, Math.min(blocksRef.current.length, RENDER_CHUNK)) };
          winRef.current = next;
          setWin(next);
        }
        readyRaf = requestAnimationFrame(() => setNavReady(true));
      }, 160);
      setLoaded(true);
      // Focus the first line once its row lays out, reusing the same deferred
      // focus path used after pressing Enter, so no hardcoded delay is needed.
      // (The line becomes the text field below, and is focused as soon as
      // that field exists.)
      const firstId = initial[0]?.id ?? null;
      if (blankNew && firstId) pendingTapRef.current = { id: firstId, caret: 0 };
      const initialise = () => {
        setFocusedIndex(0);
        saveStatus.set('idle');
        if (blankNew) {
          setEditing(firstId);
          return;
        }
        if (focusBlockRef.current) {
          const idx = working.findIndex((b) => b.id === focusBlockRef.current);
          focusBlockRef.current = null;
          if (idx >= 0) {
            setFocusedIndex(idx);
            revealBlockRef.current?.(idx, 80);
          }
        }
      };
      const raf = requestAnimationFrame(initialise);
      return () => {
        cancelAnimationFrame(raf);
        if (readyRaf != null) cancelAnimationFrame(readyRaf);
        if (growTimer) clearTimeout(growTimer);
      };
    }
  }, [loading, script, resetHistory, sceneId, scriptId, profile.headingKey, saveStatus, setEditing, leaveMissingScene]);

  // Takes a newer version of the script that another screen saved (Scene
  // Breakdown reorder/rename/delete, a scene editor, scene trash) — so this
  // editor never writes its older copy over it.
  const adoptScript = useCallback(
    (fresh) => {
      if (!fresh) return;
      lastSyncedAtRef.current = fresh.updatedAt ?? 0;
      const parsed = fresh.content;
      fullRef.current = parsed;
      let working = parsed;
      if (sceneId) {
        const at = parsed.findIndex((b) => b.id === sceneId);
        if (at < 0) {
          leaveMissingScene();
          return;
        }
        sceneStartRef.current = at;
        working = sliceScene(parsed, at, headingKey);
      }
      sceneLenRef.current = working.length;
      blocksRef.current = working;
      resetHistory(working);
      setFocusedIndex((i) => Math.max(0, Math.min(i, working.length - 1)));
    },
    [sceneId, headingKey, resetHistory, leaveMissingScene]
  );

  // Coming back from Scene Breakdown, a scene editor or scene trash: those
  // screens write the script while this editor stays mounted underneath. When
  // the reloaded script is newer than what this editor last loaded or saved,
  // take the new version. (If the writer already typed here, the save below
  // notices the newer version itself — see persist.)
  useEffect(() => {
    if (!loaded || !script || loading) return;
    if (initKeyRef.current !== `${scriptId}:${sceneId ?? ''}`) return;
    if ((script.updatedAt ?? 0) <= lastSyncedAtRef.current) return;
    if (savePending.current) return;
    adoptScript(script);
  }, [script, loading, loaded, scriptId, sceneId, adoptScript]);

  const persist = useCallback(() => {
    const run = async () => {
      if (sceneGoneRef.current) return;
      const version = editVersionRef.current;
      saveStatus.set('saving');
      try {
        // Did another screen save a newer version since this editor last
        // loaded or saved? (e.g. scenes were reordered, and the writer typed
        // here before the reload arrived.) Then take that version instead of
        // writing this older copy over it — the reorder / deletion is kept.
        const row = await db.getFirstAsync(`SELECT updatedAt FROM scripts WHERE id = ?`, scriptId);
        if (row && (row.updatedAt ?? 0) > lastSyncedAtRef.current) {
          const fresh = await getScript(db, scriptId);
          savePending.current = false;
          adoptScript(fresh);
          saveStatus.set('saved');
          return;
        }
        let payload = blocksRef.current;
        if (sceneId && fullRef.current) {
          fullRef.current = mergeScene(
            fullRef.current,
            sceneStartRef.current,
            blocksRef.current,
            sceneLenRef.current
          );
          sceneLenRef.current = blocksRef.current.length;
          payload = fullRef.current;
        }
        const savedAt = await updateScriptBlocks(db, scriptId, payload);
        lastSyncedAtRef.current = Math.max(lastSyncedAtRef.current, savedAt ?? 0);
        // Edits typed while this save was writing are not in it: keep them
        // pending (their own timer is already running).
        if (editVersionRef.current === version) {
          savePending.current = false;
          saveStatus.set('saved');
        }
      } catch (e) {
        // Keep the edits pending, so the next flush or edit tries again.
        console.warn('save error', e);
        saveStatus.set('error');
      }
    };
    const next = saveChainRef.current.then(run, run);
    saveChainRef.current = next;
    return next;
  }, [db, scriptId, sceneId, saveStatus, adoptScript]);

  const scheduleSave = useCallback(() => {
    editVersionRef.current += 1;
    savePending.current = true;
    saveStatus.set('saving');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(persist, SAVE_DELAY);
  }, [persist, saveStatus]);

  const flushSave = useCallback(() => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    if (savePending.current) return persist();
    return saveChainRef.current;
  }, [persist]);

  // Leaving this screen (Scene Breakdown, Preview, Characters, …) saves right
  // away, so the next screen reads the latest text and nothing pending can be
  // written later over that screen's changes.
  useFocusEffect(
    useCallback(() => {
      return () => {
        flushSave()
          .then(() => saveCurrentScriptVersion(db, scriptId))
          .catch(() => {});
      };
    }, [flushSave, db, scriptId])
  );

  // Save on app background, navigation leave and keyboard close.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        flushSave()
          .then(() => saveCurrentScriptVersion(db, scriptId))
          .catch(() => {});
      }
    });
    const kb = Keyboard.addListener('keyboardDidHide', flushSave);
    return () => {
      sub.remove();
      kb.remove();
      flushSave();
    };
  }, [flushSave, db, scriptId]);

  const commitBlocks = useCallback(
    (updater, session) => {
      const next = typeof updater === 'function' ? updater(blocksRef.current) : updater;
      blocksRef.current = next;
      historySetValue(next, { session });
      scheduleSave();
    },
    // history.setValue is stable; the `history` object itself is new every
    // render and made this callback (and everything using it) unstable.
    [historySetValue, scheduleSave]
  );

  const updateBlockText = (index, text) => {
    const type = blocks[index]?.type;
    if (type && type !== ELEMENTS.PARENTHETICAL && isUppercaseElement(type, formatId)) {
      text = text.toUpperCase();
    }
    commitBlocks(
      (prev) => {
        if (!prev[index] || prev[index].text === text) return prev;
        const next = prev.slice();
        next[index] = { ...prev[index], text };
        return next;
      },
      `text:${index}:${prevTextSessionId(blocks[index])}`
    );
  };

  const pasteDraftClip = useCallback(() => {
    if (!draftClip || !draftClip.blocks?.length) return;
    const inserted = draftClip.blocks.map((b) => createBlock(b.type, b.text, formatId));
    let nextFocus = 0;
    commitBlocks(
      (prev) => {
        if (!prev.length) {
          nextFocus = inserted.length - 1;
          return inserted;
        }
        const idx = Math.min(Math.max(focusedIndex, 0), prev.length - 1);
        const replaceCurrent = !String(prev[idx]?.text || '').trim();
        const before = replaceCurrent ? prev.slice(0, idx) : prev.slice(0, idx + 1);
        const after = prev.slice(idx + 1);
        nextFocus = before.length + inserted.length - 1;
        return [...before, ...inserted, ...after];
      },
      `paste-draft:${(seqRef.current += 1)}`
    );
    setFocusedIndex(nextFocus);
    clearDraftClip();
  }, [draftClip, formatId, commitBlocks, focusedIndex]);
  // Session key: same block id keeps one undo step per typing burst.
  const prevTextSessionId = (block) => block?.id ?? 'none';

  const changeElement = (type) => {
    const idx = blocks.length ? Math.min(focusedIndex, blocks.length - 1) : -1;
    if (idx < 0) {
      commitBlocks((prev) => [...prev, createBlock(type, '', formatId)], `new:${type}`);
      setFocusedIndex(0);
      return;
    }
    // A Video / Audio block that changes type moves to the other column, which
    // remounts its field; ask for focus again once it has laid out.
    if (isAv) pendingFocusIdRef.current = blocks[idx].id;
    commitBlocks(
      (prev) =>
        prev.map((b, i) =>
          i === idx ? { ...b, type, text: applyCapitalization(type, b.text, formatId) } : b
        ),
      `type:${idx}:${nextSeq()}`
    );
  };

  const handleEnterAt = (index, rightText = '') => {
    const current = blocks[index];
    if (!current) return;
    const nextType = nextElementFor(formatId, current.type);
    let newBlock;
    let newIndex = index + 1;
    commitBlocks(
      (prev) => {
        newBlock = createBlock(nextType, applyCapitalization(nextType, rightText, formatId), formatId);
        const out = prev.slice();
        out.splice(newIndex, 0, newBlock);
        return out;
      },
      `enter:${index}:${nextSeq()}`
    );
    setFocusedIndex(newIndex);
    // The new line becomes the text field; the current one stays a field until
    // the new one has the focus, so the keyboard stays open.
    if (current.id === inputIdRef.current) setKeepInputId(current.id);
    setEditing(newBlock.id);
    // Make sure the just-inserted line is inside the mounted window, otherwise
    // it would not render and the caret could not move to it.
    keepInsertedRowMounted(newIndex);
    // Defer focusing the new line until it has actually been laid out. If we
    // focus right away the native ScrollView can scroll to a stale (wrong)
    // position of the just-mounted input, causing the jump to the top. The
    // new row's onLayout below focuses it once its position is known.
    pendingFocusIdRef.current = newBlock.id;
  };

  // Backspace on an empty line: the cursor goes to the end of the line above
  // and the empty line is removed. The empty line's field is kept until the
  // line above has the keyboard, and only then removed — removing it first
  // closed the keyboard and opened it again on every merge.
  const removeMergedLine = (lineId) => {
    if (pendingMergeRef.current?.id !== lineId) return;
    clearTimeout(pendingMergeRef.current.timer);
    pendingMergeRef.current = null;
    commitBlocks(
      (prev) => prev.filter((b) => b.id !== lineId),
      `merge:${lineId}:${nextSeq()}`
    );
    setKeepInputId((k) => (k === lineId ? null : k));
  };
  const handleBackspaceOnEmpty = (index) => {
    if (index === 0) return;
    const current = blocks[index];
    const target = blocks[index - 1];
    if (!current || !target || pendingMergeRef.current) return;
    // Fallback: remove it anyway if the focus never arrives.
    const timer = setTimeout(() => removeMergedLine(current.id), 800);
    pendingMergeRef.current = { id: current.id, timer };
    setKeepInputId(current.id);
    setFocusedIndex(index - 1);
    const caret = shownLength(target);
    const field = inputRefs.current[target.id];
    if (field) {
      setEditing(target.id);
      focusField(field, target.id, caret);
    } else {
      pendingTapRef.current = { id: target.id, caret };
      setEditing(target.id);
    }
  };

  // Keep the focused row visible, only scrolling by the smallest amount that
  // is actually needed. Small corrections animate smoothly ("follow the
  // cursor"); large corrections (the native scroll being reset to the top on
  // Enter) are applied instantly so the view never visibly travels to the top
  // and back.
  const keepBlockVisible = useCallback((index) => {
    // The filename dialog's and the Scene Breakdown popups' keyboards must
    // never re-frame the script: while either is open the script stays exactly
    // where it is (only script typing moves it). `hideToolbar` keeps this true
    // for the whole dismissal as well, so closing a popup cannot scroll the
    // script up and then back down as the popup's keyboard slides away.
    if (dialogOpen || hideToolbar) return;
    // A line outside the moving window has no current position.
    if (index < winRef.current.start || index >= winRef.current.end) return;
    const y = blockYs.current[index];
    const vh = viewportHRef.current;
    const sy = scrollYRef.current;
    if (y == null || !(vh > 0)) return;
    const TOP_MARGIN = 100;
    const rowH = blockHs.current[index] ?? 28;
    // The viewport keeps its full height while the keyboard is open, so the
    // only unusable strip is the one the keyboard covers at the bottom of it,
    // plus the Script Elements toolbar that rides on top of that strip.
    // Everything above it is real screen space the focused block may scroll into
    // (it stops TOP_MARGIN below the top of the viewport, which is already well
    // inside the safe area). With the keyboard closed nothing is covered, so
    // this is exactly the previous bottomCover.
    const keyboardCover = keyboardVisible ? keyboardHeight : 0;
    const bottomCover = TOOLBAR_HEIGHT + keyboardCover;
    const visibleBottom = sy + vh - bottomCover;
    let target = null;
    if (y < sy) {
      target = Math.max(0, y - TOP_MARGIN);
    } else if (y + rowH > visibleBottom) {
      target = Math.max(0, y + rowH + 16 - (vh - bottomCover));
    }
    if (target == null || Math.abs(target - sy) < 4) return;
    // The keyboard also extends the scrollable range at the end of the content,
    // so the reachable maximum grows with it.
    const maxScroll = Math.max(0, contentHRef.current + keyboardCover - vh);
    const animated = Math.abs(target - sy) < vh;
    scrollRef.current?.scrollTo({ y: Math.min(target, maxScroll), animated });
  }, [keyboardVisible, keyboardHeight, dialogOpen, hideToolbar]);

  const onFocusBlock = (index) => {
    setFocusedIndex(index);
    pendingFocusIdRef.current = null;
    // This field has the keyboard now: the previous one can go back to
    // plain text.
    const id = blocksRef.current[index]?.id;
    if (id && id !== inputIdRef.current) setEditing(id);
    setKeepInputId(null);
    // A Backspace merge was waiting for this focus: remove the empty line now.
    const merge = pendingMergeRef.current;
    if (merge && merge.id !== id) removeMergedLine(merge.id);
    // Typing in the script always collapses the Characters / Scene Breakdown
    // cards so the script gets the full height. They can be re-opened from
    // their headers at any time.
    setCollapseSignal((n) => n + 1);
    setTimeout(() => {
      keepBlockVisible(index);
    }, 60);
  };

  // Every scene heading (by index), in script order. The scene buttons and
  // the "SCENE 12 / 400" label work on this list (see the window section).
  const headingIdx = useMemo(() => {
    const out = [];
    blocks.forEach((b, i) => {
      if (b.type === headingKey && b.text.trim()) out.push(i);
    });
    return out;
  }, [blocks, headingKey]);
  const headingIdxRef = useRef(headingIdx);
  useEffect(() => {
    headingIdxRef.current = headingIdx;
  }, [headingIdx]);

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
  const activeElement = activeIndex >= 0 ? blocks[activeIndex].type : profile.elements[0];

  // -------------------------------------------------------------------------
  // Moving window
  // -------------------------------------------------------------------------
  // Only rows [start, end) are mounted; a spacer of the right height stands in
  // for the rows above. Indices are always the REAL indices in `blocks`, so
  // focus, caret, keepBlockVisible, scene nav and search work as before.
  // Undo / a reload can shorten the script, so the window is clamped here.
  const winStart = Math.min(win.start, Math.max(0, blocks.length - 1));
  const winEnd = Math.min(blocks.length, Math.max(win.end, winStart + 1));
  const mountedBlocks = useMemo(
    () => blocks.slice(winStart, winEnd),
    [blocks, winStart, winEnd]
  );

  // Two-column scripts pair a Video block with the Audio block right after it
  // into one side-by-side row (the same pairing the PC app and the exports use).
  // Every block keeps its own field and index, so typing, Enter, undo and search
  // work exactly as in a one-column script.
  const avRows = useMemo(() => {
    if (!isAv) return [];
    const rows = [];
    let i = 0;
    while (i < mountedBlocks.length) {
      const b = mountedBlocks[i];
      if (b.type !== ELEMENTS.VIDEO && b.type !== ELEMENTS.AUDIO) {
        rows.push({ kind: 'full', block: b, index: winStart + i });
        i += 1;
        continue;
      }
      const paired = b.type === ELEMENTS.VIDEO && mountedBlocks[i + 1]?.type === ELEMENTS.AUDIO;
      rows.push({
        kind: 'row',
        key: `av-${b.id}`,
        video: b.type === ELEMENTS.VIDEO ? b : null,
        videoIndex: winStart + i,
        audio: paired ? mountedBlocks[i + 1] : b.type === ELEMENTS.AUDIO ? b : null,
        audioIndex: winStart + (paired ? i + 1 : i),
      });
      i += paired ? 2 : 1;
    }
    return rows;
  }, [isAv, mountedBlocks, winStart]);

  // The stored window, clamped to the current script length.
  const currentWin = useCallback(() => {
    const n = blocksRef.current.length;
    const w = winRef.current;
    const start = Math.min(w.start, Math.max(0, n - 1));
    return { start, end: Math.min(n, Math.max(w.end, start + 1)), spacer: w.spacer, n };
  }, []);

  // A window edge never splits a Video | Audio pair of a two-column script.
  const fixStart = useCallback((s) => {
    const list = blocksRef.current;
    if (
      isAvRef.current &&
      s > 0 &&
      list[s]?.type === ELEMENTS.AUDIO &&
      list[s - 1]?.type === ELEMENTS.VIDEO
    ) {
      return s - 1;
    }
    return s;
  }, []);
  const fixEnd = useCallback((e) => {
    const list = blocksRef.current;
    if (
      isAvRef.current &&
      e > 0 &&
      e < list.length &&
      list[e - 1]?.type === ELEMENTS.VIDEO &&
      list[e]?.type === ELEMENTS.AUDIO
    ) {
      return e + 1;
    }
    return e;
  }, []);

  const avgRowHeight = useCallback(() => {
    const s = heightStatsRef.current;
    return s.count > 0 ? s.sum / s.count : EST_ROW_HEIGHT;
  }, []);

  // Height of one line: measured if it has been on screen, else the average.
  const heightOf = useCallback(
    (i) => {
      const id = blocksRef.current[i]?.id;
      const h = id ? heightByIdRef.current.get(id) : undefined;
      return h ?? avgRowHeight();
    },
    [avgRowHeight]
  );

  // Remember the real height of mounted lines [from, to) before they leave
  // the window (distance from each line's top to the next line's top, so
  // margins are included).
  const recordHeights = useCallback(
    (from, to) => {
      const w = currentWin();
      const list = blocksRef.current;
      const a = Math.max(from, w.start);
      const b = Math.min(to, w.end) - 1;
      const stats = heightStatsRef.current;
      for (let i = a; i < b; i += 1) {
        const y0 = blockYs.current[i];
        const y1 = blockYs.current[i + 1];
        const id = list[i]?.id;
        if (y0 == null || y1 == null || y1 < y0 || !id) continue;
        const h = y1 - y0;
        if (h > 0 && !heightByIdRef.current.has(id)) {
          stats.sum += h;
          stats.count += 1;
        }
        heightByIdRef.current.set(id, h);
      }
    },
    [currentWin]
  );

  // Total height of lines [0, start): the spacer for a window starting there.
  const spacerFor = useCallback(
    (start) => {
      let sum = 0;
      for (let i = 0; i < start; i += 1) sum += heightOf(i);
      return Math.round(sum);
    },
    [heightOf]
  );

  // Holds scroll-driven sliding off until the window has settled.
  const holdSliding = useCallback((ms) => {
    slideBusyRef.current = true;
    if (slideTimerRef.current) clearTimeout(slideTimerRef.current);
    slideTimerRef.current = setTimeout(() => {
      slideTimerRef.current = null;
      slideBusyRef.current = false;
      // Scroll events were ignored during the hold: if a fling stopped in the
      // meantime (no more events will come), check the window now, so the
      // view never rests on empty space.
      slideRecheckRef.current?.();
    }, ms);
  }, []);

  // Puts a new window on screen. Lines that just came in have no position
  // yet: their old one (from an earlier window) is dropped, so nothing reads
  // a stale position before they lay out.
  const applyWin = useCallback((next) => {
    const prev = winRef.current;
    for (let i = next.start; i < next.end; i += 1) {
      if (i < prev.start || i >= prev.end) {
        delete blockYs.current[i];
        delete blockHs.current[i];
      }
    }
    winRef.current = next;
    setWin(next);
  }, []);

  // Far jump (Top / End / scene / search / a line far away): the window is
  // rebuilt around `index` in one step — only JUMP_ROWS lines are mounted, no
  // matter how far the target is.
  const moveWindowTo = useCallback(
    (index) => {
      const w = currentWin();
      recordHeights(w.start, w.end);
      let start = Math.max(0, index - JUMP_LEAD);
      const end = fixEnd(Math.min(w.n, start + JUMP_ROWS));
      if (end - start < JUMP_ROWS) start = Math.max(0, end - JUMP_ROWS);
      start = fixStart(start);
      holdSliding(400);
      applyWin({ start, end, spacer: spacerFor(start) });
    },
    [currentWin, recordHeights, fixEnd, fixStart, holdSliding, applyWin, spacerFor]
  );

  // Scrolling down near the end of the window: add WINDOW_STEP lines below,
  // and drop lines far above (the spacer grows by exactly their height).
  const slideDown = useCallback(() => {
    const w = currentWin();
    let start = w.start;
    let spacer = w.spacer;
    const end = fixEnd(Math.min(w.n, w.end + WINDOW_STEP));
    if (end - start > WINDOW_MAX) {
      const newStart = fixStart(end - WINDOW_MAX);
      const y0 = blockYs.current[start];
      const y1 = blockYs.current[newStart];
      if (y0 != null && y1 != null && newStart > start) {
        recordHeights(start, newStart + 1);
        spacer = w.spacer + (y1 - y0);
        start = newStart;
      }
    }
    holdSliding(120);
    applyWin({ start, end, spacer });
  }, [currentWin, fixEnd, fixStart, recordHeights, holdSliding, applyWin]);

  // Scrolling up near the top of the window: add WINDOW_STEP lines above.
  // Their height is only estimated until they lay out; the first line that
  // was already on screen is the anchor, and handleBlockLayout corrects the
  // spacer by however much it moved, so the view does not jump.
  const slideUp = useCallback(() => {
    const w = currentWin();
    const start = fixStart(Math.max(0, w.start - WINDOW_STEP));
    if (start >= w.start) return;
    let est = 0;
    for (let i = start; i < w.start; i += 1) est += heightOf(i);
    let end = w.end;
    if (end - start > WINDOW_MAX) {
      const newEnd = fixEnd(start + WINDOW_MAX);
      recordHeights(newEnd - 1, end);
      end = newEnd;
    }
    const anchorY = blockYs.current[w.start];
    const anchorId = blocksRef.current[w.start]?.id;
    const anchor = anchorY != null && anchorId ? { id: anchorId, y: anchorY } : null;
    anchorRef.current = anchor;
    // If the estimate was exact the anchor row does not move, so its layout
    // never reports back: drop the anchor shortly after, or a later, real
    // change of that row (typing a longer line) would be mistaken for an
    // estimate error and shift the view.
    if (anchor) {
      setTimeout(() => {
        if (anchorRef.current === anchor) anchorRef.current = null;
      }, 500);
    }
    holdSliding(400);
    applyWin({ start, end, spacer: start === 0 ? 0 : Math.max(0, Math.round(w.spacer - est)) });
  }, [currentWin, fixStart, fixEnd, heightOf, recordHeights, holdSliding, applyWin]);

  // A fast fling that went past the mounted lines into the spacer: rebuild
  // the window around the line estimated to be at that scroll position.
  const rewindowAt = useCallback(
    (y) => {
      const w = currentWin();
      const firstY = blockYs.current[w.start];
      const base = firstY != null ? firstY - w.spacer : 0;
      const target = y - base;
      let acc = 0;
      let i = 0;
      while (i < w.n - 1 && acc + heightOf(i) <= target) {
        acc += heightOf(i);
        i += 1;
      }
      recordHeights(w.start, w.end);
      const start = fixStart(Math.max(0, i - JUMP_LEAD));
      const end = fixEnd(Math.min(w.n, start + JUMP_ROWS));
      holdSliding(300);
      applyWin({ start, end, spacer: spacerFor(start) });
    },
    [currentWin, heightOf, recordHeights, fixStart, fixEnd, holdSliding, applyWin, spacerFor]
  );

  // Called on every scroll event: slides the window when the view nears one
  // of its edges. Only reads refs, so scrolling never re-renders by itself.
  const slideWindowFor = useCallback(
    (y) => {
      if (slideBusyRef.current) return;
      const w = currentWin();
      const vh = viewportHRef.current;
      const ch = contentHRef.current;
      const firstY = blockYs.current[w.start];
      if (w.start > 0 && firstY != null && y + vh < firstY - vh) {
        rewindowAt(y);
        return;
      }
      if (w.end < w.n && ch - (y + vh) < WINDOW_EDGE_PX) {
        slideDown();
        return;
      }
      if (w.start > 0 && firstY != null && y - firstY < WINDOW_EDGE_PX) {
        slideUp();
      }
    },
    [currentWin, rewindowAt, slideDown, slideUp]
  );

  useEffect(() => {
    slideRecheckRef.current = () => slideWindowFor(scrollYRef.current);
  }, [slideWindowFor]);

  // Enter at the last mounted line: the new line must be mounted too.
  const keepInsertedRowMounted = useCallback(
    (index) => {
      const w = currentWin();
      // Keeps the window at most WINDOW_MAX lines (writing many new lines at
      // the end of a script used to grow it without limit). Lines are dropped
      // from the side farther from the new line: above it (the spacer grows
      // by their exact measured height) or below it.
      const bounded = (next) => {
        if (next.end - next.start <= WINDOW_MAX) return next;
        if (index - next.start > WINDOW_MAX / 2) {
          const newStart = fixStart(next.end - WINDOW_MAX);
          const y0 = blockYs.current[next.start];
          const y1 = blockYs.current[newStart];
          if (newStart > next.start && newStart < index && y0 != null && y1 != null) {
            recordHeights(next.start, newStart + 1);
            return { ...next, start: newStart, spacer: next.spacer + (y1 - y0) };
          }
          return next;
        }
        return { ...next, end: fixEnd(next.start + WINDOW_MAX) };
      };
      if (index >= w.start && index < w.end) {
        // Inserted inside the window: grow it by one so its last line stays.
        applyWin(bounded({ ...w, end: Math.min(w.n, w.end + 1) }));
        return;
      }
      if (index >= w.end && index < w.end + WINDOW_STEP) {
        applyWin(bounded({ ...w, end: fixEnd(Math.min(w.n, index + 1)) }));
        return;
      }
      moveWindowTo(index);
    },
    [currentWin, applyWin, fixEnd, fixStart, recordHeights, moveWindowTo]
  );

  // Scroll to a block, moving the window there first if needed. Each new jump
  // cancels the previous one (rapid Up/Down taps or match hops no longer fight
  // over the scroll position).
  const jumpSeqRef = useRef(0);
  const revealBlock = useCallback(
    (index, topGap) => {
      if (index == null || index < 0) return;
      const seq = ++jumpSeqRef.current;
      const w = currentWin();
      const moved = index < w.start || index >= w.end;
      if (moved) moveWindowTo(index);
      const deadline = Date.now() + 5000;
      const attempt = () => {
        if (seq !== jumpSeqRef.current) return; // a newer jump took over
        const ww = winRef.current;
        const y = blockYs.current[index];
        if (y != null && index >= ww.start && index < ww.end) {
          // A far jump lands instantly (animating across the spacer would
          // only show blank space); a near one scrolls smoothly. No lines are
          // loaded or dropped while it travels, so nothing shifts under it
          // and it lands exactly on the target.
          holdSliding(moved ? 300 : 600);
          scrollRef.current?.scrollTo({ y: Math.max(0, y - topGap), animated: !moved });
          return;
        }
        if (Date.now() < deadline) setTimeout(attempt, 40);
      };
      if (moved) setTimeout(attempt, 40);
      else attempt();
    },
    [currentWin, moveWindowTo, holdSliding]
  );
  useEffect(() => {
    revealBlockRef.current = revealBlock;
  }, [revealBlock]);

  // "End": jump to the last line, landing reliably at the bottom once mounted.
  const goToScriptEnd = useCallback(() => {
    const last = blocksRef.current.length - 1;
    if (last < 0) return;
    const seq = ++jumpSeqRef.current;
    const w = currentWin();
    const moved = last < w.start || last >= w.end;
    if (moved) moveWindowTo(last);
    const deadline = Date.now() + 5000;
    const attempt = () => {
      if (seq !== jumpSeqRef.current) return;
      const ww = winRef.current;
      if (last >= ww.start && last < ww.end && blockYs.current[last] != null) {
        holdSliding(moved ? 300 : 600);
        scrollRef.current?.scrollToEnd({ animated: !moved });
        return;
      }
      if (Date.now() < deadline) setTimeout(attempt, 40);
    };
    if (moved) setTimeout(attempt, 40);
    else attempt();
  }, [currentWin, moveWindowTo, holdSliding]);

  // "Top": jump to the first line with only the first chunk mounted.
  const goToScriptTop = useCallback(() => {
    jumpSeqRef.current += 1; // cancel any jump still waiting
    const w = currentWin();
    recordHeights(w.start, w.end);
    holdSliding(300);
    applyWin({ start: 0, end: fixEnd(Math.min(w.n, RENDER_CHUNK)), spacer: 0 });
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    });
  }, [currentWin, recordHeights, holdSliding, applyWin, fixEnd]);

  useEffect(
    () => () => {
      jumpSeqRef.current += 1; // stop any jump still waiting
      if (slideTimerRef.current) clearTimeout(slideTimerRef.current);
    },
    []
  );

  // -------------------------------------------------------------------------
  // Scene buttons (⌃ ⌄) and the "SCENE 12 / 400" label
  // -------------------------------------------------------------------------
  // They follow the scene at the TOP OF THE SCREEN (not the cursor), so after
  // scrolling by hand ⌄ goes to the very next scene. Finding it is a binary
  // search over line positions, and the label only re-renders when the scene
  // changes — scrolling and typing stay as light as before.
  const scenePosRef = useRef(-1);
  // Right after a button jump, the target scene counts as current (the view
  // is still travelling), so quick repeated taps step one scene each.
  const sceneLockUntilRef = useRef(0);

  // Last mounted line starting at or above `probe` (content y), or -1.
  const rowAtY = useCallback(
    (probe) => {
      const w = currentWin();
      let lo = w.start;
      let hi = w.end - 1;
      let ans = -1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const y = blockYs.current[mid];
        if (y == null) return -1; // window still laying out
        if (y <= probe) {
          ans = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      return ans;
    },
    [currentWin]
  );

  // Position in the heading list of the scene that line `row` belongs to.
  const scenePosForRow = useCallback((row) => {
    const heads = headingIdxRef.current;
    let lo = 0;
    let hi = heads.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (heads[mid] <= row) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }, []);

  const setCurrentScene = useCallback((pos) => {
    if (pos === scenePosRef.current) return;
    scenePosRef.current = pos;
    setScenePos(pos);
  }, []);

  // A jumped-to heading lands 80px below the top; look a bit below that.
  const SCENE_PROBE = 90;
  const trackSceneAt = useCallback(
    (y) => {
      if (Date.now() < sceneLockUntilRef.current) return;
      const row = rowAtY(y + SCENE_PROBE);
      if (row >= 0) setCurrentScene(scenePosForRow(row));
    },
    [rowAtY, scenePosForRow, setCurrentScene]
  );

  // ⌄ (+1): the next scene after the one on screen. ⌃ (-1): back to the top
  // of the scene on screen if its heading has scrolled away, else the
  // previous scene.
  const stepScene = useCallback(
    (dir) => {
      const heads = headingIdxRef.current;
      if (!heads.length) return;
      let pos;
      let atHeading;
      if (Date.now() < sceneLockUntilRef.current) {
        pos = scenePosRef.current;
        atHeading = true;
      } else {
        const y = scrollYRef.current;
        const row = rowAtY(y + SCENE_PROBE);
        pos = row >= 0 ? scenePosForRow(row) : scenePosRef.current;
        const w = currentWin();
        const h = pos >= 0 ? heads[pos] : -1;
        const hy = h >= w.start && h < w.end ? blockYs.current[h] : null;
        atHeading = pos < 0 || (hy != null && hy >= y - 4);
      }
      pos = Math.min(pos, heads.length - 1);
      const target = dir > 0 ? pos + 1 : atHeading ? pos - 1 : pos;
      if (target < 0 || target >= heads.length) return;
      sceneLockUntilRef.current = Date.now() + 800;
      setCurrentScene(target);
      revealBlock(heads[target], 80);
    },
    [rowAtY, scenePosForRow, currentWin, setCurrentScene, revealBlock]
  );
  const goPrevScene = useCallback(() => stepScene(-1), [stepScene]);
  const goNextScene = useCallback(() => stepScene(1), [stepScene]);

  const handleEditorScroll = useCallback(
    (e) => {
      const y = e.nativeEvent.contentOffset.y;
      scrollYRef.current = y;
      slideWindowFor(y);
      trackSceneAt(y);
      // Top/End button: points up once the view is past the middle of the
      // script (estimated, as lines below the window are not drawn) and more
      // than a screen down. State changes only when the middle is crossed, so
      // scrolling does not re-render the editor.
      const vh = viewportHRef.current;
      const w = currentWin();
      const estTotal = contentHRef.current + Math.max(0, w.n - w.end) * avgRowHeight();
      const lower = y > 80 && y > (estTotal - vh) / 2;
      if (lower !== showTopRef.current) {
        showTopRef.current = lower;
        setShowTop(lower);
      }
    },
    [slideWindowFor, trackSceneAt, currentWin, avgRowHeight]
  );

  // Scene shown in the label: before any scroll, a script that starts with a
  // heading is on its first scene; kept inside the list after deletions.
  const shownScenePos = Math.min(
    scenePos < 0 && headingIdx[0] === 0 ? 0 : scenePos,
    headingIdx.length - 1
  );

  const toggleTopEnd = useCallback(() => {
    if (showTopRef.current) goToScriptTop();
    else goToScriptEnd();
  }, [goToScriptTop, goToScriptEnd]);

  // Scene-only mode: the Scene Heading element is locked while the scene still
  // has a typed heading. Memoised so the toolbar gets the same array (and can
  // skip re-rendering) until that actually changes.
  const sceneHasHeading = !!sceneId && blocks.some((b) => b.type === headingKey && b.text.trim());
  const toolbarDisabledKeys = useMemo(
    () => (sceneHasHeading ? [headingKey] : NO_KEYS),
    [sceneHasHeading, headingKey]
  );

  // The Script Elements toolbar element. Rendered in one of two holders below:
  // inside a KeyboardStickyView while typing in the editor (so it rides above
  // the editor keyboard), and inside a plain View while the filename dialog is
  // open (so that dialog's keyboard can never lift it).
  const scriptElementsToolbar = (
    <ElementToolbar
      active={activeElement}
      formatId={formatId}
      onSelect={changeElement}
      bottomInset={0}
      // Scene-only mode: the Scene Heading element is normally locked, but
      // only while the scene still has a typed heading. If the heading was
      // cleared (or never entered), unlock it so it can be made again;
      // once a heading exists, it locks again.
      disabledKeys={toolbarDisabledKeys}
    />
  );

  // The filename dialog opens in its own window, so the editor's focused line
  // keeps its cursor and stays wired to the keyboard even while the dialog's
  // input is focused (a second cursor + keyboard-driven editor movement).
  // Release the editor's focus the moment the dialog opens so the filename
  // field is the only focused input; nothing is re-focused on close.
  useEffect(() => {
    if (!filenameVisible) return;
    Object.values(inputRefs.current).forEach((ref) => ref?.blur?.());
  }, [filenameVisible]);

  // Scene Breakdown popups and the character rename dialog own their keyboard
  // too. Release the editor's focus while one is open (so the popup's own input
  // is the only focused one) and again right after it closes — otherwise the OS
  // hands focus straight back to a script field, dropping the cursor into the
  // typing area. Nothing is focused again until the user taps a line themselves.
  const scenePopupWasOpenRef = useRef(false);
  useEffect(() => {
    const wasOpen = scenePopupWasOpenRef.current;
    scenePopupWasOpenRef.current = editorPopupOpen;
    const blurEditors = () =>
      Object.values(inputRefs.current).forEach((ref) => ref?.blur?.());
    if (editorPopupOpen) {
      blurEditors();
      return;
    }
    if (!wasOpen) return;
    // The popup keeps itself mounted for its close animation, and Android only
    // hands focus back to the script field once the dialog is fully dismissed.
    // Clear the returned cursor with blurs that land after the dialog is gone,
    // so no cursor is left active in the typing area.
    const clearFocus = () => {
      Keyboard.dismiss();
      blurEditors();
    };
    const t1 = setTimeout(clearFocus, 200);
    const t2 = setTimeout(clearFocus, 450);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [editorPopupOpen]);

  // Keep the Script Elements toolbar hidden until the popup's / filename
  // dialog's keyboard has fully gone, so it never re-enters its lifted holder
  // while the keyboard is still sliding away. The flag is set from a scheduled
  // callback (never synchronously inside the effect) to avoid cascading renders;
  // the 700ms fallback only fires if the keyboard visibility event is missed.
  useEffect(() => {
    if (dialogOpen) {
      const t = setTimeout(() => setHideToolbar(true), 0);
      return () => clearTimeout(t);
    }
    if (!hideToolbar) return undefined;
    const t = setTimeout(() => setHideToolbar(false), keyboardVisible ? 700 : 0);
    return () => clearTimeout(t);
  }, [dialogOpen, keyboardVisible, hideToolbar]);

  // Whenever the keyboard opens or closes (or changes height), the area of the
  // viewport that is still visible changes, so re-frame the focused block and
  // keep the line being typed visible above the keyboard and the toolbar.
  // Skipped while the filename dialog is open: that keyboard belongs to the
  // dialog, so the editor must not re-frame or scroll.
  useEffect(() => {
    if (!keyboardVisible || dialogOpen) return;
    const t = setTimeout(() => {
      if (activeIndex >= 0) keepBlockVisible(activeIndex);
    }, 120);
    return () => clearTimeout(t);
  }, [keyboardVisible, activeIndex, keepBlockVisible, dialogOpen]);
  useEffect(() => {
    if (!searchVisible || !searchQuery.trim()) return undefined;
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 120);
    return () => clearTimeout(timer);
  }, [searchVisible, searchQuery]);
  const searchQ = searchVisible && searchQuery.trim() ? debouncedSearchQuery.trim() : '';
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
    setDebouncedSearchQuery('');
    setActiveMatch(0);
  }, []);

  const closeSearch = useCallback(() => {
    Keyboard.dismiss();
    setSearchVisible(false);
    setSearchQuery('');
    setDebouncedSearchQuery('');
    setActiveMatch(0);
  }, []);

  const changeSearchQuery = useCallback((q) => {
    setSearchQuery(q);
    if (!q.trim()) setDebouncedSearchQuery('');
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

  // Scroll the editor so the active match is visible — only when the search
  // itself changes (new query, next/previous). Typing elsewhere in the script
  // also produces a new match list, and re-scrolling on that used to yank the
  // view back to the match on every keystroke.
  const lastRevealRef = useRef(null);
  useEffect(() => {
    if (!searchVisible) {
      lastRevealRef.current = null;
      return;
    }
    if (searchMatches.length === 0) return;
    const m = searchMatches[safeActiveMatch];
    if (!m) return;
    const key = `${searchQ}\u0000${safeActiveMatch}`;
    if (lastRevealRef.current === key) return;
    lastRevealRef.current = key;
    revealBlock(m.blockIndex, 100);
  }, [searchVisible, searchMatches, safeActiveMatch, searchQ, revealBlock]);

  const formatLabelSafe = (format) => {
    switch (format) {
      case 'pdf': return 'PDF';
      case 'fdx': return 'Final Draft (FDX)';
      case 'fountain': return 'Fountain';
      case 'docx': return 'Word (DOCX)';
      case 'txt': return 'Plain Text (TXT)';
      case 'html': return 'HTML';
      case EXPORT_FORMATS.PROJECT: return 'KEYSCRIPT';
      default: return String(format);
    }
  };

  const handleExport = async (format, mode = 'save') => {
    if (handledFormatRef.current === format || exporting) return;
    handledFormatRef.current = format;
    setExportVisible(false);
    const snapshot = blocksRef.current.map((b) => ({ ...b }));
    // A project file can carry characters/locations/props even with no script
    // text, so only the plain screenplay formats require written content.
    if (format !== EXPORT_FORMATS.PROJECT && !snapshot.some((b) => b.text.trim())) {
      handledFormatRef.current = null;
      Alert.alert('Nothing to export', 'Add some screenplay content before exporting.');
      return;
    }
    // Every format asks for a filename first via the app's custom popup.
    setFilenameFormat(format);
    setFilenameMode(mode);
    setFilenameValue(script?.title || '');
    setFilenameVisible(true);
  };

  const runExport = async (format, snapshot, customName, mode = 'save', options = null) => {
    setExporting(formatLabelSafe(format));
    setExportPhase('preparing');
    try {
      // Returns null when the user cancels the Android folder picker, which is
      // a clean cancel rather than a failure.
      const savedName =
        format === EXPORT_FORMATS.PROJECT
          ? await exportProject(db, scriptId, snapshot, customName, mode, setExportPhase)
          : await exportScript(script, snapshot, format, customName, mode, options, setExportPhase);
      // Other platforms deliver via a share sheet even when Save was tapped.
      if (savedName && mode === 'save' && Platform.OS === 'android') {
        setExportAlert({
          tone: 'success',
          title: 'Saved',
          message: `${savedName} was saved to the folder you chose.`,
        });
      }
    } catch (e) {
      console.warn('export error', e);
      setExportAlert({
        tone: 'error',
        title: 'Export failed',
        message: e?.message || 'Something went wrong while exporting.',
      });
    } finally {
      setExportPhase(null);
      setExporting(null);
    }
  };

  const handledFormatRef = useRef(null);

  const filenameSaveLabel = filenameMode === 'share' ? 'Share' : 'Save';

  const filenameDialogTitle = (
    filenameFormat === 'fdx' ? 'Save FDX As'
    : filenameFormat === 'fountain' ? 'Save Fountain As'
    : filenameFormat === 'docx' ? 'Save DOCX As'
    : filenameFormat === 'txt' ? 'Save TXT As'
    : filenameFormat === 'html' ? 'Save HTML As'
    : filenameFormat === EXPORT_FORMATS.PROJECT ? 'Save KEYSCRIPT As'
    : 'Save PDF As'
  ).replace('Save', filenameSaveLabel);

  const filenameDialogMessage =
    filenameMode === 'share'
      ? `Enter a filename for this ${formatLabelSafe(filenameFormat)} file to share.`
      : `Enter a filename for this ${formatLabelSafe(filenameFormat)} export. You can edit it before saving.`;

  const openExportMenu = () => {
    handledFormatRef.current = null;
    setExportVisible(true);
  };

  const closeFilenameDialog = () => {
    handledFormatRef.current = null;
    setFilenameVisible(false);
  };

  // Renames a character everywhere it appears as a Character cue in the
  // screenplay (extensions like "(V.O.)" are kept), saving to the same data.
  const renameCharacter = useCallback(
    (oldName, newName) => {
      const target = String(oldName).trim().toUpperCase();
      const next = applyCapitalization(ELEMENTS.CHARACTER, String(newName).trim(), formatId);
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
    [commitBlocks, formatId]
  );

  // Shared by the one-column and two-column layouts: position bookkeeping for a
  // row once it has laid out (focus a just-created line, keep the typing line
  // visible above the toolbar and keyboard).
  const handleBlockLayout = useCallback(
    (index, block, y, h) => {
      blockYs.current[index] = y + spacing.md;
      blockHs.current[index] = h;
      // Lines were just added above this one (window slid up). Their real
      // height differs from the estimate, so this line moved: shrink/grow the
      // spacer by the same amount to put it back where it was on screen. At
      // the very top the spacer must be 0, so the scroll moves instead.
      const anchor = anchorRef.current;
      if (anchor && anchor.id === block.id) {
        anchorRef.current = null;
        const delta = y + spacing.md - anchor.y;
        if (Math.abs(delta) > 0.5) {
          const w = winRef.current;
          const fixed = w.spacer - delta;
          const spacer = w.start === 0 ? 0 : Math.max(0, Math.round(fixed));
          const shift = spacer - fixed;
          if (spacer !== w.spacer) {
            const next = { ...w, spacer };
            winRef.current = next;
            setWin(next);
          }
          if (Math.abs(shift) > 0.5) {
            scrollRef.current?.scrollTo({ y: Math.max(0, scrollYRef.current + shift), animated: false });
          }
        }
      }
      // This row was just created by pressing Enter. Focus it now that its
      // position is known, so the native ScrollView doesn't jump to the top.
      if (pendingFocusIdRef.current === block.id) {
        pendingFocusIdRef.current = null;
        requestAnimationFrame(() => inputRefs.current[block.id]?.focus?.());
        keepBlockVisible(index);
      } else if (index === activeIndex) {
        // The row being typed in re-lays out as it grows/wraps; keep it visible
        // above the toolbar and keyboard so the typing line never goes missing.
        keepBlockVisible(index);
      }
    },
    [activeIndex, keepBlockVisible]
  );

  // Focuses a line's field (caret at `caret`) and makes sure the keyboard
  // really opens. A tapped plain-text line becomes a brand-new field; when
  // that line sits low on the screen (the last lines visible), Android can
  // give the field the cursor before the field is fully on screen, and then
  // skips opening the keyboard. So if the keyboard is still not up (or
  // opening) a moment later, the field is asked for the focus once more.
  const focusField = useCallback((node, id, caret) => {
    const run = () => {
      if (inputIdRef.current !== id || inputRefs.current[id] !== node) return;
      node.focus?.();
      if (caret != null) requestAnimationFrame(() => node.setSelection?.(caret, caret));
    };
    requestAnimationFrame(run);
    // On Android a field asks for the keyboard at the very moment it takes the
    // focus. A field that was JUST created is often not yet connected to the
    // keyboard system then, so that request is silently dropped: cursor, no
    // keyboard. Asking the (already focused) field again a moment later opens
    // it. The field is never released in between (that only repeated the same
    // race and could close a keyboard that was sliding open), and nothing is
    // asked once the keyboard is up or on its way.
    [120, 300, 600].forEach((ms) =>
      setTimeout(() => {
        if (keyboardVisibleRef.current || keyboardComingRef.current || Keyboard.isVisible()) return;
        if (inputIdRef.current !== id || inputRefs.current[id] !== node) return;
        node.focus?.();
      }, ms)
    );
  }, []);

  const registerBlockRef = useCallback((id, node) => {
    inputRefs.current[id] = node;
  }, []);

  // A tapped plain-text line has just become a field and that field has been
  // laid out on screen: focus it now, with the caret where the tap was.
  // (Focusing as soon as the field was created — before Android had placed
  // it — gave lines low on the screen, and two-column cells, a cursor but no
  // keyboard.)
  const inputReady = useCallback(
    (id) => {
      const tap = pendingTapRef.current;
      const node = inputRefs.current[id];
      if (!tap || tap.id !== id || !node) return;
      pendingTapRef.current = null;
      focusField(node, id, tap.caret);
    },
    [focusField]
  );

  // Light lines: a tap on a plain-text line makes it the text field.
  const activateBlock = useCallback(
    (index, caret) => {
      const b = blocksRef.current[index];
      if (!b) return;
      const field = inputRefs.current[b.id];
      if (b.id === inputIdRef.current && field) {
        focusField(field, b.id, caret);
        return;
      }
      // Keyboard visibility events can lag behind focus. Keep the original
      // field mounted across rapid taps until onFocusBlock confirms the handoff.
      const previousId = inputIdRef.current;
      if (previousId) setKeepInputId(kept => kept ?? previousId);
      pendingTapRef.current = { id: b.id, caret };
      setEditing(b.id);
    },
    [setEditing, focusField]
  );

  // The latest row handlers. Rows call them through the stable `rowCtx`
  // wrappers below, so a row only re-renders when its own block, position,
  // focus or search highlight changes — not on every keystroke elsewhere.
  // (Updated after each render, before any event can call it.)
  const rowHandlersRef = useRef(null);
  useLayoutEffect(() => {
    rowHandlersRef.current = {
      onFocusBlock,
      updateBlockText,
      handleEnterAt,
      handleBackspaceOnEmpty,
      handleBlockLayout,
    };
  });

  // Everything a block row needs from the screen, handed to <EditorBlock>.
  // Same object for the editor's whole life (all members are stable).
  const rowCtx = useMemo(
    () => ({
      onFocusBlock: (index) => rowHandlersRef.current?.onFocusBlock(index),
      updateBlockText: (index, text) => rowHandlersRef.current?.updateBlockText(index, text),
      handleEnterAt: (index, rightText) => rowHandlersRef.current?.handleEnterAt(index, rightText),
      handleBackspaceOnEmpty: (index) => rowHandlersRef.current?.handleBackspaceOnEmpty(index),
      handleBlockLayout: (index, block, y, h) =>
        rowHandlersRef.current?.handleBlockLayout(index, block, y, h),
      getAvRowY,
      setAvRowY,
      registerBlockRef,
      activateBlock,
      inputReady,
    }),
    [getAvRowY, setAvRowY, registerBlockRef, activateBlock, inputReady]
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
              <SaveBadge status={saveStatus} />
              <IconBtn name="arrow-undo" onPress={handleUndo} disabled={!history.canUndo} />
              <IconBtn name="arrow-redo" onPress={handleRedo} disabled={!history.canRedo} />
              <IconBtn name="search" onPress={openSearch} />
              <IconBtn name="share-outline" onPress={openExportMenu} />
            </View>
          )
        }
      />

      {profile.features.sceneNav ? (
        <View style={styles.sceneNavBar}>
          <View style={[styles.sceneNavInner, { width: pageWidth }]}>
            <Text style={styles.sceneNavLabel} numberOfLines={1}>
              {profile.panel.headingLabel}
              {headingIdx.length
                ? ` ${shownScenePos >= 0 ? shownScenePos + 1 : '–'} / ${headingIdx.length}`
                : ''}
            </Text>
            <View style={styles.sceneNavBtns}>
              <IconBtn
                name="chevron-up"
                onPress={goPrevScene}
                disabled={shownScenePos <= 0}
                label={`Previous ${profile.panel.headingLabel.toLowerCase()}`}
              />
              <IconBtn
                name="chevron-down"
                onPress={goNextScene}
                disabled={shownScenePos >= headingIdx.length - 1}
                label={`Next ${profile.panel.headingLabel.toLowerCase()}`}
              />
              <View style={styles.sceneNavDivider} />
              <IconBtn
                family="material"
                name={showTop ? 'vertical-align-top' : 'vertical-align-bottom'}
                onPress={toggleTopEnd}
                disabled={!loaded || !navReady}
                label={showTop ? 'Go to top of script' : 'Go to end of script'}
              />
            </View>
          </View>
        </View>
      ) : null}

      {/* Plain column on purpose: it must NOT be shrunk by the keyboard. Resizing
          this container used to reduce the editing viewport to
          "parent height - keyboard height", so the focused line could only be
          framed inside that tiny leftover strip. The Script Elements toolbar is
          lifted above the keyboard on its own (below), and Keyboard Controller
          adds the keyboard height to the scrollable area, so the content can now
          use every pixel of the screen above the keyboard. */}
      <View style={styles.flex}>
          <View style={styles.charactersWrap}>
            {profile.panel.characters ? (
              <View style={{ width: pageWidth }}>
                <CharactersSection
                  title={profile.panel.charactersLabel}
                  formatId={formatId}
                  characters={characters}
                  collapseSignal={collapseSignal}
                  onRenameCharacter={renameCharacter}
                  onPopupOpenChange={setCharacterPopupOpen}
                />
              </View>
            ) : null}
            {sceneId ? (
              <View style={{ width: pageWidth, marginTop: spacing.sm }}>
                <SceneDetailsSection
                  sceneId={sceneId}
                  scriptId={scriptId}
                  characters={characters}
                  formatId={formatId}
                  collapseSignal={collapseSignal}
                  onPopupOpenChange={setScenePopupOpen}
                />
              </View>
            ) : null}
          </View>
          {/* Keeps the line being typed above the keyboard: the focused block is
              scrolled into view by Keyboard Controller, with the toolbar height
              added so it can clear the Script Elements toolbar too. Disabled
              while a filename dialog / popup owns the keyboard AND while that
              keyboard is still dismissing (`hideToolbar`), so it never re-applies
              its keyboard padding or scrolls the script as the popup closes. */}
          {isAv ? (
            <View style={[styles.avHeader, { width: pageWidth }]}>
              <Text style={[styles.avHeaderLabel, styles.avHeaderLeft, { width: avCellWidth + pagePadH }]}>VIDEO</Text>
              <Text style={[styles.avHeaderLabel, { width: avCellWidth + pagePadH }]}>AUDIO</Text>
            </View>
          ) : null}
          {/* A plain ScrollView: only keepBlockVisible() moves the script for
              the keyboard. (A keyboard-aware scroll view also auto-scrolled to
              the focused line; on Android 15+ edge-to-edge both scrolled at
              once and fought, so the line ended up under the keyboard and
              manual scrolling glitched.) */}
          <ScrollView
          ref={scrollRef}
          style={styles.editorScroll}
          contentContainerStyle={styles.editorContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          contentInset={{ bottom: TOOLBAR_HEIGHT }}
          scrollIndicatorInsets={{ bottom: TOOLBAR_HEIGHT }}
          showsVerticalScrollIndicator={false}
          onLayout={(e) => {
            viewportHRef.current = e.nativeEvent.layout.height;
          }}
          onContentSizeChange={(_w, h) => {
            contentHRef.current = h;
          }}
          onScroll={handleEditorScroll}
          scrollEventThrottle={16}
        >
          <View style={[styles.page, { width: pageWidth }, isAv && { paddingHorizontal: pagePadH }]}>
            {!loaded ? (
              <View style={styles.editorLoading}>
                <EditorSkeleton />
              </View>
            ) : blocks.length === 0 ? (
              <Pressable onPress={() => changeElement(profile.elements[0])} style={styles.startEmpty}>
                <Text style={styles.startEmptyText}>Tap here and start typing…</Text>
              </Pressable>
            ) : (
              <>
              {/* Stands in for the lines above the moving window. */}
              {winStart > 0 && win.spacer > 0 ? <View style={{ height: win.spacer }} /> : null}
              {!isAv ? (
                mountedBlocks.map((block, i) => {
                  const index = winStart + i;
                  return (
                    <EditorBlock
                      key={block.id}
                      block={block}
                      index={index}
                      widthPx={pageWidth}
                      rowKey={null}
                      formatId={formatId}
                      headingKey={headingKey}
                      focused={index === activeIndex}
                      live={block.id === inputId || block.id === keepInputId}
                      overlay={blockOverlays[index] ?? null}
                      ctx={rowCtx}
                    />
                  );
                })
              ) : (
                avRows.map((row) =>
                  row.kind === 'full' ? (
                    <EditorBlock
                      key={row.block.id}
                      block={row.block}
                      index={row.index}
                      widthPx={pageWidth}
                      rowKey={null}
                      formatId={formatId}
                      headingKey={headingKey}
                      focused={row.index === activeIndex}
                      live={row.block.id === inputId || row.block.id === keepInputId}
                      overlay={blockOverlays[row.index] ?? null}
                      ctx={rowCtx}
                    />
                  ) : (
                    <AvRowView
                      key={row.key}
                      rowKey={row.key}
                      video={row.video}
                      videoIndex={row.videoIndex}
                      audio={row.audio}
                      audioIndex={row.audioIndex}
                      videoFocused={!!row.video && row.videoIndex === activeIndex}
                      audioFocused={!!row.audio && row.audioIndex === activeIndex}
                      videoLive={!!row.video && (row.video.id === inputId || row.video.id === keepInputId)}
                      audioLive={!!row.audio && (row.audio.id === inputId || row.audio.id === keepInputId)}
                      videoOverlay={row.video ? blockOverlays[row.videoIndex] ?? null : null}
                      audioOverlay={row.audio ? blockOverlays[row.audioIndex] ?? null : null}
                      cellWidth={avCellWidth}
                      formatId={formatId}
                      headingKey={headingKey}
                      ctx={rowCtx}
                    />
                  )
                )
              )}
              </>
            )}
          </View>
          {/* Room under the last line so it can scroll above the keyboard and
              toolbar (the window is not resized for the keyboard). */}
          <View style={{ height: editorKeyboardSpace }} />
        </ScrollView>



        {/* Keeps the Script Elements toolbar above the keyboard on every platform
            and screen size. Keyboard Controller drives the vertical position from
            the real keyboard frame natively (UI thread), so no height is hardcoded
            or measured on the JS side and it works identically in debug and
            release builds. Lifting only offsets the toolbar visually, leaving the
            space it occupies in the column untouched so the scroll viewport above
            is never resized. The screen's safe-area bottom inset is added back so
            the toolbar sits flush on top of the keyboard (the SafeAreaView keeps
            it that much above the very bottom of the window).

            Strict rule: the toolbar is lifted ONLY while the Script Elements
            keyboard is the one being typed in. While a Scene Breakdown popup or
            the filename dialog owns the keyboard it is rendered in place with
            `enabled` off, so it never rides above that keyboard; while either is
            the owner it is also hidden until the keyboard has fully dismissed, so
            it can never jump up as the popup closes. */}
        <KeyboardStickyView
          enabled={!dialogOpen && !hideToolbar}
          offset={{ opened: insets.bottom }}
          style={[styles.toolbarSlot, (dialogOpen || hideToolbar) && styles.toolbarHidden]}
        >
          {draftClip && draftClip.blocks.length > 0 && draftClip.formatId === formatId ? (
            <View style={styles.pasteClipRow}>
              <Pressable
                onPress={pasteDraftClip}
                style={({ pressed }) => [styles.pasteClipBtn, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel={`Paste copied ${draftClip.label.toLowerCase()}`}
              >
                <Ionicons name="clipboard-outline" size={15} color={colors.surface} />
                <Text style={styles.pasteClipText} numberOfLines={1}>
                  Paste {draftClip.label}
                </Text>
              </Pressable>
              <Pressable
                onPress={clearDraftClip}
                hitSlop={8}
                style={({ pressed }) => [styles.pasteClipClose, pressed && { opacity: 0.7 }]}
                accessibilityRole="button"
                accessibilityLabel="Dismiss copied draft"
              >
                <Ionicons name="close" size={15} color={colors.inkMuted} />
              </Pressable>
            </View>
          ) : null}
          {scriptElementsToolbar}
        </KeyboardStickyView>
      </View>

      <NavDrawer
        visible={drawerVisible}
        onRequestClose={() => setDrawerVisible(false)}
        title={script?.title || 'Key Scripts'}
        badge={profile.shortLabel}
        look={formatLook(colors, formatId)}
        items={[
          // Saves what was just typed first, so the preview shows the latest text.
          { key: 'preview', section: 'Script', icon: 'eye-outline', label: 'Preview', onPress: () => { flushSave(); router.push(`/preview?script=${scriptId}`); } },
          { key: 'notes', section: 'Script', icon: 'document-text-outline', label: 'Script Notes', onPress: () => { flushSave(); router.push(`/script-notes?script=${scriptId}`); } },
          {
            key: 'versions',
            section: 'Script',
            icon: 'time-outline',
            label: 'Past Drafts',
            hint: 'Restore older backups',
            onPress: () => {
              flushSave();
              router.push(`/version-history?script=${scriptId}`);
            },
          },
          { key: 'router', section: 'Planning', icon: 'map-outline', label: `${profile.panel.headingLabel} Breakdown`, onPress: () => router.push(`/router/${scriptId}`) },
          // Every format with character profiles (Film, Stage Play) — the same
          // list as the script card on Home.
          ...(profile.panel.characterProfiles
            ? [{ key: 'characters', section: 'Planning', icon: 'people-outline', label: profile.panel.charactersLabel, onPress: () => { flushSave(); router.push(`/characters?script=${scriptId}`); } }]
            : []),
          ...(profile.panel.location
            ? [{ key: 'locations', section: 'Planning', icon: 'location-outline', label: profile.panel.location === 'Set' ? 'Sets' : 'Locations', onPress: () => router.push(`/locations?script=${scriptId}`) }]
            : []),
          ...(profile.panel.props
            ? [{ key: 'props', section: 'Planning', icon: 'cube-outline', label: 'Props', onPress: () => router.push(`/props?script=${scriptId}`) }]
            : []),
        ]}
      />

      <ExportSheet
        formatId={formatId}
        visible={exportVisible}
        onClose={() => {
          handledFormatRef.current = null;
          setExportVisible(false);
        }}
        onExport={handleExport}
      />

      <FilenameDialog
        visible={filenameVisible}
        value={filenameValue}
        onChangeText={setFilenameValue}
        saveLabel={filenameMode === 'share' ? 'Share' : 'Export'}
        title={filenameDialogTitle}
        message={filenameDialogMessage}
        showPageNumbers={filenameFormat === EXPORT_FORMATS.PDF}
        pageNumbers={pdfPageNumbers}
        onTogglePageNumbers={() => setPdfPageNumbers((v) => !v)}
        onCancel={closeFilenameDialog}
        onSave={() => {
          if (!filenameValue.trim()) return;
          setFilenameVisible(false);
          runExport(
            filenameFormat,
            blocksRef.current.map((b) => ({ ...b })),
            filenameValue,
            filenameMode,
            filenameFormat === EXPORT_FORMATS.PDF ? { pageNumbers: pdfPageNumbers } : null
          );
        }}
      />

      <Modal
        visible={!!exportAlert}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setExportAlert(null)}
      >
        <Pressable style={styles.alertBackdrop} onPress={() => setExportAlert(null)}>
          <Pressable style={styles.alertCard} onPress={() => {}}>
            <View
              style={[
                styles.alertIconWrap,
                { backgroundColor: exportAlert?.tone === 'error' ? colors.dangerSoft : colors.successSoft },
              ]}
            >
              <Ionicons
                name={exportAlert?.tone === 'error' ? 'alert-circle' : 'checkmark-circle'}
                size={28}
                color={exportAlert?.tone === 'error' ? colors.danger : colors.success}
              />
            </View>
            <Text style={styles.alertTitle}>{exportAlert?.title}</Text>
            {exportAlert?.message ? (
              <Text style={styles.alertMessage}>{exportAlert.message}</Text>
            ) : null}
            <Pressable
              onPress={() => setExportAlert(null)}
              accessibilityRole="button"
              accessibilityLabel="OK"
              style={({ pressed }) => [
                styles.alertBtn,
                { backgroundColor: exportAlert?.tone === 'error' ? colors.ink : colors.success },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={[styles.alertBtnText, { color: colors.surface }]}>OK</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      {exportPhase && exporting ? (
        <View
          style={[
            styles.exportToastWrap,
            { bottom: Math.max(insets.bottom, spacing.md) + TOOLBAR_HEIGHT + spacing.sm },
          ]}
          pointerEvents="none"
          accessibilityLiveRegion="polite"
        >
          <View style={styles.exportToast}>
            <ActivityIndicator size="small" color={colors.surface} />
            <Text style={styles.exportToastText}>
              {exportPhase === 'saving' ? `Saving ${exporting}…` : `Preparing ${exporting}…`}
            </Text>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

// Small status dot instead of text: yellow while saving, green once saved
// (the colour cross-fades), red if saving failed.
const SAVE_DOT_LEVEL = { saving: 0, saved: 1, idle: 1, error: 2 };

function SaveBadge({ status }) {
  // Subscribes to the save status itself, so only this dot re-renders when a
  // save starts or finishes.
  const state = useSyncExternalStore(status.subscribe, status.get);
  const { colors } = useTheme();
  const styles = useStyles();
  const [level] = useState(() => new Animated.Value(SAVE_DOT_LEVEL[state] ?? 1));
  useEffect(() => {
    Animated.timing(level, {
      toValue: SAVE_DOT_LEVEL[state] ?? 1,
      duration: 350,
      useNativeDriver: false,
    }).start();
  }, [state, level]);
  const backgroundColor = level.interpolate({
    inputRange: [0, 1, 2],
    outputRange: ['#F5B301', colors.success, colors.danger],
  });
  const label = state === 'saving' ? 'Saving' : state === 'error' ? 'Save error' : 'Saved';
  return (
    <View style={styles.saveBadge} accessibilityLabel={label}>
      <Animated.View style={[styles.saveDot, { backgroundColor }]} />
    </View>
  );
}

function IconBtn({ name, onPress, disabled, family, label }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const Icon = family === 'material' ? MaterialIcons : Ionicons;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconBtn,
        pressed && styles.iconBtnPressed,
        disabled && styles.iconBtnDisabled,
      ]}
    >
      <Icon name={name} size={22} color={disabled ? colors.inkFaint : colors.ink} />
    </Pressable>
  );
}

// A parenthetical is stored as its inner text only, and the field displays it
// as "(inner)". Whatever the field reports back is turned into the inner text
// again: the first "(" and the last ")" are the fixed brackets and are dropped
// wherever the caret put the typed text, so the brackets can never be typed
// over, duplicated or deleted.
// Labels shown in front of podcast cue lines (editor only).
const AUDIO_CUE_TAGS = { sfx: 'SFX', music: 'MUSIC', note: 'NOTE', timecode: 'TIME' };

// Length of the text a line's field shows (a parenthetical wears brackets);
// used to put the caret at the end of the line, before a closing ")".
function shownLength(block) {
  const len = block?.text?.length ?? 0;
  return block?.type === ELEMENTS.PARENTHETICAL ? len + 1 : len;
}

// Light lines: turns a tap on a plain-text line into a caret position. The
// script font is monospaced, so the column is the tap's distance from the
// line's left edge divided by the character width.
function caretFromTap(lines, shownText, x, y) {
  if (!Array.isArray(lines) || lines.length === 0) return shownText.length;
  let offset = 0;
  let line = lines[lines.length - 1];
  let lineOffset = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const l = lines[i];
    if (y < l.y + l.height || i === lines.length - 1) {
      line = l;
      lineOffset = offset;
      break;
    }
    offset += l.text.length;
  }
  const visible = line.text.replace(/\s+$/, '');
  if (!visible.length) return Math.min(shownText.length, lineOffset);
  const charW = line.width / visible.length;
  const col = charW > 0 ? Math.round((x - line.x) / charW) : visible.length;
  return Math.min(shownText.length, lineOffset + Math.min(visible.length, Math.max(0, col)));
}

function innerOfParenthetical(shown) {
  let inner = shown.startsWith('(') ? shown.slice(1) : shown;
  const close = inner.lastIndexOf(')');
  if (close >= 0) inner = inner.slice(0, close) + inner.slice(close + 1);
  return inner;
}

// Render highlighted match spans over a match-free TextInput. The overlay uses
// exactly the same typography so the highlight lines up with the real text,
// while non-matched text stays invisible (transparent). Never edits the block.
function SearchOverlay({ segments, inputStyles }) {
  const { colors } = useTheme();
  const styles = useStyles();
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

// A two-column row: Video on the left, Audio on the right. It reports its own
// position so each block inside it knows where it sits in the scroll content.
// Memoised on plain props, so typing in one row leaves the others untouched.
const AvRowView = memo(function AvRowView({
  rowKey,
  video,
  videoIndex,
  audio,
  audioIndex,
  videoFocused,
  audioFocused,
  videoLive,
  audioLive,
  videoOverlay,
  audioOverlay,
  cellWidth,
  formatId,
  headingKey,
  ctx,
}) {
  const styles = useStyles();
  return (
    <View
      style={styles.avRow}
      onLayout={(e) => {
        const { y, height } = e.nativeEvent.layout;
        ctx.setAvRowY(rowKey, y);
        if (video) ctx.handleBlockLayout(videoIndex, video, y, height);
        if (audio) ctx.handleBlockLayout(audioIndex, audio, y, height);
      }}
    >
      <View style={[styles.avCell, styles.avCellLeft, { width: cellWidth }]}>
        {video ? (
          <EditorBlock
            block={video}
            index={videoIndex}
            widthPx={cellWidth}
            rowKey={rowKey}
            formatId={formatId}
            headingKey={headingKey}
            focused={videoFocused}
            live={videoLive}
            overlay={videoOverlay}
            ctx={ctx}
          />
        ) : null}
      </View>
      <View style={[styles.avCell, { width: cellWidth }]}>
        {audio ? (
          <EditorBlock
            block={audio}
            index={audioIndex}
            widthPx={cellWidth}
            rowKey={rowKey}
            formatId={formatId}
            headingKey={headingKey}
            focused={audioFocused}
            live={audioLive}
            overlay={audioOverlay}
            ctx={ctx}
          />
        ) : null}
      </View>
    </View>
  );
});

// One script line wired to the editor screen. Kept as its own component so the
// screen's refs are only ever touched from event callbacks, never while rendering.
//
// Memoised: every prop is either the line's own data (an unchanged block keeps
// the same object), a primitive, or the stable `ctx`, so a keystroke re-renders
// only the line being typed in — not every loaded line of the script.
const EditorBlock = memo(function EditorBlock({
  block,
  index,
  widthPx,
  rowKey,
  formatId,
  headingKey,
  focused,
  live,
  overlay,
  ctx,
}) {
  const blockStyles = useMemo(
    () => buildBlockStyle(block.type, widthPx, formatId),
    [block.type, widthPx, formatId]
  );
  return (
    <BlockRow
      block={block}
      formatId={formatId}
      isHeading={block.type === headingKey}
      blockStyles={blockStyles}
      focused={focused}
      live={live}
      onActivate={(caret) => ctx.activateBlock(index, caret)}
      onInputReady={() => ctx.inputReady(block.id)}
      onFocus={() => ctx.onFocusBlock(index)}
      onChangeText={(t) => ctx.updateBlockText(index, t)}
      onEnter={(rightText) => ctx.handleEnterAt(index, rightText)}
      onBackspaceOnEmpty={() => ctx.handleBackspaceOnEmpty(index)}
      onLayout={(y, h) =>
        ctx.handleBlockLayout(index, block, (rowKey ? ctx.getAvRowY(rowKey) : 0) + y, h)
      }
      registerRef={(node) => ctx.registerBlockRef(block.id, node)}
      overlay={overlay}
    />
  );
});

function BlockRow({
  block,
  formatId,
  isHeading,
  blockStyles,
  focused,
  live,
  onActivate,
  onInputReady,
  onFocus,
  onChangeText,
  onEnter,
  onBackspaceOnEmpty,
  onLayout,
  registerRef,
  overlay,
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  // Scene Headings get a soft light background that fades in smoothly while the
  // row is focused (being typed in) and fades back out on blur. Other element
  // types render exactly as before — no background layer at all.
  const isSceneHeading = isHeading;
  // sceneBg drives a two-level background: resting (0) = light tint,
  // focused (1) = stronger tint. For non-scene-heading blocks it stays 0.
  const [sceneBg] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!isSceneHeading) return;
    Animated.timing(sceneBg, {
      toValue: focused ? 1 : 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [isSceneHeading, focused, sceneBg]);
  const sceneBgOpacity = sceneBg.interpolate({
    inputRange: [0, 1],
    // scene heading always shows 0.22 tint; rises to 0.72 when focused
    outputRange: [0.22, 0.72],
  });
  const isParenthetical = block.type === ELEMENTS.PARENTHETICAL;
  // What the field shows: parentheticals wear their brackets.
  const shownText = isParenthetical ? `(${block.text})` : block.text;
  const inputRef = useRef(null);
  // Line boxes of the plain-text (light) version, to place the caret on tap.
  const linesRef = useRef(null);
  const shownLenRef = useRef(shownText.length);
  useEffect(() => {
    shownLenRef.current = shownText.length;
  }, [shownText]);
  const handleKey = (e) => {
    if (e.nativeEvent.key === 'Backspace' && block.text === '') {
      onBackspaceOnEmpty();
    }
  };
  // A single newline burst can be reported by the native TextInput more than
  // once while typing fast. Suppressing the exact same input within a short
  // window guarantees it is split into exactly one new block (no duplicate
  // lines); an id that differs, or the same id typed again later, is real new
  // typing that must still be handled.
  const lastSplitRef = useRef(null);
  const handleChange = (shown) => {
    shownLenRef.current = shown.length;
    const t = isParenthetical ? innerOfParenthetical(shown) : shown;
    if (t.includes('\n')) {
      const now = Date.now();
      if (lastSplitRef.current && lastSplitRef.current.t === t && now - lastSplitRef.current.at < 250) {
        return;
      }
      lastSplitRef.current = { t, at: now };
      const idx = t.indexOf('\n');
      const left = t.slice(0, idx);
      // Only the first newline starts a new block; flatten any further ones so
      // a block never stores a line break inside its text (which would render
      // as phantom extra lines with partial versions of the content).
      const right = t.slice(idx + 1).replace(/\n+/g, ' ').trim();
      onChangeText(left);
      onEnter(right);
    } else {
      lastSplitRef.current = null;
      onChangeText(t);
    }
  };
  // Caret position, used to split the line where Enter was pressed without the
  // native field ever inserting a newline (see submitBehavior below).
  const caretRef = useRef(null);
  const handleSelectionChange = (e) => {
    const sel = e.nativeEvent?.selection;
    if (sel) caretRef.current = sel;
    // The caret lives between the brackets, never in front of "(" or after ")".
    if (isParenthetical && sel) {
      requestAnimationFrame(() => {
        const cur = caretRef.current;
        if (!cur) return;
        const max = Math.max(1, shownLenRef.current - 1);
        const start = Math.min(Math.max(cur.start, 1), max);
        const end = Math.min(Math.max(cur.end, 1), max);
        if (start !== cur.start || end !== cur.end) inputRef.current?.setSelection?.(start, end);
      });
    }
  };
  // Enter is handled as a "submit": the field never grows a newline (which the
  // JS then had to strip, briefly bouncing the caret back a line), so the caret
  // moves cleanly straight to the new block.
  const handleSubmit = () => {
    const text = block.text;
    // For a parenthetical the caret counts the "(" in front of the text.
    const shift = isParenthetical ? 1 : 0;
    const idx = caretRef.current
      ? Math.min(text.length, Math.max(0, caretRef.current.start - shift))
      : text.length;
    const left = text.slice(0, idx);
    const right = text.slice(idx).replace(/\n+/g, ' ').trim();
    if (left !== text) onChangeText(left);
    onEnter(right);
  };

  const isDialogue = block.type === ELEMENTS.DIALOGUE;
  // Podcast scripts: SFX, Music, Note and Timecode lines wear a small label,
  // matching how the exports mark them ("SFX:", "MUSIC:", "NOTE:",
  // "[00:45]"), so a cue never looks like a speaker name. Display only — the
  // saved text is unchanged.
  const cueTag = formatId === 'audio' ? AUDIO_CUE_TAGS[block.type] ?? null : null;
  const { marginTop, marginBottom, paddingLeft, paddingRight, ...inputStyles } = blockStyles;
  const inputPlaceholder = block.type === ELEMENTS.VIDEO
      ? 'Video'
      : block.type === ELEMENTS.AUDIO
        ? 'Audio'
        : '';

  // The search highlight sits over the same "(text)" the field shows.
  const overlaySegments =
    overlay && isParenthetical
      ? [{ text: '(', match: false }, ...overlay, { text: ')', match: false }]
      : overlay;
  const overlayNode = overlaySegments ? <SearchOverlay segments={overlaySegments} inputStyles={inputStyles} /> : null;

  // Light line: the same text in the same style, drawn as plain text. A tap
  // turns it into the field with the caret where the finger landed.
  const handleLightPress = (e) => {
    const { locationX, locationY } = e.nativeEvent;
    onActivate(caretFromTap(linesRef.current, shownText, locationX, locationY));
  };
  const lightContent = overlaySegments
    ? overlaySegments.map((seg, i) => (
        <Text
          key={i}
          style={
            seg.match
              ? { backgroundColor: seg.active ? colors.searchMatchActive : colors.searchMatch }
              : null
          }
        >
          {seg.text}
        </Text>
      ))
    : shownText || inputPlaceholder || ' ';

  const input = !live ? (
    <View style={[styles.inputWrap, isDialogue && { paddingHorizontal: 8 }]}>
      <Text
        style={[styles.blockInput, inputStyles, !shownText && { color: colors.editorMuted }]}
        onPress={handleLightPress}
        onTextLayout={(e) => {
          linesRef.current = e.nativeEvent.lines;
        }}
        allowFontScaling={false}
        suppressHighlighting
      >
        {lightContent}
      </Text>
    </View>
  ) : (
    <View style={[styles.inputWrap, isDialogue && { paddingHorizontal: 8 }]}>
      <TextInput
        ref={(node) => {
          inputRef.current = node;
          registerRef(node);
        }}
        style={[styles.blockInput, inputStyles]}
        value={shownText}
        multiline
        submitBehavior="submit"
        onLayout={onInputReady}
        onFocus={onFocus}
        onChangeText={handleChange}
        onSelectionChange={handleSelectionChange}
        onSubmitEditing={handleSubmit}
        onKeyPress={handleKey}
        selectionColor={colors.accent}
        autoCapitalize={isUppercaseElement(block.type, formatId) ? 'characters' : block.type === ELEMENTS.PARENTHETICAL ? 'none' : 'sentences'}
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
      onLayout={(e) => onLayout(e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
    >
      {isSceneHeading ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.sceneHeadingBg, { opacity: sceneBgOpacity }]}
        />
      ) : null}
      <View style={[styles.parentheticalRow, (isParenthetical || block.type === ELEMENTS.DIALOGUE) && { paddingLeft, paddingRight }]}>
        {cueTag ? (
          // A box exactly one text line tall, with the label centred in it,
          // so the label lines up with the middle of the line's first row.
          <View
            style={[styles.cueTagSlot, { height: inputStyles.lineHeight ?? 16 }]}
            pointerEvents="none"
          >
            <View style={styles.cueTag}>
              <Text style={styles.cueTagText} allowFontScaling={false}>
                {cueTag}
              </Text>
            </View>
          </View>
        ) : null}
        {input}
      </View>
    </View>
  );
}

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  safe: { flex: 1, backgroundColor: c.background },
  flex: { flex: 1, overflow: 'hidden' },
  // Holds the Script Elements toolbar's slot in the column. It keeps its normal
  // height so the editor viewport is identical whether the keyboard is open or
  // closed, and stays unclipped because the toolbar is drawn above this box.
  toolbarSlot: { flexShrink: 0, overflow: 'visible' },
  // Keeps the slot's height (so the editor viewport never changes) while hiding
  // the toolbar completely while a Scene Breakdown popup owns the keyboard.
  toolbarHidden: { opacity: 0 },
  sceneNavBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  sceneNavInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'center',
  },
  sceneNavLabel: {
    flexShrink: 1,
    marginRight: spacing.sm,
    fontSize: 12,
    fontWeight: '600',
    color: c.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  sceneNavBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sceneNavDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
    marginHorizontal: 4,
    backgroundColor: c.line,
  },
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
    backgroundColor: c.surfaceMuted,
  },
  saveDot: { width: 10, height: 10, borderRadius: 5 },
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
    backgroundColor: c.surfaceMuted,
    marginLeft: 2,
  },
  iconBtnPressed: { backgroundColor: c.surfacePressed },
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
    flexShrink: 0,
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
  },
  editorContent: { padding: spacing.md, alignItems: 'center', paddingBottom: spacing.xl + TOOLBAR_HEIGHT },
  page: {
    minHeight: 300,
    backgroundColor: c.editorPage,
    borderRadius: radius.lg,
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: c.line,
  },
  startEmpty: {
    paddingVertical: 40,
    paddingHorizontal: spacing.md,
  },
  startEmptyText: {
    fontFamily: SCREENPLAY_FORMATS[ELEMENTS.ACTION].fontFamily,
    fontSize: 12,
    color: c.editorMuted,
  },
  editorLoading: {
    width: '100%',
  },
  // Custom scrollbar overlay, pinned to the right edge of the editing area.
  scrollBarTrack: {
    position: 'absolute',
    right: 2,
    width: 5,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  scrollBarThumb: {
    width: 5,
    borderRadius: radius.pill,
    backgroundColor: c.inkMuted,
  },
  blockRow: {
    width: '100%',
  },
  // Two-column (Video | Audio) layout.
  avHeader: {
    flexDirection: 'row',
    alignSelf: 'center',
    marginHorizontal: spacing.md,
    backgroundColor: c.surfaceMuted,
    borderTopLeftRadius: radius.md,
    borderTopRightRadius: radius.md,
  },
  avHeaderLabel: {
    paddingVertical: 6,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    color: c.inkMuted,
  },
  avHeaderLeft: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: c.lineStrong,
  },
  avRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
  },
  avCell: {
    paddingHorizontal: 4,
  },
  avCellLeft: {
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: c.lineStrong,
  },
  sceneHeadingBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: c.accentSoft,
    borderRadius: radius.md,
  },
  parentheticalRow: {
    flexDirection: 'row',
    // Top-align so the ( ) sit on the first text line (the input is taller than
    // one line and its text is top-aligned; centring pushed the brackets down).
    alignItems: 'flex-start',
    width: '100%',
  },
  // "SFX" / "MUSIC" label in front of a podcast cue line.
  cueTagSlot: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    marginRight: 6,
  },
  cueTag: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.sm,
    backgroundColor: c.accentSoft,
  },
  cueTagText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: c.accentDeep,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  blockInput: {
    flex: 1,
    minHeight: 24,
    paddingTop: 0,
    paddingBottom: 0,
    color: c.editorInk,
    textAlignVertical: 'top',
  },
  pasteClipRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs + 3,
  },
  pasteClipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.ink,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  pasteClipText: {
    color: c.surface,
    fontSize: 13,
    fontWeight: '700',
  },
  pasteClipClose: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportToastWrap: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    alignItems: 'center',
  },
  exportToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: c.ink,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.pill,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  exportToastText: {
    color: c.surface,
    fontSize: 14,
    fontWeight: '600',
  },
  alertBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.scrim,
    paddingHorizontal: spacing.lg,
  },
  alertCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    backgroundColor: c.surface,
    padding: spacing.lg,
  },
  alertIconWrap: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  alertTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: c.ink,
  },
  alertMessage: {
    marginTop: spacing.sm,
    fontSize: 15,
    lineHeight: 22,
    color: c.inkMuted,
  },
  alertBtn: {
    marginTop: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
  },
  alertBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
