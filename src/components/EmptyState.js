import { Ionicons } from '@expo/vector-icons';
import { View, Text } from 'react-native';
import { spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

export function EmptyState({ icon, ionIcon, title, message }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.wrap}>
      <View style={styles.iconWrap}>
        {ionIcon ? (
          <Ionicons name={ionIcon} size={26} color={colors.inkMuted} accessible={false} />
        ) : (
          <Text style={styles.icon}>{icon ?? '✎'}</Text>
        )}
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    wrap: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: spacing.xl,
    },
    iconWrap: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.md,
    },
    icon: {
      fontSize: 26,
      color: c.inkMuted,
    },
    title: {
      fontSize: 16,
      fontWeight: '600',
      color: c.ink,
      textAlign: 'center',
      marginBottom: 4,
    },
    message: {
      fontSize: 13,
      color: c.inkMuted,
      textAlign: 'center',
      lineHeight: 18,
    },
  }));
}