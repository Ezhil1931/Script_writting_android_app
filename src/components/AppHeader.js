import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

export function AppHeader({
  title,
  onBack,
  left,
  right,
  subtitle,
  style,
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  const titleNode = typeof title === 'string' ? (
    <View style={styles.titleWrap}>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={styles.subtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  ) : (
    <View style={[styles.titleWrap, styles.titleWrapNode]}>{title}</View>
  );

  const leftNode =
    left ??
    (onBack ? (
      <Pressable onPress={onBack} hitSlop={12} style={styles.back}>
        <Ionicons name="chevron-back" size={24} color={colors.ink} />
      </Pressable>
    ) : (
      <View style={styles.backPlaceholder} />
    ));

  return (
    <View style={[styles.header, style]}>
      <View style={styles.left}>{leftNode}</View>
      {titleNode}
      <View style={styles.right}>{right}</View>
    </View>
  );
}

const useStyles = () => {
  return useThemedStyles((c) => ({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm + 4,
      paddingBottom: spacing.sm + 2,
      gap: spacing.sm,
    },
    left: {
      width: 44,
      alignItems: 'flex-start',
    },
    back: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
    },
    backPlaceholder: {
      width: 40,
    },
    titleWrap: {
      flex: 1,
      alignItems: 'flex-start',
    },
    titleWrapNode: {
      alignSelf: 'stretch',
      justifyContent: 'center',
    },
    title: {
      fontSize: 18,
      fontWeight: '700',
      color: c.ink,
      letterSpacing: -0.3,
    },
    subtitle: {
      fontSize: 13,
      color: c.inkMuted,
      marginTop: 1,
    },
    right: {
      minWidth: 44,
      alignItems: 'flex-end',
    },
  }));
};