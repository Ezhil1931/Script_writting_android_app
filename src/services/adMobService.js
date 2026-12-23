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

// TEST ADS SWITCH — for internal test builds only.
// When the build sets EXPO_PUBLIC_USE_TEST_ADS=1 (only the "preview" profile
// in eas.json does), Google's TEST ad units are used even though the build is
// in release mode, so a standalone preview APK shows test ads. The value is
// baked into the app when it is built. The "production" profile never sets
// it, so store builds keep using only the real ad units.
// Never publish a build made with this switch on.
const useTestAds = __DEV__ || process.env.EXPO_PUBLIC_USE_TEST_ADS === '1';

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
// Google test unit in development (and in preview builds with the test ads
// switch on). `null` means "no ad unit configured", in which case ads stay off
// and the app keeps working without them.
export const rewardedAdUnitId = useTestAds
  ? TEST_REWARDED_AD_UNIT_ID
  : isUsableAdUnitId
    ? configuredAdUnitId
    : null;

// True when ads can be requested at all on this build.
export const areAdsAvailable = () => Boolean(ads) && Boolean(rewardedAdUnitId);

// Native ad (home list card). Same rule as the rewarded unit: Google's test
// unit in development, and in release ONLY the real unit from app.json
// (expo.extra.admob.nativeAdUnitId) — never the test unit, which would count
// as invalid traffic. While the real id is not filled in, release builds
// simply show no native ad.
const TEST_NATIVE_AD_UNIT_ID = ads ? ads.TestIds.NATIVE : null;
const configuredNativeAdUnitId = String(admobConfig.nativeAdUnitId ?? '').trim();
const isUsableNativeAdUnitId =
  Boolean(configuredNativeAdUnitId) &&
  !configuredNativeAdUnitId.includes('REPLACE') &&
  configuredNativeAdUnitId !== TEST_NATIVE_AD_UNIT_ID;
export const nativeAdUnitId = useTestAds
  ? TEST_NATIVE_AD_UNIT_ID
  : isUsableNativeAdUnitId
    ? configuredNativeAdUnitId
    : null;

// The ads module (null in Expo Go, where its native code is not available).
export const getAdsModule = () => ads;

let rewardedAd = null;
let isLoaded = false;
let loading = false;
let initPromise = null;
let canServePersonalizedAds = false;

const ensureInitialized = () => {
  if (!ads) return Promise.resolve(false);
  // The consent step failed a moment ago: do not ask again on every request.
  if (!initPromise && Date.now() - consentFailedAt < CONSENT_RETRY_MS) {
    return Promise.resolve(false);
  }
  if (!initPromise) {
    initPromise = (async () => {
      // Consent first: Google's EU User Consent Policy requires consent
      // before personal data is used to serve ads in the EEA, UK and
      // Switzerland, and the SDK may preload ads during initialize().
      // gatherConsent = refresh the consent info + show Google's form when it
      // is required.
      let consentInfo = null;
      try {
        consentInfo = await ads.AdsConsent.gatherConsent();
      } catch (_e) {
        // Google could not be reached (e.g. offline). Use the choice saved
        // from an earlier session, if there is one.
        try {
          consentInfo = await ads.AdsConsent.getConsentInfo();
        } catch (_e2) {
          consentInfo = null;
        }
      }

      // No ads at all until Google says ads may be requested for this user
      // (it used to go on and initialise ads even when the consent step had
      // failed — e.g. an EEA user whose first launch was offline). Asked
      // again on a later ad request, at most once a minute.
      if (!consentInfo?.canRequestAds) {
        consentFailedAt = Date.now();
        initPromise = null;
        return false;
      }
      privacyOptionsRequired =
        consentInfo.privacyOptionsRequirementStatus ===
        (ads.AdsConsentPrivacyOptionsRequirementStatus?.REQUIRED ?? 'REQUIRED');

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

// Consent bookkeeping (see ensureInitialized).
let consentFailedAt = 0;
let privacyOptionsRequired = false;
const CONSENT_RETRY_MS = 60000;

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
// `timeoutMs`. Used when Export is pressed with no ad preloaded: it makes at
// most ONE request (loadAd refuses to start a second while one is running)
// and only watches that request locally — no repeated network calls.
// It gives up early when that request fails (offline, no fill), so the user
// does not wait the full time for an ad that is not coming.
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
      // The request has finished without an ad: stop waiting now.
      if (!loading) {
        resolve(false);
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
    let closedAfterShow = false;
    let watchdog = null;
    let rewardGrace = null;

    const cleanup = () => {
      if (watchdog) clearTimeout(watchdog);
      if (rewardGrace) clearTimeout(rewardGrace);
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
        // If CLOSED arrived slightly before EARNED_REWARD on Android, finish
        // immediately now that the reward has been confirmed.
        if (closedAfterShow) finish(true);
      }
    );
    // CLOSED only fires for an ad that was actually presented, so it is the
    // signal that the user saw the video. On Android, EARNED_REWARD can arrive
    // slightly after CLOSED across the bridge, so wait briefly before giving up.
    const closeListener = ad.addAdEventListener(ads.AdEventType.CLOSED, () => {
      if (earnedReward) {
        finish(true);
        return;
      }
      closedAfterShow = true;
      if (rewardGrace) clearTimeout(rewardGrace);
      rewardGrace = setTimeout(() => finish(true), 500);
    });

    // Watchdog: a rewarded ad is at most a minute long, so if CLOSED never
    // arrives (the app was backgrounded, the activity was recreated, ...) the
    // promise must still settle so the export is never stuck. (Was 3 minutes;
    // 90 seconds covers any ad and frees the button much sooner.)
    watchdog = setTimeout(() => finish(false), 90000);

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

// Shared with the native ad: consent + SDK initialisation run once for every
// ad format, and every request honours the same personalisation choice.
export const ensureAdsReady = () => ensureInitialized();
export const requestNonPersonalizedOnly = () => !canServePersonalizedAds;

// Google requires a way for users to change their ad consent choice later
// (shown in About when Google says it is needed for this user).
export const isAdPrivacyOptionsRequired = async () => {
  if (!ads) return false;
  if (privacyOptionsRequired) return true;
  try {
    const info = await ads.AdsConsent.getConsentInfo();
    return (
      info?.privacyOptionsRequirementStatus ===
      (ads.AdsConsentPrivacyOptionsRequirementStatus?.REQUIRED ?? 'REQUIRED')
    );
  } catch (_e) {
    return false;
  }
};

export const showAdPrivacyOptions = async () => {
  if (!ads) return false;
  try {
    const info = await ads.AdsConsent.showPrivacyOptionsForm();
    // The choice may have changed: ads read it again on their next request.
    if (info) canServePersonalizedAds = publisherAllowsPersonalizedAds && info.status === ads.AdsConsentStatus.OBTAINED;
    return true;
  } catch (e) {
    if (__DEV__) console.warn('[AdMob] privacy options form failed', e);
    return false;
  }
};
