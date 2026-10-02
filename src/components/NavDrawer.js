import { useEffect, useState } from 'react';
import {
  Animated,
  BackHandler,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing, shadow } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const DRAWER_MAX_WIDTH = 320;
const DRAWER_WIDTH_RATIO = 0.84;

// Left-side navigation drawer. Opens with a smooth slide-in animation, closes on
// outside tap, Android back button, or the close button. Stays inside the safe
// area and is fully responsive on phones and tablets.
export function NavDrawer({ visible, onRequestClose, title, items = [] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(DRAWER_MAX_WIDTH, Math.round(width * DRAWER_WIDTH_RATIO));

  const [translateX] = useState(() => new Animated.Value(-drawerWidth));
  const [opacity] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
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
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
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

  if (!mounted) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onRequestClose} statusBarTranslucent>
      <View style={styles.container}>
        <Animated.View style={[styles.backdrop, { opacity }]} />
        <Pressable style={StyleSheet.absoluteFill} onPress={onRequestClose} />
        <Animated.View
          style={[
            styles.drawer,
            {
              width: drawerWidth,
              paddingTop: insets.top + spacing.lg,
              paddingBottom: insets.bottom + spacing.lg,
              transform: [{ translateX }],
            },
          ]}
        >
          <View style={styles.header}>
            <View style={styles.brand}>
              <Ionicons name="pencil" size={22} color={colors.accent} />
              <Text style={styles.title} numberOfLines={1}>
                {title || 'Key Scripts'}
              </Text>
            </View>
            <Pressable onPress={onRequestClose} hitSlop={10} style={styles.closeBtn}>
              <Ionicons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <View style={styles.divider} />

          <View style={styles.items}>
            {items.map((item) => (
              <Pressable
                key={item.key}
                onPress={() => {
                  // Items that render their own trailing control (item.node)
                  // handle themselves and keep the drawer open.
                  if (item.node) return;
                  onRequestClose();
                  item.onPress?.();
                }}
                style={({ pressed }) => [
                  styles.item,
                  item.destructive && styles.itemDestructive,
                  pressed && styles.itemPressed,
                ]}
                accessibilityRole={item.node ? undefined : 'button'}
                accessibilityLabel={item.node ? undefined : item.label}
                accessible={!item.node}
              >
                <View style={[styles.itemIcon, item.destructive && styles.itemIconDestructive]}>
                  <Ionicons
                    name={item.icon}
                    size={20}
                    color={item.destructive ? colors.danger : colors.accentDeep}
                  />
                </View>
                {item.node ? (
                  <View style={styles.itemControl}>{item.node}</View>
                ) : (
                  <Text style={[styles.itemText, item.destructive && styles.itemTextDestructive]}>
                    {item.label}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    container: { flex: 1 },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: c.scrim },
    drawer: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      backgroundColor: c.surface,
      ...shadow.card,
      shadowOpacity: 0.18,
      shadowRadius: 16,
      elevation: 16,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.md,
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flex: 1,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: c.ink,
      flex: 1,
    },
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
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 12,
      borderRadius: radius.md,
    },
    itemPressed: { backgroundColor: c.surfaceMuted },
    itemDestructive: {},
    itemIcon: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    itemIconDestructive: { backgroundColor: c.dangerSoft },
    itemText: {
      fontSize: 15,
      fontWeight: '600',
      color: c.ink,
    },
    itemControl: {
      flex: 1,
      alignItems: 'flex-end',
    },
    itemTextDestructive: { color: c.danger },
  }));
}