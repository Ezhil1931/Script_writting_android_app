import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { CLOCK_TOLERANCE_MS, MAX_ADS_PER_CYCLE, MAX_PASS_MS, REWARD_MS, remainingSeconds } from '../utils/passTime';

// Isolate test pass storage and enable the reset button in test builds.
export const IS_TEST_PASS_BUILD = __DEV__ || process.env.EXPO_PUBLIC_USE_TEST_ADS === '1';

// expo-secure-store keeps this value encrypted with the device's hardware key
// (Android Keystore / iOS Keychain) and excludes it from Android Auto Backup,
// so editing the file on disk or copying it to another device fails to decrypt.
const stateKey = IS_TEST_PASS_BUILD ? 'keyScripts.proPass.testState' : 'keyScripts.proPass.state';
const legacyExpiryKey = IS_TEST_PASS_BUILD ? 'keyScripts.proPass.testExpiresAt' : 'keyScripts.proPass.expiresAt';

// Client-side app secret: tamper-resistant when signed, but not unbreakable in a
// reverse-engineered app. It prevents casual file edits from being trusted.
const APP_SECRET = 'ks-propass-v1-8f3c0b7d2a6e4c91';

export const emptyState = () => ({
  proExpiry: 0,
  adsWatchedCount: 0,
  lastAdWatchedAt: 0,
  lastSeenTime: 0,
});

function toNum(value) {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function normalize(state) {
  const source = state && typeof state === 'object' ? state : {};
  const normalized = {
    proExpiry: toNum(source.proExpiry),
    adsWatchedCount: Math.min(MAX_ADS_PER_CYCLE, Math.max(0, Math.floor(toNum(source.adsWatchedCount)))),
    lastAdWatchedAt: toNum(source.lastAdWatchedAt),
    lastSeenTime: toNum(source.lastSeenTime),
  };
  if (normalized.lastAdWatchedAt > normalized.lastSeenTime) {
    normalized.lastSeenTime = normalized.lastAdWatchedAt;
  }
  if (normalized.proExpiry > 0 && normalized.lastSeenTime === 0) {
    normalized.lastSeenTime = normalized.proExpiry - REWARD_MS;
  }
  return normalized;
}

function signPayload(state) {
  return [state.proExpiry, state.adsWatchedCount, state.lastAdWatchedAt, state.lastSeenTime].join('|') + '|' + APP_SECRET;
}

async function signState(state) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, signPayload(state));
}

async function readRaw() {
  const raw = await SecureStore.getItemAsync(stateKey);
  if (raw) return raw;
  // Migrate the previous expiry-only value so existing passes are not lost.
  const legacy = await SecureStore.getItemAsync(legacyExpiryKey);
  if (!legacy) return null;
  const expiry = toNum(Number(legacy));
  if (!expiry) return null;
  const migrated = normalize({ proExpiry: expiry, adsWatchedCount: expiry > Date.now() ? 1 : 0, lastAdWatchedAt: 0, lastSeenTime: Date.now() });
  await savePassState(migrated);
  await SecureStore.deleteItemAsync(legacyExpiryKey).catch(() => {});
  return JSON.stringify({ ...migrated, signature: await signState(migrated) });
}

export async function readPassState() {
  try {
    const raw = await readRaw();
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    const state = normalize(parsed);
    const expected = await signState(state);
    if (typeof parsed?.signature !== 'string' || parsed.signature !== expected) {
      const reset = emptyState();
      await savePassState(reset);
      return reset;
    }
    return state;
  } catch {
    const reset = emptyState();
    await savePassState(reset).catch(() => {});
    return reset;
  }
}

let saveChain = Promise.resolve();

export function savePassState(state) {
  const normalized = normalize(state);
  const next = saveChain.catch(() => {}).then(async () => {
    const signature = await signState(normalized);
    await SecureStore.setItemAsync(stateKey, JSON.stringify({ ...normalized, signature }));
  });
  saveChain = next;
  return next;
}

export async function readPassExpiry() {
  return (await readPassState()).proExpiry;
}

export function hasClockRollback(state, now) {
  return now < (state.lastSeenTime || 0) - CLOCK_TOLERANCE_MS;
}

export function syncPassState(state, now) {
  const next = normalize(state);
  const rollback = hasClockRollback(next, now);
  if (rollback) {
    next.proExpiry = 0;
    next.adsWatchedCount = 0;
    next.lastAdWatchedAt = 0;
    return { state: next, rollback: true, expiredNow: false };
  }
  next.lastSeenTime = Math.max(next.lastSeenTime || 0, now);
  const expiredNow = next.proExpiry > 0 && now >= next.proExpiry;
  if (next.proExpiry === 0 || expiredNow) {
    next.adsWatchedCount = 0;
    if (expiredNow) next.proExpiry = 0;
  }
  return { state: next, rollback: false, expiredNow };
}

export function grantRewardedPass(state, now) {
  const base = syncPassState(state, now);
  if (base.rollback) return { ...base, granted: false };
  const next = { ...base.state };
  const active = now < next.proExpiry;
  if (active && next.adsWatchedCount >= MAX_ADS_PER_CYCLE) return { state: next, rollback: false, granted: false, expiredNow: false };
  if (active) {
    next.proExpiry = Math.min(next.proExpiry + REWARD_MS, now + MAX_PASS_MS);
    next.adsWatchedCount += 1;
  } else {
    next.proExpiry = Math.min(now + MAX_PASS_MS, now + REWARD_MS);
    next.adsWatchedCount = 1;
  }
  next.lastAdWatchedAt = now;
  next.lastSeenTime = Math.max(next.lastSeenTime || 0, now);
  return { state: next, rollback: false, granted: true, expiredNow: false };
}

export async function hasActiveProPass() {
  const now = Date.now();
  const state = await readPassState();
  const synced = syncPassState(state, now);
  if (synced.rollback) return false;
  if (synced.expiredNow || synced.state.lastSeenTime !== state.lastSeenTime || synced.state.adsWatchedCount !== state.adsWatchedCount) {
    await savePassState(synced.state).catch(() => {});
  }
  return now < synced.state.proExpiry;
}

// Testing shortcut: activates/grants pass immediately (no ad).
export async function grantPassNow() {
  const now = Date.now();
  const current = await readPassState();
  const result = grantRewardedPass(current, now);
  const next = result.granted ? result.state : syncPassState(current, now).state;
  await savePassState(next);
  return {
    granted: result.granted,
    state: next,
    before: remainingSeconds(current.proExpiry, now),
    after: remainingSeconds(next.proExpiry, now),
  };
}
