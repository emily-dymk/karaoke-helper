import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';

// 1. 楽曲マスタ
export const songs = sqliteTable(
  'songs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    title: text('title').notNull(),
    artist: text('artist').notNull(),
    normalizedKey: text('normalized_key').notNull(),
    defaultKey: integer('default_key').notNull().default(0),
    bpm: integer('bpm'),
    memo: text('memo'),
    energyLevel: integer('energy_level').notNull().default(3),
    vocalRangeLevel: integer('vocal_range_level').notNull().default(3),
    familiarity: text('familiarity').notNull().default('major'),
    genre: text('genre').notNull().default('jpop'),
    isWarmup: integer('is_warmup', { mode: 'boolean' }).notNull().default(false),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    normalizedKeyIdx: uniqueIndex('normalized_key_idx').on(table.normalizedKey),
  })
);

// 2. カラオケセッション
export const sessions = sqliteTable('sessions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  startedAt: integer('started_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  endedAt: integer('ended_at', { mode: 'timestamp' }),
  companionType: text('companion_type').notNull().default('solo'),
  machine: text('machine').default('DAM'),
});

// 3. 歌唱履歴
export const singLogs = sqliteTable('sing_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  sessionId: integer('session_id')
    .notNull()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  songId: integer('song_id')
    .notNull()
    .references(() => songs.id, { onDelete: 'cascade' }),
  orderIndex: integer('order_index').notNull(),
  keyUsed: integer('key_used').notNull().default(0),
  keyFit: text('key_fit').notNull().default('just'),
  easeScore: integer('ease_score').notNull().default(3),
  throatLoad: text('throat_load').notNull().default('medium'),
  satisfaction: integer('satisfaction').notNull().default(2),
  sangAt: integer('sang_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});
