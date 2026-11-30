import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Layers,
  ListChecks,
  CornerDownRight,
  Search,
  X,
} from 'lucide-react';
import type { ItemStatus, SyllabusNode } from '../../types';
import { useStudyStore } from '../../store/studyStore';
import { buildStatsMap } from '../../utils/progress';
import { ProgressBar } from '../ui/ProgressBar';
import { StatusMenu, StatusLegend, BulkStatusMenu } from '../ui/StatusMenu';
import { STATUS_META, countLeaves } from '../../utils/status';

interface SyllabusNavigatorProps {
  root: SyllabusNode;
}

/** Human label for a node at each level of the real syllabus tree. */
function nodeKindLabel(node: SyllabusNode): string {
  if (node.depth === 0) return 'Exam stage';
  if (node.depth === 1) return 'Paper';
  if (node.depth === 2) return 'Subject';
  if (node.depth === 3) return 'Major topic';
  if (node.depth === 4) return 'Topic';
  if (node.depth === 5) return 'Subtopic';
  if (node.depth === 6) return 'Group';
  if (node.depth === 7) return 'Point';
  return 'Fact';
}

/** What the direct children of this section are called. */
function childKindLabel(node: SyllabusNode): string {
  if (node.depth === 0) return 'Papers';
  if (node.depth === 1) return 'Subjects';
  if (node.depth === 2) return 'Major topics';
  if (node.depth === 3) return 'Topics';
  if (node.depth === 4) return 'Subtopics';
  if (node.depth === 5) return 'Groups';
  if (node.depth === 6) return 'Points';
  return 'Facts';
}

function percentBadgeClass(percent: number): string {
  if (percent >= 100) return 'bg-emerald-100 text-emerald-700';
  if (percent > 0) return 'bg-amber-100 text-amber-700';
  return 'bg-zinc-100 text-zinc-500';
}

/** "1 Subtopic" / "7 Subtopics" without awkward plurals. */
function plural(label: string, count: number): string {
  return count === 1 ? label.replace(/s$/, '') : label;
}

function routeFor(node: SyllabusNode): string {
  if (node.depth === 0) return '/stage/' + node.id;
  if (node.children.length === 0) return '/topic/' + node.id;
  return '/node/' + node.id;
}

/**
 * The smallest unit in the syllabus. Tapping the row opens the status picker
 * right here — no page change — while the arrow opens the notes/revision page.
 */
function TopicRow({
  leaf,
  via,
  isFirst,
  isLast,
}: {
  leaf: SyllabusNode;
  via: SyllabusNode | null;
  isFirst: boolean;
  isLast: boolean;
}) {
  const navigate = useNavigate();
  const { progress, getDisplayTitle, updateItemStatus, user } = useStudyStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const isAdmin = user?.role === 'admin';
  const status = progress[leaf.id]?.status || 'not_started';
  const meta = STATUS_META[status];

  return (
    <div
      onClick={() => {
        if (!isAdmin) setMenuOpen(true);
      }}
      title={isAdmin ? undefined : 'Tap to mark this topic'}
      className={
        'group flex items-center gap-2.5 px-3 sm:px-4 py-2.5 border-l-4 transition-colors hover:bg-zinc-50/80 ' +
        meta.row +
        ' ' +
        meta.accent +
        (isFirst ? ' rounded-t-2xl' : '') +
        (isLast ? ' rounded-b-2xl' : '') +
        (!isFirst ? ' border-t border-t-zinc-100' : '') +
        (isAdmin ? '' : ' cursor-pointer')
      }
    >
      <span className={'w-2.5 h-2.5 rounded-full flex-shrink-0 ' + meta.dot} />
      <div className="flex-1 min-w-0 px-1 py-0.5">
        {via && (
          <span className="block text-[9px] font-bold uppercase tracking-wider text-zinc-400 mb-0.5">
            {getDisplayTitle(via)}
          </span>
        )}
        <span
          className={
            'text-[13px] break-words ' +
            (status === 'out_of_syllabus'
              ? 'line-through text-zinc-400'
              : status === 'completed'
                ? 'text-zinc-600'
                : 'text-zinc-700 font-medium')
          }
        >
          {getDisplayTitle(leaf)}
        </span>
        {leaf.isStateSpecific && (
          <span className="ml-1.5 align-middle text-[9px] font-bold bg-blue-50 text-blue-600 border border-blue-100 px-1 py-px rounded">
            UP
          </span>
        )}
      </div>
      <StatusMenu
        status={status}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        disabled={isAdmin}
        onChange={newStatus => updateItemStatus(leaf.id, newStatus, leaf.displayTitle)}
      />
      <button
        onClick={event => {
          event.stopPropagation();
          navigate('/topic/' + leaf.id);
        }}
        aria-label="Open notes and revisions"
        title="Notes & revisions"
        className="p-1 rounded-md text-zinc-300 hover:text-pink-600 hover:bg-white transition-colors flex-shrink-0"
      >
        <CornerDownRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

export function SyllabusNavigator({ root }: SyllabusNavigatorProps) {
  const navigate = useNavigate();
  const {
    progress,
    getDisplayTitle,
    updateItemStatus,
    bulkUpdateStatus,
    user,
    syllabusTree,
    syllabusFlat,
  } = useStudyStore();
  const isAdmin = user?.role === 'admin';

  const statsMap = useMemo(() => buildStatsMap(root, progress), [root, progress]);
  const rootStats = statsMap.get(root.id);

  const handleBulk = async (node: SyllabusNode, status: ItemStatus) => {
    const changed = await bulkUpdateStatus(node, status);
    if (changed > 0) {
      toast.success(
        `${changed} ${changed === 1 ? 'topic' : 'topics'} marked as ${STATUS_META[status].label.toLowerCase()}`
      );
    }
  };

  /**
   * Split the direct children into what deserves its own browsing card and what
   * can be marked right here. A branch that only wraps a single leaf is shown as
   * that leaf (with the branch name as context) instead of adding an extra click.
   */
  const { sections, topicRows } = useMemo(() => {
    const sectionList: SyllabusNode[] = [];
    const rows: { leaf: SyllabusNode; via: SyllabusNode | null }[] = [];

    for (const child of root.children) {
      if (child.children.length === 0) {
        rows.push({ leaf: child, via: null });
      } else if (child.children.length === 1 && child.children[0].children.length === 0) {
        rows.push({ leaf: child.children[0], via: child });
      } else {
        sectionList.push(child);
      }
    }

    return { sections: sectionList, topicRows: rows };
  }, [root]);

  // Find anything inside this section without expanding the whole tree.
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const searching = needle.length >= 2;

  const results = useMemo(() => {
    if (!searching) return [] as { node: SyllabusNode; trail: SyllabusNode[] }[];
    const found: { node: SyllabusNode; trail: SyllabusNode[] }[] = [];

    const walk = (node: SyllabusNode, trail: SyllabusNode[]) => {
      if (found.length >= 60) return;
      const title = getDisplayTitle(node).toLowerCase();
      const raw = node.title.replace(/_/g, ' ').toLowerCase();
      if (title.includes(needle) || raw.includes(needle)) {
        found.push({ node, trail });
      }
      for (const child of node.children) walk(child, [...trail, node]);
    };

    for (const child of root.children) walk(child, [root]);
    return found;
  }, [root, searching, needle, getDisplayTitle]);

  /**
   * "Up" must land on a page that actually renders. Pass-through levels (a node
   * with a single branch child) redirect onward, so they are skipped here too.
   */
  const upNode = useMemo(() => {
    if (!root.parentId) return null;
    let current = syllabusFlat.find(n => n.id === root.parentId) ?? null;
    while (
      current &&
      current.depth > 0 &&
      current.children.length === 1 &&
      current.children[0].children.length > 0
    ) {
      const parentId: string | undefined = current.parentId;
      current = parentId ? syllabusFlat.find(n => n.id === parentId) ?? null : null;
    }
    return current;
  }, [root.parentId, syllabusFlat]);

  const siblings = upNode ? upNode.children : syllabusTree;

  // The sibling entry may be root itself or the pass-through chain leading to it.
  const containsNode = (node: SyllabusNode, id: string): boolean =>
    node.id === id || node.children.some(child => containsNode(child, id));

  const siblingIndex = siblings.findIndex(node => containsNode(node, root.id));
  const previous = siblingIndex > 0 ? siblings[siblingIndex - 1] : null;
  const next = siblingIndex >= 0 && siblingIndex < siblings.length - 1 ? siblings[siblingIndex + 1] : null;

  const upPath = upNode ? routeFor(upNode) : '/dashboard';
  const upLabel = upNode ? getDisplayTitle(upNode) : 'Dashboard';

  return (
    <div className="space-y-4">
      {/* Section identity + progress */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-zinc-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-bold text-pink-600 bg-pink-50 border border-pink-100 px-2 py-0.5 rounded-md uppercase tracking-wider">
                {nodeKindLabel(root)}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight break-words">
              {getDisplayTitle(root)}
            </h1>
            {rootStats && (
              <p className="text-[11px] text-zinc-400">
                {sections.length > 0 && `${sections.length} ${plural('sections', sections.length).toLowerCase()} · `}
                {topicRows.length > 0 && `${topicRows.length} ${plural('topics', topicRows.length).toLowerCase()} · `}
                {rootStats.completed}/{rootStats.active} done · {rootStats.inProgress} in progress ·{' '}
                {rootStats.outOfSyllabus} excluded
              </p>
            )}
          </div>
          {rootStats && (
            <div className="text-right flex-shrink-0">
              <div className="text-3xl sm:text-4xl font-extrabold text-zinc-900 tracking-tight">
                {rootStats.percentage}%
              </div>
              <div className="text-[10px] font-medium text-zinc-400 uppercase tracking-wider">
                complete
              </div>
            </div>
          )}
        </div>
        <div className="flex items-center gap-3">
          {rootStats && <ProgressBar value={rootStats.percentage} height="md" color="auto" className="flex-1" />}
          {!isAdmin && root.children.length > 0 && (
            <BulkStatusMenu
              count={countLeaves(root)}
              onApply={status => handleBulk(root, status)}
            />
          )}
        </div>
      </div>

      {/* Dedicated subtopics panel */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-zinc-200/80 shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
          <div>
            <h2 className="text-sm font-bold text-zinc-800 uppercase tracking-wider">
              {childKindLabel(root)} in {getDisplayTitle(root)}
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {sections.length > 0
                ? `Open a ${nodeKindLabel(sections[0]).toLowerCase()} to browse what is inside`
                : 'Tap a status chip to mark each topic'}
            </p>
          </div>
          <span className="text-[10px] font-bold text-zinc-500 bg-zinc-100 px-2 py-1 rounded-md tabular-nums flex-shrink-0">
            {root.children.length}
          </span>
        </div>

        {/* Jump straight to any topic inside this section */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={`Find anything inside ${getDisplayTitle(root)}…`}
            className="w-full pl-9 pr-9 py-2 bg-zinc-50 rounded-xl border border-zinc-200 text-xs focus:outline-none focus:ring-2 focus:ring-pink-200 focus:border-pink-400"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 hover:bg-zinc-200/60"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {searching ? (
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              {results.length} {results.length === 1 ? 'match' : 'matches'} inside this section
            </div>
            {results.length === 0 ? (
              <div className="py-10 text-center text-xs text-zinc-400">
                Nothing here matches “{query.trim()}”.
              </div>
            ) : (
              <div className="rounded-2xl border border-zinc-200/90 divide-y divide-zinc-100 overflow-hidden">
                {results.map(({ node: item, trail }) => {
                  const isLeaf = item.children.length === 0;
                  const status = progress[item.id]?.status || 'not_started';
                  const meta = STATUS_META[status];
                  const stats = statsMap.get(item.id);
                  return (
                    <div
                      key={item.id}
                      className={
                        'group flex items-center gap-2.5 px-3 sm:px-4 py-2 transition-colors hover:bg-zinc-50/80 ' +
                        (isLeaf ? meta.row : '')
                      }
                    >
                      <span
                        className={
                          'w-1.5 h-1.5 rounded-full flex-shrink-0 ' + (isLeaf ? meta.dot : 'bg-zinc-300')
                        }
                      />
                      <button
                        onClick={() => navigate(routeFor(item))}
                        className="flex-1 min-w-0 text-left py-0.5"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-bold uppercase tracking-wider text-zinc-400 flex-shrink-0">
                            {nodeKindLabel(item)}
                          </span>
                          {!isLeaf && stats && (
                            <span className={'text-[10px] font-bold px-1.5 rounded-md tabular-nums ' + percentBadgeClass(stats.percentage)}>
                              {stats.percentage}%
                            </span>
                          )}
                        </div>
                        <div className="text-[13px] font-medium text-zinc-800 truncate group-hover:text-pink-600 transition-colors">
                          {getDisplayTitle(item)}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate">
                          {trail
                            .slice(-3)
                            .map(ancestor => getDisplayTitle(ancestor))
                            .join(' › ')}
                        </div>
                      </button>
                      {isLeaf && (
                        <StatusMenu
                          status={status}
                          disabled={isAdmin}
                          onChange={newStatus =>
                            updateItemStatus(item.id, newStatus, item.displayTitle)
                          }
                        />
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-300 flex-shrink-0" />
                    </div>
                  );
                })}
              </div>
            )}
            {results.length >= 60 && (
              <div className="text-[10px] text-zinc-400 px-1">
                Showing first 60 matches — type more to narrow it down.
              </div>
            )}
          </div>
        ) : root.children.length === 0 ? (
          <div className="py-12 text-center text-xs text-zinc-400">
            This {nodeKindLabel(root).toLowerCase()} has nothing inside it yet.
          </div>
        ) : (
          <div className="space-y-6">
            {sections.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  <Layers className="w-3.5 h-3.5" />
                  <span>{childKindLabel(root)}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sections.map(child => {
                    const stats = statsMap.get(child.id);
                    const percent = stats?.percentage ?? 0;
                    const preview = child.children.slice(0, 4);
                    const hiddenCount = child.children.length - preview.length;

                    return (
                      <div
                        key={child.id}
                        className="rounded-2xl border border-zinc-200/90 bg-white hover:border-pink-300 hover:shadow-xs transition-all flex flex-col"
                      >
                        <button
                          onClick={() => navigate(routeFor(child))}
                          className="group text-left p-4 pb-3 rounded-t-2xl"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                                {nodeKindLabel(child)}
                              </div>
                              <h3 className="text-sm font-bold text-zinc-800 group-hover:text-pink-600 transition-colors leading-snug break-words mt-0.5">
                                {getDisplayTitle(child)}
                              </h3>
                            </div>
                            <span
                              className={
                                'text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums flex-shrink-0 ' +
                                percentBadgeClass(percent)
                              }
                            >
                              {percent}%
                            </span>
                          </div>
                          <div className="mt-3 space-y-1.5">
                            <ProgressBar value={percent} height="xs" color="auto" />
                            <div className="flex items-center justify-between text-[10px] text-zinc-400">
                              <span>
                                {stats?.completed ?? 0}/{stats?.active ?? 0} done
                                {stats && stats.inProgress > 0 && ` · ${stats.inProgress} doing`}
                              </span>
                              <span className="flex items-center gap-1 text-pink-500 font-medium">
                                {child.children.length}{' '}
                                {plural(childKindLabel(child).toLowerCase(), child.children.length)}
                                <ArrowRight className="w-3 h-3" />
                              </span>
                            </div>
                          </div>
                        </button>

                        {preview.length > 0 && (
                          <div className="border-t border-zinc-100 bg-zinc-50/60 px-2 py-2 space-y-0.5">
                            <div className="px-1.5 pb-0.5 text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                              Inside
                            </div>
                            {preview.map(item => {
                              const status = progress[item.id]?.status || 'not_started';
                              const meta = STATUS_META[status];
                              return (
                                <button
                                  key={item.id}
                                  onClick={() => navigate(routeFor(item))}
                                  className="w-full flex items-center gap-2 px-1.5 py-1 rounded-lg hover:bg-white text-left transition-colors"
                                >
                                  <span
                                    className={
                                      'w-1.5 h-1.5 rounded-full flex-shrink-0 ' +
                                      (item.children.length === 0 ? meta.dot : 'bg-zinc-300')
                                    }
                                  />
                                  <span className="flex-1 min-w-0 text-[11px] text-zinc-600 truncate">
                                    {getDisplayTitle(item)}
                                  </span>
                                  <ChevronRight className="w-3 h-3 text-zinc-300 flex-shrink-0" />
                                </button>
                              );
                            })}
                            {hiddenCount > 0 && (
                              <div className="px-1.5 pt-0.5 text-[10px] text-zinc-400">
                                +{hiddenCount} more
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-2 border-t border-zinc-100 px-3 py-2 rounded-b-2xl">
                          <span className="text-[10px] text-zinc-400">
                            {countLeaves(child)} topics inside
                          </span>
                          {!isAdmin && (
                            <BulkStatusMenu
                              count={countLeaves(child)}
                              onApply={status => handleBulk(child, status)}
                            />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {topicRows.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                    <ListChecks className="w-3.5 h-3.5" />
                    <span>Topics to mark</span>
                  </div>
                  <StatusLegend />
                </div>
                <div className="rounded-2xl border border-zinc-200/90">
                  {topicRows.map(({ leaf, via }, index) => (
                    <TopicRow
                      key={leaf.id}
                      leaf={leaf}
                      via={via}
                      isFirst={index === 0}
                      isLast={index === topicRows.length - 1}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sibling navigation — move across the hierarchy without scrolling */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2">
        <button
          onClick={() => previous && navigate(routeFor(previous))}
          disabled={!previous}
          className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-zinc-200 bg-white text-left hover:border-pink-300 hover:bg-pink-50/30 transition-colors disabled:opacity-40 disabled:cursor-default disabled:hover:border-zinc-200 disabled:hover:bg-white"
        >
          <ArrowLeft className="w-4 h-4 text-zinc-400 flex-shrink-0" />
          <div className="min-w-0">
            <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">Previous</div>
            <div className="text-[11px] font-medium text-zinc-700 truncate">
              {previous ? getDisplayTitle(previous) : 'Nothing before this'}
            </div>
          </div>
        </button>

        <button
          onClick={() => navigate(upPath)}
          className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-zinc-200 bg-white text-[11px] font-medium text-zinc-600 hover:border-zinc-300 hover:bg-zinc-50 transition-colors"
          title={'Go up to ' + upLabel}
        >
          <span className="text-zinc-400">Up to</span>
          <span className="max-w-[140px] truncate text-zinc-800">{upLabel}</span>
        </button>

        <button
          onClick={() => next && navigate(routeFor(next))}
          disabled={!next}
          className="flex items-center justify-end gap-2.5 px-3 py-2.5 rounded-xl border border-zinc-200 bg-white text-right hover:border-pink-300 hover:bg-pink-50/30 transition-colors disabled:opacity-40 disabled:cursor-default disabled:hover:border-zinc-200 disabled:hover:bg-white"
        >
          <div className="min-w-0">
            <div className="text-[9px] font-bold uppercase tracking-wider text-zinc-400">Next</div>
            <div className="text-[11px] font-medium text-zinc-700 truncate">
              {next ? getDisplayTitle(next) : 'Nothing after this'}
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-zinc-400 flex-shrink-0" />
        </button>
      </div>
    </div>
  );
}
