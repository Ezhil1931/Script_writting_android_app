import * as SQLite from 'expo-sqlite';

export const DATABASE_NAME = 'scriptwriter.db';
export const TRASH_RETENTION_DAYS = 10;
export const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

const DATABASE_VERSION = 1;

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

  await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
}

export function openDatabase() {
  return SQLite.openDatabaseAsync(DATABASE_NAME);
}