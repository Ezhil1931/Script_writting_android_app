import * as SQLite from 'expo-sqlite';

export const DATABASE_NAME = 'scriptwriter.db';
export const TRASH_RETENTION_DAYS = 10;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const DATABASE_VERSION = 7;

export async function migrateDbIfNeeded(db) {
  const result = await db.getFirstAsync(`PRAGMA user_version`);
  let currentDbVersion = result?.user_version ?? 0;
  if (currentDbVersion >= DATABASE_VERSION) return;

  if (currentDbVersion === 0) {
    await db.execAsync(`
PRAGMA journal_mode = 'wal';
CREATE TABLE IF NOT EXISTS scripts (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '[]',
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  deletedAt INTEGER
);
CREATE INDEX IF NOT EXISTS idx_scripts_updated ON scripts (updatedAt);
CREATE INDEX IF NOT EXISTS idx_scripts_deleted ON scripts (deletedAt);
`);
    currentDbVersion = 1;
  }

  if (currentDbVersion === 1) {
    await db.execAsync(`
CREATE TABLE IF NOT EXISTS scene_trash (
  id TEXT PRIMARY KEY NOT NULL,
  scriptId TEXT NOT NULL,
  blocks TEXT NOT NULL DEFAULT '[]',
  name TEXT NOT NULL DEFAULT '',
  heading TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL DEFAULT 0,
  deletedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_scene_trash_script ON scene_trash (scriptId, deletedAt);
`);
    currentDbVersion = 2;
  }

  if (currentDbVersion === 2) {
    await db.execAsync(`
CREATE TABLE IF NOT EXISTS characters (
  id TEXT PRIMARY KEY NOT NULL,
  scriptId TEXT NOT NULL,
  name TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT '',
  age TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  relationship TEXT NOT NULL DEFAULT '',
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_characters_script ON characters (scriptId);
`);
    currentDbVersion = 3;
  }

  if (currentDbVersion === 3) {
    await db.execAsync(`
CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY NOT NULL,
  scriptId TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  intExt TEXT NOT NULL DEFAULT '',
  dayNight TEXT NOT NULL DEFAULT '',
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_locations_script ON locations (scriptId);

CREATE TABLE IF NOT EXISTS props (
  id TEXT PRIMARY KEY NOT NULL,
  scriptId TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'needed',
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_props_script ON props (scriptId);

CREATE TABLE IF NOT EXISTS scene_metadata (
  sceneId TEXT NOT NULL,
  scriptId TEXT NOT NULL,
  locationId TEXT,
  propIds TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (sceneId, scriptId)
);
CREATE INDEX IF NOT EXISTS idx_scene_metadata_script ON scene_metadata (scriptId);
`);
    currentDbVersion = 4;
  }

  if (currentDbVersion === 4) {
    // Add notes column to existing scene_metadata rows safely
    await db.execAsync(`
ALTER TABLE scene_metadata ADD COLUMN notes TEXT NOT NULL DEFAULT '';
`);
    currentDbVersion = 5;
  }

  if (currentDbVersion === 5) {
    await db.execAsync(`
CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL DEFAULT ''
);
`);
    currentDbVersion = 6;
  }

  if (currentDbVersion === 6) {
    // Writing format chosen when the script is created. Existing scripts are
    // all film scripts, which is the column default.
    await db.execAsync(`
ALTER TABLE scripts ADD COLUMN format TEXT NOT NULL DEFAULT 'film';
`);
    currentDbVersion = 7;
  }

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}

export function openDatabase() {
  return SQLite.openDatabaseAsync(DATABASE_NAME);
}