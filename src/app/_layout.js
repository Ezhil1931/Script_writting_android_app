import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useFonts } from 'expo-font';
import { Suspense, useEffect, useState } from 'react';
import { Image, StatusBar as NativeStatusBar, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { DATABASE_NAME, migrateDbIfNeeded } from '../db/database';
import { purgeExpiredTrash } from '../db/scripts';
import { purgeExpiredSceneTrash } from '../db/scenes';
import { courierFonts, FONT_REGULAR } from '../theme/fonts';
import { preloadRewardedAd } from '../services/adMobService';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';

// Keep the native splash up until the JS "splash" (same black background +
// logo, plus the app name) is painted and the fonts are ready. Without this the
// OS hides the native splash on its own and the JS splash appears right after,
// which reads as two separate splash screens. Hiding it in one coordinated
// place turns the two into a single continuous splash.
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

// Full-screen splash showing the logo + app name on a black background. Shown
// until the bundled font is ready, then the app takes over.
function SplashView({ fontsLoaded }) {
  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#000000',
      }}
    >
      <Image
        source={require('../../assets/splash_icon.png')}
        style={{ width: 200, height: 200 }}
        resizeMode="contain"
      />
      <Text
        numberOfLines={1}
        style={{
          position: 'absolute',
          bottom: 60,
          left: 0,
          right: 0,
          textAlign: 'center',
          color: '#FFFFFF',
          fontSize: 24,
          fontFamily: FONT_REGULAR,
          letterSpacing: 1,
          // Hidden until Courier Prime is ready so it never flashes in the system font.
          opacity: fontsLoaded ? 1 : 0,
        }}
      >
        Key Scripts
      </Text>
    </View>
  );
}

function App() {
  const { colors } = useTheme();

  return (
    <>
      <NativeStatusBar
        backgroundColor={colors.background}
        barStyle="dark-content"
        translucent
        animated
      />
      <StatusBar style="dark" />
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
          {/* Without a fallback the provider renders nothing while the database
              opens and migrates, so the JS splash never had a chance to show. */}
          <Suspense fallback={<SplashView fontsLoaded={false} />}>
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
  // Bundled fonts normally resolve on the very first frame, so without a
  // minimum duration the native splash is hidden immediately and never becomes
  // visible in a fast release build (it reads as "no splash at all"). Keep the
  // splash up for at least this long, then hide as soon as fonts are ready.
  const [minElapsed, setMinElapsed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setMinElapsed(true), 1200);
    return () => clearTimeout(t);
  }, []);

  const ready = fontsLoaded && minElapsed;

  useEffect(() => {
    // Dismiss the native splash once the JS splash (logo + app name) and fonts
    // are ready so the launch reads as a single splash. A fail-safe timer also
    // hides it after a short delay, so the app can never get stuck behind the
    // native splash even if fonts take too long.
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  useEffect(() => {
    const failSafe = setTimeout(() => {
      SplashScreen.hideAsync().catch(() => {});
    }, 5000);
    return () => clearTimeout(failSafe);
  }, []);

  if (!ready) return <SplashView fontsLoaded={fontsLoaded} />;

  return (
    <>
      <Startup />
      <App />
    </>
  );
}
