import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Book,
  Calendar,
  Clock,
  Globe,
  History,
  Microscope,
  Play,
  Search,
  TrendingUp,
  Filter,
  Flag,
} from 'lucide-react';
import { listMocks, formatMinutes } from '../mocks/registry';
import { listMockAttempts } from '../mocks/mockService';
import { useStudyStore } from '../store/studyStore';
import { getActiveStudentId } from '../services/authService';
import { formatRelativeTime } from '../utils/dates';
import { EmptyState } from '../components/ui/EmptyState';
import {
  SUBJECTS,
  subjectByKey,
  subjectBgClass,
  subjectBorderClass,
} from '../utils/subjects';
import type { Subject } from '../utils/subjects';
import type { MockAttempt, MockMeta } from '../mocks/types';

const SUBJECT_ICONS: Record<string, typeof BookOpen> = {
  'Indian Polity': BookOpen,
  History: Book,
  Geography: Globe,
  'Indian Economy': TrendingUp,
  'General Science': Microscope,
  'Current Affairs': Calendar,
};

type SortKey = 'unattempted_first' | 'recent_activity' | 'name_az' | 'most_attempted';

const SORT_OPTIONS: { id: SortKey; label: string }[] = [
  { id: 'unattempted_first', label: 'Not Attempted First' },
  { id: 'recent_activity', label: 'Recently Attempted' },
  { id: 'name_az', label: 'Name (A-Z)' },
  { id: 'most_attempted', label: 'Most Attempted' },
];

export default function MocksPage() {
  const navigate = useNavigate();
  const { user } = useStudyStore();
  const uid = user?.uid || getActiveStudentId();
  const [mocks, setMocks] = useState<MockMeta[]>([]);
  const [attempts, setAttempts] = useState<MockAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<'subjects' | 'subjectDetail'>('subjects');
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [search, setSearch] = useState('');

  const [confirmMockId, setConfirmMockId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('unattempted_first');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [list, available] = await Promise.all([
          listMockAttempts(uid),
          listMocks(),
        ]);
        if (!cancelled) {
          setAttempts(list);
          setMocks(available);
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

  // Latest attempt per mock
  const latestAttemptByMock = useMemo(() => {
    const map = new Map<string, MockAttempt>();
    for (const a of attempts) {
      const existing = map.get(a.mockId);
      if (!existing || new Date(a.timestamp) > new Date(existing.timestamp)) {
        map.set(a.mockId, a);
      }
    }
    return map;
  }, [attempts]);

  const attemptCountByMock = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of attempts) {
      map.set(a.mockId, (map.get(a.mockId) || 0) + 1);
    }
    return map;
  }, [attempts]);

  const searchLower = search.toLowerCase().trim();

  const visibleSubjects = useMemo(() => {
    return SUBJECTS.filter(s => {
      if (!searchLower) return true;
      return s.name.toLowerCase().includes(searchLower);
    });
  }, [searchLower]);

  const visibleMocksRaw = useMemo(() => {
    if (!selectedSubject) return [];
    return mocks.filter(m => (m.subject ?? m.category) === selectedSubject.key);
  }, [selectedSubject, mocks]);

  const visibleMocks = useMemo(() => {
    let list = visibleMocksRaw.filter(m => {
      if (!searchLower) return true;
      return m.title.toLowerCase().includes(searchLower);
    });

    // Sort
    list = [...list].sort((a, b) => {
      const aLast = latestAttemptByMock.get(a.mockId);
      const bLast = latestAttemptByMock.get(b.mockId);
      const aAttempted = !!aLast;
      const bAttempted = !!bLast;

      if (sortKey === 'unattempted_first') {
        // Unattempted mocks first (A-Z), then attempted (recent first)
        if (aAttempted && !bAttempted) return 1;
        if (!aAttempted && bAttempted) return -1;
        if (!aAttempted && !bAttempted) return a.title.localeCompare(b.title);
        return new Date(bLast!.timestamp).getTime() - new Date(aLast!.timestamp).getTime();
      }
      if (sortKey === 'recent_activity') {
        // Most recently attempted first; unattempted at the end (A-Z)
        if (aAttempted && bAttempted) {
          return new Date(bLast!.timestamp).getTime() - new Date(aLast!.timestamp).getTime();
        }
        if (aAttempted && !bAttempted) return -1;
        if (!aAttempted && bAttempted) return 1;
        return a.title.localeCompare(b.title);
      }
      if (sortKey === 'name_az') {
        return a.title.localeCompare(b.title);
      }
      if (sortKey === 'most_attempted') {
        return (attemptCountByMock.get(b.mockId) || 0) - (attemptCountByMock.get(a.mockId) || 0);
      }
      return 0;
    });

    return list;
  }, [visibleMocksRaw, sortKey, searchLower, latestAttemptByMock, attemptCountByMock]);

  const goToSubject = (subject: Subject) => {
    setSelectedSubject(subject);
    setView('subjectDetail');
    setSearch('');
  };

  const backToSubjects = () => {
    setSelectedSubject(null);
    setView('subjects');
    setSearch('');
  };

  const handleStartMock = (mockId: string) => {
    const last = latestAttemptByMock.get(mockId);
    if (last) {
      setConfirmMockId(mockId);
      return;
    }
    navigate(`/mocks/${mockId}`);
  };

  const confirmStart = () => {
    if (confirmMockId) {
      navigate(`/mocks/${confirmMockId}`);
      setConfirmMockId(null);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center text-xs text-zinc-400">
        Loading mock catalogue…
      </div>
    );
  }

  if (loadError) {
    return (
      <EmptyState
        icon={History}
        title="Could not load mock tests"
        description="Check your connection and refresh the page to try again."
      />
    );
  }

  const totalMocks = mocks.length;
  const totalAttempts = attempts.length;
  const bestOverall = attempts.reduce(
    (best, a) => (a.percentage > best ? a.percentage : best),
    0
  );

  // =====================================================================
  // VIEW: SUBJECT GRID (default landing)
  // =====================================================================
  if (view === 'subjects') {
    return (
      <div className="stagger space-y-6 max-w-4xl">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-zinc-900 tracking-tight">
              Mock Tests
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Choose a subject, then pick a mock. Results are saved per user.
            </p>
          </div>
          <button
            onClick={() => navigate('/mock-history')}
            className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 bg-white text-zinc-600 transition-colors hover:border-teal-200 hover:text-teal-700"
          >
            <History className="w-3.5 h-3.5" />
            <span>My History</span>
          </button>
        </div>

        {/* Quick stats */}
        <div className="grid grid-cols-3 gap-3">
          <div className={`${subjectBgClass(SUBJECTS[0])} ${subjectBorderClass(SUBJECTS[0])} rounded-2xl p-3.5`}>
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700">
              <BookOpen className="h-3.5 w-3.5" /> Available tests
            </div>
            <div className="text-lg font-extrabold tabular-nums text-zinc-900 mt-1">
              <span className="relative"> {totalMocks}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              <Clock className="h-3.5 w-3.5" /> Attempts logged
            </div>
            <div className="text-lg font-extrabold tabular-nums text-zinc-900 mt-1">
              {totalAttempts}
            </div>
          </div>
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              <Flag className="h-3.5 w-3.5" /> Best score
            </div>
            <div className="text-lg font-extrabold tabular-nums text-zinc-900 mt-1">
              {bestOverall}%
            </div>
          </div>
        </div>

        {/* Sort + Search row */}
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              placeholder="Search subjects…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 py-2.5 text-sm text-zinc-800 transition-colors focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100"
            />
          </div>
          <div className="relative min-w-[200px]">
            <Filter className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            <select
              value={sortKey}
              onChange={e => setSortKey(e.target.value as SortKey)}
              className="w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-8 py-2.5 text-xs text-zinc-600 transition-colors focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100 appearance-none"
            >
              {SORT_OPTIONS.map(o => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mt-5 mb-2">
          Subjects
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleSubjects.map(subject => {
            const subjectMocks = mocks.filter(
              m => (m.subject ?? m.category) === subject.key
            );
            const Icon = SUBJECT_ICONS[subject.key] || BookOpen;
            const lastAttempts = subjectMocks
              .map(m => latestAttemptByMock.get(m.mockId))
              .filter((a): a is MockAttempt => !!a);
            const bestInSubject = lastAttempts.reduce(
              (best, a) => (a.percentage > best ? a.percentage : best),
              0
            );
            return (
              <button
                key={subject.key}
                onClick={() => goToSubject(subject)}
                className={
                  'group flex items-center gap-3 rounded-2xl border p-4 text-left transition-all ' +
                  subjectBgClass(subject) +
                  ' ' +
                  subjectBorderClass(subject) +
                  ' hover:border-' +
                  subject.color +
                  '-200 hover:shadow-md active:scale-[0.99]'
                }
              >
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${subjectBgClass(subject)} text-${subject.color}-600`}>
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold text-zinc-900 group-hover:text-zinc-800">
                      {subject.name}
                    </span>
                    <span
                      className={
                        'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ' +
                        subjectBgClass(subject) +
                        ' text-' +
                        subject.color +
                        '-600'
                      }
                    >
                      {subjectMocks.length} mocks
                    </span>
                  </div>
                  {subjectMocks.length > 0 ? (
                    <p className="mt-1 text-[11px] text-zinc-500">
                      Best: {bestInSubject}%{' '}
                      {lastAttempts.length > 0 && formatRelativeTime(lastAttempts[0].timestamp)}
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-zinc-400">
                      No mocks yet — request a topic's mock
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {visibleSubjects.length === 0 && searchLower && (
          <EmptyState
            icon={Search}
            title="No subject matches"
            description="Try a different keyword or clear the search."
            action={
              <button
                onClick={() => setSearch('')}
                className="rounded-xl border border-zinc-200 px-3 py-1.5 text-[11px] font-medium text-zinc-600 hover:bg-zinc-50"
              >
                Clear
              </button>
            }
          />
        )}
      </div>
    );
  }

  // =====================================================================
  // VIEW: SUBJECT DETAIL (mocks under one subject)
  // =====================================================================
  const subject = subjectByKey(selectedSubject!.key)!;
  const Icon = SUBJECT_ICONS[subject.key] || BookOpen;

  return (
    <div className="stagger space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <button
          onClick={backToSubjects}
          className="flex items-center gap-1.5 text-xs font-semibold text-zinc-500 hover:text-zinc-800"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Subjects
        </button>
        <div>
          <div className={`flex items-center gap-1.5`}>
            <div className={`flex h-8 w-8 items-center justify-center rounded-xl ${subjectBgClass(subject)} text-${subject.color}-600`}>
              <Icon className="h-3.5 w-3.5" />
            </div>
            <h1 className="text-lg font-bold text-zinc-900">{subject.name}</h1>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            {visibleMocks.length} mock{'s'}
            {visibleMocks.length > 0 &&
              ` • ${visibleMocks.reduce((s, m) => s + m.questionCount, 0)} questions`}
          </p>
        </div>
      </div>

      {/* Sort + Search row */}
      <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder={`Search mocks in ${subject.name}…`}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-4 py-2.5 text-sm text-zinc-800 transition-colors focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100"
          />
        </div>
        <div className="relative min-w-[200px]">
          <Filter className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <select
            value={sortKey}
            onChange={e => setSortKey(e.target.value as SortKey)}
            className="w-full rounded-xl border border-zinc-200 bg-white pl-10 pr-8 py-2.5 text-xs text-zinc-600 transition-colors focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-100 appearance-none"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {visibleMocks.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={`No mocks for ${subject.name} yet`}
          description={
            searchLower
              ? "No mocks match your search. Try a different keyword."
              : "Practice questions for this subject haven't been added yet."
          }
          action={
            <div className="flex justify-center">
              <button
                onClick={() => navigate('/topic-requests')}
                className="rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-600 transition-colors hover:bg-zinc-50"
              >
                Request a topic's mock
              </button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleMocks.map(m => {
            const last = latestAttemptByMock.get(m.mockId);
            return (
              <div
                key={m.mockId}
                className="hover-lift bg-white rounded-2xl p-5 border border-zinc-200/80 shadow-xs flex flex-col gap-3 hover:border-teal-200 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-bold text-zinc-900 leading-snug">
                      {m.title}
                    </h3>
                    {m.description && (
                      <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed line-clamp-2">
                        {m.description}
                      </p>
                    )}
                  </div>
                  <span
                    className={
                      'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ' +
                      subjectBgClass(subject) +
                      ' text-' +
                      subject.color +
                      '-600'
                    }
                  >
                    {m.subject ?? m.category}
                  </span>
                </div>
                <div className="flex items-center gap-4 text-[11px] text-zinc-500">
                  <span className="flex items-center gap-1">
                    <BookOpen className="h-3.5 w-3.5" />
                    {m.questionCount} Questions
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    {formatMinutes(m.totalSeconds)}
                  </span>
                </div>
                {last && (
                  <div className="rounded-lg border border-teal-100 bg-teal-50 px-3 py-2">
                    <div className="flex items-center gap-2 text-[11px] text-teal-700">
                      <Clock className="h-3 w-3" />
                      <span>Last attempt: </span>
                      <span className="font-semibold">{last.percentage}%</span>
                      <span>• {formatRelativeTime(last.timestamp)}</span>
                      <span>• {last.mode ?? 'Practice'}</span>
                    </div>
                  </div>
                )}
                <button
                  onClick={() => handleStartMock(m.mockId)}
                  className="mt-auto flex items-center justify-center gap-2 w-full px-4 py-2.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-semibold transition-all hover:shadow-md active:scale-[0.99]"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{last ? 'Attempt Again' : 'Start Mock'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirm restart modal */}
      {confirmMockId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="fixed inset-0 bg-zinc-900/60 backdrop-blur-sm"
            onClick={() => setConfirmMockId(null)}
          />
          <div className="bg-white rounded-2xl p-6 shadow-xl max-w-md w-full border border-zinc-200">
            <h3 className="text-sm font-bold text-zinc-900">Start a new attempt?</h3>
            <p className="mt-1 text-xs text-zinc-500">
              Your previous attempt will be kept as a separate record. Each user's
              results are stored individually — nothing is overwritten.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setConfirmMockId(null)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 hover:bg-zinc-100"
              >
                Cancel
              </button>
              <button
                onClick={confirmStart}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800"
              >
                Start
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
