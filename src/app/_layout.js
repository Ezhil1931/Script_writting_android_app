import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useFonts } from 'expo-font';
import { Suspense, useEffect } from 'react';
import { AppState, StatusBar as NativeStatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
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

function App() {
  const { colors, isDark } = useTheme();
  // Status bar icons: dark on the light theme, light (white) on the dark theme.
  const barStyle = isDark ? 'light-content' : 'dark-content';

  // Android can reset the status bar icon colour when the app returns from the
  // background. Re-apply it then, so the icons always match the theme.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') NativeStatusBar.setBarStyle(barStyle, false);
    });
    return () => sub.remove();
  }, [barStyle]);

  return (
    <>
      {/* ONE status bar controller: React Native's StatusBar. It makes the bar
          translucent (the app draws under it; screens pad themselves with the
          safe area), paints it with the theme background, and sets the icon
          colour. Expo's StatusBar cannot set translucency or a background
          colour, and without them the bar turned black on devices that do not
          draw edge to edge; running both made them overwrite each other's icon
          colour. (On edge-to-edge devices the bar is transparent anyway and
          the translucent / colour props are simply ignored.) */}
      <NativeStatusBar
        backgroundColor={colors.background}
        barStyle={barStyle}
        translucent
        animated
      />
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            animationDuration: 320,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
      </View>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Keyboard Controller owns every keyboard/inset calculation in the app.
          The app draws edge to edge (translucent status bar + SafeAreaView edges
          on every screen), so the provider is told about both translucent bars
          here instead of on the StatusBar components. Keyboard preloading is off
          so the IME never flashes up on launch. */}
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent preload={false}>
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

  // The native (system) splash stays up until the database and fonts are ready.
  useEffect(() => {
    if (!fontsLoaded) return;
    SplashScreen.hideAsync().catch(() => {});
  }, [fontsLoaded]);

  useEffect(() => {
    // Fail-safe so the app can never get stuck behind the splash.
    const failSafe = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 5000);
    return () => clearTimeout(failSafe);
  }, []);

  if (!fontsLoaded) return null;

  return (
    <>
      <Startup />
      <App />
    </>
  );
}
