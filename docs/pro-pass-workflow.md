# Pro Pass + Rewarded Ad workflow (copy guide)

Use this file to recreate the same Pro Pass system in another app.

## What it does
- User gets a **Pro Pass** (timed access to premium features).
- Pass is activated/extended by watching a **rewarded video ad**.
- Rules: **+8 hours per rewarded ad**, **max 3 ads per 24h cycle**, **3 min cooldown** between ads, **max 24 hours total**.
- Pass is granted ONLY after the user **earns the reward AND closes the ad**. If they close early, no pass is granted.

## Files to copy (same roles)

### 1) State + rules (core logic)
- `src/utils/passTime.js` — all time constants and math.
  - `REWARD_PASS_SECONDS = 8h`, `MAX_PASS_SECONDS = 24h`, `MAX_ADS_PER_CYCLE = 3`, `COOLDOWN_MS = 3 min`, `CLOCK_TOLERANCE_MS = 60s`.
  - `calcGrant(now, state)` = computes new expiry/count/cooldown; returns `null` when capped/cooldown/clock rollback.
  - `syncPassState(state, now)` = fixes counters when cycle/pass expired, detects clock rollback.
  - `remainingSeconds / formatPassTime / formatPassShort / cooldownRemainingMs` = UI helpers.

- `src/services/proPassStorage.js` — secure, signed persistence.
  - Stores state in SecureStore key `keyScripts.proPass.state` (use `...testState` for dev/test).
  - State shape: `{ proExpiry, adsWatchedCount, cycleStartTime, lastAdWatchedAt, lastSeenTime }`.
  - `readPassState()` reads + verifies HMAC signature (SHA-256 via `expo-crypto`). Bad/tampered/old data -> `emptyState()`.
  - `savePassState(state)` signs + writes JSON.
  - `grantRewardedPass(now)` = read -> `calcGrant` -> save -> returns `{ state, reward, afterSeconds }` (or `null`).
  - `grantPassNow(now)` = DEV/TEST shortcut (no ad). Keep for testing; remove/disable for real prod if you want.
  - `hasActiveProPass(now)` / `readPassExpiry()` = quick checks for gating.
  - Anti-cheat basics: signed payload, `lastSeenTime` rollback check, clock tolerance.

### 2) Rewarded ad service (AdMob wrapper)
- `src/services/adMobService.js`
  - `preloadRewardedAd()` loads a rewarded ad (test ad in dev / real unit in prod).
  - `isRewardedAdReady()`, `waitForRewardedAd(timeoutMs)`.
  - `showRewardedAd()` shows it and resolves `{ shown, earned, error, ... }`.
  - Important: use Google Mobile Ads test IDs in dev; real ad unit only in production build.

### 3) Hook that runs the full ad -> grant flow
- `src/hooks/useRewardedProPass.js`
  - Orchestrates: check network (`expo-network`) -> ensure ad ready (preload + wait, timeout ~6s) -> show ad -> if `earned` then `grantRewardedPass()` -> return result.
  - Exposes: `busy`, `popup` (`'offline' | 'noAd' | null`), `reward` (success card data), `run()`, `retry()`, `closePopup()`, `closeReward()`.
  - Rule: grant happens ONLY when ad is earned (rewarded). No reward / closed early / no fill / offline => no pass granted; show popup.

### 4) UI (Pro Pass screen)
- `src/app/pro-pass.js` — the Pro Pass page.
  - Shows: Active/Inactive, countdown timer, progress bar (time left / 24h), the activate/extend button, and included features.
  - Button states: loading video / Extend by 8 Hours / Activate for 8 Hours / Next boost in mm:ss (cooldown) / 24-Hour Limit Reached / Time Check Failed (clock rollback).
  - On press -> `flow.run()`; on success refreshes state and shows unlocked modal.
  - Ticks every 1s and resyncs on app foreground (`AppState`).

- `src/components/IncludedProFeatures.js` — the "Included Pro features" list shown on the page.
  - Edit this list to match the other app's premium features.

- `src/components/ProPassAdPopup.js` — small modal for `offline` and `noAd/no-fill` (with Try Again).
- `src/components/ProPassUnlockedModal.js` — success modal ("Pro Pass Activated/Extended", shows time added/remaining).
- `src/components/ProPassBadge.js` — small "PRO PASS" badge (use anywhere).
- `src/hooks/useProPassActive.js` — `true/false` hook for gating (syncs state, handles rollback).

### 5) Gating (how features are locked/unlocked)
- `src/components/ProPassAddButton.js` — example gated button (shows lock/diamond, runs ad flow when locked, navigates when active).
- Pattern for any premium action:
  1. `const active = await hasActiveProPass()` (or `useProPassActive()`).
  2. If active -> do the premium action.
  3. If not active -> open Pro Pass screen OR run the rewarded-ad flow to grant pass, then allow.

## How to port to another app
1. Copy the files in sections 1-4 (and the button/badge if needed).
2. Install deps: `expo-secure-store`, `expo-crypto`, `expo-network`, `react-native-google-mobile-ads` (and Expo config plugin) — match your Expo SDK.
3. Set your real AdMob rewarded ad unit id in app config / `adMobService` (keep test id for dev).
4. Change storage keys + `APP_SECRET` in `proPassStorage.js` to a unique value for the new app.
5. Update `IncludedProFeatures.js` to the new app's premium features.
6. Gate your premium features with `hasActiveProPass()` / `useProPassActive()` + the Pro Pass screen.
7. Keep the rule: grant ONLY on rewarded+closed. Never grant on ad close without reward.

## Dev/test notes
- Development and preview builds use Google's rewarded test ad (`TestIds.REWARDED`). Finish it and close it to activate the pass. Expo Go cannot show AdMob ads and does not grant a pass.
- Verify: `npx expo lint` and `npx tsc --noEmit`.
