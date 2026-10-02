import { DEFAULT_PROP_STATUS } from '../models/props';

function toId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    scriptId: row.scriptId,
    name: row.name,
    note: row.note,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getProps(db, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT * FROM props WHERE scriptId = ? ORDER BY createdAt ASC`,
    scriptId
  );
  return rows.map(mapRow);
}

export async function getProp(db, id) {
  const row = await db.getFirstAsync(`SELECT * FROM props WHERE id = ?`, id);
  return mapRow(row);
}

export async function createProp(db, scriptId, { name, note = '', status = DEFAULT_PROP_STATUS }) {
  const now = Date.now();
  const id = toId();
  await db.runAsync(
    `INSERT INTO props (id, scriptId, name, note, status, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    id, scriptId, name.trim(), note.trim(), status, now, now
  );
  return getProp(db, id);
}

export async function updateProp(db, id, { name, note = '', status = DEFAULT_PROP_STATUS }) {
  const now = Date.now();
  await db.runAsync(
    `UPDATE props SET name = ?, note = ?, status = ?, updatedAt = ? WHERE id = ?`,
    name.trim(), note.trim(), status, now, id
  );
  return getProp(db, id);
}

// Status only — used by the scene breakdown pickers where the name/note are
// already correct and only availability changes.
export async function setPropStatus(db, id, status) {
  await db.runAsync(
    `UPDATE props SET status = ?, updatedAt = ? WHERE id = ?`,
    status, Date.now(), id
  );
  return getProp(db, id);
}

export async function deleteProp(db, id) {
  // Remove this prop from all scene_metadata propIds arrays
  const rows = await db.getAllAsync(
    `SELECT sceneId, scriptId, propIds FROM scene_metadata WHERE propIds LIKE ?`,
    `%${id}%`
  );
  for (const row of rows) {
    try {
      const arr = JSON.parse(row.propIds || '[]');
      const filtered = arr.filter((pid) => pid !== id);
      await db.runAsync(
        `UPDATE scene_metadata SET propIds = ? WHERE sceneId = ? AND scriptId = ?`,
        JSON.stringify(filtered), row.sceneId, row.scriptId
      );
    } catch (_e) {}
  }
  await db.runAsync(`DELETE FROM props WHERE id = ?`, id);
}

// Returns how many scenes in a given script use this prop
export async function getPropSceneCount(db, propId, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT propIds FROM scene_metadata WHERE scriptId = ? AND propIds LIKE ?`,
    scriptId, `%${propId}%`
  );
  return rows.filter((r) => {
    try { return JSON.parse(r.propIds || '[]').includes(propId); } catch (_e) { return false; }
  }).length;
}
