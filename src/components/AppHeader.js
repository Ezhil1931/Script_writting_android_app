import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme/colors';

export function AppHeader({
  title,
  onBack,
  left,
  right,
  subtitle,
  style,
}) {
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

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  left: {
    width: 40,
    alignItems: 'flex-start',
  },
  back: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  backPlaceholder: {
    width: 40,
    height: 40,
  },
  titleWrap: {
    flex: 1,
    alignItems: 'center',
  },
  titleWrapNode: {
    alignSelf: 'stretch',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
  },
  subtitle: {
    fontSize: 12,
    color: colors.inkMuted,
  },
  right: {
    minWidth: 40,
    alignItems: 'flex-end',
  },
});