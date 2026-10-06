import { useEffect, useState } from 'react';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SCREENPLAY_FORMATS } from '../format/screenplayFormats';
import { ELEMENTS } from '../models/screenplay';
import { radius, spacing, shadow } from '../theme/colors';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Max height the expanded list animates to (matches the inner ScrollView).
const OPEN_HEIGHT = 240;

// Collapsible "Characters" listing on the editor screen.
// Character names reuse the screenplay Character typography (Courier Prime,
// bold, uppercase) so the list matches the editor exactly. The section grows
// and collapses with a smooth height animation instead of a sudden jump.
export function CharactersSection({ characters, expanded = false, onToggle, onRenameCharacter }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const fmt = SCREENPLAY_FORMATS[ELEMENTS.CHARACTER];
  const expandedState = expanded;
  const toggle = onToggle ?? (() => {});

  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 300,
      easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [expanded, progress]);

  const [renameTarget, setRenameTarget] = useState(null);
  const [renameText, setRenameText] = useState('');

  const openRename = (name) => {
    setRenameText(name);
    setRenameTarget(name);
  };

  const closeRename = () => setRenameTarget(null);

  const saveRename = () => {
    const name = renameText.trim();
    if (onRenameCharacter && renameTarget && name) {
      onRenameCharacter(renameTarget, name);
    }
    setRenameTarget(null);
  };

  return (
    <View style={styles.card}>
      <Pressable
        onPress={toggle}
        style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
        accessibilityRole="button"
        accessibilityLabel="Toggle characters section"
      >
        <Text style={styles.title}>Characters</Text>
        <Text style={styles.arrow}>{expandedState ? '↑' : '↓'}</Text>
      </Pressable>

      <Animated.View
        style={[
          styles.listWrap,
          {
            maxHeight: progress.interpolate({ inputRange: [0, 1], outputRange: [0, OPEN_HEIGHT] }),
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
          },
        ]}
      >
        {characters.length > 0 ? (
          <ScrollView style={styles.listScroll} contentContainerStyle={styles.list} nestedScrollEnabled>
            {characters.map((name, index) => (
              <View
                key={`${name}_${index}`}
                style={[styles.row, index > 0 && styles.rowBorder]}
              >
                <Text style={[styles.name, { fontFamily: fmt.fontFamily }]} numberOfLines={1}>
                  {name}
                </Text>
                {onRenameCharacter ? (
                  <Pressable
                    onPress={() => openRename(name)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.editBtn, pressed && styles.editBtnPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Rename character ${name}`}
                  >
                    <Ionicons name="pencil" size={15} color={colors.inkMuted} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.empty}>No characters yet…</Text>
        )}
      </Animated.View>

      <CharacterRenameDialog
        visible={renameTarget != null}
        value={renameText}
        onChangeText={setRenameText}
        onCancel={closeRename}
        onSave={saveRename}
      />
    </View>
  );
}

function CharacterRenameDialog({ visible, value, onChangeText, onCancel, onSave }) {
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
              <Ionicons name="pencil" size={24} color={colors.accent} />
            </View>
            <Text style={styles.dialogTitle}>Rename Character</Text>
            <Text style={styles.dialogMessage}>Update this character&apos;s name everywhere in the screenplay.</Text>
            <TextInput
              style={styles.dialogInput}
              value={value}
              onChangeText={onChangeText}
              autoFocus
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="Character name"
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
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    card: {
      width: '100%',
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      overflow: 'hidden',
      ...shadow.card,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    headerPressed: {
      backgroundColor: c.surfaceMuted,
    },
    title: {
      fontSize: 14,
      fontWeight: '600',
      color: c.ink,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    arrow: {
      fontSize: 18,
      lineHeight: 22,
      color: c.accent,
      fontWeight: '700',
    },
    listWrap: {
      overflow: 'hidden',
    },
    listScroll: {
      maxHeight: 240,
    },
    list: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingVertical: spacing.sm + 2,
    },
    rowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.line,
    },
    name: {
      flex: 1,
      fontSize: 12,
      color: c.editorInk,
    },
    editBtn: {
      width: 30,
      height: 30,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    editBtnPressed: { backgroundColor: c.surfacePressed },
    empty: {
      fontSize: 12,
      color: c.inkMuted,
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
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
      fontFamily: SCREENPLAY_FORMATS[ELEMENTS.CHARACTER].fontFamily,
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
