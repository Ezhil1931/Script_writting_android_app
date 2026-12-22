import { countWords, parseBlocks, serialiseBlocks } from '../models/screenplay';
import { normalizeScriptFormat } from '../format/scriptFormats';
import { createScriptWithBlocks, getScript, updateScriptBlocks } from './scripts';

export const MAX_VERSIONS_PER_SCRIPT = 10;
// Keep 1 extra slot so hiding the snapshot that matches the live script still
// leaves up to MAX_VERSIONS_PER_SCRIPT older drafts visible.
const MAX_STORED_VERSIONS = MAX_VERSIONS_PER_SCRIPT + 1;

// Serialize snapshot writes per script so overlapping saves (editor blur,
// app background, opening Past Drafts) never race and insert duplicate drafts.
const saveLocks = new Map();

function withSaveLock(scriptId, task) {
  const prev = saveLocks.get(scriptId) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  saveLocks.set(scriptId, next);
  next.finally(() => {
    if (saveLocks.get(scriptId) === next) saveLocks.delete(scriptId);
  });
  return next;
}

function toId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// Save a snapshot of `blocks` for `scriptId`, skipping blank scripts and
// exact duplicates of the newest saved snapshot. Keeps only the newest
// MAX_VERSIONS_PER_SCRIPT rows per script so local SQLite storage stays small.
export async function saveVersionSnapshot(db, scriptId, blocks, options = {}) {
  if (!scriptId || !Array.isArray(blocks) || blocks.length === 0) return null;
  if (!blocks.some((b) => String(b?.text || '').trim().length > 0)) return null;

  return withSaveLock(scriptId, async () => {
    const label = String(options?.label || '').trim();
    const contentJson = JSON.stringify(serialiseBlocks(blocks));

    const latest = await db.getFirstAsync(
      `SELECT length(content) AS len, content FROM script_versions WHERE scriptId = ? ORDER BY createdAt DESC LIMIT 1`,
      scriptId
    );
    if (latest && latest.len === contentJson.length && latest.content === contentJson) return null;

    const now = Date.now();
    const id = toId();
    const wordCount = countWords(blocks);

    await db.runAsync(
      `INSERT INTO script_versions (id, scriptId, label, content, wordCount, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      scriptId,
      label,
      contentJson,
      wordCount,
      now
    );

    await db.runAsync(
      `DELETE FROM script_versions
       WHERE scriptId = ?
         AND id NOT IN (
           SELECT id FROM script_versions
           WHERE scriptId = ?
           ORDER BY createdAt DESC
           LIMIT ?
         )`,
      scriptId,
      scriptId,
      MAX_STORED_VERSIONS
    );

    return { id, scriptId, label, wordCount, createdAt: now };
  });
}

// Fast metadata-only lookup (never reads or parses scripts.content).
export async function getScriptHeader(db, scriptId) {
  if (!scriptId) return null;
  const row = await db.getFirstAsync(
    `SELECT id, title, format FROM scripts WHERE id = ?`,
    scriptId
  );
  if (!row) return null;
  return {
    id: row.id,
    title: row.title || '',
    format: normalizeScriptFormat(row.format),
  };
}

// Reads raw JSON from SQLite and skips parsing/word-counting completely when
// it matches the newest saved version string or already has fresh word stats.
export async function saveCurrentScriptVersion(db, scriptId, options = {}) {
  if (!scriptId) return null;
  return withSaveLock(scriptId, async () => {
    const row = await db.getFirstAsync(
      `SELECT id, format, content, wordCount, statsAt, updatedAt FROM scripts WHERE id = ?`,
      scriptId
    );
    if (!row || !row.content || row.content === '[]') return null;

    const latest = await db.getFirstAsync(
      `SELECT length(content) AS len, content FROM script_versions WHERE scriptId = ? ORDER BY createdAt DESC LIMIT 1`,
      scriptId
    );
    if (latest && latest.len === row.content.length && latest.content === row.content) return null;

    const hasFreshWords =
      row.statsAt != null &&
      row.statsAt === row.updatedAt &&
      row.wordCount != null &&
      row.wordCount > 0;

    let wordCount;
    if (hasFreshWords) {
      wordCount = row.wordCount;
    } else {
      const blocks = parseBlocks(JSON.parse(row.content), normalizeScriptFormat(row.format));
      if (!blocks.length || !blocks.some((b) => String(b?.text || '').trim().length > 0)) return null;
      wordCount = countWords(blocks);
    }

    const label = String(options?.label || '').trim();
    const now = Date.now();
    const id = toId();

    await db.runAsync(
      `INSERT INTO script_versions (id, scriptId, label, content, wordCount, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      scriptId,
      label,
      row.content,
      wordCount,
      now
    );

    await db.runAsync(
      `DELETE FROM script_versions
       WHERE scriptId = ?
         AND id NOT IN (
           SELECT id FROM script_versions
           WHERE scriptId = ?
           ORDER BY createdAt DESC
           LIMIT ?
         )`,
      scriptId,
      scriptId,
      MAX_STORED_VERSIONS
    );

    return { id, scriptId, label, wordCount, createdAt: now };
  });
}

// Lightweight list query (skips loading full content JSON for every row).
// Uses length(content) first so SQLite skips comparing large JSON strings
// whenever their lengths differ, and hides any duplicate copies with identical content.
export async function listScriptVersions(db, scriptId) {
  if (!scriptId) return [];
  const current = await db.getFirstAsync(
    `SELECT content FROM scripts WHERE id = ?`,
    scriptId
  );
  const currentContent = current?.content ?? '';
  const rows = await db.getAllAsync(
    `SELECT v.id, v.scriptId, v.label, v.wordCount, v.createdAt
     FROM script_versions v
     WHERE v.scriptId = ?
       AND (length(v.content) != length(?) OR v.content != ?)
       AND NOT EXISTS (
         SELECT 1 FROM script_versions v2
         WHERE v2.scriptId = v.scriptId
           AND length(v2.content) = length(v.content)
           AND v2.content = v.content
           AND (v2.createdAt > v.createdAt OR (v2.createdAt = v.createdAt AND v2.id > v.id))
       )
     ORDER BY v.createdAt DESC
     LIMIT ?`,
    scriptId,
    currentContent,
    currentContent,
    MAX_VERSIONS_PER_SCRIPT
  );
  return rows.map((row) => ({
    id: row.id,
    scriptId: row.scriptId,
    label: row.label || '',
    wordCount: row.wordCount ?? 0,
    createdAt: row.createdAt,
  }));
}

export async function getScriptVersion(db, id, format = 'film') {
  if (!id) return null;
  const row = await db.getFirstAsync(
    `SELECT id, scriptId, label, content, wordCount, createdAt
     FROM script_versions
     WHERE id = ?`,
    id
  );
  if (!row) return null;
  const scriptFormat = normalizeScriptFormat(format);
  return {
    id: row.id,
    scriptId: row.scriptId,
    label: row.label || '',
    wordCount: row.wordCount ?? 0,
    createdAt: row.createdAt,
    blocks: parseBlocks(JSON.parse(row.content || '[]'), scriptFormat),
  };
}

export async function getScriptBlocks(db, scriptId, format = 'film') {
  if (!scriptId) return [];
  const row = await db.getFirstAsync(
    `SELECT format, content FROM scripts WHERE id = ?`,
    scriptId
  );
  if (!row) return [];
  const scriptFormat = normalizeScriptFormat(row.format || format);
  return parseBlocks(JSON.parse(row.content || '[]'), scriptFormat);
}

// Fast block-level diff comparing a past draft against the current script by id.
// Returns only changed lines so even long screenplays render instantly.
export function diffScriptBlocks(currentBlocks = [], draftBlocks = []) {
  const currentMap = new Map();
  const draftMap = new Map();
  for (const b of currentBlocks) {
    if (b?.id) currentMap.set(b.id, b);
  }
  for (const b of draftBlocks) {
    if (b?.id) draftMap.set(b.id, b);
  }

  const items = [];
  const editedGroups = new Map();
  let addedCount = 0;
  let removedCount = 0;
  let editedCount = 0;

  // Walk current script in order for added and edited lines.
  // Identical edits (e.g. renaming a character across many cues) are grouped
  // into a single entry with a `count` field.
  for (const cur of currentBlocks) {
    if (!cur?.id) continue;
    const curText = String(cur.text || '');
    const old = draftMap.get(cur.id);
    if (!old) {
      if (curText.trim()) {
        addedCount += 1;
        items.push({ kind: 'added', id: `add-${cur.id}`, text: curText });
      }
      continue;
    }
    const oldText = String(old.text || '');
    if (oldText.trim() !== curText.trim()) {
      if (!oldText.trim() && curText.trim()) {
        addedCount += 1;
        items.push({ kind: 'added', id: `add-${cur.id}`, text: curText });
      } else if (oldText.trim() && !curText.trim()) {
        removedCount += 1;
        items.push({ kind: 'removed', id: `rem-${cur.id}`, text: oldText });
      } else {
        const groupKey = `${oldText.trim()}\u0000${curText.trim()}`;
        const existing = editedGroups.get(groupKey);
        if (existing) {
          existing.count += 1;
        } else {
          const entry = { kind: 'edited', id: `edt-${cur.id}`, before: oldText, after: curText, count: 1 };
          editedGroups.set(groupKey, entry);
          editedCount += 1;
          items.push(entry);
        }
      }
    }
  }

  // Append lines that existed in the past draft but were deleted from current.
  for (const old of draftBlocks) {
    if (!old?.id || currentMap.has(old.id)) continue;
    const oldText = String(old.text || '');
    if (oldText.trim()) {
      removedCount += 1;
      items.push({ kind: 'removed', id: `rem-${old.id}`, text: oldText });
    }
  }

  return {
    addedCount,
    removedCount,
    editedCount,
    totalChanges: addedCount + removedCount + editedCount,
    items,
  };
}

// Saves the current script as a "Before restore" backup first, then writes the
// chosen version's blocks back into `scripts` (bumping updatedAt so the editor
// reloads the restored draft automatically on return).
export async function restoreScriptVersion(db, versionId) {
  const row = await db.getFirstAsync(
    `SELECT id, scriptId, content FROM script_versions WHERE id = ?`,
    versionId
  );
  if (!row) return false;

  const script = await getScript(db, row.scriptId);
  if (!script) return false;

  const format = normalizeScriptFormat(script.format);
  const restoredBlocks = parseBlocks(JSON.parse(row.content || '[]'), format);

  await saveVersionSnapshot(db, script.id, script.content, { label: 'Saved before restore' });
  await updateScriptBlocks(db, script.id, restoredBlocks);
  return true;
}

// Creates a separate script copy from a saved draft without touching the
// current live script.
export async function saveVersionAsNewScript(db, versionId) {
  const row = await db.getFirstAsync(
    `SELECT id, scriptId, content FROM script_versions WHERE id = ?`,
    versionId
  );
  if (!row) return null;

  const header = await getScriptHeader(db, row.scriptId);
  if (!header) return null;

  const format = normalizeScriptFormat(header.format);
  const blocks = parseBlocks(JSON.parse(row.content || '[]'), format);
  const baseTitle = (header.title || 'Untitled').trim() || 'Untitled';
  return createScriptWithBlocks(
    db,
    {
      title: `${baseTitle} (Draft)`,
      format,
    },
    blocks
  );
}
