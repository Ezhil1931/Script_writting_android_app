import { forwardRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ELEMENT_TOOLBAR } from '../models/screenplay';
import { SCREENPLAY_FORMATS } from '../format/screenplayFormats';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const ELEMENT_ICONS = {
  scene_heading: 'film-outline',
  action: 'play-forward-outline',
  character: 'person-outline',
  parenthetical: 'chatbox-outline',
  dialogue: 'chatbubble-outline',
  transition: 'arrow-forward',
  shot: 'videocam-outline',
};

export const ElementToolbar = forwardRef(function ElementToolbar({ active, onSelect, bottomInset = 0, disabledKeys = [] }, ref) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.wrap, { transform: [{ translateY: -bottomInset }] }]}>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        keyboardShouldPersistTaps="handled"
      >
        {ELEMENT_TOOLBAR.map((key) => {
          const f = SCREENPLAY_FORMATS[key];
          const isDisabled = disabledKeys.includes(key);
          const isActive = active === key && !isDisabled;
          return (
            <Pressable
              key={key}
              onPress={() => onSelect(key)}
              disabled={isDisabled}
              style={({ pressed }) => [
                styles.btn,
                isDisabled && styles.btnDisabled,
                isActive && styles.btnActive,
                pressed && !isActive && !isDisabled && styles.btnPressed,
              ]}
            >
              <Ionicons
                name={ELEMENT_ICONS[key]}
                size={15}
                color={isDisabled ? colors.inkFaint : isActive ? colors.surface : colors.accentDeep}
              />
              <Text
                style={[styles.btnText, isActive && styles.btnTextActive, isDisabled && styles.btnTextDisabled]}
              >
                {f.label}
              </Text>
              {isActive ? <View style={styles.dot} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

function useStyles() {
  return useThemedStyles((c) => ({
    wrap: {
      backgroundColor: c.surface,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.lineStrong,
      paddingVertical: spacing.sm,
    },
    row: {
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
      alignItems: 'center',
    },
    btn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
    },
    btnActive: {
      backgroundColor: c.ink,
    },
    btnPressed: {
      backgroundColor: c.surfacePressed,
    },
    btnDisabled: {
      backgroundColor: c.line,
    },
    btnText: {
      fontSize: 13,
      fontWeight: '600',
      color: c.ink,
    },
    btnTextActive: {
      color: c.surface,
    },
    btnTextDisabled: {
      color: c.inkFaint,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: c.accent,
    },
  }));
}