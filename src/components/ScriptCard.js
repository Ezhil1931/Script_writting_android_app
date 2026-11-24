import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { relativeTimeLong } from '../utils/datetime';
import { formatShortLabel, getScriptFormat, hasScriptDetails, supportsBreakdown } from '../format/scriptFormats';
import { formatLook } from '../format/formatTheme';

// ScriptCard with inline expandable actions.
// Tapping the card toggles the action row open/closed — no separate sheet.
export function ScriptCard({ script, expanded, onToggle, onOpen, onEdit, onCharacters, onLocations, onProps, onTrash, onSceneBreakdown, onScriptDetails }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 220,
      useNativeDriver: false,
    }).start();
  }, [expanded, progress]);

  // Whole-script counts come ready-made with the list (saved in the database
  // and recounted only after the script is edited), so a card never parses
  // the script text itself.
  const words = script.words ?? 0;
  const pages = script.pages ?? 0;
  const look = formatLook(colors, script.format);
  const hasBreakdown = supportsBreakdown(script.format);
  // Each format lists only the planning pages it actually uses.
  const panel = getScriptFormat(script.format).panel;

  return (
    <View style={styles.wrapper}>
      {/* Main card row */}
      <Pressable
        onPress={onToggle}
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        accessibilityRole="button"
        accessibilityLabel={script.title || 'Untitled'}
      >
        <View style={[styles.cardIcon, { backgroundColor: look.bg }]}>
          <Ionicons name={look.icon} size={20} color={look.fg} />
        </View>
        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={styles.title} numberOfLines={1}>
              {script.title || 'Untitled'}
            </Text>
            <View style={[styles.formatPill, { backgroundColor: look.bg }]}>
              <Text style={[styles.formatPillText, { color: look.fg }]} numberOfLines={1}>
                {formatShortLabel(script.format)}
              </Text>
            </View>
          </View>
          <Text style={styles.desc} numberOfLines={1}>
            {script.description || 'No description'}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {relativeTimeLong(script.updatedAt)} · {words} words · {pages} page{pages === 1 ? '' : 's'}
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
          <OpenScriptButton onPress={onOpen} tint={look.fg} />

          {/* Secondary actions — 2 per row */}
          <View style={styles.actionGrid}>
            {hasBreakdown ? (
              <>
                <ActionBtn tint={look.fg} icon="map-outline" label={`${panel.headingLabel} Breakdown`} onPress={onSceneBreakdown} />
                {panel.characterProfiles ? (
                  <ActionBtn tint={look.fg} icon="people-outline" label={panel.charactersLabel} onPress={onCharacters} />
                ) : null}
                {panel.location ? (
                  <ActionBtn tint={look.fg}
                    icon="location-outline"
                    label={panel.location === 'Set' ? 'Sets' : 'Locations'}
                    onPress={onLocations}
                  />
                ) : null}
                {panel.props ? <ActionBtn tint={look.fg} icon="cube-outline" label="Props" onPress={onProps} /> : null}
                {hasScriptDetails(script.format) ? (
                  <ActionBtn tint={look.fg} icon="stats-chart-outline" label="Script Details" onPress={onScriptDetails} />
                ) : null}
              </>
            ) : null}
            <ActionBtn tint={look.fg} icon="pencil-outline" label="Edit Info" onPress={onEdit} />
            <ActionBtn tint={look.fg} icon="trash-outline" label="Move to Trash" onPress={onTrash} danger />
          </View>

        </View>
      </Animated.View>
    </View>
  );
}

function ActionBtn({ icon, label, onPress, danger, tint }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [opacityAnim] = useState(() => new Animated.Value(1));
  const isPressed = useRef(false);

  const handlePress = () => {
    if (isPressed.current) return;
    isPressed.current = true;

    // Animate press down
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // After press animation completes, animate back to normal
      Animated.parallel([
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
      ]).start();
    });

    // Give time for button animation to complete, then navigate
    setTimeout(() => {
      onPress();
      // Reset pressed state after navigation
      setTimeout(() => {
        isPressed.current = false;
      }, 500);
    }, 200);
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }], opacity: opacityAnim, width: '48.5%' }}>
      <Pressable
        onPress={handlePress}
        style={({ pressed }) => [styles.actionBtn, danger && styles.actionBtnDanger, pressed && styles.actionBtnPressed]}
        accessibilityRole="button"
      >
        <Ionicons name={icon} size={16} color={danger ? colors.danger : tint ?? colors.accentDeep} />
        <Text
          style={[styles.actionBtnText, danger && styles.actionBtnTextDanger]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function OpenScriptButton({ onPress, tint }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [scaleAnim] = useState(() => new Animated.Value(1));
  const [opacityAnim] = useState(() => new Animated.Value(1));
  const isPressed = useRef(false);

  const handlePress = () => {
    if (isPressed.current) return;
    isPressed.current = true;

    // Animate press down
    Animated.parallel([
      Animated.timing(scaleAnim, {
        toValue: 0.95,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(opacityAnim, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start(() => {
      // After press animation completes, animate back to normal
      Animated.parallel([
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 100,
          useNativeDriver: true,
        }),
      ]).start();
    });

    // Give time for button animation to complete, then navigate
    setTimeout(() => {
      onPress();
      // Reset pressed state after navigation
      setTimeout(() => {
        isPressed.current = false;
      }, 400);
    }, 200);
  };

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }], opacity: opacityAnim }}>
      <Pressable
        onPress={handlePress}
        style={({ pressed }) => [styles.openBtn, tint && { backgroundColor: tint }, pressed && styles.openBtnPressed]}
        accessibilityRole="button"
      >
        <Ionicons name="create-outline" size={16} color={colors.surface} />
        <Text style={styles.openBtnText}>Open Script</Text>
      </Pressable>
    </Animated.View>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    wrapper: {
      marginBottom: spacing.md,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.line,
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
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: 2,
    },
    title: {
      flexShrink: 1,
      fontSize: 16,
      fontWeight: '600',
      color: c.ink,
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
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    metaFlex: {
      flexShrink: 1,
    },
    formatPill: {
      borderRadius: radius.pill,
      paddingHorizontal: 8,
      paddingVertical: 2,
      flexShrink: 0,
    },
    formatPillText: {
      fontSize: 11,
      fontWeight: '700',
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
    // Two fixed-width columns: a lone last button keeps the same half width.
    actionGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: spacing.sm,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingVertical: 8,
      paddingHorizontal: spacing.sm + 2,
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