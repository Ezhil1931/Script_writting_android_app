// OnboardingFlow — the app's first-run tour.
//
// Three slides, each showing a mock UI card of a real screen in the app
// (the screenplay editor, the production breakdown and the export sheet), so
// the tour demonstrates the product instead of just listing features.
//
// The whole thing is presented in a full-screen `Modal`. That matters: when
// the tour used to be rendered inline as a sibling of the home screen content,
// both were `flex: 1` children of a column container, so the tour only got
// the bottom half of the screen while the app header stayed visible above it.
//
// Layout contract for the caller:
//   visible  - the tour is mounted and covers the screen
//   onComplete - the user finished (Get Started) or skipped the tour

import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing, shadow } from '../theme/colors';
import { FONT_BOLD, FONT_REGULAR } from '../theme/fonts';

// ---------------------------------------------------------------------------
// Slide 1 card — a mock of the screenplay editor
// ---------------------------------------------------------------------------

function EditorCard({ colors, accent }) {
  const elements = ['SCENE', 'ACTION', 'DIALOGUE'];
  return (
    <View style={styles.editorCard}>
      <View style={[styles.editorHeader, { borderBottomColor: colors.line }]}>
        <View style={[styles.editorDot, { backgroundColor: accent }]} />
        <Text style={[styles.editorFile, { color: colors.inkMuted }]} numberOfLines={1}>
          SCENE_1.fountain
        </Text>
      </View>

      <View style={styles.editorBody}>
        <Text style={[styles.scriptLine, styles.scriptBold, { color: colors.ink }]}>INT. COFFEE SHOP - DAY</Text>
        <Text style={[styles.scriptLine, { color: colors.ink }]}>Sarah sips her espresso.</Text>
        <Text style={[styles.scriptLine, styles.scriptBold, styles.indentChar, { color: colors.ink }]}>SARAH</Text>
        <Text style={[styles.scriptLine, styles.indentParen, { color: colors.inkMuted }]}>(to herself)</Text>
        <Text style={[styles.scriptLine, styles.indentLine, { color: colors.ink }]}>This can&apos;t be happening.</Text>
      </View>

      <View style={styles.editorChips}>
        {elements.map((el) => (
          <View key={el} style={[styles.editorChip, { borderColor: accent, backgroundColor: accent + '14' }]}>
            <Text style={[styles.editorChipText, { color: accent }]}>{el}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Slide 2 card — a mock of the scene breakdown sheet
// ---------------------------------------------------------------------------

function ProductionCard({ colors, accent }) {
  const rows = [
    { icon: 'location-outline', label: 'Location', value: "John's Apartment" },
    { icon: 'people-outline', label: 'Cast', value: 'SARAH, JOHN, LENA' },
    { icon: 'cube-outline', label: 'Props', value: 'Laptop, Coffee mug' },
    { icon: 'create-outline', label: 'Notes', value: 'Rain outside' },
  ];
  return (
    <View style={styles.productionCard}>
      <View style={[styles.sceneHeader, { backgroundColor: accent }]}>
        <Text style={styles.sceneHeaderText}>SCENE 3</Text>
        <Text style={styles.sceneHeaderScene}>INT. APARTMENT</Text>
      </View>
      <View style={styles.sceneRows}>
        {rows.map((row) => (
          <View key={row.label} style={[styles.sceneRow, { backgroundColor: colors.surfaceMuted }]}>
            <Ionicons name={row.icon} size={13} color={accent} />
            <Text style={[styles.sceneLabel, { color: colors.inkMuted }]}>{row.label}</Text>
            <Text style={[styles.sceneValue, { color: colors.ink }]} numberOfLines={1}>
              {row.value}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Slide 3 card — a mock of the export sheet
// ---------------------------------------------------------------------------

function ExportCard({ colors, accent }) {
  const formats = [
    { icon: 'document-text-outline', label: '.KEYSCRIPT', sub: 'Full Project', color: '#7A5CFF' },
    { icon: 'document-text-outline', label: 'PDF', sub: 'Print', color: '#B2403A' },
    { icon: 'film-outline', label: 'FDX', sub: 'Draft', color: '#5B7FA6' },
  ];
  return (
    <View style={styles.exportCard}>
      <View style={styles.exportHeader}>
        <Ionicons name="share-social-outline" size={15} color={accent} />
        <Text style={[styles.exportHeaderText, { color: colors.ink }]}>Export Formats</Text>
      </View>
      <View style={styles.exportGrid}>
        {formats.map((f) => (
          <View key={f.label} style={[styles.exportItem, { borderColor: f.color + '44' }]}>
            <View style={[styles.exportIcon, { backgroundColor: f.color + '18' }]}>
              <Ionicons name={f.icon} size={19} color={f.color} />
            </View>
            <Text style={[styles.exportLabel, { color: f.color }]} numberOfLines={1}>{f.label}</Text>
            <Text style={[styles.exportSub, { color: colors.inkMuted }]} numberOfLines={1}>
              {f.sub}
            </Text>
          </View>
        ))}
      </View>
      <Text style={[styles.exportNote, { color: colors.inkMuted }]}>
        Save locations, props & characters in one file.
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Slide data
// ---------------------------------------------------------------------------

const SLIDES = [
  {
    key: 'editor',
    accent: '#A8471A',
    title: 'Write in Industry Format',
    subtitle: 'Screenplay margins, elements and structure handled for you.',
    Card: EditorCard,
  },
  {
    key: 'production',
    accent: '#5B7FA6',
    title: 'Stay Production-Ready',
    subtitle: 'Cast, locations and props stay organised as you write.',
    Card: ProductionCard,
  },
  {
    key: 'export',
    accent: '#4E7B52',
    title: 'Export & Share',
  subtitle: 'Export .KEYSCRIPT with all locations, props & characters, or share in industry formats.',
  Card: ExportCard,
  },
];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function OnboardingFlow({ visible, onComplete }) {
  const { colors } = useTheme();
  const { width: SW } = useWindowDimensions();
  const scrollRef = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [dotValues] = useState(() => SLIDES.map((_, i) => new Animated.Value(i === 0 ? 1 : 0)));

  // The card is square-ish and capped so it stays readable on a phone and does
  // not balloon on a tablet. It also shrinks on short screens, otherwise the
  // card plus its title and subtitle would not fit next to the footer.
  const cardWidth = Math.min(SW * 0.82, 320);
  const maxCardHeight = viewportHeight > 0 ? viewportHeight - 190 : 300;
  const cardHeight = Math.max(190, Math.min(cardWidth * 0.98, 300, maxCardHeight));

  // One interpolation per dot, built once. Each dot animates towards its own
  // slide accent so the pager shows which colour belongs to which slide.
  const dotStyles = useMemo(
    () =>
      SLIDES.map((slide, i) => ({
        width: dotValues[i].interpolate({ inputRange: [0, 1], outputRange: [7, 22] }),
        backgroundColor: dotValues[i].interpolate({
          inputRange: [0, 1],
          outputRange: [colors.lineStrong, slide.accent],
        }),
      })),
    [dotValues, colors.lineStrong]
  );

  const animateDots = useCallback(
    (index) => {
      Animated.parallel(
        dotValues.map((val, i) =>
          Animated.timing(val, {
            toValue: i === index ? 1 : 0,
            duration: 250,
            useNativeDriver: false,
          })
        )
      ).start();
    },
    [dotValues]
  );

  const goToSlide = useCallback(
    (index) => {
      if (index < 0 || index >= SLIDES.length) return;
      animateDots(index);
      setCurrentIndex(index);
      scrollRef.current?.scrollTo({ x: SW * index, animated: true });
    },
    [animateDots, SW]
  );

  const handleMomentumScrollEnd = useCallback(
    (e) => {
      const index = Math.round(e.nativeEvent.contentOffset.x / SW);
      if (index < 0 || index >= SLIDES.length || index === currentIndex) return;
      animateDots(index);
      setCurrentIndex(index);
    },
    [animateDots, currentIndex, SW]
  );

  if (!visible) return null;

  const accent = SLIDES[currentIndex].accent;
  const isLast = currentIndex === SLIDES.length - 1;

  return (
    <Modal
      visible
      animationType="fade"
      onRequestClose={onComplete}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <SafeAreaView edges={['top', 'left', 'right']} style={styles.topBar}>
          <Pressable
            onPress={onComplete}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Skip the introduction"
            style={({ pressed }) => [
              styles.skipBtn,
              { backgroundColor: colors.surfaceMuted },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.skipText, { color: colors.inkMuted }]}>Skip</Text>
          </Pressable>
        </SafeAreaView>

        <View
          style={styles.viewport}
          onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
        >
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            bounces={false}
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleMomentumScrollEnd}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
          >
            {SLIDES.map((slide) => (
              <View key={slide.key} style={[styles.slide, { width: SW, height: viewportHeight || undefined }]}>
                <View
                  style={[
                    styles.cardOuter,
                    { width: cardWidth, height: cardHeight, backgroundColor: colors.surface },
                    shadow.card,
                  ]}
                >
                  <View style={[styles.cardInner, { borderColor: slide.accent }]}>
                    <slide.Card colors={colors} accent={slide.accent} />
                  </View>
                </View>
                <Text style={[styles.title, { color: colors.ink }]}>{slide.title}</Text>
                <Text style={[styles.subtitle, { color: colors.inkMuted }]}>{slide.subtitle}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.footer}>
          <View style={styles.dots}>
            {SLIDES.map((slide, i) => (
              <Pressable
                key={slide.key}
                onPress={() => goToSlide(i)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Go to slide ${i + 1} of ${SLIDES.length}`}
              >
                <Animated.View style={[styles.dot, dotStyles[i]]} />
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={() => (isLast ? onComplete() : goToSlide(currentIndex + 1))}
            accessibilityRole="button"
            accessibilityLabel={isLast ? 'Get started' : 'Next slide'}
            style={({ pressed }) => [
              styles.ctaBtn,
              { backgroundColor: accent },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.ctaText, { color: colors.surface }]}>{isLast ? 'Get Started' : 'Next'}</Text>
            {!isLast && <Ionicons name="arrow-forward" size={18} color={colors.surface} />}
          </Pressable>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export default OnboardingFlow;

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  pressed: {
    opacity: 0.75,
  },

  topBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  skipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
  },

  viewport: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  // `flexGrow` lets the row grow to the full height of the pager so the
  // slides are centred vertically even before the height has been measured.
  scrollContent: {
    flexDirection: 'row',
    flexGrow: 1,
    alignItems: 'stretch',
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },

  // The outer view carries the shadow, the inner view carries the accent
  // border. Keeping them apart means the border can clip its own content
  // without clipping the shadow on iOS.
  cardOuter: {
    borderRadius: radius.lg,
  },
  cardInner: {
    flex: 1,
    borderRadius: radius.lg - 2,
    borderWidth: 2,
    overflow: 'hidden',
    padding: spacing.md,
  },

  title: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.4,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },

  footer: {
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dots: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  ctaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    width: '100%',
    maxWidth: 320,
    borderRadius: radius.pill,
    paddingVertical: 15,
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '700',
  },

  // --- editor card ---
  editorCard: {
    flex: 1,
  },
  editorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
  },
  editorDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  editorFile: {
    flex: 1,
    fontSize: 11,
    fontFamily: FONT_REGULAR,
  },
  editorBody: {
    flex: 1,
    justifyContent: 'center',
    gap: 5,
  },
  scriptLine: {
    fontSize: 9.5,
    lineHeight: 14,
    fontFamily: FONT_REGULAR,
  },
  scriptBold: {
    fontFamily: FONT_BOLD,
  },
  indentChar: {
    marginLeft: 22,
  },
  indentParen: {
    marginLeft: 34,
  },
  indentLine: {
    marginLeft: 46,
  },
  editorChips: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
  },
  editorChip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  editorChipText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.4,
  },

  // --- production card ---
  productionCard: {
    flex: 1,
  },
  sceneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    marginBottom: spacing.sm,
  },
  sceneHeaderText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
    color: '#FFFFFF',
  },
  sceneHeaderScene: {
    fontSize: 10,
    color: '#FFFFFF',
    opacity: 0.85,
    flexShrink: 1,
  },
  sceneRows: {
    gap: 6,
  },
  sceneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
  },
  sceneLabel: {
    fontSize: 10,
    fontWeight: '700',
    width: 48,
  },
  sceneValue: {
    flex: 1,
    fontSize: 11,
  },

  // --- export card ---
  exportCard: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.md,
  },
  exportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  exportHeaderText: {
    fontSize: 14,
    fontWeight: '700',
  },
  exportGrid: {
    flexDirection: 'row',
    gap: 6,
  },
  exportItem: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: 4,
  },
  exportIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  exportLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  exportSub: {
    fontSize: 9,
  },
  exportNote: {
    fontSize: 10,
    lineHeight: 15,
    textAlign: 'center',
  },
});
