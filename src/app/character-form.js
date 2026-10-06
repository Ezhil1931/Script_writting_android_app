import { useSQLiteContext } from 'expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { AppHeader } from '../components/AppHeader';
import { KeyboardScrollView } from '../components/KeyboardScrollView';
import { createCharacter, getCharacter, updateCharacter } from '../db/characters';
import { colors, radius, spacing } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;
const GENDERS = ['Male', 'Female', 'Other'];

export default function CharacterFormScreen() {
  const db = useSQLiteContext();
  const { script: scriptId, id } = useLocalSearchParams();
  const editing = !!id;

  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [age, setAge] = useState('');
  const [role, setRole] = useState('');
  const [details, setDetails] = useState('');
  const [relationship, setRelationship] = useState('');
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const formWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.lg * 2);

  useEffect(() => {
    if (!editing) return;
    let cancelled = false;
    getCharacter(db, id)
      .then((c) => {
        if (cancelled || !c) return;
        setName(c.name);
        setGender(c.gender);
        setAge(c.age);
        setRole(c.role);
        setDetails(c.details);
        setRelationship(c.relationship);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [db, id, editing]);

  const canSave = name.trim().length > 0 && !saving && !loading;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const fields = { name, gender, age, role, details, relationship };
      if (editing) {
        await updateCharacter(db, id, fields);
      } else {
        await createCharacter(db, scriptId, fields);
      }
      router.back();
    } catch (_e) {
      setSaving(false);
      Alert.alert('Could not save character', 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader title={editing ? 'Edit Character' : 'New Character'} onBack={() => router.back()} />
      <KeyboardAvoidingView
        behavior="padding"
        style={styles.flex}
        keyboardVerticalOffset={0}
      >
        <KeyboardScrollView
          style={styles.flex}
          contentContainerStyle={[styles.form, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
        {loading ? <View style={[styles.card, { width: formWidth }]} /> : null}
        <View style={[styles.card, { width: formWidth }]}>
          <View style={styles.field}>
            <Text style={styles.label}>Name *</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="e.g. Detective Mara Voss"
              placeholderTextColor={colors.inkFaint}
              autoFocus={!editing}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Gender (optional)</Text>
            <View style={styles.segmentRow}>
              {GENDERS.map((g) => {
                const selected = gender === g;
                return (
                  <Pressable
                    key={g}
                    style={[styles.segment, selected && styles.segmentSelected]}
                    onPress={() => setGender(selected ? '' : g)}
                  >
                    <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                      {g}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Age (optional)</Text>
            <TextInput
              style={styles.input}
              value={age}
              onChangeText={setAge}
              placeholder="e.g. 34"
              placeholderTextColor={colors.inkFaint}
              keyboardType="number-pad"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Role (optional)</Text>
            <TextInput
              style={styles.input}
              value={role}
              onChangeText={setRole}
              placeholder="e.g. Lead Detective"
              placeholderTextColor={colors.inkFaint}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Details (optional)</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={details}
              onChangeText={setDetails}
              placeholder="Appearance, personality, background…"
              placeholderTextColor={colors.inkFaint}
              multiline
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Relationship (optional)</Text>
            <TextInput
              style={styles.input}
              value={relationship}
              onChangeText={setRelationship}
              placeholder="e.g. Partner to Halen"
              placeholderTextColor={colors.inkFaint}
            />
          </View>

          <View style={styles.actions}>
            <Pressable style={styles.cancelBtn} onPress={() => router.back()}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
              onPress={handleSave}
              disabled={!canSave}
            >
              <Text style={styles.saveText}>
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Character'}
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  form: {
    padding: spacing.lg,
    alignItems: 'center',
  },
  card: {
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  field: {
    marginBottom: spacing.lg,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.inkMuted,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.ink,
  },
  multiline: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  segmentRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 12,
    backgroundColor: colors.surface,
  },
  segmentSelected: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  segmentText: {
    fontSize: 15,
    color: colors.inkMuted,
  },
  segmentTextSelected: {
    color: colors.surface,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.ink,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: colors.ink,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnDisabled: {
    opacity: 0.4,
  },
  saveText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.surface,
  },
});