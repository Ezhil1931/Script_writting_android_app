import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, radius, spacing } from '../theme/colors';

export function ScriptInfoSheet({ visible, title, description, author, onChangeTitle, onChangeDescription, onChangeAuthor, onCancel, onSave }) {
  if (!visible) return null;
  return (
    <View style={styles.overlay}>
      <View style={styles.sheet}>
        <Text style={styles.title}>Script information</Text>
        <ScrollView keyboardShouldPersistTaps="handled">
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
        </ScrollView>
        <View style={styles.actions}>
          <Pressable style={styles.cancelBtn} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable style={styles.saveBtn} onPress={onSave}>
            <Text style={styles.saveText}>Save</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.scrim,
    justifyContent: 'center',
    padding: spacing.lg,
    zIndex: 10,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    maxHeight: '80%',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.ink,
    marginBottom: spacing.md,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.inkMuted,
    marginTop: spacing.md,
    marginBottom: 6,
  },
  input: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.ink,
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
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  saveBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveText: { fontSize: 15, fontWeight: '700', color: colors.surface },
});