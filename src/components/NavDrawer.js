import { useEffect, useState } from 'react';
import {
  Animated,
  BackHandler,
  Image,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { ThemeToggle } from './ThemeToggle';

const DRAWER_MAX_WIDTH = 320;
const DRAWER_WIDTH_RATIO = 0.84;

// Left-side navigation drawer. Opens with a smooth slide-in animation, closes on
// outside tap, Android back button, or the close button. Stays inside the safe
// area and is fully responsive on phones and tablets.
// Optional `look` ({ bg, fg }) tints the item icons with a script format's colour,
// and `badge` (text) shows that format under the title.
// `brand` shows the app lockup (logo + two-tone name) instead of a plain title.
export function NavDrawer({ visible, onRequestClose, title, subtitle, badge, look, brand = false, showThemeToggle = false, items = [] }) {
  const { colors, isDark } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0);
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(DRAWER_MAX_WIDTH, Math.round(width * DRAWER_WIDTH_RATIO));

  const [translateX] = useState(() => new Animated.Value(-drawerWidth));
  // Fades the dark overlay behind the menu. It is driven from JS (not natively)
  // because the menu mounts in the same frame the fade starts, and a native
  // animation started before its view exists can skip straight to the end.
  const [opacity] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!visible && !mounted) return;
    const barStyle = isDark ? 'light-content' : 'dark-content';
    const raf = requestAnimationFrame(() => StatusBar.setBarStyle(barStyle, false));
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, isDark]);

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: false }),
        Animated.timing(translateX, {
          toValue: 0,
          duration: 220,
          easing: undefined,
          useNativeDriver: true,
        }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, opacity, translateX, drawerWidth]);

  useEffect(() => {
    if (visible || !mounted) return;
    const raf = requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: false }),
        Animated.timing(translateX, {
          toValue: -drawerWidth,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, translateX, drawerWidth]);

  // Close with the Android hardware back button.
  useEffect(() => {
    if (!visible) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onRequestClose();
      return true;
    });
    return () => sub.remove();
  }, [visible, onRequestClose]);

  const renderItem = (item) => (
    <Pressable
      key={item.key}
      onPress={() => {
        // Items that render their own trailing control (item.node)
        // handle themselves and keep the drawer open.
        if (item.node) return;
        onRequestClose();
        item.onPress?.();
      }}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
      accessibilityRole={item.node ? undefined : 'button'}
      accessibilityLabel={item.node ? undefined : item.label}
      accessible={!item.node}
    >
      <View
        style={[
          styles.itemIcon,
          look && !item.destructive && { backgroundColor: look.bg },
          item.destructive && styles.itemIconDestructive,
        ]}
      >
        <Ionicons
          name={item.icon}
          size={19}
          color={item.destructive ? colors.danger : look ? look.fg : colors.accentDeep}
        />
      </View>
      {item.node ? (
        <View style={styles.itemControl}>{item.node}</View>
      ) : (
        <>
          <View style={styles.itemBody}>
            <Text style={[styles.itemText, item.destructive && styles.itemTextDestructive]} numberOfLines={1}>
              {item.label}
            </Text>
            {/* Optional gray second line, e.g. the supported import formats. */}
            {item.hint ? (
              <Text style={styles.itemHint} numberOfLines={1}>
                {item.hint}
              </Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.inkFaint} />
        </>
      )}
    </Pressable>
  );

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onRequestClose} statusBarTranslucent navigationBarTranslucent>
      {/* The dark overlay is this view's own background and the view itself fades,
          the same structure the popups use, so the page behind always dims. */}
      {/* Re-measure safe-area insets in the modal's own window: on Android the
          root insets can read 0 inside a translucent Modal, which left the brand
          lockup pressed against the status bar. Fall back to the root insets. */}
      <SafeAreaProvider>
        <SafeAreaInsetsContext.Consumer>
          {(modalInsets) => {
            const topPad = Math.max(modalInsets?.top ?? 0, topInset);
            const bottomPad = Math.max(modalInsets?.bottom ?? 0, insets.bottom);
            return (
              <Animated.View style={[styles.container, { opacity }]}>
                <Pressable style={StyleSheet.absoluteFill} onPress={onRequestClose} />
                <Animated.View
                  style={[
                    styles.drawer,
                    {
                      width: drawerWidth,
                      paddingTop: topPad + spacing.xl + spacing.sm,
                      paddingBottom: bottomPad + spacing.lg,
                      transform: [{ translateX }],
                    },
                  ]}
                >
          <View style={styles.header}>
            <View style={styles.brand}>
              {brand ? (
                <View style={styles.lockup}>
                  <View style={styles.logoWrap}>
                    <Image source={require('../../assets/main_icon.png')} style={styles.logo} resizeMode="contain" />
                  </View>
                  <View style={styles.lockupText}>
                    <Text style={styles.appName} numberOfLines={1}>
                      <Text style={styles.appNameKey}>Key </Text>
                      <Text style={styles.appNameScripts}>Scripts</Text>
                    </Text>
                    {subtitle ? (
                      <Text style={styles.tagline} numberOfLines={1}>
                        {subtitle}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ) : (
                <Text style={styles.title} numberOfLines={1}>
                  {title || 'Key Scripts'}
                </Text>
              )}
              {badge || (subtitle && !brand) ? (
                <View style={styles.subRow}>
                  {badge ? (
                    <View style={[styles.badge, look && { backgroundColor: look.bg }]}>
                      <Text style={[styles.badgeText, look && { color: look.fg }]} numberOfLines={1}>
                        {badge}
                      </Text>
                    </View>
                  ) : null}
                  {subtitle && !brand ? (
                    <Text style={styles.subtitle} numberOfLines={1}>
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
            <Pressable onPress={onRequestClose} hitSlop={10} style={styles.closeBtn} accessibilityLabel="Close menu">
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <View style={styles.divider} />

          <View style={styles.items}>
            {items
              .filter((item) => !item.destructive)
              .map((item, idx, list) => {
                const showSection = item.section && (idx === 0 || list[idx - 1].section !== item.section);
                return (
                  <View key={item.key}>
                    {showSection ? (
                      <Text
                        style={[styles.sectionLabel, idx > 0 && styles.sectionLabelSpaced]}
                        accessibilityRole="header"
                      >
                        {item.section}
                      </Text>
                    ) : null}
                    {renderItem(item)}
                  </View>
                );
              })}
          </View>

          {showThemeToggle ? (
            <View style={[styles.items, { marginTop: spacing.xs }]}>
              <ThemeToggle />
            </View>
          ) : null}

          {items.some((item) => item.destructive) ? (
            <View style={styles.dangerZone}>
              <View style={styles.divider} />
              <View style={styles.items}>
                {items
                  .filter((item) => item.destructive)
                  .map((item) => renderItem(item))}
              </View>
            </View>
          ) : null}
        </Animated.View>
              </Animated.View>
            );
          }}
        </SafeAreaInsetsContext.Consumer>
      </SafeAreaProvider>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    container: { flex: 1, backgroundColor: c.scrim },
    drawer: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      backgroundColor: c.surface,
      // No shadow/elevation: it shows as a grey block while the menu fades.
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: c.line,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
    },
    brand: {
      flex: 1,
      gap: 6,
      paddingRight: spacing.sm,
    },
    title: {
      fontSize: 20,
      fontWeight: '800',
      letterSpacing: 0.2,
      color: c.ink,
    },
    lockup: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    logoWrap: {
      width: 46,
      height: 46,
      borderRadius: radius.lg,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    logo: { width: 34, height: 34 },
    lockupText: { flex: 1 },
    appName: { fontSize: 22, letterSpacing: -0.3, lineHeight: 26 },
    appNameKey: { fontWeight: '800', color: c.ink },
    appNameScripts: { fontWeight: '800', color: c.accent },
    tagline: { fontSize: 12, color: c.inkMuted, marginTop: 1 },
    subRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    badge: {
      backgroundColor: c.accentSoft,
      borderRadius: radius.pill,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    badgeText: { fontSize: 11, fontWeight: '700', color: c.accentDeep },
    subtitle: { flexShrink: 1, fontSize: 12, color: c.inkMuted },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.line,
      marginBottom: spacing.md,
    },
    items: {
      paddingHorizontal: spacing.md,
      gap: spacing.xs,
    },
    sectionLabel: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.9,
      textTransform: 'uppercase',
      color: c.inkFaint,
      paddingHorizontal: spacing.md,
      paddingBottom: 2,
    },
    sectionLabelSpaced: {
      marginTop: spacing.sm,
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
      borderRadius: radius.md,
    },
    itemPressed: { backgroundColor: c.surfaceMuted },
    dangerZone: { marginTop: 'auto' },
    itemIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemIconDestructive: { backgroundColor: c.dangerSoft },
    itemBody: { flex: 1 },
    itemText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.ink,
    },
    itemHint: {
      fontSize: 12,
      color: c.inkMuted,
      marginTop: 1,
    },
    itemControl: {
      flex: 1,
      alignItems: 'flex-end',
    },
    itemTextDestructive: { color: c.danger },
  }));
}