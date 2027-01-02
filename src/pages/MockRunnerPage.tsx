import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRight,
  Flag,
  Grid3X3,
  Pause,
  Play,
  RotateCcw,
  Timer,
  X,
} from 'lucide-react';
import { loadMock, formatDuration } from '../mocks/registry';
import { gradeAttempt } from '../mocks/mockUtils';
import { saveMockAttempt } from '../mocks/mockService';
import { useStudyStore } from '../store/studyStore';
import { getActiveStudentId } from '../services/authService';
import { Modal } from '../components/ui/Modal';
import { FocusMusicPill } from '../components/music/FocusMusic';
import {
  clearDraft,
  draftAnsweredCount,
  loadDraft,
  saveDraft,
  type MockDraft,
  type MockMode,
} from '../utils/mockDrafts';
import type { FlagReason, MockDefinition } from '../mocks/types';

const FLAG_REASONS: FlagReason[] = [
  'Wrong answer in source',
  'Ambiguous question',
  'Typo',
  'Other',
];

export default function MockRunnerPage() {
  const { mockId } = useParams();
  const navigate = useNavigate();
  const { user } = useStudyStore();
  const uid = user?.uid || getActiveStudentId();

  const [def, setDef] = useState<MockDefinition | null>(null);
  const [defLoading, setDefLoading] = useState(true);
  const [started, setStarted] = useState(false);
  const lastMode = localStorage.getItem(`lastMockMode_${mockId}`) as MockMode | null;

  useEffect(() => {
    let cancelled = false;
    setDef(null);
    setDefLoading(true);
    if (!mockId) {
      setDefLoading(false);
      return;
    }
    loadMock(mockId).then(loaded => {
      if (!cancelled) {
        setDef(loaded);
        setDefLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mockId]);

  // Auto-start when coming from "Attempt Again" using last mode saved in localStorage.
  useEffect(() => {
    if (!mockId || !def || !lastMode || started) return;
    // If there's an existing practice draft, let the user choose to resume instead.
    if (lastMode === 'practice' && loadDraft(uid, mockId)) return;
    setMode(lastMode);
    startFresh(lastMode);
  }, [def, lastMode, started, mockId, uid]);

  const totalSeconds = def ? def.questions.length * def.secondsPerQuestion : 0;

  // --- attempt state -------------------------------------------------------
  const [mode, setMode] = useState<MockMode | null>(null);
  const [existingDraft, setExistingDraft] = useState<MockDraft | null>(null);
  const [paused, setPaused] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  const [flagged, setFlagged] = useState<Set<string>>(() => new Set());
  const [flagReasons, setFlagReasons] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState(totalSeconds);
  const [showConfirm, setShowConfirm] = useState(false);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [showFlagDialog, setShowFlagDialog] = useState(false);
  const [pendingReason, setPendingReason] = useState<FlagReason>('Wrong answer in source');
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);
  const deadlineRef = useRef<number | null>(null);

  useEffect(() => {
    if (!started) setRemaining(totalSeconds);
  }, [totalSeconds, started]);

  // Load any saved practice draft for the pre-start screen.
  useEffect(() => {
    if (mockId) setExistingDraft(loadDraft(uid, mockId));
  }, [uid, mockId]);

  const startTimer = (secondsLeft: number) => {
    deadlineRef.current = Date.now() + secondsLeft * 1000;
    setRemaining(secondsLeft);
  };

  const startFresh = (chosen: MockMode) => {
    if (!def) return;
    setMode(chosen);
    setAnswers({});
    setFlagged(new Set());
    setFlagReasons({});
    setVisited(new Set([def.questions[0].id]));
    setCurrentIndex(0);
    setPaused(false);
    submittedRef.current = false;
    startTimer(totalSeconds);
    setStarted(true);
  };

  const resumeDraft = (draft: MockDraft) => {
    if (!def) return;
    setMode('practice');
    setAnswers(draft.answers);
    setFlagged(new Set(draft.flagged));
    setFlagReasons(draft.flagReasons);
    setVisited(new Set(draft.visited));
    setCurrentIndex(Math.min(draft.currentIndex, def.questions.length - 1));
    setPaused(false);
    submittedRef.current = false;
    startTimer(Math.max(1, draft.remainingSeconds));
    setStarted(true);
    toast.success('Practice attempt resumed');
  };

  const discardDraft = () => {
    if (!mockId) return;
    clearDraft(uid, mockId);
    setExistingDraft(null);
    setMode('practice');
    toast.success('Saved practice attempt discarded');
  };

  // Practice mode only: auto-save the draft whenever progress changes.
  // Serious mode never writes anything — leaving always resets to zero.
  useEffect(() => {
    if (mode !== 'practice' || !started || submittedRef.current || !def) return;
    saveDraft(uid, {
      mockId: def.mockId,
      mode: 'practice',
      answers,
      flagged: [...flagged],
      flagReasons,
      visited: [...visited],
      currentIndex,
      remainingSeconds: remaining,
      savedAt: new Date().toISOString(),
    });
    setExistingDraft(loadDraft(uid, def.mockId));
  }, [mode, started, def, uid, answers, flagged, flagReasons, visited, currentIndex, remaining]);

  const pauseTimer = () => {
    if (mode !== 'practice' || paused) return;
    if (deadlineRef.current) {
      setRemaining(Math.max(0, Math.round((deadlineRef.current - Date.now()) / 1000)));
    }
    deadlineRef.current = null;
    setPaused(true);
  };

  const resumeTimer = () => {
    if (mode !== 'practice' || !paused) return;
    deadlineRef.current = Date.now() + remaining * 1000;
    setPaused(false);
  };

  const doSubmit = async () => {
    if (!def || submittedRef.current || submitting) return;
    submittedRef.current = true;
    setSubmitting(true);
    try {
      const summary = gradeAttempt(def, answers);
      const elapsed = Math.min(totalSeconds, Math.max(0, totalSeconds - remaining));
      if (mode === 'practice') clearDraft(uid, def.mockId);
      const attemptId = await saveMockAttempt(uid, {
        mockId: def.mockId,
        mockTitle: def.title,
        totalQuestions: summary.total,
        score: summary.score,
        correct: summary.correct,
        incorrect: summary.incorrect,
        unanswered: summary.unanswered,
        percentage: summary.percentage,
        accuracy: summary.accuracy,
        timeUsedSeconds: started ? elapsed : 0,
        timeRemainingSeconds: Math.max(0, remaining),
        flaggedQuestionIds: [...flagged],
        flagReasons,
        selectedAnswers: answers,
        mode: mode ?? undefined,
      });
      navigate(`/mocks/${def.mockId}/result/${attemptId}`);
    } catch {
      submittedRef.current = false;
      setSubmitting(false);
      toast.error('Failed to submit. Please try again.');
    }
  };

  const submitRef = useRef(doSubmit);
  submitRef.current = doSubmit;

  // Deadline-based countdown: the clock tracks wall time, so switching tabs
  // or letting the tab sleep cannot buy extra time. Practice pause clears
  // the deadline; serious mode has no pause at all.
  useEffect(() => {
    if (!started || paused || submittedRef.current) return;
    const tick = () => {
      if (!deadlineRef.current || submittedRef.current) return;
      const left = Math.round((deadlineRef.current - Date.now()) / 1000);
      if (left <= 0) {
        setRemaining(0);
        toast('Time over — submitting automatically');
        submitRef.current();
        return;
      }
      setRemaining(left);
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [started, paused]);

  // Warn on accidental tab close mid-attempt.
  useEffect(() => {
    if (!started) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [started]);

  const counts = useMemo(() => {
    if (!def) return { answered: 0, unanswered: 0, flagged: flagged.size };
    const answered = def.questions.filter(q => answers[q.id]).length;
    return { answered, unanswered: def.questions.length - answered, flagged: flagged.size };
  }, [def, answers, flagged]);

  if (defLoading) {
    return <div className="py-16 text-center text-xs text-zinc-400">Loading mock…</div>;
  }

  if (!def) {
    return (
      <div className="py-20 text-center space-y-3">
        <p className="text-sm text-zinc-400">Mock test not found.</p>
        <button
          onClick={() => navigate('/mocks')}
          className="text-xs font-semibold text-teal-700 hover:underline"
        >
          Back to Mocks
        </button>
      </div>
    );
  }

  // --- Pre-start screen: choose Serious or Practice before beginning -------
  if (!started) {
    const draft = existingDraft;
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button
          onClick={() => navigate('/mocks')}
          className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-800"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> All mocks
        </button>

        {draft && (
          <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 dark:border-teal-800 dark:bg-teal-950/40">
            <p className="text-xs font-bold text-teal-800 dark:text-teal-200">
              Practice attempt in progress
            </p>
            <p className="mt-1 text-[11px] text-teal-700/80 dark:text-teal-300/80">
              {draftAnsweredCount(draft)} of {def.questions.length} answered ·{' '}
              {formatDuration(draft.remainingSeconds)} left · saved{' '}
              {new Date(draft.savedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => resumeDraft(draft)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
              >
                <Play className="h-3.5 w-3.5" /> Resume practice
              </button>
              <button
                onClick={discardDraft}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-white px-3.5 py-2 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:bg-transparent dark:text-teal-200"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Discard &amp; start fresh
              </button>
            </div>
          </div>
        )}

        <div className="bg-white rounded-2xl p-6 sm:p-8 border border-zinc-200/80 shadow-xs space-y-4">
          <div>
            <div className="text-[11px] font-bold text-teal-700 uppercase tracking-wider">
              {def.category}
            </div>
            <h1 className="text-xl font-bold text-zinc-900 mt-1">{def.title}</h1>
            {def.description && (
              <p className="text-xs text-zinc-500 mt-1 leading-relaxed">{def.description}</p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="bg-zinc-50 rounded-xl p-3">
              <div className="text-lg font-bold text-zinc-900">{def.questions.length}</div>
              <div className="text-[10px] text-zinc-400 font-medium">Questions</div>
            </div>
            <div className="bg-zinc-50 rounded-xl p-3">
              <div className="text-lg font-bold text-zinc-900">
                {formatDuration(totalSeconds)}
              </div>
              <div className="text-[10px] text-zinc-400 font-medium">Total time</div>
            </div>
            <div className="bg-zinc-50 rounded-xl p-3">
              <div className="text-lg font-bold text-zinc-900">{def.secondsPerQuestion}s</div>
              <div className="text-[10px] text-zinc-400 font-medium">Per question</div>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-bold text-zinc-800">Choose how you want to attempt this mock</p>
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Mock mode">
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'serious'}
                onClick={() => setMode('serious')}
                className={
                  'rounded-2xl border p-3.5 text-left transition-all ' +
                  (mode === 'serious'
                    ? 'border-stone-800 bg-stone-900 text-white shadow-md'
                    : 'border-zinc-200 bg-white hover:border-stone-400')
                }
              >
                <span className="flex items-center justify-between">
                  <span className="text-sm font-bold">Serious mode</span>
                  <span
                    className={
                      'rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ' +
                      (mode === 'serious' ? 'bg-white/15 text-white' : 'bg-stone-100 text-stone-600')
                    }
                  >
                    Exam-like
                  </span>
                </span>
                <span
                  className={
                    'mt-1.5 block text-[11px] leading-relaxed ' +
                    (mode === 'serious' ? 'text-stone-300' : 'text-zinc-500')
                  }
                >
                  Timer never pauses. If you go back or leave, this attempt is discarded and
                  resets to zero — you cannot continue it.
                </span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={mode === 'practice'}
                onClick={() => setMode('practice')}
                className={
                  'rounded-2xl border p-3.5 text-left transition-all ' +
                  (mode === 'practice'
                    ? 'border-teal-600 bg-teal-50 shadow-md dark:bg-teal-950/50'
                    : 'border-zinc-200 bg-white hover:border-teal-300')
                }
              >
                <span className="flex items-center justify-between">
                  <span className="text-sm font-bold text-zinc-900">Practice mode</span>
                  <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-teal-700">
                    Resumable
                  </span>
                </span>
                <span className="mt-1.5 block text-[11px] leading-relaxed text-zinc-500">
                  Pause anytime and come back later. Your answers auto-save on this device, and
                  the timer stays stopped while you are away.
                </span>
              </button>
            </div>
          </div>

          <ul className="text-[11px] text-zinc-500 space-y-1 list-disc pl-4">
            <li>One question at a time. Use Previous / Next or the palette to jump.</li>
            <li>Flag any question you think may be wrong — review it after submission.</li>
            <li>
              {mode === 'serious'
                ? 'Serious mode: the timer runs continuously and leaving resets the attempt to zero.'
                : mode === 'practice'
                  ? 'Practice mode: you can pause the timer and resume this exact attempt later.'
                  : 'Choose a mode above — serious (exam-like) or practice (resumable).'}
            </li>
            <li>The test auto-submits when the timer reaches zero.</li>
          </ul>
          <button
            onClick={() => mode && startFresh(mode)}
            disabled={!mode}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:bg-zinc-200 disabled:text-zinc-400 disabled:cursor-not-allowed text-white rounded-xl text-sm font-semibold transition-colors"
          >
            <Play className="w-4 h-4" />
            {mode === 'serious'
              ? 'Start Serious Mock'
              : mode === 'practice'
                ? 'Start Practice Mock'
                : 'Choose a mode to begin'}
          </button>
        </div>
      </div>
    );
  }

  const q = def.questions[currentIndex];
  const selected = answers[q.id];
  const isFlagged = flagged.has(q.id);
  const isPractice = mode === 'practice';

  const goto = (idx: number) => {
    if (idx < 0 || idx >= def.questions.length || paused) return;
    setCurrentIndex(idx);
    setVisited(prev => new Set(prev).add(def.questions[idx].id));
  };

  const toggleFlag = () => {
    if (paused) return;
    if (isFlagged) {
      setFlagged(prev => {
        const next = new Set(prev);
        next.delete(q.id);
        return next;
      });
      setFlagReasons(prev => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
    } else {
      setShowFlagDialog(true);
    }
  };

  const confirmFlag = () => {
    setFlagged(prev => new Set(prev).add(q.id));
    setFlagReasons(prev => ({ ...prev, [q.id]: pendingReason }));
    setShowFlagDialog(false);
  };

  const handleLeave = () => {
    // Practice drafts are already auto-saved; serious attempts are discarded.
    navigate('/mocks');
  };

  const lowTime = remaining <= 300;
  const progressPct = def.questions.length
    ? Math.round((counts.answered / def.questions.length) * 100)
    : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Top bar */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-zinc-200/80 shadow-xs sticky top-2 z-20 space-y-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-zinc-900 truncate">{def.title}</span>
              <span
                className={
                  'shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ' +
                  (isPractice ? 'bg-teal-100 text-teal-700' : 'bg-stone-900 text-white')
                }
              >
                {isPractice ? 'Practice' : 'Serious'}
              </span>
            </div>
            <div className="text-[11px] text-zinc-400">
              Question {currentIndex + 1} / {def.questions.length} · {counts.answered} answered
              {paused && <span className="font-semibold text-teal-700"> · Paused</span>}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <FocusMusicPill />
            {isPractice && (
              <button
                onClick={paused ? resumeTimer : pauseTimer}
                className="flex items-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-600 transition-colors hover:border-teal-300 hover:text-teal-700"
                aria-label={paused ? 'Resume timer' : 'Pause timer'}
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span>
              </button>
            )}
            <div
              className={
                'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-bold tabular-nums ' +
                (lowTime && !paused ? 'bg-red-50 text-red-600' : 'bg-zinc-50 text-zinc-800')
              }
              role="timer"
              aria-label={paused ? 'Timer paused' : 'Time remaining'}
            >
              <Timer className="w-4 h-4" />
              <span>{formatDuration(remaining)}</span>
            </div>
            <button
              onClick={() => (isPractice ? handleLeave() : setShowLeaveConfirm(true))}
              className="flex items-center gap-1 rounded-xl border border-zinc-200 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-500 transition-colors hover:border-red-200 hover:text-red-600"
              aria-label={isPractice ? 'Exit — practice progress is saved' : 'Leave mock and discard attempt'}
              title={isPractice ? 'Exit (progress saved)' : 'Leave & discard'}
            >
              <X className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{isPractice ? 'Exit · saved' : 'Leave'}</span>
            </button>
            <button
              onClick={() => setShowPalette(s => !s)}
              className="lg:hidden p-2 rounded-lg border border-zinc-200 text-zinc-600"
              aria-label="Toggle question palette"
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div
          className="h-1.5 overflow-hidden rounded-full bg-zinc-100"
          role="progressbar"
          aria-valuenow={counts.answered}
          aria-valuemin={0}
          aria-valuemax={def.questions.length}
          aria-label={`${counts.answered} of ${def.questions.length} answered`}
        >
          <div
            className="h-full rounded-full bg-teal-600 transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {paused && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 dark:border-teal-800 dark:bg-teal-950/40">
          <p className="text-xs font-medium text-teal-800 dark:text-teal-200">
            Paused — the timer is stopped and your progress is saved. Take a breath, then continue.
          </p>
          <button
            onClick={resumeTimer}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
          >
            <Play className="h-3.5 w-3.5" /> Resume
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_220px] gap-4 items-start">
        {/* Question card */}
        <div className="bg-white rounded-2xl p-5 sm:p-6 border border-zinc-200/80 shadow-xs space-y-4">
          {q.topic && (
            <span className="inline-block text-[10px] font-bold text-zinc-500 bg-zinc-100 px-2 py-0.5 rounded-md uppercase tracking-wider">
              {q.topic}
            </span>
          )}
          <h2 className="text-sm sm:text-base font-semibold text-zinc-900 leading-relaxed">
            <span className="text-zinc-400 font-bold mr-2">Q{currentIndex + 1}.</span>
            {q.question}
          </h2>

          <div className="space-y-2">
            {q.options.map((opt, oi) => {
              const active = selected === opt.id;
              return (
                <button
                  key={opt.id}
                  disabled={paused}
                  onClick={() =>
                    setAnswers(prev => ({ ...prev, [q.id]: opt.id }))
                  }
                  className={
                    'w-full flex items-start gap-3 px-3.5 py-2.5 rounded-xl border text-left text-xs sm:text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed ' +
                    (active
                      ? 'border-teal-600 bg-teal-50/70 text-zinc-900 font-medium'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50')
                  }
                  aria-pressed={active}
                >
                  <span
                    className={
                      'w-6 h-6 rounded-full border flex items-center justify-center text-[11px] font-bold flex-shrink-0 mt-px ' +
                      (active ? 'border-teal-600 bg-teal-600 text-white' : 'border-zinc-300 text-zinc-500')
                    }
                  >
                    {String.fromCharCode(65 + oi)}
                  </span>
                  <span className="flex-1">{opt.text}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100">
            <div className="flex items-center gap-2">
              <button
                onClick={() => goto(currentIndex - 1)}
                disabled={currentIndex === 0 || paused}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Previous
              </button>
              <button
                onClick={() => goto(currentIndex + 1)}
                disabled={currentIndex === def.questions.length - 1 || paused}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border border-zinc-200 text-zinc-600 hover:bg-zinc-50 disabled:opacity-40"
              >
                Next <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              onClick={toggleFlag}
              disabled={paused}
              className={
                'flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors disabled:opacity-40 ' +
                (isFlagged
                  ? 'border-amber-300 bg-amber-50 text-amber-700'
                  : 'border-zinc-200 text-zinc-500 hover:border-amber-300 hover:text-amber-600')
              }
              title="Flag: I think this question/answer may be wrong"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{isFlagged ? 'Flagged' : 'Flag'}</span>
            </button>
          </div>

          <button
            onClick={() => setShowConfirm(true)}
            className="w-full px-4 py-2.5 rounded-xl text-xs font-semibold bg-stone-900 hover:bg-stone-800 text-white transition-colors"
          >
            Submit Test
          </button>
        </div>

        {/* Palette */}
        <div
          className={
            'bg-white rounded-2xl p-4 border border-zinc-200/80 shadow-xs space-y-3 ' +
            (showPalette ? 'block' : 'hidden lg:block')
          }
        >
          <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
            Question Palette
          </div>
          <div className="grid grid-cols-5 lg:grid-cols-4 gap-1.5">
            {def.questions.map((item, idx) => {
              const ans = answers[item.id];
              const fl = flagged.has(item.id);
              const vis = visited.has(item.id);
              const isCurrent = idx === currentIndex;
              let cls = 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200';
              let label: string = 'Unvisited';
              if (ans) {
                cls = 'bg-emerald-500 text-white';
                label = 'Answered';
              } else if (vis) {
                cls = 'bg-red-100 text-red-600 border border-red-200';
                label = 'Not answered';
              }
              return (
                <button
                  key={item.id}
                  disabled={paused}
                  onClick={() => goto(idx)}
                  title={`Q${idx + 1}: ${fl ? 'Flagged, ' : ''}${label}`}
                  aria-label={`Go to question ${idx + 1}, ${label}${fl ? ', flagged' : ''}`}
                  className={
                    'relative h-8 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-40 ' +
                    cls +
                    (isCurrent ? ' ring-2 ring-teal-600 ring-offset-1' : '')
                  }
                >
                  {idx + 1}
                  {fl && (
                    <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 text-white flex items-center justify-center">
                      <Flag className="w-2 h-2" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-1 text-[10px] text-zinc-500">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500 inline-block" /> Answered
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-red-100 border border-red-200 inline-block" /> Not answered
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-zinc-100 inline-block" /> Unvisited
            </span>
            <span className="flex items-center gap-1">
              <Flag className="w-2.5 h-2.5 text-amber-500" /> Flagged
            </span>
          </div>
          <p className="text-[10px] leading-relaxed text-zinc-400">
            {isPractice
              ? 'Practice drafts save automatically on this device.'
              : 'Serious mode does not save — leaving discards this attempt.'}
          </p>
        </div>
      </div>

      {/* Serious-mode leave confirmation */}
      <Modal isOpen={showLeaveConfirm} onClose={() => setShowLeaveConfirm(false)} title="Leave this mock?">
        <div className="space-y-3">
          <p className="text-xs leading-relaxed text-zinc-500">
            You are in <span className="font-semibold text-zinc-800">Serious mode</span>. If you
            leave now, this attempt will be reset to zero and you will not be able to continue it.
          </p>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowLeaveConfirm(false)}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 hover:bg-zinc-100"
            >
              Keep trying
            </button>
            <button
              onClick={() => navigate('/mocks')}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-red-600 text-white hover:bg-red-700"
            >
              Leave &amp; discard
            </button>
          </div>
        </div>
      </Modal>

      {/* Submit confirmation */}
      <Modal isOpen={showConfirm} onClose={() => setShowConfirm(false)} title="Submit test?">
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="bg-emerald-50 rounded-xl p-3">
              <div className="text-lg font-bold text-emerald-700">{counts.answered}</div>
              <div className="text-[10px] text-emerald-600 font-medium">Answered</div>
            </div>
            <div className="bg-zinc-50 rounded-xl p-3">
              <div className="text-lg font-bold text-zinc-700">{counts.unanswered}</div>
              <div className="text-[10px] text-zinc-500 font-medium">Unanswered</div>
            </div>
            <div className="bg-amber-50 rounded-xl p-3">
              <div className="text-lg font-bold text-amber-700">{counts.flagged}</div>
              <div className="text-[10px] text-amber-600 font-medium">Flagged</div>
            </div>
          </div>
          <p className="text-xs text-zinc-500">
            Time remaining: {paused ? `${formatDuration(remaining)} (paused)` : formatDuration(remaining)}.
            Mode: {isPractice ? 'Practice' : 'Serious'}. You cannot change answers after submitting.
          </p>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowConfirm(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 hover:bg-zinc-100"
            >
              Cancel
            </button>
            <button
              onClick={() => {
                setShowConfirm(false);
                doSubmit();
              }}
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {submitting ? 'Submitting…' : 'Submit'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Flag reason dialog */}
      <Modal isOpen={showFlagDialog} onClose={() => setShowFlagDialog(false)} title="Flag question" size="sm">
        <div className="space-y-2">
          <p className="text-xs text-zinc-500">
            Why are you flagging Q{currentIndex + 1}? (optional, helps review)
          </p>
          {FLAG_REASONS.map(r => (
            <label
              key={r}
              className={
                'flex items-center gap-2 px-3 py-2 rounded-xl border text-xs cursor-pointer ' +
                (pendingReason === r
                  ? 'border-amber-400 bg-amber-50 font-medium'
                  : 'border-zinc-200 hover:bg-zinc-50')
              }
            >
              <input
                type="radio"
                name="flag-reason"
                checked={pendingReason === r}
                onChange={() => setPendingReason(r)}
                className="accent-amber-500"
              />
              <span>{r}</span>
            </label>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <button
              onClick={() => setShowFlagDialog(false)}
              className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-600 hover:bg-zinc-100"
            >
              Cancel
            </button>
            <button
              onClick={confirmFlag}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-400 text-white hover:bg-amber-500"
            >
              Flag Question
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
