import { useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStudyStore } from '../store/studyStore';
import { calculateNodeStats, calculateOverallStats } from '../utils/progress';
import { ProgressBar } from '../components/ui/ProgressBar';
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { GoalRing } from '../components/ui/GoalRing';
import { StatCard } from '../components/ui/StatCard';
import { formatRelativeTime } from '../utils/dates';
import { addDays, startOfWeek, toDateKey } from '../utils/plan';
import { openQuickJump } from '../utils/quickJump';
import { dailyQuote, STUDY_TIPS } from '../utils/motivation';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Compass,
  Flame,
  ListTodo,
  RefreshCw,
  Search,
  Sparkles,
  Target,
} from 'lucide-react';

const QUICK_ACTIONS = [
  { label: 'Weekly Plan', icon: CalendarDays, to: '/plan' },
  { label: 'Start Mock', icon: ClipboardList, to: '/mocks' },
  { label: 'Revise', icon: RefreshCw, to: '/revision' },
];

export default function Dashboard() {
  const {
    syllabusTree,
    progress,
    activity,
    planEntries,
    loadSyllabus,
    syllabusLoading,
  } = useStudyStore();
  const navigate = useNavigate();

  useEffect(() => {
    loadSyllabus();
  }, [loadSyllabus]);

  const overallStats = useMemo(() => {
    return calculateOverallStats(syllabusTree, progress);
  }, [syllabusTree, progress]);

  const stageCards = useMemo(() => {
    return syllabusTree.map(stageNode => ({
      node: stageNode,
      stats: calculateNodeStats(stageNode, progress),
    }));
  }, [syllabusTree, progress]);

  // Key subjects list
  const subjectsBreakdown = useMemo(() => {
    const list: { node: typeof syllabusTree[0]; stats: ReturnType<typeof calculateNodeStats> }[] = [];
    for (const stage of syllabusTree) {
      for (const paper of stage.children) {
        for (const subject of paper.children) {
          list.push({
            node: subject,
            stats: calculateNodeStats(subject, progress),
          });
        }
      }
    }
    return list;
  }, [syllabusTree, progress]);

  // Last active or in-progress topics
  const continueStudying = useMemo(() => {
    const inProgIds = Object.keys(progress).filter(id => progress[id]?.status === 'in_progress');
    if (inProgIds.length > 0) {
      const flat = useStudyStore.getState().syllabusFlat;
      return inProgIds
        .map(id => flat.find(n => n.id === id))
        .filter((n): n is NonNullable<typeof n> => Boolean(n))
        .slice(0, 3);
    }
    return [];
  }, [progress]);

  const todayKey = toDateKey(new Date());

  const todayEntries = useMemo(
    () => planEntries.filter(entry => entry.date === todayKey),
    [planEntries, todayKey]
  );
  const todayDone = todayEntries.filter(entry => entry.status === 'done').length;

  const weekRange = useMemo(() => {
    const start = startOfWeek(new Date());
    return { startKey: toDateKey(start), endKey: toDateKey(addDays(start, 6)) };
  }, []);
  const weekEntries = useMemo(
    () =>
      planEntries.filter(
        entry => entry.date >= weekRange.startKey && entry.date <= weekRange.endKey
      ),
    [planEntries, weekRange]
  );
  const weekDone = weekEntries.filter(entry => entry.status === 'done').length;

  const activeDays = useMemo(() => {
    const set = new Set<string>();
    for (const act of activity) set.add(toDateKey(new Date(act.timestamp)));
    for (const entry of planEntries) {
      if (entry.status === 'done') set.add(entry.date);
    }
    return set;
  }, [activity, planEntries]);

  const streak = useMemo(() => {
    let count = 0;
    const cursor = new Date();
    if (!activeDays.has(toDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    while (activeDays.has(toDateKey(cursor))) {
      count += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return count;
  }, [activeDays]);

  const momentum = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, index) => {
      const date = addDays(new Date(), index - 6);
      const key = toDateKey(date);
      let count = 0;
      for (const act of activity) {
        if (toDateKey(new Date(act.timestamp)) === key) count += 1;
      }
      for (const entry of planEntries) {
        if (entry.date === key && entry.status === 'done') count += 1;
      }
      return {
        key,
        label: date.toLocaleDateString('en-GB', { weekday: 'narrow' }),
        count,
      };
    });
    const max = Math.max(1, ...days.map(day => day.count));
    return { days, max };
  }, [activity, planEntries]);

  const weekActions = momentum.days.reduce((sum, day) => sum + day.count, 0);

  // Calm daily quote + one gentle, concrete suggestion for today.
  const quote = dailyQuote();
  const tip = STUDY_TIPS[new Date().getDate() % STUDY_TIPS.length];
  const suggestion =
    todayEntries.length === 0
      ? {
          text: 'Nothing is planned for today yet. Picking just one or two topics makes the day feel lighter.',
          actionLabel: 'Plan today',
          to: '/plan',
        }
      : todayDone < todayEntries.length
        ? {
            text: `${todayEntries.length - todayDone} topic${todayEntries.length - todayDone === 1 ? '' : 's'} left in today’s plan. Finish them slowly — one at a time is enough.`,
            actionLabel: 'Continue today’s plan',
            to: '/plan',
          }
        : continueStudying[0]
          ? {
              text: `Pick up “${continueStudying[0].displayTitle}” where you left it. A short session still counts.`,
              actionLabel: 'Continue topic',
              to: '/topic/' + continueStudying[0].id,
            }
          : { text: tip, actionLabel: 'Start a mock', to: '/mocks' };

  if (syllabusLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-2 border-pink-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-zinc-400">Loading syllabus database...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="stagger space-y-7">
      {/* Top Welcome */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 tracking-tight">
            Study Dashboard
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            UPPSC Review Officer / Assistant Review Officer Preparation
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Online Progress Sync</span>
          </div>
        </div>
      </div>

      {/* Daily quote + gentle suggestion */}
      <div className="aurora relative overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xs sm:p-7">
        <div className="animate-breathe pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-teal-200/40 blur-3xl" />
        <div className="relative grid gap-5 md:grid-cols-[1.4fr_1fr] md:items-center">
          <figure>
            <blockquote className="font-quote text-xl leading-relaxed text-stone-800 sm:text-2xl">
              “{quote.text}”
            </blockquote>
            <figcaption className="mt-2 text-[11px] font-medium uppercase tracking-wider text-stone-400">
              {quote.author} · today
            </figcaption>
          </figure>
          <div className="rounded-2xl border border-teal-100 bg-teal-50/70 p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-700">
              <Sparkles className="h-3.5 w-3.5" /> A suggestion for today
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-stone-600">{suggestion.text}</p>
            <button
              onClick={() => navigate(suggestion.to)}
              className="mt-3 inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-[11px] font-semibold text-white transition-all hover:bg-teal-800 active:scale-[0.98]"
            >
              {suggestion.actionLabel} <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2">
        {QUICK_ACTIONS.map(action => {
          const Icon = action.icon;
          return (
            <button
              key={action.to}
              onClick={() => navigate(action.to)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-[11px] font-semibold text-zinc-600 shadow-xs transition-all hover:-translate-y-0.5 hover:border-pink-200 hover:bg-pink-50 hover:text-pink-700"
            >
              <Icon className="w-3.5 h-3.5" />
              {action.label}
            </button>
          );
        })}
        <button
          onClick={openQuickJump}
          className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-[11px] font-semibold text-zinc-600 shadow-xs transition-all hover:-translate-y-0.5 hover:border-pink-200 hover:bg-pink-50 hover:text-pink-700"
        >
          <Search className="w-3.5 h-3.5" />
          Quick Jump
          <kbd className="ml-0.5 rounded border border-zinc-200 bg-zinc-50 px-1 py-px font-mono text-[9px] text-zinc-400">
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Hero Progress Banner */}
      <div className="aurora relative overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-6 shadow-xs sm:p-8">
        <div className="animate-float pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-pink-200/40 blur-3xl" />
        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <GoalRing value={overallStats.percentage} size={132} stroke={11}>
              <div className="text-center">
                <div className="flex items-baseline justify-center gap-0.5">
                  <AnimatedNumber
                    value={overallStats.percentage}
                    className="text-3xl font-extrabold tracking-tight text-zinc-900"
                  />
                  <span className="text-sm font-bold text-zinc-400">%</span>
                </div>
                <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                  complete
                </span>
              </div>
            </GoalRing>

            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 rounded-full border border-pink-100 bg-pink-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-pink-600">
                <Sparkles className="w-3 h-3" />
                Overall Completion
              </span>
              <p className="text-sm font-semibold text-zinc-800">Keep the momentum going</p>
              <p className="text-xs text-zinc-500">
                {overallStats.completed} completed of {overallStats.active} active topics
              </p>
              <p className="text-[11px] text-zinc-400">
                {overallStats.outOfSyllabus} excluded from progress
              </p>
            </div>
          </div>

          {/* Quick Metrics Columns */}
          <div className="grid min-w-[280px] grid-cols-3 gap-3 rounded-2xl border border-zinc-100 bg-zinc-50/80 p-4 sm:gap-6">
            <div>
              <div className="text-lg font-bold text-emerald-600 tabular-nums">
                <AnimatedNumber value={overallStats.completed} />
              </div>
              <div className="text-[11px] font-medium text-zinc-400">Completed</div>
            </div>
            <div>
              <div className="text-lg font-bold text-amber-600 tabular-nums">
                <AnimatedNumber value={overallStats.inProgress} />
              </div>
              <div className="text-[11px] font-medium text-zinc-400">In Progress</div>
            </div>
            <div>
              <div className="text-lg font-bold text-zinc-400 tabular-nums">
                <AnimatedNumber value={overallStats.notStarted} />
              </div>
              <div className="text-[11px] font-medium text-zinc-400">Remaining</div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-6">
          <ProgressBar value={overallStats.percentage} height="md" color="auto" />
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          icon={Flame}
          label="Study streak"
          accent="amber"
          value={
            <>
              <AnimatedNumber value={streak} />{' '}
              <span className="text-xs font-semibold text-zinc-400">days</span>
            </>
          }
          hint={streak > 0 ? 'Keep it alive today' : 'Start a streak today'}
        />
        <StatCard
          icon={ListTodo}
          label="Today's plan"
          accent="indigo"
          onClick={() => navigate('/plan')}
          value={
            <>
              <AnimatedNumber value={todayDone} />
              <span className="text-sm font-semibold text-zinc-400">/{todayEntries.length}</span>
            </>
          }
          hint={todayEntries.length === 0 ? 'Nothing planned yet' : 'topics done'}
        />
        <StatCard
          icon={CheckCircle2}
          label="This week"
          accent="emerald"
          onClick={() => navigate('/plan')}
          value={
            <>
              <AnimatedNumber value={weekDone} />
              <span className="text-sm font-semibold text-zinc-400">/{weekEntries.length}</span>
            </>
          }
          hint="topics completed"
        />
        <StatCard
          icon={Target}
          label="In progress"
          accent="rose"
          onClick={() => navigate('/progress')}
          value={<AnimatedNumber value={overallStats.inProgress} />}
          hint="topics to finish"
        />
      </div>

      {/* Continue Studying Banner if items exist */}
      {continueStudying.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-pink-100/80 bg-pink-50/50 p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-pink-700">
            <Compass className="h-3.5 w-3.5" />
            <span>Continue Studying</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {continueStudying.map(item => (
              <button
                key={item.id}
                onClick={() => navigate('/topic/' + item.id)}
                className="hover-lift group rounded-xl border border-pink-100 bg-white p-3 text-left transition-all hover:border-pink-300"
              >
                <div className="truncate text-xs font-semibold text-zinc-800 group-hover:text-pink-600">
                  {item.displayTitle}
                </div>
                <div className="mt-0.5 truncate text-[10px] text-zinc-400">
                  {item.subject.replace(/_/g, ' ')}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Stage Cards (Prelims, Mains) */}
      <div>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-zinc-800">
          Examination Stages
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {stageCards.map(({ node, stats }) => (
            <div
              key={node.id}
              onClick={() => navigate('/stage/' + node.id)}
              className="hover-lift group flex cursor-pointer flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-5 transition-all hover:border-pink-300"
            >
              <div className="mb-4 flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-zinc-900 transition-colors group-hover:text-pink-600">
                    {node.displayTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {node.children.length} papers · {stats.active} topics
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-extrabold text-zinc-900 tabular-nums">
                    <AnimatedNumber value={stats.percentage} />%
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <ProgressBar value={stats.percentage} height="sm" color="auto" />
                <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-400">
                  <span>
                    {stats.completed} of {stats.active} done
                  </span>
                  <span className="flex items-center gap-1 font-medium text-pink-500 transition-transform group-hover:translate-x-0.5">
                    Enter Stage <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Subjects Progress list */}
      <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-800">
            Subject Progress
          </h2>
          <span className="text-xs font-medium text-zinc-400">
            {subjectsBreakdown.length} Subjects
          </span>
        </div>
        <div className="divide-y divide-zinc-50">
          {subjectsBreakdown.map(({ node, stats }) => (
            <div
              key={node.id}
              onClick={() => navigate('/node/' + node.id)}
              className="group flex cursor-pointer items-center gap-4 px-5 py-3.5 transition-colors hover:bg-zinc-50/70"
            >
              <div className="min-w-0 flex-1">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="truncate text-xs font-semibold text-zinc-800 transition-colors group-hover:text-pink-600">
                    {node.displayTitle}
                  </span>
                  <span className="ml-2 text-xs font-bold text-zinc-700 tabular-nums">
                    {stats.percentage}%
                  </span>
                </div>
                <ProgressBar value={stats.percentage} height="xs" color="auto" />
              </div>
              <div className="hidden whitespace-nowrap text-[11px] font-medium text-zinc-400 sm:block">
                {stats.completed} / {stats.active}
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-zinc-300 transition-all group-hover:translate-x-0.5 group-hover:text-pink-500" />
            </div>
          ))}
        </div>
      </div>

      {/* Activity + Momentum */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-xs lg:col-span-3">
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-800">
              Recent Activity
            </h2>
            {activity.length > 0 && (
              <span className="text-[10px] font-semibold text-zinc-400">
                {activity.length} events
              </span>
            )}
          </div>
          {activity.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-pink-50 text-pink-500">
                <Compass className="h-5 w-5" />
              </div>
              <p className="mt-3 text-xs font-semibold text-zinc-700">No activity yet</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Mark a topic or plan your week to get started.
              </p>
              <button
                onClick={() => navigate('/plan')}
                className="mt-3 inline-flex items-center gap-1 rounded-lg bg-pink-50 px-3 py-1.5 text-[11px] font-semibold text-pink-600 transition-colors hover:bg-pink-100"
              >
                Open Weekly Plan
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          ) : (
            <div className="divide-y divide-zinc-50">
              {activity.slice(0, 7).map(act => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs transition-colors hover:bg-zinc-50/60"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={
                        'h-2 w-2 flex-shrink-0 rounded-full ' +
                        (act.type === 'completed'
                          ? 'bg-emerald-500'
                          : act.type === 'revised'
                            ? 'bg-blue-500'
                            : act.type === 'excluded'
                              ? 'bg-rose-400'
                              : 'bg-amber-400')
                      }
                    />
                    <span className="truncate font-medium text-zinc-800">{act.itemTitle}</span>
                    <span className="text-[11px] capitalize text-zinc-400">
                      · {act.type.replace('_', ' ')}
                    </span>
                  </div>
                  <span className="whitespace-nowrap text-[11px] text-zinc-400">
                    {formatRelativeTime(act.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-800">
              Momentum
            </h2>
            <span className="text-[10px] font-semibold text-zinc-400">Last 7 days</span>
          </div>

          <div className="mt-4 flex h-24 items-end justify-between gap-2">
            {momentum.days.map(day => (
              <div key={day.key} className="flex flex-1 flex-col items-center gap-1.5">
                <div className="flex w-full flex-1 items-end">
                  <div
                    className="w-full rounded-t-md bg-gradient-to-t from-pink-500/90 to-emerald-400 transition-all duration-500"
                    style={{ height: `${Math.max(7, Math.round((day.count / momentum.max) * 100))}%` }}
                    title={`${day.count} actions`}
                  />
                </div>
                <span className="text-[9px] font-semibold uppercase text-zinc-400">
                  {day.label}
                </span>
              </div>
            ))}
          </div>

          <p className="mt-3 text-[10px] text-zinc-400">
            {weekActions} action{weekActions === 1 ? '' : 's'} logged this week
          </p>
        </div>
      </div>
    </div>
  );
}
