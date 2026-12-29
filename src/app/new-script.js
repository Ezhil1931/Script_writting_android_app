import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { FormatPicker } from '../components/FormatPicker';
import { KeyboardScrollView } from '../components/KeyboardScrollView';
import { createScript } from '../db/scripts';
import { formatLook } from '../format/formatTheme';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;

export default function NewScriptScreen() {
  const db = useSQLiteContext();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState('');
  const [focusedField, setFocusedField] = useState(null);
  // Two steps: 1) choose a format, 2) enter the script details.
  const [step, setStep] = useState('format');
  const [format, setFormat] = useState(null);
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const [saving, setSaving] = useState(false);
  const { width } = useWindowDimensions();
  const formWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.md * 2);

  const canCreate = title.trim().length > 0 && !saving && !!format;
  const look = format ? formatLook(colors, format) : null;
  const accentFg = look ? look.fg : colors.ink;
  const onAccentText = look ? (isDark ? colors.background : '#FFFFFF') : colors.surface;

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
        <View style={[styles.column, { width: formWidth }]}>
          {/* Two-step progress header: active uses the selected format colour,
              completed uses the app's main accent colour */}
          <View style={styles.stepper} accessibilityLabel="New script steps">
            <StepPill
              number="1"
              label="Format"
              active={step === 'format'}
              done={step === 'details'}
              accentBg={look ? look.bg : colors.surfaceMuted}
              accentFg={look ? look.fg : colors.ink}
              badgeBg={look ? look.fg : colors.ink}
              doneBg={colors.accentSoft}
              doneFg={colors.accentDeep}
              doneBadgeBg={colors.accent}
              badgeText={onAccentText}
              styles={styles}
              colors={colors}
            />
            <View
              style={[
                styles.stepConnector,
                step === 'details' && { backgroundColor: colors.accent },
              ]}
            />
            <StepPill
              number="2"
              label="Details"
              active={step === 'details'}
              done={false}
              accentBg={look ? look.bg : colors.surfaceMuted}
              accentFg={look ? look.fg : colors.ink}
              badgeBg={look ? look.fg : colors.ink}
              doneBg={colors.accentSoft}
              doneFg={colors.accentDeep}
              doneBadgeBg={colors.accent}
              badgeText={onAccentText}
              styles={styles}
              colors={colors}
            />
          </View>

          <View style={styles.card}>
            {step === 'format' ? (
              <>
                <Text style={styles.heading}>Choose a Format</Text>
                <Text style={styles.message}>
                  Pick a script format to set up your elements, layout, and exports.
                </Text>

                <FormatPicker value={format} onChange={setFormat} />

                <View style={styles.actions}>
                  <Pressable
                    style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                    onPress={() => router.back()}
                    accessibilityRole="button"
                  >
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      look && { backgroundColor: look.fg },
                      !format && styles.primaryBtnDisabled,
                      pressed && format && styles.pressed,
                    ]}
                    onPress={() => setStep('details')}
                    disabled={!format}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.primaryText, look && { color: onAccentText }]}>
                      Continue
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      size={16}
                      color={look ? onAccentText : colors.surface}
                    />
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.heading}>Script Details</Text>
                <Text style={styles.message}>
                  Give your script a title and optional details to get started.
                </Text>

                <View style={styles.field}>
                  <Text style={styles.label}>Title *</Text>
                  <TextInput
                    style={[
                      styles.input,
                      focusedField === 'title' && { borderColor: accentFg, borderWidth: 1.5 },
                    ]}
                    value={title}
                    onChangeText={setTitle}
                    onFocus={() => setFocusedField('title')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="e.g. My Movie Script"
                    placeholderTextColor={colors.inkFaint}
                    autoFocus
                    returnKeyType="next"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Description</Text>
                  <TextInput
                    style={[
                      styles.input,
                      styles.multiline,
                      focusedField === 'desc' && { borderColor: accentFg, borderWidth: 1.5 },
                    ]}
                    value={description}
                    onChangeText={setDescription}
                    onFocus={() => setFocusedField('desc')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="A short summary of the story…"
                    placeholderTextColor={colors.inkFaint}
                    multiline
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>Author (optional)</Text>
                  <TextInput
                    style={[
                      styles.input,
                      focusedField === 'author' && { borderColor: accentFg, borderWidth: 1.5 },
                    ]}
                    value={author}
                    onChangeText={setAuthor}
                    onFocus={() => setFocusedField('author')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Written by…"
                    placeholderTextColor={colors.inkFaint}
                  />
                </View>

                <View style={styles.actions}>
                  <Pressable
                    style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                    onPress={() => setStep('format')}
                    disabled={saving}
                    accessibilityRole="button"
                  >
                    <Text style={styles.cancelText}>Back</Text>
                  </Pressable>
                  <Pressable
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      look && { backgroundColor: look.fg },
                      !canCreate && styles.primaryBtnDisabled,
                      pressed && canCreate && styles.pressed,
                    ]}
                    onPress={handleCreate}
                    disabled={!canCreate}
                    accessibilityRole="button"
                  >
                    <Text style={[styles.primaryText, look && { color: onAccentText }]}>
                      {saving ? 'Creating…' : 'Create Script'}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </View>
      </KeyboardScrollView>
    </SafeAreaView>
  );
}

function StepPill({
  number,
  label,
  active,
  done,
  accentBg,
  accentFg,
  badgeBg,
  doneBg,
  doneFg,
  doneBadgeBg,
  badgeText,
  styles,
  colors,
}) {
  return (
    <View
      style={[
        styles.step,
        active && { backgroundColor: accentBg },
        done && { backgroundColor: doneBg },
      ]}
    >
      <View
        style={[
          styles.stepBadge,
          active && { backgroundColor: badgeBg },
          done && { backgroundColor: doneBadgeBg },
        ]}
      >
        {done ? (
          <Ionicons name="checkmark" size={11} color={colors.surface} />
        ) : (
          <Text
            style={[
              styles.stepNum,
              active && { color: badgeText },
            ]}
          >
            {number}
          </Text>
        )}
      </View>
      <Text
        style={[
          styles.stepLabel,
          active && { color: accentFg, fontWeight: '700' },
          done && { color: doneFg, fontWeight: '700' },
        ]}
      >
        {label}
      </Text>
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
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xl,
    alignItems: 'center',
  },
  column: {
    alignSelf: 'center',
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
  },
  stepConnector: {
    width: 28,
    height: 2,
    borderRadius: 1,
    backgroundColor: c.line,
    marginHorizontal: spacing.xs,
  },
  stepBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.lineStrong,
  },
  stepNum: {
    fontSize: 10,
    fontWeight: '800',
    color: c.surface,
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: c.inkMuted,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    padding: spacing.lg,
  },
  heading: {
    fontSize: 18,
    fontWeight: '700',
    color: c.ink,
    letterSpacing: -0.2,
  },
  message: {
    fontSize: 13,
    lineHeight: 19,
    color: c.inkMuted,
    marginTop: 4,
    marginBottom: spacing.md + 2,
  },
  field: {
    marginBottom: spacing.md,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: c.inkMuted,
    marginBottom: 6,
  },
  input: {
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    borderWidth: 1,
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
    gap: spacing.sm + 2,
    marginTop: spacing.lg,
  },
  cancelBtn: {
    flex: 1,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: c.ink,
  },
  primaryBtn: {
    flex: 1.25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: c.ink,
    borderRadius: radius.pill,
    paddingVertical: 13,
  },
  primaryBtnDisabled: {
    opacity: 0.4,
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: c.surface,
  },
  pressed: {
    opacity: 0.85,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
