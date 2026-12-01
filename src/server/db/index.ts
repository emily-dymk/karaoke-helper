import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

const dbPath = process.env.DB_PATH || './data/karaoke.db';
const sqlite = new Database(dbPath);
// WALモードを有効化して読み書きの競合を防止
sqlite.pragma('journal_mode = WAL');

export const db = drizzle(sqlite, { schema });