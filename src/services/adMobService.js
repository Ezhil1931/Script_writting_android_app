// react-native-google-mobile-ads ships native code and is NOT available in
// Expo Go. Loading it lazily inside a try/catch keeps the rest of the app
// working in Expo Go (ads simply no-op and the export proceeds) while a
// development / production build gets real rewarded ads.
let ads = null;
try {
  ads = require('react-native-google-mobile-ads');
} catch (_e) {
  ads = null;
}

// TestIds in react-native-google-mobile-ads v17 is already platform-aware
// (it resolves to the correct Google test unit id for iOS / Android), so the
// single REWARDED key must be used. There is no REWARDED_ANDROID /
// REWARDED_IOS key anymore - referencing one yields `undefined` and the ad
// request throws before it is ever made.
const adUnitId = ads ? ads.TestIds.REWARDED : null;

let rewardedAd = null;
let isLoaded = false;
let loading = false;
let initPromise = null;

const ensureInitialized = () => {
  if (!ads) return Promise.resolve(false);
  if (!initPromise) {
    initPromise = Promise.resolve()
      .then(() => ads.MobileAds().initialize())
      .then(() => true)
      .catch(() => false);
  }
  return initPromise;
};

const loadAd = async () => {
  if (!ads || isLoaded || loading) return;
  loading = true;
  try {
    const ready = await ensureInitialized();
    if (!ready || isLoaded) {
      loading = false;
      return;
    }
    const ad = ads.RewardedAd.createForAdRequest(adUnitId);
    ad.addAdEventListener(ads.RewardedAdEventType.LOADED, () => {
      isLoaded = true;
      loading = false;
    });
    // Errors are reported through AdEventType.ERROR. RewardedAdEventType only
    // exposes LOADED and EARNED_REWARD in v17 - CLOSED lives on AdEventType.
    ad.addAdEventListener(ads.AdEventType.ERROR, (error) => {
      if (__DEV__) console.warn('[AdMob] rewarded ad failed to load', error);
      isLoaded = false;
      loading = false;
      if (rewardedAd === ad) rewardedAd = null;
      try {
        ad.destroy();
      } catch (_e) {}
    });
    rewardedAd = ad;
    ad.load();
  } catch (e) {
    if (__DEV__) console.warn('[AdMob] rewarded ad request failed', e);
    isLoaded = false;
    loading = false;
    rewardedAd = null;
  }
};

export const areAdsAvailable = () => !!ads;

export const preloadRewardedAd = () => {
  loadAd();
};

export const isRewardedAdReady = () => isLoaded;

// Resolves true once the ad is loaded, false if it cannot load within
// `timeoutMs`. Used so a fast tap on "Watch Ad & Save" still gets the ad.
export const waitForRewardedAd = (timeoutMs = 5000) => {
  if (isLoaded) return Promise.resolve(true);
  if (!ads) return Promise.resolve(false);
  preloadRewardedAd();
  return new Promise((resolve) => {
    const startedAt = Date.now();
    const tick = () => {
      if (isLoaded) {
        resolve(true);
        return;
      }
      if (Date.now() - startedAt >= timeoutMs) {
        resolve(false);
        return;
      }
      setTimeout(tick, 200);
    };
    tick();
  });
};

export const showRewardedAd = () => {
  return new Promise((resolve) => {
    if (!ads || !rewardedAd || !isLoaded) {
      resolve(false);
      return;
    }
    const ad = rewardedAd;
    let settled = false;
    let earnedReward = false;

    const cleanup = () => {
      rewardListener();
      closeListener();
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      isLoaded = false;
      rewardedAd = null;
      loadAd();
      resolve(earnedReward);
    };

    const rewardListener = ad.addAdEventListener(
      ads.RewardedAdEventType.EARNED_REWARD,
      () => {
        earnedReward = true;
      }
    );
    const closeListener = ad.addAdEventListener(ads.AdEventType.CLOSED, () => {
      finish();
    });

    ad.show().catch((e) => {
      if (__DEV__) console.warn('[AdMob] rewarded ad failed to show', e);
      finish();
    });
  });
};
