import React, { useState } from 'react';
import {
  Search,
  Plus,
  Trash2,
  Check,
  X,
  Music,
  Loader2,
  CheckSquare,
  Square,
} from 'lucide-react';

export type Song = {
  id: number;
  title: string;
  artist: string;
  defaultKey: number;
  memo?: string | null;
  reason?: string;
};

type SearchResult = {
  trackId: number;
  title: string;
  artist: string;
  album: string;
  artwork?: string;
};

type Props = {
  songs: Song[];
  onRefreshSongs: () => Promise<void>;
  onSingSong?: (song: Song) => Promise<void>;
  onClose: () => void;
};

export function SongManager({ songs, onRefreshSongs, onSingSong, onClose }: Props) {
  const [tab, setTab] = useState<'list' | 'search'>('list');
  const [filterText, setFilterText] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [deletingBulk, setDeletingBulk] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [addedIds, setAddedIds] = useState<Set<number>>(new Set());

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/import/search?q=${encodeURIComponent(query)}`);
      const data = await res.json();
      setResults(data.results || []);
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async (item: SearchResult) => {
    const res = await fetch('/api/import/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        songs: [{ title: item.title, artist: item.artist }],
      }),
    });
    if (res.ok) {
      setAddedIds((prev) => new Set(prev).add(item.trackId));
      await onRefreshSongs();
    }
  };

  const handleUpdateKey = async (song: Song, delta: number) => {
    const nextKey = Math.max(-6, Math.min(6, song.defaultKey + delta));
    await fetch(`/api/songs/${song.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ defaultKey: nextKey }),
    });
    await onRefreshSongs();
  };

  const handleDelete = async (id: number) => {
    await fetch(`/api/songs/${id}`, { method: 'DELETE' });
    await onRefreshSongs();
  };

  const filteredSongs = songs.filter((s) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q);
  });

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    const allFilteredSelected =
      filteredSongs.length > 0 && filteredSongs.every((s) => selectedIds.has(s.id));

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredSongs.forEach((s) => next.delete(s.id));
      } else {
        filteredSongs.forEach((s) => next.add(s.id));
      }
      return next;
    });
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`選択した ${selectedIds.size} 曲を削除しますか？（歌唱履歴も削除されます）`)) {
      return;
    }
    setDeletingBulk(true);
    try {
      await fetch('/api/songs/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      setSelectedIds(new Set());
      setSelectMode(false);
      await onRefreshSongs();
    } finally {
      setDeletingBulk(false);
    }
  };

  return (
    <div className="bg-slate-950 text-slate-100 min-h-screen p-4 max-w-md mx-auto pb-24">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-bold flex items-center gap-2 text-indigo-400">
          <Music className="w-5 h-5" /> 楽曲データベース管理
        </h2>
        <button
          onClick={onClose}
          className="p-2 bg-slate-900 hover:bg-slate-800 rounded-full text-slate-400"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 bg-slate-900 p-1 rounded-xl mb-4">
        <button
          onClick={() => setTab('list')}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            tab === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-400'
          }`}
        >
          登録済み一覧 ({songs.length})
        </button>
        <button
          onClick={() => setTab('search')}
          className={`py-2 rounded-lg text-xs font-bold transition ${
            tab === 'search' ? 'bg-indigo-600 text-white' : 'text-slate-400'
          }`}
        >
          オンライン検索追加
        </button>
      </div>

      {tab === 'list' && (
        <div className="space-y-3">
          {/* 絞り込み検索＆複数選択モード切替 */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="曲名・アーティストで絞り込み..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-xs outline-none focus:border-indigo-500"
              />
            </div>
            <button
              onClick={() => {
                setSelectMode(!selectMode);
                setSelectedIds(new Set());
              }}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
                selectMode
                  ? 'bg-rose-950/60 border-rose-700 text-rose-300'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {selectMode ? 'キャンセル' : '一括選択'}
            </button>
          </div>

          {/* 選択モード時の全選択＆一括削除バー */}
          {selectMode && (
            <div className="bg-slate-900 border border-rose-500/40 rounded-xl p-2.5 flex items-center justify-between">
              <button
                onClick={toggleSelectAllFiltered}
                className="text-xs text-slate-300 flex items-center gap-1.5 hover:text-white"
              >
                <CheckSquare className="w-4 h-4 text-indigo-400" />
                表示中({filteredSongs.length}曲)を全選択/解除
              </button>
              <button
                onClick={handleBulkDelete}
                disabled={selectedIds.size === 0 || deletingBulk}
                className="bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingBulk ? '削除中...' : `${selectedIds.size}曲を削除`}
              </button>
            </div>
          )}

          {/* 楽曲リスト */}
          <div className="space-y-2">
            {filteredSongs.map((song) => {
              const isSelected = selectedIds.has(song.id);
              return (
                <div
                  key={song.id}
                  onClick={selectMode ? () => toggleSelect(song.id) : undefined}
                  className={`bg-slate-900 border rounded-xl p-3 flex items-center justify-between transition ${
                    selectMode ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'border-rose-500 bg-rose-950/20'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    {selectMode && (
                      <div className="text-rose-400 shrink-0">
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-600" />
                        )}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-sm truncate">{song.title}</div>
                      <div className="text-xs text-slate-400 truncate">{song.artist}</div>
                    </div>
                  </div>

                  {!selectMode && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="flex items-center bg-slate-800 rounded-lg px-1">
                        <button
                          onClick={() => handleUpdateKey(song, -1)}
                          className="px-1.5 py-1 text-xs text-slate-300 hover:text-white"
                        >
                          -
                        </button>
                        <span className="text-xs font-mono w-7 text-center">
                          {song.defaultKey > 0 ? `+${song.defaultKey}` : song.defaultKey}
                        </span>
                        <button
                          onClick={() => handleUpdateKey(song, 1)}
                          className="px-1.5 py-1 text-xs text-slate-300 hover:text-white"
                        >
                          +
                        </button>
                      </div>

                      {onSingSong && (
                        <button
                          onClick={async () => {
                            await onSingSong(song);
                            onClose();
                          }}
                          className="px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-xs font-bold"
                        >
                          歌う
                        </button>
                      )}

                      <button
                        onClick={() => handleDelete(song.id)}
                        className="p-1.5 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'search' && (
        <div>
          <form onSubmit={handleSearch} className="flex gap-2 mb-4">
            <input
              type="text"
              placeholder="アーティスト名や曲名で検索..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 px-3 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-sm outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-bold text-sm flex items-center justify-center"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            </button>
          </form>

          <div className="space-y-2">
            {results.map((item) => {
              const isAdded = addedIds.has(item.trackId);
              return (
                <div
                  key={item.trackId}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{item.title}</div>
                    <div className="text-xs text-slate-400 truncate">{item.artist}</div>
                    <div className="text-[10px] text-slate-500 truncate">{item.album}</div>
                  </div>
                  <button
                    onClick={() => handleImport(item)}
                    disabled={isAdded}
                    className={`shrink-0 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                      isAdded
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> 追加済
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" /> 追加
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
