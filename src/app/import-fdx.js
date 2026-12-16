import { useSQLiteContext } from 'expo-sqlite';
import { router } from 'expo-router';
import { File } from 'expo-file-system';
import { clearSharedPayloads, getResolvedSharedPayloadsAsync } from 'expo-sharing';
import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createScriptWithBlocks } from '../db/scripts';
import { parseFdx } from '../importers/fdx';
import { importProject, isProjectFileName, parseProject } from '../importers/project';
import { spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

function pickPayload(payloads) {
  if (!Array.isArray(payloads)) return null;
  return (
    payloads.find((p) => {
      const name = p?.originalName || p?.contentUri || '';
      return /\.fdx$/i.test(name) || /\.keyscript$/i.test(name);
    }) || null
  );
}

function titleFromName(name) {
  if (!name) return '';
  return String(name).replace(/\.(fdx|keyscript)$/i, '').trim();
}

export default function ImportFdxScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const ran = useRef(false);

  const goHome = useCallback((message) => {
    clearSharedPayloads();
    if (message) {
      Alert.alert('Could not import script', message, [
        { text: 'OK', onPress: () => router.replace('/') },
      ]);
    } else {
      router.replace('/');
    }
  }, []);

  const runImport = useCallback(async () => {
    try {
      const payloads = await getResolvedSharedPayloadsAsync();
      const payload = pickPayload(payloads);
      if (!payload) {
        goHome('Nothing to import. Share or open an .fdx or .keyscript file and try again.');
        return;
      }
      const uri = payload.contentUri;
      if (!uri) {
        goHome('The shared file could not be read.');
        return;
      }

      const text = await new File(uri).text();

      if (isProjectFileName(payload.originalName || payload.contentUri)) {
        const data = parseProject(text);
        if (!data.blocks.length && !data.characters.length && !data.locations.length && !data.props.length) {
          goHome('This project file does not contain any screenplay content.');
          return;
        }
        const projectScript = await importProject(db, data);
        clearSharedPayloads();
        router.replace(`/editor/${projectScript.id}`);
        return;
      }

      const { scriptFormat, title, author, description, blocks } = parseFdx(text);

      if (!blocks.length) {
        goHome('This file does not contain any screenplay content.');
        return;
      }

      const script = await createScriptWithBlocks(
        db,
        {
          title: title || titleFromName(payload.originalName),
          description,
          author,
          format: scriptFormat,
        },
        blocks
      );
      clearSharedPayloads();
      router.replace(`/editor/${script.id}`);
    } catch (_e) {
      goHome('The file could not be imported.');
    }
  }, [db, goHome]);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    runImport();
  }, [runImport]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom', 'left', 'right']}>
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.accent} />
        <Text style={styles.text}>Importing script…</Text>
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
