import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { isAdPrivacyOptionsRequired, showAdPrivacyOptions } from '../services/adMobService';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { addBigTestScripts } from '../dev/bigTestScript';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
import { Ionicons } from '@expo/vector-icons';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;
const MOBILE_GUIDE_URL = 'https://keyscripts.netlify.app/mobile-guide';

async function openMobileGuide() {
  try {
    await Linking.openURL(MOBILE_GUIDE_URL);
  } catch {
    Alert.alert('Could not open the guide', `Open this address in your browser: ${MOBILE_GUIDE_URL}`);
  }
}

export default function AboutScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.lg * 2);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  // Show "Ad privacy choices" only when Google requires it for this user.
  const [privacyChoices, setPrivacyChoices] = useState(false);
  useEffect(() => {
    let alive = true;
    isAdPrivacyOptionsRequired().then((required) => {
      if (alive) setPrivacyChoices(required);
    });
    return () => {
      alive = false;
    };
  }, []);
  const appName = Constants.expoConfig?.name ?? 'Key Scripts';

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader title="About" onBack={() => router.back()} />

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
                A mobile-first writing app with five formats: Film, TV Multi-cam, AV (two-column),
                Stage Play and Audio Drama. Export to PDF, FDX, Fountain, DOCX, TXT, HTML and
                .keyscript, and import .fdx or .keyscript files.
              </Text>
              <Pressable style={styles.linkRow} onPress={openMobileGuide} accessibilityRole="link">
                <Ionicons name="book-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>Mobile Guide</Text>
                <Ionicons name="open-outline" size={14} color={colors.inkFaint} />
              </Pressable>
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

              {/* Contact / privacy point of contact (same address as the
                  privacy policy and the Google Play listing). */}
              <Pressable
                style={styles.linkRow}
                onPress={() => Linking.openURL('mailto:indie.craft.app@gmail.com')}
                accessibilityRole="link"
              >
                <Ionicons name="mail-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>indie.craft.app@gmail.com</Text>
                <Ionicons name="open-outline" size={14} color={colors.inkFaint} />
              </Pressable>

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
                onPress={() => Linking.openURL('https://keyscripts.netlify.app/privacy')}
                accessibilityRole="link"
              >
                <Ionicons name="shield-checkmark-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>Privacy Policy</Text>
                <Ionicons name="open-outline" size={14} color={colors.inkFaint} />
              </Pressable>

              <Pressable
                style={styles.linkRow}
                onPress={() => Linking.openURL('https://keyscripts.netlify.app/terms')}
                accessibilityRole="link"
              >
                <Ionicons name="reader-outline" size={16} color={colors.accentDeep} />
                <Text style={styles.linkText}>Terms & Conditions</Text>
                <Ionicons name="open-outline" size={14} color={colors.inkFaint} />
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
                Key Scripts contains ads from Google AdMob: an ad card in the Home script list, marked
                &quot;Ad&quot;, and optional video ads. Watch a video to activate or extend Pro Pass by 8 hours.
                Standard exports are free. FDX and Keyscript exports require an active Pro Pass.
                Your scripts are never shared with advertisers.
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

              {/* Google's consent form again, to change the choice made on
                  first launch (only where Google requires it). */}
              {privacyChoices ? (
                <Pressable
                  style={styles.linkRow}
                  onPress={() => showAdPrivacyOptions()}
                  accessibilityRole="button"
                >
                  <Ionicons name="shield-checkmark-outline" size={16} color={colors.accentDeep} />
                  <Text style={styles.linkText}>Ad privacy choices</Text>
                  <Ionicons name="chevron-forward" size={14} color={colors.inkFaint} />
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>

        {/* DEVELOPMENT ONLY: never shown in release builds. */}
        {__DEV__ ? <DevBigScriptButton width={contentWidth} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}

// DEVELOPMENT ONLY: adds a big film script for performance testing.
function DevBigScriptButton({ width }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const [busy, setBusy] = useState(false);
  const add = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const added = await addBigTestScripts(db, 400);
      const total = added.reduce((sum, a) => sum + a.lines, 0);
      Alert.alert(
        'Big test scripts added',
        `${added.length} scripts (one per format), ${total.toLocaleString()} lines in all. Find them on Home.`
      );
    } catch (e) {
      Alert.alert('Could not add the test script', e?.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable
      style={[styles.linkRow, { width, alignSelf: 'center', marginTop: spacing.lg }]}
      onPress={add}
      disabled={busy}
      accessibilityRole="button"
    >
      <Ionicons name="flask-outline" size={16} color={colors.accentDeep} />
      <Text style={styles.linkText}>{busy ? 'Adding…' : 'Add big test scripts, all formats (dev only)'}</Text>
    </Pressable>
  );
}

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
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
  headerTitle: { fontSize: 16, fontWeight: '600', color: c.ink },
  headerSpacer: { width: 40 },
  body: {
    padding: spacing.lg,
    alignItems: 'center',
  },
  card: {
    alignSelf: 'center',
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    alignItems: 'center',
  },
  logoWrap: {
    width: 96,
    height: 96,
    borderRadius: radius.lg,
    backgroundColor: c.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  logo: { width: 72, height: 72 },
  appName: {
    fontSize: 20,
    fontWeight: '700',
    color: c.ink,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 13,
    color: c.inkMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: c.line,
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
    backgroundColor: c.accentSoft,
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
    color: c.inkMuted,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    color: c.ink,
    lineHeight: 20,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  linkText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: c.accentDeep,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
