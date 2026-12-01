import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { db } from './db/index.js';
import { songs, sessions, singLogs } from './db/schema.js';
import { recommendRoute } from './routes/recommend.js';
import { eq, desc } from 'drizzle-orm';

const app = new Hono();

// レコメンドAPI
app.route('/api/recommend', recommendRoute);

// 楽曲一覧・新規登録
app.get('/api/songs', async (c) => {
  const list = await db.select().from(songs).orderBy(desc(songs.createdAt));
  return c.json(list);
});

app.post('/api/songs', async (c) => {
  const body = await c.req.json();
  const [inserted] = await db.insert(songs).values({
    title: body.title,
    artist: body.artist,
    defaultKey: Number(body.defaultKey || 0),
    bpm: body.bpm ? Number(body.bpm) : null,
    memo: body.memo || null,
  }).returning();
  return c.json(inserted);
});

// セッション開始
app.post('/api/sessions', async (c) => {
  const body = await c.req.json();
  const [session] = await db.insert(sessions).values({
    companionType: body.companionType || 'solo',
    machine: body.machine || 'DAM',
  }).returning();
  return c.json(session);
});

// 歌唱記録の追加
app.post('/api/sessions/:id/logs', async (c) => {
  const sessionId = Number(c.req.param('id'));
  const body = await c.req.json();

  const existing = await db.select().from(singLogs).where(eq(singLogs.sessionId, sessionId));
  const [log] = await db.insert(singLogs).values({
    sessionId,
    songId: Number(body.songId),
    orderIndex: existing.length + 1,
    keyUsed: Number(body.keyUsed || 0),
    easeScore: Number(body.easeScore || 3),
    throatLoad: body.throatLoad || 'medium',
  }).returning();

  return c.json(log);
});

// 歌唱記録の評価更新（歌い終わった直後のワンタップ評価用）
app.patch('/api/logs/:logId', async (c) => {
  const logId = Number(c.req.param('logId'));
  const body = await c.req.json();
  const [updated] = await db.update(singLogs)
    .set({
      easeScore: body.easeScore,
      throatLoad: body.throatLoad,
      keyUsed: body.keyUsed,
    })
    .where(eq(singLogs.id, logId))
    .returning();
  return c.json(updated);
});

// 本番ビルド時はReactの静的ファイルを配信
app.use('/*', serveStatic({ root: './dist/client' }));
app.get('*', serveStatic({ path: './dist/client/index.html' }));

serve({ fetch: app.fetch, port: 3000 }, (info) => {
  console.log(`Server running on http://localhost:${info.port}`);
});