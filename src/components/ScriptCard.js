import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, shadow } from '../theme/colors';
import { relativeTime } from '../utils/datetime';
import { countWords, estimatePages } from '../models/screenplay';

export function ScriptCard({ script, onOpen, onMenu }) {
  const words = countWords(script.content);
  const pages = estimatePages(script.content);
  return (
    <Pressable
      onPress={onOpen}
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
    >
      <View style={styles.cardIcon}>
        <Ionicons name="film-outline" size={20} color={colors.accentDeep} />
      </View>
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>
          {script.title || 'Untitled'}
        </Text>
        <Text style={styles.desc} numberOfLines={2}>
          {script.description || 'No description'}
        </Text>
        <Text style={styles.meta}>
          Modified {relativeTime(script.updatedAt)} · {words} words · {pages} page{pages === 1 ? '' : 's'}
        </Text>
      </View>
      {onMenu ? (
        <Pressable onPress={onMenu} hitSlop={10} style={styles.menuBtn}>
          <Text style={styles.menuDots}>⋯</Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    ...shadow.card,
  },
  cardPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  body: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.ink,
    marginBottom: 2,
  },
  desc: {
    fontSize: 13,
    color: colors.inkMuted,
    marginBottom: spacing.sm,
  },
  meta: {
    fontSize: 12,
    color: colors.inkFaint,
  },
  menuBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  menuDots: {
    fontSize: 18,
    color: colors.inkMuted,
  },
});