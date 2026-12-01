import { Hono } from 'hono';
import { db } from '../db/index.js';
import { songs, singLogs } from '../db/schema.js';
import { eq, desc } from 'drizzle-orm';

export const recommendRoute = new Hono();

recommendRoute.get('/', async (c) => {
  const sessionId = Number(c.req.query('sessionId'));
  const mode = c.req.query('mode') || 'flow'; // 'flow' | 'rest' | 'hype' | 'nostalgia'

  const allSongs = await db.select().from(songs);
  const allLogs = await db.select().from(singLogs).orderBy(singLogs.sessionId, singLogs.orderIndex);

  // 現在のセッションで既に歌った曲IDを取得
  const currentSessionLogs = allLogs.filter((l) => l.sessionId === sessionId);
  const sangSongIds = new Set(currentSessionLogs.map((l) => l.songId));
  const lastLog = currentSessionLogs[currentSessionLogs.length - 1];

  // 1. 遷移マップの作成: prevSongId -> nextSongId の回数と平均歌いやすさ
  const transitionScoreMap = new Map<number, number>();
  if (lastLog) {
    for (let i = 0; i < allLogs.length - 1; i++) {
      const curr = allLogs[i];
      const next = allLogs[i + 1];
      if (curr.sessionId === next.sessionId && curr.songId === lastLog.songId) {
        const currentScore = transitionScoreMap.get(next.songId) || 0;
        transitionScoreMap.set(next.songId, currentScore + next.easeScore * 2.5);
      }
    }
  }

  // 2. 曲ごとの統計（平均歌いやすさ・直近の喉負荷・最終歌唱日）
  const songStats = new Map<number, { avgEase: number; lastLoad: string; lastSangAt: number; count: number }>();
  for (const log of allLogs) {
    const stat = songStats.get(log.songId) || { avgEase: 0, lastLoad: 'medium', lastSangAt: 0, count: 0 };
    stat.avgEase = (stat.avgEase * stat.count + log.easeScore) / (stat.count + 1);
    stat.lastLoad = log.throatLoad;
    stat.lastSangAt = Math.max(stat.lastSangAt, log.sangAt.getTime());
    stat.count += 1;
    songStats.set(log.songId, stat);
  }

  // 3. スコアリング算出
  const candidates = allSongs
    .filter((song) => !sangSongIds.has(song.id)) // 今歌った曲は除外
    .map((song) => {
      const stat = songStats.get(song.id) || { avgEase: 3, lastLoad: 'medium', lastSangAt: 0, count: 0 };
      let score = stat.avgEase * 2; // ベーススコア（歌いやすさ）
      const reasons: string[] = [];

      // 遷移ボーナス
      const transBonus = transitionScoreMap.get(song.id) || 0;
      if (transBonus > 0) {
        score += transBonus;
        reasons.push('この曲の次によく歌う定番');
      }

      // モード別・コンディション補正
      if (mode === 'rest' || (lastLog?.throatLoad === 'high' && mode === 'flow')) {
        if (stat.lastLoad === 'low') {
          score += 6;
          reasons.push('喉休めに最適');
        }
      } else if (mode === 'hype') {
        if (stat.lastLoad === 'high' || (song.bpm && song.bpm >= 140)) {
          score += 5;
          reasons.push('盛り上げ枠');
        }
      } else if (mode === 'nostalgia') {
        const daysSince = stat.lastSangAt ? (Date.now() - stat.lastSangAt) / (1000 * 60 * 60 * 24) : 999;
        if (stat.avgEase >= 4 && daysSince > 30) {
          score += 7;
          reasons.push('久しぶりの高評価曲');
        }
      }

      // 1曲目補正（喉慣らし）
      if (currentSessionLogs.length === 0 && stat.lastLoad === 'low') {
        score += 4;
        reasons.push('1曲目の喉慣らし向け');
      }

      if (reasons.length === 0 && stat.avgEase >= 4) {
        reasons.push(`歌いやすさ ★${stat.avgEase.toFixed(1)}`);
      }

      return {
        ...song,
        score,
        avgEase: Number(stat.avgEase.toFixed(1)),
        lastLoad: stat.lastLoad,
        reason: reasons[0] || 'レパートリー候補',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  return c.json({ recommendations: candidates });
});