import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { useProPassActive } from '../hooks/useProPassActive';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

export function ProPassBadge() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const active = useProPassActive();

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Pro Pass ${active ? 'on' : 'off'}`} accessibilityHint="Opens the Pro Pass page" hitSlop={8}
      onPress={() => router.push('/pro-pass')} style={({ pressed }) => [styles.badge, active && styles.on, pressed && styles.pressed]}>
      <Ionicons name="diamond-outline" size={14} color={active ? colors.proGold : colors.inkMuted} accessible={false} />
      <Text style={[styles.label, active && styles.onLabel]}>{active ? 'Pro: ON' : 'Pro: OFF'}</Text>
    </Pressable>
  );
}

const makeStyles = c => ({
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: c.surfaceMuted },
  on: { backgroundColor: c.proTint },
  label: { fontWeight: '600', fontSize: 13, color: c.inkMuted },
  onLabel: { color: c.proGold },
  pressed: { opacity: 0.8 },
});
