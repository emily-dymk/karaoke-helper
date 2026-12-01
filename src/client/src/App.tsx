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
import { HistoryView } from './components/HistoryView';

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
  const [showHistory, setShowHistory] = useState(false);

  const fetchSongs = async () => {
    const res = await fetch('/api/songs');
    setSongs(await res.json());
  };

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

  const singSong = async (song: Song) => {
    if (!sessionId) return;
    const res = await fetch(`/api/sessions/${sessionId}/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ songId: song.id, keyUsed: song.defaultKey }),
    });
    const created = await res.json();
    setLogs((prev) => [
      ...prev,
      { id: created.id, song, easeScore: 3, throatLoad: 'medium', keyUsed: song.defaultKey },
    ]);
  };

  const updateLastLog = async (patch: Partial<LogEntry>) => {
    const last = logs[logs.length - 1];
    if (!last) return;
    const updated = { ...last, ...patch };
    setLogs((prev) => [...prev.slice(0, -1), updated]);

    await fetch(`/api/logs/${last.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        easeScore: updated.easeScore,
        throatLoad: updated.throatLoad,
        keyUsed: updated.keyUsed,
      }),
    });
  };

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

  if (showHistory) {
    return <HistoryView onClose={() => setShowHistory(false)} />;
  }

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

            <div className="pt-4 space-y-2.5">
              <button
                onClick={() => setShowManager(true)}
                className="w-full py-3.5 bg-slate-900 hover:bg-slate-800 border border-indigo-500/40 rounded-xl text-sm font-bold flex items-center justify-center gap-2 text-indigo-300 transition"
              >
                <ListMusic className="w-4 h-4" /> 楽曲一覧・オンライン検索追加 ({songs.length}曲)
              </button>
              <button
                onClick={() => setShowHistory(true)}
                className="w-full py-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-xl text-sm font-bold flex items-center justify-center gap-2 text-slate-300 transition"
              >
                <History className="w-4 h-4" /> 過去のセトリ履歴を見る
              </button>
            </div>
          </div>
        </div>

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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 max-w-md mx-auto pb-20">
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

      {lastLog ? (
        <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl p-4 mb-6 shadow-md">
          <div className="text-xs text-indigo-400 font-semibold mb-1">
            直前の曲（タップで記録更新）
          </div>
          <div className="font-bold text-lg truncate">{lastLog.song.title}</div>
          <div className="text-xs text-slate-400 mb-3">{lastLog.song.artist}</div>

          <div className="flex items-center justify-between mb-3">
            <span className="text-xs text-slate-400">歌いやすさ</span>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  onClick={() => updateLastLog({ easeScore: num })}
                  className={`p-1.5 rounded-lg ${
                    lastLog.easeScore >= num ? 'text-amber-400 bg-amber-400/10' : 'text-slate-600'
                  }`}
                >
                  <Star className="w-5 h-5 fill-current" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">喉の負荷</span>
            <div className="flex gap-1.5">
              {[
                { id: 'low', label: '軽い' },
                { id: 'medium', label: '普通' },
                { id: 'high', label: '重い' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => updateLastLog({ throatLoad: item.id as any })}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition ${
                    lastLog.throatLoad === item.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 mb-6 text-center text-sm text-slate-400">
          下の候補から1曲目を選んで歌い始めましょう！
        </div>
      )}

      <div className="grid grid-cols-4 gap-1.5 bg-slate-900 p-1 rounded-xl mb-4">
        {[
          { id: 'flow', label: '流れ', icon: Sparkles },
          { id: 'rest', label: '喉休め', icon: Coffee },
          { id: 'hype', label: '盛上げ', icon: Flame },
          { id: 'nostalgia', label: '久々', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setMode(tab.id as any)}
              className={`flex flex-col items-center py-2 rounded-lg text-xs font-medium transition ${
                mode === tab.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="w-4 h-4 mb-1" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="space-y-2.5 mb-6">
        {recommendations.map((song) => (
          <div
            key={song.id}
            className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between"
          >
            <div className="min-w-0 pr-2">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-[11px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800/60">
                  {song.reason}
                </span>
                {song.defaultKey !== 0 && (
                  <span className="text-[11px] text-slate-400">
                    キー: {song.defaultKey > 0 ? `+${song.defaultKey}` : song.defaultKey}
                  </span>
                )}
              </div>
              <div className="font-bold text-base truncate">{song.title}</div>
              <div className="text-xs text-slate-400 truncate">{song.artist}</div>
            </div>

            <button
              onClick={() => singSong(song)}
              className="shrink-0 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1 transition"
            >
              <Music className="w-3.5 h-3.5" /> 歌う
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={handleQuickAdd}
        className="bg-slate-900/80 p-3 rounded-xl border border-slate-800 flex gap-2"
      >
        <input
          type="text"
          placeholder="新規曲名"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          className="w-1/2 px-2.5 py-2 bg-slate-800 rounded-lg text-xs outline-none"
        />
        <input
          type="text"
          placeholder="歌手名"
          value={newArtist}
          onChange={(e) => setNewArtist(e.target.value)}
          className="w-1/3 px-2.5 py-2 bg-slate-800 rounded-lg text-xs outline-none"
        />
        <button
          type="submit"
          className="w-1/6 bg-slate-700 hover:bg-slate-600 rounded-lg flex items-center justify-center"
        >
          <Plus className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
