// ScriptDetailsSection - collapsible card shown under the Characters section for
// the formats that offer extra planning numbers: estimated running time
// (two-column AV, audio), cast / speaker statistics (stage, audio) and the
// SFX / Music cue list (audio). Same card, header and animation as
// CharactersSection so the two read as one family.
import { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, Text, View } from 'react-native';
import { getScriptFormat } from '../format/scriptFormats';
import { castStats, cueList, formatDuration, runningTime } from '../format/formatStats';
import { radius, spacing } from '../theme/colors';
import { useThemedStyles } from '../theme/ThemeProvider';

const OPEN_HEIGHT = 320;

// `flat` renders the numbers as a plain, always-open card (used by the Script
// Details page); otherwise it is the collapsible card.
export function ScriptDetailsSection({ blocks, formatId = 'film', expanded = false, onToggle, flat = false }) {
  if (flat) expanded = true;
  const styles = useStyles();
  const profile = getScriptFormat(formatId);
  const { panel, headingKey } = profile;
  const toggle = onToggle ?? (() => {});

  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));
  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 300,
      easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [expanded, progress]);

  // Only worked out while the card is open, so typing in a collapsed card never
  // pays for it.
  const data = useMemo(() => {
    if (!expanded) return null;
    return {
      time: panel.runningTime
        ? runningTime(blocks, headingKey, formatId === 'av' ? 'av' : 'audio')
        : null,
      cast: panel.castStats ? castStats(blocks, headingKey) : null,
      cues: panel.cues ? cueList(blocks, headingKey) : null,
    };
  }, [expanded, blocks, headingKey, formatId, panel.runningTime, panel.castStats, panel.cues]);

  const castLabel = panel.charactersLabel;

  return (
    <View style={styles.card}>
      {flat ? null : (
        <Pressable
          onPress={toggle}
          style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
          accessibilityRole="button"
          accessibilityLabel="Toggle script details section"
        >
          <Text style={styles.title}>Script Details</Text>
          <Text style={styles.arrow}>{expanded ? '↑' : '↓'}</Text>
        </Pressable>
      )}

      <Animated.View
        style={[
          styles.listWrap,
          {
            maxHeight: flat ? undefined : progress.interpolate({ inputRange: [0, 1], outputRange: [0, OPEN_HEIGHT] }),
            opacity: flat ? 1 : progress,
            transform: [{ translateY: flat ? 0 : progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
          },
        ]}
      >
        {data ? (
          <ScrollView style={flat ? undefined : styles.scroll} contentContainerStyle={styles.body} nestedScrollEnabled scrollEnabled={!flat}>
            {data.time ? (
              <View style={styles.block}>
                <View style={styles.rowBetween}>
                  <Text style={styles.heading}>Estimated running time</Text>
                  <Text style={styles.total}>{formatDuration(data.time.total)}</Text>
                </View>
                {data.time.entries.map((e) => (
                  <View key={`${e.num}-${e.label}`} style={styles.rowBetween}>
                    <Text style={styles.item} numberOfLines={1}>
                      {e.num > 0 ? `${panel.headingLabel} ${e.num}${e.label ? ` · ${e.label}` : ''}` : 'Opening'}
                    </Text>
                    <Text style={styles.value}>{formatDuration(e.seconds)}</Text>
                  </View>
                ))}
                {data.time.entries.length === 0 ? <Text style={styles.empty}>Nothing to time yet…</Text> : null}
              </View>
            ) : null}

            {data.cast ? (
              <View style={styles.block}>
                <Text style={styles.heading}>{castLabel}</Text>
                {data.cast.map((c) => (
                  <View key={c.name} style={styles.cast}>
                    <Text style={styles.castName} numberOfLines={1}>
                      {c.name}
                    </Text>
                    <Text style={styles.value}>
                      {c.lines} line{c.lines === 1 ? '' : 's'} · {c.words} words
                      {c.scenes.length ? ` · ${panel.headingLabel.toLowerCase()}${c.scenes.length === 1 ? '' : 's'} ${c.scenes.join(', ')}` : ''}
                    </Text>
                  </View>
                ))}
                {data.cast.length === 0 ? <Text style={styles.empty}>No {castLabel.toLowerCase()} yet…</Text> : null}
              </View>
            ) : null}

            {data.cues ? (
              <View style={styles.block}>
                <Text style={styles.heading}>SFX &amp; Music cues</Text>
                {data.cues.map((cue) => (
                  <View key={cue.id} style={styles.cast}>
                    <Text style={styles.item} numberOfLines={2}>
                      {cue.kind === 'sfx' ? 'SFX' : 'MUSIC'} · {cue.text}
                    </Text>
                    {cue.section ? (
                      <Text style={styles.value} numberOfLines={1}>
                        {cue.section}
                      </Text>
                    ) : null}
                  </View>
                ))}
                {data.cues.length === 0 ? <Text style={styles.empty}>No cues yet…</Text> : null}
              </View>
            ) : null}
          </ScrollView>
        ) : null}
      </Animated.View>
    </View>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    card: {
      width: '100%',
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: c.line,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    headerPressed: { backgroundColor: c.surfaceMuted },
    title: {
      fontSize: 14,
      fontWeight: '600',
      color: c.ink,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    arrow: { fontSize: 18, lineHeight: 22, color: c.accent, fontWeight: '700' },
    listWrap: { overflow: 'hidden' },
    scroll: { maxHeight: OPEN_HEIGHT },
    body: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.md },
    block: { gap: 6 },
    heading: {
      fontSize: 12,
      fontWeight: '700',
      color: c.inkMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    total: { fontSize: 14, fontWeight: '700', color: c.ink },
    item: { flex: 1, fontSize: 12, color: c.editorInk },
    value: { fontSize: 12, color: c.inkMuted },
    cast: { gap: 2, paddingVertical: 2 },
    castName: { fontSize: 12, fontWeight: '700', color: c.editorInk },
    empty: { fontSize: 12, color: c.inkMuted },
  }));
}
