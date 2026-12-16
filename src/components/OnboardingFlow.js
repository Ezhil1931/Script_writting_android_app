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
import { radius, spacing } from '../theme/colors';
import { FONT_BOLD, FONT_REGULAR } from '../theme/fonts';

// ---------------------------------------------------------------------------
// The three info cards. Each is one calm card in the app's own colours: a round
// icon, then three short points, so the tour reads at a glance.
// ---------------------------------------------------------------------------

function InfoCard({ colors, icon, points }) {
  return (
    <View style={styles.infoCard}>
      <View style={[styles.infoIcon, { backgroundColor: colors.accentSoft }]}>
        <Ionicons name={icon} size={26} color={colors.accentDeep} />
      </View>
      <View style={styles.infoPoints}>
        {points.map((point) => (
          <View key={point} style={styles.infoPoint}>
            <View style={[styles.infoTick, { backgroundColor: colors.accentSoft }]}>
              <Ionicons name="checkmark" size={12} color={colors.accentDeep} />
            </View>
            <Text style={[styles.infoText, { color: colors.ink }]}>{point}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function EditorCard({ colors }) {
  return (
    <InfoCard
      colors={colors}
      icon="create-outline"
      points={[
        'Film, TV, AV, Stage and Audio',
        'Margins and elements set for you',
        'Enter moves to the right next line',
      ]}
    />
  );
}

function ProductionCard({ colors }) {
  return (
    <InfoCard
      colors={colors}
      icon="albums-outline"
      points={[
        'Locations and props for each scene',
        'Cast and characters kept together',
        'Script notes kept in one place',
      ]}
    />
  );
}

function ExportCard({ colors }) {
  return (
    <InfoCard
      colors={colors}
      icon="share-social-outline"
      points={[
        'PDF, FDX, Fountain and more',
        '.keyscript keeps the whole project',
        'Import FDX and .keyscript files',
      ]}
    />
  );
}

// ---------------------------------------------------------------------------
// Slide data
// ---------------------------------------------------------------------------

const SLIDES = [
  {
    key: 'editor',
    title: 'Write in Industry Format',
    subtitle: 'Screenplay margins, elements and structure handled for you.',
    Card: EditorCard,
  },
  {
    key: 'production',
    title: 'Stay Production-Ready',
    subtitle: 'Cast, locations and props stay organised as you write.',
    Card: ProductionCard,
  },
  {
    key: 'export',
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
          outputRange: [colors.lineStrong, colors.accent],
        }),
      })),
    [dotValues, colors.lineStrong, colors.accent]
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

  const accent = colors.accent;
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
                    { width: cardWidth, height: cardHeight, backgroundColor: colors.surface, borderColor: colors.line },
                  ]}
                >
                  <View style={styles.cardInner}>
                    <slide.Card colors={colors} />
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
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardInner: {
    flex: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    padding: spacing.lg,
    justifyContent: 'center',
  },
  infoCard: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.lg,
  },
  infoIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  infoPoints: {
    gap: spacing.md,
  },
  infoPoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  infoTick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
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
