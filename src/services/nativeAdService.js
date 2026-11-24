// Home-list native ad: loading, refresh and memory policy.
//
// Rules (account safety, clean CPM, AdMob policy):
//   1. One native ad, shown only as the 3rd item (index 2) of the Home list.
//   2. A network request is made ONLY from an explicit user action:
//        - opening the app / first Home load,
//        - pull-to-refresh on the Home list,
//        - returning to the Home list from another screen.
//      Each of these calls requestHomeNativeAd(); nothing else does.
//   3. 60-second cooldown:
//        - less than 60s since the last SUCCESSFUL load → keep the current ad;
//        - a failed request keeps the current ad, and no new request is made
//          until 60s after that failure.
//      An ad older than AD_MAX_AGE_MS (1 hour) is never shown again; if no
//      fresh ad can be fetched, the ad cell is hidden (see dropExpiredAd).
//   4. The replaced ad is destroyed only after the new ad has rendered
//      (HomeNativeAd reports it via markHomeNativeAdRendered), so the card
//      never flashes empty and native memory never grows.
//   5. No timers, intervals, background loops or polling of any kind.
//   6. Consent, non-personalised requests, muted video, AdChoices position and
//      test-vs-real ad unit separation come from adMobService / this request.

import {
  ensureAdsReady,
  getAdsModule,
  nativeAdUnitId,
  requestNonPersonalizedOnly,
} from './adMobService';

export const MIN_REFRESH_MS = 60 * 1000;
// Google: a loaded native ad should not be shown after about an hour. Older
// ads are dropped (not re-shown) — if no fresh ad can be fetched, the ad cell
// disappears instead of showing an expired or fake ad.
export const AD_MAX_AGE_MS = 60 * 60 * 1000;

let currentAd = null;
let lastLoadedAt = 0; // last SUCCESSFUL load
let lastFailedAt = 0; // last failed request
let loading = false;
// Ads that were replaced but may still be on screen until the new one renders.
let retiredAds = [];
const listeners = new Set();

const notify = () => listeners.forEach((l) => l());

export const subscribeHomeNativeAd = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getHomeNativeAd = () => currentAd;

export const isNativeAdSupported = () => Boolean(getAdsModule()) && Boolean(nativeAdUnitId);

// True when a new request is allowed by the cooldown rules.
function cooldownOver(now) {
  if (currentAd && now - lastLoadedAt < MIN_REFRESH_MS) return false;
  if (lastFailedAt && now - lastFailedAt < MIN_REFRESH_MS) return false;
  return true;
}

// Visibility rule (no dummy / house ads): the ad cell exists ONLY while a real,
// successfully loaded, non-expired Google ad is held here. Failure with no
// usable ad = currentAd stays null = the list omits the cell entirely.
function dropExpiredAd(now) {
  if (!currentAd || now - lastLoadedAt < AD_MAX_AGE_MS) return;
  retiredAds.push(currentAd);
  currentAd = null;
  notify(); // the list collapses the ad cell right away
}

// Call ONLY from: first Home load, pull-to-refresh, return to Home.
export async function requestHomeNativeAd() {
  const ads = getAdsModule();
  if (!ads || !nativeAdUnitId || loading) return;
  dropExpiredAd(Date.now());
  if (!cooldownOver(Date.now())) return; // reuse the current (fresh) ad
  loading = true;
  try {
    const ready = await ensureAdsReady();
    if (!ready) {
      lastFailedAt = Date.now();
      return;
    }
    const ad = await ads.NativeAd.createForAdRequest(nativeAdUnitId, {
      // Same consent rule as every other ad in the app.
      requestNonPersonalizedAdsOnly: requestNonPersonalizedOnly(),
      // Google draws its AdChoices icon in this corner of the card.
      adChoicesPlacement: ads.NativeAdChoicesPlacement?.TOP_RIGHT,
      // Video ads start muted inside a list.
      startVideoMuted: true,
    });
    if (currentAd) retiredAds.push(currentAd);
    currentAd = ad;
    lastLoadedAt = Date.now();
    lastFailedAt = 0;
    notify();
  } catch (e) {
    // Offline / no fill / network error. A fresh real ad already on screen
    // stays; with none, currentAd is null and the cell stays hidden. Never a
    // placeholder. Wait the full cooldown before trying again.
    lastFailedAt = Date.now();
    if (__DEV__) console.warn('[AdMob] native ad failed to load', e);
  } finally {
    loading = false;
  }
}

function destroyRetiredAds() {
  if (retiredAds.length === 0) return;
  const old = retiredAds;
  retiredAds = [];
  for (const ad of old) {
    try {
      ad.destroy();
    } catch (_e) {}
  }
}

// Called by HomeNativeAd once the ad with `responseId` is on screen: every
// replaced ad can now be destroyed safely (no empty frame, no leak).
export function markHomeNativeAdRendered(responseId) {
  if (!currentAd || currentAd.responseId !== responseId) return;
  destroyRetiredAds();
}

// Called by HomeNativeAd when its card leaves the screen (ad hidden after an
// expiry, list scrolled far away, Home closed). Replaced ads are no longer
// drawn anywhere, so they can be destroyed; the current ad is kept.
export function releaseRetiredHomeNativeAds() {
  destroyRetiredAds();
}
