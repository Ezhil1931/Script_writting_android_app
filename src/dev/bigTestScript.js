// DEVELOPMENT ONLY — builds big test scripts, one in every script format, for
// performance testing (scrolling, Top / End jumps, typing on a long script).
// Used by the "Add big test scripts" button in About, which is shown only in
// development builds (__DEV__). Safe to delete this file and that button.

import { createScript, updateScriptBlocks } from '../db/scripts';
import { SCRIPT_FORMAT_IDS, getScriptFormat } from '../format/scriptFormats';
import { createBlock } from '../models/screenplay';

const PLACES = ['KITCHEN', 'ROOFTOP', 'POLICE STATION', 'TRAIN PLATFORM', 'HOSPITAL CORRIDOR', 'CAR', 'BEACH', 'OFFICE', 'MARKET', 'TEMPLE'];
const TIMES = ['DAY', 'NIGHT', 'MORNING', 'EVENING', 'CONTINUOUS'];
const PEOPLE = ['ARJUN', 'MEERA', 'RAVI', 'DIVYA', 'INSPECTOR KUMAR', 'PRIYA'];
const ACTIONS = [
  'Rain hammers the window. A single bulb flickers above the table.',
  'She walks in slowly, scanning the room before she sits down.',
  'Footsteps echo somewhere behind them. Nobody turns around.',
  'A phone buzzes on the table. He stares at it but does not answer.',
  'The crowd parts as a car pulls up, its headlights cutting through the dust.',
];
const LINES = [
  'I told you this would happen. You never listen to me.',
  'We do not have much time. Whatever you are going to do, do it now.',
  'Where were you last night? And do not lie to me this time.',
  'It is not what it looks like. Let me explain everything.',
  'Then tell me the truth, from the very beginning.',
  'Fine. But after this, we never talk about it again.',
];
const PARENS = ['quietly', 'angry', 'beat', 'to herself', 'smiling'];
const ACTS = ['ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT'];
const SOUNDS = ['Door slams shut', 'Distant thunder', 'Glass shatters', 'Car horn outside'];
const MUSIC = ['Soft piano theme fades in', 'Tense strings rise', 'Upbeat theme returns'];

const pick = (list, i) => list[i % list.length];
const heading = (s) => `${s % 3 === 0 ? 'EXT.' : 'INT.'} ${pick(PLACES, s)} - ${pick(TIMES, s)}`;
const timecode = (sec) => `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

// One "scene" of lines for each format, as [type, text] pairs.
function sceneLines(formatId, s) {
  const out = [];
  const talk = (withParens) => {
    for (let d = 0; d < 8; d++) {
      out.push(['character', pick(PEOPLE, s + d)]);
      if (withParens && d % 3 === 1) out.push(['parenthetical', pick(PARENS, s + d)]);
      out.push(['dialogue', pick(LINES, s * 3 + d)]);
    }
  };
  switch (formatId) {
    case 'tv_multicam':
      if (s % 20 === 0) out.push(['act_heading', `ACT ${pick(ACTS, s / 20)}`]);
      out.push(['scene_heading', heading(s)]);
      out.push(['action', `Scene ${s + 1}. ${pick(ACTIONS, s)}`]);
      talk(true);
      if (s % 5 === 4) out.push(['transition', 'CUT TO:']);
      break;
    case 'stage':
      if (s % 20 === 0) out.push(['act_heading', `ACT ${pick(ACTS, s / 20)}`]);
      out.push(['scene_heading', `SCENE ${s + 1}`]);
      out.push(['stage_direction', pick(ACTIONS, s)]);
      talk(true);
      if (s % 5 === 4) out.push(['transition', 'BLACKOUT.']);
      break;
    case 'av':
      out.push(['scene_heading', heading(s)]);
      for (let d = 0; d < 8; d++) {
        out.push(['video', pick(ACTIONS, s + d)]);
        out.push(['audio', `${pick(PEOPLE, s + d)}: ${pick(LINES, s * 3 + d)}`]);
      }
      if (s % 4 === 3) out.push(['note', 'Check the lighting for this shot.']);
      if (s % 5 === 4) out.push(['transition', 'CUT TO:']);
      break;
    case 'audio':
      out.push(['episode_heading', `SECTION ${s + 1}`]);
      out.push(['timecode', timecode(s * 45)]);
      for (let d = 0; d < 8; d++) {
        out.push(['character', pick(PEOPLE, s + d)]);
        out.push(['dialogue', pick(LINES, s * 3 + d)]);
        if (d === 3) out.push(['sfx', pick(SOUNDS, s)]);
      }
      if (s % 3 === 0) out.push(['music', pick(MUSIC, s)]);
      if (s % 4 === 3) out.push(['note', 'Add room tone here.']);
      break;
    default: // film
      out.push(['scene_heading', heading(s)]);
      out.push(['action', `Scene ${s + 1}. ${pick(ACTIONS, s)}`]);
      talk(true);
      if (s % 5 === 4) out.push(['transition', 'CUT TO:']);
      break;
  }
  return out;
}

function buildBlocks(formatId, sceneCount) {
  // Only element types that the format really has.
  const allowed = new Set(getScriptFormat(formatId).elements);
  const blocks = [];
  for (let s = 0; s < sceneCount; s++) {
    for (const [type, text] of sceneLines(formatId, s)) {
      if (allowed.has(type)) blocks.push(createBlock(type, text, formatId));
    }
  }
  return blocks;
}

// Adds one big script for every script format. Returns [{ format, lines }].
export async function addBigTestScripts(db, sceneCount = 400) {
  const added = [];
  for (const formatId of SCRIPT_FORMAT_IDS) {
    const blocks = buildBlocks(formatId, sceneCount);
    const script = await createScript(db, {
      title: `Big Test — ${getScriptFormat(formatId).shortLabel || formatId} (${sceneCount})`,
      format: formatId,
    });
    await updateScriptBlocks(db, script.id, blocks);
    added.push({ format: formatId, lines: blocks.length });
  }
  return added;
}
