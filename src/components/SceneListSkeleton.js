// Shimmer placeholder for the Scene Breakdown list while a script is being
// read (a big script can take a couple of seconds). It looks like the real
// scene cards (number badge, title and heading lines, handle) with a soft
// light band sweeping across them. The sweep runs on the native UI thread, so
// it keeps moving smoothly even while the script is being parsed.

import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CARD_H = 72;
const ROWS = [
  { title: '42%', text: '78%' },
  { title: '34%', text: '64%' },
  { title: '48%', text: '82%' },
  { title: '30%', text: '58%' },
  { title: '44%', text: '74%' },
  { title: '38%', text: '68%' },
  { title: '46%', text: '80%' },
  { title: '32%', text: '60%' },
];
const BAND_W = 140;
const SWEEP_MS = 1200;

export function SceneListSkeleton({ maxWidth = 560 }) {
  const styles = useThemedStyles(makeStyles);
  const { isDark } = useTheme();
  const { width } = useWindowDimensions();
  const cardW = Math.min(maxWidth, width) - spacing.md * 2;
  const [sweep] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(sweep, {
        toValue: 1,
        duration: SWEEP_MS,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      })
    );
    loop.start();
    return () => loop.stop();
  }, [sweep]);

  const translateX = sweep.interpolate({
    inputRange: [0, 1],
    outputRange: [-BAND_W, cardW + BAND_W],
  });
  const shine = '#FFFFFF';
  // A light band on light cards, a faint one on dark cards.
  const peak = isDark ? 0.08 : 0.55;

  return (
    <View style={styles.wrap} accessibilityRole="progressbar" accessibilityLabel="Loading scenes">
      <View style={styles.countPill} />
      {ROWS.map((row, i) => (
        <View key={i} style={styles.card}>
          <View style={styles.num} />
          <View style={styles.body}>
            <View style={[styles.bar, styles.titleBar, { width: row.title }]} />
            <View style={[styles.bar, { width: row.text }]} />
          </View>
          <View style={styles.btn} />
          <View style={styles.btn} />
          {/* The moving light band. */}
          <Animated.View
            pointerEvents="none"
            style={[styles.band, { transform: [{ translateX }] }]}
          >
            <Svg width={BAND_W} height={CARD_H}>
              <Defs>
                <LinearGradient id={`shine${i}`} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={shine} stopOpacity="0" />
                  <Stop offset="0.5" stopColor={shine} stopOpacity={peak} />
                  <Stop offset="1" stopColor={shine} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width={BAND_W} height={CARD_H} fill={`url(#shine${i})`} />
            </Svg>
          </Animated.View>
        </View>
      ))}
    </View>
  );
}

// Module-level so `useThemedStyles` gets a stable factory. Same geometry as
// the real scene cards in SceneNavigator.
const makeStyles = (c) => ({
  wrap: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
  },
  countPill: {
    width: 84,
    height: 22,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
    marginBottom: spacing.sm + spacing.md,
  },
  card: {
    height: CARD_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    borderWidth: 1,
    borderColor: c.line,
    marginBottom: spacing.sm,
    overflow: 'hidden',
  },
  num: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: c.surfaceMuted,
    marginRight: spacing.xs ?? 4,
  },
  body: { flex: 1, gap: 8 },
  bar: {
    height: 10,
    borderRadius: radius.sm,
    backgroundColor: c.surfaceMuted,
  },
  titleBar: { height: 13 },
  btn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  band: {
    ...StyleSheet.absoluteFillObject,
    width: BAND_W,
  },
});
