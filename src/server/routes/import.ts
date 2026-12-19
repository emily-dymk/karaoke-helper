import { Hono } from 'hono';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { songs } from '../db/schema.js';

export const importRoute = new Hono();

export function createNormalizedKey(title: string, artist: string): string {
  const normalize = (str: string) =>
    str
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\s+/g, '')
      .trim();

  return `${normalize(title)}::${normalize(artist)}`;
}

// 部分一致で安全に判定できる音声合成キャラクター・エンジン名
const VOCALOID_KEYWORDS = [
  'vocaloid',
  'ボーカロイド',
  'ボカロ',
  '初音ミク',
  'hatsune miku',
  '鏡音リン',
  '鏡音レン',
  'kagamine rin',
  'kagamine len',
  '巡音ルカ',
  'megurine luka',
  'megpoid',
  '可不',
  '星界',
  '裏命',
  '狐子',
  '羽累',
  '重音テト',
  'kasane teto',
  'v flower',
  'v_flower',
  '結月ゆかり',
  'yuzuki yukari',
  '紲星あかり',
  'kizuna akari',
  '音街ウナ',
  'otomachi una',
  '歌愛ユキ',
  'kaai yuki',
  '神威がくぽ',
  'kamui gakupo',
  'ずんだもん',
  'zundamon',
  '東北きりたん',
  '東北ずん子',
  '東北イタコ',
  'cevio',
  'synthesizer v',
  'synthv',
  'voiceroid',
];

// 短い英字名・一般語と衝突しやすい名前は単語境界で判定し、Maria等の誤爆を防ぐ
// （例: "Flower" "Sunflower" は対象外。"kaito" "gumi" 等は単語として現れた場合のみ一致）
const VOCALOID_WORD_REGEX =
  /\b(ia|sekai|rime|coko|haru|kaito|meiko|gumi|kafu|utau)\b/i;

function mapItunesGenre(rawGenre?: string, artist?: string, title?: string): string {
  const combinedText = `${artist || ''} ${title || ''}`.normalize('NFKC').toLowerCase();

  if (
    VOCALOID_KEYWORDS.some((kw) => combinedText.includes(kw)) ||
    VOCALOID_WORD_REGEX.test(combinedText)
  ) {
    return 'vocaloid';
  }

  if (!rawGenre) return 'jpop';
  const g = rawGenre.toLowerCase();

  if (g.includes('vocaloid') || g.includes('ボーカロイド') || g.includes('ボカロ')) {
    return 'vocaloid';
  }
  if (g.includes('anime') || g.includes('アニメ')) {
    return 'anime';
  }
  if (
    g.includes('rock') ||
    g.includes('ロック') ||
    g.includes('punk') ||
    g.includes('metal') ||
    g.includes('alternative') ||
    g.includes('オルタナティブ')
  ) {
    return 'rock';
  }
  if (g.includes('j-pop') || g.includes('jpop') || g.includes('pop') || g.includes('ポップ')) {
    return 'jpop';
  }

  return 'other';
}

// 1. iTunes Search API 検索
importRoute.get('/search', async (c) => {
  const term = c.req.query('term') || c.req.query('q');
  if (!term) return c.json({ results: [] });

  const existingSongs = await db
    .select({
      normalizedKey: songs.normalizedKey,
      genre: songs.genre,
    })
    .from(songs);
  const existingMap = new Map(existingSongs.map((s) => [s.normalizedKey, s.genre]));

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=JP&media=music&entity=song&limit=25`;
  let data: any;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) {
      return c.json({ error: 'iTunes APIとの通信に失敗しました', results: [] }, 502);
    }
    data = await res.json();
  } catch (err) {
    const timedOut = err instanceof Error && err.name === 'TimeoutError';
    return c.json(
      {
        error: timedOut
          ? 'iTunes APIの応答がタイムアウトしました'
          : 'iTunes APIとの通信に失敗しました',
        results: [],
      },
      timedOut ? 504 : 502
    );
  }

  const tracks = (data.results || []).map((item: any) => {
    const title = item.trackName || '';
    const artist = item.artistName || '';
    const normKey = createNormalizedKey(title, artist);
    const rawGenre = item.primaryGenreName || '';
    const mappedGenre = mapItunesGenre(rawGenre, artist, title);
    const existingGenre = existingMap.get(normKey);

    return {
      trackId: item.trackId,
      title,
      artist,
      album: item.collectionName || '',
      artworkUrl: item.artworkUrl60,
      genre: mappedGenre,
      rawGenre,
      alreadyRegistered: existingMap.has(normKey),
      // 登録済みだがジャンルが初期値('jpop')のままで、今回別のジャンルが取得できた場合にtrue
      canUpdateGenre:
        existingGenre !== undefined &&
        existingGenre === 'jpop' &&
        mappedGenre !== 'jpop',
    };
  });

  return c.json({ results: tracks });
});

// 2. 新規追加および既存曲のジャンル補完更新
importRoute.post('/bulk', async (c) => {
  const body = await c.req.json();
  const items: { title: string; artist: string; defaultKey?: number; genre?: string }[] =
    body.items || body.songs || [];

  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const item of items) {
    if (!item.title || !item.artist) continue;
    const normalizedKey = createNormalizedKey(item.title, item.artist);
    const genreValue = item.genre || 'jpop';

    const existing = await db
      .select({ id: songs.id, genre: songs.genre })
      .from(songs)
      .where(eq(songs.normalizedKey, normalizedKey))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(songs).values({
        title: item.title.trim(),
        artist: item.artist.trim(),
        normalizedKey,
        defaultKey: Number(item.defaultKey || 0),
        genre: genreValue,
      });
      addedCount++;
    } else if (existing[0].genre === 'jpop' && genreValue !== 'jpop') {
      await db
        .update(songs)
        .set({ genre: genreValue })
        .where(eq(songs.id, existing[0].id));
      updatedCount++;
    } else {
      skippedCount++;
    }
  }

  return c.json({
    addedCount,
    updatedCount,
    skippedCount,
    message: `新規: ${addedCount}件 / ジャンル更新: ${updatedCount}件 / スキップ: ${skippedCount}件`,
  });
});