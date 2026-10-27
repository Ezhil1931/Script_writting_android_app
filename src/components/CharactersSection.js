import { useCallback, useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SCREENPLAY_FORMATS, getFormat } from '../format/screenplayFormats';
import { ELEMENTS } from '../models/screenplay';
import { radius, spacing } from '../theme/colors';
import { KeyboardAvoidingView, useWindowDimensions } from 'react-native-keyboard-controller';
import Reanimated from 'react-native-reanimated';
import { formatLook } from '../format/formatTheme';
import { useCollapseStyle } from './useCollapse';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Max height the expanded list animates to (matches the inner ScrollView).
const OPEN_HEIGHT = 240;

// Collapsible "Characters" listing on the editor screen.
// Character names reuse the screenplay Character typography (Courier Prime,
// bold, uppercase) so the list matches the editor exactly. The section grows
// and collapses with a smooth height animation instead of a sudden jump.
export function CharactersSection({
  characters,
  title = 'Characters',
  formatId = 'film',
  collapseSignal = 0,
  onRenameCharacter,
  onPopupOpenChange,
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const fmt = getFormat(ELEMENTS.CHARACTER, formatId);
  const look = formatLook(colors, formatId);
  // Audio scripts call them speakers.
  const noun = title === 'Characters' ? 'character' : title.replace(/s$/, '').toLowerCase();
  // Open/closed lives here, not in the editor, so toggling never re-renders
  // the whole script. The editor bumps `collapseSignal` to close it on typing.
  const [expanded, setExpanded] = useState(false);
  const expandedState = expanded;
  const toggle = useCallback(() => setExpanded((v) => !v), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (collapseSignal > 0) setExpanded(false);
  }, [collapseSignal]);
  const bodyStyle = useCollapseStyle(expanded, OPEN_HEIGHT);

  const [renameTarget, setRenameTarget] = useState(null);
  const [renameText, setRenameText] = useState('');

  const openRename = (name) => {
    setRenameText(name);
    setRenameTarget(name);
  };

  const closeRename = () => setRenameTarget(null);

  // Let the editor know this rename dialog owns the keyboard, so it keeps the
  // Script Elements toolbar at the bottom (not lifted) while the dialog is open.
  useEffect(() => {
    onPopupOpenChange?.(renameTarget != null);
  }, [renameTarget, onPopupOpenChange]);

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
        accessibilityLabel={`Toggle ${title.toLowerCase()} section`}
      >
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.arrow}>{expandedState ? '↑' : '↓'}</Text>
      </Pressable>

      <Reanimated.View style={[styles.listWrap, bodyStyle]}>
        {characters.length > 0 ? (
          <ScrollView style={styles.listScroll} contentContainerStyle={styles.list} nestedScrollEnabled>
            {characters.map((name, index) => (
              <View
                key={`${name}_${index}`}
                style={[styles.row, index > 0 && styles.rowBorder]}
              >
                <View style={[styles.avatar, { backgroundColor: look.bg }]}>
                  <Text style={[styles.avatarText, { color: look.fg }]}>
                    {String(name).trim().charAt(0).toUpperCase() || '?'}
                  </Text>
                </View>
                <Text style={[styles.name, { fontFamily: fmt.fontFamily }]} numberOfLines={1}>
                  {name}
                </Text>
                {onRenameCharacter ? (
                  <Pressable
                    onPress={() => openRename(name)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.editBtn, pressed && styles.editBtnPressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Rename ${noun} ${name}`}
                  >
                    <Ionicons name="pencil" size={15} color={colors.inkMuted} />
                  </Pressable>
                ) : null}
              </View>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.empty}>No {title.toLowerCase()} yet…</Text>
        )}
      </Reanimated.View>

      <CharacterRenameDialog
        visible={renameTarget != null}
        value={renameText}
        onChangeText={setRenameText}
        onCancel={closeRename}
        onSave={saveRename}
        noun={noun}
      />
    </View>
  );
}

function CharacterRenameDialog({ visible, value, onChangeText, onCancel, onSave, noun = 'character' }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [mounted, setMounted] = useState(false);
  // Measured scrim height keeps the keyboard offset in the same coordinate
  // space as the card, so it settles just above the keyboard instead of being
  // pushed toward the top of the screen.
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
      {/* Full-screen scrim: a direct child of the Modal so it always fills the
          screen. The keyboard only moves the card, never shrinks the scrim. */}
      <Animated.View
        style={[styles.dialogBackdrop, { opacity: fade }]}
        onLayout={(e) => setDialogH(e.nativeEvent.layout.height)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        {/* Sits inside the scrim so only the card is lifted, stopping just above
            the keyboard, instead of the whole scrim being pushed toward the top
            (same approach as the Filename / export-name dialog). */}
        <KeyboardAvoidingView
          behavior="padding"
          automaticOffset
          keyboardVerticalOffset={dialogH > 0 ? screenHeight - dialogH + spacing.sm : 0}
          pointerEvents="box-none"
          style={styles.keyboardArea}
        >
          <Animated.View style={[styles.dialogCard, { transform: [{ scale }] }]}>
            <View style={styles.dialogIcon}>
              <Ionicons name="pencil" size={24} color={colors.accent} />
            </View>
            <Text style={styles.dialogTitle}>Rename {noun.charAt(0).toUpperCase() + noun.slice(1)}</Text>
            <Text style={styles.dialogMessage}>Update this {noun}&apos;s name everywhere in the {noun === 'character' ? 'screenplay' : 'script'}.</Text>
            <TextInput
              style={styles.dialogInput}
              value={value}
              onChangeText={onChangeText}
              autoFocus
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder={`${noun.charAt(0).toUpperCase() + noun.slice(1)} name`}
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
    card: {
      width: '100%',
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: c.line,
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
    avatar: {
      width: 26,
      height: 26,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarText: { fontSize: 12, fontWeight: '800' },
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
