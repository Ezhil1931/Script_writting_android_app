import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// One clean popup shared by the Pro Pass ad flow: the offline notice and the
// "no ad available" error with a one-tap retry. Tap the backdrop or the X to
// dismiss; taps inside the card never close it.
const COPY = {
  offline: {
    icon: 'cloud-offline-outline',
    title: "You're offline",
    message: 'Connect to the internet to watch the ad and activate Pro Pass.',
  },
  noAd: {
    icon: 'alert-circle-outline',
    title: 'No ad available',
    message: 'No ad available right now. Please try again.',
  },
};

export function ProPassAdPopup({ visible, variant = 'noAd', onClose, onRetry }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [mounted, setMounted] = useState(false);
  const copy = COPY[variant] ?? COPY.noAd;

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      fade.setValue(0);
      scale.setValue(0.92);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, fade, scale]);

  useEffect(() => {
    if (visible || !mounted) return;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.92, duration: 160, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, fade, scale]);

  const retry = variant === 'noAd' && onRetry;

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity: fade }]}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.card, { transform: [{ scale }] }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} onPress={onClose} style={styles.close}>
            <Ionicons name="close" size={20} color={colors.inkMuted} />
          </Pressable>
          <View style={styles.iconWrap}>
            <Ionicons name={copy.icon} size={26} color={colors.proGold} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>{copy.title}</Text>
          <Text style={styles.message}>{copy.message}</Text>
          <View style={styles.actions}>
            {retry ? (
              <Pressable
                style={({ pressed }) => [styles.btn, styles.secondaryBtn, pressed && styles.btnPressed]}
                onPress={onClose}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryText}>Close</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={({ pressed }) => [styles.btn, styles.primaryBtn, pressed && styles.btnPressed]}
              onPress={retry ? onRetry : onClose}
              accessibilityRole="button"
            >
              <Text style={styles.primaryText}>{retry ? 'Try Again' : 'Close'}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const makeStyles = (c) => ({
  backdrop: {
    flex: 1,
    backgroundColor: c.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
  },
  close: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: c.proTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: c.ink,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    color: c.inkMuted,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
    gap: spacing.sm,
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingVertical: 12,
  },
  btnPressed: { opacity: 0.85 },
  secondaryBtn: { backgroundColor: c.surfaceMuted },
  secondaryText: { fontSize: 15, fontWeight: '600', color: c.ink },
  primaryBtn: { backgroundColor: c.proTint, borderWidth: 1, borderColor: c.proGold },
  primaryText: { fontSize: 15, fontWeight: '700', color: c.proGold },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
