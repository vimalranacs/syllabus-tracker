import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { ClipboardList, Clock, History, Play, Trophy, Target, Layers } from 'lucide-react';
import { listMocks, formatMinutes } from '../mocks/registry';
import { listMockAttempts, clearMockAttempts } from '../mocks/mockService';
import { useStudyStore } from '../store/studyStore';
import { getActiveStudentId } from '../services/authService';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { EmptyState } from '../components/ui/EmptyState';
import { draftAnsweredCount, listDrafts, type MockDraft } from '../utils/mockDrafts';
import { formatDuration } from '../mocks/registry';
import type { MockAttempt, MockMeta } from '../mocks/types';

export default function MocksPage() {
  const navigate = useNavigate();
  const { user } = useStudyStore();
  const uid = user?.uid || getActiveStudentId();
  const [attempts, setAttempts] = useState<MockAttempt[]>([]);
  const [drafts, setDrafts] = useState<Map<string, MockDraft>>(new Map());
  const [mocks, setMocks] = useState<MockMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, available] = await Promise.all([listMockAttempts(uid), listMocks()]);
        if (!cancelled) {
          setAttempts(list);
          setMocks(available);
          setDrafts(listDrafts(uid));
        }
      } catch (error) {
        console.error('Failed to load mock tests', error);
        if (!cancelled) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const attemptsByMock = useMemo(() => {
    const map = new Map<string, MockAttempt[]>();
    for (const a of attempts) {
      const arr = map.get(a.mockId) || [];
      arr.push(a);
      map.set(a.mockId, arr);
    }
    return map;
  }, [attempts]);

  const grouped = useMemo(() => {
    const map = new Map<string, MockMeta[]>();
    for (const m of mocks) {
      const arr = map.get(m.category) || [];
      arr.push(m);
      map.set(m.category, arr);
    }
    return [...map.entries()];
  }, [mocks]);

  const bestOverall = useMemo(
    () => attempts.reduce((best, a) => (a.percentage > best ? a.percentage : best), 0),
    [attempts]
  );

  const handleResetMock = async (mockId: string, title: string) => {
    if (!window.confirm(`Reset "${title}"? All its attempts will be deleted. You can then give it fresh.`)) return;
    try {
      await clearMockAttempts(uid, mockId);
      setAttempts(await listMockAttempts(uid));
      toast.success(`"${title}" reset — ready to attempt fresh`);
    } catch {
      toast.error('Failed to reset mock');
    }
  };

  return (
    <div className="stagger space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-zinc-900 tracking-tight">Mock Tests</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Choose Serious (exam-like) or Practice (pausable) before you begin
          </p>
        </div>
        <button
          onClick={() => navigate('/mock-history')}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 bg-white text-zinc-600 transition-colors hover:border-pink-200 hover:text-pink-600"
        >
          <History className="w-3.5 h-3.5" />
          <span>Mock History</span>
        </button>
      </div>

      {/* Quick stats */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-pink-100 bg-pink-50/60 p-3.5">
          <Layers className="mb-1.5 h-3.5 w-3.5 text-pink-500" />
          <div className="text-lg font-extrabold tabular-nums text-zinc-900">
            <AnimatedNumber value={mocks.length} />
          </div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
            Available tests
          </div>
        </div>
        <div className="rounded-2xl border border-blue-100 bg-blue-50/60 p-3.5">
          <Target className="mb-1.5 h-3.5 w-3.5 text-blue-600" />
          <div className="text-lg font-extrabold tabular-nums text-zinc-900">
            <AnimatedNumber value={attempts.length} />
          </div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
            Attempts logged
          </div>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-3.5">
          <Trophy className="mb-1.5 h-3.5 w-3.5 text-emerald-600" />
          <div className="text-lg font-extrabold tabular-nums text-zinc-900">
            <AnimatedNumber value={bestOverall} />%
          </div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
            Best score
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-xs text-zinc-400">Loading available mocks…</div>
      ) : loadError ? (
        <EmptyState
          icon={ClipboardList}
          title="Could not load mock tests"
          description="Check your connection and refresh the page to try again."
        />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No mock tests available yet"
          description="New practice sets will appear here as soon as they are published."
        />
      ) : (
        grouped.map(([category, items]) => (
          <div key={category} className="space-y-3">
            <h2 className="text-xs font-bold text-zinc-500 uppercase tracking-wider">{category}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {items.map(m => {
                const mockAttempts = attemptsByMock.get(m.mockId) || [];
                const best = mockAttempts.reduce<number | null>(
                  (acc, a) => (acc === null || a.percentage > acc ? a.percentage : acc),
                  null
                );
                return (
                  <div
                    key={m.mockId}
                    className="hover-lift bg-white rounded-2xl p-5 border border-zinc-200/80 shadow-xs flex flex-col gap-3 hover:border-pink-200"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900">{m.title}</h3>
                      {m.description && (
                        <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                          {m.description}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-zinc-500">
                      <span className="flex items-center gap-1">
                        <ClipboardList className="w-3.5 h-3.5" />
                        {m.questionCount} Questions
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {formatMinutes(m.totalSeconds)}
                      </span>
                    </div>
                    {drafts.get(m.mockId) && (
                      <div className="text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-100 rounded-lg px-2.5 py-1.5">
                        Practice in progress · {draftAnsweredCount(drafts.get(m.mockId)!)} answered ·{' '}
                        {formatDuration(drafts.get(m.mockId)!.remainingSeconds)} left
                      </div>
                    )}
                    {mockAttempts.length > 0 && (
                      <div className="text-[11px] text-zinc-500 bg-zinc-50 border border-zinc-100 rounded-lg px-2.5 py-1.5">
                        {mockAttempts.length} attempt{mockAttempts.length !== 1 ? 's' : ''}
                        {best !== null && (
                          <span className="font-semibold text-zinc-800"> · best {best}%</span>
                        )}
                      </div>
                    )}
                    <button
                      onClick={() => navigate('/mocks/' + m.mockId)}
                      className="mt-auto flex items-center justify-center gap-2 px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-semibold transition-all hover:shadow-md active:scale-[0.99]"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>
                        {drafts.get(m.mockId)
                          ? 'Resume Practice'
                          : mockAttempts.length > 0
                            ? 'Attempt Again'
                            : 'Start Mock'}
                      </span>
                    </button>
                    {mockAttempts.length > 0 && (
                      <button
                        onClick={() => handleResetMock(m.mockId, m.title)}
                        className="text-[11px] text-zinc-400 hover:text-red-600 font-medium transition-colors"
                      >
                        Reset — clear {mockAttempts.length} attempt{mockAttempts.length !== 1 ? 's' : ''} & start fresh
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
