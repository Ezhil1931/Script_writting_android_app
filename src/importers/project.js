// Key Scripts project import.
//
// Reads a .keyscript file (see PROJECT_FORMAT.md) back into the database. The
// screenplay block ids are preserved exactly as written in the file so the
// per-scene metadata references stay valid; location and prop rows get fresh
// ids and the scene metadata is remapped onto them.

import { DOMParser } from '@xmldom/xmldom';
import { createBlock, ELEMENT_KEYS } from '../models/screenplay';
import { fallbackElementFor, getScriptFormat, hasCharacterProfiles, normalizeScriptFormat } from '../format/scriptFormats';
import { DEFAULT_PROP_STATUS, PROP_STATUSES } from '../models/props';
import { createScript, updateScriptBlocks } from '../db/scripts';
import { createLocation } from '../db/locations';
import { createProp } from '../db/props';
import { createCharacter } from '../db/characters';
import { setSceneLocation, setSceneProps, setSceneNotes } from '../db/sceneMetadata';

const ROOT = 'keyscriptproject';
const NODE_ELEMENT = 1;
const NODE_TEXT = 3;
const NODE_CDATA = 4;

function localName(node) {
  return String(node?.localName || node?.tagName || node?.nodeName || '').toLowerCase();
}

function attr(node, name) {
  return String(node?.getAttribute?.(name) ?? '');
}

function childElements(node) {
  const out = [];
  if (!node || !node.childNodes) return out;
  for (let i = 0; i < node.childNodes.length; i += 1) {
    const c = node.childNodes[i];
    if (c.nodeType === NODE_ELEMENT) out.push(c);
  }
  return out;
}

function child(node, name) {
  const want = name.toLowerCase();
  return childElements(node).find((c) => localName(c) === want) || null;
}

function childrenNamed(node, name) {
  const want = name.toLowerCase();
  return childElements(node).filter((c) => localName(c) === want);
}

// Collects all text (including CDATA) inside an element, in document order.
function textOf(node) {
  if (!node) return '';
  let out = '';
  const stack = [node];
  while (stack.length) {
    const n = stack.pop();
    if (!n) continue;
    if (n.nodeType === NODE_TEXT || n.nodeType === NODE_CDATA) {
      out += n.nodeValue ?? '';
    } else if (n.nodeType === NODE_ELEMENT) {
      const kids = n.childNodes;
      for (let i = (kids?.length || 0) - 1; i >= 0; i -= 1) stack.push(kids[i]);
    }
  }
  return out;
}

export function isProjectFileName(name) {
  return /\.keyscript$/i.test(String(name || ''));
}

// Parse a .keyscript document into plain data. Throws when the text is not a
// valid Key Scripts project file.
export function parseProject(xmlText) {
  // A file re-saved on another device may gain a UTF-8 BOM, which the XML
  // parser rejects ahead of the declaration.
  const text = String(xmlText ?? '').replace(/^﻿/, '');
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) {
    throw new Error('This is not a valid Key Scripts project file.');
  }
  const root = doc.documentElement;
  if (!root || localName(root) !== ROOT) {
    throw new Error('This is not a Key Scripts project file.');
  }

  const version = Number(root.getAttribute('version')) || 1;

  const scriptNode = child(root, 'Script');
  // Version 1 files carry no format and are film projects.
  const format = normalizeScriptFormat(
    attr(root, 'scriptFormat').trim() || attr(scriptNode, 'format').trim()
  );
  const formatElements = getScriptFormat(format).elements;
  const fallbackType = fallbackElementFor(format);
  const meta = {
    title: textOf(child(scriptNode, 'Title')).trim(),
    author: textOf(child(scriptNode, 'Author')).trim(),
    description: textOf(child(scriptNode, 'Description')).trim(),
    notes: textOf(child(scriptNode, 'Notes')).trim(),
  };

  const blocks = childrenNamed(child(scriptNode, 'Blocks'), 'Block')
    .map((n) => {
      const rawType = attr(n, 'type').trim().toLowerCase();
      const type =
        ELEMENT_KEYS.includes(rawType) && formatElements.includes(rawType) ? rawType : fallbackType;
      const block = createBlock(type, textOf(n).trim(), format);
      const id = attr(n, 'id').trim();
      const name = attr(n, 'name').trim();
      const out = { id: id || block.id, type: block.type, text: block.text };
      if (name) out.name = name;
      return out;
    });

  const characters = childrenNamed(child(root, 'Characters'), 'Character')
    .map((n) => ({
      name: attr(n, 'name').trim(),
      gender: attr(n, 'gender'),
      age: attr(n, 'age').trim(),
      role: attr(n, 'role').trim(),
      details: attr(n, 'details').trim(),
      relationship: attr(n, 'relationship').trim(),
    }))
    .filter((c) => c.name);

  const locations = childrenNamed(child(root, 'Locations'), 'Location')
    .map((n) => ({
      id: attr(n, 'id').trim(),
      name: attr(n, 'name').trim(),
      note: attr(n, 'note').trim(),
      intExt: attr(n, 'intExt'),
      dayNight: attr(n, 'dayNight'),
    }))
    .filter((l) => l.name);

  const props = childrenNamed(child(root, 'Props'), 'Prop')
    .map((n) => {
      const status = attr(n, 'status');
      return {
        id: attr(n, 'id').trim(),
        name: attr(n, 'name').trim(),
        note: attr(n, 'note').trim(),
        status: PROP_STATUSES.includes(status) ? status : DEFAULT_PROP_STATUS,
      };
    })
    .filter((p) => p.name);

  const scenes = childrenNamed(child(root, 'SceneMetadata'), 'Scene')
    .map((n) => ({
      sceneId: attr(n, 'id').trim(),
      locationId: attr(n, 'locationId').trim(),
      notes: attr(n, 'notes'),
      propIds: childrenNamed(n, 'Prop').map((p) => attr(p, 'id').trim()).filter(Boolean),
    }))
    .filter((s) => s.sceneId);

  return { version, format, meta, blocks, characters, locations, props, scenes };
}

// Persist parsed project data as a brand new script and return it.
export async function importProject(db, data) {
  // One transaction: the script, its locations, props, characters and scene
  // notes are all saved, or — if anything fails — nothing is (no half-made
  // project left behind).
  let imported = null;
  await db.withTransactionAsync(async () => {
    const script = await createScript(db, {
      title: data.meta.title || 'Untitled',
      description: data.meta.description,
      author: data.meta.author,
      format: data.format,
      notes: data.meta.notes,
    });

    if (data.blocks.length) {
      await updateScriptBlocks(db, script.id, data.blocks);
    }

    const locationMap = new Map();
    for (const loc of data.locations) {
      const created = await createLocation(db, script.id, {
        name: loc.name,
        note: loc.note,
        intExt: loc.intExt,
        dayNight: loc.dayNight,
      });
      if (loc.id) locationMap.set(loc.id, created.id);
    }

    const propMap = new Map();
    for (const p of data.props) {
      const created = await createProp(db, script.id, {
        name: p.name,
        note: p.note,
        status: p.status,
      });
      if (p.id) propMap.set(p.id, created.id);
    }

    // Formats without character profiles (TV Multi-cam, Audio, AV) keep no
    // character rows, even when the file carries some.
    const profiles = hasCharacterProfiles(data.format) ? data.characters : [];
    for (const c of profiles) {
      await createCharacter(db, script.id, {
        name: c.name,
        gender: c.gender,
        age: c.age,
        role: c.role,
        details: c.details,
        relationship: c.relationship,
      });
    }

    const headingKey = getScriptFormat(data.format).headingKey;
    const headingIds = new Set(data.blocks.filter((b) => b.type === headingKey).map((b) => b.id));
    for (const scene of data.scenes) {
      if (!headingIds.has(scene.sceneId)) continue;
      const locationId = scene.locationId ? locationMap.get(scene.locationId) || null : null;
      const propIds = scene.propIds.map((id) => propMap.get(id)).filter(Boolean);
      if (locationId) await setSceneLocation(db, scene.sceneId, script.id, locationId);
      if (propIds.length) await setSceneProps(db, scene.sceneId, script.id, propIds);
      if (scene.notes) await setSceneNotes(db, scene.sceneId, script.id, scene.notes);
    }

    imported = script;
  });
  return imported;
}
