import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { radius, spacing } from '../theme/colors';
import { FONT_REGULAR } from '../theme/fonts';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const sections = [
  { name: 'Exports', features: [
  { icon: 'document-text-outline', title: 'Export Final Draft', extension: '.fdx', description: 'Keep editing your script in Final Draft.' },
  { icon: 'archive-outline', title: 'Export Key Scripts Backup', extension: '.keyscript', description: 'Back up your whole project in one file: the screenplay, script notes, characters, locations, props and scene details.' },
  ] },
  { name: 'Script tools', features: [
  { icon: 'location-outline', title: 'Locations', description: 'Track where each scene takes place.' },
  { icon: 'film-outline', title: 'Sets', description: 'List the sets used in your script.' },
  { icon: 'cube-outline', title: 'Props', description: 'Keep track of the props each scene needs.' },
  { icon: 'people-outline', title: 'Characters', description: 'Manage character profiles and relationships.' },
  { icon: 'stats-chart-outline', title: 'Script Details', description: 'See timing or cast stats for your script format.' },
  { icon: 'time-outline', title: 'Past Drafts', description: 'View and restore auto-saved backups of your script.' },
  ] },
];

export const IncludedProFeatures = memo(function IncludedProFeatures() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.seal}>
          <Ionicons name="diamond-outline" size={20} color={colors.proGold} accessible={false} />
        </View>
        <Text accessibilityRole="header" style={styles.title}>Included Pro Features</Text>
      </View>
      {sections.map(({ name, features }) => (
        <View key={name} style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text accessibilityRole="header" style={styles.sectionName}>{name}</Text>
            <View style={styles.rule} />
          </View>
          {features.map(({ icon, title, extension, description }) => (
            <View key={title} accessible accessibilityLabel={`${title}${extension ? ` (${extension})` : ''}. ${description}`} style={styles.row}>
              <Ionicons name={icon} size={22} color={colors.proGold} accessible={false} />
              <View style={styles.copy}>
                <View style={styles.titleRow}>
                  <Text style={styles.label}>{title}</Text>
                  {extension && <View style={styles.tag}><Text style={styles.extension}>{extension}</Text></View>}
                </View>
                <Text style={styles.description}>{description}</Text>
              </View>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
});

const makeStyles = c => ({
  card: { backgroundColor: c.surface, borderRadius: radius.lg, borderColor: c.line, borderWidth: 1, overflow: 'hidden', paddingBottom: spacing.sm },
  heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: c.proTint },
  seal: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: c.surface },
  title: { flex: 1, color: c.ink, fontWeight: '700', fontSize: 15 },
  section: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  sectionName: { color: c.proGold, fontWeight: '700', fontSize: 11, letterSpacing: 1, textTransform: 'uppercase' },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: c.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  copy: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  description: { color: c.inkMuted, fontSize: 12, lineHeight: 17 },
  label: { flexShrink: 1, color: c.ink, fontWeight: '600', fontSize: 13 },
  tag: { backgroundColor: c.surfaceMuted, borderRadius: radius.sm, paddingHorizontal: spacing.xs, paddingVertical: 1 },
  extension: { color: c.inkMuted, fontFamily: FONT_REGULAR, fontSize: 11 },
});
