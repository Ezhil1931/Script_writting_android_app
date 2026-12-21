import * as SQLite from 'expo-sqlite';

export const DATABASE_NAME = 'scriptwriter.db';
export const TRASH_RETENTION_DAYS = 10;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const DATABASE_VERSION = 10;

// Each step records its new version as soon as it has finished, so a step
// that completed is never run again — even if the app is closed or a later
// step fails part-way. (Before, the version was written only at the very end:
// an interrupted update re-ran an ALTER TABLE on every launch and failed with
// "duplicate column", so the database never opened.) Column additions also
// check first that the column is not there yet.
export async function migrateDbIfNeeded(db) {
  const result = await db.getFirstAsync(`PRAGMA user_version`);
  let currentDbVersion = result?.user_version ?? 0;
  if (currentDbVersion >= DATABASE_VERSION) return;

  const setVersion = async (version) => {
    await db.execAsync(`PRAGMA user_version = ${version}`);
    currentDbVersion = version;
  };
  const hasColumn = async (table, column) => {
    const cols = await db.getAllAsync(`PRAGMA table_info(${table})`);
    return cols.some((c) => c.name === column);
  };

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
    await setVersion(1);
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
    await setVersion(2);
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
    await setVersion(3);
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
    await setVersion(4);
  }

  if (currentDbVersion === 4) {
    // Add notes column to existing scene_metadata rows safely
    if (!(await hasColumn('scene_metadata', 'notes'))) {
      await db.execAsync(`ALTER TABLE scene_metadata ADD COLUMN notes TEXT NOT NULL DEFAULT '';`);
    }
    await setVersion(5);
  }

  if (currentDbVersion === 5) {
    await db.execAsync(`
CREATE TABLE IF NOT EXISTS app_state (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL DEFAULT ''
);
`);
    await setVersion(6);
  }

  if (currentDbVersion === 6) {
    // Writing format chosen when the script is created. Existing scripts are
    // all film scripts, which is the column default.
    if (!(await hasColumn('scripts', 'format'))) {
      await db.execAsync(`ALTER TABLE scripts ADD COLUMN format TEXT NOT NULL DEFAULT 'film';`);
    }
    await setVersion(7);
  }

  if (currentDbVersion === 7) {
    // Word and page counts saved with each script, so the Home list shows
    // them without reading and parsing every script's full text. `statsAt` is
    // the script's updatedAt the counts were made for (NULL = not counted yet).
    if (!(await hasColumn('scripts', 'wordCount'))) {
      await db.execAsync(`ALTER TABLE scripts ADD COLUMN wordCount INTEGER;`);
    }
    if (!(await hasColumn('scripts', 'pageCount'))) {
      await db.execAsync(`ALTER TABLE scripts ADD COLUMN pageCount INTEGER;`);
    }
    if (!(await hasColumn('scripts', 'statsAt'))) {
      await db.execAsync(`ALTER TABLE scripts ADD COLUMN statsAt INTEGER;`);
    }
    await setVersion(8);
  }

  if (currentDbVersion === 8) {
    if (!(await hasColumn('scripts', 'notes'))) {
      await db.execAsync(`ALTER TABLE scripts ADD COLUMN notes TEXT NOT NULL DEFAULT '';`);
    }
    await setVersion(9);
  }

  if (currentDbVersion === 9) {
    await db.execAsync(`
CREATE TABLE IF NOT EXISTS script_versions (
  id TEXT PRIMARY KEY NOT NULL,
  scriptId TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '[]',
  wordCount INTEGER NOT NULL DEFAULT 0,
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_script_versions_script ON script_versions (scriptId, createdAt DESC);
`);
    await setVersion(10);
  }
}

export function openDatabase() {
  return SQLite.openDatabaseAsync(DATABASE_NAME);
}