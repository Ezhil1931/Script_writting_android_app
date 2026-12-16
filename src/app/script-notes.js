import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppHeader } from '../components/AppHeader';
import { getScript, updateScriptNotes } from '../db/scripts';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const SAVE_DOT_YELLOW = '#F5B301';

export default function ScriptNotesScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const styles = useStyles();
  const { script: rawScriptId } = useLocalSearchParams();
  const scriptId = rawScriptId ? String(rawScriptId) : '';

  const [script, setScript] = useState(null);
  const [notes, setNotes] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState('saved');

  const dirtyRef = useRef(false);
  const latestNotesRef = useRef('');
  const timerRef = useRef(null);

  const persistNotes = useCallback(
    async (text) => {
      if (!scriptId || !dirtyRef.current) return;
      dirtyRef.current = false;
      setStatus('saving');
      try {
        await updateScriptNotes(db, scriptId, text);
        setStatus('saved');
      } catch (_e) {
        dirtyRef.current = true;
        setStatus('error');
        Alert.alert('Could not save notes', 'Please try again.');
      }
    },
    [db, scriptId]
  );

  useFocusEffect(
    useCallback(() => {
      if (!scriptId) return undefined;
      let cancelled = false;
      getScript(db, scriptId)
        .then((row) => {
          if (cancelled || !row) return;
          setScript(row);
          const initial = row.notes ?? '';
          setNotes(initial);
          latestNotesRef.current = initial;
          dirtyRef.current = false;
          setLoaded(true);
        })
        .catch(() => {
          if (!cancelled) setLoaded(true);
        });
      return () => {
        cancelled = true;
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        if (dirtyRef.current) {
          updateScriptNotes(db, scriptId, latestNotesRef.current).catch(() => {});
          dirtyRef.current = false;
        }
      };
    }, [db, scriptId])
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleChange = (text) => {
    setNotes(text);
    latestNotesRef.current = text;
    dirtyRef.current = true;
    setStatus('editing');
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      persistNotes(latestNotesRef.current);
    }, 500);
  };

  const handleBack = async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (dirtyRef.current) {
      await persistNotes(latestNotesRef.current);
    }
    router.back();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <AppHeader
        title="Script Notes"
        subtitle={script?.title}
        onBack={handleBack}
        right={
          <View style={styles.statusWrap}>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor:
                    status === 'saved' ? colors.success : status === 'error' ? colors.danger : SAVE_DOT_YELLOW,
                },
              ]}
            />
            <Text style={styles.autoSave}>Auto-saved</Text>
          </View>
        }
      />
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <View style={styles.wrap}>
          <TextInput
            style={styles.input}
            value={notes}
            onChangeText={handleChange}
            onBlur={() => {
              if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
              }
              persistNotes(latestNotesRef.current);
            }}
            placeholder={loaded ? 'Outline, character ideas, research, reminders…' : 'Loading…'}
            placeholderTextColor={colors.inkFaint}
            editable={loaded}
            multiline
            textAlignVertical="top"
            scrollEnabled
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    safe: { flex: 1, backgroundColor: c.background },
    flex: { flex: 1 },
    statusWrap: { alignItems: 'center', gap: 3 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    autoSave: { fontSize: 10, color: c.inkFaint },
    wrap: {
      flex: 1,
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.lg,
      paddingBottom: spacing.md,
    },
    input: {
      flex: 1,
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.line,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.lg,
      paddingBottom: spacing.md,
      fontSize: 15,
      lineHeight: 22,
      color: c.ink,
    },
  }));
}
