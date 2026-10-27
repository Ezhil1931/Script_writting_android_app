import { TRASH_RETENTION_MS } from './database';
import { parseBlocks, serialiseBlocks } from '../models/screenplay';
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
    format,
    content: parseBlocks(JSON.parse(row.content || '[]'), format),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
  };
}

export async function createScript(db, { title, description = '', author = '', format = 'film' }) {
  const now = Date.now();
  const id = toId();
  await db.runAsync(
    `INSERT INTO scripts (id, title, description, author, content, createdAt, updatedAt, deletedAt, format)
     VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    id,
    title.trim() || 'Untitled',
    description,
    author,
    JSON.stringify([]),
    now,
    now,
    normalizeScriptFormat(format)
  );
  return getScript(db, id);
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

export async function listActiveScripts(db, search = '') {
  const q = search.trim();
  if (!q) {
    const rows = await db.getAllAsync(
      `SELECT * FROM scripts WHERE deletedAt IS NULL ORDER BY updatedAt DESC`
    );
    return rows.map(mapRow);
  }
  const rows = await db.getAllAsync(
    `SELECT * FROM scripts WHERE deletedAt IS NULL AND (title LIKE ? OR description LIKE ? OR author LIKE ?) ORDER BY updatedAt DESC`,
    `%${q}%`,
    `%${q}%`,
    `%${q}%`
  );
  return rows.map(mapRow);
}

export async function listTrashedScripts(db) {
  const rows = await db.getAllAsync(
    `SELECT * FROM scripts WHERE deletedAt IS NOT NULL ORDER BY deletedAt DESC`
  );
  return rows.map(mapRow);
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