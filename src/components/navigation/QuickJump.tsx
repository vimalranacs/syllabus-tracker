import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CornerDownLeft, Search, X } from 'lucide-react';
import { useStudyStore } from '../../store/studyStore';
import type { SyllabusNode } from '../../types';
import { STATUS_META } from '../../utils/status';
import { QUICK_JUMP_EVENT } from '../../utils/quickJump';

function kindLabel(node: SyllabusNode): string {
  if (node.depth === 0) return 'Stage';
  if (node.depth === 1) return 'Paper';
  if (node.depth === 2) return 'Subject';
  if (node.depth === 3) return 'Major topic';
  if (node.depth === 4) return 'Topic';
  if (node.depth === 5) return 'Subtopic';
  if (node.depth === 6) return 'Group';
  return 'Point';
}

function routeFor(node: SyllabusNode): string {
  if (node.depth === 0) return '/stage/' + node.id;
  if (node.children.length === 0) return '/topic/' + node.id;
  return '/node/' + node.id;
}

function pathLabel(node: SyllabusNode): string {
  const parts = node.path
    .slice(0, -1)
    .map(part => part.replace(/_/g, ' '));

  if (parts.length === 0) return '';
  if (parts.length <= 3) return parts.join(' › ');
  return [parts[0], ...parts.slice(-2)].join(' › ');
}

export function QuickJump() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const navigate = useNavigate();
  const { syllabusTree, syllabusFlat, progress, getDisplayTitle } = useStudyStore();

  useEffect(() => {
    const openPalette = () => {
      setQuery('');
      setActive(0);
      setOpen(true);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuery('');
        setActive(0);
        setOpen(previous => !previous);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener(QUICK_JUMP_EVENT, openPalette);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener(QUICK_JUMP_EVENT, openPalette);
    };
  }, []);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  const needle = query.trim().toLowerCase();
  const searching = needle.length >= 2;

  const results = useMemo(() => {
    if (!searching) return [] as SyllabusNode[];

    const scored: { node: SyllabusNode; score: number }[] = [];
    for (const node of syllabusFlat) {
      const title = getDisplayTitle(node).toLowerCase();
      const raw = node.title.replace(/_/g, ' ').toLowerCase();
      const trail = node.path.join(' ').replace(/_/g, ' ').toLowerCase();

      let score = -1;
      if (title.startsWith(needle) || raw.startsWith(needle)) score = 0;
      else if (title.includes(needle) || raw.includes(needle)) score = 1;
      else if (trail.includes(needle)) score = 2;

      if (score >= 0) scored.push({ node, score });
    }

    scored.sort(
      (a, b) =>
        a.score - b.score ||
        getDisplayTitle(a.node).localeCompare(getDisplayTitle(b.node))
    );

    return scored.slice(0, 30).map(entry => entry.node);
  }, [needle, searching, syllabusFlat, getDisplayTitle]);

  const featured = useMemo(() => {
    const list: SyllabusNode[] = [];
    for (const stage of syllabusTree) {
      if (!getDisplayTitle(stage)) continue;
      list.push(stage);
      for (const child of stage.children.slice(0, 3)) {
        if (getDisplayTitle(child)) list.push(child);
      }
    }
    return list.slice(0, 10);
  }, [syllabusTree, getDisplayTitle]);

  const visible = searching ? results : featured;
  const safeActive = Math.min(active, Math.max(visible.length - 1, 0));

  useEffect(() => {
    if (!open) return;
    const element = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    element?.scrollIntoView({ block: 'nearest' });
  }, [open, active, query]);

  const close = () => setOpen(false);

  const select = (node: SyllabusNode) => {
    close();
    navigate(routeFor(node));
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive(current => Math.min(current + 1, Math.max(visible.length - 1, 0)));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive(current => Math.max(current - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const node = visible[safeActive];
      if (node) select(node);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[8vh] sm:pt-[12vh]">
      <div className="fixed inset-0 bg-black/40 backdrop-blur-xs" onClick={close} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump to a syllabus topic"
        className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-zinc-100 px-4">
          <Search className="w-4 h-4 shrink-0 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={event => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Jump to any stage, subject, topic or subtopic..."
            aria-label="Search the syllabus"
            className="flex-1 bg-transparent py-4 text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            onClick={close}
            aria-label="Close quick jump"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} className="max-h-[56vh] overflow-y-auto py-2">
          <div className="px-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            {searching
              ? `${results.length} ${results.length === 1 ? 'match' : 'matches'}`
              : query.trim().length === 1
                ? 'Keep typing…'
                : 'Browse syllabus'}
          </div>

          {visible.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-xs text-zinc-500">No topics match “{query.trim()}”.</p>
              <button
                onClick={() => {
                  close();
                  navigate('/search');
                }}
                className="mt-2 text-[11px] font-semibold text-pink-600 hover:underline"
              >
                Open the full search page
              </button>
            </div>
          ) : (
            visible.map((node, index) => {
              const isLeaf = node.children.length === 0;
              const status = progress[node.id]?.status || 'not_started';
              const meta = STATUS_META[status];
              const path = pathLabel(node);

              return (
                <button
                  key={node.id}
                  data-active={index === safeActive}
                  onMouseEnter={() => setActive(index)}
                  onClick={() => select(node)}
                  className={
                    'flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors ' +
                    (index === safeActive ? 'bg-pink-50/70' : 'hover:bg-zinc-50')
                  }
                >
                  <span
                    className={
                      'h-2 w-2 shrink-0 rounded-full ' +
                      (isLeaf ? meta.dot : 'bg-zinc-300')
                    }
                  />

                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-zinc-800">
                        {getDisplayTitle(node)}
                      </span>
                      <span className="shrink-0 rounded bg-zinc-100 px-1 py-px text-[9px] font-bold uppercase tracking-wider text-zinc-400">
                        {kindLabel(node)}
                      </span>
                    </span>
                    {path && (
                      <span className="mt-0.5 block truncate text-[10px] text-zinc-400">
                        {path}
                      </span>
                    )}
                  </span>

                  {index === safeActive && (
                    <CornerDownLeft className="w-3.5 h-3.5 shrink-0 text-pink-500" />
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50/60 px-4 py-2.5">
          <div className="flex items-center gap-3 text-[10px] text-zinc-400">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono text-[9px]">↑↓</kbd>
              navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono text-[9px]">↵</kbd>
              open
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-zinc-200 bg-white px-1 py-0.5 font-mono text-[9px]">esc</kbd>
              close
            </span>
          </div>
          <button
            onClick={() => {
              close();
              navigate('/search');
            }}
            className="text-[10px] font-semibold text-pink-600 transition-colors hover:text-pink-700"
          >
            Open full search
          </button>
        </div>
      </div>
    </div>
  );
}
