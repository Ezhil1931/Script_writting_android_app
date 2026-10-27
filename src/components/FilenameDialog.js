import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, useWindowDimensions } from 'react-native-keyboard-controller';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Custom app popup that asks for a filename before saving an export. Mirrors
// the existing rename/filename dialogs (center modal, fade + scale animation,
// icon, captioned input, Cancel/Confirm buttons) so it matches the app UI.
export function FilenameDialog({
  visible,
  value,
  onChangeText,
  onCancel,
  onSave,
  saveLabel = 'Save',
  title = 'Save PDF As',
  message = 'Enter a filename for this PDF export. You can edit it before saving.',
  // Optional PDF-only option row, shown under the filename input.
  showPageNumbers = false,
  pageNumbers = false,
  onTogglePageNumbers = () => {},
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [mounted, setMounted] = useState(false);
  // The dialog never resizes with the keyboard, so the KAV must derive its
  // keyboard position from the dialog's own height instead of the main-window
  // height (which is measured in a different coordinate space and can be stale
  // while the keyboard is open). Measuring the backdrop gives us a height that
  // is always in the same space as the card, so the card settles exactly at the
  // keyboard top no matter what the main window reports.
  const { height: screenHeight } = useWindowDimensions();
  const [dialogH, setDialogH] = useState(0);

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

  const canSave = typeof value === 'string' && value.trim().length > 0;

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      {/* Full-screen scrim: direct child of the Modal so it always fills the
          entire screen (including the status-bar area), no matter the keyboard. */}
      <Animated.View
        style={[styles.dialogBackdrop, { opacity: fade }]}
        onLayout={(e) => setDialogH(e.nativeEvent.layout.height)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        {/* Inside the backdrop, so only the card is moved up while the keyboard
            is open; the scrim above it is never shrunk. The offset cancels the
            KAV's main-window height against the measured dialog height, leaving
            the card stopped just above the keyboard (small gap) instead of
            being pushed toward the top of the screen. */}
        <KeyboardAvoidingView
          behavior="padding"
          automaticOffset
          keyboardVerticalOffset={dialogH > 0 ? screenHeight - dialogH + spacing.sm : 0}
          pointerEvents="box-none"
          style={styles.keyboardArea}
        >
          <Animated.View style={[styles.dialogCard, { transform: [{ scale }] }]}>
            <View style={styles.dialogIcon}>
              <Ionicons name="document-text" size={24} color={colors.accent} />
            </View>
            <Text style={styles.dialogTitle}>{title}</Text>
            <Text style={styles.dialogMessage}>{message}</Text>
            <TextInput
              style={[styles.dialogInput, showPageNumbers && styles.dialogInputWithToggle]}
              value={value}
              onChangeText={onChangeText}
              autoFocus
              autoCorrect={false}
              spellCheck={false}
              placeholder="Filename"
              placeholderTextColor={colors.editorMuted}
              selectionColor={colors.selection}
              returnKeyType="done"
              onSubmitEditing={() => canSave && onSave()}
            />
            {showPageNumbers ? (
              <View style={styles.toggleRow}>
                <Text style={styles.toggleLabel}>Page numbers</Text>
                <Switch
                  value={Boolean(pageNumbers)}
                  onValueChange={onTogglePageNumbers}
                  trackColor={{ false: colors.lineStrong, true: colors.accent }}
                  thumbColor={colors.surface}
                  ios_backgroundColor={colors.lineStrong}
                  accessibilityLabel="Page numbers"
                />
              </View>
            ) : null}
            <View style={styles.dialogActions}>
              <Pressable
                style={({ pressed }) => [styles.dialogBtn, styles.dialogCancelBtn, pressed && styles.dialogBtnPressed]}
                onPress={onCancel}
                accessibilityRole="button"
              >
                <Text style={styles.dialogCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.dialogBtn, styles.dialogSaveBtn, pressed && styles.dialogBtnPressed]}
                onPress={onSave}
                disabled={!canSave}
                accessibilityRole="button"
              >
                <Text style={styles.dialogSaveText}>{saveLabel}</Text>
              </Pressable>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    keyboardArea: {
      alignSelf: 'stretch',
      alignItems: 'center',
    },
    dialogBackdrop: {
      flex: 1,
      backgroundColor: c.scrim,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    dialogCard: {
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
    dialogIcon: {
      width: 56,
      height: 56,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    dialogTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: c.ink,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    dialogMessage: {
      fontSize: 14,
      lineHeight: 20,
      color: c.inkMuted,
      textAlign: 'center',
      marginBottom: spacing.lg,
    },
    dialogInput: {
      width: '100%',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 12,
      fontSize: 15,
      color: c.ink,
      marginBottom: spacing.lg,
    },
    dialogInputWithToggle: {
      marginBottom: spacing.sm,
    },
    toggleRow: {
      width: '100%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.lg,
    },
    toggleLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: c.ink,
    },
    dialogActions: {
      flexDirection: 'row',
      width: '100%',
      gap: spacing.sm,
    },
    dialogBtn: {
      flex: 1,
      alignItems: 'center',
      borderRadius: radius.md,
      paddingVertical: 12,
    },
    dialogBtnPressed: { opacity: 0.85 },
    dialogCancelBtn: {
      backgroundColor: c.surfaceMuted,
    },
    dialogCancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.ink,
    },
    dialogSaveBtn: {
      backgroundColor: c.accent,
    },
    dialogSaveText: {
      fontSize: 15,
      fontWeight: '700',
      color: c.surface,
    },
  }));
}
