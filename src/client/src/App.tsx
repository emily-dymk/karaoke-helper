import React, { useState, useEffect, useMemo } from 'react';
import {
  Mic,
  Music,
  Star,
  Plus,
  Minus,
  Sparkles,
  Coffee,
  Flame,
  History,
  ListMusic,
  CheckCircle2,
} from 'lucide-react';
import { SongManager, Song } from './components/SongManager';
import { HistoryView } from './components/HistoryView';

type ExtendedSong = Song & {
  suggestedKey?: number;
  keySuggestionReason?: string | null;
};

type LogEntry = {
  id: number;
  song: ExtendedSong;
  easeScore: number;
  throatLoad: 'low' | 'medium' | 'high';
  satisfaction: number;
  keyUsed: number;
  keyFit: 'low' | 'just' | 'high';
};

export default function App() {
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [recommendations, setRecommendations] = useState<ExtendedSong[]>([]);
  // 注: recommendations はサーバーが返した順序を保持するだけで、表示用は displayRecommendations を使う
  const [mode, setMode] = useState<'flow' | 'rest' | 'hype' | 'nostalgia'>('flow');
  const [songs, setSongs] = useState<ExtendedSong[]>([]);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [showManager, setShowManager] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [keySavedToast, setKeySavedToast] = useState(false);

  const fetchSongs = async () => {
    const res = await fetch('/api/songs');
    setSongs(await res.json());
  };

  const fetchRecommendations = async (
    sid: number,
    currentMode: string,
    isCancelled: () => boolean
  ) => {
    const res = await fetch(`/api/recommend?sessionId=${sid}&mode=${currentMode}`);
    const data = await res.json();
    // モード切替や連続操作で古いレスポンスが後着しても上書きしない
    if (isCancelled()) return;
    setRecommendations(data.recommendations || []);
  };

  // 推薦の並び順は「曲を歌った時」「モード切替時」「セッション開始時」だけ再取得する。
  // （songs を依存に含めると、星評価などの更新のたびにランダム要素込みで並びが入れ替わる）
  useEffect(() => {
    fetchSongs();
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    fetchRecommendations(sessionId, mode, () => cancelled).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessionId, mode, logs.length]);

  // 並び順は固定のまま、最新の曲情報（推奨キー等）だけを表示時に反映する
  const displayRecommendations = useMemo<ExtendedSong[]>(
    () =>
      recommendations.map((rec) => {
        const matched = songs.find((s) => s.id === rec.id);
        return matched ? { ...rec, ...matched } : rec;
      }),
    [recommendations, songs]
  );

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

  const singSong = async (song: ExtendedSong) => {
    if (!sessionId) return;
    const initialKey = song.suggestedKey !== undefined ? song.suggestedKey : song.defaultKey;

    const res = await fetch(`/api/sessions/${sessionId}/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        songId: song.id,
        keyUsed: initialKey,
        keyFit: 'just',
        satisfaction: 2,
      }),
    });
    const created = await res.json();
    setLogs((prev) => [
      ...prev,
      {
        id: created.id,
        song,
        easeScore: 3,
        throatLoad: 'medium',
        satisfaction: 2,
        keyUsed: initialKey,
        keyFit: 'just',
      },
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
        satisfaction: updated.satisfaction,
        keyUsed: updated.keyUsed,
        keyFit: updated.keyFit,
      }),
    });
    await fetchSongs();
  };

  const applyKeyToDefault = async (songId: number, newDefaultKey: number) => {
    await fetch(`/api/songs/${songId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultKey: newDefaultKey }),
    });
    await fetchSongs();
    setKeySavedToast(true);
    setTimeout(() => setKeySavedToast(false), 2000);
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
              onClick={() => startSession('free')}
              className="w-full py-4 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold text-lg shadow-lg transition"
            >
              自由選曲で開始する（ヒトカラ・友人）
            </button>
            <button
              onClick={() => startSession('standard')}
              className="w-full py-4 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-lg border border-slate-700 transition"
            >
              定番重視で開始する（家族・場合わせ）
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
        <div className="bg-slate-900 border border-indigo-500/40 rounded-2xl p-4 mb-6 shadow-md space-y-3">
          <div>
            <div className="text-xs text-indigo-400 font-semibold mb-0.5">
              直前の曲（タップで記録更新）
            </div>
            <div className="font-bold text-lg truncate">{lastLog.song.title}</div>
            <div className="text-xs text-slate-400">{lastLog.song.artist}</div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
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
            <span className="text-xs text-slate-400">手応え</span>
            <div className="flex gap-1.5">
              {[
                { val: 1, label: 'イマイチ' },
                { val: 2, label: 'まあまあ' },
                { val: 3, label: '最高！' },
              ].map((item) => (
                <button
                  key={item.val}
                  onClick={() => updateLastLog({ satisfaction: item.val })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                    lastLog.satisfaction === item.val
                      ? item.val === 3
                        ? 'bg-amber-500 text-slate-950 font-bold'
                        : 'bg-indigo-600 text-white'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {item.label}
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

          <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
            <span className="text-xs text-slate-400">使用キー</span>
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-800 rounded-lg border border-slate-700">
                <button
                  onClick={() =>
                    updateLastLog({ keyUsed: Math.max(-6, lastLog.keyUsed - 1) })
                  }
                  className="p-1.5 hover:text-indigo-400"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-9 text-center font-mono text-xs font-bold">
                  {lastLog.keyUsed > 0 ? `+${lastLog.keyUsed}` : lastLog.keyUsed}
                </span>
                <button
                  onClick={() =>
                    updateLastLog({ keyUsed: Math.min(6, lastLog.keyUsed + 1) })
                  }
                  className="p-1.5 hover:text-indigo-400"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                onClick={() => applyKeyToDefault(lastLog.song.id, lastLog.keyUsed)}
                className="text-[11px] bg-slate-800 hover:bg-slate-700 text-indigo-300 px-2 py-1.5 rounded-lg border border-slate-700 flex items-center gap-1"
              >
                {keySavedToast ? (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" /> 保存済
                  </>
                ) : (
                  '標準に保存'
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">キー感触</span>
            <div className="flex gap-1.5">
              {[
                { id: 'low', label: '低すぎた' },
                { id: 'just', label: 'ちょうど' },
                { id: 'high', label: '高すぎた' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => updateLastLog({ keyFit: item.id as any })}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                    lastLog.keyFit === item.id
                      ? item.id === 'high'
                        ? 'bg-rose-600 text-white'
                        : item.id === 'low'
                        ? 'bg-sky-600 text-white'
                        : 'bg-emerald-600 text-white'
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
        {displayRecommendations.map((song) => {
          const displayKey =
            song.suggestedKey !== undefined ? song.suggestedKey : song.defaultKey;
          return (
            <div
              key={song.id}
              className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between"
            >
              <div className="min-w-0 pr-2">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  <span className="text-[11px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800/60">
                    {song.reason}
                  </span>
                  <span className="text-[10px] bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded">
                    盛上:{song.energyLevel} / 音域:{song.vocalRangeLevel}
                  </span>
                  {displayKey !== 0 && (
                    <span className="text-[11px] bg-indigo-950 text-indigo-300 px-2 py-0.5 rounded border border-indigo-800/60 font-mono">
                      推奨キー: {displayKey > 0 ? `+${displayKey}` : displayKey}
                    </span>
                  )}
                </div>
                <div className="font-bold text-base truncate">{song.title}</div>
                <div className="text-xs text-slate-400 truncate">{song.artist}</div>
                {song.keySuggestionReason && (
                  <div className="text-[11px] text-amber-400/90 mt-1">
                    💡 {song.keySuggestionReason}
                  </div>
                )}
              </div>

              <button
                onClick={() => singSong(song)}
                className="shrink-0 bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1 transition"
              >
                <Music className="w-3.5 h-3.5" /> 歌う
              </button>
            </div>
          );
        })}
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
