// Pure helpers behind the side panel's per-format extras: cast / speaker
// statistics, estimated running time and the SFX / Music cue list.
/** Spoken pace used for running-time estimates (words per minute). */
export const SPEAKING_WPM = 150;
/** Shortest time a silent AV row is assumed to stay on screen (seconds). */
const MIN_ROW_SECONDS = 3;
const wordsIn = (text) => {
  const t = String(text ?? '').trim();
  return t ? t.split(/\s+/).length : 0;
};
const secondsForWords = (words) => (words / SPEAKING_WPM) * 60;
export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}
function cueName(text) {
  return text.trim().split(/[(\[]/)[0].trim();
}
/** Per-character lines, words and the scenes / sections they speak in. */
export function castStats(blocks, headingKey) {
  const order = [];
  const map = new Map();
  let heading = 0;
  let current = null;
  for (const b of blocks) {
    if (b.type === headingKey && b.text.trim()) {
      heading += 1;
      current = null;
      continue;
    }
    if (b.type === 'character') {
      const name = cueName(b.text);
      current = name || null;
      if (current && !map.has(current)) {
        map.set(current, { lines: 0, words: 0, scenes: new Set() });
        order.push(current);
      }
      continue;
    }
    if (b.type === 'dialogue' && current) {
      const entry = map.get(current);
      const w = wordsIn(b.text);
      if (w > 0) {
        entry.lines += 1;
        entry.words += w;
        if (heading > 0)
          entry.scenes.add(heading);
      }
    }
  }
  return order.map((name) => {
    const e = map.get(name);
    return { name, lines: e.lines, words: e.words, scenes: [...e.scenes].sort((a, b) => a - b) };
  });
}
/**
 * Estimated running time per heading (scene / section) and in total.
 * Audio scripts time the spoken dialogue; AV scripts time each VIDEO row by its
 * paired AUDIO narration, with a short floor for silent rows.
 */
export function runningTime(blocks, headingKey, mode) {
  const entries = [{ num: 0, label: '', seconds: 0 }];
  const add = (seconds) => {
    entries[entries.length - 1].seconds += seconds;
  };
  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    if (b.type === headingKey && b.text.trim()) {
      entries.push({ num: entries.length, label: b.name || b.text.trim(), seconds: 0 });
      continue;
    }
    if (mode === 'audio') {
      if (b.type === 'dialogue')
        add(secondsForWords(wordsIn(b.text)));
      continue;
    }
    if (b.type === 'video') {
      const next = blocks[i + 1];
      const narration = next && next.type === 'audio' ? secondsForWords(wordsIn(next.text)) : 0;
      add(Math.max(MIN_ROW_SECONDS, narration));
      if (next && next.type === 'audio')
        i += 1;
    }
    else if (b.type === 'audio') {
      add(secondsForWords(wordsIn(b.text)));
    }
  }
  const shown = entries.filter((e) => e.num > 0 || e.seconds > 0);
  return { entries: shown, total: shown.reduce((sum, e) => sum + e.seconds, 0) };
}
/** SFX and Music cues in script order, tagged with their section. */
export function cueList(blocks, headingKey) {
  const out = [];
  let section = '';
  for (const b of blocks) {
    if (b.type === headingKey && b.text.trim()) {
      section = b.name || b.text.trim();
      continue;
    }
    if ((b.type === 'sfx' || b.type === 'music') && b.text.trim()) {
      out.push({ id: b.id, kind: b.type, text: b.text.trim(), section });
    }
  }
  return out;
}
