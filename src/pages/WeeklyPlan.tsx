import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudyStore } from '../store/studyStore';
import { Modal } from '../components/ui/Modal';
import { ProgressBar } from '../components/ui/ProgressBar';
import type { DayPlan, PlanEntry, SyllabusNode } from '../types';
import {
  addDays,
  buildDaySchedule,
  formatClock,
  formatDayLong,
  formatDayShort,
  formatDuration,
  formatWeekRange,
  getWeekDays,
  parseTimeToMinutes,
  slotContains,
  startOfWeek,
  toDateKey,
} from '../utils/plan';
import { getRecommendations } from '../utils/recommendations';

type PlanView = 'week' | 'schedule' | 'backlog';

function readablePath(path: string[]): string {
  const parts = path
    .filter(Boolean)
    .map(part => part.replace(/_/g, ' '));

  if (parts.length <= 3) return parts.join(' › ');
  return [parts[0], ...parts.slice(-2)].join(' › ');
}

/** "1h 30m · from 7 PM", or null when the day has no time set. */
function dayPlanLabel(day?: DayPlan): string | null {
  if (!day) return null;
  const parts: string[] = [];
  if (day.studyMinutes) parts.push(formatDuration(day.studyMinutes));
  if (day.startTime) {
    const start = parseTimeToMinutes(day.startTime);
    if (start !== null) parts.push('from ' + formatClock(start));
  }
  return parts.length ? parts.join(' · ') : null;
}

interface PlanRowProps {
  title: string;
  path: string;
  done: boolean;
  timeLabel?: string;
  onToggle: () => void;
  onRemove: () => void;
  onOpen?: () => void;
  custom?: boolean;
  moveLabel?: string;
  onMove?: () => void;
}

function PlanRow({
  title,
  path,
  done,
  timeLabel,
  onToggle,
  onRemove,
  onOpen,
  custom = false,
  moveLabel,
  onMove,
}: PlanRowProps) {
  const titleClass =
    'max-w-full truncate text-left text-xs font-medium transition-colors ' +
    (done ? 'line-through text-zinc-400' : 'text-zinc-800');

  return (
    <div className="group flex items-start gap-2.5 rounded-xl px-2 py-1.5 hover:bg-zinc-50/80">
      <button
        role="checkbox"
        aria-checked={done}
        aria-label={done ? `Mark ${title} as not done` : `Mark ${title} as done`}
        onClick={onToggle}
        className={
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ' +
          (done
            ? 'bg-pink-500 border-pink-500 text-white'
            : 'border-zinc-300 bg-white hover:border-pink-400')
        }
      >
        {done && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
      </button>

      <div className="min-w-0 flex-1">
        {onOpen ? (
          <button
            onClick={onOpen}
            className={titleClass + ' hover:text-pink-600'}
            title={title}
          >
            {title}
          </button>
        ) : (
          <div className={titleClass} title={title}>{title}</div>
        )}
        <div className="flex items-center gap-1 text-[10px] text-zinc-400">
          {timeLabel && (
            <span className="shrink-0 rounded bg-zinc-100 px-1 py-px text-[9px] font-semibold text-zinc-500 tabular-nums">
              {timeLabel}
            </span>
          )}
          {custom && (
            <span className="shrink-0 rounded bg-zinc-100 px-1 py-px text-[9px] font-bold uppercase tracking-wide text-zinc-500">
              Custom
            </span>
          )}
          <span className="truncate">{path}</span>
        </div>
      </div>

      {moveLabel && onMove && (
        <button
          onClick={onMove}
          className="mt-0.5 shrink-0 rounded-lg bg-pink-50 px-2 py-1 text-[10px] font-semibold text-pink-600 hover:bg-pink-100 transition-colors"
        >
          {moveLabel}
        </button>
      )}

      <button
        onClick={onRemove}
        className="mt-0.5 shrink-0 rounded-lg p-1 text-zinc-300 hover:text-red-500 hover:bg-red-50 transition-colors sm:opacity-0 sm:group-hover:opacity-100"
        aria-label={`Remove ${title} from plan`}
        title="Remove"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export default function WeeklyPlan() {
  const {
    planEntries,
    dayPlans,
    syllabusTree,
    syllabusFlat,
    progress,
    addPlanEntry,
    togglePlanEntry,
    movePlanEntry,
    removePlanEntry,
    setDayPlan,
    getDisplayTitle,
  } = useStudyStore();
  const navigate = useNavigate();

  const [view, setView] = useState<PlanView>('week');
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [addDate, setAddDate] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [customOpen, setCustomOpen] = useState(false);
  const [customTitle, setCustomTitle] = useState('');
  const [customAdding, setCustomAdding] = useState(false);

  const [timeDate, setTimeDate] = useState<string | null>(null);
  const [timeStart, setTimeStart] = useState('');
  const [timeMinutes, setTimeMinutes] = useState('');

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const todayKey = toDateKey(new Date());
  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);
  const weekStartKey = toDateKey(weekDays[0]);
  const weekEndKey = toDateKey(weekDays[6]);
  const isCurrentWeek = weekStartKey === toDateKey(startOfWeek(new Date()));
  const weekHasToday = todayKey >= weekStartKey && todayKey <= weekEndKey;

  const weekEntries = useMemo(
    () => planEntries.filter(entry => entry.date >= weekStartKey && entry.date <= weekEndKey),
    [planEntries, weekStartKey, weekEndKey]
  );

  const entriesByDate = useMemo(() => {
    const map = new Map<string, PlanEntry[]>();
    for (const entry of weekEntries) {
      const list = map.get(entry.date);
      if (list) list.push(entry);
      else map.set(entry.date, [entry]);
    }
    return map;
  }, [weekEntries]);

  const backlogEntries = useMemo(
    () => planEntries.filter(entry => entry.date < todayKey && entry.status !== 'done'),
    [planEntries, todayKey]
  );

  const backlogGroups = useMemo(() => {
    const map = new Map<string, PlanEntry[]>();
    for (const entry of backlogEntries) {
      const list = map.get(entry.date);
      if (list) list.push(entry);
      else map.set(entry.date, [entry]);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [backlogEntries]);

  const nodeById = useMemo(
    () => new Map(syllabusFlat.map(node => [node.id, node])),
    [syllabusFlat]
  );

  const leafTopics = useMemo(
    () =>
      syllabusFlat.filter(
        node =>
          node.isLeaf &&
          node.children.length === 0 &&
          progress[node.id]?.status !== 'out_of_syllabus'
      ),
    [syllabusFlat, progress]
  );

  const searchResults = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return [] as SyllabusNode[];

    const matches = leafTopics.filter(node => {
      const title = getDisplayTitle(node).toLowerCase();
      const path = node.path.join(' ').replace(/_/g, ' ').toLowerCase();
      return title.includes(term) || path.includes(term);
    });

    matches.sort((a, b) => {
      const titleA = getDisplayTitle(a).toLowerCase();
      const titleB = getDisplayTitle(b).toLowerCase();
      const startsA = titleA.startsWith(term) ? 0 : 1;
      const startsB = titleB.startsWith(term) ? 0 : 1;
      if (startsA !== startsB) return startsA - startsB;
      return titleA.localeCompare(titleB);
    });

    return matches.slice(0, 30);
  }, [query, leafTopics, getDisplayTitle]);

  const plannedCount = weekEntries.length;
  const doneCount = weekEntries.filter(entry => entry.status === 'done').length;
  const donePercent = plannedCount === 0 ? 0 : Math.round((doneCount / plannedCount) * 100);

  const plannedIdsForDay = useMemo(() => {
    if (!addDate) return new Set<string>();
    const entries = entriesByDate.get(addDate) || [];
    return new Set(
      entries
        .map(entry => entry.itemId)
        .filter((itemId): itemId is string => Boolean(itemId))
    );
  }, [addDate, entriesByDate]);

  const todayPlannedIds = useMemo(
    () =>
      new Set(
        planEntries
          .filter(entry => entry.date === todayKey && entry.itemId)
          .map(entry => entry.itemId as string)
      ),
    [planEntries, todayKey]
  );

  const homeRecommendations = useMemo(
    () =>
      getRecommendations({
        tree: syllabusTree,
        progress,
        getDisplayTitle,
        plannedIds: todayPlannedIds,
        limit: 4,
      }),
    [syllabusTree, progress, getDisplayTitle, todayPlannedIds]
  );

  const modalRecommendations = useMemo(() => {
    if (!addDate) return { focus: null, items: [] as ReturnType<typeof getRecommendations>['items'] };
    return getRecommendations({
      tree: syllabusTree,
      progress,
      getDisplayTitle,
      plannedIds: plannedIdsForDay,
      limit: 6,
    });
  }, [addDate, syllabusTree, progress, getDisplayTitle, plannedIdsForDay]);

  const todayEntries = useMemo(
    () => planEntries.filter(entry => entry.date === todayKey),
    [planEntries, todayKey]
  );
  const todaySchedule = useMemo(
    () => buildDaySchedule(todayEntries, dayPlans[todayKey]),
    [todayEntries, dayPlans, todayKey]
  );
  const nowMinute = now.getHours() * 60 + now.getMinutes();
  const nowIndex = todaySchedule.findIndex(slot => slotContains(slot, nowMinute));
  const nextIndex =
    nowIndex === -1
      ? todaySchedule.findIndex(
          slot => slot.startMin !== null && slot.startMin >= nowMinute && slot.entry.status !== 'done'
        )
      : -1;
  const currentSlot = nowIndex >= 0 ? todaySchedule[nowIndex] : null;
  const nextSlot = nextIndex >= 0 ? todaySchedule[nextIndex] : null;

  const entryTitle = (entry: PlanEntry): string => {
    const node = entry.itemId ? nodeById.get(entry.itemId) : undefined;
    return node ? getDisplayTitle(node) : entry.title;
  };

  const entryPath = (entry: PlanEntry): string => {
    const node = entry.itemId ? nodeById.get(entry.itemId) : undefined;
    const path = node ? node.path.slice(0, -1) : entry.path;
    return readablePath(path) || entry.subject;
  };

  const openAdd = (dateKey: string) => {
    setAddDate(dateKey);
    setQuery('');
    setCustomOpen(false);
    setCustomTitle('');
  };

  const closeAdd = () => {
    setAddDate(null);
    setQuery('');
    setCustomOpen(false);
    setCustomTitle('');
  };

  const openTime = (dateKey: string) => {
    const day = dayPlans[dateKey];
    setTimeDate(dateKey);
    setTimeStart(day?.startTime || '');
    setTimeMinutes(day?.studyMinutes ? String(day.studyMinutes) : '');
  };

  const saveTime = async () => {
    if (!timeDate) return;
    const parsed = Number(timeMinutes);
    const minutes = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null;
    try {
      await setDayPlan(timeDate, {
        startTime: timeStart || null,
        studyMinutes: minutes,
      });
      toast.success('Study time saved', { id: 'plan-time' });
      setTimeDate(null);
    } catch {
      toast.error('Could not save study time', { id: 'plan-time' });
    }
  };

  const clearTime = async () => {
    if (!timeDate) return;
    try {
      await setDayPlan(timeDate, { startTime: null, studyMinutes: null });
      toast('Study time cleared', { id: 'plan-time' });
      setTimeDate(null);
    } catch {
      toast.error('Could not clear study time', { id: 'plan-time' });
    }
  };

  const handleAdd = async (node: SyllabusNode) => {
    if (!addDate) return;
    setAddingId(node.id);

    const result = await addPlanEntry({
      date: addDate,
      itemId: node.id,
      title: getDisplayTitle(node),
      subject: node.subject,
      path: node.path.slice(0, -1),
    });

    setAddingId(null);

    if (result === 'ok') {
      toast.success(`Added to ${formatDayShort(addDate)}`, { id: 'plan-add' });
    } else if (result === 'duplicate') {
      toast('Already planned for this day', { id: 'plan-add' });
    } else {
      toast.error('Could not add this topic', { id: 'plan-add' });
    }
  };

  const quickAddToToday = async (node: SyllabusNode) => {
    const result = await addPlanEntry({
      date: todayKey,
      itemId: node.id,
      title: getDisplayTitle(node),
      subject: node.subject,
      path: node.path.slice(0, -1),
    });
    if (result === 'ok') {
      toast.success(`Added to today`, { id: 'plan-quick' });
    } else if (result === 'duplicate') {
      toast('Already planned for today', { id: 'plan-quick' });
    } else {
      toast.error('Could not add this topic', { id: 'plan-quick' });
    }
  };

  const handleAddCustom = async () => {
    if (!addDate) return;
    const title = customTitle.trim();
    if (!title) return;

    setCustomAdding(true);
    const result = await addPlanEntry({
      date: addDate,
      title,
      subject: 'Custom',
      path: ['Custom'],
    });
    setCustomAdding(false);

    if (result === 'ok') {
      toast.success(`Added "${title}" to ${formatDayShort(addDate)}`, { id: 'plan-custom' });
      setCustomOpen(false);
      setCustomTitle('');
    } else if (result === 'duplicate') {
      toast('That topic is already planned for this day', { id: 'plan-custom' });
    } else {
      toast.error('Could not add your topic', { id: 'plan-custom' });
    }
  };

  const handleToggle = async (entry: PlanEntry) => {
    try {
      await togglePlanEntry(entry.id);
    } catch {
      toast.error('Could not update the plan');
    }
  };

  const handleRemove = async (entry: PlanEntry) => {
    try {
      await removePlanEntry(entry.id);
    } catch {
      toast.error('Could not remove this topic');
    }
  };

  const handleMoveToToday = async (entry: PlanEntry) => {
    const result = await movePlanEntry(entry.id, todayKey);
    if (result === 'ok') {
      toast.success('Moved to today', { id: 'plan-move' });
    } else if (result === 'duplicate') {
      toast('This topic is already planned for today', { id: 'plan-move' });
    } else {
      toast.error('Could not move this topic', { id: 'plan-move' });
    }
  };

  const tabClass = (active: boolean) =>
    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold transition-colors ' +
    (active ? 'bg-pink-50 text-pink-600' : 'text-zinc-500 hover:text-zinc-800');

  const timeChipClass = (set: boolean) =>
    'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors ' +
    (set
      ? 'bg-pink-50 text-pink-600 hover:bg-pink-100'
      : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600');

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-pink-600">
            <CalendarDays className="w-3.5 h-3.5" />
            Weekly Planner
          </div>
          <h1 className="text-xl font-bold text-zinc-900 tracking-tight mt-0.5">
            Study Plan
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Plan your week, set your study time, then follow the timetable.
          </p>
        </div>

        <div className="inline-flex self-start rounded-xl border border-zinc-200 bg-white p-0.5 shadow-xs">
          <button onClick={() => setView('week')} className={tabClass(view === 'week')}>
            Week
          </button>
          <button onClick={() => setView('schedule')} className={tabClass(view === 'schedule')}>
            Schedule
          </button>
          <button onClick={() => setView('backlog')} className={tabClass(view === 'backlog')}>
            Backlog
            {backlogEntries.length > 0 && (
              <span className="rounded-full bg-pink-100 px-1.5 py-0.5 text-[9px] font-bold text-pink-600 tabular-nums">
                {backlogEntries.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {view === 'week' && homeRecommendations.items.length > 0 && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-3 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-pink-600">
              <Sparkles className="w-3.5 h-3.5" />
              Recommended for you
            </div>
            {homeRecommendations.focus && (
              <span className="text-[10px] font-medium text-zinc-400">
                Studying {homeRecommendations.focus.title}
              </span>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {homeRecommendations.items.map(rec => (
              <button
                key={rec.node.id}
                onClick={() => quickAddToToday(rec.node)}
                title={rec.reason}
                className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50/60 px-2 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:border-pink-200 hover:bg-pink-50 hover:text-pink-700"
              >
                <Plus className="w-3 h-3 shrink-0" />
                <span className="truncate">{getDisplayTitle(rec.node)}</span>
              </button>
            ))}
          </div>
          {homeRecommendations.items[0] && (
            <p className="mt-2 text-[10px] text-zinc-400">
              {homeRecommendations.items[0].reason} · tap a topic to add it to today
            </p>
          )}
        </div>
      )}

      {view !== 'backlog' && (
        <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setWeekStart(previous => addDays(previous, -7))}
              className="p-2 rounded-xl border border-zinc-200 text-zinc-500 hover:text-pink-600 hover:border-pink-200 hover:bg-pink-50 transition-colors"
              aria-label="Previous week"
              title="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-[150px] text-center px-1">
              <div className="text-sm font-semibold text-zinc-800">
                {formatWeekRange(weekStart)}
              </div>
              <div className="text-[10px] text-zinc-400">
                {plannedCount === 0
                  ? 'Nothing planned yet'
                  : `${plannedCount} topic${plannedCount === 1 ? '' : 's'} · ${doneCount} done`}
              </div>
            </div>
            <button
              onClick={() => setWeekStart(previous => addDays(previous, 7))}
              className="p-2 rounded-xl border border-zinc-200 text-zinc-500 hover:text-pink-600 hover:border-pink-200 hover:bg-pink-50 transition-colors"
              aria-label="Next week"
              title="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex-1 sm:w-32">
              <ProgressBar value={donePercent} height="xs" color="auto" />
            </div>
            <span className="text-[11px] font-bold text-zinc-600 tabular-nums">
              {donePercent}%
            </span>
            {!isCurrentWeek && (
              <button
                onClick={() => setWeekStart(startOfWeek(new Date()))}
                className="px-3 py-1.5 rounded-xl text-[11px] font-semibold text-pink-600 bg-pink-50 hover:bg-pink-100 transition-colors"
              >
                This week
              </button>
            )}
          </div>
        </div>
      )}

      {view === 'week' && (
        <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-xs overflow-hidden divide-y divide-zinc-100">
          {weekDays.map(day => {
            const dateKey = toDateKey(day);
            const entries = entriesByDate.get(dateKey) || [];
            const dayPlan = dayPlans[dateKey];
            const schedule = buildDaySchedule(entries, dayPlan);
            const totalPlanned = schedule.reduce((sum, slot) => sum + slot.minutes, 0);
            const label = dayPlanLabel(dayPlan);
            const isToday = dateKey === todayKey;
            const weekday = day.toLocaleDateString('en-GB', { weekday: 'short' });
            const month = day.toLocaleDateString('en-GB', { month: 'short' });

            return (
              <div
                key={dateKey}
                className={'flex gap-3 sm:gap-4 px-4 py-4 sm:px-5 ' + (isToday ? 'bg-pink-50/40' : '')}
              >
                <div className="w-12 shrink-0 text-center sm:text-left">
                  <div className={'text-[10px] font-bold uppercase tracking-wider ' + (isToday ? 'text-pink-600' : 'text-zinc-400')}>
                    {weekday}
                  </div>
                  <div className={'text-xl font-bold leading-none mt-1 tabular-nums ' + (isToday ? 'text-pink-600' : 'text-zinc-800')}>
                    {day.getDate()}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">{month}</div>
                  {isToday && (
                    <div className="text-[9px] font-bold text-pink-600 mt-1">TODAY</div>
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <button onClick={() => openTime(dateKey)} className={timeChipClass(Boolean(label))}>
                      <Clock className="w-3 h-3" />
                      {label || 'Set study time'}
                    </button>
                    {totalPlanned > 0 && (
                      <span className="text-[10px] text-zinc-400 tabular-nums">
                        {formatDuration(totalPlanned)}
                        {dayPlan?.studyMinutes ? ` / ${formatDuration(dayPlan.studyMinutes)}` : ''}
                      </span>
                    )}
                  </div>

                  {entries.length === 0 ? (
                    <button
                      onClick={() => openAdd(dateKey)}
                      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-400 hover:text-pink-600 hover:bg-pink-50 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add a topic
                    </button>
                  ) : (
                    <>
                      {schedule.map(slot => {
                        const node = slot.entry.itemId ? nodeById.get(slot.entry.itemId) : undefined;
                        return (
                          <PlanRow
                            key={slot.entry.id}
                            title={entryTitle(slot.entry)}
                            path={entryPath(slot.entry)}
                            timeLabel={
                              slot.startMin !== null
                                ? formatClock(slot.startMin)
                                : formatDuration(slot.minutes)
                            }
                            done={slot.entry.status === 'done'}
                            onToggle={() => handleToggle(slot.entry)}
                            onRemove={() => handleRemove(slot.entry)}
                            onOpen={node ? () => navigate('/topic/' + node.id) : undefined}
                            custom={!slot.entry.itemId}
                          />
                        );
                      })}

                      <button
                        onClick={() => openAdd(dateKey)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-400 hover:text-pink-600 hover:bg-pink-50 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add topic
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {view === 'schedule' && (
        <div className="space-y-3">
          {weekHasToday && (
            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs p-3 sm:p-4 flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
                <Clock className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-pink-600">
                  {currentSlot ? 'Now' : nextSlot ? 'Next up' : 'Today'}
                </div>
                <div className="text-sm font-semibold text-zinc-800 truncate">
                  {currentSlot
                    ? entryTitle(currentSlot.entry)
                    : nextSlot
                      ? entryTitle(nextSlot.entry)
                      : todaySchedule.length === 0
                        ? 'Nothing scheduled for today'
                        : 'All caught up for today'}
                </div>
              </div>
              {currentSlot?.endMin != null && (
                <span className="shrink-0 rounded-lg bg-pink-50 px-2 py-1 text-[10px] font-semibold text-pink-600 tabular-nums">
                  until {formatClock(currentSlot.endMin)}
                </span>
              )}
              {!currentSlot && nextSlot?.startMin != null && (
                <span className="shrink-0 rounded-lg bg-zinc-100 px-2 py-1 text-[10px] font-semibold text-zinc-600 tabular-nums">
                  at {formatClock(nextSlot.startMin)}
                </span>
              )}
            </div>
          )}

          {weekDays.map(day => {
            const dateKey = toDateKey(day);
            const entries = entriesByDate.get(dateKey) || [];
            const dayPlan = dayPlans[dateKey];
            const schedule = buildDaySchedule(entries, dayPlan);
            const totalPlanned = schedule.reduce((sum, slot) => sum + slot.minutes, 0);
            const label = dayPlanLabel(dayPlan);
            const isToday = dateKey === todayKey;
            const weekday = day.toLocaleDateString('en-GB', { weekday: 'long' });
            const month = day.toLocaleDateString('en-GB', { month: 'short' });

            let currentIdx = -1;
            let nextIdx = -1;
            if (isToday) {
              currentIdx = schedule.findIndex(slot => slotContains(slot, nowMinute));
              if (currentIdx === -1) {
                nextIdx = schedule.findIndex(
                  slot => slot.startMin !== null && slot.startMin >= nowMinute && slot.entry.status !== 'done'
                );
              }
            }

            return (
              <div
                key={dateKey}
                className={
                  'bg-white rounded-2xl border shadow-xs overflow-hidden ' +
                  (isToday ? 'border-pink-200' : 'border-zinc-200/80')
                }
              >
                <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2.5">
                  <div className="flex items-baseline gap-2">
                    <span className={'text-[11px] font-bold uppercase tracking-wider ' + (isToday ? 'text-pink-600' : 'text-zinc-500')}>
                      {weekday} {day.getDate()} {month}
                    </span>
                    {isToday && (
                      <span className="rounded bg-pink-500 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white">
                        Today
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] text-zinc-400 tabular-nums">
                    {label && <span>{label}</span>}
                    {totalPlanned > 0 && <span>{formatDuration(totalPlanned)} planned</span>}
                    <button
                      onClick={() => openTime(dateKey)}
                      className="rounded-md px-1.5 py-0.5 font-medium text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600 transition-colors"
                    >
                      Edit time
                    </button>
                  </div>
                </div>

                {schedule.length === 0 ? (
                  <div className="px-4 py-3">
                    <button
                      onClick={() => openAdd(dateKey)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 hover:text-pink-600 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add a topic
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-50">
                    {schedule.map((slot, index) => {
                      const node = slot.entry.itemId ? nodeById.get(slot.entry.itemId) : undefined;
                      const done = slot.entry.status === 'done';
                      const isNow = index === currentIdx;
                      const isNext = index === nextIdx;

                      return (
                        <div
                          key={slot.entry.id}
                          className={
                            'flex items-center gap-3 px-4 py-2.5 ' +
                            (isNow ? 'bg-pink-50/60' : '')
                          }
                        >
                          <div className="w-20 shrink-0 text-right sm:w-24">
                            <div className={'text-[11px] font-semibold tabular-nums ' + (isNow ? 'text-pink-600' : 'text-zinc-700')}>
                              {slot.startMin !== null ? formatClock(slot.startMin) : 'Any time'}
                            </div>
                            <div className="text-[9px] text-zinc-400 tabular-nums">
                              {slot.endMin !== null
                                ? `to ${formatClock(slot.endMin)}`
                                : formatDuration(slot.minutes)}
                            </div>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {isNow && (
                                <span className="shrink-0 rounded bg-pink-500 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-white">
                                  Now
                                </span>
                              )}
                              {isNext && (
                                <span className="shrink-0 rounded bg-zinc-200 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-zinc-600">
                                  Next
                                </span>
                              )}
                              {node ? (
                                <button
                                  onClick={() => navigate('/topic/' + node.id)}
                                  className={
                                    'truncate text-left text-xs font-medium transition-colors hover:text-pink-600 ' +
                                    (done ? 'line-through text-zinc-400' : 'text-zinc-800')
                                  }
                                  title={entryTitle(slot.entry)}
                                >
                                  {entryTitle(slot.entry)}
                                </button>
                              ) : (
                                <span
                                  className={
                                    'truncate text-xs font-medium ' +
                                    (done ? 'line-through text-zinc-400' : 'text-zinc-800')
                                  }
                                >
                                  {entryTitle(slot.entry)}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[10px] text-zinc-400">
                              {entryPath(slot.entry)}
                            </div>
                          </div>

                          <button
                            role="checkbox"
                            aria-checked={done}
                            aria-label={done ? `Mark ${entryTitle(slot.entry)} as not done` : `Mark ${entryTitle(slot.entry)} as done`}
                            onClick={() => handleToggle(slot.entry)}
                            className={
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ' +
                              (done
                                ? 'bg-pink-500 border-pink-500 text-white'
                                : 'border-zinc-300 bg-white hover:border-pink-400')
                            }
                          >
                            {done && <Check className="w-3 h-3" strokeWidth={3} />}
                          </button>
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

      {view === 'backlog' && (
        <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-xs overflow-hidden">
          {backlogEntries.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-2xl bg-zinc-50 text-zinc-300">
                <Inbox className="w-5 h-5" />
              </div>
              <p className="mt-3 text-xs font-semibold text-zinc-700">No backlog</p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                Anything you miss will show up here, ready to move forward.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-zinc-100">
              {backlogGroups.map(([dateKey, entries]) => (
                <div key={dateKey} className="px-4 sm:px-5 py-4">
                  <div className="flex items-center justify-between gap-3 mb-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      {formatDayShort(dateKey)}
                    </div>
                    <div className="text-[10px] text-zinc-400 tabular-nums">
                      {entries.length} left
                    </div>
                  </div>

                  <div className="space-y-1">
                    {entries.map(entry => {
                      const node = entry.itemId ? nodeById.get(entry.itemId) : undefined;
                      return (
                        <PlanRow
                          key={entry.id}
                          title={entryTitle(entry)}
                          path={entryPath(entry)}
                          done={false}
                          onToggle={() => handleToggle(entry)}
                          onRemove={() => handleRemove(entry)}
                          onOpen={node ? () => navigate('/topic/' + node.id) : undefined}
                          custom={!entry.itemId}
                          moveLabel="Move to today"
                          onMove={() => handleMoveToToday(entry)}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <Modal
        isOpen={Boolean(addDate)}
        onClose={closeAdd}
        title={addDate ? `Add to ${formatDayLong(addDate)}` : 'Add topic'}
        size="lg"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              autoFocus
              placeholder="Search topics, subjects or papers..."
              aria-label="Search syllabus topics"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-zinc-200 bg-zinc-50/50 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100 transition-all"
            />
          </div>

          {query.trim() === '' ? (
            <div className="max-h-80 overflow-y-auto -mx-1 px-1">
              {modalRecommendations.items.length > 0 ? (
                <>
                  <div className="flex items-center justify-between gap-2 px-2 pb-1">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-pink-600">
                      <Sparkles className="w-3 h-3" />
                      Recommended for you
                    </div>
                    {modalRecommendations.focus && (
                      <span className="text-[10px] text-zinc-400">
                        Studying {modalRecommendations.focus.title}
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5">
                    {modalRecommendations.items.map(rec => {
                      const added = plannedIdsForDay.has(rec.node.id);
                      const adding = addingId === rec.node.id;
                      return (
                        <button
                          key={rec.node.id}
                          onClick={() => handleAdd(rec.node)}
                          disabled={added || adding}
                          className={
                            'w-full flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors ' +
                            (added ? 'opacity-60' : 'hover:bg-zinc-50')
                          }
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold text-zinc-800 truncate">
                              {getDisplayTitle(rec.node)}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {rec.reason} · {readablePath(rec.node.path.slice(0, -1))}
                            </div>
                          </div>
                          <span
                            className={
                              'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ' +
                              (added
                                ? 'bg-emerald-50 text-emerald-600'
                                : 'bg-pink-50 text-pink-600')
                            }
                          >
                            {added ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : adding ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Plus className="w-3.5 h-3.5" />
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="py-10 text-center text-xs text-zinc-400 space-y-1">
                  <Search className="w-5 h-5 mx-auto text-zinc-300" />
                  <p>Type to search the full syllabus.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto -mx-1 px-1">
              {searchResults.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-400 space-y-1">
                  <Search className="w-5 h-5 mx-auto text-zinc-300" />
                  <p>No matching topics.</p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  {searchResults.map(node => {
                    const added = plannedIdsForDay.has(node.id);
                    const adding = addingId === node.id;
                    return (
                      <button
                        key={node.id}
                        onClick={() => handleAdd(node)}
                        disabled={added || adding}
                        className={
                          'w-full flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors ' +
                          (added ? 'opacity-60' : 'hover:bg-zinc-50')
                        }
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-zinc-800 truncate">
                            {getDisplayTitle(node)}
                          </div>
                          <div className="text-[10px] text-zinc-400 truncate">
                            {readablePath(node.path.slice(0, -1)) || node.subject}
                          </div>
                        </div>
                        <span
                          className={
                            'flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ' +
                            (added
                              ? 'bg-emerald-50 text-emerald-600'
                              : 'bg-pink-50 text-pink-600')
                          }
                        >
                          {added ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : adding ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Plus className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/50 p-3">
            {!customOpen ? (
              <button
                onClick={() => setCustomOpen(true)}
                className="flex w-full items-center gap-3 text-left"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-zinc-200 bg-white text-pink-600">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-zinc-800">
                    Write your own topic
                  </span>
                  <span className="block text-[10px] text-zinc-400">
                    Not in the syllabus? Add it just for this day.
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 shrink-0 text-zinc-300" />
              </button>
            ) : (
              <form
                onSubmit={event => {
                  event.preventDefault();
                  handleAddCustom();
                }}
                className="space-y-2"
              >
                <label
                  htmlFor="custom-topic-title"
                  className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
                >
                  Your own topic
                </label>
                <input
                  id="custom-topic-title"
                  value={customTitle}
                  onChange={event => setCustomTitle(event.target.value)}
                  maxLength={120}
                  autoFocus
                  placeholder="e.g. UP Special: Local self-government"
                  className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCustomOpen(false);
                      setCustomTitle('');
                    }}
                    className="rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={!customTitle.trim() || customAdding}
                    className="rounded-lg bg-pink-500 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-pink-600 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {customAdding ? 'Adding...' : 'Add to this day'}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-zinc-100 pt-3">
            <p className="text-[10px] text-zinc-400">
              Tap a topic to add it to this day.
            </p>
            <button
              onClick={closeAdd}
              className="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-semibold hover:bg-zinc-800 transition-colors"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(timeDate)}
        onClose={() => setTimeDate(null)}
        title={timeDate ? `Study time · ${formatDayLong(timeDate)}` : 'Study time'}
        size="sm"
      >
        <div className="space-y-4">
          <p className="text-[11px] text-zinc-400 leading-relaxed">
            Optional. Set how long you have and when you want to start — the timetable will lay out
            your topics for you.
          </p>

          <div>
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Available time
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[30, 60, 90, 120, 180].map(minutes => {
                const active = timeMinutes === String(minutes);
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => setTimeMinutes(String(minutes))}
                    className={
                      'rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ' +
                      (active
                        ? 'border-pink-300 bg-pink-50 text-pink-600'
                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300')
                    }
                  >
                    {formatDuration(minutes)}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <input
                type="number"
                min={5}
                step={5}
                value={timeMinutes}
                onChange={event => setTimeMinutes(event.target.value)}
                placeholder="Custom"
                aria-label="Available minutes"
                className="w-24 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100"
              />
              <span className="text-[11px] text-zinc-400">minutes</span>
            </div>
          </div>

          <div>
            <label
              htmlFor="study-start-time"
              className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-zinc-400"
            >
              Start time (optional)
            </label>
            <input
              id="study-start-time"
              type="time"
              value={timeStart}
              onChange={event => setTimeStart(event.target.value)}
              className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 focus:outline-none focus:border-pink-400 focus:ring-2 focus:ring-pink-100"
            />
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
            <button
              onClick={clearTime}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              Clear
            </button>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setTimeDate(null)}
                className="rounded-lg px-3 py-1.5 text-[11px] font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
              >
                Cancel
              </button>
              <button
                onClick={saveTime}
                className="rounded-lg bg-pink-500 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-pink-600"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
