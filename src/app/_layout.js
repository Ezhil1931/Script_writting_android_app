import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import {
  AppState,
  Image,
  Platform,
  Pressable,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { DATABASE_NAME, migrateDbIfNeeded } from '../db/database';
import { purgeExpiredTrash } from '../db/scripts';
import { purgeExpiredSceneTrash } from '../db/scenes';
import { courierFonts } from '../theme/fonts';
import { preloadRewardedAd } from '../services/adMobService';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';

// Keep the native splash up until the database and fonts are ready.
SplashScreen.preventAutoHideAsync().catch(() => {});

// React Native 0.86 marks InteractionManager deprecated: reading it from the
// 'react-native' export logs a dev-only warning through that entry point's
// getter, and reaching into 'react-native/Libraries/…' directly is itself
// flagged as a deep import. In 0.86 InteractionManager is a no-op stub anyway
// (createInteractionHandle always returns -1 and runAfterInteractions only
// batches a task through setImmediate), so the deprecated export is swapped for
// an equivalent local stub. Same shape and behaviour, no deep import and no
// edits inside node_modules, so the log stays clean.
function createInteractionManagerStub() {
  const noop = () => {};
  return {
    Events: {
      interactionStart: 'interactionStart',
      interactionComplete: 'interactionComplete',
    },
    runAfterInteractions(task) {
      let immediateId = null;
      const promise = new Promise((resolve) => {
        immediateId = setImmediate(() => {
          try {
            if (typeof task === 'function') task();
            else if (task && typeof task.run === 'function') task.run();
            else if (task && typeof task.gen === 'function') task.gen().then(resolve, resolve);
          } catch (e) {
            console.warn(e);
          }
          resolve();
        });
      });
      return {
        then: promise.then.bind(promise),
        cancel() {
          if (immediateId != null) clearImmediate(immediateId);
        },
      };
    },
    createInteractionHandle: () => -1,
    clearInteractionHandle: noop,
    setDeadline: noop,
    addListener: () => ({ remove: noop }),
  };
}

const RN_MAIN = require('react-native');
if (RN_MAIN && Object.getOwnPropertyDescriptor(RN_MAIN, 'InteractionManager')) {
  const interactionManagerStub = createInteractionManagerStub();
  Object.defineProperty(RN_MAIN, 'InteractionManager', {
    configurable: true,
    get: () => interactionManagerStub,
  });
}

function Startup() {
  const db = useSQLiteContext();
  useEffect(() => {
    purgeExpiredTrash(db).catch(() => {});
    purgeExpiredSceneTrash(db).catch(() => {});
    // Warm the rewarded ad up at launch so it is already loaded by the time
    // the user reaches the export sheet. No-op in Expo Go (no native module).
    preloadRewardedAd();
  }, [db]);
  return null;
}

function App({ splashHidden }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  // Solid black status bar area in dark mode for crisp white icons; matches
  // the warm paper background in light mode for crisp dark icons.
  const statusBarBg = colors.background;
  const barStyle = isDark ? 'light-content' : 'dark-content';

  useLayoutEffect(() => {
    const applySystemBars = () => {
      // Keep the native Android root window in sync with the active theme before
      // paint (used behind the transparent status bar on Android 15+ edge-to-edge).
      SystemUI.setBackgroundColorAsync(statusBarBg).catch(() => {});
      if (Platform.OS === 'android') {
        // Explicitly re-lock barStyle so RN's StatusBar default and the Android
        // windowLightStatusBar flag cannot drift back to white icons in Light Mode.
        NativeStatusBar.setBarStyle(barStyle, false);
        // On Android 14 (API 34) and below, keep status bar translucent and
        // synced; on Android 15+ (API 35+) edge-to-edge handles it natively.
        if (Platform.Version < 35) {
          NativeStatusBar.setTranslucent(true);
          NativeStatusBar.setBackgroundColor(statusBarBg, false);
        }
      }
    };

    applySystemBars();
    // After the dark native splash closes, Android can reset status bar icons
    // back to white; re-apply once on the next frame and briefly after fade-out.
    let rafId = null;
    let timerId = null;
    if (splashHidden) {
      rafId = requestAnimationFrame(applySystemBars);
      timerId = setTimeout(applySystemBars, 120);
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') applySystemBars();
    });
    return () => {
      if (rafId != null) cancelAnimationFrame(rafId);
      if (timerId != null) clearTimeout(timerId);
      sub.remove();
    };
  }, [barStyle, splashHidden, statusBarBg]);

  return (
    <>
      <Image
        source={require('../../assets/menu_icon.png')}
        style={styles.hiddenMenuLogo}
        resizeMode="contain"
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            animationDuration: 320,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
        {insets.top > 0 ? (
          <View
            pointerEvents="none"
            style={[
              styles.statusBarBackdrop,
              { height: insets.top, backgroundColor: statusBarBg },
            ]}
          />
        ) : null}
      </View>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Keyboard Controller owns every keyboard/inset calculation in the app.
          Keyboard preloading is off so the IME never flashes up on launch. */}
      <KeyboardProvider preload={false}>
        <SafeAreaProvider>
          <Suspense fallback={null}>
            <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDbIfNeeded} useSuspense>
              <ThemeProvider>
                <Shell />
              </ThemeProvider>
            </SQLiteProvider>
          </Suspense>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

function Shell() {
  const [fontsLoaded] = useFonts(courierFonts);
  const [splashHidden, setSplashHidden] = useState(false);

  // The native (system) splash stays up until the database and fonts are ready.
  useEffect(() => {
    if (!fontsLoaded) return;
    SplashScreen.hideAsync()
      .catch(() => {})
      .finally(() => setSplashHidden(true));
  }, [fontsLoaded]);

  useEffect(() => {
    // Fail-safe so the app can never get stuck behind the splash.
    const failSafe = setTimeout(() => {
      SplashScreen.hideAsync()
        .catch(() => {})
        .finally(() => setSplashHidden(true));
    }, 5000);
    return () => clearTimeout(failSafe);
  }, []);

  if (!fontsLoaded) return null;

  return (
    <>
      <Startup />
      <App splashHidden={splashHidden} />
    </>
  );
}

export function ErrorBoundary({ error, retry }) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <View style={styles.errorWrap}>
      <Text style={styles.errorTitle}>Something went wrong</Text>
      <Text style={styles.errorBody}>
        Your scripts are safe. Tap Try again to reload.
      </Text>
      {error?.message ? (
        <Text selectable style={styles.errorDetail}>
          {error.message}
        </Text>
      ) : null}
      <Pressable
        onPress={retry}
        style={({ pressed }) => [styles.errorBtn, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
      >
        <Text style={styles.errorBtnText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  statusBarBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  hiddenMenuLogo: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 34,
    height: 34,
    opacity: 0,
  },
  errorWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#F4F3EF',
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1C1B1A',
    textAlign: 'center',
  },
  errorBody: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
    color: '#5F5D59',
    textAlign: 'center',
  },
  errorDetail: {
    marginTop: 12,
    fontSize: 12,
    color: '#8C8984',
    textAlign: 'center',
  },
  errorBtn: {
    marginTop: 22,
    backgroundColor: '#1C1B1A',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
  },
  errorBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 15,
  },
});
