// PropStatusPill — tappable availability badge for a prop.
// Tapping it cycles Ready -> Not Ready -> Not Available (see nextPropStatus).
import { Pressable, Text } from 'react-native';
import { normalizePropStatus, propStatusLabel } from '../models/props';
import { radius } from '../theme/colors';
import { useThemedStyles } from '../theme/ThemeProvider';

export function PropStatusPill({ status, onPress, accessibilityLabel }) {
  const key = normalizePropStatus(status);
  const label = propStatusLabel(key);
  const styles = useStyles();
  const tone = styles.tone[key];
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.pill, { backgroundColor: tone.bg }, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ? `${accessibilityLabel}: ${label}` : label}
      accessibilityHint="Tap to change to the next status"
    >
      <Text style={[styles.text, { color: tone.fg }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
      tone: {
        ready: { bg: c.successSoft, fg: c.success },
        not_ready: { bg: c.accentSoft, fg: c.accentDeep },
        not_available: { bg: c.surfaceMuted, fg: c.inkMuted },
      },
      pill: {
        borderRadius: radius.pill,
        paddingHorizontal: 8,
        paddingVertical: 3,
        maxWidth: 110,
      },
      pressed: { opacity: 0.6 },
      text: { fontSize: 11, fontWeight: '600' },
  }));
}