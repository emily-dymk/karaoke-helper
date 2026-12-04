import { Hono } from 'hono';
import { db } from '../db/index.js';
import { songs, sessions, singLogs } from '../db/schema.js';
import { eq, desc } from 'drizzle-orm';

export const recommendRoute = new Hono();

recommendRoute.get('/', async (c) => {
  const sessionId = Number(c.req.query('sessionId'));
  const mode = c.req.query('mode') || 'flow';

  const [session] = sessionId
    ? await db.select().from(sessions).where(eq(sessions.id, sessionId))
    : [null];

  const allSongs = await db.select().from(songs);
  const allLogs = await db.select().from(singLogs).orderBy(desc(singLogs.sangAt));

  const sessionLogs = sessionId
    ? allLogs
        .filter((l) => l.sessionId === sessionId)
        .sort((a, b) => a.orderIndex - b.orderIndex)
    : [];

  const sungSongIdsInSession = new Set(sessionLogs.map((l) => l.songId));
  const songMap = new Map(allSongs.map((s) => [s.id, s]));

  const recentSessionSongs = sessionLogs
    .slice(-3)
    .map((l) => songMap.get(l.songId))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const lastLog = sessionLogs[sessionLogs.length - 1];
  const lastSong = lastLog ? songMap.get(lastLog.songId) : undefined;
  const currentOrder = sessionLogs.length + 1;
  // 定番重視モード（旧 friends も互換維持）のときのみ定番補正を効かせる
  const isStandardMode =
    session?.companionType === 'standard' || session?.companionType === 'friends';

  const sameGenreStreak =
    recentSessionSongs.length === 3 &&
    recentSessionSongs.every((s) => s.genre === recentSessionSongs[0].genre)
      ? recentSessionSongs[0].genre
      : null;

  const logsBySong = new Map<number, typeof allLogs>();
  for (const log of allLogs) {
    if (!logsBySong.has(log.songId)) logsBySong.set(log.songId, []);
    logsBySong.get(log.songId)!.push(log);
  }

  const now = Date.now();
  const candidates = allSongs.filter((s) => !sungSongIdsInSession.has(s.id));

  const scored = candidates.map((song) => {
    let score = 50;
    const reasons: string[] = [];
    const history = logsBySong.get(song.id) || [];

    // 1. 序盤（1〜2曲目）のウォームアップ補正
    if (currentOrder <= 2) {
      if (song.isWarmup) {
        score += 30;
        reasons.push('声出し鉄板');
      }
      if (song.vocalRangeLevel <= 2) {
        score += 12;
      } else if (song.vocalRangeLevel >= 4) {
        score -= 20;
      }
    }

    // 2. 選曲モード（自由選曲 vs 定番重視）による知名度補正
    if (isStandardMode) {
      if (song.familiarity === 'major') {
        score += 20;
        reasons.push('定番ウケ');
      } else {
        score -= 12;
      }
    } else {
      if (song.familiarity === 'niche') {
        score += 10;
      }
    }

    // 3. 喉の疲労・高音回避ロジック
    const isThroatTired =
      currentOrder >= 8 || lastLog?.throatLoad === 'high';
    if (isThroatTired) {
      if (song.vocalRangeLevel >= 4) {
        score -= 35;
      } else if (song.vocalRangeLevel <= 2) {
        score += 20;
        if (reasons.length === 0) reasons.push('喉に優しい音域');
      }
    }

    // 4. 連続ジャンル・連続アーティスト回避
    if (lastSong && song.artist === lastSong.artist) {
      score -= 25;
    }
    if (sameGenreStreak && song.genre === sameGenreStreak) {
      score -= 22;
    }

    // 5. 指数減衰加重平均（α = 0.6）による直近重視の評価集計
    let avgEase = 3;
    let avgSatisfaction = 2;
    let daysSinceLast = 999;

    if (history.length > 0) {
      let weightedEaseSum = 0;
      let weightedSatSum = 0;
      let weightTotal = 0;
      const latestKey = history[0].keyUsed;

      history.forEach((log, idx) => {
        let w = Math.pow(0.6, idx);
        if (log.keyUsed !== latestKey) {
          w *= 0.5;
        }
        weightedEaseSum += log.easeScore * w;
        weightedSatSum += (log.satisfaction || 2) * w;
        weightTotal += w;
      });

      avgEase = weightedEaseSum / weightTotal;
      avgSatisfaction = weightedSatSum / weightTotal;

      const lastDate = new Date(history[0].sangAt).getTime();
      daysSinceLast = Math.floor((now - lastDate) / (1000 * 60 * 60 * 24));
    } else {
      score += 12;
      if (reasons.length === 0) reasons.push('未歌唱の新曲');
    }

    // 6. モード別スコアリング
    if (mode === 'flow') {
      if (lastSong) {
        const energyDiff = Math.abs(song.energyLevel - lastSong.energyLevel);
        if (energyDiff <= 1) {
          score += 16;
          if (reasons.length === 0) reasons.push('流れに合う');
        }
        if (!sameGenreStreak && song.genre === lastSong.genre) {
          score += 10;
        }
      }
      score += (avgEase - 3) * 8;
      if (avgEase >= 4.2 && reasons.length === 0) {
        reasons.push('歌いやすい定番');
      }
    } else if (mode === 'rest') {
      if (song.vocalRangeLevel <= 2) score += 28;
      if (song.energyLevel <= 2) score += 20;
      if (song.vocalRangeLevel >= 4) score -= 40;
      score += (avgEase - 3) * 6;
      if (song.vocalRangeLevel <= 2 && song.energyLevel <= 2) {
        reasons.unshift('喉休め最適');
      }
    } else if (mode === 'hype') {
      if (song.energyLevel >= 4) {
        score += 32;
        reasons.unshift('盛り上がり曲');
      } else if (song.energyLevel <= 2) {
        score -= 20;
      }
      if (avgSatisfaction >= 2.5) {
        score += 18;
        reasons.push('最高の手応え');
      } else if (avgSatisfaction <= 1.4) {
        score -= 10;
      }
    } else if (mode === 'nostalgia') {
      if (history.length === 0) {
        score += 20;
      } else if (daysSinceLast >= 30) {
        score += 35;
        reasons.unshift(`${daysSinceLast}日ぶり`);
      } else if (daysSinceLast >= 14) {
        score += 18;
        reasons.unshift('久々');
      } else {
        score -= 25;
      }
    }

    score += Math.random() * 6;

    return {
      ...song,
      score,
      reason: reasons[0] || 'バランス選曲',
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return c.json({
    recommendations: scored.slice(0, 8),
  });
});
