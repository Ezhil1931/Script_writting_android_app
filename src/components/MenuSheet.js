import { Text, TouchableOpacity, Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// A row renders an icon badge only when the option supplies one; options
// without `icon` keep the previous text-only look, so existing callers are
// unaffected.
export function MenuSheet({ visible, title, options = [], onClose }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity
          activeOpacity={1}
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + spacing.md, 32) }]}
          onPress={() => {}}
        >
          {title ? <Text style={styles.title}>{title}</Text> : null}
          <ScrollView bounces={false}>
            {options.map((opt, i) => (
              <TouchableOpacity
                key={i}
                style={[styles.row, opt.destructive && styles.rowDanger]}
                onPress={() => {
                  onClose();
                  opt.onPress?.();
                }}
              >
                {opt.icon ? (
                  <View style={[styles.rowIcon, opt.destructive && styles.rowIconDanger]}>
                    <Ionicons
                      name={opt.icon}
                      size={17}
                      color={opt.destructive ? colors.danger : colors.accentDeep}
                    />
                  </View>
                ) : null}
                <Text
                  style={[styles.rowText, opt.destructive && styles.rowTextDanger, opt.icon && styles.rowTextIcon]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    backdrop: {
      flex: 1,
      backgroundColor: c.scrim,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.lg,
      borderTopRightRadius: radius.lg,
      paddingTop: spacing.md,
      paddingBottom: 32,
      paddingHorizontal: spacing.md,
    },
    title: {
      fontSize: 13,
      color: c.inkMuted,
      textTransform: 'uppercase',
      letterSpacing: 1,
      paddingHorizontal: spacing.sm,
      paddingBottom: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 14,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
    },
    rowDanger: {},
    rowIcon: {
      width: 34,
      height: 34,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
    },
    rowIconDanger: {
      backgroundColor: c.dangerSoft,
    },
    rowText: {
      fontSize: 16,
      color: c.ink,
    },
    rowTextIcon: {
      flex: 1,
    },
    rowTextDanger: {
      color: c.danger,
      fontWeight: '600',
    },
  }));
}