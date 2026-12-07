import { useCallback, useEffect, useRef, useState } from 'react';
import * as Network from 'expo-network';
import {
  isRewardedAdReady,
  preloadRewardedAd,
  showRewardedAd,
  waitForRewardedAd,
} from '../services/adMobService';
import {
  SIMULATE_REWARD,
  grantRewardedPass,
  readPassState,
  savePassState,
  syncPassState,
} from '../services/proPassStorage';
import { remainingSeconds } from '../utils/passTime';

// How long to wait for an on-demand ad request before giving up.
const LOAD_TIMEOUT_MS = 6000;

async function isOnline() {
  try {
    const state = await Network.getNetworkStateAsync();
    if (state.isConnected === false) return false;
    if (state.isInternetReachable === false) return false;
    return true;
  } catch {
    return true;
  }
}

// Shared rewarded-ad flow for Pro Pass:
//   online check -> preloaded ad or on-demand load -> watch to the end ->
//   grant the pass -> show the activated card.
// The pass is never granted before or during the ad; closing early (or a
// failed/no-fill request) leaves it untouched and opens the right popup.
export function useRewardedProPass() {
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null);
  const [reward, setReward] = useState(null);
  const pending = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Keep an ad warm so the common case plays instantly.
  useEffect(() => {
    if (!SIMULATE_REWARD) preloadRewardedAd();
  }, []);

  const grant = useCallback(async () => {
    const now = Date.now();
    const current = await readPassState();
    const result = grantRewardedPass(current, now);
    const next = result.granted ? result.state : syncPassState(current, now).state;
    await savePassState(next);
    if (!result.granted) return false;
    if (mounted.current) {
      setReward({
        before: remainingSeconds(current.proExpiry, now),
        after: remainingSeconds(next.proExpiry, now),
        afterSeconds: remainingSeconds(next.proExpiry, Date.now()),
      });
    }
    return true;
  }, []);

  const run = useCallback(async () => {
    if (pending.current) return false;
    pending.current = true;
    setBusy(true);
    try {
      if (!SIMULATE_REWARD) {
        if (!(await isOnline())) {
          if (mounted.current) setPopup('offline');
          return false;
        }
        let ready = isRewardedAdReady();
        if (!ready) {
          preloadRewardedAd();
          ready = await waitForRewardedAd(LOAD_TIMEOUT_MS);
        }
        if (!ready) {
          if (mounted.current) setPopup('noAd');
          return false;
        }
        const shown = await showRewardedAd();
        // Early close: no pass, no card, no error. Presentation failure is
        // treated like a no-fill.
        if (!shown?.earned) {
          if (!shown?.shown && mounted.current) setPopup('noAd');
          return false;
        }
      }
      return await grant();
    } catch {
      if (mounted.current) setPopup('noAd');
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [grant]);

  const retry = useCallback(() => {
    setPopup(null);
    return run();
  }, [run]);

  const closePopup = useCallback(() => setPopup(null), []);
  const closeReward = useCallback(() => setReward(null), []);

  return { busy, popup, reward, run, retry, closePopup, closeReward };
}
