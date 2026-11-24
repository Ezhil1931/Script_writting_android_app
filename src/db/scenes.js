import { TRASH_RETENTION_MS } from './database';
import { parseBlocks, serialiseBlocks, ELEMENTS } from '../models/screenplay';
import { getScript, updateScriptBlocks } from './scripts';
import { getScriptFormat } from '../format/scriptFormats';

// Scene-level helpers for the Scene Navigator. A "scene" is a Scene Heading
// block plus everything that follows it up to the next Scene Heading. Deleted
// scenes go to the scene_trash table (kept 10 days) instead of being removed
// permanently, and restored scenes are re-inserted at their original position.

// Indices of a scene's block range, or null when the heading is not present.
export function sceneRange(blocks, headingId, headingKey = ELEMENTS.SCENE_HEADING) {
  const start = blocks.findIndex((b) => b.id === headingId);
  if (start < 0) return null;
  const next = blocks.findIndex(
    (b, j) => j > start && b.type === headingKey && b.text.trim()
  );
  const end = next < 0 ? blocks.length : next;
  return { start, end };
}

// Remove a scene's whole block range from the screenplay.
export function removeSceneRange(blocks, headingId, headingKey = ELEMENTS.SCENE_HEADING) {
  const r = sceneRange(blocks, headingId, headingKey);
  if (!r) return blocks;
  return [...blocks.slice(0, r.start), ...blocks.slice(r.end)];
}

// Move a scene so its heading sits at scene position `toIndex` (0-based; may be
// up to the number of scenes, meaning the end of the list). Other scenes shift
// to fill the gap. Scene numbering is derived from list order, so reordering
// automatically renumbers scenes as 1, 2, 3….
export function moveSceneGroup(blocks, headingId, toIndex, headingKey = ELEMENTS.SCENE_HEADING) {
  const r = sceneRange(blocks, headingId, headingKey);
  if (!r) return blocks;
  const group = blocks.slice(r.start, r.end);
  const rest = [...blocks.slice(0, r.start), ...blocks.slice(r.end)];
  let insertAt = rest.length;
  let seen = 0;
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].type === headingKey && rest[i].text.trim() && seen++ === toIndex) {
      insertAt = i;
      break;
    }
  }
  return [...rest.slice(0, insertAt), ...group, ...rest.slice(insertAt)];
}

// Each trash entry gets its own id. (It used to be the scene heading's block
// id, but a .keyscript copy of a script keeps the same block ids, and the
// same scene can be deleted again after a restore — so the second delete hit
// the unique id and failed with "Could not delete the scene".) The heading id
// itself is kept inside the stored blocks.
function newTrashId() {
  return `trash_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export async function addSceneToTrash(db, { scriptId, group, headingId, position, deletedAt = Date.now() }) {
  const headingBlock = group[0] || {};
  await db.runAsync(
    `INSERT INTO scene_trash (id, scriptId, blocks, name, heading, position, deletedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    newTrashId(),
    scriptId,
    JSON.stringify(serialiseBlocks(group)),
    headingBlock.name || '',
    headingBlock.text || '',
    position,
    deletedAt
  );
}

// The script's writing format, so trashed blocks are read back with that
// format's rules (not film's) — Audio sections, AV columns, etc.
async function scriptFormatOf(db, scriptId) {
  const row = await db.getFirstAsync(`SELECT format FROM scripts WHERE id = ?`, scriptId);
  return row?.format;
}

export async function listSceneTrash(db, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT * FROM scene_trash WHERE scriptId = ? ORDER BY deletedAt DESC`,
    scriptId
  );
  const format = await scriptFormatOf(db, scriptId);
  return rows.map((row) => {
    const blocks = parseBlocks(JSON.parse(row.blocks || '[]'), format);
    return {
      id: row.id,
      scriptId: row.scriptId,
      name: row.name,
      heading: row.heading,
      position: row.position,
      deletedAt: row.deletedAt,
      headingBlockId: blocks[0]?.id ?? row.id,
      blocks,
    };
  });
}

// Move a scene to the trash and remove it from its script as ONE transaction:
// if either write fails, neither happens, so a scene can never end up both in
// the trash and still in the script (or gone from both).
export async function trashScene(db, { scriptId, content, headingId, position, headingKey }) {
  const r = sceneRange(content, headingId, headingKey);
  if (!r) return false;
  const group = content.slice(r.start, r.end);
  await db.withTransactionAsync(async () => {
    await addSceneToTrash(db, { scriptId, group, headingId, position });
    await updateScriptBlocks(db, scriptId, removeSceneRange(content, headingId, headingKey));
  });
  return true;
}

// Bring a trashed scene back into its screenplay at the position it was deleted
// from (clamped to the current scene count). Returns false when the scene or its
// script no longer exists.
export async function restoreSceneFromTrash(db, id) {
  const row = await db.getFirstAsync(`SELECT * FROM scene_trash WHERE id = ?`, id);
  if (!row) return false;
  const script = await getScript(db, row.scriptId);
  if (!script) return false;
  const group = parseBlocks(JSON.parse(row.blocks || '[]'), script.format);
  const headingKey = getScriptFormat(script.format).headingKey;
  if (!group.length || group[0].type !== headingKey) return false;
  const blocks = script.content;
  const restHeadings = blocks.reduce((count, b) => {
    if (b.type === headingKey && b.text.trim()) count += 1;
    return count;
  }, 0);
  const position = Math.max(0, Math.min(Number(row.position) || 0, restHeadings));
  // One transaction: the scene is either back in the script AND out of the
  // trash, or nothing changed (no duplicate on a later restore).
  await db.withTransactionAsync(async () => {
    await updateScriptBlocks(db, row.scriptId, insertSceneGroup(blocks, group, position, headingKey));
    await db.runAsync(`DELETE FROM scene_trash WHERE id = ?`, id);
  });
  return true;
}

function insertSceneGroup(blocks, group, position, headingKey) {
  let insertAt = blocks.length;
  let seen = 0;
  for (let i = 0; i < blocks.length; i++) {
    if (blocks[i].type === headingKey && blocks[i].text.trim() && seen++ === position) {
      insertAt = i;
      break;
    }
  }
  return [...blocks.slice(0, insertAt), ...group, ...blocks.slice(insertAt)];
}

export async function deleteSceneFromTrashForever(db, id) {
  await db.runAsync(`DELETE FROM scene_trash WHERE id = ?`, id);
}

export async function purgeExpiredSceneTrash(db) {
  const cutoff = Date.now() - TRASH_RETENTION_MS;
  await db.runAsync(`DELETE FROM scene_trash WHERE deletedAt < ?`, cutoff);
}