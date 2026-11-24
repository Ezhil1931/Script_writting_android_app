import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createScriptWithBlocks } from '../db/scripts';
import { parseFdx } from '../importers/fdx';
import { importProject, isProjectFileName, parseProject } from '../importers/project';
import { spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const PICKER_OPEN_DELAY_MS = 350;

function isFdxName(name) {
  return /\.fdx$/i.test(String(name || '').trim());
}

function titleFromName(name) {
  return String(name || '').replace(/\.(fdx|keyscript)$/i, '').trim();
}

export default function ImportPickScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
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
      const rawName = String(asset.name || asset.uri || '');
      const isProject = isProjectFileName(rawName);
      if (!isProject && !isFdxName(rawName)) {
        finishWithError('Only Final Draft (.fdx) or Key Scripts (.keyscript) files can be imported.');
        return;
      }

      const text = await new File(asset.uri).text();

      if (isProject) {
        const data = parseProject(text);
        if (!data.blocks.length && !data.characters.length && !data.locations.length && !data.props.length) {
          finishWithError('This project file does not contain any screenplay content.');
          return;
        }
        const projectScript = await importProject(db, data);
        router.replace(`/editor/${projectScript.id}`);
        return;
      }

      const { scriptFormat, title, author, description, blocks } = parseFdx(text);

      if (!blocks.length) {
        finishWithError('This file does not contain any screenplay content.');
        return;
      }

      const script = await createScriptWithBlocks(
        db,
        {
          title: title || titleFromName(asset.name),
          description,
          author,
          format: scriptFormat,
        },
        blocks
      );
      router.replace(`/editor/${script.id}`);
    } catch (_e) {
      finishWithError('The file could not be imported.');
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
        <Text style={styles.text}>Choose an .fdx or .keyscript file…</Text>
      </View>
    </SafeAreaView>
  );
}

// Module-level so `useThemedStyles` gets a stable factory.
const makeStyles = (c) => ({
  safe: {
    flex: 1,
    backgroundColor: c.background,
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
    color: c.inkMuted,
  },
});

function useStyles() {
  return useThemedStyles(makeStyles);
}
