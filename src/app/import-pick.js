import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createScript, updateScriptBlocks } from '../db/scripts';
import { parseFdx } from '../importers/fdx';
import { colors, spacing } from '../theme/colors';

const PICKER_OPEN_DELAY_MS = 350;

function isFdxName(name) {
  return /\.fdx$/i.test(String(name || '').trim());
}

function titleFromName(name) {
  return String(name || '').replace(/\.fdx$/i, '').trim();
}

export default function ImportPickScreen() {
  const db = useSQLiteContext();
  const started = useRef(false);

  const finishWithError = useCallback((message) => {
    Alert.alert('Could not import', message, [{ text: 'OK', onPress: () => router.replace('/') }]);
  }, []);

  const runImport = useCallback(async () => {
    try {
      const result = await getDocumentAsync({
        type: '*/*',
        multiple: false,
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets || !result.assets.length) {
        router.replace('/');
        return;
      }

      const asset = result.assets[0];
      const name = isFdxName(asset.name) ? asset.name.trim() : asset.uri;
      if (!isFdxName(name)) {
        finishWithError('Only Final Draft (.fdx) files can be imported.');
        return;
      }

      const text = await new File(asset.uri).text();
      const { title, author, description, blocks } = parseFdx(text);

      if (!blocks.length) {
        finishWithError('This file does not contain any screenplay content.');
        return;
      }

      const script = await createScript(db, {
        title: title || titleFromName(asset.name),
        description,
        author,
      });
      await updateScriptBlocks(db, script.id, blocks);
      router.replace(`/editor/${script.id}`);
    } catch (_e) {
      finishWithError('The .fdx file could not be imported.');
    }
  }, [db, finishWithError]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const timer = setTimeout(runImport, PICKER_OPEN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [runImport]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.text}>Choose an .fdx file…</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
  text: {
    fontSize: 15,
    color: colors.inkMuted,
  },
});