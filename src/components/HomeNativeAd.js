// HomeNativeAd.js — the native ad card in the Home script list.
//
// Shows a real AdMob native ad (Google's TEST unit in development builds, the
// real unit from app.json in release builds — see services/adMobService.js) in
// the same card design as before: 150dp horizontal card with the media on the
// left and the headline / advertiser / button on the right. It sits once, only
// as the 3rd item of the list (index 2, right after the 2nd script). With fewer
// than 2 scripts no ad is shown or requested.
//
// Google native ad rules followed here:
//   * Clearly labelled as an ad ("Ad" badge on the media).
//   * Google's AdChoices icon is drawn by the SDK in the top-right corner (the
//     card keeps that corner free — no icon of our own there).
//   * The media is shown with Google's media view, at least 120x120dp (134dp),
//     never stretched or cropped (resizeMode "contain").
//   * Headline, advertiser and button show the ad's own text, unchanged, and
//     each is registered as an ad asset, so taps on them open the ad.
//   * No dummy, house or placeholder ads, ever. The ad cell exists only while
//     a real, successfully loaded, non-expired Google ad is available; when
//     the fetch fails (offline, no fill) the list omits the cell and the
//     script cards sit together with no empty box.
//
// Loading / refresh rules live in services/nativeAdService.js.
//
// To remove the ad: set SHOW_HOME_NATIVE_AD = false below, or delete this file
// and the lines marked "HOME NATIVE AD" in src/app/index.js.

import { useEffect, useSyncExternalStore } from 'react';
import { Image, Text, View } from 'react-native';
import { radius, spacing } from '../theme/colors';
import { useThemedStyles } from '../theme/ThemeProvider';
import { getAdsModule } from '../services/adMobService';
import {
  getHomeNativeAd,
  isNativeAdSupported,
  markHomeNativeAdRendered,
  releaseRetiredHomeNativeAds,
  subscribeHomeNativeAd,
} from '../services/nativeAdService';

export const SHOW_HOME_NATIVE_AD = true;

// True when this build can show the home ad at all (ads module present and an
// ad unit configured). In Expo Go, or a release build without the real unit
// id, this is false and nothing is requested or shown.
export const canShowHomeAd = () => SHOW_HOME_NATIVE_AD && isNativeAdSupported();

// The currently loaded home ad (or null), as React state.
export function useHomeNativeAd() {
  return useSyncExternalStore(subscribeHomeNativeAd, getHomeNativeAd);
}

// The ad is always the 3rd item (index 2) of the list — never anywhere else.
// With fewer than 2 scripts there is no index 2, so no ad is inserted.
export const HOME_AD_INDEX = 2;
export function withHomeAd(data) {
  if (data.length < HOME_AD_INDEX) return data;
  return [
    ...data.slice(0, HOME_AD_INDEX),
    { id: '__home_native_ad', __homeAd: true },
    ...data.slice(HOME_AD_INDEX),
  ];
}

export function HomeNativeAd() {
  const styles = useThemedStyles(makeStyles);
  const ad = useHomeNativeAd();
  const ads = getAdsModule();
  const responseId = ad?.responseId ?? null;

  // Runs after this ad's view has been committed to the screen: only now are
  // the ads it replaced destroyed (no empty frame in between, no leak).
  useEffect(() => {
    if (responseId) markHomeNativeAdRendered(responseId);
  }, [responseId]);
  // When the card leaves the screen (ad hidden, list scrolled away, Home
  // closed), replaced ads are no longer drawn: free them.
  useEffect(() => () => releaseRetiredHomeNativeAds(), []);

  if (!canShowHomeAd() || !ad || !ads) return null;

  const { NativeAdView, NativeAsset, NativeAssetType, NativeMediaView } = ads;
  // Second line: the advertiser, or the store for app-install ads.
  const subline = ad.advertiser || ad.store || null;
  const subType = ad.advertiser ? NativeAssetType.ADVERTISER : NativeAssetType.STORE;

  return (
    // key: a new ad gets a fresh view, so the old ad's view is never reused.
    // NativeAdView is Google's native Android view: React Native's
    // borderRadius / border / background are not drawn on it reliably, which
    // left the card with square corners. It is now a plain, same-size wrapper,
    // and a normal View inside it draws the rounded card. The ad itself (its
    // assets, clicks and the AdChoices icon) is unchanged.
    <NativeAdView key={ad.responseId} nativeAd={ad} style={styles.adView}>
      <View style={styles.card}>
        {/* Left: Google's media view (the ad's image or video). */}
        <View style={styles.media}>
          <NativeMediaView style={styles.mediaView} resizeMode="contain" />
          <View style={styles.badge} pointerEvents="none">
            <Text style={styles.badgeText}>Ad</Text>
          </View>
        </View>

        {/* Right: the ad's own text + button. */}
        <View style={styles.body}>
          <NativeAsset assetType={NativeAssetType.HEADLINE}>
            <Text style={styles.title} numberOfLines={2}>
              {ad.headline}
            </Text>
          </NativeAsset>
          {ad.icon?.url || subline ? (
            <View style={styles.advertiserRow}>
              {ad.icon?.url ? (
                <NativeAsset assetType={NativeAssetType.ICON}>
                  <Image source={{ uri: ad.icon.url }} style={styles.advertiserIcon} resizeMode="contain" />
                </NativeAsset>
              ) : null}
              {subline ? (
                <NativeAsset assetType={subType}>
                  <Text style={styles.desc} numberOfLines={1}>{subline}</Text>
                </NativeAsset>
              ) : null}
            </View>
          ) : null}
          {ad.callToAction ? (
            <NativeAsset assetType={NativeAssetType.CALL_TO_ACTION}>
              <Text style={styles.cta} numberOfLines={1}>
                {ad.callToAction}
              </Text>
            </NativeAsset>
          ) : null}
        </View>
      </View>
    </NativeAdView>
  );
}

// Horizontal card: fixed 150dp height, same surface / border / radius as
// ScriptCard so it blends with the list. The media box is 134dp, above
// Google's 120x120dp minimum for video ads.
const AD_HEIGHT = 150;
const MEDIA_SIZE = AD_HEIGHT - spacing.sm * 2; // 134

const makeStyles = (c) => ({
  // Google's native ad container: size and list spacing only (no drawing).
  adView: {
    height: AD_HEIGHT,
    marginBottom: spacing.md,
  },
  // The visible card, drawn by React Native so the rounded corners, border
  // and background match ScriptCard exactly.
  card: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
    overflow: 'hidden',
  },
  media: {
    width: MEDIA_SIZE,
    height: MEDIA_SIZE,
    borderRadius: radius.sm,
    backgroundColor: c.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  mediaView: {
    width: MEDIA_SIZE,
    height: MEDIA_SIZE,
  },
  badge: {
    position: 'absolute',
    top: 6,
    left: 6,
    borderRadius: radius.pill,
    paddingHorizontal: 6,
    paddingVertical: 1,
    backgroundColor: c.surface,
    borderWidth: 1,
    borderColor: c.line,
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: c.inkMuted },
  // Right padding keeps the text clear of the AdChoices icon (top-right).
  body: { flex: 1, marginLeft: spacing.md, paddingRight: spacing.lg },
  title: { fontSize: 16, fontWeight: '600', color: c.ink },
  advertiserRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  advertiserIcon: { width: 24, height: 24 },
  desc: { flexShrink: 1, fontSize: 13, color: c.inkMuted },
  // The button is the ad's own call-to-action text in the app's pill style.
  cta: {
    alignSelf: 'flex-start',
    marginTop: spacing.md,
    borderRadius: radius.pill,
    overflow: 'hidden',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: c.accentSoft,
    fontSize: 13,
    fontWeight: '700',
    color: c.accent,
  },
});
