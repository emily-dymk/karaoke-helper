import { Hono } from 'hono';

export const itunesRoute = new Hono();

itunesRoute.get('/search', async (c) => {
  const term = c.req.query('term');
  if (!term) return c.json({ results: [] });

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=JP&media=music&entity=song&limit=25`;
  const res = await fetch(url);
  const data = await res.json();

  // 必要な項目（曲名・アーティスト名・アートワーク）だけ抽出
  const tracks = (data.results || []).map((item: any) => ({
    trackId: item.trackId,
    title: item.trackName,
    artist: item.artistName,
    artworkUrl: item.artworkUrl100,
  }));

  return c.json({ results: tracks });
});