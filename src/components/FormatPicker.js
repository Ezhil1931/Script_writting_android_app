import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SCRIPT_FORMAT_LIST } from '../format/scriptFormats';
import { formatLook } from '../format/formatTheme';
import { radius, spacing } from '../theme/colors';
import { useTheme } from '../theme/ThemeProvider';

// One short, plain line per format, so every card reads at a glance.
const TAGLINES = {
  film: 'Standard screenplay for movies',
  tv_multicam: 'Sitcom with acts and sets',
  av: 'Video and audio side by side',
  stage: 'Acts, scenes and stage directions',
  audio: 'Speakers, sound and music cues',
};

// Script format chooser for the New Script screen. One calm card per format:
// the format's coloured icon, its name, a short line about it, and a tick on the
// one that is picked. Same card, border and accent tokens as the rest of the app.
export function FormatPicker({ value, onChange }) {
  const { colors } = useTheme();
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {SCRIPT_FORMAT_LIST.map((f) => {
        const on = f.id === value;
        const look = formatLook(colors, f.id);
        return (
          <Pressable
            key={f.id}
            onPress={() => onChange(f.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            accessibilityLabel={f.shortLabel}
            style={({ pressed }) => [
              styles.card,
              {
                borderColor: on ? colors.accent : colors.line,
                backgroundColor: on ? colors.accentSoft : colors.surface,
              },
              pressed && styles.pressed,
            ]}
          >
            <View style={[styles.icon, { backgroundColor: look.bg }]}>
              <Ionicons name={look.icon} size={18} color={look.fg} />
            </View>
            <View style={styles.text}>
              <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                {f.shortLabel}
              </Text>
              <Text style={[styles.desc, { color: colors.inkMuted }]} numberOfLines={1}>
                {TAGLINES[f.id] ?? f.description}
              </Text>
            </View>
            <View
              style={[
                styles.check,
                on
                  ? { backgroundColor: colors.accent, borderColor: colors.accent }
                  : { backgroundColor: 'transparent', borderColor: colors.lineStrong },
              ]}
            >
              {on ? <Ionicons name="checkmark" size={12} color={colors.surface} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm, marginBottom: spacing.md },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
  },
  pressed: { opacity: 0.85 },
  icon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  title: { fontSize: 14, fontWeight: '700' },
  desc: { fontSize: 12, lineHeight: 16 },
  check: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
