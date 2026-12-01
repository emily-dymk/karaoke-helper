import React, { useState, useEffect } from 'react';
import {
  Mic,
  Music,
  Star,
  Plus,
  Sparkles,
  Coffee,
  Flame,
  History,
  ListMusic,
} from 'lucide-react';
import { SongManager, Song } from './components/SongManager';

type LogEntry = {
  id: number;
  song: Song;
  easeScore: number;
  throatLoad: 'low' | 'medium' | 'high';
  keyUsed: number;
};

export default function App() {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [recommendations, setRecommendations] = useState<Song[]>([]);
  const [mode, setMode] = useState<'flow' | 'rest' | 'hype' | 'nostalgia'>('flow');
  const [songs, setSongs] = useState<Song[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [showManager, setShowManager] = useState(false);

  // 楽曲マスタ取得
  const fetchSongs = async () => {
    const res = await fetch('/api/songs');
    setSongs(await res.json());
  };

  // レコメンド取得
  const fetchRecommendations = async (sid: number, currentMode: string) => {
    const res = await fetch(`/api/recommend?sessionId=${sid}&mode=${currentMode}`);
    const data = await res.json();
    setRecommendations(data.recommendations || []);
  };

  useEffect(() => {
    fetchSongs();
  }, []);

  useEffect(() => {
    if (sessionId) fetchRecommendations(sessionId, mode);
  }, [sessionId, mode, logs.length]);

  // セッション開始
  const startSession = async (companionType: string) => {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companionType, machine: 'DAM' }),
    });
    const session = await res.json();
    setSessionId(session.id);
    setLogs([]);
  };

  // 曲を歌う（履歴に追加）
  const singSong = async (song: Song) => {
    if (!sessionId) return;
    const res = await fetch(`/api/sessions/${sessionId}/logs`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ songId: song.id, keyUsed: song.defaultKey }), }); const created = await res.json(); setLogs((prev) => [ ...prev, { id: created.id, song, easeScore: 3, throatLoad: 'medium', keyUsed: song.defaultKey }, ]); };  // 直前曲の評価をワンタップ更新 const updateLastLog = async (patch: Partial<LogEntry>) => { const last = logs[logs.length - 1]; if (!last) return; const updated = { ...last, ...patch }; setLogs((prev) => [...prev.slice(0, -1), updated]);  await fetch(`/api/logs/${last.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        easeScore: updated.easeScore,
        throatLoad: updated.throatLoad,
        keyUsed: updated.keyUsed,
      }),
    });
  };

  // クイック曲登録＆歌唱
  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newArtist) return;
    const res = await fetch('/api/songs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: newTitle, artist: newArtist }),
    });
    if (!res.ok) {
      const err = await res.json();
      alert(err.error || '登録に失敗しました');
      return;
    }
    const createdSong = await res.json();
    setSongs((prev) => [createdSong, ...prev]);
    setNewTitle('');
    setNewArtist('');
    if (sessionId) await singSong(createdSong);
  };

  // --- 管理画面モード（開始前・滞在中どちらからでも表示） ---
  if (showManager) {
    return (
      <SongManager
        songs={songs}
        onRefreshSongs={fetchSongs}
        onSingSong={sessionId ? singSong : undefined}
        onClose={() => setShowManager(false)}
      />
    );
  }

  // --- 1. セッション開始前画面 ---
  if (!sessionId) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 p-6 flex flex-col justify-between max-w-md mx-auto">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2 text-indigo-400">
            <Mic className="w-6 h-6" /> カラオケ選曲相棒
          </h1>
          <p className="text-sm text-slate-400 mt-1">迷う時間をゼロにして、歌う流れを作る</p>

          <div className="mt-8 space-y-3">
            <button
              onClick={() => startSession('solo')}
              className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold text-lg shadow-lg transition"
            >
              ヒトカラを開始する
            </button>
            <button
              onClick={() => startSession('friends')}
              className="w-full py-4 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-lg border border-slate-700 transition"
            >
              友人・複数人で開始する
            </button>

            <div className="pt-4">
              <button
                onClick={() => setShowManager(true)}
                className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 rounded-xl text-sm font-bold flex items-center justify-center gap-2 text-indigo-300 transition"
              >
                <ListMusic className="w-4 h-4" /> 楽曲一覧・オンライン検索追加 ({songs.length}曲)
              </button>
            </div>
          </div>
        </div>

        {/* 事前の単発曲追加フォーム */}
        <form
          onSubmit={handleQuickAdd}
          className="bg-slate-900 p-4 rounded-xl border border-slate-800 space-y-3 mt-6"
        >
          <h2 className="text-sm font-semibold text-slate-300">
            クイック手動登録（現在 {songs.length}曲）
          </h2>
          <input
            type="text"
            placeholder="曲名"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full px-3 py-2 bg-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="text"
            placeholder="アーティスト名"
            value={newArtist}
            onChange={(e) => setNewArtist(e.target.value)}
            className="w-full px-3 py-2 bg-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            className="w-full py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm font-medium"
          >
            登録する
          </button>
        </form>
      </div>
    );
  }

  const lastLog = logs[logs.length - 1];

  // --- 2. カラオケ滞在中のメイン画面 ---
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 max-w-md mx-auto pb-20">
      {/* ヘッダー */}
      <div className="flex justify-between items-center mb-4">
        <span className="text-xs bg-indigo-950 text-indigo-300 px-2.5 py-1 rounded-full border border-indigo-800">
          現在 {logs.length} 曲目
        </span>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowManager(true)}
            className="text-xs bg-slate-900 hover:bg-slate-800 text-indigo-300 px-2.5 py-1 rounded-lg border border-slate-700 flex items-center gap-1"
          >
            <ListMusic className="w-3.5 h-3.5" /> 曲一覧・検索
          </button>
          <button onClick={() => setSessionId(null)} className="text-xs text-slate-400 underline">
            終了
          </button>
        </div>
      </div>

      {/* 上部：直前に歌った曲のクイック評価 */}
      {lastLog ? (
        <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl p-4 mb-6 shadow-md">
          <div className="text-xs text-indigo-400 font-semibold mb-1">
            直前の曲（タップで記録更新）
          </div>
          <div className="font-bold text-lg truncate">{lastLog.song.title}</div>
          <div className="text-xs text-slate-400 mb-3">{lastLog.song.artist}</div>

          {/* 歌いやすさ ★1〜5 */}
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-slate-400">歌いやすさ</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  onClick={() => updateLastLog({ easeScore: num })}
                  className={`p-1.5 rounded-