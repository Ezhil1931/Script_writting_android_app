import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { radius, spacing, shadow } from '../theme/colors';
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
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));

  useEffect(() => {
    if (!visible) return;
    fade.setValue(0);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible, fade, scale]);

  const canSave = typeof value === 'string' && value.trim().length > 0;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      {/* Keeps the centred card inside the space the keyboard leaves free. */}
      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.keyboardArea}>
        <Animated.View style={[styles.dialogBackdrop, { opacity: fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
          <Animated.View style={[styles.dialogCard, { transform: [{ scale }] }]}>
            <View style={styles.dialogIcon}>
              <Ionicons name="document-text" size={24} color={colors.accent} />
            </View>
            <Text style={styles.dialogTitle}>{title}</Text>
            <Text style={styles.dialogMessage}>{message}</Text>
            <TextInput
              style={styles.dialogInput}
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
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    keyboardArea: {
      flex: 1,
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
      ...shadow.card,
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 12,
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
