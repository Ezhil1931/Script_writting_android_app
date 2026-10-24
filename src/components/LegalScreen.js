// LegalScreen — shared, read-only layout for the in-app legal documents
// (Privacy Policy and Terms & Conditions). It matches the About screen: a back
// button header plus one scrollable card of long-form text, so the documents
// read consistently anywhere in the app.
import { router } from 'expo-router';
import * as Linking from 'expo-linking';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;

export function LegalScreen({ title, updated, intro, sections = [] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.md * 2);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>{title}</Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.body} bounces={false}>
        <View style={[styles.card, { width: contentWidth }]}>
          {updated ? <Text style={styles.updated}>{updated}</Text> : null}
          {intro ? <Text style={styles.intro}>{intro}</Text> : null}

          {sections.map((section, i) => (
            <View key={section.heading ?? i} style={styles.section}>
              {section.heading ? <Text style={styles.heading}>{section.heading}</Text> : null}
              {(section.paragraphs ?? []).map((paragraph, j) => (
                <Text key={j} style={styles.paragraph}>
                  {paragraph}
                </Text>
              ))}
              {(section.bullets ?? []).length > 0 ? (
                <View style={styles.bullets}>
                  {section.bullets.map((bullet, j) => (
                    <View key={j} style={styles.bulletRow}>
                      <Text style={styles.bulletDot}>•</Text>
                      <Text style={styles.bulletText}>{bullet}</Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {(section.links ?? []).length > 0 ? (
                <View style={styles.links}>
                  {section.links.map((link) => (
                    <Pressable
                      key={link.url}
                      style={({ pressed }) => [styles.linkRow, pressed && styles.linkPressed]}
                      onPress={() => Linking.openURL(link.url)}
                      accessibilityRole="link"
                    >
                      <Text style={styles.linkText}>{link.label}</Text>
                      <Ionicons name="open-outline" size={14} color={colors.accent} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {section.callout ? (
                <View style={styles.callout}>
                  <Ionicons name="warning-outline" size={18} color={colors.danger} />
                  <Text style={styles.calloutText}>{section.callout}</Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    safe: { flex: 1, backgroundColor: c.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.sm,
      gap: spacing.sm,
    },
    backBtn: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
    },
    headerTitleWrap: { flex: 1, alignItems: 'center' },
    headerTitle: { fontSize: 16, fontWeight: '700', color: c.ink },
    headerSpacer: { width: 40 },
    body: { padding: spacing.lg, alignItems: 'center' },
    card: {
      alignSelf: 'center',
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: spacing.xl,
    },
    updated: {
      fontSize: 12,
      fontWeight: '600',
      color: c.inkMuted,
      marginBottom: spacing.md,
    },
    intro: {
      fontSize: 14,
      color: c.ink,
      lineHeight: 21,
      marginBottom: spacing.lg,
    },
    section: { marginBottom: spacing.lg, alignSelf: 'stretch' },
    heading: {
      fontSize: 15,
      fontWeight: '800',
      color: c.ink,
      marginBottom: spacing.xs,
    },
    paragraph: {
      fontSize: 14,
      color: c.ink,
      lineHeight: 21,
      marginBottom: spacing.sm,
    },
    bullets: { gap: spacing.sm, marginTop: 2 },
    bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    bulletDot: { fontSize: 14, lineHeight: 20, color: c.accent },
    bulletText: { flex: 1, fontSize: 14, color: c.ink, lineHeight: 20 },
    links: { gap: spacing.sm, marginTop: spacing.sm },
    linkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 10,
    },
    linkPressed: { opacity: 0.7 },
    linkText: { flex: 1, fontSize: 13, fontWeight: '600', color: c.accentDeep },
    callout: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginTop: spacing.sm,
      backgroundColor: c.dangerSoft,
      borderRadius: radius.md,
      padding: spacing.md,
    },
    calloutText: { flex: 1, fontSize: 13, fontWeight: '600', color: c.danger, lineHeight: 19 },
  }));
}
