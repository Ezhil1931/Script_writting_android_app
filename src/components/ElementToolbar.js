import { forwardRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ELEMENT_TOOLBAR } from '../models/screenplay';
import { SCREENPLAY_FORMATS } from '../format/screenplayFormats';
import { colors, radius, spacing } from '../theme/colors';

const ELEMENT_ICONS = {
  scene_heading: 'film-outline',
  action: 'text-outline',
  character: 'person-outline',
  parenthetical: 'chatbox-outline',
  dialogue: 'chatbubble-outline',
  transition: 'arrow-forward',
  shot: 'videocam-outline',
};

export const ElementToolbar = forwardRef(function ElementToolbar({ active, onSelect, bottomInset = 0 }, ref) {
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
          const isActive = active === key;
          return (
            <Pressable
              key={key}
              onPress={() => onSelect(key)}
              style={({ pressed }) => [
                styles.btn,
                isActive && styles.btnActive,
                pressed && !isActive && styles.btnPressed,
              ]}
            >
              <Ionicons
                name={ELEMENT_ICONS[key]}
                size={15}
                color={isActive ? colors.surface : colors.accentDeep}
              />
              <Text style={[styles.btnText, isActive && styles.btnTextActive]}>{f.label}</Text>
              {isActive ? <View style={styles.dot} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.lineStrong,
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
    backgroundColor: colors.surfaceMuted,
  },
  btnActive: {
    backgroundColor: colors.ink,
  },
  btnPressed: {
    backgroundColor: colors.surfacePressed,
  },
  btnText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.ink,
  },
  btnTextActive: {
    color: colors.surface,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
});