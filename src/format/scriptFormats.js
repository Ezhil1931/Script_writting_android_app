// Script-format profiles (ported from the PC app's src/model/scriptFormats.ts).
//
// Every format shares one block model (block.text) but owns:
//   * the elements its toolbar offers,
//   * the smart Enter / next-element rules,
//   * on-screen typography,
//   * printed page geometry used by the PDF / DOCX / HTML exporters,
//   * which planning tools (scene breakdown, characters, props) apply.
//
// Pure data and helpers: no React Native imports, so exporters can use it too.
// Film scripts keep the exact geometry they always had.

export const SCRIPT_FORMAT_IDS = ['film', 'tv_multicam', 'av', 'stage', 'audio'];

const FILM_BLOCKS = {
  scene_heading: {
    label: 'Scene Heading',
    fontSize: 12,
    fontWeight: 700,
    textAlign: 'left',
    textTransform: 'uppercase',
    indentLeft: 0,
    indentRight: 0,
    widthFraction: 0.96,
    marginTop: 18,
    marginBottom: 4,
    lineHeight: 16,
  },
  action: {
    label: 'Action',
    fontSize: 12,
    fontWeight: 400,
    textAlign: 'left',
    textTransform: 'none',
    indentLeft: 0,
    indentRight: 0,
    widthFraction: 0.96,
    marginTop: 14,
    marginBottom: 4,
    lineHeight: 16,
  },
  character: {
    label: 'Character',
    fontSize: 12,
    fontWeight: 700,
    textAlign: 'center',
    textTransform: 'uppercase',
    indentLeft: 0.28,
    indentRight: 0.28,
    widthFraction: 0.44,
    marginTop: 16,
    marginBottom: 2,
    lineHeight: 16,
  },
  parenthetical: {
    label: 'Parenthetical',
    fontSize: 12,
    fontWeight: 400,
    textAlign: 'center',
    textTransform: 'none',
    indentLeft: 0.32,
    indentRight: 0.32,
    widthFraction: 0.4,
    marginTop: 2,
    marginBottom: 2,
    lineHeight: 15,
  },
  dialogue: {
    label: 'Dialogue',
    fontSize: 12,
    fontWeight: 400,
    textAlign: 'left',
    textTransform: 'none',
    indentLeft: 0.26,
    indentRight: 0.26,
    widthFraction: 0.52,
    marginTop: 2,
    marginBottom: 2,
    lineHeight: 16,
  },
  transition: {
    label: 'Transition',
    fontSize: 12,
    fontWeight: 700,
    textAlign: 'right',
    textTransform: 'uppercase',
    indentLeft: 0,
    indentRight: 0.1,
    widthFraction: 0.9,
    marginTop: 18,
    marginBottom: 4,
    lineHeight: 16,
  },
  shot: {
    label: 'Shot',
    fontSize: 12,
    fontWeight: 700,
    textAlign: 'left',
    textTransform: 'uppercase',
    indentLeft: 0,
    indentRight: 0,
    widthFraction: 0.96,
    marginTop: 14,
    marginBottom: 4,
    lineHeight: 16,
  },
};

const FILM_PRINT = {
  pageWidth: 595,
  pageHeight: 842,
  marginTop: 72,
  marginBottom: 72,
  marginLeft: 108,
  marginRight: 72,
  fontSize: 12,
  lineHeight: 13,
  titleTop: 375,
  layout: {
    scene_heading: { left: 0, right: 0 },
    action: { left: 0, right: 0 },
    character: { left: 144.28, right: 144.28 },
    parenthetical: { left: 107.5, right: 167.4 },
    dialogue: { left: 70.58, right: 78.22 },
    transition: { left: 0, right: 41.5 },
    shot: { left: 0, right: 0 },
  },
  margins: {
    scene_heading: { top: 23.2, bottom: 13.3 },
    action: { top: 11.5, bottom: 2 },
    character: { top: 23.2, bottom: 1.3 },
    parenthetical: { top: 11.5, bottom: 2 },
    dialogue: { top: 1.3, bottom: 2 },
  },
  align: { character: 'left', parenthetical: 'left' },
};

export const FORMAT_PROFILES = {
  film: {
    id: 'film',
    label: 'Feature Film',
    shortLabel: 'Film',
    description: 'Standard one-column screenplay: scenes, action, dialogue and shots.',
    elements: [
      'scene_heading',
      'action',
      'character',
      'dialogue',
      'parenthetical',
      'transition',
      'shot',
    ],
    smartNext: {
      scene_heading: 'action',
      action: 'action',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'dialogue',
      transition: 'action',
      shot: 'action',
    },
    nextPickerDefault: {
      scene_heading: 'action',
      action: 'action',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'action',
      transition: 'action',
      shot: 'action',
    },
    uppercase: ['scene_heading', 'character', 'transition', 'shot'],
    headingKey: 'scene_heading',
    blocks: FILM_BLOCKS,
    print: FILM_PRINT,
    editor: {
      width: 'min(760px, calc(100% - 48px))',
      padding: '48px 56px 64px',
      measure: 460,
    },
    title: { credit: 'Written by' },
    features: { breakdown: true, keyscript: true, sceneNav: true },
    panel: {
      enabled: true,
      headingLabel: 'Scene',
      location: 'Location',
      props: true,
      characters: true,
      charactersLabel: 'Characters',
      // Character profiles (gender, age, role, relationships) are stored only
      // for formats that plan a cast; others just list names from the dialogue.
      characterProfiles: true,
      castStats: false,
      runningTime: false,
      cues: false,
    },
  },

  tv_multicam: {
    id: 'tv_multicam',
    label: 'TV Script — Multi-Camera Sitcom',
    shortLabel: 'TV Multi-Cam',
    description:
      'Broadcast sitcom layout: act and set headings, centred cues and wide double-spaced dialogue.',
    elements: [
      'act_heading',
      'scene_heading',
      'action',
      'character',
      'dialogue',
      'parenthetical',
      'transition',
    ],
    smartNext: {
      act_heading: 'scene_heading',
      scene_heading: 'action',
      action: 'action',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'character',
      transition: 'act_heading',
    },
    nextPickerDefault: {
      act_heading: 'scene_heading',
      scene_heading: 'action',
      action: 'action',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'character',
      transition: 'act_heading',
    },
    // Multi-cam convention: action / stage directions are ALL CAPS and the
    // whole script is double-spaced (24pt lines), headings underlined.
    uppercase: ['act_heading', 'scene_heading', 'action', 'character', 'transition'],
    headingKey: 'scene_heading',
    blocks: {
      act_heading: {
        label: 'Act Heading',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'center',
        textTransform: 'uppercase',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 1,
        marginTop: 18,
        marginBottom: 8,
        lineHeight: 24,
        underline: true,
      },
      scene_heading: {
        ...FILM_BLOCKS.scene_heading,
        marginTop: 12,
        marginBottom: 0,
        lineHeight: 24,
        underline: true,
      },
      action: {
        ...FILM_BLOCKS.action,
        textTransform: 'uppercase',
        marginTop: 6,
        marginBottom: 0,
        lineHeight: 24,
      },
      character: {
        label: 'Character',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'center',
        textTransform: 'uppercase',
        indentLeft: 0.3,
        indentRight: 0.3,
        widthFraction: 0.4,
        marginTop: 6,
        marginBottom: 0,
        lineHeight: 24,
      },
      dialogue: {
        label: 'Dialogue',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0.17,
        indentRight: 0.09,
        widthFraction: 0.74,
        marginTop: 0,
        marginBottom: 4,
        lineHeight: 24,
      },
      parenthetical: {
        label: 'Parenthetical',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0.25,
        indentRight: 0.22,
        widthFraction: 0.53,
        marginTop: 0,
        marginBottom: 0,
        lineHeight: 24,
      },
      transition: {
        ...FILM_BLOCKS.transition,
        marginTop: 6,
        marginBottom: 0,
        lineHeight: 24,
      },
    },
    print: {
      pageWidth: 595,
      pageHeight: 842,
      marginTop: 72,
      marginBottom: 72,
      marginLeft: 108,
      marginRight: 72,
      fontSize: 12,
      lineHeight: 24,
      titleTop: 375,
      layout: {
        act_heading: { left: 0, right: 0 },
        scene_heading: { left: 0, right: 0 },
        action: { left: 0, right: 0 },
        character: { left: 126, right: 126 },
        parenthetical: { left: 100, right: 140 },
        dialogue: { left: 72, right: 36 },
        transition: { left: 0, right: 30 },
      },
      margins: {
        act_heading: { top: 24, bottom: 12 },
        scene_heading: { top: 24, bottom: 0 },
        action: { top: 24, bottom: 0 },
        character: { top: 24, bottom: 0 },
        parenthetical: { top: 0, bottom: 0 },
        dialogue: { top: 0, bottom: 0 },
        transition: { top: 24, bottom: 0 },
      },
      align: { act_heading: 'center', character: 'center', parenthetical: 'left' },
    },
    editor: {
      width: 'min(820px, calc(100% - 48px))',
      padding: '48px 60px 64px',
      measure: 500,
    },
    title: { credit: 'Written by', subtitle: 'A Multi-Camera Television Script' },
    features: { breakdown: true, keyscript: true, sceneNav: true },
    panel: {
      enabled: true,
      headingLabel: 'Scene',
      location: 'Set',
      props: false,
      characters: true,
      charactersLabel: 'Characters',
      // Character profiles (gender, age, role, relationships) are stored only
      // for formats that plan a cast; others just list names from the dialogue.
      characterProfiles: false,
      castStats: true,
      runningTime: false,
      cues: false,
    },
  },

  av: {
    id: 'av',
    label: 'Two-Column Audio-Visual Script',
    shortLabel: 'AV Two-Column',
    description:
      'Side-by-side VIDEO and AUDIO columns for commercials, trailers, explainers and AV presentations.',
    elements: ['scene_heading', 'video', 'audio', 'note', 'transition'],
    smartNext: {
      scene_heading: 'video',
      video: 'audio',
      audio: 'video',
      note: 'video',
      transition: 'scene_heading',
    },
    nextPickerDefault: {
      scene_heading: 'video',
      video: 'audio',
      audio: 'video',
      note: 'video',
      transition: 'scene_heading',
    },
    uppercase: ['scene_heading', 'transition'],
    headingKey: 'scene_heading',
    blocks: {
      scene_heading: {
        ...FILM_BLOCKS.scene_heading,
        marginTop: 18,
        marginBottom: 8,
      },
      video: {
        label: 'Video',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 0.5,
        marginTop: 6,
        marginBottom: 6,
        lineHeight: 16,
      },
      audio: {
        label: 'Audio',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 0.5,
        marginTop: 6,
        marginBottom: 6,
        lineHeight: 16,
      },
      note: {
        label: 'Note',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 1,
        marginTop: 10,
        marginBottom: 6,
        lineHeight: 16,
        italic: true,
      },
      transition: {
        ...FILM_BLOCKS.transition,
        marginTop: 16,
        marginBottom: 6,
      },
    },
    print: {
      pageWidth: 595,
      pageHeight: 842,
      marginTop: 54,
      marginBottom: 54,
      marginLeft: 54,
      marginRight: 54,
      fontSize: 12,
      lineHeight: 13,
      titleTop: 340,
      twoColumn: true,
      columnGap: 9,
      layout: {
        scene_heading: { left: 0, right: 0 },
        note: { left: 0, right: 0 },
        transition: { left: 0, right: 0 },
        video: { left: 0, right: 0 },
        audio: { left: 0, right: 0 },
      },
      margins: {
        scene_heading: { top: 20, bottom: 10 },
        note: { top: 10, bottom: 4 },
        transition: { top: 16, bottom: 4 },
        video: { top: 6, bottom: 6 },
        audio: { top: 6, bottom: 6 },
      },
    },
    editor: {
      width: 'min(1100px, calc(100% - 32px))',
      padding: '40px 44px 56px',
      measure: 720,
    },
    title: { credit: 'Written by', subtitle: 'An Audio-Visual Script' },
    features: { breakdown: true, keyscript: true, sceneNav: true },
    panel: {
      enabled: true,
      headingLabel: 'Scene',
      location: 'Location',
      props: true,
      characters: false,
      charactersLabel: 'Characters',
      // Character profiles (gender, age, role, relationships) are stored only
      // for formats that plan a cast; others just list names from the dialogue.
      characterProfiles: false,
      castStats: false,
      runningTime: true,
      cues: false,
    },
  },

  stage: {
    id: 'stage',
    label: 'Stage Play Script',
    shortLabel: 'Stage Play',
    description:
      'Theatre layout with act/scene headings, italic stage directions and centred character cues.',
    elements: [
      'act_heading',
      'scene_heading',
      'stage_direction',
      'character',
      'dialogue',
      'parenthetical',
      'transition',
    ],
    smartNext: {
      act_heading: 'scene_heading',
      scene_heading: 'stage_direction',
      stage_direction: 'stage_direction',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'character',
      transition: 'act_heading',
    },
    nextPickerDefault: {
      act_heading: 'scene_heading',
      scene_heading: 'stage_direction',
      stage_direction: 'character',
      character: 'dialogue',
      parenthetical: 'dialogue',
      dialogue: 'character',
      transition: 'act_heading',
    },
    uppercase: ['act_heading', 'scene_heading', 'character', 'transition'],
    headingKey: 'scene_heading',
    blocks: {
      act_heading: {
        label: 'Act Heading',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'center',
        textTransform: 'uppercase',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 1,
        marginTop: 28,
        marginBottom: 16,
        lineHeight: 16,
      },
      scene_heading: {
        label: 'Scene Heading',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'center',
        textTransform: 'uppercase',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 1,
        marginTop: 22,
        marginBottom: 10,
        lineHeight: 16,
      },
      stage_direction: {
        label: 'Stage Direction',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0.1,
        indentRight: 0.1,
        widthFraction: 0.8,
        marginTop: 12,
        marginBottom: 4,
        lineHeight: 16,
        italic: true,
      },
      character: {
        label: 'Character',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'center',
        textTransform: 'uppercase',
        indentLeft: 0.3,
        indentRight: 0.3,
        widthFraction: 0.4,
        marginTop: 18,
        marginBottom: 0,
        lineHeight: 16,
      },
      dialogue: {
        label: 'Dialogue',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0.2,
        indentRight: 0.16,
        widthFraction: 0.64,
        marginTop: 2,
        marginBottom: 8,
        lineHeight: 16,
      },
      parenthetical: {
        label: 'Parenthetical',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0.26,
        indentRight: 0.22,
        widthFraction: 0.52,
        marginTop: 2,
        marginBottom: 2,
        lineHeight: 15,
      },
    },
    print: {
      pageWidth: 595,
      pageHeight: 842,
      marginTop: 72,
      marginBottom: 72,
      marginLeft: 84,
      marginRight: 72,
      fontSize: 12,
      lineHeight: 13,
      titleTop: 360,
      layout: {
        act_heading: { left: 0, right: 0 },
        scene_heading: { left: 0, right: 0 },
        stage_direction: { left: 32, right: 32 },
        character: { left: 140, right: 140 },
        parenthetical: { left: 105, right: 155 },
        dialogue: { left: 60, right: 60 },
        transition: { left: 0, right: 30 },
      },
      margins: {
        act_heading: { top: 28, bottom: 16 },
        scene_heading: { top: 22, bottom: 12 },
        stage_direction: { top: 12, bottom: 4 },
        character: { top: 20, bottom: 0 },
        parenthetical: { top: 6, bottom: 2 },
        dialogue: { top: 1, bottom: 8 },
        transition: { top: 18, bottom: 4 },
      },
      align: {
        act_heading: 'center',
        scene_heading: 'center',
        character: 'center',
        parenthetical: 'left',
      },
    },
    editor: {
      width: 'min(800px, calc(100% - 48px))',
      padding: '56px 80px 72px',
      measure: 500,
    },
    title: { credit: 'A Play by', subtitle: 'A Stage Play' },
    features: { breakdown: true, keyscript: true, sceneNav: true },
    panel: {
      enabled: true,
      headingLabel: 'Scene',
      location: null,
      props: true,
      characters: true,
      charactersLabel: 'Characters',
      // Character profiles (gender, age, role, relationships) are stored only
      // for formats that plan a cast; others just list names from the dialogue.
      characterProfiles: true,
      castStats: true,
      runningTime: false,
      cues: false,
    },
  },

  audio: {
    id: 'audio',
    label: 'Audio / Podcast Script',
    shortLabel: 'Audio / Podcast',
    description:
      'Single-column podcast layout with timecodes, speaker cues, SFX, music and production notes.',
    elements: [
      'episode_heading',
      'timecode',
      'character',
      'dialogue',
      'sfx',
      'music',
      'note',
    ],
    smartNext: {
      episode_heading: 'timecode',
      timecode: 'character',
      character: 'dialogue',
      dialogue: 'character',
      sfx: 'character',
      music: 'character',
      note: 'character',
    },
    nextPickerDefault: {
      episode_heading: 'timecode',
      timecode: 'character',
      character: 'dialogue',
      dialogue: 'character',
      sfx: 'character',
      music: 'character',
      note: 'character',
    },
    uppercase: ['episode_heading', 'character', 'sfx', 'music'],
    headingKey: 'episode_heading',
    blocks: {
      episode_heading: {
        label: 'Section / Episode',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'left',
        textTransform: 'uppercase',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 1,
        marginTop: 24,
        marginBottom: 10,
        lineHeight: 16,
      },
      timecode: {
        label: 'Timecode',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0,
        indentRight: 0,
        widthFraction: 1,
        marginTop: 18,
        marginBottom: 2,
        lineHeight: 16,
      },
      character: {
        label: 'Speaker',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'left',
        textTransform: 'uppercase',
        indentLeft: 0.06,
        indentRight: 0.06,
        widthFraction: 0.88,
        marginTop: 12,
        marginBottom: 0,
        lineHeight: 16,
      },
      dialogue: {
        label: 'Dialogue',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0.06,
        indentRight: 0.05,
        widthFraction: 0.89,
        marginTop: 1,
        marginBottom: 4,
        lineHeight: 16,
      },
      sfx: {
        label: 'SFX',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'left',
        textTransform: 'uppercase',
        indentLeft: 0.06,
        indentRight: 0.06,
        widthFraction: 0.88,
        marginTop: 12,
        marginBottom: 4,
        lineHeight: 16,
      },
      music: {
        label: 'Music',
        fontSize: 12,
        fontWeight: 700,
        textAlign: 'left',
        textTransform: 'uppercase',
        indentLeft: 0.06,
        indentRight: 0.06,
        widthFraction: 0.88,
        marginTop: 12,
        marginBottom: 4,
        lineHeight: 16,
      },
      note: {
        label: 'Production Note',
        fontSize: 12,
        fontWeight: 400,
        textAlign: 'left',
        textTransform: 'none',
        indentLeft: 0.12,
        indentRight: 0.12,
        widthFraction: 0.76,
        marginTop: 10,
        marginBottom: 6,
        lineHeight: 16,
        italic: true,
      },
    },
    print: {
      pageWidth: 595,
      pageHeight: 842,
      marginTop: 72,
      marginBottom: 72,
      marginLeft: 72,
      marginRight: 72,
      fontSize: 12,
      lineHeight: 13,
      titleTop: 360,
      layout: {
        episode_heading: { left: 0, right: 0 },
        timecode: { left: 0, right: 0 },
        character: { left: 0, right: 0 },
        dialogue: { left: 36, right: 20 },
        sfx: { left: 0, right: 0 },
        music: { left: 0, right: 0 },
        note: { left: 18, right: 18 },
      },
      margins: {
        episode_heading: { top: 26, bottom: 12 },
        timecode: { top: 18, bottom: 2 },
        character: { top: 12, bottom: 0 },
        dialogue: { top: 0, bottom: 2 },
        sfx: { top: 12, bottom: 2 },
        music: { top: 12, bottom: 2 },
        note: { top: 10, bottom: 6 },
      },
      align: { character: 'left' },
    },
    editor: {
      width: 'min(800px, calc(100% - 48px))',
      padding: '48px 56px 64px',
      measure: 500,
    },
    title: { credit: 'Written by', subtitle: 'An Audio / Podcast Script' },
    features: { breakdown: true, keyscript: true, sceneNav: false },
    panel: {
      enabled: true,
      headingLabel: 'Section',
      location: null,
      props: false,
      characters: true,
      charactersLabel: 'Speakers',
      // Character profiles (gender, age, role, relationships) are stored only
      // for formats that plan a cast; others just list names from the dialogue.
      characterProfiles: false,
      castStats: true,
      runningTime: true,
      cues: true,
    },
  },
};


/** Metadata for the New Script chooser and card badges. */
export const SCRIPT_FORMAT_LIST = SCRIPT_FORMAT_IDS.map((id) => {
  const p = FORMAT_PROFILES[id];
  return {
    id,
    label: p.label,
    shortLabel: p.shortLabel,
    description: p.description,
  };
});

export function isScriptFormatId(value) {
  return typeof value === 'string' && SCRIPT_FORMAT_IDS.includes(value);
}

export function normalizeScriptFormat(value) {
  return isScriptFormatId(value) ? value : 'film';
}

export function getScriptFormat(value) {
  return FORMAT_PROFILES[normalizeScriptFormat(value)];
}

export function elementsForFormat(value) {
  return getScriptFormat(value).elements;
}

export function smartNextFor(value, type) {
  const profile = getScriptFormat(value);
  return profile.smartNext[type] ?? profile.elements[1] ?? profile.elements[0] ?? 'action';
}

export function nextPickerDefaultFor(value, type) {
  const profile = getScriptFormat(value);
  return (
    profile.nextPickerDefault[type] ??
    profile.smartNext[type] ??
    profile.elements[1] ??
    profile.elements[0] ??
    'action'
  );
}

/**
 * Plain-text element used for imported content whose type the format does not
 * offer (action; stage_direction for stage, video for AV, note for audio).
 */
export function fallbackElementFor(value) {
  const { elements } = getScriptFormat(value);
  const key = ['action', 'stage_direction', 'video', 'note'].find((k) => elements.includes(k));
  return key ?? elements[0] ?? 'action';
}

export function formatLabel(value) {
  return getScriptFormat(value).label;
}

export function formatShortLabel(value) {
  return getScriptFormat(value).shortLabel;
}

// True when the format has automatic script stats (running time, cast counts,
// sound/music cues) that get their own Script Details page.
export function hasScriptDetails(value) {
  const { panel } = getScriptFormat(value);
  return !!(panel.castStats || panel.runningTime || panel.cues);
}

export function hasCharacterProfiles(value) {
  return !!getScriptFormat(value).panel.characterProfiles;
}

export function supportsBreakdown(value) {
  return getScriptFormat(value).features.breakdown;
}

/**
 * Text as it should appear in an export. Audio cues gain their conventional
 * tag prefixes; stored text stays clean so the editor never shows a prefix
 * twice.
 */
export function displayBlockText(type, text, formatId = 'film') {
  const t = String(text ?? '').trim();
  if (!t) return '';
  if (type === 'sfx' && !/^sfx\b/i.test(t)) return `SFX: ${t}`;
  if (type === 'music' && !/^music\b/i.test(t)) return `MUSIC: ${t}`;
  if (type === 'note' && formatId === 'audio' && !/^note\b/i.test(t)) return `NOTE: ${t}`;
  if (type === 'timecode' && !/^\[.*\]$/.test(t)) return `[${t}]`;
  return t;
}

// Typography for an element in a format (falls back to the film map, then to
// plain Action). Pure data, so exporters and the layout engine can use it.
const ACTION_FALLBACK = {
  label: 'Action',
  fontSize: 12,
  fontWeight: 400,
  textAlign: 'left',
  textTransform: 'none',
  indentLeft: 0,
  indentRight: 0,
  widthFraction: 0.96,
  marginTop: 14,
  marginBottom: 4,
  lineHeight: 16,
};

export function getBlockFormat(type, formatId = 'film') {
  const profile = getScriptFormat(formatId);
  return profile.blocks[type] ?? FORMAT_PROFILES.film.blocks[type] ?? ACTION_FALLBACK;
}
