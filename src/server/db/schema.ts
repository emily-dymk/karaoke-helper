import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

// 楽曲マスタ
export const songs = sqliteTable('songs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  title: text('title').notNull(),
  artist: text('artist').notNull(),
  defaultKey: integer('default_key').notNull().default(0), // -6 ~ +6
  bpm: integer('bpm'),
  memo: text('memo'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
});

// カラオケセッション（1回の来店単位）
export const sessions = sqliteTable('sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  startedAt: integer('started_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  endedAt: integer('ended_at', { mode: 'timestamp' }),
  companionType: text('companion_type').notNull().default('solo'), // 'solo' | 'friends'
  machine: text('machine').default('DAM'), // 'DAM' | 'JOYSOUND'
});

// 歌唱履歴（セトリ・評価ログ）
export const singLogs = sqliteTable('sing_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: integer('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  songId: integer('song_id').notNull().references(() => songs.id, { onDelete: 'cascade' }),
  orderIndex: integer('order_index').notNull(), // セッション内の歌唱順 (1, 2, 3...)
  keyUsed: integer('key_used').notNull().default(0),
  easeScore: integer('ease_score').notNull().default(3), // 歌いやすさ 1〜5
  throatLoad: text('throat_load').notNull().default('medium'), // 'low' | 'medium' | 'high'
  sangAt: integer('sang_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
});