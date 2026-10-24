import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme/colors';

const CONTENT_MAX_WIDTH = 560;

export default function AboutScreen() {
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.lg * 2);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const appName = Constants.expoConfig?.name ?? 'Key Scripts';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>About</Text>
        </View>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.body} bounces={false}>
        <View style={[styles.card, { width: contentWidth }]}>
          <View style={styles.logoWrap}>
            <Image source={require('../../assets/main_icon.png')} style={styles.logo} resizeMode="contain" />
          </View>

          <Text style={styles.appName}>{appName}</Text>
          <Text style={styles.tagline}>Write professional screenplays on the go</Text>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Ionicons name="information-circle-outline" size={20} color={colors.accentDeep} />
            </View>
            <View style={styles.infoBody}>
              <Text style={styles.infoLabel}>Description</Text>
              <Text style={styles.infoValue}>
                A mobile-first screenplay app with industry-standard formatting. Write scene headings,
                action, character, dialogue, parentheticals, transitions and shots, and export to PDF,
                FDX and Fountain.
              </Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Ionicons name="pricetag-outline" size={20} color={colors.accentDeep} />
            </View>
            <View style={styles.infoBody}>
              <Text style={styles.infoLabel}>Version</Text>
              <Text style={styles.infoValue}>{version}</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Ionicons name="person-outline" size={20} color={colors.accentDeep} />
            </View>
            <View style={styles.infoBody}>
              <Text style={styles.infoLabel}>Developer</Text>
              <Text style={styles.infoValue}>Ezhil</Text>

              <Pressable
                style={styles.linkRow}
                onPress={() => Linking.openURL('https://github.com/Ezhil1931')}
                accessibilityRole="link"
              >
                <Ionicons name="logo-github" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>GitHub</Text>
                <Ionicons name="open-outline" size={14} color={colors.inkFaint} />
              </Pressable>

              <Pressable
                style={styles.linkRow}
                onPress={() => Linking.openURL('https://ezhil-portfolio.netlify.app/')}
                accessibilityRole="link"
              >
                <Ionicons name="globe-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>Portfolio</Text>
                <Ionicons name="open-outline" size={14} color={colors.inkFaint} />
              </Pressable>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Ionicons name="shield-checkmark-outline" size={20} color={colors.accentDeep} />
            </View>
            <View style={styles.infoBody}>
              <Text style={styles.infoLabel}>Copyright</Text>
              <Text style={styles.infoValue}>© {new Date().getFullYear()} Ezhil · Key Scripts. All rights reserved.</Text>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Ionicons name="document-text-outline" size={20} color={colors.accentDeep} />
            </View>
            <View style={styles.infoBody}>
              <Text style={styles.infoLabel}>Legal</Text>

              <Pressable
                style={styles.linkRow}
                onPress={() => router.push('/privacy')}
                accessibilityRole="button"
              >
                <Ionicons name="shield-checkmark-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>Privacy Policy</Text>
                <Ionicons name="chevron-forward" size={14} color={colors.inkFaint} />
              </Pressable>

              <Pressable
                style={styles.linkRow}
                onPress={() => router.push('/terms')}
                accessibilityRole="button"
              >
                <Ionicons name="reader-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>Terms & Conditions</Text>
                <Ionicons name="chevron-forward" size={14} color={colors.inkFaint} />
              </Pressable>
            </View>
          </View>

          <View style={styles.infoRow}>
            <View style={styles.infoIcon}>
              <Ionicons name="megaphone-outline" size={20} color={colors.accentDeep} />
            </View>
            <View style={styles.infoBody}>
              <Text style={styles.infoLabel}>Advertising</Text>
              <Text style={styles.infoValue}>
                Key Scripts contains ads. A short video ad from Google AdMob can play before you
                export a file - it is optional, and you can always export for free. Your scripts are
                never shared with advertisers.
              </Text>

              <Pressable
                style={styles.linkRow}
                onPress={() => Linking.openURL('https://myadsettings.google.com/')}
                accessibilityRole="link"
              >
                <Ionicons name="options-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>Ad personalisation settings</Text>
                <Ionicons name="open-outline" size={14} color={colors.inkFaint} />
              </Pressable>
            </View>
          </View>        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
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
    backgroundColor: colors.surfaceMuted,
  },
  headerTitleWrap: { flex: 1, alignItems: 'center' },
  headerTitle: { fontSize: 16, fontWeight: '600', color: colors.ink },
  headerSpacer: { width: 40 },
  body: {
    padding: spacing.lg,
    alignItems: 'center',
  },
  card: {
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
  },
  logoWrap: {
    width: 96,
    height: 96,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  logo: { width: 72, height: 72 },
  appName: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 13,
    color: colors.inkMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.line,
    alignSelf: 'stretch',
    marginVertical: spacing.lg,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    alignSelf: 'stretch',
    marginBottom: spacing.lg,
  },
  infoIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  infoBody: { flex: 1 },
  infoLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    color: colors.inkMuted,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    color: colors.ink,
    lineHeight: 20,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  linkText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: colors.accentDeep,
  },
});