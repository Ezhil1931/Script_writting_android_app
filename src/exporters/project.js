// Key Scripts project export.
//
// A .keyscript file is a single self-contained XML document that carries the
// whole writing project: the screenplay blocks plus the characters, locations,
// props and per-scene metadata (location, props, notes) the app keeps in its
// database. It is meant only to round-trip between copies of this app; the
// Final Draft (.fdx) and other public formats are left untouched.
//
// The file format is described in full in PROJECT_FORMAT.md at the repo root.

export const PROJECT_EXTENSION = 'keyscript';

// Bump when the on-disk shape changes in a way older readers cannot handle.
export const PROJECT_VERSION = 1;

const GENERATOR = 'Key Scripts';

export function projectFilename(title) {
  const base = String(title || '').trim() || 'Untitled';
  return `${base}.${PROJECT_EXTENSION}`;
}

// Escape a value for use inside an XML attribute or text node.
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Attribute values are subject to XML attribute-value normalization, which
// turns literal CR/LF/TAB into spaces on parse. Encode them as character
// references so multi-line notes survive a round-trip. (Escaping is applied
// first, so this only touches whitespace the user actually typed.)
function attr(value) {
  return `"${esc(value)
    .replace(/\r/g, '&#13;')
    .replace(/\n/g, '&#10;')
    .replace(/\t/g, '&#9;')}"`;
}

// Build the XML document for one project.
export function generateProject({ script, blocks = [], characters = [], locations = [], props = [], scenes = [] }) {
  const lines = [];
  lines.push('<?xml version="1.0" encoding="UTF-8"?>');
  lines.push(`<KeyScriptProject version="${PROJECT_VERSION}" generator="${esc(GENERATOR)}">`);

  lines.push('  <Script>');
  lines.push(`    <Title>${esc(script?.title || '')}</Title>`);
  lines.push(`    <Author>${esc(script?.author || '')}</Author>`);
  lines.push(`    <Description>${esc(script?.description || '')}</Description>`);
  lines.push('    <Blocks>');
  for (const b of blocks) {
    const name = typeof b?.name === 'string' && b.name.trim() ? ` name=${attr(b.name)}` : '';
    lines.push(`      <Block id=${attr(b.id)} type=${attr(b.type)}${name}>${esc(b.text)}</Block>`);
  }
  lines.push('    </Blocks>');
  lines.push('  </Script>');

  lines.push('  <Characters>');
  for (const c of characters) {
    lines.push(
      `    <Character id=${attr(c.id)} name=${attr(c.name)} gender=${attr(c.gender)} ` +
        `age=${attr(c.age)} role=${attr(c.role)} details=${attr(c.details)} ` +
        `relationship=${attr(c.relationship)} />`
    );
  }
  lines.push('  </Characters>');

  lines.push('  <Locations>');
  for (const l of locations) {
    lines.push(
      `    <Location id=${attr(l.id)} name=${attr(l.name)} note=${attr(l.note)} ` +
        `intExt=${attr(l.intExt)} dayNight=${attr(l.dayNight)} />`
    );
  }
  lines.push('  </Locations>');

  lines.push('  <Props>');
  for (const p of props) {
    lines.push(
      `    <Prop id=${attr(p.id)} name=${attr(p.name)} note=${attr(p.note)} status=${attr(p.status)} />`
    );
  }
  lines.push('  </Props>');

  lines.push('  <SceneMetadata>');
  for (const s of scenes) {
    lines.push(
      `    <Scene id=${attr(s.sceneId)} locationId=${attr(s.locationId || '')} ` +
        `notes=${attr(s.notes || '')}>`
    );
    for (const propId of s.propIds || []) {
      lines.push(`      <Prop id=${attr(propId)} />`);
    }
    lines.push('    </Scene>');
  }
  lines.push('  </SceneMetadata>');

  lines.push('</KeyScriptProject>');
  return `${lines.join('\n')}\n`;
}
