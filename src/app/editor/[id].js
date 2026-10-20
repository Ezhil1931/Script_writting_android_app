import { useSQLiteContext } from 'expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
  useKeyboardState,
} from 'react-native-keyboard-controller';
import { AppHeader } from '../../components/AppHeader';
import { CharactersSection } from '../../components/CharactersSection';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EditorSearchBar } from '../../components/EditorSearchBar';
import { ElementToolbar } from '../../components/ElementToolbar';
import { ExportSheet } from '../../components/ExportSheet';
import { FilenameDialog } from '../../components/FilenameDialog';
import { NavDrawer } from '../../components/NavDrawer';
import { SceneDetailsSection } from '../../components/SceneDetailsSection';
import { exportScript, exportProject, EXPORT_FORMATS } from '../../exporters/exportService';
import { SCREENPLAY_FORMATS, buildBlockStyle } from '../../format/screenplayFormats';
import { useHistory } from '../../hooks/useHistory';
import { useScript } from '../../hooks/useScripts';
import { updateScriptBlocks, moveScriptToTrash } from '../../db/scripts';
import {
  applyCapitalization,
  buildSearchSegments,
  createBlock,
  ELEMENTS,
  extractCharacters,
  findMatches,
  isUppercaseElement,
  parseBlocks,
  SMART_NEXT,
} from '../../models/screenplay';
import { colors, radius, spacing, shadow } from '../../theme/colors';

const SAVE_DELAY = 500;
const PAGE_MAX_WIDTH = 460;
const TOOLBAR_HEIGHT = 56;

// Performance tuning for very large scripts. Only a window ("prefix") of the
// blocks array is actually mounted at once: the editor starts with the first
// RENDER_CHUNK blocks and mounts more on demand as the user scrolls toward the
// bottom. PRELOAD_ROWS is how many rows before the end of the mounted window we
// start loading the next batch, so the next lines are ready before they come
// into view (no blank wall, no lag).
const RENDER_CHUNK = 30;
const PRELOAD_ROWS = 12;
// Height estimate (px) for one not-yet-measured block, used only to give the
// custom scrollbar a sensible total length for the parts of the script that
// have not been laid out yet.
const EST_ROW_HEIGHT = 30;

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
  const insets = useSafeAreaInsets();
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

  const [sceneDetailsExpanded, setSceneDetailsExpanded] = useState(false);
  const toggleSceneDetails = useCallback(() => setSceneDetailsExpanded((v) => !v), []);
  const [focusedIndex, setFocusedIndex] = useState(0);
  // How many blocks are actually mounted in the editor. Starts with the first
  // chunk and grows as the user scrolls near the bottom, so a huge script is
  // rendered lazily while every feature that works on the full array (save,
  // undo, characters, scene navigation, search) still sees all blocks.
  const [renderCount, setRenderCount] = useState(RENDER_CHUNK);
  // True once the script's blocks have been loaded from the database and put
  // into the store. Until then the editing area shows a loading state instead
  // of the ("Tap here and start typing…") empty state, which only makes sense
  // for a genuinely empty script.
  const [loaded, setLoaded] = useState(false);
  // Scene viewed via the Up/Down arrows. Kept separate from focus so jumping
  // between scenes never moves the cursor; cleared once a block is focused.
  const [navSceneId, setNavSceneId] = useState(null);
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
  const [exporting, setExporting] = useState(null);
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
  // 'save' writes to the device via the folder picker, 'share' opens the
  // native share sheet. Chosen by the two action buttons in the Export sheet.
  const [filenameMode, setFilenameMode] = useState('save');
  const [drawerVisible, setDrawerVisible] = useState(false);
  const [trashConfirmVisible, setTrashConfirmVisible] = useState(false);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatch, setActiveMatch] = useState(0);
  // Geometry for the custom scrollbar (requirement: the scrollbar must reflect
  // the WHOLE script from the start, not just the mounted window). `track` is
  // the visible height of the bar, `thumb` the thumb height, and `maxScroll`
  // the estimated total scrollable range for the full script.
  const [scrollBar, setScrollBar] = useState({ track: 0, thumb: 0, maxScroll: 1 });
  // Animated scroll offset that drives the thumb position without re-rendering
  // the editor on every scroll frame. A stable Animated.Value lives in state so
  // it is created exactly once and is safe to read during render.
  const [scrollThumbOffset] = useState(() => new Animated.Value(0));
  // Ref mirror of the scrollbar geometry so the scroll handler can read it
  // without being re-created on every geometry change.
  const scrollBarRef = useRef(scrollBar);
  useEffect(() => {
    scrollBarRef.current = scrollBar;
  }, [scrollBar]);
  // True while the soft keyboard is on screen, taken straight from Keyboard
  // Controller. Used to re-frame the focused block once the editing area has
  // resized; no keyboard height is read or calculated here.
  const keyboardVisible = useKeyboardState((state) => state.isVisible);
  // Real keyboard frame height as measured natively by Keyboard Controller
  // (never hardcoded). Only used to know how much of the scroll viewport the
  // keyboard covers, so the focused block can be framed in the screen area that
  // is still visible above it.
  const keyboardHeight = useKeyboardState((state) => state.height);

  const inputRefs = useRef({});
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
      // A brand-new project is opened ready to write: its first line is an
      // empty Scene Heading with the cursor already in it. This only happens
      // when the script has no typed content at all, so opening a script that
      // already has text never steals focus or moves the reading position.
      const blankNew = !sceneId && !working.some((b) => b.text.trim());
      // An empty/new project always opens on a Scene Heading line (default
      // element), even if an empty placeholder block of another type exists.
      const initial = blankNew
        ? working.length === 0
          ? [createBlock(ELEMENTS.SCENE_HEADING)]
          : working.map((b, i) => (i === 0 ? { ...b, type: ELEMENTS.SCENE_HEADING } : b))
        : working;
      resetHistory(initial);
      // Mark loading as done and size the initial mounted window. Normally it is
      // the first chunk, but if a deep-linked block (?focus=) lies further down
      // we mount up to and including it so its row exists to be scrolled to.
      const focusIdx = focusBlockRef.current
        ? working.findIndex((b) => b.id === focusBlockRef.current)
        : -1;
      setRenderCount(
        focusIdx >= 0 ? Math.min(working.length, focusIdx + RENDER_CHUNK) : RENDER_CHUNK
      );
      setLoaded(true);
      // Focus the first line once its row lays out, reusing the same deferred
      // focus path used after pressing Enter, so no hardcoded delay is needed.
      if (blankNew) pendingFocusIdRef.current = initial[0]?.id ?? null;
      const initialise = () => {
        setFocusedIndex(0);
        setSaveState('idle');
        if (blankNew) return;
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
    // Make sure the just-inserted line is inside the mounted window, otherwise
    // it would not render and the caret could not move to it.
    ensureRendered(newIndex);
    // Defer focusing the new line until it has actually been laid out. If we
    // focus right away the native ScrollView can scroll to a stale (wrong)
    // position of the just-mounted input, causing the jump to the top. The
    // new row's onLayout below focuses it once its position is known.
    pendingFocusIdRef.current = newBlock.id;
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
    setNavSceneId(null);
    pendingFocusIdRef.current = null;
    // Typing in the script always collapses the Characters / Scene Breakdown
    // cards so the script gets the full height. They can be re-opened from
    // their headers at any time.
    setCharactersExpanded(false);
    setSceneDetailsExpanded(false);
    setTimeout(() => {
      keepBlockVisible(index);
    }, 60);
  };

  // Scene up/down navigation. Lists every Scene Heading in the current
  // working set and jumps the editor to the previous/next scene. In
  // scene-only mode only a single scene is loaded, so both buttons disable.
  const sceneNav = useMemo(() => {
    const indices = [];
    blocks.forEach((b, i) => {
      if (b.type === ELEMENTS.SCENE_HEADING && b.text.trim()) indices.push(i);
    });
    if (indices.length === 0) {
      return { hasPrev: false, hasNext: false, prev: null, next: null };
    }
    // Anchor on the last scene the arrows landed on; otherwise follow the
    // currently focused block.
    const anchor =
      navSceneId != null ? blocks.findIndex((b) => b.id === navSceneId) : focusedIndex;
    let cur = -1;
    for (const i of indices) if (i <= (anchor >= 0 ? anchor : focusedIndex)) cur = i;
    if (cur < 0) cur = indices[0];
    const pos = indices.indexOf(cur);
    return {
      hasPrev: pos > 0,
      hasNext: pos < indices.length - 1,
      prev: pos > 0 ? indices[pos - 1] : null,
      next: pos < indices.length - 1 ? indices[pos + 1] : null,
    };
  }, [blocks, focusedIndex, navSceneId]);

  // Scrolls the editor to the given scene heading without moving the cursor.
  const goToSceneAt = (index) => {
    if (index == null || index < 0 || index >= blocks.length) return;
    setNavSceneId(blocks[index]?.id ?? null);
    // A scene beyond the mounted window must be mounted before we can scroll to
    // it; defer the scroll until its row has been laid out.
    if (index >= renderCount) {
      ensureRendered(index);
      const attempt = (tries) => {
        const y = blockYs.current[index];
        if (y != null) {
          scrollRef.current?.scrollTo({ y: Math.max(0, y - 80), animated: true });
        } else if (tries > 0) {
          setTimeout(() => attempt(tries - 1), 50);
        }
      };
      setTimeout(() => attempt(6), 60);
      return;
    }
    const y = blockYs.current[index];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 80), animated: true });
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
  const activeElement = activeIndex >= 0 ? blocks[activeIndex].type : ELEMENTS.SCENE_HEADING;

  // Only the first `renderCount` blocks are mounted. Because the window is
  // always a prefix of the array, no gap is ever left in the list and every
  // existing feature (focus, caret, keepBlockVisible, scene nav, search) uses
  // the same real indices as before.
  const mountedBlocks = useMemo(
    () => (renderCount >= blocks.length ? blocks : blocks.slice(0, renderCount)),
    [blocks, renderCount]
  );

  // Grow the mounted window by one chunk, capped at the total block count.
  const loadMore = useCallback(() => {
    setRenderCount((n) => (n >= blocks.length ? n : Math.min(blocks.length, n + RENDER_CHUNK)));
  }, [blocks.length]);

  // Make sure a given block index is mounted (used before jumping/scrolling to
  // a scene, a search match or a deep-linked block that lies past the current
  // window), so the target row exists and can be laid out + scrolled to.
  const ensureRendered = useCallback(
    (index) => {
      if (index == null || index < 0) return;
      setRenderCount((n) => (n > index ? n : Math.min(blocks.length, index + RENDER_CHUNK)));
    },
    [blocks.length]
  );

  // Geometry of the custom scrollbar. The track is the viewport height; the
  // thumb height is proportional to how much of the WHOLE script is currently
  // visible. Because only a prefix of a very large script is mounted, the
  // measured content height is extended by an estimate for every block that is
  // not mounted yet, so the bar is sized for the entire script from the start.
  const recomputeScrollBar = useCallback(() => {
    const vh = viewportHRef.current;
    const measured = contentHRef.current;
    const remaining = Math.max(0, blocks.length - renderCount);
    const estimatedTotal = measured + remaining * EST_ROW_HEIGHT;
    const track = vh;
    if (track <= 0 || estimatedTotal <= 0) {
      setScrollBar({ track: 0, thumb: 0, maxScroll: 1 });
      return;
    }
    const maxScroll = Math.max(1, estimatedTotal - vh);
    // Thumb never smaller than a grabbable size and never bigger than the track.
    const thumb = Math.max(28, Math.min(track, (vh / estimatedTotal) * track));
    setScrollBar((prev) =>
      prev.track === track && Math.abs(prev.thumb - thumb) < 0.5 && prev.maxScroll === maxScroll
        ? prev
        : { track, thumb, maxScroll }
    );
  }, [blocks.length, renderCount]);

  // Keep the scrollbar geometry in sync whenever the mounted window grows, a
  // script loads, or the viewport/content size changes.
  useEffect(() => {
    recomputeScrollBar();
  }, [recomputeScrollBar, loaded, keyboardHeight]);

  // Load the next batch just *before* the user reaches the bottom of the
  // mounted window, so new lines are ready before they scroll into view.
  const handleEditorScroll = useCallback(
    (e) => {
      const y = e.nativeEvent.contentOffset.y;
      scrollYRef.current = y;
      // Move the custom scrollbar thumb. It is positioned against the estimated
      // full-script length so it always shows how much of the whole script
      // remains, even while only part of it is mounted.
      const { track, thumb, maxScroll } = scrollBarRef.current;
      if (track > 0 && thumb > 0) {
        const travel = Math.max(0, track - thumb);
        const offset = Math.min(travel, Math.max(0, (y / maxScroll) * travel));
        scrollThumbOffset.setValue(offset);
      }
      const vh = viewportHRef.current;
      const ch = contentHRef.current;
      // Distance from the bottom of the content, in pixels. When the user is
      // within roughly PRELOAD_ROWS rows of the end (or the content is shorter
      // than the viewport), mount the next chunk.
      const remaining = ch - (y + vh);
      const trigger = Math.max(200, PRELOAD_ROWS * EST_ROW_HEIGHT);
      if (remaining <= trigger) loadMore();
    },
    [loadMore, scrollThumbOffset]
  );

  // The Script Elements toolbar element. Rendered in one of two holders below:
  // inside a KeyboardStickyView while typing in the editor (so it rides above
  // the editor keyboard), and inside a plain View while the filename dialog is
  // open (so that dialog's keyboard can never lift it).
  const scriptElementsToolbar = (
    <ElementToolbar
      active={activeElement}
      onSelect={changeElement}
      bottomInset={0}
      // Scene-only mode: the Scene Heading element is normally locked, but
      // only while the scene still has a typed heading. If the heading was
      // cleared (or never entered), unlock it so it can be made again;
      // once a heading exists, it locks again.
      disabledKeys={
        sceneId && blocks.some((b) => b.type === ELEMENTS.SCENE_HEADING && b.text.trim())
          ? [ELEMENTS.SCENE_HEADING]
          : []
      }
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
    // A match past the mounted window must be mounted before it can be scrolled
    // to; mount it and retry until its row has been laid out.
    if (m.blockIndex >= renderCount) {
      ensureRendered(m.blockIndex);
      const attempt = (tries) => {
        const y = blockYs.current[m.blockIndex];
        if (y != null) {
          scrollRef.current?.scrollTo({ y: Math.max(0, y - 100), animated: true });
        } else if (tries > 0) {
          setTimeout(() => attempt(tries - 1), 50);
        }
      };
      setTimeout(() => attempt(6), 60);
      return;
    }
    const y = blockYs.current[m.blockIndex];
    if (y != null) scrollRef.current?.scrollTo({ y: Math.max(0, y - 100), animated: true });
  }, [searchVisible, searchMatches, safeActiveMatch, renderCount, ensureRendered]);

  const formatLabelSafe = (format) => {
    switch (format) {
      case 'pdf': return 'PDF';
      case 'fdx': return 'Final Draft (FDX)';
      case 'fountain': return 'Fountain';
      case 'docx': return 'Word (DOCX)';
      case 'txt': return 'Plain Text (TXT)';
      case 'html': return 'HTML';
      case EXPORT_FORMATS.PROJECT: return 'Project';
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

  const runExport = async (format, snapshot, customName, mode = 'save') => {
    setExporting(formatLabelSafe(format));
    try {
      // Returns null when the user cancels the Android folder picker, which is
      // a clean cancel rather than a failure.
      const savedName =
        format === EXPORT_FORMATS.PROJECT
          ? await exportProject(db, scriptId, snapshot, customName, mode)
          : await exportScript(script, snapshot, format, customName, mode);
      if (savedName === null) return;
    } catch (e) {
      console.warn('export error', e);
      Alert.alert('Export failed', e?.message || 'Something went wrong while exporting.');
    } finally {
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
    : filenameFormat === EXPORT_FORMATS.PROJECT ? 'Save Project As'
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

  const confirmTrash = () => {
    setTrashConfirmVisible(true);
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
              <IconBtn name="share-outline" onPress={openExportMenu} />
            </View>
          )
        }
      />

      <View style={styles.sceneNavBar}>
        <View style={[styles.sceneNavInner, { width: pageWidth }]}>
          <Text style={styles.sceneNavLabel}>Scene</Text>
          <View style={styles.sceneNavBtns}>
            <IconBtn name="chevron-up" onPress={() => goToSceneAt(sceneNav.prev)} disabled={!sceneNav.hasPrev} />
            <IconBtn name="chevron-down" onPress={() => goToSceneAt(sceneNav.next)} disabled={!sceneNav.hasNext} />
          </View>
        </View>
      </View>

      {/* Plain column on purpose: it must NOT be shrunk by the keyboard. Resizing
          this container used to reduce the editing viewport to
          "parent height - keyboard height", so the focused line could only be
          framed inside that tiny leftover strip. The Script Elements toolbar is
          lifted above the keyboard on its own (below), and Keyboard Controller
          adds the keyboard height to the scrollable area, so the content can now
          use every pixel of the screen above the keyboard. */}
      <View style={styles.flex}>
          <View style={styles.charactersWrap}>
            <View style={{ width: pageWidth }}>
              <CharactersSection
                characters={characters}
                expanded={charactersExpanded}
                onToggle={toggleCharacters}
                onRenameCharacter={renameCharacter}
                onPopupOpenChange={setCharacterPopupOpen}
              />
            </View>
            {sceneId ? (
              <View style={{ width: pageWidth, marginTop: spacing.sm }}>
                <SceneDetailsSection
                  sceneId={sceneId}
                  scriptId={scriptId}
                  characters={characters}
                  expanded={sceneDetailsExpanded}
                  onToggle={toggleSceneDetails}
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
          <KeyboardAwareScrollView
          ref={scrollRef}
          enabled={!dialogOpen && !hideToolbar}
          style={styles.editorScroll}
          contentContainerStyle={styles.editorContent}
          extraKeyboardSpace={TOOLBAR_HEIGHT}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentInset={{ bottom: TOOLBAR_HEIGHT }}
          scrollIndicatorInsets={{ bottom: TOOLBAR_HEIGHT }}
          showsVerticalScrollIndicator={false}
          onLayout={(e) => {
            viewportHRef.current = e.nativeEvent.layout.height;
            recomputeScrollBar();
          }}
          onContentSizeChange={(_w, h) => {
            contentHRef.current = h;
            recomputeScrollBar();
          }}
          onScroll={handleEditorScroll}
          scrollEventThrottle={16}
        >
          <View style={[styles.page, { width: pageWidth }]}>
            {!loaded ? (
              <View style={styles.editorLoading}>
                <ActivityIndicator color={colors.accent} />
              </View>
            ) : blocks.length === 0 ? (
              <Pressable onPress={() => changeElement(ELEMENTS.SCENE_HEADING)} style={styles.startEmpty}>
                <Text style={styles.startEmptyText}>Tap here and start typing…</Text>
              </Pressable>
            ) : (
              mountedBlocks.map((block, index) => (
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
onLayout={(y, h) => {
  blockYs.current[index] = y + spacing.md;
  blockHs.current[index] = h;
  // This row was just created by pressing Enter. Focus it now that its
  // position is known, so the native ScrollView doesn't jump to the top.
  if (pendingFocusIdRef.current === block.id) {
    pendingFocusIdRef.current = null;
    focusInput(block.id);
    keepBlockVisible(index);
  } else if (index === activeIndex) {
    // The row being typed in re-lays out as it grows/wraps; keep it visible
    // above the toolbar and keyboard so the typing line never goes missing.
    keepBlockVisible(index);
  }
}}
                  registerRef={(node) => {
                    inputRefs.current[block.id] = node;
                  }}
                  overlay={blockOverlays[index] ?? null}
                />
              ))
            )}
          </View>
        </KeyboardAwareScrollView>

        {/* Custom scrollbar. The native indicator only knows about the blocks
            that are mounted, so with a lazily loaded huge script it would
            understate the length. This bar is sized from the WHOLE script (its
            thumb shrinks as the estimated total grows) and its thumb is driven
            by the animated scroll offset on the UI thread, so it stays accurate
            and cheap. Hidden while a dialog/popup owns the keyboard. */}
        {loaded && blocks.length > 0 && scrollBar.track > 0 && !dialogOpen && !hideToolbar ? (
          <View
            pointerEvents="none"
            style={[styles.scrollBarTrack, { height: scrollBar.track, bottom: TOOLBAR_HEIGHT }]}
          >
            <Animated.View
              style={[
                styles.scrollBarThumb,
                { height: scrollBar.thumb, transform: [{ translateY: scrollThumbOffset }] },
              ]}
            />
          </View>
        ) : null}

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
          {scriptElementsToolbar}
        </KeyboardStickyView>
      </View>

      <NavDrawer
        visible={drawerVisible}
        onRequestClose={() => setDrawerVisible(false)}
        title={script?.title || 'Key Scripts'}
        items={[
          { key: 'router', icon: 'map-outline', label: 'Scene Breakdown', onPress: () => router.push(`/router/${scriptId}`) },
          { key: 'locations', icon: 'location-outline', label: 'Locations', onPress: () => router.push(`/locations?script=${scriptId}`) },
          { key: 'props', icon: 'cube-outline', label: 'Props', onPress: () => router.push(`/props?script=${scriptId}`) },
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

      <FilenameDialog
        visible={filenameVisible}
        value={filenameValue}
        onChangeText={setFilenameValue}
        saveLabel={filenameMode === 'share' ? 'Share' : 'Export'}
        title={filenameDialogTitle}
        message={filenameDialogMessage}
        onCancel={closeFilenameDialog}
        onSave={() => {
          if (!filenameValue.trim()) return;
          setFilenameVisible(false);
          runExport(
            filenameFormat,
            blocksRef.current.map((b) => ({ ...b })),
            filenameValue,
            filenameMode
          );
        }}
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
  focused,
  onFocus,
  onChangeText,
  onEnter,
  onBackspaceOnEmpty,
  onLayout,
  registerRef,
  overlay,
}) {
  // Scene Headings get a soft light background that fades in smoothly while the
  // row is focused (being typed in) and fades back out on blur. Other element
  // types render exactly as before — no background layer at all.
  const isSceneHeading = block.type === ELEMENTS.SCENE_HEADING;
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
  const handleChange = (t) => {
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
  };
  // Enter is handled as a "submit": the field never grows a newline (which the
  // JS then had to strip, briefly bouncing the caret back a line), so the caret
  // moves cleanly straight to the new block.
  const handleSubmit = () => {
    const text = block.text;
    const idx = caretRef.current ? caretRef.current.start : text.length;
    const left = text.slice(0, idx);
    const right = text.slice(idx).replace(/\n+/g, ' ').trim();
    if (left !== text) onChangeText(left);
    onEnter(right);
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
        submitBehavior="submit"
        onFocus={onFocus}
        onChangeText={handleChange}
        onSelectionChange={handleSelectionChange}
        onSubmitEditing={handleSubmit}
        onKeyPress={handleKey}
        selectionColor={colors.accent}
        autoCapitalize={isUppercaseElement(block.type) ? 'characters' : undefined}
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
      {/* The ( ) characters are always rendered so switching between
          Parenthetical and any other element never remounts the TextInput
          (a remount would drop focus and the cursor would jump to another
          line). For non-parenthetical rows they are hidden with no size. */}
      <View
        style={[styles.parentheticalRow, isParenthetical && { paddingLeft, paddingRight }]}
      >
        <Text
          style={[
            styles.parenChar,
            isParenthetical && {
              fontFamily: blockStyles.fontFamily,
              fontSize: blockStyles.fontSize,
              lineHeight: blockStyles.lineHeight,
            },
            !isParenthetical && styles.parenHidden,
          ]}
        >
          (
        </Text>
        {input}
        <Text
          style={[
            styles.parenChar,
            isParenthetical && {
              fontFamily: blockStyles.fontFamily,
              fontSize: blockStyles.fontSize,
              lineHeight: blockStyles.lineHeight,
            },
            !isParenthetical && styles.parenHidden,
          ]}
        >
          )
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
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
    fontSize: 12,
    fontWeight: '600',
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  sceneNavBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
    flexShrink: 0,
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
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
  editorLoading: {
    paddingVertical: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Custom scrollbar overlay, pinned to the right edge of the editing area.
  scrollBarTrack: {
    position: 'absolute',
    right: 2,
    width: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  scrollBarThumb: {
    width: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.inkMuted,
  },
  blockRow: {
    width: '100%',
  },
  sceneHeadingBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
  },
  parentheticalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
  },
  parenChar: {
    color: colors.editorMuted,
  },
  parenHidden: {
    position: 'absolute',
    width: 0,
    height: 0,
    opacity: 0,
    overflow: 'hidden',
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