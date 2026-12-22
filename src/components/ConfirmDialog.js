import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// App-themed replacement for the device alert used on destructive
// confirmations (move to Trash / Delete Forever). Pure presentation —
// all logic stays in the caller via onCancel/onConfirm.
export function ConfirmDialog({
  visible,
  title,
  message,
  icon = 'trash-outline',
  cancelLabel = 'Cancel',
  confirmLabel = 'Confirm',
  onCancel,
  onConfirm,
  confirmBusy = false,
  tone = 'danger',
}) {
  const { colors } = useTheme();
  const pro = tone === 'pro';
  const success = tone === 'success';
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [mounted, setMounted] = useState(false);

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

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[styles.backdrop, { opacity: fade }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <Animated.View style={[styles.card, { transform: [{ scale }] }]}>
          <View style={[styles.iconWrap, pro && styles.iconWrapPro, success && { backgroundColor: colors.successSoft }]}>
            <Ionicons name={icon} size={26} color={success ? colors.success : pro ? colors.proGold : colors.danger} />
          </View>
          {title ? <Text style={styles.title}>{title}</Text> : null}
          {message ? <Text style={styles.message}>{message}</Text> : null}

          <View style={styles.actions}>
            {cancelLabel ? <Pressable
              style={({ pressed }) => [styles.btn, styles.cancelBtn, pressed && styles.btnPressed]}
              onPress={onCancel}
              accessibilityRole="button"
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </Pressable> : null}
            <Pressable
              style={({ pressed }) => [styles.btn, pro ? styles.confirmBtnPro : styles.confirmBtn, success && { backgroundColor: colors.success }, pressed && styles.btnPressed]}
              onPress={onConfirm}
              disabled={confirmBusy}
              accessibilityRole="button"
            >
              <Text style={[styles.confirmText, pro && styles.confirmTextPro]}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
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
      // No shadow/elevation: it stays visible as a grey block while the popup
      // fades out. The scrim behind the card already gives it contrast.
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
    },
    iconWrap: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: c.dangerSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    iconWrapPro: { backgroundColor: c.proTint },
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
      paddingHorizontal: spacing.sm,
    },
    btnPressed: { opacity: 0.85 },
    cancelBtn: {
      backgroundColor: c.surfaceMuted,
    },
    cancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.ink,
      textAlign: 'center',
    },
    confirmBtn: {
      backgroundColor: c.danger,
    },
    confirmBtnPro: {
      backgroundColor: c.proTint,
      borderWidth: 1,
      borderColor: c.proGold,
    },
    confirmText: {
      fontSize: 15,
      fontWeight: '700',
      color: c.surface,
      textAlign: 'center',
    },
    confirmTextPro: { color: c.proGold },
  }));
}
