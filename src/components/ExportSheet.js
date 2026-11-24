import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { EXPORT_FORMAT_LIST, EXPORT_FORMATS } from '../exporters/exportService';
import {
  areAdsAvailable,
  isRewardedAdReady,
  preloadRewardedAd,
  showRewardedAd,
  waitForRewardedAd,
} from '../services/adMobService';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// Rewarded-ad gate for exports. Set to false to re-enable the plain export
// flow and hide every ad affordance (one-line revert, nothing else to change).
const REWARDED_AD_ENABLED = true;
// When no ad is preloaded, how long the Export button waits for its single
// extra ad request before exporting without an ad.
const AD_WAIT_MS = 3500;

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

export function ExportSheet({ visible, onClose, onExport, formatId = 'film' }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [selected, setSelected] = useState(null);
  const [mounted, setMounted] = useState(false);
  // Which button is busy ('save' | 'share' | null): it shows a spinner while
  // the ad is fetched / shown and the export is prepared.
  const [exporting, setExporting] = useState(null);
  const [translateY] = useState(() => new Animated.Value(300));
  const [opacity] = useState(() => new Animated.Value(0));
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setSelected(null);
      setExporting(null);
      setMounted(true);
      preloadRewardedAd();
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

  // Ads are on for this build (module present + ad unit configured).
  const adsOn = REWARDED_AD_ENABLED && areAdsAvailable();
  const busy = exporting != null;

  const startExport = async (mode) => {
    if (!selected || exporting) return;
    if (!REWARDED_AD_ENABLED) {
      onExport(selected, mode);
      return;
    }
    setExporting(mode);
    try {
      // The user opted in: the button says "Watch & Save / Share" and the sheet
      // says an ad comes first. Use the ad preloaded at app start; if there is
      // none (e.g. the app was opened offline), make ONE more request now and
      // wait up to AD_WAIT_MS with a spinner on the button. No ad in time (no
      // internet, no fill) -> the export simply continues for free; the user
      // is never blocked.
      const adAvailable = isRewardedAdReady() || (await waitForRewardedAd(AD_WAIT_MS));
      if (adAvailable) {
        const result = await showRewardedAd();
        if (result.shown && !result.earned) {
          // Closed before the reward was earned - offer the free export
          // instead of silently doing something the button did not promise.
          const exportAnyway = await new Promise((resolve) => {
            Alert.alert(
              'Ad not completed',
              'Watch the video to the end to unlock the export, or export without watching an ad.',
              [
                { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
                { text: 'Export without ad', onPress: () => resolve(true) },
              ],
              { cancelable: true, onDismiss: () => resolve(false) },
            );
          });
          if (!exportAnyway) return;
        }
      }
      // (A request that answers after the wait stays cached for the next
      // export — nothing else is requested here.)
      onExport(selected, mode);
    } finally {
      setExporting(null);
    }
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

          {/* Main formats — full rows */}
          <View style={styles.list}>
            {EXPORT_FORMAT_LIST.filter((f) => !f.compact).map((f) => {
              const sel = selected === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setSelected(f.id)}
                  style={({ pressed }) => [
                    styles.row,
                    f.id === EXPORT_FORMATS.PROJECT && styles.rowProject,
                    sel && styles.rowSelected,
                    pressed && styles.rowPressed,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: sel }}
                >
                  <View style={[styles.icon, sel && styles.iconSel]}>
                    <Ionicons
                      name={ICONS[f.id]}
                      size={17}
                      color={sel ? colors.surface : colors.accentDeep}
                    />
                  </View>
                  <View style={styles.rowBody}>
                    <Text style={[styles.rowTitle, sel && styles.rowTitleSel]}>{f.title}</Text>
                    <Text style={styles.rowSub} numberOfLines={f.id === EXPORT_FORMATS.PROJECT ? 2 : 1}>{f.subtitle}</Text>
                  </View>
                  <Text style={styles.ext}>{f.extension}</Text>
                  <View style={[styles.radio, sel && styles.radioSel]}>
                    {sel && <View style={styles.radioDot} />}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* More formats — name-only row */}
          <View style={styles.dividerWrap}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerLabel}>More formats</Text>
            <View style={styles.dividerLine} />
          </View>
          <View style={styles.compactRow}>
            {EXPORT_FORMAT_LIST.filter((f) => f.compact && !(UNAVAILABLE[formatId] ?? []).includes(f.id)).map((f) => {
              const sel = selected === f.id;
              return (
                <Pressable
                  key={f.id}
                  onPress={() => setSelected(f.id)}
                  style={({ pressed }) => [
                    styles.compactItem,
                    sel && styles.compactItemSel,
                    pressed && styles.compactItemPressed,
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: sel }}
                >
                  <Ionicons
                    name={ICONS[f.id]}
                    size={16}
                    color={sel ? colors.accent : colors.accentDeep}
                  />
                  <Text style={[styles.compactText, sel && styles.compactTextSel]} numberOfLines={1}>
                    {f.title}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Actions. While ads are on, the buttons always say "Watch & …":
              an ad may play after the tap (preloaded, or fetched right then),
              so the user agrees to it up front — never a surprise ad. If no
              ad can load, the export just happens without one. */}
          {adsOn ? (
            <Text style={styles.adHeading}>Watch a short ad to export your file.</Text>
          ) : null}
          <View style={styles.actions}>
            <Pressable
              style={[styles.saveBtn, (!selected || busy) && styles.actionBtnOff]}
              disabled={!selected || busy}
              onPress={() => startExport('save')}
              accessibilityLabel={adsOn ? 'Watch an ad and save' : 'Save'}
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
                    {adsOn ? 'Watch & Save' : 'Save'}
                  </Text>
                </>
              )}
            </Pressable>
            <Pressable
              style={[styles.shareBtn, (!selected || busy) && styles.actionBtnOff]}
              disabled={!selected || busy}
              onPress={() => startExport('share')}
              accessibilityLabel={adsOn ? 'Watch an ad and share' : 'Share'}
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
                    {adsOn ? 'Watch & Share' : 'Share'}
                  </Text>
                </>
              )}
            </Pressable>
          </View>
        </Animated.View>
      </Animated.View>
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
    compactRow: { flexDirection: 'row', gap: spacing.sm },
    compactItem: {
      flex: 1,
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
    dividerWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginVertical: spacing.sm,
    },
    dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.line },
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
      borderColor: c.accent,
      backgroundColor: c.accentSoft,
    },
    rowProject: { paddingVertical: 14 },
    rowPressed: { opacity: 0.8 },
    icon: {
      width: 32,
      height: 32,
      borderRadius: radius.sm,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    iconSel: { backgroundColor: c.accent },
    rowBody: { flex: 1 },
    rowTitle: { fontSize: 13, fontWeight: '700', color: c.ink },
    rowTitleSel: { color: c.accentDeep },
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
    radioSel: { borderColor: c.accent },
    radioDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: c.accent,
    },
    adHeading: {
      fontSize: 12,
      color: c.inkMuted,
      textAlign: 'center',
      marginTop: spacing.md,
      marginBottom: spacing.xs,
    },
    actions: { gap: spacing.sm, marginTop: spacing.sm },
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
