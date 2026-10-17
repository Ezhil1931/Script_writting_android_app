import { Platform } from 'react-native';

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

const adUnitId = ads
  ? Platform.select({
      ios: ads.TestIds.REWARDED,
      android: ads.TestIds.REWARDED_ANDROID,
      default: ads.TestIds.REWARDED,
    })
  : null;

let rewardedAd = null;
let isLoaded = false;
let loading = false;

const loadAd = async () => {
  if (!ads || isLoaded || loading) return;
  loading = true;
  try {
    rewardedAd = ads.RewardedAd.createForAdRequest(adUnitId);
    rewardedAd.addAdEventListener(ads.RewardedAdEventType.LOADED, () => {
      isLoaded = true;
      loading = false;
    });
    rewardedAd.addAdEventListener(ads.RewardedAdEventType.ERROR, () => {
      isLoaded = false;
      loading = false;
    });
    await rewardedAd.load();
  } catch (_e) {
    isLoaded = false;
    loading = false;
  }
};

export const areAdsAvailable = () => !!ads;

export const preloadRewardedAd = () => {
  loadAd();
};

export const isRewardedAdReady = () => isLoaded;

export const showRewardedAd = () => {
  return new Promise((resolve) => {
    if (!ads || !rewardedAd || !isLoaded) {
      resolve(false);
      return;
    }
    const rewardListener = rewardedAd.addAdEventListener(ads.RewardedAdEventType.EARNED_REWARD, () => {
      rewardListener();
      closeListener();
      resolve(true);
    });
    const closeListener = rewardedAd.addAdEventListener(ads.RewardedAdEventType.CLOSED, () => {
      rewardListener();
      closeListener();
      isLoaded = false;
      rewardedAd = null;
      loadAd();
      resolve(false);
    });
    rewardedAd.show().catch(() => {
      rewardListener();
      closeListener();
      isLoaded = false;
      rewardedAd = null;
      loadAd();
      resolve(false);
    });
  });
};
