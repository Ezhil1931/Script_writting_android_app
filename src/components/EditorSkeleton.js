import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { radius, spacing } from '../theme/colors';
import { useThemedStyles } from '../theme/ThemeProvider';

// Placeholder shown in the typing area while the script is being read. It looks
// like a few screenplay lines (a heading, action, a cue and its dialogue) and
// pulses softly, so the page can open at once and fill in a moment later.
const LINES = [
  { w: '46%', gap: spacing.md },
  { w: '100%' },
  { w: '88%' },
  { w: '62%', gap: spacing.lg },
  { w: '30%', indent: '26%' },
  { w: '58%', indent: '16%' },
  { w: '52%', indent: '16%', gap: spacing.lg },
  { w: '42%', gap: spacing.md },
  { w: '100%' },
  { w: '92%' },
  { w: '70%', gap: spacing.lg },
  { w: '30%', indent: '26%' },
  { w: '60%', indent: '16%' },
];

export function EditorSkeleton() {
  const styles = useStyles();
  const [pulse] = useState(() => new Animated.Value(0.45));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[styles.wrap, { opacity: pulse }]}
      accessibilityLabel="Loading script"
      accessibilityRole="progressbar"
    >
      {LINES.map((line, i) => (
        <View
          key={i}
          style={[
            styles.bar,
            { width: line.w, marginLeft: line.indent ?? 0, marginBottom: line.gap ?? spacing.sm },
          ]}
        />
      ))}
    </Animated.View>
  );
}

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  wrap: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  bar: {
    height: 12,
    borderRadius: radius.sm,
    backgroundColor: c.surfaceMuted,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
