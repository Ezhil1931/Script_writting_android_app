import { useEffect, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SCREENPLAY_FORMATS } from '../format/screenplayFormats';
import { ELEMENTS } from '../models/screenplay';
import { colors, radius, spacing, shadow } from '../theme/colors';

// Collapsible "Characters" listing on the editor screen.
// Character names reuse the screenplay Character typography (Courier Prime,
// bold, uppercase) so the list matches the editor exactly.
export function CharactersSection({ characters, expanded = false, onToggle, onRenameCharacter }) {
  const fmt = SCREENPLAY_FORMATS[ELEMENTS.CHARACTER];
  const expandedState = expanded;
  const toggle = onToggle ?? (() => {});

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

      {expandedState ? (
        characters.length > 0 ? (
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
        )
      ) : null}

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
            selectionColor={colors.accent}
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
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    backgroundColor: colors.surface,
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
    backgroundColor: colors.surfaceMuted,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  arrow: {
    fontSize: 18,
    lineHeight: 22,
    color: colors.accent,
    fontWeight: '700',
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
    borderTopColor: colors.line,
  },
  name: {
    flex: 1,
    fontSize: 12,
    color: colors.editorInk,
  },
  editBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editBtnPressed: { backgroundColor: colors.surfacePressed },
  empty: {
    fontSize: 12,
    color: colors.inkMuted,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  dialogBackdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.surface,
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
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
    marginBottom: spacing.sm,
  },
  dialogMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkMuted,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  dialogInput: {
    width: '100%',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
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
    backgroundColor: colors.surfaceMuted,
  },
  dialogCancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  dialogSaveBtn: {
    backgroundColor: colors.accent,
  },
  dialogSaveText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.surface,
  },
});