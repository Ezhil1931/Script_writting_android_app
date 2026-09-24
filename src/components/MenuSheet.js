import { Text, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native';
import { colors, radius, spacing } from '../theme/colors';

export function MenuSheet({ visible, title, options = [], onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity
          activeOpacity={1}
          style={styles.sheet}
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
                <Text style={[styles.rowText, opt.destructive && styles.rowTextDanger]}>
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

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.md,
    paddingBottom: 32,
    paddingHorizontal: spacing.md,
  },
  title: {
    fontSize: 13,
    color: colors.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 1,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
  },
  row: {
    paddingVertical: 14,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  rowDanger: {},
  rowText: {
    fontSize: 16,
    color: colors.ink,
  },
  rowTextDanger: {
    color: colors.danger,
    fontWeight: '600',
  },
});