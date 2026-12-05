import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Loader2,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useStudyStore } from '../store/studyStore';
import { Modal } from '../components/ui/Modal';
import { ProgressBar } from '../components/ui/ProgressBar';
import type { PlanEntry, SyllabusNode } from '../types';
import {
  addDays,
  formatDayLong,
  formatDayShort,
  formatWeekRange,
  getWeekDays,
  startOfWeek,
  toDateKey,
} from '../utils/plan';

type PlanView = 'week' | 'backlog';

function readablePath(path: string[]): string {
  const parts = path
    .filter(Boolean)
    .map(part => part.replace(/_/g, ' '));

  if (parts.length <= 3) return parts.join(' › ');
  return [parts[0], ...parts.slice(-2)].join(' › ');
}

interface PlanRowProps {
  title: string;
  path: string;
  done: boolean;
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
    syllabusFlat,
    progress,
    addPlanEntry,
    togglePlanEntry,
    movePlanEntry,
    removePlanEntry,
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

  const todayKey = toDateKey(new Date());
  const weekDays = useMemo(() => getWeekDays(weekStart), [weekStart]);
  const weekStartKey = toDateKey(weekDays[0]);
  const weekEndKey = toDateKey(weekDays[6]);
  const isCurrentWeek = weekStartKey === toDateKey(startOfWeek(new Date()));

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

    if (!term) {
      return leafTopics
        .filter(node => progress[node.id]?.status === 'in_progress')
        .slice(0, 8);
    }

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
  }, [query, leafTopics, progress, getDisplayTitle]);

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
            Pick a few topics for each day, then tick them off as you go.
          </p>
        </div>

        <div className="inline-flex self-start rounded-xl border border-zinc-200 bg-white p-0.5 shadow-xs">
          <button onClick={() => setView('week')} className={tabClass(view === 'week')}>
            Week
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

      {view === 'week' ? (
        <>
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

          <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-xs overflow-hidden divide-y divide-zinc-100">
            {weekDays.map(day => {
              const dateKey = toDateKey(day);
              const entries = entriesByDate.get(dateKey) || [];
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
                        {entries.map(entry => {
                          const node = entry.itemId ? nodeById.get(entry.itemId) : undefined;
                          return (
                            <PlanRow
                              key={entry.id}
                              title={entryTitle(entry)}
                              path={entryPath(entry)}
                              done={entry.status === 'done'}
                              onToggle={() => handleToggle(entry)}
                              onRemove={() => handleRemove(entry)}
                              onOpen={node ? () => navigate('/topic/' + node.id) : undefined}
                              custom={!entry.itemId}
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
        </>
      ) : (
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

          <div className="max-h-80 overflow-y-auto -mx-1 px-1">
            {query.trim() === '' && searchResults.length > 0 && (
              <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                In progress
              </div>
            )}

            {searchResults.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-400 space-y-1">
                <Search className="w-5 h-5 mx-auto text-zinc-300" />
                <p>
                  {query.trim()
                    ? 'No matching topics.'
                    : 'Type to search the full syllabus.'}
                </p>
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
    </div>
  );
}
