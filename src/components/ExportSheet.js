import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { EXPORT_FORMAT_LIST, EXPORT_FORMATS } from '../exporters/exportService';
import { hasActiveProPass } from '../services/proPassStorage';
import { ConfirmDialog } from './ConfirmDialog';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const ICONS = {
  pdf: 'document-text',
  fdx: 'code-slash',
  fountain: 'file-tray-full',
  keyscript: 'archive-outline',
  docx: 'document',
  txt: 'text',
  html: 'globe-outline',
};

// Formats a writing format cannot export: the two-column AV script has no plain-text export.
const UNAVAILABLE = { av: ['txt'] };

const isProExport = f => f.id === EXPORT_FORMATS.FDX || f.id === EXPORT_FORMATS.PROJECT;
const standardFormats = EXPORT_FORMAT_LIST.filter(f => !isProExport(f));
const proFormats = EXPORT_FORMAT_LIST.filter(isProExport);

export function ExportSheet({ visible, onClose, onExport, formatId = 'film' }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [selected, setSelected] = useState(null);
  const [mounted, setMounted] = useState(false);
  // Which button is busy ('save' | 'share' | null): shows a spinner while the
  // file is prepared.
  const [exporting, setExporting] = useState(null);
  const [proActive, setProActive] = useState(null);
  const [proGate, setProGate] = useState(false);
  const [translateY] = useState(() => new Animated.Value(300));
  const [opacity] = useState(() => new Animated.Value(0));
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    hasActiveProPass().then(on => { if (!cancelled) setProActive(on); }).catch(() => {});
    return () => { cancelled = true; };
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setSelected(null);
      setExporting(null);
      setMounted(true);
      translateY.setValue(300);
      opacity.setValue(0);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 240, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, opacity, translateY]);

  useEffect(() => {
    if (visible || !mounted) return;
    const raf = requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 300, duration: 180, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, translateY]);

  if (!mounted) return null;

  const busy = exporting != null;

  const startExport = async (mode) => {
    if (!selected || exporting) return;
    // Standard formats are always free. Only .fdx / .keyscript need a pass.
    if (isProExport({ id: selected }) && !(await hasActiveProPass())) {
      setProGate(true);
      return;
    }
    setExporting(mode);
    try {
      onExport(selected, mode);
    } finally {
      setExporting(null);
    }
  };

  const chooseFormat = async (format) => {
    if (isProExport(format) && proActive === false) {
      setProGate(true);
      return;
    }
    setSelected(format.id);
  };

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Animated.View style={[styles.wrap, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />

        <Animated.View
          style={[
            styles.sheet,
            { transform: [{ translateY }], paddingBottom: Math.max(insets.bottom, spacing.lg) },
          ]}
        >
          {/* Handle */}
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>Export</Text>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={18} color={colors.ink} />
            </Pressable>
          </View>

          <Text accessibilityRole="header" style={styles.dividerLabel}>Standard exports</Text>
          <View style={styles.compactGrid}>
            {standardFormats.filter(f => !(UNAVAILABLE[formatId] ?? []).includes(f.id)).map(f => {
              const sel = selected === f.id;
              return (
                <Pressable key={f.id} accessibilityRole="radio" accessibilityState={{ selected: sel }}
                  accessibilityLabel={`${f.title}, ${f.subtitle}, ${f.extension}`}
                  onPress={() => setSelected(f.id)}
                  style={({ pressed }) => [styles.compactItem, sel && styles.compactItemSel, pressed && styles.compactItemPressed]}>
                  <Ionicons name={ICONS[f.id]} size={16} color={sel ? colors.accent : colors.accentDeep} />
                  <Text style={[styles.compactText, sel && styles.compactTextSel]}>{f.id === EXPORT_FORMATS.DOCX ? 'Word' : f.title}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.list}>
            <Text accessibilityRole="header" style={[styles.dividerLabel, styles.proLabel]}>Pro exports</Text>
            {proFormats.map((f) => {
              const sel = selected === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => chooseFormat(f)}
                  style={({ pressed }) => [
                    styles.row,
                    f.id === EXPORT_FORMATS.PROJECT && styles.rowProject,
                    sel && styles.rowSelected,
                    pressed && styles.rowPressed,
                  ]}
                  accessibilityRole="radio"
                  accessibilityLabel={`${f.title}, ${f.subtitle}, ${f.extension}, Pro export`}
                  accessibilityState={{ selected: sel }}
                >
                  <View style={styles.icon}>
                    <Ionicons
                      name={ICONS[f.id]}
                      size={17}
                      color={colors.proGold}
                    />
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={[styles.rowTitle, sel && styles.rowTitleSel]}>{f.title}</Text>
                    <Text style={styles.rowSub} numberOfLines={f.id === EXPORT_FORMATS.PROJECT ? 2 : 1}>{f.subtitle}</Text>
                  </View>
                  <Ionicons name={proActive === false ? 'lock-closed-outline' : 'diamond-outline'} size={14} color={colors.proGold} accessible={false} />
                  <Text style={[styles.ext, styles.proExt]}>{f.extension}</Text>
                  <View style={[styles.radio, sel && styles.radioSel]}>
                    {sel && <View style={styles.radioDot} />}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actions}>
            <Pressable
              style={[styles.saveBtn, (!selected || busy) && styles.actionBtnOff]}
              disabled={!selected || busy}
              onPress={() => startExport('save')}
              accessibilityLabel="Save"
              accessibilityState={{ busy: exporting === 'save', disabled: !selected || busy }}
            >
              {exporting === 'save' ? (
                <ActivityIndicator size="small" color={colors.inkFaint} />
              ) : (
                <>
                  <Ionicons
                    name="download-outline"
                    size={17}
                    color={selected && !busy ? colors.surface : colors.inkFaint}
                  />
                  <Text style={[styles.saveText, (!selected || busy) && styles.actionTextOff]}>
                    Save
                  </Text>
                </>
              )}
            </Pressable>
            <Pressable
              style={[styles.shareBtn, (!selected || busy) && styles.actionBtnOff]}
              disabled={!selected || busy}
              onPress={() => startExport('share')}
              accessibilityLabel="Share"
              accessibilityState={{ busy: exporting === 'share', disabled: !selected || busy }}
            >
              {exporting === 'share' ? (
                <ActivityIndicator size="small" color={colors.inkFaint} />
              ) : (
                <>
                  <Ionicons
                    name="share-social-outline"
                    size={17}
                    color={selected && !busy ? colors.surface : colors.inkFaint}
                  />
                  <Text style={[styles.shareText, (!selected || busy) && styles.actionTextOff]}>
                    Share
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
      <ConfirmDialog
        visible={proGate}
        icon="diamond-outline"
        tone="pro"
        title="Pro Pass required"
        message="Activate Pro Pass to export .fdx and .keyscript files. Standard exports are always available."
        cancelLabel="Cancel"
        confirmLabel="Activate Pro Pass"
        onCancel={() => setProGate(false)}
        onConfirm={() => {
          setProGate(false);
          onClose();
          router.push('/pro-pass');
        }}
      />
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    wrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: c.scrim },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    handle: {
      width: 32,
      height: 4,
      borderRadius: 2,
      backgroundColor: c.lineStrong,
      alignSelf: 'center',
      marginBottom: spacing.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    title: { fontSize: 16, fontWeight: '700', color: c.ink },
    closeBtn: {
      width: 30,
      height: 30,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    list: { gap: spacing.xs },
    proLabel: { color: c.proGold, marginTop: spacing.xs },
    proExt: { color: c.proGold, backgroundColor: c.proTint },
    compactGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.xs, marginTop: spacing.xs, marginBottom: spacing.sm },
    compactItem: {
      width: '49%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingVertical: 12,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
    },
    compactItemSel: { backgroundColor: c.accentSoft, borderColor: c.accent },
    compactItemPressed: { opacity: 0.7 },
    compactText: { fontSize: 13, fontWeight: '600', color: c.ink },
    compactTextSel: { color: c.accentDeep, fontWeight: '700' },
    dividerLabel: { fontSize: 11, color: c.inkFaint, fontWeight: '600' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: 10,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
    },
    rowSelected: {
      borderColor: c.proGold,
      backgroundColor: c.proTint,
    },
    rowProject: { paddingVertical: 14 },
    rowPressed: { opacity: 0.8 },
    icon: {
      width: 32,
      height: 32,
      borderRadius: radius.sm,
      backgroundColor: c.proTint,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    rowBody: { flex: 1 },
    rowTitle: { fontSize: 13, fontWeight: '700', color: c.ink },
    rowTitleSel: { color: c.proGold },
    rowSub: { fontSize: 11, color: c.inkMuted, marginTop: 1 },
    ext: {
      fontSize: 10,
      fontWeight: '600',
      color: c.inkFaint,
      backgroundColor: c.surfaceMuted,
      paddingHorizontal: 5,
      paddingVertical: 2,
      borderRadius: radius.sm,
      overflow: 'hidden',
    },
    radio: {
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    radioSel: { borderColor: c.proGold },
    radioDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: c.proGold,
    },
    actions: { gap: spacing.sm, marginTop: spacing.md },
    saveBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingVertical: 12,
      borderRadius: radius.pill,
      backgroundColor: c.ink,
    },
    saveText: { fontSize: 13, fontWeight: '700', color: c.surface },
    shareBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingVertical: 12,
      borderRadius: radius.pill,
      backgroundColor: c.accent,
    },
    shareText: { fontSize: 13, fontWeight: '700', color: c.surface },
    actionBtnOff: { backgroundColor: c.surfaceMuted },
    actionTextOff: { color: c.inkFaint },
  }));
}
