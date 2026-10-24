import Constants from 'expo-constants';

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

const admobConfig = Constants.expoConfig?.extra?.admob ?? {};

// Google's own test ad unit. It exists for development only - serving test
// ads from a published build counts as invalid traffic and can get the AdMob
// account penalised, so release builds use the real rewarded unit from the
// AdMob console (app.json -> expo.extra.admob.rewardedAdUnitId).
const TEST_REWARDED_AD_UNIT_ID = ads ? ads.TestIds.REWARDED : null;

const configuredAdUnitId = String(admobConfig.rewardedAdUnitId ?? '').trim();

// A unit id is only usable when it is filled in and is not Google's test unit.
const isUsableAdUnitId =
  Boolean(configuredAdUnitId) &&
  !configuredAdUnitId.includes('REPLACE') &&
  configuredAdUnitId !== TEST_REWARDED_AD_UNIT_ID;

// Personalized ads are opt-in: they are only served when the publisher turns
// them on AND the user granted consent through the UMP form. Otherwise every
// request is made with non-personalized ads only.
const publisherAllowsPersonalizedAds = admobConfig.personalizedAds === true;

// The unit actually used at runtime: the real one in release builds, the
// Google test unit in development. `null` means "no ad unit configured", in
// which case ads stay off and the app keeps working without them.
export const rewardedAdUnitId = __DEV__
  ? TEST_REWARDED_AD_UNIT_ID
  : isUsableAdUnitId
    ? configuredAdUnitId
    : null;

// True when ads can be requested at all on this build.
export const areAdsAvailable = () => Boolean(ads) && Boolean(rewardedAdUnitId);

let rewardedAd = null;
let isLoaded = false;
let loading = false;
let initPromise = null;
let canServePersonalizedAds = false;

const ensureInitialized = () => {
  if (!ads) return Promise.resolve(false);
  if (!initPromise) {
    initPromise = (async () => {
      // Consent first: Google's EU User Consent Policy requires consent
      // before personal data is used to serve ads in the EEA, UK and
      // Switzerland, and the SDK may preload ads during initialize().
      let consentInfo = null;
      try {
        consentInfo = await ads.AdsConsent.requestInfoUpdate();
        if (
          consentInfo?.isConsentFormAvailable &&
          consentInfo?.status !== ads.AdsConsentStatus.OBTAINED
        ) {
          consentInfo = await ads.AdsConsent.showForm();
        }
      } catch (_e) {
        // No UMP consent message is published, or the request failed. Ads
        // continue with non-personalized requests only - never personalized.
        consentInfo = null;
      }

      const consentObtained = consentInfo?.status === ads.AdsConsentStatus.OBTAINED;
      canServePersonalizedAds = publisherAllowsPersonalizedAds && consentObtained;

      await ads.MobileAds().setRequestConfiguration({
        // Teenage treatment: the app is rated 13+, so ad requests are treated
        // as suitable for users under the age of consent.
        ageRestrictedTreatment: ads.AgeRestrictedTreatment?.TEEN ?? 'teen',
        publisherPrivacyPersonalizationState: canServePersonalizedAds ? 'enabled' : 'disabled',
      });
      await ads.MobileAds().initialize();
      return true;
    })().catch((e) => {
      if (__DEV__) console.warn('[AdMob] initialization failed', e);
      return false;
    });
  }
  return initPromise;
};

const loadAd = async () => {
  if (!ads || !rewardedAdUnitId || isLoaded || loading) return;
  loading = true;
  try {
    const ready = await ensureInitialized();
    if (!ready || isLoaded) {
      loading = false;
      return;
    }
    const ad = ads.RewardedAd.createForAdRequest(rewardedAdUnitId, {
      // No consent for personalized ads means non-personalized ads only.
      requestNonPersonalizedAdsOnly: !canServePersonalizedAds,
    });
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

export const preloadRewardedAd = () => {
  loadAd();
};

export const isRewardedAdReady = () => isLoaded;

// Resolves true once the ad is loaded, false if it cannot load within
// `timeoutMs`. Used so a fast tap on "Watch Ad & Save" still gets the ad.
export const waitForRewardedAd = (timeoutMs = 5000) => {
  if (isLoaded) return Promise.resolve(true);
  if (!ads || !rewardedAdUnitId) return Promise.resolve(false);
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

// Shows the loaded rewarded ad and reports what happened:
//   shown:   true when the ad was actually presented to the user
//   earned:  true when the user earned the reward (watched to the end)
// When no ad is loaded the ad is never presented, so `shown` stays false and
// the caller can continue without it.
export const showRewardedAd = () => {
  return new Promise((resolve) => {
    if (!ads || !rewardedAd || !isLoaded) {
      resolve({ shown: false, earned: false });
      return;
    }
    const ad = rewardedAd;
    let settled = false;
    let earnedReward = false;
    let watchdog = null;

    const cleanup = () => {
      if (watchdog) clearTimeout(watchdog);
      rewardListener();
      closeListener();
    };

    const finish = (shown) => {
      if (settled) return;
      settled = true;
      cleanup();
      isLoaded = false;
      rewardedAd = null;
      try {
        ad.destroy();
      } catch (_e) {}
      loadAd();
      resolve({ shown, earned: shown && earnedReward });
    };

    const rewardListener = ad.addAdEventListener(
      ads.RewardedAdEventType.EARNED_REWARD,
      () => {
        earnedReward = true;
      }
    );
    // CLOSED only fires for an ad that was actually presented, so it is the
    // signal that the user saw the video.
    const closeListener = ad.addAdEventListener(ads.AdEventType.CLOSED, () => {
      finish(true);
    });

    // Watchdog: a rewarded ad is at most a minute long, so if CLOSED never
    // arrives (the app was backgrounded, the activity was recreated, ...) the
    // promise must still settle so the export is never stuck.
    watchdog = setTimeout(() => finish(false), 180000);

    try {
      ad.show().catch((e) => {
        if (__DEV__) console.warn('[AdMob] rewarded ad failed to show', e);
        finish(false);
      });
    } catch (e) {
      if (__DEV__) console.warn('[AdMob] rewarded ad could not be shown', e);
      finish(false);
    }
  });
};
