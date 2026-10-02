// Scene metadata: maps a scene heading block id to its location, props and notes.
// Stored separately from screenplay blocks so the screenplay content is never
// touched by the Scene Breakdown feature.
// The scene is the source of truth — all location/prop data is driven by
// what scenes have set, not by independently managed lists.

export async function getSceneMetadata(db, sceneId, scriptId) {
  const row = await db.getFirstAsync(
    `SELECT * FROM scene_metadata WHERE sceneId = ? AND scriptId = ?`,
    sceneId, scriptId
  );
  if (!row) return { locationId: null, propIds: [], notes: '' };
  return {
    locationId: row.locationId || null,
    propIds: (() => { try { return JSON.parse(row.propIds || '[]'); } catch (_e) { return []; } })(),
    notes: row.notes || '',
  };
}

export async function setSceneLocation(db, sceneId, scriptId, locationId) {
  const existing = await db.getFirstAsync(
    `SELECT sceneId FROM scene_metadata WHERE sceneId = ? AND scriptId = ?`,
    sceneId, scriptId
  );
  if (existing) {
    await db.runAsync(
      `UPDATE scene_metadata SET locationId = ? WHERE sceneId = ? AND scriptId = ?`,
      locationId || null, sceneId, scriptId
    );
  } else {
    await db.runAsync(
      `INSERT INTO scene_metadata (sceneId, scriptId, locationId, propIds, notes) VALUES (?, ?, ?, '[]', '')`,
      sceneId, scriptId, locationId || null
    );
  }
}

export async function setSceneProps(db, sceneId, scriptId, propIds) {
  const existing = await db.getFirstAsync(
    `SELECT sceneId FROM scene_metadata WHERE sceneId = ? AND scriptId = ?`,
    sceneId, scriptId
  );
  const encoded = JSON.stringify(Array.isArray(propIds) ? propIds : []);
  if (existing) {
    await db.runAsync(
      `UPDATE scene_metadata SET propIds = ? WHERE sceneId = ? AND scriptId = ?`,
      encoded, sceneId, scriptId
    );
  } else {
    await db.runAsync(
      `INSERT INTO scene_metadata (sceneId, scriptId, locationId, propIds, notes) VALUES (?, ?, NULL, ?, '')`,
      sceneId, scriptId, encoded
    );
  }
}

export async function setSceneNotes(db, sceneId, scriptId, notes) {
  const existing = await db.getFirstAsync(
    `SELECT sceneId FROM scene_metadata WHERE sceneId = ? AND scriptId = ?`,
    sceneId, scriptId
  );
  if (existing) {
    await db.runAsync(
      `UPDATE scene_metadata SET notes = ? WHERE sceneId = ? AND scriptId = ?`,
      notes || '', sceneId, scriptId
    );
  } else {
    await db.runAsync(
      `INSERT INTO scene_metadata (sceneId, scriptId, locationId, propIds, notes) VALUES (?, ?, NULL, '[]', ?)`,
      sceneId, scriptId, notes || ''
    );
  }
}

// Get all scene ids that use a specific location (within a script)
export async function getScenesByLocation(db, locationId, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT sceneId FROM scene_metadata WHERE locationId = ? AND scriptId = ?`,
    locationId, scriptId
  );
  return rows.map((r) => r.sceneId);
}

// Get all scene ids that use a specific prop (within a script)
export async function getScenesByProp(db, propId, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT sceneId, propIds FROM scene_metadata WHERE scriptId = ? AND propIds LIKE ?`,
    scriptId, `%${propId}%`
  );
  return rows
    .filter((r) => {
      try { return JSON.parse(r.propIds || '[]').includes(propId); } catch (_e) { return false; }
    })
    .map((r) => r.sceneId);
}

// Returns all scene_metadata rows for a script, keyed by sceneId.
// Used by overview screens to build the full picture efficiently.
export async function getAllSceneMetadataForScript(db, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT * FROM scene_metadata WHERE scriptId = ?`,
    scriptId
  );
  const map = {};
  for (const row of rows) {
    map[row.sceneId] = {
      locationId: row.locationId || null,
      propIds: (() => { try { return JSON.parse(row.propIds || '[]'); } catch (_e) { return []; } })(),
      notes: row.notes || '',
    };
  }
  return map;
}

// Delete all metadata for a script (e.g. when a script is permanently deleted)
export async function deleteSceneMetadataForScript(db, scriptId) {
  await db.runAsync(`DELETE FROM scene_metadata WHERE scriptId = ?`, scriptId);
}
