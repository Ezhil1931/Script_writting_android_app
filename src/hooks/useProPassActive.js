import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { readPassState, savePassState, syncPassState } from '../services/proPassStorage';
import { MAX_PASS_MS } from '../utils/passTime';

// null until this visit's saved pass has been checked.
export function useProPassActive() {
  const [active, setActive] = useState(null);
  useFocusEffect(useCallback(() => {
    let focused = true;
    let timer;
    let expiry = null;
    let rollback = false;
    function update() {
      if (!focused || expiry === null) return;
      clearTimeout(timer);
      const now = Date.now();
      const on = !rollback && now < expiry;
      setActive(on);
      if (on) timer = setTimeout(update, Math.min(expiry - now, MAX_PASS_MS));
    }
    setActive(null);
    readPassState().then(state => {
      const now = Date.now();
      const synced = syncPassState(state, now);
      rollback = synced.rollback;
      expiry = synced.state.proExpiry;
      update();
      if (synced.expiredNow || synced.rollback || synced.state.lastSeenTime !== state.lastSeenTime || synced.state.adsWatchedCount !== state.adsWatchedCount) {
        savePassState(synced.state).catch(() => {});
      }
    }).catch(() => { expiry = 0; update(); });
    const sub = AppState.addEventListener('change', next => { if (next === 'active') update(); });
    return () => { focused = false; clearTimeout(timer); sub.remove(); };
  }, []));
  return active;
}
