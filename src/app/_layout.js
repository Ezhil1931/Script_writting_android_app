import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SQLiteProvider, useSQLiteContext } from 'expo-sqlite';
import { useFonts } from 'expo-font';
import { useEffect } from 'react';
import { ActivityIndicator, StatusBar as NativeStatusBar, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DATABASE_NAME, migrateDbIfNeeded } from '../db/database';
import { purgeExpiredTrash } from '../db/scripts';
import { courierFonts } from '../theme/fonts';
import { colors } from '../theme/colors';

function Startup() {
  const db = useSQLiteContext();
  useEffect(() => {
    purgeExpiredTrash(db).catch(() => {});
  }, [db]);
  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts(courierFonts);

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrateDbIfNeeded}>
        <Startup />
        <NativeStatusBar
          backgroundColor={colors.background}
          barStyle="dark-content"
          translucent
          animated
        />
        <StatusBar style="dark" />
        <View style={{ flex: 1, backgroundColor: colors.background }}>
          <Stack screenOptions={{ headerShown: false }} />
        </View>
      </SQLiteProvider>
    </SafeAreaProvider>
  );
}