import { Hono } from 'hono';
import { db } from '../db/index.js';
import { songs } from '../db/schema.js';

export const importRoute = new Hono();

// 表記ゆれを吸収する正規化関数
export function createNormalizedKey(title: string, artist: string): string {
  const normalize = (str: string) =>
    str
      .normalize('NFKC') // 全角英数・記号を半角に統一
      .toLowerCase() // 小文字化
      .replace(/\s+/g, '') // 空白をすべて除去
      .trim();

  return `${normalize(title)}::${normalize(artist)}`;
}

// 1. iTunes Search API 検索（すでに登録済みかどうかのフラグも付与）
importRoute.get('/search', async (c) => {
  const term = c.req.query('term');
  if (!term) return c.json({ results: [] });

  // 既存の正規化キー一覧をSetで取得
  const existingSongs = await db.select({ normalizedKey: songs.normalizedKey }).from(songs);
  const existingSet = new Set(existingSongs.map((s) => s.normalizedKey));

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=JP&media=music&entity=song&limit=25`;
  const res = await fetch(url);
  const data = await res.json();

  const tracks = (data.results || []).map((item: any) => {
    const title = item.trackName || '';
    const artist = item.artistName || '';
    const normKey = createNormalizedKey(title, artist);

    return {
      trackId: item.trackId,
      title,
      artist,
      artworkUrl: item.artworkUrl60,
      alreadyRegistered: existingSet.has(normKey), // フロントで「登録済」バッジを出す用
    };
  });

  return c.json({ results: tracks });
});

// 2. 重複をスキップして一括インポート
importRoute.post('/bulk', async (c) => {
  const body = await c.req.json();
  const items: { title: string; artist: string; defaultKey?: number }[] = body.items || [];

  let addedCount = 0;
  let skippedCount = 0;

  for (const item of items) {
    if (!item.title || !item.artist) continue;
    const normalizedKey = createNormalizedKey(item.title, item.artist);

    // SQLiteの onConflictDoNothing で重複時はエラーを出さずスキップ
    const result = await db
      .insert(songs)
      .values({
        title: item.title.trim(),
        artist: item.artist.trim(),
        normalizedKey,
        defaultKey: Number(item.defaultKey || 0),
      })
      .onConflictDoNothing({ target: songs.normalizedKey })
      .returning();

    if (result.length > 0) {
      addedCount++;
    } else {
      skippedCount++;
    }
  }

  return c.json({
    addedCount,
    skippedCount,
    message: `${addedCount}件を新規登録しました（重複スキップ: ${skippedCount}件）`,
  });
});