// Key Scripts project (`.keyscript`) export.
//
// A `.keyscript` file is a single self-contained XML document holding a whole
// project: the screenplay, its characters, locations, props and the per-scene
// breakdown. It only round-trips between copies of Key Scripts — `.fdx` and
// `.fountain` stay the interchange formats. The root element records which
// writing format (film, TV, AV, stage, audio) the project uses so an import
// recreates it in that format. The format is documented in bug.txt.
import { normalizeScriptFormat } from '../format/scriptFormats';
const VERSION = 2;
function escape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
// XML turns literal CR/LF/TAB inside an attribute value into spaces on read, so
// multi-line notes are written as character references — a reader still gets
// the real newlines back from getAttribute.
function attrText(value) {
  return escape(value).replace(/\r/g, '&#13;').replace(/\n/g, '&#10;').replace(/\t/g, '&#9;');
}
// `always` keeps a required attribute in the output even when it is empty (the
// format writes every profile field, e.g. gender="").
function attr(name, value, always = false) {
  const text = value == null ? '' : String(value);
  if (!always && !text)
    return '';
  return ` ${name}="${attrText(text)}"`;
}
function generateKeyScript(script, blocks, project, scriptFormat = 'film') {
  const formatId = normalizeScriptFormat(scriptFormat);
  const characters = project?.characters ?? [];
  const locations = project?.locations ?? [];
  const props = project?.props ?? [];
  const sceneMetadata = project?.sceneMetadata ?? [];
  const blockXml = (blocks ?? [])
    .map((b) => `      <Block${attr('id', b?.id, true)}${attr('type', b?.type, true)}${attr('name', b?.name)}>` +
    `${escape(b?.text ?? '')}</Block>`)
    .join('\n');
  const characterXml = characters
    .filter((c) => c && String(c.name ?? '').trim())
    .map((c) => `    <Character${attr('id', c.id, true)}${attr('name', c.name, true)}${attr('gender', c.gender, true)}` +
    `${attr('age', c.age, true)}${attr('role', c.role, true)}${attr('details', c.details, true)}` +
    `${attr('relationship', c.relationship, true)} />`)
    .join('\n');
  const locationXml = locations
    .filter((l) => l && String(l.name ?? '').trim())
    .map((l) => `    <Location${attr('id', l.id, true)}${attr('name', l.name, true)}${attr('note', l.note, true)}` +
    `${attr('intExt', l.intExt, true)}${attr('dayNight', l.dayNight, true)} />`)
    .join('\n');
  const propXml = props
    .filter((p) => p && String(p.name ?? '').trim())
    .map((p) => `    <Prop${attr('id', p.id, true)}${attr('name', p.name, true)}${attr('note', p.note, true)}` +
    `${attr('status', p.status, true)} />`)
    .join('\n');
  // Only scenes that actually carry breakdown data are written, and only while
  // their scene heading is part of this export (a single-scene export exports
  // just that scene's line plus its own metadata).
  const exportedIds = new Set((blocks ?? []).map((b) => b?.id));
  const sceneXml = sceneMetadata
    .filter((m) => m &&
    exportedIds.has(m.sceneId) &&
    (m.locationId || (m.propIds && m.propIds.length) || m.notes))
    .map((m) => {
    const sceneProps = (m.propIds ?? [])
      .map((id) => `\n      <Prop${attr('id', id, true)} />`)
      .join('');
    return (`    <Scene${attr('id', m.sceneId, true)}${attr('locationId', m.locationId)}` +
      `${attr('notes', m.notes)}>${sceneProps}\n    </Scene>`);
  })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<KeyScriptProject version="${VERSION}" scriptFormat="${formatId}" generator="Key Scripts">
  <Script>
  <Title>${escape(script?.title ?? '')}</Title>
  <Author>${escape(script?.author ?? '')}</Author>
  <Description>${escape(script?.description ?? '')}</Description>
  <Notes>${escape(script?.notes ?? '')}</Notes>
  <Blocks>
${blockXml}
  </Blocks>
  </Script>
  <Characters>
${characterXml}
  </Characters>
  <Locations>
${locationXml}
  </Locations>
  <Props>
${propXml}
  </Props>
  <SceneMetadata>
${sceneXml}
  </SceneMetadata>
</KeyScriptProject>
`;
}

export const PROJECT_EXTENSION = 'keyscript';

export function projectFilename(title) {
  const base = String(title || '').trim() || 'Untitled';
  return `${base}.${PROJECT_EXTENSION}`;
}

// Build the XML document for one project. `scenes` carries the per-scene
// breakdown rows ({ sceneId, locationId, propIds, notes }).
export function generateProject({ script, blocks = [], characters = [], locations = [], props = [], scenes = [] }) {
  return generateKeyScript(
    script,
    blocks,
    { characters, locations, props, sceneMetadata: scenes },
    script?.format
  );
}
