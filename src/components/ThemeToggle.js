// ThemeToggle — the single chip that switches the whole app between the light
// and dark theme. Two states only; there is no system/auto option once the user
// has picked one, and the choice is remembered by ThemeProvider.
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

export function ThemeToggle() {
  const { colors, isDark, toggleTheme } = useTheme();
  const styles = useStyles();

  return (
    <Pressable
      onPress={toggleTheme}
      style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
      accessibilityRole="switch"
      accessibilityState={{ checked: isDark }}
      accessibilityLabel="Dark mode"
      hitSlop={6}
    >
      <Ionicons
        name={isDark ? 'moon' : 'sunny-outline'}
        size={15}
        color={isDark ? colors.accentDeep : colors.inkMuted}
      />
      <Text style={styles.label} numberOfLines={1}>
        {isDark ? 'Dark' : 'Light'}
      </Text>
      <View style={styles.track}>
        <View style={[styles.knob, isDark ? styles.knobOn : styles.knobOff]} />
      </View>
    </Pressable>
  );
}

const TRACK_WIDTH = 34;
const TRACK_HEIGHT = 20;
const KNOB_SIZE = 14;
const KNOB_INSET = 3;

function useStyles() {
  return useThemedStyles((c) => ({
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingRight: 6,
      paddingVertical: 5,
      paddingLeft: 5,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
    },
    chipPressed: { backgroundColor: c.surfacePressed },
    label: {
      fontSize: 13,
      fontWeight: '600',
      color: c.ink,
    },
    track: {
      width: TRACK_WIDTH,
      height: TRACK_HEIGHT,
      borderRadius: radius.pill,
      padding: KNOB_INSET,
      backgroundColor: c.lineStrong,
    },
    knob: {
      width: KNOB_SIZE,
      height: KNOB_SIZE,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
    },
    knobOn: { alignSelf: 'flex-end', backgroundColor: c.accent },
    knobOff: { alignSelf: 'flex-start' },
  }));
}
