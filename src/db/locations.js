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
    intExt: row.intExt,
    dayNight: row.dayNight,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getLocations(db, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT * FROM locations WHERE scriptId = ? ORDER BY createdAt ASC`,
    scriptId
  );
  return rows.map(mapRow);
}

export async function getLocation(db, id) {
  const row = await db.getFirstAsync(`SELECT * FROM locations WHERE id = ?`, id);
  return mapRow(row);
}

export async function createLocation(db, scriptId, { name, note = '', intExt = '', dayNight = '' }) {
  const now = Date.now();
  const id = toId();
  await db.runAsync(
    `INSERT INTO locations (id, scriptId, name, note, intExt, dayNight, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id, scriptId, name.trim(), note.trim(), intExt, dayNight, now, now
  );
  return getLocation(db, id);
}

export async function updateLocation(db, id, { name, note = '', intExt = '', dayNight = '' }) {
  const now = Date.now();
  await db.runAsync(
    `UPDATE locations SET name = ?, note = ?, intExt = ?, dayNight = ?, updatedAt = ? WHERE id = ?`,
    name.trim(), note.trim(), intExt, dayNight, now, id
  );
  return getLocation(db, id);
}

export async function deleteLocation(db, id) {
  // Remove the location reference from all scene_metadata rows for this location
  await db.runAsync(`UPDATE scene_metadata SET locationId = NULL WHERE locationId = ?`, id);
  await db.runAsync(`DELETE FROM locations WHERE id = ?`, id);
}

// Returns how many scenes (across all scripts or a specific script) use this location
export async function getLocationSceneCount(db, locationId, scriptId) {
  const row = await db.getFirstAsync(
    `SELECT COUNT(*) as cnt FROM scene_metadata WHERE locationId = ? AND scriptId = ?`,
    locationId, scriptId
  );
  return row?.cnt ?? 0;
}
