import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, useWindowDimensions } from 'react-native-keyboard-controller';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Script information popup (title, description, author). Mirrors the filename
// dialog exactly (center modal, fade + scale animation, icon, captioned inputs,
// Cancel/Save buttons) so its keyboard behavior matches that proven dialog: the
// card rests just above the keyboard instead of being pushed to the top.
export function ScriptInfoSheet({ visible, title, description, author, onChangeTitle, onChangeDescription, onChangeAuthor, onCancel, onSave }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [mounted, setMounted] = useState(false);
  // Same measuring trick as FilenameDialog: the dialog never resizes with the
  // keyboard, so the KAV derives its offset from the dialog's own height, which
  // is always in the same coordinate space as the card. This keeps the card
  // stopped just above the keyboard no matter what the main window reports.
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

  const canSave = typeof title === 'string' && title.trim().length > 0;

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      {/* Full-screen scrim: direct child of the Modal so it always fills the
          entire screen (including the status-bar area), no matter the keyboard. */}
      <Animated.View
        style={[styles.dialogBackdrop, { opacity: fade }]}
        onLayout={(e) => setDialogH(e.nativeEvent.layout.height)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <KeyboardAvoidingView
          behavior="padding"
          automaticOffset
          keyboardVerticalOffset={dialogH > 0 ? screenHeight - dialogH + spacing.sm : 0}
          pointerEvents="box-none"
          style={styles.keyboardArea}
        >
          <Animated.View style={[styles.dialogCard, { transform: [{ scale }] }]}>
            <View style={styles.dialogIcon}>
              <Ionicons name="create-outline" size={24} color={colors.accent} />
            </View>
            <Text style={styles.dialogTitle}>Script information</Text>
            <Text style={styles.dialogMessage}>Edit the title, description and author for this script.</Text>
            <Text style={styles.dialogLabel}>Title *</Text>
            <TextInput
              style={styles.dialogInput}
              value={title}
              onChangeText={onChangeTitle}
              autoCorrect={false}
              placeholder="Title"
              placeholderTextColor={colors.editorMuted}
              selectionColor={colors.selection}
            />
            <Text style={styles.dialogLabel}>Description</Text>
            <TextInput
              style={[styles.dialogInput, styles.dialogInputMultiline]}
              value={description}
              onChangeText={onChangeDescription}
              multiline
              placeholder="Script description…"
              placeholderTextColor={colors.editorMuted}
              selectionColor={colors.selection}
            />
            <Text style={styles.dialogLabel}>Author (optional)</Text>
            <TextInput
              style={styles.dialogInput}
              value={author}
              onChangeText={onChangeAuthor}
              autoCorrect={false}
              placeholder="Written by…"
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
                <Text style={styles.dialogSaveText}>Save</Text>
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
    dialogLabel: {
      alignSelf: 'flex-start',
      fontSize: 12,
      fontWeight: '600',
      color: c.inkMuted,
      marginBottom: 6,
    },
    dialogInput: {
      width: '100%',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 12,
      fontSize: 15,
      color: c.ink,
      marginBottom: spacing.md,
    },
    dialogInputMultiline: {
      minHeight: 72,
      textAlignVertical: 'top',
    },
    dialogActions: {
      flexDirection: 'row',
      width: '100%',
      gap: spacing.sm,
      marginTop: spacing.sm,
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
