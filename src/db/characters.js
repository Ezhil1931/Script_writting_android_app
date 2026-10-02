// Per-script Character Management. These rows are keyed by the owning Script
// ID and live entirely outside the screenplay's own character data, so nothing
// in the Script Writing area is read, written, renamed, or otherwise touched.
function toId() {
  // Random id unique enough for local usage.
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function mapRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    scriptId: row.scriptId,
    name: row.name,
    gender: row.gender,
    age: row.age,
    role: row.role,
    details: row.details,
    relationship: row.relationship,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function getCharacters(db, scriptId) {
  const rows = await db.getAllAsync(
    `SELECT * FROM characters WHERE scriptId = ? ORDER BY createdAt ASC`,
    scriptId
  );
  return rows.map(mapRow);
}

export async function getCharacter(db, id) {
  const row = await db.getFirstAsync(`SELECT * FROM characters WHERE id = ?`, id);
  return mapRow(row);
}

export async function createCharacter(
  db,
  scriptId,
  { name, gender = '', age = '', role = '', details = '', relationship = '' }
) {
  const now = Date.now();
  const id = toId();
  await db.runAsync(
    `INSERT INTO characters (id, scriptId, name, gender, age, role, details, relationship, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    scriptId,
    name.trim(),
    gender,
    age.trim(),
    role.trim(),
    details.trim(),
    relationship.trim(),
    now,
    now
  );
  return getCharacter(db, id);
}

export async function updateCharacter(
  db,
  id,
  { name, gender = '', age = '', role = '', details = '', relationship = '' }
) {
  const now = Date.now();
  await db.runAsync(
    `UPDATE characters SET name = ?, gender = ?, age = ?, role = ?, details = ?, relationship = ?, updatedAt = ? WHERE id = ?`,
    name.trim(),
    gender,
    age.trim(),
    role.trim(),
    details.trim(),
    relationship.trim(),
    now,
    id
  );
  return getCharacter(db, id);
}

export async function deleteCharacter(db, id) {
  await db.runAsync(`DELETE FROM characters WHERE id = ?`, id);
}