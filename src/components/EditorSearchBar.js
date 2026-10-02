import { Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Telegram-style search field used inside the editor top bar. Compact, with its
// own close (✕) button, clear control, live match count and match navigation.
export function EditorSearchBar({
  query,
  onChangeQuery,
  matchIndex,
  matchTotal,
  onPrev,
  onNext,
  onClose,
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const hasQuery = query.trim().length > 0;
  const counter = matchTotal > 0 ? `${matchIndex + 1}/${matchTotal}` : 'No results';

  return (
    <View style={styles.bar}>
      <Ionicons name="search" size={18} color={colors.inkMuted} />
      <TextInput
        style={styles.input}
        value={query}
        onChangeText={onChangeQuery}
        placeholder="Search screenplay…"
        placeholderTextColor={colors.inkFaint}
        autoFocus
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        selectionColor={colors.selection}
      />
      {hasQuery ? (
        <View style={styles.status}>
          <Text style={styles.counter} numberOfLines={1}>{counter}</Text>
          <Pressable onPress={onPrev} hitSlop={8} style={styles.navBtn} disabled={matchTotal < 2}>
            <Ionicons
              name="chevron-up"
              size={18}
              color={matchTotal >= 2 ? colors.accentDeep : colors.inkFaint}
            />
          </Pressable>
          <Pressable onPress={onNext} hitSlop={8} style={styles.navBtn} disabled={matchTotal < 2}>
            <Ionicons
              name="chevron-down"
              size={18}
              color={matchTotal >= 2 ? colors.accentDeep : colors.inkFaint}
            />
          </Pressable>
          <Pressable onPress={() => onChangeQuery('')} hitSlop={8} style={styles.navBtn}>
            <Ionicons name="close-circle" size={18} color={colors.inkFaint} />
          </Pressable>
        </View>
      ) : null}
      <Pressable onPress={onClose} hitSlop={8} style={styles.closeBtn} accessibilityLabel="Close search">
        <Ionicons name="close" size={20} color={colors.ink} />
      </Pressable>
    </View>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    bar: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.md,
      height: 42,
    },
    input: {
      flex: 1,
      fontSize: 14,
      color: c.ink,
      paddingVertical: 0,
      minWidth: 0,
    },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    counter: {
      fontSize: 11,
      color: c.inkMuted,
      marginRight: 2,
      maxWidth: 66,
    },
    navBtn: {
      padding: 5,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
    },
    closeBtn: {
      width: 28,
      height: 28,
      borderRadius: radius.pill,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -spacing.xs,
    },
  }));
}