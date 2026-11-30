import { memo, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, ChevronDown, Search, CornerDownRight, Sparkles } from 'lucide-react';
import type { SyllabusNode, ItemStatus } from '../../types';
import { useStudyStore } from '../../store/studyStore';
import { buildStatsMap } from '../../utils/progress';
import { ProgressBar } from '../ui/ProgressBar';
import { StatusMenu, StatusLegend } from '../ui/StatusMenu';
import { STATUS_META } from '../../utils/status';

interface SyllabusExplorerProps {
  root: SyllabusNode;
}

type StatusFilter = 'all' | ItemStatus;

const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'not_started', label: 'Not started' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'completed', label: 'Completed' },
  { id: 'out_of_syllabus', label: 'Out of syllabus' },
];

const FILTER_ACTIVE: Record<StatusFilter, string> = {
  all: 'bg-zinc-800 text-white border-zinc-800',
  not_started: 'bg-zinc-600 text-white border-zinc-600',
  in_progress: 'bg-amber-500 text-white border-amber-500',
  completed: 'bg-emerald-500 text-white border-emerald-500',
  out_of_syllabus: 'bg-rose-500 text-white border-rose-500',
};

const FILTER_DOT: Record<StatusFilter, string> = {
  all: 'bg-zinc-400',
  not_started: STATUS_META.not_started.dot,
  in_progress: STATUS_META.in_progress.dot,
  completed: STATUS_META.completed.dot,
  out_of_syllabus: STATUS_META.out_of_syllabus.dot,
};

function loadExpanded(key: string, rootId: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const arr = JSON.parse(raw) as string[];
      if (Array.isArray(arr) && arr.length > 0) return new Set(arr);
    }
  } catch {
    // ignore
  }
  return new Set([rootId]);
}

function branchPercentBadge(percent: number): string {
  if (percent >= 100) return 'bg-emerald-100 text-emerald-700';
  if (percent > 0) return 'bg-amber-100 text-amber-700';
  return 'bg-zinc-100 text-zinc-500';
}

/** Single row of the explorer tree. Chevron expands inline; title opens focused context. */
const ExplorerRow = memo(function ExplorerRow({
  node,
  isExpanded,
  onToggle,
  percent,
}: {
  node: SyllabusNode;
  isExpanded: boolean;
  onToggle: (id: string) => void;
  percent?: number;
}) {
  const navigate = useNavigate();
  const { progress, getDisplayTitle, updateItemStatus, user } = useStudyStore();
  const isAdmin = user?.role === 'admin';
  const isLeaf = node.children.length === 0;
  const status = progress[node.id]?.status || 'not_started';
  const meta = STATUS_META[status] || STATUS_META.not_started;

  const handleTitleClick = () => {
    if (isLeaf) navigate('/topic/' + node.id);
    else navigate('/node/' + node.id);
  };

  return (
    <div
      className={
        'group flex items-center gap-1.5 sm:gap-2 rounded-xl border-l-4 pr-1.5 sm:pr-2 py-1.5 transition-colors hover:bg-zinc-50/80 ' +
        (isLeaf ? meta.row + ' ' + meta.accent : 'border-l-transparent')
      }
    >
      {/* Expand / collapse control, or the status colour dot for leaves */}
      {!isLeaf ? (
        <button
          onClick={() => onToggle(node.id)}
          aria-label={isExpanded ? 'Collapse' : 'Expand'}
          aria-expanded={isExpanded}
          className="p-1.5 -my-0.5 rounded-lg text-zinc-400 hover:text-pink-600 hover:bg-pink-50 transition-colors flex-shrink-0"
        >
          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      ) : (
        <span className="w-6 flex justify-center flex-shrink-0" aria-hidden>
          <span className={'w-2.5 h-2.5 rounded-full ' + meta.dot} />
        </span>
      )}

      {/* Title — opens focused detail/context */}
      <button
        onClick={handleTitleClick}
        title={getDisplayTitle(node)}
        className={
          'flex-1 min-w-0 text-left text-[13px] rounded px-1 py-0.5 transition-colors ' +
          (isLeaf
            ? 'font-medium hover:text-pink-600 ' +
              (status === 'out_of_syllabus'
                ? 'text-zinc-400 line-through'
                : status === 'completed'
                  ? 'text-zinc-600'
                  : 'text-zinc-700')
            : 'font-semibold text-zinc-800 hover:text-pink-600')
        }
      >
        <span className="break-words">{getDisplayTitle(node)}</span>
        {node.isStateSpecific && (
          <span className="ml-1.5 align-middle text-[9px] font-bold bg-blue-50 text-blue-600 border border-blue-100 px-1 py-px rounded">
            UP
          </span>
        )}
      </button>

      {/* Branch completion badge */}
      {!isLeaf && percent !== undefined && (
        <span
          className={
            'text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums flex-shrink-0 ' +
            branchPercentBadge(percent)
          }
        >
          {percent}%
        </span>
      )}

      {/* One-tap status picker for every topic */}
      {isLeaf && (
        <StatusMenu
          status={status}
          disabled={isAdmin}
          onChange={newStatus => updateItemStatus(node.id, newStatus, node.displayTitle)}
        />
      )}

      {/* Leaf open affordance */}
      {isLeaf && (
        <button
          onClick={handleTitleClick}
          aria-label="Open study item"
          className="p-1 rounded-md text-zinc-300 hover:text-pink-600 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity flex-shrink-0"
        >
          <CornerDownRight className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
});

interface FlatEntry {
  node: SyllabusNode;
  depth: number;
  ancestors: string[];
}

/**
 * Expandable syllabus explorer (VS Code Explorer interaction principle,
 * original visual design): folders expand inline, depth is fully preserved
 * and dynamic — no hardcoded level limit, no per-level page navigation.
 *
 * Status colours:
 *   grey = not started, amber = in progress, green = completed, rose = out of syllabus.
 */
export function SyllabusExplorer({ root }: SyllabusExplorerProps) {
  const navigate = useNavigate();
  const { progress, getDisplayTitle } = useStudyStore();
  const storageKey = 'explorer_expanded_' + root.id;

  const [expanded, setExpanded] = useState<Set<string>>(() => loadExpanded(storageKey, root.id));
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Reset expansion memory only when switching to a different root.
  useEffect(() => {
    setExpanded(loadExpanded(storageKey, root.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root.id]);

  // Persist expansion (context preservation when returning to a subject).
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify([...expanded].slice(0, 500)));
    } catch {
      // ignore
    }
  }, [expanded, storageKey]);

  const statsMap = useMemo(() => buildStatsMap(root, progress), [root, progress]);

  const toggle = (id: string) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    const all = new Set<string>();
    const walk = (n: SyllabusNode) => {
      if (n.children.length > 0) {
        all.add(n.id);
        n.children.forEach(walk);
      }
    };
    walk(root);
    all.add(root.id);
    setExpanded(all);
  };

  const collapseAll = () => setExpanded(new Set([root.id]));

  const searching = query.trim().length >= 2;
  const q = query.trim().toLowerCase();

  const entries: FlatEntry[] = useMemo(() => {
    const out: FlatEntry[] = [];
    const matchIds = new Set<string>();

    if (searching) {
      const walk = (n: SyllabusNode): boolean => {
        const selfMatch =
          n.displayTitle.toLowerCase().includes(q) || n.title.replace(/_/g, ' ').toLowerCase().includes(q);
        let childMatch = false;
        for (const c of n.children) {
          if (walk(c)) childMatch = true;
        }
        if (selfMatch || childMatch) matchIds.add(n.id);
        return selfMatch || childMatch;
      };
      walk(root);
    }

    const matchesStatus = (n: SyllabusNode): boolean => {
      if (statusFilter === 'all') return true;
      if (n.children.length === 0) {
        return (progress[n.id]?.status || 'not_started') === statusFilter;
      }
      return true;
    };

    const walk = (n: SyllabusNode, depth: number, ancestors: string[]) => {
      if (n.id !== root.id) {
        if (searching && !matchIds.has(n.id)) return;
        if (!matchesStatus(n)) {
          // Still descend: a branch failing the leaf filter may contain matches.
          if (n.children.length > 0) {
            const force = searching;
            if (force || expanded.has(n.id)) {
              n.children.forEach(c => walk(c, depth + 1, [...ancestors, n.id]));
            }
          }
          return;
        }
        out.push({ node: n, depth, ancestors });
      }
      const isOpen = n.id === root.id ? true : searching ? true : expanded.has(n.id);
      if (isOpen && n.children.length > 0) {
        n.children.forEach(c => walk(c, n.id === root.id ? 0 : depth + 1, [...ancestors, n.id]));
      }
    };

    root.children.forEach(c => walk(c, 0, [root.id]));
    return out;
  }, [root, expanded, searching, q, statusFilter, progress]);

  const rootStats = statsMap.get(root.id);

  const filterCounts: Record<StatusFilter, number> = {
    all: rootStats?.total ?? 0,
    not_started: rootStats?.notStarted ?? 0,
    in_progress: rootStats?.inProgress ?? 0,
    completed: rootStats?.completed ?? 0,
    out_of_syllabus: rootStats?.outOfSyllabus ?? 0,
  };

  return (
    <div className="space-y-3">
      {/* Header: context, legend and filters */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-zinc-200/80 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-zinc-900 tracking-tight break-words">
              {getDisplayTitle(root)}
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {rootStats
                ? `${rootStats.completed} of ${rootStats.active} done · ${rootStats.inProgress} in progress · ${rootStats.outOfSyllabus} excluded`
                : ''}
            </p>
          </div>
          {rootStats && (
            <div className="text-right flex-shrink-0">
              <span className="text-xl font-extrabold text-zinc-900">{rootStats.percentage}%</span>
            </div>
          )}
        </div>
        {rootStats && <ProgressBar value={rootStats.percentage} height="sm" color="auto" />}

        {/* Status legend — explains the colour language */}
        <div className="flex items-center justify-between gap-3 flex-wrap rounded-xl bg-zinc-50/80 border border-zinc-100 px-3 py-2">
          <StatusLegend />
          <span className="inline-flex items-center gap-1 text-[10px] text-zinc-400">
            <Sparkles className="w-3 h-3 text-pink-400" />
            Tap a coloured status chip to mark a topic
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Filter within this section…"
              className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 rounded-lg border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-pink-200 focus:border-pink-400"
            />
          </div>
          <button
            onClick={expandAll}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-zinc-200 text-zinc-600 hover:border-zinc-300"
          >
            Expand all
          </button>
          <button
            onClick={collapseAll}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-medium border border-zinc-200 text-zinc-600 hover:border-zinc-300"
          >
            Collapse
          </button>
        </div>

        {/* Colour-coded filter chips with live counts */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {FILTERS.map(f => {
            const active = statusFilter === f.id;
            const count = filterCounts[f.id];
            return (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                className={
                  'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors ' +
                  (active
                    ? FILTER_ACTIVE[f.id]
                    : 'bg-white border-zinc-200 text-zinc-600 hover:bg-zinc-50 hover:border-zinc-300')
                }
              >
                <span className={'w-1.5 h-1.5 rounded-full ' + (active ? 'bg-white/80' : FILTER_DOT[f.id])} />
                <span>{f.label}</span>
                <span className={'tabular-nums ' + (active ? 'opacity-80' : 'text-zinc-400')}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tree */}
      <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-xs px-2 sm:px-3 py-2">
        {entries.length === 0 ? (
          <div className="py-10 text-center text-xs text-zinc-400">
            {searching ? `No matches for "${query}" in this section.` : 'No topics matching filter.'}
            <div>
              <button
                onClick={() => navigate('/search')}
                className="text-pink-600 font-medium hover:underline mt-1"
              >
                Try global search
              </button>
            </div>
          </div>
        ) : (
          entries.map(({ node, depth }) => {
            const isBranch = node.children.length > 0;
            const isOpen = searching ? true : expanded.has(node.id);
            const st = statsMap.get(node.id);
            // Cap visual indentation on mobile for extreme depth.
            const cappedDepth = Math.min(depth, 5);
            return (
              <div key={node.id}>
                <div className="flex items-start gap-1">
                  <div className="flex-1 min-w-0" style={{ marginLeft: cappedDepth * 10 }}>
                    <ExplorerRow
                      node={node}
                      isExpanded={isOpen}
                      onToggle={toggle}
                      percent={isBranch && st ? st.percentage : undefined}
                    />
                    {isBranch && st && (
                      <div className="flex items-center gap-2 pr-2 pb-1.5" style={{ paddingLeft: 40 }}>
                        <ProgressBar value={st.percentage} height="xs" color="auto" className="max-w-[140px]" />
                        <span className="text-[10px] text-zinc-400 font-medium whitespace-nowrap">
                          {st.completed}/{st.active} done
                          {st.inProgress > 0 && ` · ${st.inProgress} doing`}
                          {st.outOfSyllabus > 0 && (
                            <span className="text-rose-400"> · {st.outOfSyllabus} skipped</span>
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
