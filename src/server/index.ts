import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import Database from 'better-sqlite3';
import { db } from './db/index.js';
import { songs, sessions, singLogs } from './db/schema.js';
import { recommendRoute } from './routes/recommend.js';
import { importRoute, createNormalizedKey } from './routes/import.js';
import { eq, desc, inArray, sql } from 'drizzle-orm';

const migrations = [
  "ALTER TABLE songs ADD COLUMN energy_level INTEGER NOT NULL DEFAULT 3;",
  "ALTER TABLE songs ADD COLUMN vocal_range_level INTEGER NOT NULL DEFAULT 3;",
  "ALTER TABLE songs ADD COLUMN familiarity TEXT NOT NULL DEFAULT 'major';",
  "ALTER TABLE songs ADD COLUMN genre TEXT NOT NULL DEFAULT 'jpop';",
  "ALTER TABLE songs ADD COLUMN is_warmup INTEGER NOT NULL DEFAULT 0;",
  "ALTER TABLE sing_logs ADD COLUMN key_fit TEXT NOT NULL DEFAULT 'just';",
  "ALTER TABLE sing_logs ADD COLUMN satisfaction INTEGER NOT NULL DEFAULT 2;",
];

// db/index.ts と同じパス解決（環境変数 DB_PATH を尊重する）
const dbPath = process.env.DB_PATH || './data/karaoke.db';

try {
  const rawDb = new Database(dbPath);
  for (const stmt of migrations) {
    try {
      rawDb.exec(stmt);
    } catch (err) {
      // 既存カラムはスキップ。それ以外（テーブル未作成など）は気付けるよう警告を出す
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes('duplicate column name')) {
        console.warn(`[migration] skipped: ${stmt} -> ${message}`);
      }
    }
  }
  rawDb.close();
} catch (err) {
  console.warn(`[migration] could not open ${dbPath}:`, err);
}

const app = new Hono();

app.route('/api/recommend', recommendRoute);
app.route('/api/import', importRoute);

app.get('/api/songs', async (c) => {
  const list = await db.select().from(songs).orderBy(desc(songs.createdAt));
  const recentLogs = await db
    .select()
    .from(singLogs)
    .orderBy(desc(singLogs.sangAt));

  const latestLogBySong = new Map<number, typeof recentLogs[0]>();
  for (const log of recentLogs) {
    if (!latestLogBySong.has(log.songId)) {
      latestLogBySong.set(log.songId, log);
    }
  }

  const enriched = list.map((song) => {
    const last = latestLogBySong.get(song.id);
    let suggestedKey = song.defaultKey;
    let keySuggestionReason: string | null = null;

    if (last) {
      if (last.keyFit === 'high') {
        suggestedKey = Math.max(-6, last.keyUsed - 1);
        keySuggestionReason = `前回(${last.keyUsed > 0 ? `+${last.keyUsed}` : last.keyUsed})が高かったため -1 提案`;
      } else if (last.keyFit === 'low') {
        suggestedKey = Math.min(6, last.keyUsed + 1);
        keySuggestionReason = `前回(${last.keyUsed > 0 ? `+${last.keyUsed}` : last.keyUsed})が低かったため +1 提案`;
      } else {
        suggestedKey = last.keyUsed;
      }
    }

    return {
      ...song,
      suggestedKey,
      keySuggestionReason,
    };
  });

  return c.json(enriched);
});

app.post('/api/songs', async (c) => {
  const body = await c.req.json();
  const title = (body.title || '').trim();
  const artist = (body.artist || '').trim();
  if (!title || !artist) return c.json({ error: '曲名とアーティスト名は必須です' }, 400);

  const normalizedKey = createNormalizedKey(title, artist);
  const [inserted] = await db
    .insert(songs)
    .values({
      title,
      artist,
      normalizedKey,
      defaultKey: Number(body.defaultKey || 0),
      bpm: body.bpm ? Number(body.bpm) : null,
      memo: body.memo || null,
      energyLevel: Number(body.energyLevel || 3),
      vocalRangeLevel: Number(body.vocalRangeLevel || 3),
      familiarity: body.familiarity || 'major',
      genre: body.genre || 'jpop',
      isWarmup: Boolean(body.isWarmup),
    })
    .onConflictDoNothing({ target: songs.normalizedKey })
    .returning();

  if (!inserted) {
    return c.json({ error: 'この曲はすでに登録されています' }, 409);
  }
  return c.json(inserted);
});

app.patch('/api/songs/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json();

  const updateData: Record<string, any> = {};
  if (body.defaultKey !== undefined) updateData.defaultKey = Number(body.defaultKey);
  if (body.memo !== undefined) updateData.memo = body.memo;
  if (body.energyLevel !== undefined) updateData.energyLevel = Number(body.energyLevel);
  if (body.vocalRangeLevel !== undefined) updateData.vocalRangeLevel = Number(body.vocalRangeLevel);
  if (body.familiarity !== undefined) updateData.familiarity = body.familiarity;
  if (body.genre !== undefined) updateData.genre = body.genre;
  if (body.isWarmup !== undefined) updateData.isWarmup = Boolean(body.isWarmup);
  if (body.title !== undefined && body.artist !== undefined) {
    updateData.title = body.title.trim();
    updateData.artist = body.artist.trim();
    updateData.normalizedKey = createNormalizedKey(updateData.title, updateData.artist);
  }

  if (Object.keys(updateData).length === 0) {
    return c.json({ error: '更新する項目がありません' }, 400);
  }

  const [updated] = await db
    .update(songs)
    .set(updateData)
    .where(eq(songs.id, id))
    .returning();

  if (!updated) return c.json({ error: '曲が見つかりません' }, 404);
  return c.json(updated);
});

app.post('/api/songs/bulk-delete', async (c) => {
  const body = await c.req.json();
  const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number) : [];
  if (ids.length === 0) return c.json({ deleted: 0 });

  await db.delete(songs).where(inArray(songs.id, ids));
  return c.json({ deleted: ids.length });
});

app.delete('/api/songs/:id', async (c) => {
  const id = Number(c.req.param('id'));
  await db.delete(songs).where(eq(songs.id, id));
  return c.json({ success: true });
});

app.get('/api/sessions/history', async (c) => {
  const allSessions = await db
    .select()
    .from(sessions)
    .orderBy(desc(sessions.startedAt));

  const allLogs = await db
    .select({
      id: singLogs.id,
      sessionId: singLogs.sessionId,
      orderIndex: singLogs.orderIndex,
      keyUsed: singLogs.keyUsed,
      keyFit: singLogs.keyFit,
      easeScore: singLogs.easeScore,
      throatLoad: singLogs.throatLoad,
      satisfaction: singLogs.satisfaction,
      sangAt: singLogs.sangAt,
      songTitle: songs.title,
      songArtist: songs.artist,
    })
    .from(singLogs)
    .innerJoin(songs, eq(singLogs.songId, songs.id))
    .orderBy(singLogs.orderIndex);

  const history = allSessions.map((session) => ({
    ...session,
    logs: allLogs.filter((log) => log.sessionId === session.id),
  }));

  return c.json({ history });
});

app.post('/api/sessions', async (c) => {
  const body = await c.req.json();
  const [session] = await db
    .insert(sessions)
    .values({
      companionType: body.companionType || 'free',
      machine: body.machine || 'DAM',
    })
    .returning();
  return c.json(session);
});

// セッション（セトリ履歴）単位の削除（紐づく sing_logs も CASCADE で自動削除）
app.delete('/api/sessions/:id', async (c) => {
  const id = Number(c.req.param('id'));
  await db.delete(sessions).where(eq(sessions.id, id));
  return c.json({ success: true });
});

app.post('/api/sessions/:id/logs', async (c) => {
  const sessionId = Number(c.req.param('id'));
  const body = await c.req.json();

  // 採番は INSERT と同一文のサブクエリで行い、連打・同時登録でも重複しないようにする
  const [log] = await db
    .insert(singLogs)
    .values({
      sessionId,
      songId: Number(body.songId),
      orderIndex: sql<number>`(SELECT COALESCE(MAX(order_index), 0) + 1 FROM sing_logs WHERE session_id = ${sessionId})`,
      keyUsed: Number(body.keyUsed || 0),
      keyFit: body.keyFit || 'just',
      easeScore: Number(body.easeScore || 3),
      throatLoad: body.throatLoad || 'medium',
      satisfaction: Number(body.satisfaction || 2),
    })
    .returning();

  return c.json(log);
});

app.patch('/api/logs/:logId', async (c) => {
  const logId = Number(c.req.param('logId'));
  const body = await c.req.json();

  const patchData: Record<string, any> = {};
  if (body.easeScore !== undefined) patchData.easeScore = Number(body.easeScore);
  if (body.throatLoad !== undefined) patchData.throatLoad = body.throatLoad;
  if (body.keyUsed !== undefined) patchData.keyUsed = Number(body.keyUsed);
  if (body.keyFit !== undefined) patchData.keyFit = body.keyFit;
  if (body.satisfaction !== undefined) patchData.satisfaction = Number(body.satisfaction);

  if (Object.keys(patchData).length === 0) {
    return c.json({ error: '更新する項目がありません' }, 400);
  }

  const [updated] = await db
    .update(singLogs)
    .set(patchData)
    .where(eq(singLogs.id, logId))
    .returning();

  if (!updated) return c.json({ error: '記録が見つかりません' }, 404);
  return c.json(updated);
});

app.use('/*', serveStatic({ root: './dist/client' }));
app.get('*', serveStatic({ path: './dist/client/index.html' }));

serve({ fetch: app.fetch, port: 3000 }, (info) => {
  console.log(`Server running on http://localhost:${info.port}`);
});
