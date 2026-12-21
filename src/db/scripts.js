import { TRASH_RETENTION_MS } from './database';
import { countWords, estimatePages, parseBlocks, serialiseBlocks } from '../models/screenplay';
import { normalizeScriptFormat } from '../format/scriptFormats';

function toId() {
  // Random id unique enough for local usage.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapRow(row) {
  if (!row) return null;
  const format = normalizeScriptFormat(row.format);
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    author: row.author,
    notes: row.notes ?? '',
    format,
    content: parseBlocks(JSON.parse(row.content || '[]'), format),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
  };
}

// ---------------------------------------------------------------------------
// Script lists (Home, Trash, Scene Breakdown picker)
//
// The list query reads only the small metadata columns plus each script's
// saved word / page counts. A script's full text is read and parsed only when
// its counts are missing or older than its last edit (statsAt !== updatedAt);
// the new counts are then saved with it. So Home no longer parses — or keeps
// in memory — every script's full text just to show two numbers: after the
// first count, only scripts edited since are read again.
// ---------------------------------------------------------------------------

const META_COLUMNS =
  'id, title, description, author, format, createdAt, updatedAt, deletedAt, wordCount, pageCount, statsAt';
// SQLite's default limit on bound parameters is well above this.
const ID_CHUNK = 200;

async function withStats(db, rows) {
  const stale = rows.filter(
    (r) => r.statsAt == null || r.statsAt !== r.updatedAt || r.wordCount == null || r.pageCount == null
  );
  const fresh = new Map();
  for (let i = 0; i < stale.length; i += ID_CHUNK) {
    const chunk = stale.slice(i, i + ID_CHUNK);
    const placeholders = chunk.map(() => '?').join(', ');
    const found = await db.getAllAsync(
      `SELECT id, format, content, updatedAt FROM scripts WHERE id IN (${placeholders})`,
      ...chunk.map((r) => r.id)
    );
    for (const f of found) {
      const format = normalizeScriptFormat(f.format);
      const blocks = parseBlocks(JSON.parse(f.content || '[]'), format);
      const words = countWords(blocks);
      const pages = estimatePages(blocks, format);
      fresh.set(f.id, { words, pages });
      // Saved for next time — only if the script was not edited meanwhile,
      // and without touching updatedAt (counting is not an edit).
      await db.runAsync(
        `UPDATE scripts SET wordCount = ?, pageCount = ?, statsAt = ? WHERE id = ? AND updatedAt = ?`,
        words,
        pages,
        f.updatedAt,
        f.id,
        f.updatedAt
      );
    }
  }
  return rows.map((r) => {
    const counted = fresh.get(r.id);
    return {
      id: r.id,
      title: r.title,
      description: r.description,
      author: r.author,
      format: normalizeScriptFormat(r.format),
      words: counted ? counted.words : r.wordCount ?? 0,
      pages: counted ? counted.pages : r.pageCount ?? 0,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
      deletedAt: r.deletedAt,
    };
  });
}

export async function createScript(db, { title, description = '', author = '', format = 'film', notes = '' }) {
  const now = Date.now();
  const id = toId();
  await db.runAsync(
    `INSERT INTO scripts (id, title, description, author, content, createdAt, updatedAt, deletedAt, format, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
    id,
    title.trim() || 'Untitled',
    description,
    author,
    JSON.stringify([]),
    now,
    now,
    normalizeScriptFormat(format),
    notes ?? ''
  );
  return getScript(db, id);
}

// Creates a script and writes its content as ONE transaction, so a failed
// import never leaves an empty "Untitled" script behind.
export async function createScriptWithBlocks(db, meta, blocks) {
  let created = null;
  await db.withTransactionAsync(async () => {
    created = await createScript(db, meta);
    if (blocks && blocks.length) await updateScriptBlocks(db, created.id, blocks);
  });
  return created;
}

export async function getScript(db, id) {
  const row = await db.getFirstAsync(`SELECT * FROM scripts WHERE id = ?`, id);
  return mapRow(row);
}

export async function updateScriptBlocks(db, id, blocks) {
  const now = Date.now();
  await db.runAsync(`UPDATE scripts SET content = ?, updatedAt = ? WHERE id = ?`, JSON.stringify(serialiseBlocks(blocks)), now, id);
  return now;
}

export async function updateScriptMeta(db, id, { title, description, author }) {
  const now = Date.now();
  await db.runAsync(
    `UPDATE scripts SET title = ?, description = ?, author = ?, updatedAt = ? WHERE id = ?`,
    title.trim() || 'Untitled',
    description,
    author,
    now,
    id
  );
  return now;
}

export async function updateScriptNotes(db, id, notes) {
  const now = Date.now();
  await db.runAsync(
    `UPDATE scripts SET notes = ?, updatedAt = ? WHERE id = ?`,
    notes ?? '',
    now,
    id
  );
  return now;
}

export async function listActiveScripts(db, search = '') {
  const q = search.trim();
  if (!q) {
    const rows = await db.getAllAsync(
      `SELECT ${META_COLUMNS} FROM scripts WHERE deletedAt IS NULL ORDER BY updatedAt DESC`
    );
    return withStats(db, rows);
  }
  const rows = await db.getAllAsync(
    `SELECT ${META_COLUMNS} FROM scripts WHERE deletedAt IS NULL AND (title LIKE ? OR description LIKE ? OR author LIKE ?) ORDER BY updatedAt DESC`,
    `%${q}%`,
    `%${q}%`,
    `%${q}%`
  );
  return withStats(db, rows);
}

export async function listTrashedScripts(db) {
  const rows = await db.getAllAsync(
    `SELECT ${META_COLUMNS} FROM scripts WHERE deletedAt IS NOT NULL ORDER BY deletedAt DESC`
  );
  return withStats(db, rows);
}

export async function moveScriptToTrash(db, id) {
  await db.runAsync(`UPDATE scripts SET deletedAt = ? WHERE id = ?`, Date.now(), id);
}

export async function restoreScript(db, id) {
  await db.runAsync(`UPDATE scripts SET deletedAt = NULL WHERE id = ?`, id);
}

async function deleteScriptRelated(db, scriptId) {
  await db.runAsync(`DELETE FROM scene_metadata WHERE scriptId = ?`, scriptId);
  await db.runAsync(`DELETE FROM scene_trash WHERE scriptId = ?`, scriptId);
  await db.runAsync(`DELETE FROM locations WHERE scriptId = ?`, scriptId);
  await db.runAsync(`DELETE FROM props WHERE scriptId = ?`, scriptId);
  await db.runAsync(`DELETE FROM characters WHERE scriptId = ?`, scriptId);
  await db.runAsync(`DELETE FROM script_versions WHERE scriptId = ?`, scriptId);
}

export async function deleteScriptForever(db, id) {
  await deleteScriptRelated(db, id);
  await db.runAsync(`DELETE FROM scripts WHERE id = ?`, id);
}

export async function purgeExpiredTrash(db) {
  const cutoff = Date.now() - TRASH_RETENTION_MS;
  await db.runAsync(
    `DELETE FROM scene_metadata WHERE scriptId IN (SELECT id FROM scripts WHERE deletedAt IS NOT NULL AND deletedAt < ?)`,
    cutoff
  );
  await db.runAsync(
    `DELETE FROM scene_trash WHERE scriptId IN (SELECT id FROM scripts WHERE deletedAt IS NOT NULL AND deletedAt < ?)`,
    cutoff
  );
  await db.runAsync(
    `DELETE FROM locations WHERE scriptId IN (SELECT id FROM scripts WHERE deletedAt IS NOT NULL AND deletedAt < ?)`,
    cutoff
  );
  await db.runAsync(
    `DELETE FROM props WHERE scriptId IN (SELECT id FROM scripts WHERE deletedAt IS NOT NULL AND deletedAt < ?)`,
    cutoff
  );
  await db.runAsync(
    `DELETE FROM characters WHERE scriptId IN (SELECT id FROM scripts WHERE deletedAt IS NOT NULL AND deletedAt < ?)`,
    cutoff
  );
  await db.runAsync(`DELETE FROM scripts WHERE deletedAt IS NOT NULL AND deletedAt < ?`, cutoff);
}

export const TRASH_RETENTION = {
  days: TRASH_RETENTION_MS / (24 * 60 * 60 * 1000),
  ms: TRASH_RETENTION_MS,
};