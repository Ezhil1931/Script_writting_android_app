import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader } from '../components/AppHeader';
import { ShimmerBar, ShimmerCard } from '../components/Shimmer';
import { formatDateTime, relativeTimeLong } from '../utils/datetime';
import { getScript } from '../db/scripts';
import { castStats, cueList, formatDuration, runningTime } from '../format/formatStats';
import { formatLook } from '../format/formatTheme';
import { getScriptFormat } from '../format/scriptFormats';
import { countWords, estimatePages } from '../models/screenplay';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const CONTENT_MAX_WIDTH = 560;

// Automatic numbers for a script, on a page of their own so the typing area
// stays light however long the script grows. Nothing here is typed in: it is
// all worked out from the script text.
export default function ScriptDetailsScreen() {
  const db = useSQLiteContext();
  const { colors } = useTheme();
  const styles = useStyles();
  const { script: scriptId } = useLocalSearchParams();
  const [script, setScript] = useState(null);

  useFocusEffect(
    useCallback(() => {
      if (!scriptId) return;
      getScript(db, String(scriptId))
        .then(setScript)
        .catch(() => {});
    }, [db, scriptId])
  );

  const data = useMemo(() => {
    if (!script) return null;
    const profile = getScriptFormat(script.format);
    const { panel, headingKey } = profile;
    const blocks = script.content;
    const headings = blocks.filter((b) => b.type === headingKey && b.text.trim()).length;
    const cast = castStats(blocks, headingKey);
    return {
      noun: panel.headingLabel,
      castLabel: panel.charactersLabel,
      words: countWords(blocks),
      pages: estimatePages(blocks, script.format),
      headings,
      cast,
      time: panel.runningTime
        ? runningTime(blocks, headingKey, script.format === 'av' ? 'av' : 'audio')
        : null,
      cues: panel.cues ? cueList(blocks, headingKey) : null,
    };
  }, [script]);

  // The script's format colour tints icons, bars, headings and tags; text stays black.
  const look = formatLook(colors, script?.format ?? 'film');
  const maxWords = data ? Math.max(1, ...data.cast.map((c) => c.words)) : 1;
  const maxSeconds = data?.time ? Math.max(1, ...data.time.entries.map((e) => e.seconds)) : 1;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <AppHeader title="Script Details" subtitle={script?.title} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {data ? (
          <View style={styles.column}>
            {/* Overview tiles */}
            <View style={styles.tiles}>
              <Tile styles={styles} icon="document-text-outline" color={look.fg} value={data.pages} label="Pages" />
              <Tile styles={styles} icon="text-outline" color={look.fg} value={data.words} label="Words" />
              <Tile
                styles={styles}
                icon="albums-outline"
                color={look.fg}
                value={data.headings}
                label={`${data.noun}${data.headings === 1 ? '' : 's'}`}
              />
              <Tile
                styles={styles}
                icon={data.time ? 'time-outline' : 'people-outline'}
                color={look.fg}
                value={data.time ? formatDuration(data.time.total) : data.cast.length}
                label={data.time ? 'Running time' : data.castLabel}
              />
            </View>

            {/* When the script was created and last edited */}
            <View style={styles.infoCard}>
              <InfoRow
                styles={styles}
                icon="calendar-outline"
                color={look.fg}
                label="Created"
                value={formatDateTime(script.createdAt) || '—'}
              />
              <View style={styles.infoDivider} />
              <InfoRow
                styles={styles}
                icon="create-outline"
                color={look.fg}
                label="Last edited"
                value={
                  script.updatedAt
                    ? `${formatDateTime(script.updatedAt)} · ${relativeTimeLong(script.updatedAt)}`
                    : '—'
                }
              />
            </View>

            {/* Running time per scene / section */}
            {data.time ? (
              <Card look={look} styles={styles} icon="time-outline" title="Running time" note="Estimated at 150 words a minute">
                {data.time.entries.length === 0 ? (
                  <Text style={styles.empty}>Nothing to time yet. Start writing and it appears here.</Text>
                ) : (
                  data.time.entries.map((e) => (
                    <View key={`${e.num}-${e.label}`} style={styles.barRow}>
                      <View style={styles.barHead}>
                        <Text style={styles.barName} numberOfLines={1}>
                          {e.num > 0 ? `${data.noun} ${e.num}${e.label ? ` · ${e.label}` : ''}` : 'Opening'}
                        </Text>
                        <Text style={styles.barValue}>{formatDuration(e.seconds)}</Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { backgroundColor: look.fg, width: `${Math.max(3, (e.seconds / maxSeconds) * 100)}%` }]} />
                      </View>
                    </View>
                  ))
                )}
              </Card>
            ) : null}

            {/* Cast / speakers */}
            {data.cast.length > 0 || !data.time ? (
              <Card look={look} styles={styles} icon="people-outline" title={data.castLabel}>
                {data.cast.length === 0 ? (
                  <Text style={styles.empty}>No {data.castLabel.toLowerCase()} yet. They appear once you write dialogue.</Text>
                ) : (
                  data.cast.map((c) => (
                    <View key={c.name} style={styles.barRow}>
                      <View style={styles.barHead}>
                        <Text style={styles.barName} numberOfLines={1}>
                          {c.name}
                        </Text>
                        <Text style={styles.barValue}>
                          {c.lines} line{c.lines === 1 ? '' : 's'} · {c.words} words
                        </Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.barFill, { backgroundColor: look.fg, width: `${Math.max(3, (c.words / maxWords) * 100)}%` }]} />
                      </View>
                      {c.scenes.length > 0 ? (
                        <SceneNumbers
                          styles={styles}
                          noun={data.noun}
                          scenes={c.scenes}
                          color={look.fg}
                        />
                      ) : null}
                    </View>
                  ))
                )}
              </Card>
            ) : null}

            {/* SFX and music cues */}
            {data.cues ? (
              <Card look={look} styles={styles} icon="musical-notes-outline" title="SFX & Music cues">
                {data.cues.length === 0 ? (
                  <Text style={styles.empty}>No cues yet. Add SFX or Music lines to see them listed here.</Text>
                ) : (
                  data.cues.map((cue) => (
                    <View key={cue.id} style={styles.cueRow}>
                      <View style={[styles.cueTag, { backgroundColor: look.bg }, cue.kind === 'music' && styles.cueTagMusic, cue.kind === 'music' && { borderColor: look.fg }]}>
                        <Text style={[styles.cueTagText, { color: look.fg }]}>
                          {cue.kind === 'sfx' ? 'SFX' : 'MUSIC'}
                        </Text>
                      </View>
                      <View style={styles.cueBody}>
                        <Text style={styles.cueText}>{cue.text}</Text>
                        {cue.section ? (
                          <Text style={styles.barSub} numberOfLines={1}>
                            {cue.section}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                  ))
                )}
              </Card>
            ) : null}
          </View>
        ) : (
          <DetailsSkeleton styles={styles} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// The scenes a character appears in. A long list (big scripts) shows only the
// first few numbers, with a "Show all" toggle that opens the rest in place.
const SCENES_SHOWN = 12;
function SceneNumbers({ styles, noun, scenes, color }) {
  const [open, setOpen] = useState(false);
  const long = scenes.length > SCENES_SHOWN;
  const shown = long && !open ? scenes.slice(0, SCENES_SHOWN) : scenes;
  const hidden = scenes.length - SCENES_SHOWN;
  return (
    <View>
      <Text style={styles.barSub}>
        {noun}
        {scenes.length === 1 ? '' : 's'} {shown.join(', ')}
        {long && !open ? ' …' : ''}
      </Text>
      {long ? (
        <Pressable
          onPress={() => setOpen((v) => !v)}
          hitSlop={8}
          style={styles.moreBtn}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
        >
          <Text style={[styles.moreText, { color }]}>
            {open ? 'Show less' : `Show all ${scenes.length} (${hidden} more)`}
          </Text>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={color} />
        </Pressable>
      ) : null}
    </View>
  );
}

function InfoRow({ styles, icon, color, label, value }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={18} color={color} />
      <View style={styles.infoBody}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

// Shimmer in the shape of this page (four number tiles, the dates card and a
// list card) while the script is read and counted.
function DetailsSkeleton({ styles }) {
  return (
    <View style={styles.column} accessibilityRole="progressbar" accessibilityLabel="Loading script details">
      <View style={styles.tiles}>
        {[0, 1, 2, 3].map((i) => (
          <ShimmerCard key={i} style={styles.skeletonTile}>
            <ShimmerBar width={18} height={18} round />
            <ShimmerBar width="45%" height={24} style={styles.skeletonGap} />
            <ShimmerBar width="60%" height={10} style={styles.skeletonGap} />
          </ShimmerCard>
        ))}
      </View>
      <ShimmerCard style={styles.skeletonCard}>
        {[0, 1].map((i) => (
          <View key={i} style={[styles.infoRow, i > 0 && styles.skeletonGapLg]}>
            <ShimmerBar width={18} height={18} round />
            <View style={styles.infoBody}>
              <ShimmerBar width="25%" height={9} />
              <ShimmerBar width="65%" height={12} style={styles.skeletonGap} />
            </View>
          </View>
        ))}
      </ShimmerCard>
      <ShimmerCard style={styles.skeletonCard}>
        <ShimmerBar width="35%" height={12} />
        {['80%', '60%', '72%', '50%'].map((w, i) => (
          <View key={i} style={styles.skeletonGapLg}>
            <ShimmerBar width={w} height={11} />
            <ShimmerBar width="100%" height={6} round style={styles.skeletonGap} />
          </View>
        ))}
      </ShimmerCard>
    </View>
  );
}

function Tile({ styles, icon, color, value, label }) {
  return (
    <View style={styles.tile}>
      <Ionicons name={icon} size={18} color={color} />
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function Card({ styles, look, icon, title, note, children }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Ionicons name={icon} size={16} color={look.fg} />
        <Text style={[styles.cardTitle, { color: look.fg }]}>{title}</Text>
      </View>
      {note ? <Text style={styles.cardNote}>{note}</Text> : null}
      <View style={styles.cardBody}>{children}</View>
    </View>
  );
}

function useStyles() {
  return useThemedStyles((c) => ({
    safe: { flex: 1, backgroundColor: c.background },
    content: { padding: spacing.md, paddingBottom: spacing.xl, alignItems: 'center' },
    column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, gap: spacing.md },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    tile: {
      flexGrow: 1,
      flexBasis: '47%',
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      gap: 2,
      borderWidth: 1,
      borderColor: c.line,
    },
    tileValue: { fontSize: 26, fontWeight: '800', color: c.ink, marginTop: 4 },
    tileLabel: { fontSize: 12, fontWeight: '600', color: c.inkMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
    card: {
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: c.line,
    },
    cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 14, fontWeight: '700', color: c.ink, textTransform: 'uppercase', letterSpacing: 0.5 },
    cardNote: { fontSize: 12, color: c.inkMuted, marginTop: 4 },
    cardBody: { marginTop: spacing.md, gap: spacing.md },
    empty: { fontSize: 13, color: c.inkMuted, lineHeight: 19 },
    barRow: { gap: 6 },
    barHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    barName: { flex: 1, fontSize: 14, fontWeight: '600', color: c.ink },
    barValue: { fontSize: 12, fontWeight: '600', color: c.inkMuted },
    barTrack: { height: 6, borderRadius: 3, backgroundColor: c.surfaceMuted, overflow: 'hidden' },
    barFill: { height: 6, borderRadius: 3, backgroundColor: c.accent },
    barSub: { fontSize: 12, color: c.inkMuted },
    cueRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    cueTag: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: c.accentSoft },
    // Music is outlined so it reads apart from SFX while staying in the format colour.
    cueTagMusic: { backgroundColor: 'transparent', borderWidth: 1 },
    cueTagText: { fontSize: 10, fontWeight: '800', color: c.accentDeep, letterSpacing: 0.4 },
    cueBody: { flex: 1, gap: 2 },
    cueText: { fontSize: 14, color: c.ink, lineHeight: 20 },
    moreBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 4 },
    moreText: { fontSize: 12, fontWeight: '700' },
    // Created / last edited card.
    infoCard: {
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      borderWidth: 1,
      borderColor: c.line,
    },
    infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    infoBody: { flex: 1, gap: 2 },
    infoLabel: { fontSize: 12, fontWeight: '600', color: c.inkMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
    infoValue: { fontSize: 14, fontWeight: '600', color: c.ink },
    infoDivider: { height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginVertical: spacing.md },
    // Shimmer placeholders (same boxes as the real tiles and cards).
    skeletonTile: {
      flexGrow: 1,
      flexBasis: '47%',
      borderRadius: radius.lg,
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    skeletonCard: { borderRadius: radius.lg, padding: spacing.lg },
    skeletonGap: { marginTop: 8 },
    skeletonGapLg: { marginTop: spacing.md },
  }));
}
