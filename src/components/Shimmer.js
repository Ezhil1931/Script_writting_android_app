// Shimmer placeholders: grey shapes in the layout of the real content, with a
// soft light band sweeping across them while the data loads. The sweep runs
// on the native UI thread, so it keeps moving smoothly even while the app is
// busy reading a big script.
//
//   <ShimmerCard style={...}>   a card-shaped box with its own light band
//     <ShimmerBar width="60%" />   grey placeholder shapes inside it
//   </ShimmerCard>

import { useEffect, useId, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { radius } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const BAND_W = 140;
const SWEEP_MS = 1200;

// A card with a light band sweeping across it. Children are the grey shapes.
export function ShimmerCard({ style, children }) {
  const styles = useThemedStyles(makeStyles);
  const { isDark } = useTheme();
  const [width, setWidth] = useState(0);
  const [height, setHeight] = useState(0);
  const [sweep] = useState(() => new Animated.Value(0));
  // SVG ids must be unique and plain (no ":").
  const gradientId = `shimmer${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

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
    outputRange: [-BAND_W, Math.max(width, 1) + BAND_W],
  });

  return (
    <View
      style={[styles.card, style]}
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
        setHeight(e.nativeEvent.layout.height);
      }}
    >
      {children}
      {width > 0 && height > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.band, { height, transform: [{ translateX }] }]}
        >
          <Svg width={BAND_W} height={height}>
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity={isDark ? 0.08 : 0.55} />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width={BAND_W} height={height} fill={`url(#${gradientId})`} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

// A grey placeholder shape (a line of text, an icon, a number…).
export function ShimmerBar({ width = '100%', height = 10, round = false, style }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View
      style={[
        styles.bar,
        { width, height, borderRadius: round ? height / 2 : radius.sm },
        style,
      ]}
    />
  );
}

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  card: {
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
    overflow: 'hidden',
  },
  bar: { backgroundColor: c.surfaceMuted },
  band: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: BAND_W,
  },
});

