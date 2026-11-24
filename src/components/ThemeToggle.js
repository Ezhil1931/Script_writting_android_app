// ThemeToggle — the drawer row that switches the whole app between the light
// and dark theme. Light is the default; the choice is remembered by
// ThemeProvider. Meant to sit in the main menu (NavDrawer).
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

export function ThemeToggle() {
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useStyles();

  return (
    <Pressable
      onPress={toggleTheme}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      accessibilityRole="switch"
      accessibilityState={{ checked: isDark }}
      accessibilityLabel="Dark mode"
    >
      <View style={styles.icon}>
        <Ionicons name={isDark ? 'moon' : 'sunny-outline'} size={19} color={colors.accentDeep} />
      </View>
      <Text style={styles.label} numberOfLines={1}>
        Dark mode
      </Text>
      <View style={[styles.track, isDark && styles.trackOn]}>
        <View style={[styles.knob, isDark ? styles.knobOn : styles.knobOff]} />
      </View>
    </Pressable>
  );
}

const TRACK_WIDTH = 42;
const TRACK_HEIGHT = 24;
const KNOB_SIZE = 18;
const KNOB_INSET = 3;

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  rowPressed: { backgroundColor: c.surfaceMuted },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flex: 1, fontSize: 15, fontWeight: '600', color: c.ink },
  track: {
    width: TRACK_WIDTH,
    height: TRACK_HEIGHT,
    borderRadius: radius.pill,
    padding: KNOB_INSET,
    backgroundColor: c.lineStrong,
  },
  trackOn: { backgroundColor: c.accent },
  knob: {
    width: KNOB_SIZE,
    height: KNOB_SIZE,
    borderRadius: radius.pill,
    backgroundColor: c.surface,
  },
  knobOn: { alignSelf: 'flex-end' },
  knobOff: { alignSelf: 'flex-start' },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
