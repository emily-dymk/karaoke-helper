import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Star,
  Users,
  User,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
  History,
  Trash2,
} from 'lucide-react';

type HistoryLog = {
  id: number;
  orderIndex: number;
  keyUsed: number;
  keyFit?: 'low' | 'just' | 'high';
  easeScore: number;
  throatLoad: 'low' | 'medium' | 'high';
  satisfaction?: number;
  sangAt: string;
  songTitle: string;
  songArtist: string;
};

type SessionHistory = {
  id: number;
  startedAt: string;
  companionType: string;
  machine: string;
  logs: HistoryLog[];
};

type Props = {
  onClose: () => void;
};

export function HistoryView({ onClose }: Props) {
  const [history, setHistory] = useState<SessionHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  useEffect(() => {
    const fetchHistory = async () => {
      try {
        const res = await fetch('/api/sessions/history');
        const data = await res.json();
        const validSessions = (data.history || []).filter(
          (s: SessionHistory) => s.logs.length > 0
        );
        setHistory(validSessions);
        if (validSessions.length > 0) {
          setExpandedIds(new Set([validSessions[0].id]));
        }
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  // 削除確認状態を3秒で自動リセット
  useEffect(() => {
    if (confirmDeleteId === null) return;
    const timer = setTimeout(() => setConfirmDeleteId(null), 3000);
    return () => clearTimeout(timer);
  }, [confirmDeleteId]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: number) => {
    e.stopPropagation();
    if (confirmDeleteId !== sessionId) {
      setConfirmDeleteId(sessionId);
      return;
    }
    setConfirmDeleteId(null);
    const res = await fetch(`/api/sessions/${sessionId}`, { method: 'DELETE' });
    if (res.ok) {
      setHistory((prev) => prev.filter((s) => s.id !== sessionId));
    }
  };

  const formatDate = (isoStr: string) => {
    const d = new Date(isoStr);
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} (${weekdays[d.getDay()]}) ${String(
      d.getHours()
    ).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const loadLabel = (load: string) => {
    if (load === 'low') return { text: '負荷:軽', cls: 'text-emerald-400 bg-emerald-950/70' };
    if (load === 'high') return { text: '負荷:重', cls: 'text-rose-400 bg-rose-950/70' };
    return { text: '負荷:普', cls: 'text-slate-400 bg-slate-800' };
  };

  return (
    <div className="bg-slate-950 text-slate-100 min-h-screen p-4 max-w-md mx-auto pb-20">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-lg font-bold flex items-center gap-2 text-indigo-400">
          <History className="w-5 h-5" /> 過去のセトリ履歴
        </h2>
        <button
          onClick={onClose}
          className="p-2 bg-slate-900 hover:bg-slate-800 rounded-full text-slate-400"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : history.length === 0 ? (
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
          まだ歌唱履歴がありません。セッションを開始して曲を記録すると、ここに日付ごとのセトリが表示されます。
        </div>
      ) : (
        <div className="space-y-4">
          {history.map((session) => {
            const isExpanded = expandedIds.has(session.id);
            const isConfirmingDelete = confirmDeleteId === session.id;
            const avgEase =
              session.logs.reduce((acc, cur) => acc + cur.easeScore, 0) / session.logs.length;
            const isFreeMode =
              session.companionType === 'free' || session.companionType === 'solo';

            return (
              <div
                key={session.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden"
              >
                {/* セッションヘッダー */}
                <div
                  onClick={() => toggleExpand(session.id)}
                  className="w-full p-4 text-left flex items-center justify-between hover:bg-slate-800/40 transition cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-slate-100">
                      <Calendar className="w-4 h-4 text-indigo-400 shrink-0" />
                      <span className="truncate">{formatDate(session.startedAt)}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-400">
                      <span className="flex items-center gap-1">
                        {isFreeMode ? (
                          <User className="w-3.5 h-3.5" />
                        ) : (
                          <Users className="w-3.5 h-3.5" />
                        )}
                        {isFreeMode ? '自由選曲' : '定番重視'}
                      </span>
                      <span>計 {session.logs.length} 曲</span>
                      <span className="text-amber-400 flex items-center gap-0.5">
                        <Star className="w-3 h-3 fill-current" /> 平均 {avgEase.toFixed(1)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={(e) => handleDeleteSession(e, session.id)}
                      title={isConfirmingDelete ? 'もう一度押すと削除します' : '履歴を削除'}
                      className={`rounded-lg text-xs font-bold transition flex items-center gap-1 ${
                        isConfirmingDelete
                          ? 'px-2.5 py-1.5 bg-rose-600 text-white'
                          : 'p-1.5 text-slate-500 hover:text-rose-400'
                      }`}
                    >
                      <Trash2 className="w-4 h-4" />
                      {isConfirmingDelete && <span>削除確定</span>}
                    </button>

                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                </div>

                {/* セトリ詳細リスト */}
                {isExpanded && (
                  <div className="border-t border-slate-800 divide-y divide-slate-800/70 bg-slate-950/40">
                    {session.logs.map((log) => {
                      const badge = loadLabel(log.throatLoad);
                      return (
                        <div key={log.id} className="p-3.5 flex items-center gap-3">
                          <div className="w-6 h-6 rounded-full bg-indigo-950 border border-indigo-700/60 text-indigo-300 text-xs font-bold flex items-center justify-center shrink-0">
                            {log.orderIndex}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-sm truncate">{log.songTitle}</div>
                            <div className="text-xs text-slate-400 truncate">{log.songArtist}</div>
                          </div>

                          <div className="text-right shrink-0 space-y-1">
                            <div className="flex items-center justify-end gap-1.5">
                              {log.keyUsed !== 0 && (
                                <span className="text-[11px] font-mono bg-slate-800 text-slate-300 px-1.5 py-0.5 rounded">
                                  {log.keyUsed > 0 ? `+${log.keyUsed}` : log.keyUsed}
                                </span>
                              )}
                              <span className={`text-[10px] px-1.5 py-0.5 rounded ${badge.cls}`}>
                                {badge.text}
                              </span>
                            </div>
                            <div className="flex items-center justify-end gap-0.5 text-amber-400">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                  key={n}
                                  className={`w-3 h-3 ${
                                    log.easeScore >= n ? 'fill-current' : 'text-slate-700'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
