import { useEffect, useState } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import { KeyboardScrollView } from './KeyboardScrollView';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Bottom sheet for editing a script's information (title, description,
// author). Slides up from the bottom like the export sheet so it never sits
// awkwardly inside the page layout.
export function ScriptInfoSheet({ visible, title, description, author, onChangeTitle, onChangeDescription, onChangeAuthor, onCancel, onSave }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [mounted, setMounted] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(320));
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardState((state) => state.height);
  // Android resizes the modal window with the keyboard, so the sheet already
  // rides above it. Adding our own padding there fights that resize and makes
  // the sheet jump up then snap back. iOS does not resize the modal, so the
  // sheet has to be pushed up by hand.
  const kbFill = Platform.OS === 'ios' ? keyboardHeight : 0;

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      opacity.stopAnimation();
      translateY.stopAnimation();
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 240, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, opacity, translateY]);

  useEffect(() => {
    if (visible || !mounted) return;
    const raf = requestAnimationFrame(() => {
      opacity.stopAnimation();
      translateY.stopAnimation();
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 320, duration: 180, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, translateY]);

  if (!visible && !mounted) return null;

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <Animated.View style={[styles.sheetAnchor, { opacity, paddingBottom: kbFill }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <Animated.View
          style={[
            styles.sheet,
            { transform: [{ translateY }], maxHeight: Math.min(height * 0.85, height - kbFill - insets.top - 8) },
          ]}
        >
          <View style={styles.header}>
            <Text style={styles.title}>Script information</Text>
            <Pressable onPress={onCancel} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>
          <KeyboardScrollView
            enabled={false}
            style={styles.formScroll}
            contentContainerStyle={styles.formContent}
            keyboardShouldPersistTaps="handled"
            bounces={false}
          >
            <TextInput
              style={[styles.input, styles.spacer]}
              value={title}
              onChangeText={onChangeTitle}
              placeholder="Title *"
              placeholderTextColor={colors.inkFaint}
            />
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.multiline, styles.spacer]}
              value={description}
              onChangeText={onChangeDescription}
              placeholder="Script description…"
              placeholderTextColor={colors.inkFaint}
              multiline
              numberOfLines={3}
            />
            <Text style={styles.label}>Author (optional)</Text>
            <TextInput style={styles.input} value={author} onChangeText={onChangeAuthor} placeholder="Written by…" placeholderTextColor={colors.inkFaint} />
          </KeyboardScrollView>

          <View style={styles.actions}>
            <Pressable style={styles.cancelBtn} onPress={onCancel}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable style={styles.saveBtn} onPress={onSave}>
              <Text style={styles.saveText}>Save</Text>
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

function useStyles() {
  const insets = useSafeAreaInsets();
  return useThemedStyles((c) => ({
    sheetAnchor: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim },
    formScroll: { flexShrink: 1 },
    formContent: { flexGrow: 1, paddingBottom: spacing.sm },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      paddingTop: spacing.lg,
      paddingHorizontal: spacing.lg,
      paddingBottom: Math.max(insets.bottom, spacing.md),
      width: '100%',
      alignSelf: 'flex-end',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: c.ink,
    },
    closeBtn: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    label: {
      fontSize: 12,
      fontWeight: '600',
      color: c.inkMuted,
      marginTop: spacing.md,
      marginBottom: 6,
    },
    spacer: {
      marginTop: spacing.md,
    },
    input: {
      backgroundColor: c.background,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
      fontSize: 15,
      color: c.ink,
    },
    multiline: {
      minHeight: 80,
      textAlignVertical: 'top',
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.md,
      marginTop: spacing.lg,
    },
    cancelBtn: {
      flex: 1,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.pill,
      paddingVertical: 12,
      alignItems: 'center',
    },
    cancelText: { fontSize: 15, fontWeight: '600', color: c.ink },
    saveBtn: {
      flex: 1,
      backgroundColor: c.ink,
      borderRadius: radius.pill,
      paddingVertical: 12,
      alignItems: 'center',
    },
    saveText: { fontSize: 15, fontWeight: '700', color: c.surface },
  }));
}