import * as Clipboard from 'expo-clipboard';
import { useSQLiteContext } from 'expo-sqlite';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EditorSearchBar } from '../components/EditorSearchBar';
import { EditorSkeleton } from '../components/EditorSkeleton';
import { EmptyState } from '../components/EmptyState';
import { useProPassActive } from '../hooks/useProPassActive';
import {
  diffScriptBlocks,
  getScriptBlocks,
  getScriptHeader,
  getScriptVersion,
  listScriptVersions,
  MAX_VERSIONS_PER_SCRIPT,
  saveCurrentScriptVersion,
  saveVersionAsNewScript,
} from '../db/versions';
import { buildBlockStyle } from '../format/screenplayFormats';
import { getScriptFormat } from '../format/scriptFormats';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { setDraftClip } from '../utils/draftClipboard';
import { relativeTimeLong } from '../utils/datetime';

const CONTENT_MAX_WIDTH = 560;
const previewCache = new Map();
const PREVIEW_CHUNK = 120;
const PREVIEW_BUFFER = 40;
const PREVIEW_DEFAULT_ROW_H = 38;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatClockTime(d) {
  const h24 = d.getHours();
  const m = d.getMinutes();
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

function formatFriendlyDateTime(ts) {
  const value = Number(ts);
  if (!ts || !Number.isFinite(value) || value <= 0) return 'Saved draft';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Saved draft';
  const now = new Date();
  const time = formatClockTime(d);
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return `Today, ${time}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  if (isYesterday) return `Yesterday, ${time}`;
  const dayLabel = `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear()
    ? `${dayLabel}, ${time}`
    : `${dayLabel} ${d.getFullYear()}, ${time}`;
}

function renderHighlightedText(text, ranges, activeIdx, colors) {
  if (!ranges || ranges.length === 0) return text;
  const parts = [];
  let cursor = 0;
  for (let i = 0; i < ranges.length; i += 1) {
    const r = ranges[i];
    if (r.start > cursor) parts.push(text.slice(cursor, r.start));
    const isActive = r.matchIdx === activeIdx;
    parts.push(
      <Text
        key={`${r.start}-${r.end}`}
        style={{ backgroundColor: isActive ? colors.searchMatchActive : colors.searchMatch }}
      >
        {text.slice(r.start, r.end)}
      </Text>
    );
    cursor = r.end;
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

const DraftBlockRow = memo(function DraftBlockRow({
  index,
  text,
  blockStyle,
  textStyle,
  ranges,
  activeIdx,
  matchColor,
  activeMatchColor,
  onBlockLayout,
  isHeading,
  onCopySection,
  copied,
  copyBtnStyle,
  copyTextStyle,
  copyIconColor,
  copiedIconColor,
  headingRowStyle,
  headingTextWrapStyle,
}) {
  const content = (
    <Text
      selectable
      style={[blockStyle, textStyle]}
      onLayout={isHeading ? undefined : (e) => onBlockLayout(index, e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
    >
      {ranges && ranges.length > 0
        ? renderHighlightedText(text, ranges, activeIdx, {
            searchMatch: matchColor,
            searchMatchActive: activeMatchColor,
          })
        : text}
    </Text>
  );

  if (!isHeading) return content;

  return (
    <View
      style={headingRowStyle}
      onLayout={(e) => onBlockLayout(index, e.nativeEvent.layout.y, e.nativeEvent.layout.height)}
    >
      <View style={headingTextWrapStyle}>{content}</View>
      <Pressable
        style={({ pressed }) => [copyBtnStyle, pressed && { opacity: 0.7 }]}
        onPress={() => onCopySection(index)}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Copy this scene"
      >
        <Ionicons
          name={copied ? 'checkmark' : 'copy-outline'}
          size={13}
          color={copied ? copiedIconColor : copyIconColor}
        />
        <Text style={[copyTextStyle, copied && { color: copiedIconColor }]}>
          {copied ? 'Copied' : 'Copy'}
        </Text>
      </Pressable>
    </View>
  );
});

export default function VersionHistoryScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0);
  const { width } = useWindowDimensions();
  const previewWidth = Math.max(240, Math.min(CONTENT_MAX_WIDTH, width - insets.left - insets.right - spacing.md * 2));
  const db = useSQLiteContext();
  const { script: scriptParam } = useLocalSearchParams();
  const scriptId = typeof scriptParam === 'string' ? scriptParam : '';
  const passActive = useProPassActive();
  // Set to `true` to require Pro Pass for Past Drafts after testing.
  const requireProPass = false;
  const locked = requireProPass && passActive === false;

  const [scriptInfo, setScriptInfo] = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [previewVersion, setPreviewVersion] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewTab, setPreviewTab] = useState('draft');
  const [previewDiff, setPreviewDiff] = useState(null);
  const [savingCopy, setSavingCopy] = useState(false);
  const [savedCopy, setSavedCopy] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);
  const [copyToast, setCopyToast] = useState('');
  const [proGate, setProGate] = useState(false);
  const copyTimerRef = useRef(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMatch, setActiveMatch] = useState(0);
  const [scenePos, setScenePos] = useState(-1);
  const [showTop, setShowTop] = useState(false);
  const [previewWin, setPreviewWin] = useState({ start: 0, end: PREVIEW_CHUNK, spacer: 0 });
  const showTopRef = useRef(false);
  const previewScrollRef = useRef(null);
  const headingIdxRef = useRef([]);
  const previewWinRef = useRef({ start: 0, end: PREVIEW_CHUNK, spacer: 0 });
  const blockYsRef = useRef({});
  const blockHsRef = useRef({});
  const heightStatsRef = useRef({ sum: 0, count: 0 });
  const viewportHRef = useRef(0);
  const contentHRef = useRef(0);
  const slideHoldRef = useRef(false);
  const slideHoldTimerRef = useRef(null);
  const previewJumpSeqRef = useRef(0);

  const refresh = useCallback(async () => {
    if (!scriptId) {
      setVersions([]);
      setLoading(false);
      return;
    }
    try {
      const header = await getScriptHeader(db, scriptId);
      setScriptInfo(header);
      await saveCurrentScriptVersion(db, scriptId).catch(() => {});
      const rows = await listScriptVersions(db, scriptId);
      setVersions(rows);
    } catch (e) {
      console.warn('version history load error', e);
    } finally {
      setLoading(false);
    }
  }, [db, scriptId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const avgRowHeight = useCallback(() => {
    const s = heightStatsRef.current;
    return s.count > 0 ? s.sum / s.count : PREVIEW_DEFAULT_ROW_H;
  }, []);

  const holdSliding = useCallback((ms = 320) => {
    slideHoldRef.current = true;
    if (slideHoldTimerRef.current) clearTimeout(slideHoldTimerRef.current);
    slideHoldTimerRef.current = setTimeout(() => {
      slideHoldRef.current = false;
      slideHoldTimerRef.current = null;
    }, ms);
  }, []);

  useEffect(() => () => {
    if (slideHoldTimerRef.current) clearTimeout(slideHoldTimerRef.current);
    previewJumpSeqRef.current += 1;
  }, []);

  const applyPreviewWin = useCallback((next) => {
    previewWinRef.current = next;
    setPreviewWin(next);
  }, []);

  const resetPreviewControls = () => {
    previewJumpSeqRef.current += 1;
    slideHoldRef.current = false;
    if (slideHoldTimerRef.current) {
      clearTimeout(slideHoldTimerRef.current);
      slideHoldTimerRef.current = null;
    }
    blockYsRef.current = {};
    blockHsRef.current = {};
    heightStatsRef.current = { sum: 0, count: 0 };
    const initialWin = { start: 0, end: PREVIEW_CHUNK, spacer: 0 };
    previewWinRef.current = initialWin;
    setPreviewWin(initialWin);
    setSearchVisible(false);
    setSearchQuery('');
    setActiveMatch(0);
    setScenePos(-1);
    setPreviewTab('draft');
    setCopiedKey(null);
    setCopyToast('');
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    showTopRef.current = false;
    setShowTop(false);
  };

  const closePreview = () => {
    resetPreviewControls();
    setPreviewDiff(null);
    setPreviewVersion(null);
  };

  const requirePro = () => {
    if (!requireProPass || passActive === true) return true;
    if (passActive === false) setProGate(true);
    return false;
  };

  const showCopyFeedback = useCallback((key, message) => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    setCopiedKey(key);
    setCopyToast(message);
    copyTimerRef.current = setTimeout(() => {
      setCopiedKey(null);
      setCopyToast('');
      copyTimerRef.current = null;
    }, 1500);
  }, []);

  const copySectionFrom = useCallback(
    async (startIdx) => {
      const blocks = previewVersion?.blocks || [];
      if (!blocks.length || startIdx < 0 || startIdx >= blocks.length) return;
      const fmtId = scriptInfo?.format ?? 'film';
      const fmt = getScriptFormat(fmtId);
      const sectionBlocks = [blocks[startIdx]];
      const parts = [String(blocks[startIdx].text || '')];
      for (let i = startIdx + 1; i < blocks.length; i += 1) {
        if (blocks[i].type === fmt.headingKey) break;
        sectionBlocks.push(blocks[i]);
        parts.push(String(blocks[i].text || ''));
      }
      const text = parts.join('\n').trim();
      if (!text) return;
      try {
        await Clipboard.setStringAsync(text);
        setDraftClip({ label: fmt.panel.headingLabel, formatId: fmtId, blocks: sectionBlocks });
        showCopyFeedback(startIdx, `Copied ${fmt.panel.headingLabel.toLowerCase()}`);
      } catch (_e) {
        Alert.alert('Could not copy', 'Please try again.');
      }
    },
    [previewVersion?.blocks, scriptInfo, showCopyFeedback]
  );

  const copyWholeDraft = useCallback(async () => {
    const blocks = previewVersion?.blocks || [];
    const text = blocks.map((b) => String(b?.text || '')).join('\n').trim();
    if (!text) return;
    try {
      await Clipboard.setStringAsync(text);
      setDraftClip({ label: 'Draft', formatId: scriptInfo?.format ?? 'film', blocks });
      showCopyFeedback('all', 'Copied full draft');
    } catch (_e) {
      Alert.alert('Could not copy', 'Please try again.');
    }
  }, [previewVersion?.blocks, scriptInfo, showCopyFeedback]);

  const handleSaveAsCopy = async () => {
    if (!previewVersion || savingCopy || !requirePro()) return;
    setSavingCopy(true);
    try {
      const created = await saveVersionAsNewScript(db, previewVersion.id);
      if (!created) {
        Alert.alert('Could not save copy', 'This draft or script could not be found.');
        return;
      }
      setSavedCopy(created);
    } catch (e) {
      console.warn('save draft copy error', e);
      Alert.alert('Could not save copy', 'Please try again.');
    } finally {
      setSavingCopy(false);
    }
  };

  const openPreview = (item) => {
    if (!requirePro()) return;
    resetPreviewControls();
    setPreviewDiff(null);
    const fmt = scriptInfo?.format ?? 'film';
    const cacheKey = `${item.id}:${fmt}`;
    const cached = previewCache.get(cacheKey);
    if (cached) {
      setPreviewLoading(false);
      setPreviewVersion(cached);
      getScriptBlocks(db, scriptId, fmt)
        .then((currentBlocks) => setPreviewDiff(diffScriptBlocks(currentBlocks, cached.blocks)))
        .catch(() => setPreviewDiff(null));
      return;
    }
    setPreviewLoading(true);
    setPreviewVersion({ ...item, blocks: [] });
    // Let the Modal and EditorSkeleton shimmer paint before parsing big scripts.
    setTimeout(async () => {
      try {
        const [full, currentBlocks] = await Promise.all([
          getScriptVersion(db, item.id, fmt),
          getScriptBlocks(db, scriptId, fmt),
        ]);
        if (!full) {
          setPreviewVersion(null);
          Alert.alert('Version not found', 'This version is no longer available.');
          return;
        }
        previewCache.clear();
        previewCache.set(cacheKey, full);
        setPreviewVersion(full);
        setPreviewDiff(diffScriptBlocks(currentBlocks, full.blocks));
      } catch (e) {
        console.warn('version preview error', e);
        setPreviewVersion(null);
        Alert.alert('Could not open version', 'Please try again.');
      } finally {
        setPreviewLoading(false);
      }
    }, 16);
  };

  const formatId = scriptInfo?.format ?? 'film';
  const profile = useMemo(() => getScriptFormat(formatId), [formatId]);
  const previewBlocks = previewVersion?.blocks;

  const blockStyleByType = useMemo(() => {
    const map = {};
    for (const el of profile.elements || []) {
      map[el] = buildBlockStyle(el, previewWidth, formatId);
    }
    return map;
  }, [profile.elements, previewWidth, formatId]);

  const headingIdx = useMemo(() => {
    const list = [];
    const blocks = previewBlocks || [];
    for (let i = 0; i < blocks.length; i += 1) {
      if (blocks[i].type === profile.headingKey) list.push(i);
    }
    return list;
  }, [previewBlocks, profile.headingKey]);

  const firstContentIdx = useMemo(() => {
    const blocks = previewBlocks || [];
    for (let i = 0; i < blocks.length; i += 1) {
      if (String(blocks[i]?.text || '').trim()) return i;
    }
    return -1;
  }, [previewBlocks]);

  useEffect(() => {
    headingIdxRef.current = headingIdx;
  }, [headingIdx]);

  const { searchMatches, matchesByBlock } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = [];
    const byBlock = new Map();
    if (!q || !previewBlocks?.length) return { searchMatches: list, matchesByBlock: byBlock };
    for (let i = 0; i < previewBlocks.length; i += 1) {
      const text = String(previewBlocks[i].text || '').toLowerCase();
      let from = 0;
      while (from <= text.length - q.length) {
        const at = text.indexOf(q, from);
        if (at < 0) break;
        const matchIdx = list.length;
        list.push({ blockIndex: i, start: at, end: at + q.length });
        const bucket = byBlock.get(i) || [];
        bucket.push({ start: at, end: at + q.length, matchIdx });
        byBlock.set(i, bucket);
        from = at + q.length;
      }
    }
    return { searchMatches: list, matchesByBlock: byBlock };
  }, [previewBlocks, searchQuery]);

  const safeActiveMatch = searchMatches.length ? Math.min(activeMatch, searchMatches.length - 1) : 0;
  const shownScenePos = headingIdx.length ? (scenePos >= 0 ? Math.min(scenePos, headingIdx.length - 1) : 0) : -1;

  const movePreviewWindowTo = useCallback(
    (index, total) => {
      const start = Math.max(0, Math.min(index - PREVIEW_BUFFER, Math.max(0, total - PREVIEW_CHUNK)));
      const end = Math.min(total, start + PREVIEW_CHUNK);
      let spacer = 0;
      const avg = avgRowHeight();
      for (let i = 0; i < start; i += 1) {
        spacer += blockHsRef.current[i] ?? avg;
      }
      spacer = start === 0 ? 0 : Math.max(0, Math.round(spacer));
      applyPreviewWin({ start, end, spacer });
      return { start, end, spacer };
    },
    [avgRowHeight, applyPreviewWin]
  );

  const revealPreviewBlock = useCallback(
    (index, topGap = 24) => {
      const total = previewBlocks?.length || 0;
      if (index < 0 || index >= total) return;
      const seq = ++previewJumpSeqRef.current;
      const w = previewWinRef.current;
      const moved = index < w.start || index >= w.end;
      if (moved) movePreviewWindowTo(index, total);
      const deadline = Date.now() + 3000;
      const attempt = () => {
        if (seq !== previewJumpSeqRef.current) return;
        const ww = previewWinRef.current;
        const y = blockYsRef.current[index];
        if (y != null && index >= ww.start && index < ww.end) {
          holdSliding(moved ? 320 : 500);
          previewScrollRef.current?.scrollTo({
            y: Math.max(0, y - topGap),
            animated: !moved,
          });
          return;
        }
        if (Date.now() < deadline) setTimeout(attempt, 40);
      };
      if (moved) setTimeout(attempt, 40);
      else attempt();
    },
    [previewBlocks, movePreviewWindowTo, holdSliding]
  );

  const changeSearchQuery = (next) => {
    setSearchQuery(next);
    setActiveMatch(0);
    const q = next.trim().toLowerCase();
    if (!q || !previewBlocks?.length) return;
    const firstBlock = previewBlocks.findIndex((b) => String(b.text || '').toLowerCase().includes(q));
    if (firstBlock >= 0) revealPreviewBlock(firstBlock, Math.max(40, viewportHRef.current * 0.25));
  };

  const goPrevMatch = () => {
    if (searchMatches.length < 2) return;
    const next = (safeActiveMatch - 1 + searchMatches.length) % searchMatches.length;
    setActiveMatch(next);
    revealPreviewBlock(searchMatches[next].blockIndex, Math.max(40, viewportHRef.current * 0.25));
  };

  const goNextMatch = () => {
    if (searchMatches.length < 2) return;
    const next = (safeActiveMatch + 1) % searchMatches.length;
    setActiveMatch(next);
    revealPreviewBlock(searchMatches[next].blockIndex, Math.max(40, viewportHRef.current * 0.25));
  };

  const goPrevScene = () => {
    if (!headingIdx.length || shownScenePos <= 0) return;
    const target = shownScenePos - 1;
    setScenePos(target);
    revealPreviewBlock(headingIdx[target], 12);
  };

  const goNextScene = () => {
    if (!headingIdx.length || shownScenePos >= headingIdx.length - 1) return;
    const target = shownScenePos + 1;
    setScenePos(target);
    revealPreviewBlock(headingIdx[target], 12);
  };

  const toggleTopEnd = () => {
    const total = previewBlocks?.length || 0;
    if (total <= 1) return;
    if (showTopRef.current) {
      previewJumpSeqRef.current += 1;
      holdSliding(320);
      showTopRef.current = false;
      setShowTop(false);
      applyPreviewWin({ start: 0, end: Math.min(total, PREVIEW_CHUNK), spacer: 0 });
      previewScrollRef.current?.scrollTo({ y: 0, animated: false });
      requestAnimationFrame(() => {
        previewScrollRef.current?.scrollTo({ y: 0, animated: false });
      });
      return;
    }
    const last = total - 1;
    const seq = ++previewJumpSeqRef.current;
    const w = previewWinRef.current;
    const moved = last < w.start || last >= w.end;
    showTopRef.current = true;
    setShowTop(true);
    holdSliding(450);
    if (moved) movePreviewWindowTo(last, total);
    const deadline = Date.now() + 3000;
    const attempt = () => {
      if (seq !== previewJumpSeqRef.current) return;
      const ww = previewWinRef.current;
      if (last >= ww.start && last < ww.end && blockYsRef.current[last] != null) {
        holdSliding(350);
        previewScrollRef.current?.scrollToEnd({ animated: !moved });
        return;
      }
      if (Date.now() < deadline) setTimeout(attempt, 40);
    };
    if (moved) setTimeout(attempt, 40);
    else attempt();
  };

  const handleBlockLayout = useCallback((index, y, h) => {
    const prev = blockHsRef.current[index];
    if (prev == null) {
      heightStatsRef.current.sum += h;
      heightStatsRef.current.count += 1;
    } else if (Math.abs(prev - h) > 0.5) {
      heightStatsRef.current.sum += h - prev;
    }
    blockHsRef.current[index] = h;
    blockYsRef.current[index] = y;
  }, []);

  const handlePreviewScroll = useCallback(
    (e) => {
      const y = e.nativeEvent.contentOffset.y;
      const vh = viewportHRef.current || e.nativeEvent.layoutMeasurement.height;
      const total = previewBlocks?.length || 0;
      const w = previewWinRef.current;
      const avg = avgRowHeight();

      if (!slideHoldRef.current && total > PREVIEW_CHUNK) {
        const edgeY = spacing.md + w.spacer;
        const bottomEdge = contentHRef.current - vh;
        if (y < edgeY + vh * 0.5 && w.start > 0) {
          const nextStart = Math.max(0, w.start - PREVIEW_BUFFER);
          const nextEnd = Math.min(total, nextStart + PREVIEW_CHUNK);
          let nextSpacer = 0;
          for (let i = 0; i < nextStart; i += 1) {
            nextSpacer += blockHsRef.current[i] ?? avg;
          }
          nextSpacer = nextStart === 0 ? 0 : Math.max(0, Math.round(nextSpacer));
          applyPreviewWin({ start: nextStart, end: nextEnd, spacer: nextSpacer });
        } else if (y > bottomEdge - vh * 0.5 && w.end < total) {
          const nextEnd = Math.min(total, w.end + PREVIEW_BUFFER);
          const nextStart = Math.max(0, nextEnd - PREVIEW_CHUNK);
          let nextSpacer = 0;
          for (let i = 0; i < nextStart; i += 1) {
            nextSpacer += blockHsRef.current[i] ?? avg;
          }
          nextSpacer = nextStart === 0 ? 0 : Math.max(0, Math.round(nextSpacer));
          applyPreviewWin({ start: nextStart, end: nextEnd, spacer: nextSpacer });
        }
      }

      const list = headingIdxRef.current;
      if (list.length) {
        let pos = -1;
        for (let i = 0; i < list.length; i += 1) {
          const idx = list[i];
          const by = blockYsRef.current[idx];
          if (by != null && by <= y + 40) pos = i;
          else if (idx < w.start) pos = i;
          else break;
        }
        if (pos >= 0) setScenePos(pos);
      }

      if (!slideHoldRef.current) {
        const estTotal = contentHRef.current + Math.max(0, total - w.end) * avg;
        const maxScroll = Math.max(0, estTotal - vh);
        const shouldShowTop = maxScroll > 80 && y > maxScroll / 2;
        if (shouldShowTop !== showTopRef.current) {
          showTopRef.current = shouldShowTop;
          setShowTop(shouldShowTop);
        }
      }
    },
    [previewBlocks, avgRowHeight, applyPreviewWin]
  );

  const visiblePreviewEnd = Math.min(previewBlocks?.length || 0, previewWin.end);
  const mountedPreviewBlocks = useMemo(
    () => (previewBlocks ? previewBlocks.slice(previewWin.start, visiblePreviewEnd) : []),
    [previewBlocks, previewWin.start, visiblePreviewEnd]
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader
        title="Past Drafts"
        subtitle={scriptInfo?.title || undefined}
        onBack={() => router.back()}
      />

      <View style={[styles.noteWrap, { maxWidth: CONTENT_MAX_WIDTH }]}>
        <View style={styles.note}>
          <Ionicons name="information-circle-outline" size={15} color={colors.inkMuted} />
          <Text style={styles.noteText}>
            Auto-saved older drafts of this script (up to {MAX_VERSIONS_PER_SCRIPT} kept).
          </Text>
          {locked ? (
            <Pressable
              style={({ pressed }) => [styles.proPill, pressed && styles.btnPressed]}
              onPress={() => router.push('/pro-pass')}
              accessibilityRole="button"
              accessibilityLabel="Pro Pass required. Tap to unlock Past Drafts."
            >
              <Ionicons name="diamond-outline" size={11} color={colors.proGold} />
              <Text style={styles.proPillText}>PRO</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={versions}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.list, { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' }]}
        ListEmptyComponent={
          loading ? (
            <View style={styles.listSkeleton}>
              <EditorSkeleton />
            </View>
          ) : (
            <EmptyState
              icon="↺"
              title="No past drafts yet"
              message="Edit your script and older backups will appear here automatically."
            />
          )
        }
        renderItem={({ item, index }) => {
          const draftNumber = versions.length - index;
          const isLatest = index === 0;
          const isLast = index === versions.length - 1;
          const badge = item.label === 'Before restore' ? 'Saved before restore' : item.label;
          const wordLabel = `${item.wordCount} ${item.wordCount === 1 ? 'word' : 'words'}`;
          return (
            <View style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View style={isLatest ? styles.railSpacer : styles.railLineTop} />
                <View style={[styles.timelineDot, isLatest && styles.timelineDotCurrent]} />
                <View style={isLast ? styles.railSpacerFlex : styles.railLine} />
              </View>
              <Pressable
                style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
                onPress={() => openPreview(item)}
                accessibilityRole="button"
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardBody}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        Draft {draftNumber}
                      </Text>
                      {isLatest ? (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText} numberOfLines={1}>
                            Latest
                          </Text>
                        </View>
                      ) : null}
                      {badge ? (
                        <View style={styles.badge}>
                          <Text style={styles.badgeText} numberOfLines={1}>
                            {badge}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.cardMeta} numberOfLines={1}>
                      {formatFriendlyDateTime(item.createdAt)} · {relativeTimeLong(item.createdAt)}
                    </Text>
                    <Text style={styles.cardWords} numberOfLines={1}>
                      {wordLabel}
                    </Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [styles.btnCompact, pressed && styles.btnPressed]}
                    onPress={() => openPreview(item)}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name={locked ? 'lock-closed-outline' : 'eye-outline'}
                      size={15}
                      color={locked ? colors.proGold : colors.ink}
                    />
                    <Text style={styles.btnCompactText}>View</Text>
                  </Pressable>
                </View>
              </Pressable>
            </View>
          );
        }}
      />

      <Modal
        visible={!!previewVersion}
        animationType="slide"
        onRequestClose={closePreview}
        statusBarTranslucent
        navigationBarTranslucent
      >
        <View
          style={[
            styles.previewRoot,
            {
              paddingTop: topInset,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            },
          ]}
        >
          <View style={styles.previewHeaderWrap}>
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
                    onClose={() => {
                      setSearchVisible(false);
                      setSearchQuery('');
                      setActiveMatch(0);
                    }}
                  />
                ) : (
                  'Draft Preview'
                )
              }
              subtitle={searchVisible ? undefined : (previewVersion ? formatFriendlyDateTime(previewVersion.createdAt) : undefined)}
              onBack={closePreview}
              right={
                searchVisible || previewLoading || previewTab !== 'draft' ? null : (
                  <View style={styles.headerRightRow}>
                    {(previewBlocks?.length || 0) > 0 ? (
                      <Pressable
                        onPress={copyWholeDraft}
                        hitSlop={8}
                        style={styles.navIconBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Copy full draft"
                      >
                        <Ionicons
                          name={copiedKey === 'all' ? 'checkmark' : 'copy-outline'}
                          size={19}
                          color={copiedKey === 'all' ? colors.success : colors.ink}
                        />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => setSearchVisible(true)}
                      hitSlop={8}
                      style={styles.navIconBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Search version"
                    >
                      <Ionicons name="search" size={20} color={colors.ink} />
                    </Pressable>
                  </View>
                )
              }
            />
          </View>

          {!previewLoading && !searchVisible ? (
            <View style={styles.tabBarWrap}>
              <View style={[styles.tabBar, { width: previewWidth }]}>
                <Pressable
                  onPress={() => setPreviewTab('draft')}
                  style={[styles.tabBtn, previewTab === 'draft' && styles.tabBtnActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: previewTab === 'draft' }}
                >
                  <Text style={[styles.tabText, previewTab === 'draft' && styles.tabTextActive]}>
                    Draft
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setSearchVisible(false);
                    setSearchQuery('');
                    setActiveMatch(0);
                    setPreviewTab('changes');
                  }}
                  style={[styles.tabBtn, previewTab === 'changes' && styles.tabBtnActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: previewTab === 'changes' }}
                >
                  <Text style={[styles.tabText, previewTab === 'changes' && styles.tabTextActive]}>
                    {previewDiff ? `Changes (${previewDiff.totalChanges})` : 'Changes'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {previewTab === 'draft' && !previewLoading && (previewVersion?.blocks || []).length > 0 && profile.features.sceneNav ? (
            <View style={styles.sceneNavBar}>
              <View style={[styles.sceneNavInner, { width: previewWidth }]}>
                <Text style={styles.sceneNavLabel} numberOfLines={1}>
                  {profile.panel.headingLabel}
                  {headingIdx.length
                    ? ` ${shownScenePos >= 0 ? shownScenePos + 1 : '–'} / ${headingIdx.length}`
                    : ''}
                </Text>
                <View style={styles.sceneNavBtns}>
                  <Pressable
                    onPress={goPrevScene}
                    disabled={shownScenePos <= 0}
                    hitSlop={6}
                    style={[styles.navIconBtn, shownScenePos <= 0 && styles.navIconBtnDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel={`Previous ${profile.panel.headingLabel.toLowerCase()}`}
                  >
                    <Ionicons name="chevron-up" size={20} color={shownScenePos <= 0 ? colors.inkFaint : colors.ink} />
                  </Pressable>
                  <Pressable
                    onPress={goNextScene}
                    disabled={shownScenePos >= headingIdx.length - 1}
                    hitSlop={6}
                    style={[styles.navIconBtn, shownScenePos >= headingIdx.length - 1 && styles.navIconBtnDisabled]}
                    accessibilityRole="button"
                    accessibilityLabel={`Next ${profile.panel.headingLabel.toLowerCase()}`}
                  >
                    <Ionicons
                      name="chevron-down"
                      size={20}
                      color={shownScenePos >= headingIdx.length - 1 ? colors.inkFaint : colors.ink}
                    />
                  </Pressable>
                  <View style={styles.sceneNavDivider} />
                  <Pressable
                    onPress={toggleTopEnd}
                    disabled={previewLoading || (previewBlocks?.length || 0) <= 1}
                    hitSlop={6}
                    style={[
                      styles.navIconBtn,
                      (previewLoading || (previewBlocks?.length || 0) <= 1) && styles.navIconBtnDisabled,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={showTop ? 'Go to top of script' : 'Go to end of script'}
                  >
                    <MaterialIcons
                      name={showTop ? 'vertical-align-top' : 'vertical-align-bottom'}
                      size={20}
                      color={
                        previewLoading || (previewBlocks?.length || 0) <= 1
                          ? colors.inkFaint
                          : colors.ink
                      }
                    />
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          {previewLoading ? (
            <View style={styles.previewScroll}>
              <View style={[styles.previewContent, styles.previewPage, { width: previewWidth, alignSelf: 'center' }]}>
                <EditorSkeleton />
              </View>
            </View>
          ) : previewTab === 'changes' ? (
            <FlatList
              style={styles.previewScroll}
              data={previewDiff?.items || []}
              keyExtractor={(item) => item.id}
              contentContainerStyle={[styles.diffContent, { width: previewWidth, alignSelf: 'center' }]}
              showsVerticalScrollIndicator={false}
              initialNumToRender={24}
              maxToRenderPerBatch={24}
              ListHeaderComponent={
                previewDiff && previewDiff.totalChanges > 0 ? (
                  <View style={styles.diffSummary}>
                    {previewDiff.addedCount > 0 ? (
                      <Text style={[styles.diffSummaryText, { color: colors.success }]}>
                        +{previewDiff.addedCount} added
                      </Text>
                    ) : null}
                    {previewDiff.removedCount > 0 ? (
                      <Text style={[styles.diffSummaryText, { color: colors.danger }]}>
                        −{previewDiff.removedCount} removed
                      </Text>
                    ) : null}
                    {previewDiff.editedCount > 0 ? (
                      <Text style={[styles.diffSummaryText, { color: colors.inkMuted }]}>
                        {previewDiff.editedCount} edited
                      </Text>
                    ) : null}
                  </View>
                ) : null
              }
              ListEmptyComponent={
                <Text style={styles.previewEmpty}>
                  No changes compared to your current script.
                </Text>
              }
              renderItem={({ item }) => (
                <View style={styles.diffCard}>
                  {item.kind === 'added' ? (
                    <>
                      <Text style={[styles.diffTag, { color: colors.success }]}>+ Added in current</Text>
                      <View style={styles.diffEditedNew}>
                        <Text style={styles.diffText}>{item.text}</Text>
                      </View>
                    </>
                  ) : item.kind === 'removed' ? (
                    <>
                      <Text style={[styles.diffTag, { color: colors.danger }]}>− Removed from current</Text>
                      <View style={[styles.diffEditedOld, { marginBottom: 0 }]}>
                        <Text style={styles.diffTextRemoved}>{item.text}</Text>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={[styles.diffTag, { color: colors.inkMuted }]}>
                        {item.count > 1 ? `Edited line · ×${item.count}` : 'Edited line'}
                      </Text>
                      <View style={styles.diffEditedOld}>
                        <Text style={styles.diffTextRemoved}>{item.before}</Text>
                      </View>
                      <View style={styles.diffEditedNew}>
                        <Text style={styles.diffText}>{item.after}</Text>
                      </View>
                    </>
                  )}
                </View>
              )}
            />
          ) : (
            <ScrollView
              ref={previewScrollRef}
              style={styles.previewScroll}
              contentContainerStyle={[styles.previewContent, { width: previewWidth, alignSelf: 'center' }]}
              showsVerticalScrollIndicator={false}
              onLayout={(e) => {
                viewportHRef.current = e.nativeEvent.layout.height;
              }}
              onContentSizeChange={(_w, h) => {
                contentHRef.current = h;
              }}
              onScroll={handlePreviewScroll}
              scrollEventThrottle={16}
            >
              {previewWin.start > 0 && previewWin.spacer > 0 ? (
                <View style={{ height: previewWin.spacer }} />
              ) : null}
              {(previewBlocks?.length || 0) === 0 ? (
                <Text style={styles.previewEmpty}>This version has no text.</Text>
              ) : (
                mountedPreviewBlocks.map((block, i) => {
                  const index = previewWin.start + i;
                  return (
                    <DraftBlockRow
                      key={block.id}
                      index={index}
                      text={block.text}
                      blockStyle={blockStyleByType[block.type] || buildBlockStyle(block.type, previewWidth, formatId)}
                      textStyle={styles.previewBlockText}
                      ranges={matchesByBlock.get(index)}
                      activeIdx={safeActiveMatch}
                      matchColor={colors.searchMatch}
                      activeMatchColor={colors.searchMatchActive}
                      onBlockLayout={handleBlockLayout}
                      isHeading={
                        (block.type === profile.headingKey && !!String(block.text || '').trim()) ||
                        index === firstContentIdx
                      }
                      onCopySection={copySectionFrom}
                      copied={copiedKey === index}
                      copyBtnStyle={styles.sceneCopyBtn}
                      copyTextStyle={styles.sceneCopyText}
                      copyIconColor={colors.inkMuted}
                      copiedIconColor={colors.success}
                      headingRowStyle={styles.headingCopyRow}
                      headingTextWrapStyle={styles.headingCopyText}
                    />
                  );
                })
              )}
            </ScrollView>
          )}
          {copyToast ? (
            <View style={styles.copyToastWrap} pointerEvents="none">
              <View style={styles.copyToast}>
                <Ionicons name="checkmark-circle" size={14} color={colors.surface} />
                <Text style={styles.copyToastText}>{copyToast}</Text>
              </View>
            </View>
          ) : null}
          <View
            style={[
              styles.previewFooterWrap,
              { paddingBottom: Math.max(insets.bottom, spacing.sm) },
            ]}
          >
            <View
              style={[
                styles.previewFooter,
                { maxWidth: CONTENT_MAX_WIDTH, width: '100%', alignSelf: 'center' },
              ]}
            >
              <Pressable
                style={({ pressed }) => [styles.previewBtn, styles.btnPrimary, pressed && styles.btnPressed]}
                disabled={previewLoading || !previewVersion || savingCopy}
                onPress={handleSaveAsCopy}
                accessibilityRole="button"
              >
                <Ionicons name="duplicate-outline" size={16} color={colors.surface} />
                <Text style={[styles.btnText, styles.btnTextPrimary]}>{savingCopy ? 'Saving…' : 'Save as Copy'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={!!savedCopy}
        icon="checkmark-circle-outline"
        tone="success"
        title="Copy saved"
        message={`Saved "${savedCopy?.title || 'Draft copy'}" to Home.\nYour original script is unchanged.`}
        cancelLabel="Stay"
        confirmLabel="Open Copy"
        onCancel={() => setSavedCopy(null)}
        onConfirm={() => {
          const targetId = savedCopy?.id;
          setSavedCopy(null);
          if (!targetId) return;
          closePreview();
          router.replace(`/editor/${targetId}`);
        }}
      />

      <ConfirmDialog
        visible={proGate}
        icon="diamond-outline"
        tone="pro"
        title="Pro Pass required"
        message="Your backups are saved safely. Activate Pro Pass to view, copy, and save copies of past drafts."
        cancelLabel="Cancel"
        confirmLabel="Activate Pro Pass"
        onCancel={() => setProGate(false)}
        onConfirm={() => {
          setProGate(false);
          if (previewVersion) closePreview();
          router.push('/pro-pass');
        }}
      />
    </SafeAreaView>
  );
}

const makeStyles = (c) => ({
  safe: { flex: 1, backgroundColor: c.background },
  noteWrap: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  note: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  noteText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 15,
    color: c.inkMuted,
  },
  proPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: c.proTint,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  proPillText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: c.proGold,
  },
  list: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xl,
    paddingTop: spacing.xs,
    flexGrow: 1,
  },
  listSkeleton: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.xs,
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm,
  },
  timelineRail: {
    width: 18,
    alignItems: 'center',
  },
  railSpacer: {
    height: 22,
  },
  railLineTop: {
    width: 2,
    height: 22,
    backgroundColor: c.line,
  },
  railLine: {
    width: 2,
    flex: 1,
    backgroundColor: c.line,
  },
  railSpacerFlex: {
    flex: 1,
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: c.inkMuted,
    backgroundColor: c.background,
    marginVertical: 2,
  },
  timelineDotCurrent: {
    borderColor: c.success,
    backgroundColor: c.success,
  },
  card: {
    flex: 1,
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    marginBottom: spacing.sm + 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
  },
  cardPressed: { opacity: 0.92 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardBody: { flex: 1 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitle: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: '700',
    color: c.ink,
  },
  badge: {
    backgroundColor: c.accentSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: c.accentDeep,
  },
  cardMeta: {
    fontSize: 11,
    color: c.inkMuted,
    marginTop: 2,
  },
  cardWords: {
    fontSize: 11,
    color: c.inkFaint,
    marginTop: 1,
  },
  btnCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 4,
    paddingVertical: 8,
    flexShrink: 0,
  },
  btnCompactText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.ink,
  },
  cardActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  btn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingVertical: 10,
  },
  btnPrimary: {
    backgroundColor: c.ink,
  },
  btnPressed: { opacity: 0.8 },
  btnText: {
    fontSize: 14,
    fontWeight: '600',
    color: c.ink,
  },
  btnTextPrimary: {
    color: c.surface,
  },
  previewRoot: {
    flex: 1,
    backgroundColor: c.background,
  },
  previewHeaderWrap: {
    backgroundColor: c.background,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.line,
  },
  tabBarWrap: {
    backgroundColor: c.background,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.line,
    alignItems: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    padding: 3,
    gap: 3,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: radius.sm,
  },
  tabBtnActive: {
    backgroundColor: c.surface,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.inkMuted,
  },
  tabTextActive: {
    color: c.ink,
  },
  diffContent: {
    paddingVertical: spacing.md,
    paddingBottom: spacing.xl,
  },
  diffSummary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  diffSummaryText: {
    fontSize: 12,
    fontWeight: '700',
  },
  diffCard: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: c.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
  },
  diffTag: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 4,
  },
  diffText: {
    fontSize: 14,
    lineHeight: 20,
    color: c.ink,
  },
  diffTextRemoved: {
    fontSize: 14,
    lineHeight: 20,
    color: c.danger,
    textDecorationLine: 'line-through',
  },
  diffEditedOld: {
    backgroundColor: c.dangerSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    marginBottom: 6,
  },
  diffEditedNew: {
    backgroundColor: c.successSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  sceneNavBar: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.background,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.line,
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
  navIconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  navIconBtnDisabled: {
    opacity: 0.45,
  },
  previewScroll: {
    flex: 1,
    backgroundColor: c.editorPage,
  },
  previewContent: {
    paddingVertical: spacing.md,
    paddingBottom: spacing.xl,
  },
  previewPage: {
    flex: 1,
  },
  previewEmpty: {
    fontSize: 14,
    color: c.editorMuted,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  previewBlockText: {
    width: '100%',
    color: c.editorInk,
  },
  previewFooterWrap: {
    backgroundColor: c.background,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
  },
  previewFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  previewBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  previewBtnSecondary: {
    backgroundColor: c.surfaceMuted,
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headingCopyRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.xs,
  },
  headingCopyText: {
    flex: 1,
  },
  sceneCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
    marginBottom: 4,
    flexShrink: 0,
  },
  sceneCopyText: {
    fontSize: 10,
    fontWeight: '700',
    color: c.inkMuted,
  },
  copyToastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 84,
    alignItems: 'center',
  },
  copyToast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: c.ink,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  copyToastText: {
    fontSize: 12,
    fontWeight: '600',
    color: c.surface,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
