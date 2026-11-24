import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, BackHandler, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
import { FormatPicker } from '../components/FormatPicker';
import { KeyboardScrollView } from '../components/KeyboardScrollView';
import { createScript } from '../db/scripts';
import { formatLook } from '../format/formatTheme';
import { getScriptFormat } from '../format/scriptFormats';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;

export default function NewScriptScreen() {
  const db = useSQLiteContext();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState('');
  // Two steps, like the desktop app: 1) choose a format, 2) enter the details.
  const [step, setStep] = useState('format');
  const [format, setFormat] = useState(null);
  const { colors } = useTheme();
  const styles = useStyles();
  const [saving, setSaving] = useState(false);
  const { width } = useWindowDimensions();
  const formWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.lg * 2);

  const canCreate = title.trim().length > 0 && !saving && !!format;
  const profile = format ? getScriptFormat(format) : null;
  const look = format ? formatLook(colors, format) : null;

  // The system back button steps back from Details to Format first.
  useEffect(() => {
    if (step !== 'details') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep('format');
      return true;
    });
    return () => sub.remove();
  }, [step]);

  const handleCreate = async () => {
    if (!canCreate) return;
    setSaving(true);
    try {
      const script = await createScript(db, { title, description, author, format });
      // Close the keyboard before leaving so no screen inherits a stale
      // "keyboard open" layout.
      await KeyboardController.dismiss();
      router.replace(`/editor/${script.id}`);
    } catch (_e) {
      setSaving(false);
      Alert.alert('Could not create script', 'Please try again.');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader
        title="New Script"
        onBack={() => (step === 'details' && !saving ? setStep('format') : router.back())}
      />
      <KeyboardScrollView
        style={styles.flex}
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.card, { width: formWidth }]}>
          <View style={styles.steps} accessibilityLabel="New script steps">
            <StepPill number="1" label="Format" active={step === 'format'} done={step === 'details'} />
            <StepPill number="2" label="Details" active={step === 'details'} done={false} />
          </View>

          {step === 'format' ? (
            <>
              <Text style={styles.heading}>Choose a Format</Text>
              <Text style={styles.message}>
                Every format has its own elements, editor layout and exports. Pick one to continue.
              </Text>

              <FormatPicker value={format} onChange={setFormat} />

              <View style={styles.actions}>
                <Pressable style={styles.cancelBtn} onPress={() => router.back()}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.createBtn, !format && styles.createBtnDisabled]}
                  onPress={() => setStep('details')}
                  disabled={!format}
                >
                  <Text style={styles.createText}>Continue</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <View style={styles.detailsHead}>
                <View style={styles.detailsHeadText}>
                  <Text style={styles.heading}>Script Details</Text>
                  <Text style={styles.message}>
                    Add a title and optional details for your {profile?.label} script.
                  </Text>
                </View>
                <Pressable
                  style={styles.changeBtn}
                  onPress={() => setStep('format')}
                  disabled={saving}
                  accessibilityLabel="Choose a different writing format"
                >
                  <View style={[styles.changePill, { backgroundColor: look?.bg }]}>
                    <Text style={[styles.changePillText, { color: look?.fg }]} numberOfLines={1}>
                      {profile?.shortLabel}
                    </Text>
                  </View>
                  <Text style={styles.changeText}>Change</Text>
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Title *</Text>
                <TextInput
                  style={styles.input}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="e.g. My Movie Script"
                  placeholderTextColor={colors.inkFaint}
                  autoFocus
                  returnKeyType="next"
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Description</Text>
                <TextInput
                  style={[styles.input, styles.multiline]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="A short summary of the story…"
                  placeholderTextColor={colors.inkFaint}
                  multiline
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Author (optional)</Text>
                <TextInput
                  style={styles.input}
                  value={author}
                  onChangeText={setAuthor}
                  placeholder="Written by…"
                  placeholderTextColor={colors.inkFaint}
                />
              </View>

              <View style={styles.actions}>
                <Pressable style={styles.cancelBtn} onPress={() => setStep('format')} disabled={saving}>
                  <Text style={styles.cancelText}>Back</Text>
                </Pressable>
                <Pressable
                  style={[styles.createBtn, !canCreate && styles.createBtnDisabled]}
                  onPress={handleCreate}
                  disabled={!canCreate}
                >
                  <Text style={styles.createText}>{saving ? 'Creating…' : 'Create Script'}</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      </KeyboardScrollView>
    </SafeAreaView>
  );
}

// "1 Format  2 Details" progress pills at the top of the card.
function StepPill({ number, label, active, done }) {
  const styles = useStyles();
  return (
    <View style={[styles.step, active && styles.stepActive]}>
      <Text style={[styles.stepNum, active && styles.stepNumActive, done && styles.stepNumDone]}>
        {number}
      </Text>
      <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{label}</Text>
    </View>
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
  steps: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  stepActive: {
    backgroundColor: c.accentSoft,
  },
  stepNum: {
    fontSize: 12,
    fontWeight: '800',
    color: c.inkFaint,
  },
  stepNumActive: {
    color: c.accentDeep,
  },
  stepNumDone: {
    color: c.success,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: c.inkMuted,
  },
  stepLabelActive: {
    color: c.accentDeep,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: c.ink,
  },
  message: {
    fontSize: 13,
    color: c.inkMuted,
    marginTop: 4,
    marginBottom: spacing.lg,
  },
  detailsHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  detailsHeadText: {
    flex: 1,
  },
  changeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  changePill: {
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  changePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  changeText: {
    fontSize: 12,
    fontWeight: '600',
    color: c.ink,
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
  createBtn: {
    flex: 1,
    backgroundColor: c.ink,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  createBtnDisabled: {
    opacity: 0.4,
  },
  createText: {
    fontSize: 15,
    fontWeight: '700',
    color: c.surface,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
