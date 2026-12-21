import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { EditorSkeleton } from '../components/EditorSkeleton';
import { getScript } from '../db/scripts';
import {
  AV_CELL_PAD_X,
  AV_CELL_PAD_Y,
  AV_HEADER_LINE_H,
  avColumnWidth,
  avGapBefore,
  blockIsBold,
  blockIsItalic,
  blockIsUnderlined,
  blockText,
  layoutFor,
  pageMetrics,
  paginate,
  paginateAv,
  printAlignFor,
  printMarginsFor,
} from '../format/pdfLayout';
import { getScriptFormat, normalizeScriptFormat } from '../format/scriptFormats';
import { FONT_REGULAR, courierFamilyForStyle } from '../theme/fonts';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Page preview: every page of the script drawn the way the PDF export prints it.
// Pagination and geometry come from the same layout engine the exporter uses
// (format/pdfLayout), so the page breaks you see here are the ones in the PDF.
// The pages are native views, sized from the page's point dimensions times a
// scale, so no PDF viewer is needed. Page numbers sit at the bottom centre.

const PAPER = '#FFFFFF';
const INK = '#000000';
const PAPER_EDGE = '#D5D2C5';
const PAGE_GAP = spacing.md;
const ZOOMS = [1, 1.35, 1.8, 2.4];
const VIEWABILITY = { itemVisiblePercentThreshold: 40 };

// Pages of the last previewed script, by id (see the effect in PreviewScreen).
const pagesCache = new Map();

function buildPages(script) {
  const formatId = normalizeScriptFormat(script.format);
  const profile = getScriptFormat(formatId);
  const pages = [{ kind: 'title' }];
  const scenePages = [];
  if (profile.print.twoColumn) {
    paginateAv(script.content, formatId).forEach((page, i) => {
      const pageIndex = i + 1;
      pages.push({ kind: 'av', items: page.items, number: pageIndex });
      for (const item of page.items) {
        if (item.kind === 'full' && item.block?.type === profile.headingKey) {
          scenePages.push(pageIndex);
        }
      }
    });
  } else {
    paginate(script.content, formatId).forEach((blocks, i) => {
      const pageIndex = i + 1;
      pages.push({ kind: 'page', blocks, number: pageIndex });
      for (const block of blocks) {
        if (block?.type === profile.headingKey) {
          scenePages.push(pageIndex);
        }
      }
    });
  }
  return { formatId, pages, scenePages };
}

export default function PreviewScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { script: scriptId } = useLocalSearchParams();
  const [script, setScript] = useState(null);
  const [built, setBuilt] = useState(null);
  const [zoomIndex, setZoomIndex] = useState(0);
  const [current, setCurrent] = useState(0);
  const [scenePos, setScenePos] = useState(-1);
  const [listHeight, setListHeight] = useState(0);
  const listRef = useRef(null);
  const scenePagesRef = useRef([]);

  // Read the script every time the page opens, so the preview is never stale.
  useFocusEffect(
    useCallback(() => {
      if (!scriptId) return undefined;
      let cancelled = false;
      getScript(db, String(scriptId))
        .then((s) => {
          if (!cancelled) setScript(s);
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [db, scriptId])
  );

  // Page breaks are worked out after the page has opened (a big script takes a
  // moment), with the skeleton showing meanwhile.
  // An unchanged script reuses the pages worked out last time (the preview
  // used to lay out every page again each time it was opened).
  useEffect(() => {
    if (!script) return undefined;
    const hit = pagesCache.get(script.id);
    if (hit && hit.updatedAt === script.updatedAt && hit.format === script.format) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setBuilt(hit.built);
      return undefined;
    }
    setBuilt(null);
    const timer = setTimeout(() => {
      const next = buildPages(script);
      pagesCache.clear(); // keep only the last script's pages in memory
      pagesCache.set(script.id, { updatedAt: script.updatedAt, format: script.format, built: next });
      setBuilt(next);
    }, 40);
    return () => clearTimeout(timer);
  }, [script]);

  const formatId = built?.formatId ?? 'film';
  const profile = useMemo(() => getScriptFormat(formatId), [formatId]);
  const scenePages = useMemo(() => built?.scenePages ?? [], [built]);
  useEffect(() => {
    scenePagesRef.current = scenePages;
  }, [scenePages]);
  const m = useMemo(() => pageMetrics(formatId), [formatId]);
  const zoom = ZOOMS[zoomIndex];
  const gutter = spacing.md;
  const k = ((width - gutter * 2) / m.pageW) * zoom;
  const pageW = m.pageW * k;
  const pageH = m.pageH * k;
  const rowLength = pageH + PAGE_GAP;
  const contentW = Math.max(width, pageW + gutter * 2);

  const onViewableItemsChanged = useCallback(({ viewableItems }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first && typeof first.index === 'number') {
      setCurrent(first.index);
      const list = scenePagesRef.current;
      if (list.length) {
        let pos = -1;
        for (let i = 0; i < list.length; i += 1) {
          if (list[i] <= first.index) pos = i;
          else break;
        }
        setScenePos(pos);
      }
    }
  }, []);

  const total = built ? built.pages.length - 1 : 0;
  const pageLabel = !built ? '' : current === 0 ? 'Title page' : `Page ${current} of ${total}`;
  const shownScenePos = scenePages.length ? Math.min(scenePos, scenePages.length - 1) : -1;
  const showTop = !!built && built.pages.length > 1 && current >= Math.floor(built.pages.length / 2);

  const goPrevScene = () => {
    if (!scenePages.length || shownScenePos <= 0) return;
    const target = shownScenePos - 1;
    setScenePos(target);
    listRef.current?.scrollToIndex({ index: scenePages[target], animated: true, viewPosition: 0 });
  };

  const goNextScene = () => {
    if (!scenePages.length || shownScenePos >= scenePages.length - 1) return;
    const target = shownScenePos + 1;
    setScenePos(target);
    listRef.current?.scrollToIndex({ index: scenePages[target], animated: true, viewPosition: 0 });
  };

  const toggleTopEnd = () => {
    if (!built || built.pages.length <= 1) return;
    if (showTop) {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    } else if (listHeight > 0) {
      const targetOffset = Math.max(0, built.pages.length * rowLength + gutter * 2 - listHeight);
      listRef.current?.scrollToOffset({ offset: targetOffset, animated: true });
    } else {
      listRef.current?.scrollToEnd({ animated: true });
    }
  };

  const renderItem = ({ item }) => (
    <View style={{ width: contentW, alignItems: 'center', height: rowLength }}>
      {item.kind === 'title' ? (
        <TitlePage script={script} formatId={formatId} k={k} m={m} />
      ) : item.kind === 'av' ? (
        <AvPage page={item} formatId={formatId} k={k} m={m} />
      ) : (
        <TextPage page={item} formatId={formatId} k={k} m={m} />
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <AppHeader title="Preview" subtitle={script?.title} onBack={() => router.back()} />

      {built && built.pages.length > 1 && profile.features.sceneNav ? (
        <View style={styles.sceneNavBar}>
          <Text style={styles.sceneNavLabel} numberOfLines={1}>
            {profile.panel.headingLabel}
            {scenePages.length
              ? ` ${shownScenePos >= 0 ? shownScenePos + 1 : '–'} / ${scenePages.length}`
              : ''}
          </Text>
          <View style={styles.sceneNavBtns}>
            <Pressable
              onPress={goPrevScene}
              disabled={shownScenePos <= 0}
              hitSlop={6}
              style={({ pressed }) => [
                styles.navBtn,
                shownScenePos <= 0 && styles.zoomBtnOff,
                pressed && shownScenePos > 0 && styles.zoomBtnPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Previous ${profile.panel.headingLabel.toLowerCase()}`}
            >
              <Ionicons name="chevron-up" size={20} color={shownScenePos <= 0 ? colors.inkFaint : colors.ink} />
            </Pressable>
            <Pressable
              onPress={goNextScene}
              disabled={shownScenePos >= scenePages.length - 1}
              hitSlop={6}
              style={({ pressed }) => [
                styles.navBtn,
                shownScenePos >= scenePages.length - 1 && styles.zoomBtnOff,
                pressed && shownScenePos < scenePages.length - 1 && styles.zoomBtnPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Next ${profile.panel.headingLabel.toLowerCase()}`}
            >
              <Ionicons
                name="chevron-down"
                size={20}
                color={shownScenePos >= scenePages.length - 1 ? colors.inkFaint : colors.ink}
              />
            </Pressable>
            <View style={styles.sceneNavDivider} />
            <Pressable
              onPress={toggleTopEnd}
              hitSlop={6}
              style={({ pressed }) => [styles.navBtn, pressed && styles.zoomBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel={showTop ? 'Go to top of script' : 'Go to end of script'}
            >
              <MaterialIcons
                name={showTop ? 'vertical-align-top' : 'vertical-align-bottom'}
                size={20}
                color={colors.ink}
              />
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.stage} onLayout={(e) => setListHeight(e.nativeEvent.layout.height)}>
        {!built ? (
          <View style={styles.loading}>
            <View style={styles.skeletonPage}>
              <EditorSkeleton />
            </View>
          </View>
        ) : built.pages.length <= 1 ? (
          <View style={styles.loading}>
            <Text style={styles.empty}>Nothing to preview yet. Write something and it appears here.</Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            nestedScrollEnabled
            scrollEnabled={zoom > 1}
            showsHorizontalScrollIndicator={zoom > 1}
            contentContainerStyle={{ width: contentW }}
          >
            <FlatList
              ref={listRef}
              style={{ width: contentW, height: listHeight }}
              data={built.pages}
              keyExtractor={(item, index) => `${item.kind}-${index}`}
              renderItem={renderItem}
              getItemLayout={(_data, index) => ({ length: rowLength, offset: rowLength * index, index })}
              initialNumToRender={2}
              maxToRenderPerBatch={2}
              windowSize={5}
              removeClippedSubviews
              contentContainerStyle={{ paddingTop: gutter, paddingBottom: gutter }}
              onViewableItemsChanged={onViewableItemsChanged}
              viewabilityConfig={VIEWABILITY}
              showsVerticalScrollIndicator={false}
            />
          </ScrollView>
        )}
      </View>

      {/* Zoom and position, in a bar of its own under the pages. */}
      <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <Text style={styles.pageLabel} numberOfLines={1}>
          {pageLabel}
        </Text>
        <View style={styles.zoomGroup}>
          <Pressable
            onPress={() => setZoomIndex((i) => Math.max(0, i - 1))}
            disabled={zoomIndex === 0}
            style={({ pressed }) => [styles.zoomBtn, zoomIndex === 0 && styles.zoomBtnOff, pressed && styles.zoomBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel="Zoom out"
          >
            <Ionicons name="remove" size={18} color={colors.ink} />
          </Pressable>
          <Text style={styles.zoomText}>{Math.round(zoom * 100)}%</Text>
          <Pressable
            onPress={() => setZoomIndex((i) => Math.min(ZOOMS.length - 1, i + 1))}
            disabled={zoomIndex === ZOOMS.length - 1}
            style={({ pressed }) => [
              styles.zoomBtn,
              zoomIndex === ZOOMS.length - 1 && styles.zoomBtnOff,
              pressed && styles.zoomBtnPressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Zoom in"
          >
            <Ionicons name="add" size={18} color={colors.ink} />
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

// One sheet of paper. `numberBottom` is the same distance from the bottom edge
// the PDF uses, so the number sits in the bottom margin, centred.
function Sheet({ k, m, number, numberBottom, children }) {
  return (
    <View
      style={{
        width: m.pageW * k,
        height: m.pageH * k,
        backgroundColor: PAPER,
        paddingTop: m.marginTop * k,
        paddingBottom: m.marginBottom * k,
        paddingLeft: m.marginLeft * k,
        paddingRight: m.marginRight * k,
        overflow: 'hidden',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: PAPER_EDGE,
      }}
    >
      {children}
      {number ? (
        <Text
          allowFontScaling={false}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: numberBottom * k,
            textAlign: 'center',
            color: INK,
            fontFamily: FONT_REGULAR,
            fontSize: m.fontSize * k,
            lineHeight: m.lineH * k,
          }}
        >
          {number}
        </Text>
      ) : null}
    </View>
  );
}

function textStyleFor(b, formatId, k, m) {
  const bold = blockIsBold(b.type, formatId);
  const italic = blockIsItalic(b.type, formatId);
  return {
    color: INK,
    fontFamily: courierFamilyForStyle({ weight: bold ? 700 : 400, italic }),
    fontSize: m.fontSize * k,
    lineHeight: m.lineH * k,
    textAlign: printAlignFor(formatId, b.type),
    textDecorationLine: blockIsUnderlined(b.type, formatId) ? 'underline' : 'none',
  };
}

// Vertical gaps collapse to the larger of the two, exactly as the layout engine
// counts them when it fills a page.
function topGap(formatId, prev, b) {
  const own = printMarginsFor(formatId, b.type).top || 0;
  if (!prev) return own;
  return Math.max(printMarginsFor(formatId, prev.type).bottom || 0, own);
}

function TextPage({ page, formatId, k, m }) {
  return (
    <Sheet k={k} m={m} number={page.number} numberBottom={36}>
      {page.blocks.map((b, i) => {
        const text = blockText(b, formatId);
        if (!text.trim()) return null;
        const layout = layoutFor(formatId, b.type);
        const prev = i > 0 ? page.blocks[i - 1] : null;
        return (
          <Text
            key={b.id ?? i}
            allowFontScaling={false}
            style={[
              textStyleFor(b, formatId, k, m),
              {
                marginLeft: layout.left * k,
                width: (m.textW - layout.left - layout.right) * k,
                marginTop: topGap(formatId, prev, b) * k,
              },
            ]}
          >
            {text}
          </Text>
        );
      })}
    </Sheet>
  );
}

function AvPage({ page, formatId, k, m }) {
  const print = getScriptFormat(formatId).print;
  const colW = avColumnWidth(formatId);
  const gap = print.columnGap ?? 12;
  // The VIDEO / AUDIO header is drawn once, above the page's first row.
  const firstRow = page.items.findIndex((it) => it.kind === 'row');
  return (
    <Sheet k={k} m={m} number={page.number} numberBottom={24}>
      {page.items.map((item, i) => {
        // Same spacing the page breaks were counted with (and the PDF draws).
        const gapTop = avGapBefore(item, i > 0 ? page.items[i - 1] : null, formatId) * k;
        if (item.kind === 'full') {
          const text = blockText(item.block, formatId);
          if (!text.trim()) return null;
          const layout = layoutFor(formatId, item.block.type);
          return (
            <Text
              key={item.block.id ?? i}
              allowFontScaling={false}
              style={[
                textStyleFor(item.block, formatId, k, m),
                {
                  marginLeft: layout.left * k,
                  width: (m.textW - layout.left - layout.right) * k,
                  marginTop: gapTop,
                },
              ]}
            >
              {text}
            </Text>
          );
        }
        const showHeader = i === firstRow;
        return (
          <View key={item.video?.id ?? item.audio?.id ?? i} style={{ marginTop: gapTop }}>
            {showHeader ? (
              <View
                style={{
                  flexDirection: 'row',
                  gap: gap * k,
                  marginBottom: 4 * k,
                  paddingBottom: 2 * k,
                  borderBottomWidth: Math.max(StyleSheet.hairlineWidth, k),
                  borderBottomColor: '#7A7A7A',
                }}
              >
                {['VIDEO', 'AUDIO'].map((label) => (
                  <Text
                    key={label}
                    allowFontScaling={false}
                    style={{
                      width: colW * k,
                      paddingHorizontal: AV_CELL_PAD_X * k,
                      color: INK,
                      fontFamily: courierFamilyForStyle({ weight: 700 }),
                      fontSize: 9 * k,
                      lineHeight: AV_HEADER_LINE_H * k,
                      letterSpacing: 0.6 * k,
                    }}
                  >
                    {label}
                  </Text>
                ))}
              </View>
            ) : null}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: gap * k,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: '#B9B9B9',
              }}
            >
              {[item.video, item.audio].map((cell, c) => (
                <View
                  key={c}
                  style={{ width: colW * k, paddingHorizontal: AV_CELL_PAD_X * k, paddingVertical: AV_CELL_PAD_Y * k }}
                >
                  {cell ? (
                    <Text allowFontScaling={false} style={textStyleFor(cell, formatId, k, m)}>
                      {blockText(cell, formatId)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </Sheet>
  );
}

function TitlePage({ script, formatId, k, m }) {
  const profile = getScriptFormat(formatId);
  return (
    <View
      style={{
        width: m.pageW * k,
        height: m.pageH * k,
        backgroundColor: PAPER,
        alignItems: 'center',
        paddingTop: profile.print.titleTop * k,
        overflow: 'hidden',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: PAPER_EDGE,
      }}
    >
      <Text
        allowFontScaling={false}
        style={{
          color: INK,
          fontFamily: courierFamilyForStyle({ weight: 700 }),
          fontSize: 20 * k,
          lineHeight: 24 * k,
          marginBottom: 24 * k,
          textAlign: 'center',
        }}
      >
        {script?.title || 'Untitled'}
      </Text>
      <Text
        allowFontScaling={false}
        style={{ color: INK, fontFamily: FONT_REGULAR, fontSize: 12 * k, lineHeight: 13 * k, marginBottom: 18 * k }}
      >
        {profile.title.credit}
      </Text>
      <Text
        allowFontScaling={false}
        style={{
          color: INK,
          fontFamily: FONT_REGULAR,
          fontSize: 12 * k,
          lineHeight: 13 * k,
          textDecorationLine: 'underline',
        }}
      >
        {script?.author || ''}
      </Text>
    </View>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    safe: { flex: 1, backgroundColor: c.background },
    sceneNavBar: {
      flexShrink: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      backgroundColor: c.background,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.line,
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
    navBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    stage: { flex: 1 },
    loading: { flex: 1, alignItems: 'center', paddingTop: spacing.md, paddingHorizontal: spacing.md },
    skeletonPage: {
      width: '100%',
      maxWidth: 420,
      minHeight: 360,
      backgroundColor: PAPER,
      borderRadius: radius.sm,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: PAPER_EDGE,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.lg,
    },
    empty: { fontSize: 14, color: c.inkMuted, textAlign: 'center', marginTop: spacing.xl, lineHeight: 20 },
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingTop: spacing.sm,
      paddingHorizontal: spacing.md,
      backgroundColor: c.background,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.line,
    },
    pageLabel: { flex: 1, fontSize: 13, fontWeight: '700', color: c.ink },
    zoomGroup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    zoomBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    zoomBtnOff: { opacity: 0.4 },
    zoomBtnPressed: { backgroundColor: c.surfacePressed },
    zoomText: { minWidth: 44, textAlign: 'center', fontSize: 13, fontWeight: '600', color: c.inkMuted },
  }));
}
