import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { radius, spacing } from '../theme/colors';
import { FONT_BOLD } from '../theme/fonts';
import { useThemedStyles } from '../theme/ThemeProvider';
import { formatPassTime } from '../utils/passTime';

function timing(value, toValue, duration, easing = Easing.out(Easing.cubic)) {
  return Animated.timing(value, { toValue, duration, easing, useNativeDriver: true, isInteraction: false });
}

export function ProPassUnlockedModal({ seconds, reward, onClose }) {
  const styles = useThemedStyles(makeStyles);
  const [pulse] = useState(() => new Animated.Value(0));
  const [flip] = useState(() => new Animated.Value(0));
  const [badge] = useState(() => new Animated.Value(0.6));
  const [sweep] = useState(() => new Animated.Value(0));
  const [landed, setLanded] = useState(false);
  const animation = useRef(null);
  const closing = useRef(false);
  const [motion] = useState(() => ({
    rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['-65deg', '0deg'] }),
    translateX: flip.interpolate({ inputRange: [0, 1], outputRange: [-28, 0] }),
    cardScale: flip.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }),
    translateY: pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }),
    upperBlink: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }),
    lowerBlink: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1] }),
    scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.93, 1.07] }),
    opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 1] }),
    shimmerX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-190, 460] }),
  }));

  useEffect(() => () => animation.current?.stop(), []);

  function reveal() {
    if (closing.current || animation.current) return;
    animation.current = timing(flip, 1, 290);
    animation.current.start(({ finished }) => {
      if (!finished || closing.current) return;
      setLanded(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const phase = toValue => timing(pulse, toValue, 1500, Easing.inOut(Easing.sin));
      animation.current = Animated.sequence([
        Animated.parallel([
          Animated.sequence([timing(badge, 1.15, 145), timing(badge, 1, 130)]),
          timing(sweep, 1, 460, Easing.inOut(Easing.sin)),
        ]),
        Animated.loop(Animated.sequence([phase(1), phase(0)])),
      ]);
      animation.current.start();
    });
  }

  function dismiss() {
    if (closing.current) return;
    closing.current = true;
    animation.current?.stop();
    animation.current = timing(flip, 0, 180, Easing.in(Easing.quad));
    animation.current.start(({ finished }) => { if (finished) onClose(); });
  }

  return (
    <Modal transparent visible animationType="none" onShow={reveal} onRequestClose={dismiss} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={dismiss} />
        <Animated.View accessibilityViewIsModal style={[styles.card, { opacity: flip, transform: [
          { perspective: 900 }, { translateX: motion.translateX }, { translateY: motion.translateY },
          { rotateY: motion.rotateY }, { scale: motion.cardScale },
        ] }]}>
          <View pointerEvents="none" style={styles.glow} />
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
            <Animated.Text allowFontScaling={false} style={[styles.sparkle, styles.upperSparkle, { opacity: motion.upperBlink }]}>✦</Animated.Text>
            <Animated.Text allowFontScaling={false} style={[styles.sparkle, styles.lowerSparkle, { opacity: motion.lowerBlink }]}>✦</Animated.Text>
          </View>
          <Animated.View pointerEvents="none" style={[styles.sheen, { transform: [{ translateX: motion.shimmerX }, { rotate: '20deg' }] }]} />
          <View>
            <Animated.View style={[styles.badge, { transform: [{ scale: badge }] }]}>
              <Animated.Text accessible={false} importantForAccessibility="no" style={[styles.star, { opacity: motion.opacity, transform: [{ scale: motion.scale }] }]}>★</Animated.Text>
            </Animated.View>
            <Text accessibilityRole="header" style={styles.title}>Pro Pass Activated</Text>
            {reward.after - reward.before >= 8 * 3600 && (
              <View style={styles.pill}><Text style={styles.subtitle}>+8 hours added</Text></View>
            )}
          </View>
          <RewardBalance reward={reward} seconds={seconds} landed={landed} styles={styles} />
          <Pressable accessibilityRole="button" accessibilityLabel="Close Pro Pass popup" onPress={dismiss} style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
            <Text style={styles.closeIcon}>×</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

// Text can't use the native animation driver. Only this readout re-renders
// during the roll; afterwards the page clock is the single source of time.
function RewardBalance({ reward, seconds, landed, styles }) {
  const [rolling, setRolling] = useState(reward.before);
  useEffect(() => {
    if (!landed) return;
    const value = new Animated.Value(reward.before);
    const listener = value.addListener(({ value: n }) => setRolling(Math.round(n)));
    const roll = Animated.timing(value, { toValue: reward.after, duration: 400, easing: Easing.out(Easing.cubic), useNativeDriver: false, isInteraction: false });
    roll.start(({ finished }) => { if (finished) setRolling(null); });
    return () => { value.removeListener(listener); roll.stop(); };
  }, [landed, reward]);
  const shown = rolling ?? seconds;
  const clock = formatPassTime(shown);
  return (
    <Text accessibilityRole="timer" accessibilityLabel={`Time remaining: ${clock}`} adjustsFontSizeToFit numberOfLines={1} style={styles.timer}>{clock}</Text>
  );
}

const rewardColors = { black: '#080808', gold: '#E6BF68', highlight: '#FFE7AB', tint: '#322918', text: '#FAF7EF' };

const makeStyles = c => ({
  overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: c.scrim },
  card: { width: '100%', maxWidth: 350, gap: spacing.md, padding: spacing.lg, overflow: 'hidden', borderRadius: radius.lg, backgroundColor: rewardColors.black, borderColor: rewardColors.gold, borderWidth: 3 },
  glow: { position: 'absolute', top: -60, alignSelf: 'center', width: 160, height: 60, borderRadius: radius.pill, backgroundColor: rewardColors.tint, boxShadow: `0px 12px 26px ${rewardColors.tint}` },
  sheen: { position: 'absolute', left: 0, top: '-30%', height: '160%', width: 36, backgroundColor: rewardColors.highlight, opacity: 0.16 },
  badge: { alignSelf: 'center', width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: rewardColors.tint, marginBottom: spacing.sm },
  star: { color: rewardColors.highlight, fontSize: 24, includeFontPadding: false, textShadowColor: rewardColors.gold, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 5 },
  title: { color: rewardColors.text, fontSize: 22, fontWeight: '700', textAlign: 'center' },
  pill: { alignSelf: 'center', paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.pill, backgroundColor: rewardColors.tint, marginTop: spacing.sm },
  subtitle: { color: rewardColors.highlight, fontWeight: '600', fontSize: 13, textAlign: 'center' },
  timer: { color: rewardColors.text, fontSize: 26, fontFamily: FONT_BOLD, fontVariant: ['tabular-nums'], textAlign: 'center' },
  sparkle: { position: 'absolute', padding: spacing.sm, color: rewardColors.highlight, textShadowColor: rewardColors.gold, textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 7 },
  upperSparkle: { top: spacing.lg, left: spacing.xl, fontSize: 12 },
  lowerSparkle: { bottom: spacing.lg, right: spacing.xl, fontSize: 15 },
  close: { position: 'absolute', top: spacing.xs, right: spacing.xs, width: 48, height: 48, justifyContent: 'center', alignItems: 'center' },
  closeIcon: { color: rewardColors.gold, fontSize: 26, includeFontPadding: false },
  pressed: { opacity: 0.85 },
});
