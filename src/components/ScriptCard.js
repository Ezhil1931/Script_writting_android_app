import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { radius, spacing, shadow } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { relativeTime } from '../utils/datetime';
import { countWords, estimatePages } from '../models/screenplay';

// ScriptCard with inline expandable actions.
// Tapping the card toggles the action row open/closed — no separate sheet.
export function ScriptCard({ script, expanded, onToggle, onOpen, onEdit, onCharacters, onLocations, onProps, onTrash, onSceneBreakdown }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const progress = useRef(new Animated.Value(expanded ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 220,
      useNativeDriver: false,
    }).start();
  }, [expanded, progress]);

  const words = countWords(script.content);
  const pages = estimatePages(script.content);

  return (
    <View style={styles.wrapper}>
      {/* Main card row */}
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        accessibilityRole="button"
        accessibilityLabel={script.title || 'Untitled'}
      >
        <View style={styles.cardIcon}>
          <Ionicons name="document-text-outline" size={20} color={colors.accentDeep} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={1}>
            {script.title || 'Untitled'}
          </Text>
          <Text style={styles.desc} numberOfLines={1}>
            {script.description || 'No description'}
          </Text>
          <Text style={styles.meta}>
            {relativeTime(script.updatedAt)} · {words} words · {pages} page{pages === 1 ? '' : 's'}
          </Text>
        </View>
        <Animated.View style={{
          transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }],
        }}>
          <Ionicons name="chevron-down" size={18} color={colors.inkFaint} />
        </Animated.View>
      </Pressable>

      {/* Expandable actions */}
      <Animated.View style={[
        styles.actions,
        {
          maxHeight: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 300] }),
          opacity: progress,
        },
      ]}>
        <View style={styles.actionsInner}>

          {/* Open — primary action, full width */}
          <Pressable
            onPress={onOpen}
            style={({ pressed }) => [styles.openBtn, pressed && styles.openBtnPressed]}
            accessibilityRole="button"
          >
            <Ionicons name="create-outline" size={16} color={colors.surface} />
            <Text style={styles.openBtnText}>Open Script</Text>
          </Pressable>

          {/* Secondary actions — 2 per row */}
          <View style={styles.actionGrid}>
            <ActionBtn icon="map-outline" label="Scene Breakdown" onPress={onSceneBreakdown} />
            <ActionBtn icon="people-outline" label="Characters" onPress={onCharacters} />
            <ActionBtn icon="location-outline" label="Locations" onPress={onLocations} />
            <ActionBtn icon="cube-outline" label="Props" onPress={onProps} />
            <ActionBtn icon="pencil-outline" label="Edit Info" onPress={onEdit} />
            <ActionBtn icon="trash-outline" label="Move to Trash" onPress={onTrash} danger />
          </View>

        </View>
      </Animated.View>
    </View>
  );
}

function ActionBtn({ icon, label, onPress, danger }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.actionBtn, danger && styles.actionBtnDanger, pressed && styles.actionBtnPressed]}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={16} color={danger ? colors.danger : colors.accentDeep} />
      <Text style={[styles.actionBtnText, danger && styles.actionBtnTextDanger]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    wrapper: {
      marginBottom: spacing.md,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      ...shadow.card,
      overflow: 'hidden',
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: spacing.md,
    },
    cardPressed: {
      backgroundColor: c.surfaceMuted,
    },
    cardIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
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
      color: c.ink,
      marginBottom: 2,
    },
    desc: {
      fontSize: 13,
      color: c.inkMuted,
      marginBottom: 2,
    },
    meta: {
      fontSize: 12,
      color: c.inkFaint,
    },
    // Expanded actions area
    actions: {
      overflow: 'hidden',
    },
    actionsInner: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.line,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    // Primary open button
    openBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      backgroundColor: c.ink,
      borderRadius: radius.md,
      paddingVertical: 11,
    },
    openBtnPressed: { opacity: 0.85 },
    openBtnText: {
      fontSize: 14,
      fontWeight: '700',
      color: c.surface,
    },
    // Grid of secondary actions
    actionGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingVertical: 8,
      paddingHorizontal: spacing.sm + 2,
      minWidth: '47%',
      flex: 1,
    },
    actionBtnPressed: { opacity: 0.7 },
    actionBtnDanger: {
      backgroundColor: c.dangerSoft,
    },
    actionBtnText: {
      fontSize: 12,
      fontWeight: '600',
      color: c.ink,
      flexShrink: 1,
    },
    actionBtnTextDanger: {
      color: c.danger,
    },
  }));
}
