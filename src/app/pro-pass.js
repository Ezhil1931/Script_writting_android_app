import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Fragment, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
import { IncludedProFeatures } from '../components/IncludedProFeatures';
import { ProPassAdPopup } from '../components/ProPassAdPopup';
import { ProPassUnlockedModal } from '../components/ProPassUnlockedModal';
import { useRewardedProPass } from '../hooks/useRewardedProPass';
import { ACTIVATE_PASS_LABEL, EXTEND_PASS_LABEL } from '../utils/proPassLabels';
import { preloadRewardedAd } from '../services/adMobService';
import {
  IS_TEST_PASS_BUILD,
  emptyState,
  readPassState,
  savePassState,
  syncPassState,
} from '../services/proPassStorage';
import { radius, spacing } from '../theme/colors';
import { FONT_BOLD } from '../theme/fonts';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import {
  MAX_ADS_PER_CYCLE,
  MAX_PASS_MS,
  MAX_PASS_SECONDS,
  REWARD_MS,
  cooldownRemainingMs,
  formatPassShort,
  formatPassTime,
  remainingSeconds,
} from '../utils/passTime';

export default function ProPassScreen() {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const flow = useRewardedProPass();
  const [state, setState] = useState(emptyState());
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [helper, setHelper] = useState('');
  const [rollback, setRollback] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);

  const seconds = remainingSeconds(state.proExpiry, now);
  const clock = formatPassTime(seconds);
  const rewardHours = Math.round(REWARD_MS / 3600000);
  const maxHours = Math.round(MAX_PASS_MS / 3600000);
  const active = seconds > 0;
  const capped = active && state.adsWatchedCount >= MAX_ADS_PER_CYCLE;
  const cooldownMs = cooldownRemainingMs(state.lastAdWatchedAt, now);
  const cooldown = active && !capped && cooldownMs > 0;
  const adReady = !active || (state.adsWatchedCount < MAX_ADS_PER_CYCLE && !cooldown);
  const disabled = !loaded || busy || flow.busy || rollback || capped || cooldown;


  async function refresh() {
    const stamp = Date.now();
    const saved = await readPassState();
    const synced = syncPassState(saved, stamp);
    const changed = synced.rollback || synced.expiredNow
      || synced.state.lastSeenTime !== saved.lastSeenTime
      || synced.state.adsWatchedCount !== saved.adsWatchedCount
      || synced.state.proExpiry !== saved.proExpiry;
    if (changed) await savePassState(synced.state);
    if (!mounted.current) return synced;
    setState(synced.state);
    setRollback(synced.rollback);
    setNow(stamp);
    setLoaded(true);
    return synced;
  }

  useEffect(() => {
    mounted.current = true;
    refresh().catch(() => {
      if (mounted.current) {
        setLoaded(true);
        setHelper('Could not load your pass. Reopen this screen to retry.');
      }
    });
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    const tick = () => {
      const stamp = Date.now();
      setNow(stamp);
      setState(current => {
        const synced = syncPassState(current, stamp);
        if (synced.rollback !== rollback) setRollback(synced.rollback);
        const changed = synced.rollback || synced.expiredNow
          || synced.state.lastSeenTime !== current.lastSeenTime
          || synced.state.adsWatchedCount !== current.adsWatchedCount
          || synced.state.proExpiry !== current.proExpiry;
        if (changed) savePassState(synced.state).catch(() => {});
        return changed ? synced.state : current;
      });
    };
    const timer = setInterval(tick, 1000);
    const sub = AppState.addEventListener('change', next => { if (next === 'active') tick(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [rollback]);

  useEffect(() => {
    if (adReady && !busy && !rollback && loaded) preloadRewardedAd();
  }, [adReady, busy, rollback, loaded, state.adsWatchedCount, active]);

  async function resetTestPass() {
    if (!IS_TEST_PASS_BUILD || !active || pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await savePassState(emptyState());
      if (mounted.current) {
        setState(emptyState());
        setRollback(false);
        setNow(Date.now());
      }
    } catch {
      if (mounted.current) setHelper('Could not reset your test pass. Please try again.');
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function watchAd() {
    if (disabled) return;
    const granted = await flow.run();
    if (!granted || !mounted.current) return;
    await refresh();
  }

  const buttonLabel = flow.busy
    ? 'Loading video…'
    : rollback
      ? 'Time Check Failed'
      : capped
        ? '24-Hour Limit Reached'
        : cooldown
          ? `Next boost in ${formatPassShort(cooldownMs)}`
          : active
            ? EXTEND_PASS_LABEL
            : ACTIVATE_PASS_LABEL;

  return (
    <SafeAreaView style={styles.page}>
      <AppHeader title="Pro Pass" onBack={() => router.back()} />
      <ScrollView style={styles.scroll} contentContainerStyle={[styles.column, styles.content]} bounces={false} overScrollMode="never">
        <View style={styles.card}>
          <View style={styles.timerHeading}>
            <Ionicons name="diamond-outline" size={15} color={colors.proGold} accessible={false} />
            <Text accessibilityRole="header" style={styles.status}>{active ? 'Pro Pass Active' : 'Pro Pass Inactive'}</Text>
          </View>
          {IS_TEST_PASS_BUILD && (
            <Pressable accessibilityRole="button" accessibilityLabel="Reset test Pro Pass" disabled={!active || busy}
              accessibilityState={{ disabled: !active || busy }} onPress={resetTestPass} style={styles.testReset}>
              <Ionicons name="refresh-outline" size={17} color={active && !busy ? colors.proGold : colors.inkFaint} />
            </Pressable>
          )}
          <View accessible accessibilityRole="timer" accessibilityLabel={`Time remaining: ${clock}`} style={styles.clock}>
            {clock.split(':').map((pair, i) => (
              <Fragment key={i}>
                {i > 0 && <Text style={styles.colon}>:</Text>}
                <View style={styles.tile}>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={styles.digits}>{pair}</Text>
                </View>
              </Fragment>
            ))}
          </View>
          <Text style={styles.subtitle}>Unlock industry exports &amp; planning tools via rewarded ads</Text>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${seconds / MAX_PASS_SECONDS * 100}%` }]} />
          </View>
        </View>

        <IncludedProFeatures />
      </ScrollView>
      <View style={[styles.column, styles.footer]}>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled, busy: busy || flow.busy }} disabled={disabled}
          onPress={watchAd} style={({ pressed }) => [styles.button, !disabled && styles.buttonActive, disabled && styles.disabled, pressed && styles.pressed]}>
          <Text style={[styles.buttonText, !disabled && styles.buttonTextActive, disabled && styles.disabledText]}>{buttonLabel}</Text>
        </Pressable>
        <Text style={styles.buttonHint}>Each video activates Pro Pass for {rewardHours} hrs, stacking up to {maxHours} hrs</Text>
        {rollback || helper ? (
          <Text accessibilityLiveRegion="polite" style={styles.helper}>
            {rollback ? 'Device clock moved back. Correct the time to use Pro Pass.' : helper}
          </Text>
        ) : null}
      </View>
      <ProPassAdPopup
        visible={flow.popup === 'offline'}
        variant="offline"
        onClose={flow.closePopup}
      />
      <ProPassAdPopup
        visible={flow.popup === 'noAd'}
        variant="noAd"
        onClose={flow.closePopup}
        onRetry={() => { flow.closePopup(); return watchAd(); }}
      />
      {flow.reward ? (
        <ProPassUnlockedModal
          seconds={flow.reward.afterSeconds}
          reward={flow.reward}
          onClose={flow.closeReward}
        />
      ) : null}
    </SafeAreaView>
  );
}

const makeStyles = c => ({
  page: { flex: 1, backgroundColor: c.background },
  scroll: { flex: 1 },
  column: { width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: spacing.md },
  content: { gap: spacing.sm, paddingBottom: spacing.xs },
  footer: { paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
  subtitle: { color: c.inkMuted, fontSize: 12, textAlign: 'center', marginHorizontal: spacing.md, marginBottom: spacing.md },
  card: { paddingTop: spacing.md, paddingBottom: spacing.md, overflow: 'hidden', backgroundColor: c.surface, borderColor: c.line, borderWidth: 1, borderRadius: radius.lg },
  timerHeading: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm, borderRadius: radius.pill, backgroundColor: c.proTint },
  status: { flexShrink: 1, color: c.proGold, fontSize: 12, fontWeight: '600' },
  testReset: { position: 'absolute', top: 0, right: spacing.xs, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  clock: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginVertical: spacing.sm, marginHorizontal: spacing.md, gap: spacing.xs },
  tile: { width: 48, flexShrink: 1, aspectRatio: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: c.surfaceMuted, borderRadius: radius.sm },
  digits: { width: '100%', textAlign: 'center', color: c.ink, fontFamily: FONT_BOLD, fontVariant: ['tabular-nums'], fontSize: 28, includeFontPadding: false },
  colon: { textAlign: 'center', color: c.proGold, fontFamily: FONT_BOLD, fontSize: 18, includeFontPadding: false },
  track: { height: 3, marginHorizontal: spacing.lg, backgroundColor: c.surfaceMuted, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: c.proGold },
  button: { alignItems: 'center', justifyContent: 'center', minHeight: 48, padding: spacing.sm, borderRadius: radius.pill, backgroundColor: c.ink },
  buttonActive: { backgroundColor: c.proTint, borderWidth: 1, borderColor: c.proGold },
  buttonText: { color: c.surface, fontSize: 14, fontWeight: '600', textAlign: 'center' },
  buttonTextActive: { color: c.proGold },
  disabled: { backgroundColor: c.surfaceMuted, borderWidth: 0 },
  disabledText: { color: c.inkMuted },
  pressed: { opacity: 0.85 },
  helper: { color: c.inkMuted, textAlign: 'center', marginTop: spacing.sm, fontSize: 10 },
  buttonHint: { color: c.inkMuted, textAlign: 'center', marginTop: spacing.xs, fontSize: 11 },
});
