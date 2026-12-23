import Constants from 'expo-constants';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { addBigTestScripts } from '../dev/bigTestScript';
import { isAdPrivacyOptionsRequired, showAdPrivacyOptions } from '../services/adMobService';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 520;
const MOBILE_GUIDE_URL = 'https://keyscripts.netlify.app/mobile-guide';

function openUrl(url) {
  Linking.openURL(url).catch(() => {
    Alert.alert('Could not open link', `Open this address in your browser: ${url}`);
  });
}

function SectionLabel({ children, styles }) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

function LinkRow({ icon, label, sublabel, trailingIcon = 'open-outline', onPress, divider = false, styles, colors }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      style={({ pressed }) => [styles.row, divider && styles.rowDivider, pressed && styles.rowPressed]}
    >
      <View style={styles.rowIcon}>
        <Ionicons name={icon} size={18} color={colors.ink} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowLabel} numberOfLines={1}>{label}</Text>
        {sublabel ? (
          <Text style={styles.rowSublabel} numberOfLines={1}>{sublabel}</Text>
        ) : null}
      </View>
      <Ionicons name={trailingIcon} size={15} color={colors.inkFaint} />
    </Pressable>
  );
}

export default function AboutScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const contentWidth = Math.min(CONTENT_MAX_WIDTH, width - spacing.md * 2);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const appName = Constants.expoConfig?.name ?? 'Key Scripts';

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

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <AppHeader title="About" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[styles.column, { width: contentWidth }]}>
          {/* Hero */}
          <View style={styles.hero}>
            <View style={styles.logoWrap}>
              <Image
                source={require('../../assets/menu_icon.png')}
                style={styles.logo}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.appName}>{appName}</Text>
            <Text style={styles.tagline}>Write professional screenplays on the go</Text>
            <View style={styles.versionPill}>
              <Text style={styles.versionText}>Version {version}</Text>
            </View>
          </View>

          {/* Overview */}
          <SectionLabel styles={styles}>Overview</SectionLabel>
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              A mobile-first writing app with five formats: Film, TV Multi-Cam, AV (two-column),
              Stage Play, and Audio Drama. Export to PDF, FDX, Fountain, DOCX, TXT, HTML, and
              .keyscript, and import .fdx or .keyscript files.
            </Text>
            <LinkRow
              icon="book-outline"
              label="Mobile Guide"
              sublabel="Tips and format walkthrough"
              onPress={() => openUrl(MOBILE_GUIDE_URL)}
              divider
              styles={styles}
              colors={colors}
            />
          </View>

          {/* Developer */}
          <SectionLabel styles={styles}>Developer</SectionLabel>
          <View style={styles.card}>
            <View style={styles.devRow}>
              <View style={styles.devAvatar}>
                <Ionicons name="person-outline" size={18} color={colors.accentDeep} />
              </View>
              <View style={styles.rowBody}>
                <Text style={styles.rowLabel}>Ezhil</Text>
                <Text style={styles.rowSublabel}>Creator &amp; Developer</Text>
              </View>
            </View>
            <LinkRow
              icon="mail-outline"
              label="Email"
              sublabel="indie.craft.app@gmail.com"
              onPress={() => openUrl('mailto:indie.craft.app@gmail.com')}
              divider
              styles={styles}
              colors={colors}
            />
            <LinkRow
              icon="logo-github"
              label="GitHub"
              onPress={() => openUrl('https://github.com/Ezhil1931')}
              divider
              styles={styles}
              colors={colors}
            />
            <LinkRow
              icon="globe-outline"
              label="Portfolio"
              onPress={() => openUrl('https://ezhil-portfolio.netlify.app/')}
              divider
              styles={styles}
              colors={colors}
            />
          </View>

          {/* Advertising */}
          <SectionLabel styles={styles}>Advertising</SectionLabel>
          <View style={styles.card}>
            <Text style={styles.bodyText}>
              Key Scripts shows ads from Google AdMob: a labeled ad card on Home and optional
              rewarded videos that activate or extend Pro Pass by 8 hours. Standard exports are
              free. Pro Pass unlocks FDX and Keyscript exports, Locations, Sets, Props, Characters,
              and Past Drafts. Your scripts are never shared with advertisers.
            </Text>
            <LinkRow
              icon="options-outline"
              label="Ad personalisation settings"
              onPress={() => openUrl('https://myadsettings.google.com/')}
              divider
              styles={styles}
              colors={colors}
            />
            {privacyChoices ? (
              <LinkRow
                icon="shield-checkmark-outline"
                label="Ad privacy choices"
                trailingIcon="chevron-forward"
                onPress={() => showAdPrivacyOptions()}
                divider
                styles={styles}
                colors={colors}
              />
            ) : null}
          </View>

          {/* Legal */}
          <SectionLabel styles={styles}>Legal</SectionLabel>
          <View style={styles.card}>
            <LinkRow
              icon="shield-checkmark-outline"
              label="Privacy Policy"
              onPress={() => openUrl('https://keyscripts.netlify.app/privacy')}
              styles={styles}
              colors={colors}
            />
            <LinkRow
              icon="reader-outline"
              label="Terms & Conditions"
              onPress={() => openUrl('https://keyscripts.netlify.app/terms')}
              divider
              styles={styles}
              colors={colors}
            />
          </View>

          <Text style={styles.footer}>
            © {new Date().getFullYear()} Ezhil · {appName}. All rights reserved.
          </Text>

          {/* DEVELOPMENT ONLY: never shown in release builds. */}
          {__DEV__ ? <DevBigScriptButton /> : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// DEVELOPMENT ONLY: adds big test scripts for performance testing.
function DevBigScriptButton() {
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
      style={({ pressed }) => [styles.devBtn, pressed && styles.rowPressed]}
      onPress={add}
      disabled={busy}
      accessibilityRole="button"
    >
      <Ionicons name="flask-outline" size={16} color={colors.accentDeep} />
      <Text style={styles.devBtnText}>
        {busy ? 'Adding…' : 'Add big test scripts, all formats (dev only)'}
      </Text>
    </Pressable>
  );
}

const makeStyles = (c) => ({
  safe: {
    flex: 1,
    backgroundColor: c.background,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingTop: 0,
    paddingBottom: spacing.xl + spacing.md,
    alignItems: 'center',
  },
  column: {
    alignSelf: 'center',
  },
  hero: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
    marginBottom: spacing.xs,
  },
  logoWrap: {
    width: 76,
    height: 76,
    borderRadius: radius.lg,
    backgroundColor: c.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  logo: {
    width: 54,
    height: 54,
  },
  appName: {
    fontSize: 22,
    fontWeight: '700',
    color: c.ink,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  tagline: {
    fontSize: 13,
    color: c.inkMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  versionPill: {
    marginTop: spacing.sm + 2,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  versionText: {
    fontSize: 11,
    fontWeight: '600',
    color: c.inkMuted,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: c.inkFaint,
    marginTop: spacing.md,
    marginBottom: spacing.xs + 2,
    marginLeft: spacing.xs,
  },
  card: {
    backgroundColor: c.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    overflow: 'hidden',
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 20,
    color: c.inkMuted,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  devRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  devAvatar: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
  },
  rowPressed: {
    backgroundColor: c.surfaceMuted,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: c.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    gap: 1,
  },
  rowLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: c.ink,
  },
  rowSublabel: {
    fontSize: 12,
    color: c.inkMuted,
  },
  footer: {
    fontSize: 11,
    color: c.inkFaint,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  devBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    backgroundColor: c.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  devBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: c.accentDeep,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
