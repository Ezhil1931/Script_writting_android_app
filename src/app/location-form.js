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
import { createLocation, getLocation, updateLocation } from '../db/locations';
import { colors, radius, spacing } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;
const INT_EXT = ['', 'INT.', 'EXT.', 'INT./EXT.'];
const DAY_NIGHT = ['', 'DAY', 'NIGHT', 'DAWN', 'DUSK', 'CONTINUOUS'];

export default function LocationFormScreen() {
  const db = useSQLiteContext();
  const { script: scriptId, id } = useLocalSearchParams();
  const editing = !!id;

  const [name, setName] = useState('');
  const [note, setNote] = useState('');
  const [intExt, setIntExt] = useState('');
  const [dayNight, setDayNight] = useState('');
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const formWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.lg * 2);

  useEffect(() => {
    if (!editing) return;
    let cancelled = false;
    getLocation(db, id)
      .then((loc) => {
        if (cancelled || !loc) return;
        setName(loc.name);
        setNote(loc.note);
        setIntExt(loc.intExt);
        setDayNight(loc.dayNight);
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
      const fields = { name, note, intExt, dayNight };
      if (editing) {
        await updateLocation(db, id, fields);
      } else {
        await createLocation(db, scriptId, fields);
      }
      router.back();
    } catch (_e) {
      setSaving(false);
      Alert.alert('Could not save location', 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader title={editing ? 'Edit Location' : 'Add Location'} onBack={() => router.back()} />
      <KeyboardAvoidingView behavior="padding" style={styles.flex} keyboardVerticalOffset={0}>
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
                placeholder="e.g. Coffee Shop"
                placeholderTextColor={colors.inkFaint}
                autoFocus={!editing}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>INT. / EXT.</Text>
              <View style={styles.segmentRow}>
                {INT_EXT.map((v) => {
                  const selected = intExt === v;
                  return (
                    <Pressable
                      key={v || 'none'}
                      style={[styles.segment, selected && styles.segmentSelected]}
                      onPress={() => setIntExt(selected && v !== '' ? '' : v)}
                    >
                      <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                        {v || 'None'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Time of Day</Text>
              <View style={styles.segmentRow}>
                {DAY_NIGHT.map((v) => {
                  const selected = dayNight === v;
                  return (
                    <Pressable
                      key={v || 'none'}
                      style={[styles.segment, selected && styles.segmentSelected]}
                      onPress={() => setDayNight(selected && v !== '' ? '' : v)}
                    >
                      <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>
                        {v || 'None'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Note (optional)</Text>
              <TextInput
                style={[styles.input, styles.multiline]}
                value={note}
                onChangeText={setNote}
                placeholder="Short description…"
                placeholderTextColor={colors.inkFaint}
                multiline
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
                  {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Location'}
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
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  segment: {
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
  },
  segmentSelected: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  segmentText: {
    fontSize: 14,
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
