import { useSQLiteContext } from 'expo-sqlite';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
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
  const formWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.lg * 2);

  // Keyboard handling. The form must stay fully visible while typing: the page
  // must not disappear behind the keyboard, and the field being typed into has to
  // ride up above it.
  //
  // iOS is covered by the KeyboardAvoidingView below. Android is not: under edge
  // to edge (Android 15+) the window no longer resizes for the keyboard, so the
  // form keeps its full height and simply ends up underneath the IME. So the real
  // overlap is measured — the form area's bottom edge against the keyboard's top
  // edge, both in window coordinates — and padded, which is the same approach the
  // editor screen already uses. Where the OS does resize the window the measured
  // overlap is ~0 and nothing is added, so both cases are handled by the same
  // measurement with no special casing.
  const [kbHeight, setKbHeight] = useState(0);
  const [focusedField, setFocusedField] = useState(null);
  const kbTopRef = useRef(0);
  const formAreaRef = useRef(null);
  const scrollRef = useRef(null);
  const fieldYs = useRef({});
  const fieldHs = useRef({});
  const viewportHRef = useRef(0);
  const contentHRef = useRef(0);
  const scrollYRef = useRef(0);

  const measureFormPad = useCallback(() => {
    const node = formAreaRef.current;
    const kbTop = kbTopRef.current;
    if (!kbTop || !node || typeof node.measureInWindow !== 'function') {
      if (!kbTop) setKbHeight(0);
      return;
    }
    node.measureInWindow((_x, y, _w, h) => {
      // Only measure while the keyboard is up, ignoring the window growing back
      // while the keyboard is being dismissed.
      if (kbTopRef.current > 0) {
        setKbHeight(Math.max(0, Math.round(y + h - kbTopRef.current)));
      }
    });
  }, []);

  useEffect(() => {
    const show = (e) => {
      // iOS never resizes the window for the keyboard and is handled by the
      // KeyboardAvoidingView, so no manual padding is applied there.
      if (Platform.OS === 'ios') return;
      const ec = e?.endCoordinates;
      kbTopRef.current = ec?.screenY ?? ec?.height ?? 0;
      measureFormPad();
    };
    const hide = () => {
      kbTopRef.current = 0;
      setKbHeight(0);
    };
    const subs = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidHide', hide),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [measureFormPad]);

  // Scrolls by the smallest amount that keeps the field being typed into clear of
  // the keyboard, so the form is never hidden behind it while typing. Small
  // corrections animate so the form follows the caret; large ones snap, so it
  // never visibly travels away and back.
  //
  // The field is framed a little higher than strictly necessary: it leaves
  // breathing room above the keyboard so the line being typed, its label and the
  // fields below it all stay readable instead of sitting right on the key edge.
  const keepFieldVisible = useCallback((field) => {
    if (!field) return;
    const y = fieldYs.current[field];
    const vh = viewportHRef.current;
    const sy = scrollYRef.current;
    if (y == null || !(vh > 0)) return;
    const TOP_MARGIN = spacing.xl;
    const BOTTOM_GAP = 72;
    const h = fieldHs.current[field] ?? 48;
    let target = null;
    if (y < sy) {
      target = Math.max(0, y - TOP_MARGIN);
    } else if (y + h > sy + vh) {
      target = Math.max(0, y + h + BOTTOM_GAP - vh);
    }
    if (target == null || Math.abs(target - sy) < 4) return;
    const maxScroll = Math.max(0, contentHRef.current - vh);
    scrollRef.current?.scrollTo({ y: Math.min(target, maxScroll), animated: Math.abs(target - sy) < vh });
  }, []);

  // Re-frame the field being typed into whenever the keyboard changes how much
  // room is left for typing.
  useEffect(() => {
    if (kbHeight <= 0) return;
    const t = setTimeout(() => keepFieldVisible(focusedField), 120);
    return () => clearTimeout(t);
  }, [kbHeight, focusedField, keepFieldVisible]);

  const handleFieldLayout = useCallback(
    (field) => (e) => {
      fieldYs.current[field] = e.nativeEvent.layout.y;
      fieldHs.current[field] = e.nativeEvent.layout.height;
    },
    []
  );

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
      {/*
        The padded wrapper is the element that gets measured against the keyboard.
        On iOS kbHeight stays 0 and the KeyboardAvoidingView does the work; on
        Android the measured overlap is added here so the form is never left
        underneath the keyboard.
      */}
      <View ref={formAreaRef} style={[styles.flex, { paddingBottom: kbHeight }]} onLayout={measureFormPad}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.form}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            scrollEventThrottle={16}
            onLayout={(e) => {
              viewportHRef.current = e.nativeEvent.layout.height;
            }}
            onContentSizeChange={(_w, h) => {
              contentHRef.current = h;
            }}
            onScroll={(e) => {
              scrollYRef.current = e.nativeEvent.contentOffset.y;
            }}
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
                onFocus={() => setFocusedField('name')}
                onLayout={handleFieldLayout('name')}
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
                onFocus={() => setFocusedField('age')}
                onLayout={handleFieldLayout('age')}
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
                onFocus={() => setFocusedField('role')}
                onLayout={handleFieldLayout('role')}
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
                onFocus={() => setFocusedField('details')}
                onLayout={handleFieldLayout('details')}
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
                onFocus={() => setFocusedField('relationship')}
                onLayout={handleFieldLayout('relationship')}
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
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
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
