import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { db } from './db/index.js';
import { songs, sessions, singLogs } from './db/schema.js';
import { recommendRoute } from './routes/recommend.js';
import { importRoute, createNormalizedKey } from './routes/import.js';
import { eq, desc } from 'drizzle-orm';

const app = new Hono();

app.route('/api/recommend', recommendRoute);
app.route('/api/import', importRoute);

app.get('/api/songs', async (c) => {
  const list = await db.select().from(songs).orderBy(desc(songs.createdAt));
  return c.json(list);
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
  if (body.title !== undefined && body.artist !== undefined) {
    updateData.title = body.title.trim();
    updateData.artist = body.artist.trim();
    updateData.normalizedKey = createNormalizedKey(updateData.title, updateData.artist);
  }

  const [updated] = await db
    .update(songs)
    .set(updateData)
    .where(eq(songs.id, id))
    .returning();

  return c.json(updated);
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
      easeScore: singLogs.easeScore,
      throatLoad: singLogs.throatLoad,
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
      companionType: body.companionType || 'solo',
      machine: body.machine || 'DAM',
    })
    .returning();
  return c.json(session);
});

app.post('/api/sessions/:id/logs', async (c) => {
  const sessionId = Number(c.req.param('id'));
  const body = await c.req.json();

  const existing = await db.select().from(singLogs).where(eq(singLogs.sessionId, sessionId));
  const [log] = await db
    .insert(singLogs)
    .values({
      sessionId,
      songId: Number(body.songId),
      orderIndex: existing.length + 1,
      keyUsed: Number(body.keyUsed || 0),
      easeScore: Number(body.easeScore || 3),
      throatLoad: body.throatLoad || 'medium',
    })
    .returning();

  return c.json(log);
});

app.patch('/api/logs/:logId', async (c) => {
  const logId = Number(c.req.param('logId'));
  const body = await c.req.json();
  const [updated] = await db
    .update(singLogs)
    .set({
      easeScore: body.easeScore,
      throatLoad: body.throatLoad,
      keyUsed: body.keyUsed,
    })
    .where(eq(singLogs.id, logId))
    .returning();
  return c.json(updated);
});

app.use('/*', serveStatic({ root: './dist/client' }));
app.get('*', serveStatic({ path: './dist/client/index.html' }));

serve({ fetch: app.fetch, port: 3000 }, (info) => {
  console.log(`Server running on http://localhost:${info.port}`);
});
