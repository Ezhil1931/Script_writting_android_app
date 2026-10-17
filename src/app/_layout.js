import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useFonts } from 'expo-font';
import { useEffect, useState } from 'react';
import { Image, StatusBar as NativeStatusBar, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { DATABASE_NAME, migrateDbIfNeeded } from '../db/database';
import { purgeExpiredTrash } from '../db/scripts';
import { purgeExpiredSceneTrash } from '../db/scenes';
import { courierFonts, FONT_REGULAR } from '../theme/fonts';
import { ThemeProvider, useTheme } from '../theme/ThemeProvider';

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
  }, [db]);
  return null;
}

function SplashView({ showTitle }) {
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
        style={{ width: 180, height: 180 }}
        resizeMode="contain"
      />
      {/* The title is rendered only once the bundled Courier Prime font has
          finished loading, so the splash text always uses the real
          CourierPrime-Regular face from assets instead of a system fallback. */}
      {showTitle ? (
        <Text
          style={{
            position: 'absolute',
            bottom: 56,
            color: '#FFFFFF',
            fontSize: 22,
            fontFamily: FONT_REGULAR,
            letterSpacing: 1,
          }}
        >
          Key Scripts
        </Text>
      ) : null}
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

const SPLASH_MIN_MS = 1200;

function Shell() {
  const [fontsLoaded] = useFonts(courierFonts);
  const [splashElapsed, setSplashElapsed] = useState(false);

  useEffect(() => {
    // Start the minimum splash time only after the font has loaded, so the
    // Courier Prime title is actually shown (and never flashes a fallback).
    if (!fontsLoaded) return;
    const t = setTimeout(() => setSplashElapsed(true), SPLASH_MIN_MS);
    return () => clearTimeout(t);
  }, [fontsLoaded]);

  if (!fontsLoaded || !splashElapsed) return <SplashView showTitle={fontsLoaded} />;

  return (
    <>
      <Startup />
      <App />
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
          <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDbIfNeeded}>
            <ThemeProvider>
              <Shell />
            </ThemeProvider>
          </SQLiteProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
