import React, { useState, useEffect } from 'react';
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
  SlidersHorizontal,
  Flame,
  Mic2,
  RefreshCw,
} from 'lucide-react';

export type Song = {
  id: number;
  title: string;
  artist: string;
  defaultKey: number;
  memo?: string | null;
  energyLevel: number;
  vocalRangeLevel: number;
  familiarity: 'major' | 'niche';
  genre: string;
  isWarmup: boolean;
  reason?: string;
};

type SearchResult = {
  trackId: number;
  title: string;
  artist: string;
  album?: string;
  artworkUrl?: string;
  genre?: string;
  rawGenre?: string;
  alreadyRegistered?: boolean;
  canUpdateGenre?: boolean;
};

type Props = {
  songs: Song[];
  onRefreshSongs: () => Promise<void>;
  onSingSong?: (song: Song) => Promise<void>;
  onClose: () => void;
};

const GENRES = [
  { id: 'jpop', label: 'J-POP' },
  { id: 'anime', label: 'アニソン' },
  { id: 'vocaloid', label: 'ボカロ' },
  { id: 'rock', label: 'ロック' },
  { id: 'other', label: 'その他' },
];

export function SongManager({ songs, onRefreshSongs, onSingSong, onClose }: Props) {
  const [tab, setTab] = useState<'list' | 'search'>('list');
  const [filterText, setFilterText] = useState('');
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [editingSongId, setEditingSongId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Set<number>>(new Set());
  const [importingIds, setImportingIds] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const timer = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(timer);
  }, [confirmDeleteId]);

  useEffect(() => {
    if (!confirmBulkDelete) return;
    const timer = setTimeout(() => setConfirmBulkDelete(false), 3000);
    return () => clearTimeout(timer);
  }, [confirmBulkDelete]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/import/search?term=${encodeURIComponent(query.trim())}`);
      if (!res.ok) throw new Error('検索リクエストに失敗しました');
      const data = await res.json();
      setResults(data.results || []);
    } catch (err: any) {
      setSearchError(err.message || '検索中にエラーが発生しました');
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async (item: SearchResult) => {
    if (importingIds.has(item.trackId)) return;
    setImportingIds((prev) => new Set(prev).add(item.trackId));
    try {
      const res = await fetch('/api/import/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: [
            {
              title: item.title,
              artist: item.artist,
              genre: item.genre || 'jpop',
            },
          ],
        }),
      });
      if (!res.ok) throw new Error('登録・更新に失敗しました');
      setAddedIds((prev) => new Set(prev).add(item.trackId));
      await onRefreshSongs();
    } catch (err: any) {
      setSearchError(err.message || '登録中にエラーが発生しました');
    } finally {
      setImportingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.trackId);
        return next;
      });
    }
  };

  const patchSong = async (songId: number, patch: Partial<Song>) => {
    const res = await fetch(`/api/songs/${songId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await onRefreshSongs();
    }
  };

  const handleDeleteClick = async (id: number) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
    const res = await fetch(`/api/songs/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await onRefreshSongs();
    }
  };

  const filteredSongs = songs.filter((s) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return s.title.toLowerCase().includes(q) || s.artist.toLowerCase().includes(q);
  });

  const toggleSelect = (id: number) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setConfirmBulkDelete(false);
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
    if (!confirmBulkDelete) {
      setConfirmBulkDelete(true);
      return;
    }
    setConfirmBulkDelete(false);
    setDeletingBulk(true);
    try {
      const res = await fetch('/api/songs/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      if (res.ok) {
        setSelectedIds(new Set());
        setSelectMode(false);
        await onRefreshSongs();
      }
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
                setConfirmBulkDelete(false);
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
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition disabled:opacity-40 ${
                  confirmBulkDelete
                    ? 'bg-rose-600 text-white animate-pulse'
                    : 'bg-rose-950/80 border border-rose-700 text-rose-300 hover:bg-rose-900'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingBulk
                  ? '削除中...'
                  : confirmBulkDelete
                  ? `本当に${selectedIds.size}曲削除する`
                  : `${selectedIds.size}曲を削除`}
              </button>
            </div>
          )}

          <div className="space-y-2">
            {filteredSongs.map((song) => {
              const isSelected = selectedIds.has(song.id);
              const isEditing = editingSongId === song.id;
              const isConfirmingDelete = confirmDeleteId === song.id;

              return (
                <div
                  key={song.id}
                  onClick={selectMode ? () => toggleSelect(song.id) : undefined}
                  className={`bg-slate-900 border rounded-xl p-3 transition ${
                    selectMode ? 'cursor-pointer' : ''
                  } ${
                    isSelected
                      ? 'border-rose-500 bg-rose-950/20'
                      : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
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
                        <div className="flex flex-wrap gap-1 mt-1">
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                            {GENRES.find((g) => g.id === song.genre)?.label || song.genre}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                            盛上:{song.energyLevel}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-rose-300">
                            音域:{song.vocalRangeLevel}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                            {song.familiarity === 'major' ? '定番' : '趣味'}
                          </span>
                          {song.isWarmup && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-800">
                              声出し鉄板
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {!selectMode && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() =>
                            setEditingSongId(isEditing ? null : song.id)
                          }
                          title="楽曲パラメータ編集"
                          className={`p-1.5 rounded-lg border transition ${
                            isEditing
                              ? 'bg-indigo-600 border-indigo-500 text-white'
                              : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                          }`}
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                        </button>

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
                          onClick={() => handleDeleteClick(song.id)}
                          title={isConfirmingDelete ? 'もう一度押すと削除します' : '削除'}
                          className={`rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                            isConfirmingDelete
                              ? 'px-2 py-1.5 bg-rose-600 text-white'
                              : 'p-1.5 text-slate-500 hover:text-rose-400'
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                          {isConfirmingDelete && <span>削除確定</span>}
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing && !selectMode && (
                    <div className="mt-3 pt-3 border-t border-slate-800 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">標準キー</span>
                        <div className="flex items-center bg-slate-800 rounded-lg px-1">
                          <button
                            onClick={() =>
                              patchSong(song.id, {
                                defaultKey: Math.max(-6, song.defaultKey - 1),
                              })
                            }
                            className="px-2 py-1 text-slate-300 hover:text-white"
                          >
                            -
                          </button>
                          <span className="font-mono w-8 text-center">
                            {song.defaultKey > 0 ? `+${song.defaultKey}` : song.defaultKey}
                          </span>
                          <button
                            onClick={() =>
                              patchSong(song.id, {
                                defaultKey: Math.min(6, song.defaultKey + 1),
                              })
                            }
                            className="px-2 py-1 text-slate-300 hover:text-white"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Flame className="w-3.5 h-3.5 text-amber-400" /> 盛り上がり度
                        </span>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((lv) => (
                            <button
                              key={lv}
                              onClick={() => patchSong(song.id, { energyLevel: lv })}
                              className={`w-6 h-6 rounded font-bold ${
                                song.energyLevel === lv
                                  ? 'bg-amber-500 text-slate-950'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {lv}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400 flex items-center gap-1">
                          <Mic2 className="w-3.5 h-3.5 text-rose-400" /> 音域のキツさ
                        </span>
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map((lv) => (
                            <button
                              key={lv}
                              onClick={() => patchSong(song.id, { vocalRangeLevel: lv })}
                              className={`w-6 h-6 rounded font-bold ${
                                song.vocalRangeLevel === lv
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {lv}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">場のウケ・知名度</span>
                        <div className="flex gap-1">
                          {[
                            { id: 'major', label: '定番 (Major)' },
                            { id: 'niche', label: '趣味・特化 (Niche)' },
                          ].map((opt) => (
                            <button
                              key={opt.id}
                              onClick={() =>
                                patchSong(song.id, { familiarity: opt.id as any })
                              }
                              className={`px-2 py-1 rounded ${
                                song.familiarity === opt.id
                                  ? 'bg-sky-600 text-white font-bold'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">ジャンル</span>
                        <div className="flex flex-wrap gap-1 justify-end">
                          {GENRES.map((g) => (
                            <button
                              key={g.id}
                              onClick={() => patchSong(song.id, { genre: g.id })}
                              className={`px-2 py-1 rounded ${
                                song.genre === g.id
                                  ? 'bg-indigo-600 text-white font-bold'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {g.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span className="text-slate-400">1〜2曲目適性</span>
                        <button
                          onClick={() =>
                            patchSong(song.id, { isWarmup: !song.isWarmup })
                          }
                          className={`px-2.5 py-1 rounded font-bold ${
                            song.isWarmup
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          {song.isWarmup ? 'ON（声出し鉄板曲）' : 'OFF'}
                        </button>
                      </div>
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

          {searchError && (
            <div className="mb-3 p-3 rounded-xl bg-rose-950/60 border border-rose-800 text-xs text-rose-300">
              {searchError}
            </div>
          )}

          {!loading && results.length === 0 && query.trim() !== '' && !searchError && (
            <div className="text-center py-8 text-xs text-slate-500">
              検索ボタンを押すとiTunesカタログから楽曲を取得します
            </div>
          )}

          <div className="space-y-2">
            {results.map((item) => {
              const justProcessed = addedIds.has(item.trackId);
              const canUpdate = !justProcessed && Boolean(item.canUpdateGenre);
              const isCompleted = justProcessed || (Boolean(item.alreadyRegistered) && !canUpdate);
              const isImporting = importingIds.has(item.trackId);

              return (
                <div
                  key={item.trackId}
                  className="bg-slate-900 border border-slate-800 rounded-xl p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{item.title}</div>
                    <div className="text-xs text-slate-400 truncate">{item.artist}</div>
                    <div className="flex items-center gap-1.5 mt-1">
                      {item.genre && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-950/80 border border-indigo-800/60 text-indigo-300 shrink-0">
                          {GENRES.find((g) => g.id === item.genre)?.label || item.genre}
                        </span>
                      )}
                      {item.album && (
                        <span className="text-[10px] text-slate-500 truncate">{item.album}</span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => handleImport(item)}
                    disabled={isCompleted || isImporting}
                    className={`shrink-0 px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition ${
                      isCompleted
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                        : canUpdate
                        ? 'bg-amber-600 hover:bg-amber-500 text-white'
                        : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    }`}
                  >
                    {isImporting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : isCompleted ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> 登録済
                      </>
                    ) : canUpdate ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" /> ジャンル更新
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