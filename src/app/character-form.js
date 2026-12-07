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
import { createCharacter, getCharacter, getCharacters, updateCharacter } from '../db/characters';
import { hasActiveProPass } from '../services/proPassStorage';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;
const GENDERS = ['Male', 'Female', 'Other'];

export default function CharacterFormScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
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
  const [reloadKey, setReloadKey] = useState(0);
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
      .catch(() => {
        if (cancelled) return;
        Alert.alert('Could not load character', 'Please try again.', [
          { text: 'Cancel', style: 'cancel', onPress: () => router.back() },
          {
            text: 'Retry',
            onPress: () => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            },
          },
        ]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [db, id, editing, reloadKey]);

  const canSave = name.trim().length > 0 && !saving && !loading;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const fields = { name, gender, age, role, details, relationship };
      if (editing) {
        await updateCharacter(db, id, fields);
      } else {
        if (!(await hasActiveProPass()) && (await getCharacters(db, scriptId)).length > 0) {
          setSaving(false);
          router.push('/pro-pass');
          return;
        }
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

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  safe: {
    flex: 1,
    backgroundColor: c.background,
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
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  field: {
    marginBottom: spacing.lg,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: c.inkMuted,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: c.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    fontSize: 15,
    color: c.ink,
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
    borderColor: c.line,
    paddingVertical: 12,
    backgroundColor: c.surface,
  },
  segmentSelected: {
    backgroundColor: c.ink,
    borderColor: c.ink,
  },
  segmentText: {
    fontSize: 15,
    color: c.inkMuted,
  },
  segmentTextSelected: {
    color: c.surface,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
    color: c.ink,
  },
  saveBtn: {
    flex: 1,
    backgroundColor: c.ink,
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
    color: c.surface,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
