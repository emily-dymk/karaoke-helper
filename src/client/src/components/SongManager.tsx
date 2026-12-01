import React, { useState, useMemo } from 'react';
import {
  Search,
  Trash2,
  Download,
  Check,
  Plus,
  Minus,
  Music,
  Loader2,
  X,
  ListMusic,
} from 'lucide-react';

export type Song = {
  id: number;
  title: string;
  artist: string;
  defaultKey: number;
  memo?: string | null;
  reason?: string;
  avgEase?: number;
};

type SearchResultTrack = {
  trackId: number;
  title: string;
  artist: string;
  artworkUrl?: string;
  alreadyRegistered: boolean;
};

type Props = {
  songs: Song[];
  onRefreshSongs: () => Promise<void>;
  onSingSong?: (song: Song) => Promise<void>;
  onClose?: () => void;
};

export function SongManager({ songs, onRefreshSongs, onSingSong, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<'list' | 'import'>('list');

  // --- 一覧・検索タブ用の状態 ---
  const [filterQuery, setFilterQuery] = useState('');
  const [editingMemoId, setEditingMemoId] = useState<number | null>(null);
  const [memoInput, setMemoInput] = useState('');

  // --- オンライン検索タブ用の状態 ---
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultTrack[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isSearching, setIsSearching] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // 登録済みリストの絞り込み
  const filteredSongs = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return songs;
    return songs.filter(
      (s) => s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q)
    );
  }, [songs, filterQuery]);

  // 適正キーの更新 (-6 ~ +6)
  const handleKeyChange = async (song: Song, delta: number) => {
    const nextKey = Math.max(-6, Math.min(6, song.defaultKey + delta));
    if (nextKey === song.defaultKey) return;

    await fetch(`/api/songs/${song.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultKey: nextKey }),
    });
    await onRefreshSongs();
  };

  // メモの保存
  const handleSaveMemo = async (songId: number) => {
    await fetch(`/api/songs/${songId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ memo: memoInput }),
    });
    setEditingMemoId(null);
    await onRefreshSongs();
  };

  // 楽曲の削除
  const handleDelete = async (song: Song) => {
    if (!window.confirm(`「${song.title} / ${song.artist}」を削除しますか？`)) return;
    await fetch(`/api/songs/${song.id}`, { method: 'DELETE' });
    await onRefreshSongs();
  };

  // iTunes Search API 検索実行
  const handleOnlineSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchTerm.trim()) return;
    setIsSearching(true);
    setImportFeedback(null);
    setSelectedIds(new Set());

    try {
      const res = await fetch(`/api/import/search?term=${encodeURIComponent(searchTerm)}`);
      const data = await res.json();
      setSearchResults(data.results || []);
    } finally {
      setIsSearching(false);
    }
  };

  // チェックボックス切り替え
  const toggleSelect = (track: SearchResultTrack) => {
    if (track.alreadyRegistered) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(track.trackId)) next.delete(track.trackId);
      else next.add(track.trackId);
      return next;
    });
  };

  // 選択した曲を一括インポート
  const handleBulkImport = async () => {
    const targets = searchResults.filter((t) => selectedIds.has(t.trackId));
    if (targets.length === 0) return;

    setIsImporting(true);
    try {
      const res = await fetch('/api/import/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: targets.map((t) => ({ title: t.title, artist: t.artist })),
        }),
      });
      const result = await res.json();
      setImportFeedback(result.message);
      setSelectedIds(new Set());

      // 一覧を再取得し、検索結果の「登録済」状態も更新
      await onRefreshSongs();
      setSearchResults((prev) =>
        prev.map((item) =>
          targets.some((t) => t.trackId === item.trackId)
            ? { ...item, alreadyRegistered: true }
            : item
        )
      );
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="bg-slate-950 text-slate-100 min-h-screen p-4 max-w-md mx-auto pb-24">
      {/* ヘッダー */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold flex items-center gap-2 text-indigo-400">
          <ListMusic className="w-5 h-5" /> 楽曲ライブラリ管理
        </h2>
        {onClose && (
          <button
            onClick={onClose}
            className="p-2 bg-slate-900 hover:bg-slate-800 rounded-full text-slate-400"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* モード切替タブ */}
      <div className="grid grid-cols-2 gap-1.5 bg-slate-900 p-1 rounded-xl mb-4 border border-slate-800">
        <button
          onClick={() => setActiveTab('list')}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            activeTab === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-400'
          }`}
        >
          登録済み ({songs.length}曲)
        </button>
        <button
          onClick={() => setActiveTab('import')}
          className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 transition ${
            activeTab === 'import' ? 'bg-indigo-600 text-white' : 'text-slate-400'
          }`}
        >
          <Download className="w-3.5 h-3.5" /> オンライン検索追加
        </button>
      </div>

      {/* === タブ1: 登録済み楽曲一覧・検索・編集・削除 === */}
      {activeTab === 'list' && (
        <div>
          <div className="relative mb-4">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="曲名・アーティスト名で絞り込み..."
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-sm outline-none focus:border-indigo-500"
            />
          </div>

          <div className="space-y-2.5">
            {filteredSongs.length === 0 ? (
              <p className="text-center text-sm text-slate-500 py-8">
                該当する楽曲がありません
              </p>
            ) : (
              filteredSongs.map((song) => (
                <div
                  key={song.id}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{song.title}</div>
                      <div className="text-xs text-slate-400 truncate">{song.artist}</div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {onSingSong && (
                        <button
                          onClick={async () => {
                            await onSingSong(song);
                            if (onClose) onClose();
                          }}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
                        >
                          <Music className="w-3 h-3" /> 歌う
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(song)}
                        className="p-1.5 text-slate-500 hover:text-rose-400 rounded-lg"
                        title="削除"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* 適正キー調整 ＆ メモ */}
                  <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">適正キー:</span>
                      <div className="flex items-center bg-slate-800 rounded-lg">
                        <button
                          onClick={() => handleKeyChange(song, -1)}
                          className="p-1.5 hover:text-indigo-400"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="w-8 text-center font-mono font-bold">
                          {song.defaultKey > 0 ? `+${song.defaultKey}` : song.defaultKey}
                        </span>
                        <button
                          onClick={() => handleKeyChange(song, 1)}
                          className="p-1.5 hover:text-indigo-400"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {editingMemoId === song.id ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={memoInput}
                          onChange={(e) => setMemoInput(e.target.value)}
                          placeholder="歌い出しメモ等"
                          className="w-28 px-2 py-1 bg-slate-800 rounded text-xs outline-none"
                        />
                        <button
                          onClick={() => handleSaveMemo(song.id)}
                          className="px-2 py-1 bg-indigo-600 rounded text-white"
                        >
                          保存
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingMemoId(song.id);
                          setMemoInput(song.memo || '');
                        }}
                        className="text-slate-400 hover:text-slate-200 truncate max-w-[140px]"
                      >
                        {song.memo ? `📝 ${song.memo}` : '+ メモ追加'}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* === タブ2: オンライン検索＆重複防止一括インポート === */}
      {activeTab === 'import' && (
        <div>
          <form onSubmit={handleOnlineSearch} className="flex gap-2 mb-4">
            <input
              type="text"
              placeholder="曲名やアーティスト名（例: 米津玄師）"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="flex-1 px-3 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-sm outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={isSearching}
              className="px-4 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold text-sm flex items-center justify-center disabled:opacity-50"
            >
              {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : '検索'}
            </button>
          </form>

          {importFeedback && (
            <div className="mb-4 p-3 bg-emerald-950/80 border border-emerald-700 text-emerald-300 rounded-xl text-xs">
              {importFeedback}
            </div>
          )}

          {/* 検索結果リスト */}
          <div className="space-y-2 mb-20">
            {searchResults.map((track) => {
              const isSelected = selectedIds.has(track.trackId);
              return (
                <div
                  key={track.trackId}
                  onClick={() => toggleSelect(track)}
                  className={`p-3 rounded-xl border flex items-center gap-3 transition ${
                    track.alreadyRegistered
                      ? 'bg-slate-900/40 border-slate-800/60 opacity-60 cursor-not-allowed'
                      : isSelected
                      ? 'bg-indigo-950/50 border-indigo-500 cursor-pointer'
                      : 'bg-slate-900 border-slate-800 hover:border-slate-700 cursor-pointer'
                  }`}
                >
                  {track.artworkUrl && (
                    <img
                      src={track.artworkUrl}
                      alt=""
                      className="w-10 h-10 rounded-lg object-cover shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-sm truncate">{track.title}</div>
                    <div className="text-xs text-slate-400 truncate">{track.artist}</div>
                  </div>

                  {track.alreadyRegistered ? (
                    <span className="shrink-0 text-[11px] bg-slate-800 text-slate-400 px-2 py-1 rounded-md">
                      登録済
                    </span>
                  ) : (
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                        isSelected
                          ? 'bg-indigo-600 border-indigo-500 text-white'
                          : 'border-slate-600'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* 画面下部固定の一括インポート実行ボタン */}
          {selectedIds.size > 0 && (
            <div className="fixed bottom-4 left-0 right-0 px-4 max-w-md mx-auto">
              <button
                onClick={handleBulkImport}
                disabled={isImporting}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl shadow-xl flex items-center justify-center gap-2 transition"
              >
                {isImporting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                選択した {selectedIds.size} 曲を一括登録する
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}