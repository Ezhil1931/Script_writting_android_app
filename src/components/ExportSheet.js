import { useEffect, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { EXPORT_FORMAT_LIST } from '../exporters/exportService';
import { colors, radius, spacing } from '../theme/colors';

const ICONS = {
  pdf: 'document-text',
  fdx: 'code-slash',
  fountain: 'file-tray-full',
};

export function ExportSheet({ visible, onClose, onExport }) {
  const [selected, setSelected] = useState(null);
  const [mounted, setMounted] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setSelected(null);
      setMounted(true);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, opacity, scale]);

  useEffect(() => {
    if (visible || !mounted) return;
    const raf = requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 150, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0.95, duration: 150, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, scale]);

  if (!mounted) return null;

  const maxHeight = Math.min(height * 0.85, 640);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdropWrap}>
        <Animated.View style={[styles.backdrop, { opacity }]} />
        <Animated.View style={[styles.sheet, { opacity, transform: [{ scale }], maxHeight, paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>Export Screenplay</Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <Text style={styles.subtitle}>Choose export format</Text>

          <View style={styles.cards}>
            {EXPORT_FORMAT_LIST.map((f) => {
              const isSelected = selected === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setSelected(f.id)}
                  style={({ pressed }) => [
                    styles.card,
                    isSelected && styles.cardSelected,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <View style={[styles.cardIcon, isSelected && styles.cardIconSelected]}>
                    <Ionicons name={ICONS[f.id]} size={22} color={isSelected ? colors.surface : colors.accentDeep} />
                  </View>
                  <View style={styles.cardBody}>
                    <View style={styles.cardTitleRow}>
                      <Text style={[styles.cardTitle, isSelected && styles.cardTitleSelected]}>{f.title}</Text>
                      <Text style={styles.cardExt}>{f.extension}</Text>
                    </View>
                    <Text style={[styles.cardSub, isSelected && styles.cardSubSelected]}>{f.subtitle}</Text>
                    <Text style={styles.cardDesc} numberOfLines={2}>{f.description}</Text>
                  </View>
                  <View style={[styles.check, isSelected && styles.checkSelected]}>
                    {isSelected ? <Ionicons name="checkmark" size={14} color={colors.surface} /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <Pressable style={[styles.btn, styles.cancelBtn]} onPress={onClose}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.btn, styles.exportBtn, !selected && styles.exportBtnDisabled]}
              disabled={!selected}
              onPress={() => {
                if (selected) onExport(selected);
              }}
            >
              <Text style={[styles.exportText, !selected && styles.exportTextDisabled]}>Export</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdropWrap: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  title: { fontSize: 18, fontWeight: '700', color: colors.ink },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: colors.inkMuted,
    marginBottom: spacing.md,
  },
  cards: { gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surface,
  },
  cardSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  cardPressed: { opacity: 0.85 },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardIconSelected: { backgroundColor: colors.accent },
  cardBody: { flex: 1 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  cardTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  cardTitleSelected: { color: colors.accentDeep },
  cardExt: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.inkFaint,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  cardSub: { fontSize: 12, fontWeight: '600', color: colors.inkMuted, marginTop: 2 },
  cardSubSelected: { color: colors.accentDeep },
  cardDesc: { fontSize: 12, color: colors.inkMuted, marginTop: 2, lineHeight: 16 },
  check: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkSelected: { backgroundColor: colors.accent, borderColor: colors.accent },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  btn: { flex: 1, borderRadius: radius.pill, paddingVertical: 14, alignItems: 'center' },
  cancelBtn: { backgroundColor: colors.surfaceMuted },
  cancelText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  exportBtn: { backgroundColor: colors.ink },
  exportBtnDisabled: { backgroundColor: colors.surfaceMuted },
  exportText: { fontSize: 15, fontWeight: '700', color: colors.surface },
  exportTextDisabled: { color: colors.inkFaint },
});