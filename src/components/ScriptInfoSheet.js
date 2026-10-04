import { useEffect, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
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

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      opacity.setValue(0);
      translateY.setValue(320);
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
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 320, duration: 150, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, translateY]);

  if (!mounted) return null;

  const maxHeight = Math.min(height * 0.8, 620);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onCancel} statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Animated.View style={[styles.backdrop, { opacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheet,
            { opacity, transform: [{ translateY }], maxHeight, paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          <View style={styles.header}>
            <Text style={styles.title}>Script information</Text>
            <Pressable onPress={onCancel} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <KeyboardScrollView keyboardShouldPersistTaps="handled" bounces={false}>
            <Text style={styles.label}>Title *</Text>
            <TextInput style={styles.input} value={title} onChangeText={onChangeTitle} placeholder="Script title" placeholderTextColor={colors.inkFaint} />
            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={description}
              onChangeText={onChangeDescription}
              placeholder="Short description…"
              placeholderTextColor={colors.inkFaint}
              multiline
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
      </KeyboardAvoidingView>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    flex: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: c.scrim },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      paddingTop: spacing.lg,
      paddingHorizontal: spacing.lg,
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