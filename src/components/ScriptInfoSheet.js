import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardAvoidingView, useKeyboardState, useWindowDimensions } from 'react-native-keyboard-controller';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Script information popup (title, description, author). Same centred modal and
// keyboard behavior as the filename dialog: the card settles just above the
// keyboard (a small gap) and is capped to that space, so it never reaches the
// top of the screen and all three fields stay visible; long content scrolls.
export function ScriptInfoSheet({ visible, title, description, author, onChangeTitle, onChangeDescription, onChangeAuthor, onCancel, onSave }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { height: screenHeight } = useWindowDimensions();
  const keyboardHeight = useKeyboardState((state) => state.height);
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [mounted, setMounted] = useState(false);
  const [dialogH, setDialogH] = useState(0);
  // Description grows with its lines, up to a cap, then scrolls on its own.
  const [descHeight, setDescHeight] = useState(72);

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
  // `dialogH` is measured in the same space as the card, so the card is kept
  // inside the area above the keyboard and never touches the top of the screen.
  const cardMaxHeight = Math.max(260, (dialogH || screenHeight) - keyboardHeight - spacing.lg * 2);

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent navigationBarTranslucent>
      {/* Full-screen scrim: direct child of the Modal so it always fills the
          entire screen (including the status-bar area), no matter the keyboard. */}
      <Animated.View
        style={[styles.backdrop, { opacity: fade }]}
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
          <Animated.View style={[styles.card, { maxHeight: cardMaxHeight, transform: [{ scale }] }]}>
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.header}>
                <View style={styles.headerIcon}>
                  <Ionicons name="create-outline" size={16} color={colors.accent} />
                </View>
                <View style={styles.headerText}>
                  <Text style={styles.headerTitle}>Script information</Text>
                  <Text style={styles.headerMessage} numberOfLines={1}>Edit your script details</Text>
                </View>
              </View>
              <Text style={styles.label}>Title *</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={onChangeTitle}
                autoCorrect={false}
                placeholder="Title"
                placeholderTextColor={colors.editorMuted}
                selectionColor={colors.selection}
              />
              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.inputMultiline, { height: descHeight }]}
                value={description}
                onChangeText={onChangeDescription}
                multiline
                scrollEnabled={descHeight >= 120}
                onContentSizeChange={(e) => {
                  const next = Math.min(120, Math.max(72, Math.ceil(e.nativeEvent.contentSize.height) + 24));
                  setDescHeight(next);
                }}
                placeholder="Script description…"
                placeholderTextColor={colors.editorMuted}
                selectionColor={colors.selection}
              />
              <Text style={styles.label}>Author (optional)</Text>
              <TextInput
                style={styles.input}
                value={author}
                onChangeText={onChangeAuthor}
                autoCorrect={false}
                placeholder="Written by…"
                placeholderTextColor={colors.editorMuted}
                selectionColor={colors.selection}
                returnKeyType="done"
                onSubmitEditing={() => canSave && onSave()}
              />
            </ScrollView>
            <View style={styles.actions}>
              <Pressable
                style={({ pressed }) => [styles.btn, styles.cancelBtn, pressed && styles.btnPressed]}
                onPress={onCancel}
                accessibilityRole="button"
              >
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.btn, styles.saveBtn, pressed && styles.btnPressed]}
                onPress={onSave}
                disabled={!canSave}
                accessibilityRole="button"
              >
                <Text style={styles.saveText}>Save</Text>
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
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
    },
    scroll: {
      flexShrink: 1,
    },
    scrollContent: {
      width: '100%',
      alignItems: 'center',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      width: '100%',
      marginBottom: spacing.sm,
    },
    headerIcon: {
      width: 28,
      height: 28,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerText: {
      flex: 1,
    },
    headerTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: c.ink,
    },
    headerMessage: {
      fontSize: 11,
      color: c.inkMuted,
      marginTop: 1,
    },
    label: {
      alignSelf: 'flex-start',
      width: '100%',
      fontSize: 12,
      fontWeight: '600',
      color: c.inkMuted,
      marginBottom: 6,
    },
    input: {
      width: '100%',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 12,
      fontSize: 15,
      color: c.ink,
      marginBottom: spacing.md,
    },
    inputMultiline: {
      minHeight: 72,
      textAlignVertical: 'top',
    },
    actions: {
      flexDirection: 'row',
      width: '100%',
      gap: spacing.sm,
      paddingTop: spacing.sm,
    },
    btn: {
      flex: 1,
      alignItems: 'center',
      borderRadius: radius.md,
      paddingVertical: 12,
    },
    btnPressed: { opacity: 0.85 },
    cancelBtn: {
      backgroundColor: c.surfaceMuted,
    },
    cancelText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.ink,
    },
    saveBtn: {
      backgroundColor: c.accent,
    },
    saveText: {
      fontSize: 15,
      fontWeight: '700',
      color: c.surface,
    },
  }));
}
