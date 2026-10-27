import { useCallback, useEffect, useState } from 'react';
import { useSQLiteContext } from 'expo-sqlite';

// How often the onboarding tour is shown.
//
//   'always'       the tour opens on every launch. This is the testing mode:
//                   reload the app in Expo Go and the tour comes back every
//                   time. Nothing is written to disk in this mode.
//
//   'firstInstall' the tour opens once, on the first launch after the app was
//                   installed. The "seen" flag lives in the `app_state` table,
//                   so it survives reloads, restarts and app updates.
//
// Flip this single constant to switch between the two modes. Nothing else
// needs to change.
export const ONBOARDING_MODE = 'firstInstall';

const SEEN_KEY = 'onboarding_seen';

/**
 * Drives the onboarding tour.
 *
 * Returns `visible` (null while the stored flag is still being read, so the
 * first-install mode never flashes the home screen before the tour opens) and
 * `complete`, which dismisses the tour.
 */
export function useOnboarding() {
  const db = useSQLiteContext();
  const alwaysShow = ONBOARDING_MODE === 'always';
  const [visible, setVisible] = useState(alwaysShow ? true : null);

  useEffect(() => {
    if (alwaysShow) return undefined;

    let active = true;
    db.getFirstAsync('SELECT value FROM app_state WHERE key = ?', SEEN_KEY)
      .then((row) => {
        if (active) setVisible(!row);
      })
      .catch(() => {
        // If the flag cannot be read, show the tour rather than hiding a
        // feature the user has never seen.
        if (active) setVisible(true);
      });
    return () => {
      active = false;
    };
  }, [db, alwaysShow]);

  const complete = useCallback(() => {
    setVisible(false);
    // Only the first-install mode needs the flag. In 'always' mode nothing is
    // written, so flipping the constant later still shows the tour once on
    // the next launch without clearing app data first.
    if (alwaysShow) return;
    db.runAsync('INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)', SEEN_KEY, '1').catch(
      () => {}
    );
  }, [db, alwaysShow]);

  return { visible: visible === true, complete };
}
