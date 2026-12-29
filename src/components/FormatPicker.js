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

// Script format chooser for the New Script screen. Each selected card uses its
// own format colour (soft tint + matching border and check) instead of a fixed
// red accent, so every format feels distinct and cohesive across both steps.
export function FormatPicker({ value, onChange }) {
  const { colors, isDark } = useTheme();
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
                borderColor: on ? look.fg : colors.line,
                backgroundColor: on ? look.bg : colors.surface,
              },
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.icon,
                { backgroundColor: on ? colors.surface : look.bg },
              ]}
            >
              <Ionicons name={look.icon} size={18} color={look.fg} />
            </View>
            <View style={styles.text}>
              <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>
                {f.shortLabel}
              </Text>
              <Text
                style={[styles.desc, { color: on ? colors.inkMuted : colors.inkMuted }]}
                numberOfLines={1}
              >
                {TAGLINES[f.id] ?? f.description}
              </Text>
            </View>
            <View
              style={[
                styles.check,
                on
                  ? { backgroundColor: look.fg, borderColor: look.fg }
                  : { backgroundColor: 'transparent', borderColor: colors.lineStrong },
              ]}
            >
              {on ? (
                <Ionicons
                  name="checkmark"
                  size={13}
                  color={isDark ? colors.background : '#FFFFFF'}
                />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
  },
  pressed: { opacity: 0.85 },
  icon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 1 },
  title: { fontSize: 14, fontWeight: '700' },
  desc: { fontSize: 12, lineHeight: 16 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
