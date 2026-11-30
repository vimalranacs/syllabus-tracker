import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Check, CheckCheck } from 'lucide-react';
import type { ItemStatus } from '../../types';
import { STATUS_META, STATUS_ORDER } from '../../utils/status';

interface StatusMenuProps {
  status: ItemStatus;
  onChange: (status: ItemStatus) => void;
  disabled?: boolean;
  /** Controlled open state — lets a whole row open the picker. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/** Closes a menu on outside tap / Escape. */
function useDismiss(open: boolean, setOpen: (open: boolean) => void) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, setOpen]);

  return ref;
}

/** The shared 4-option picker panel. */
function StatusOptions({
  current,
  caption,
  onSelect,
  dropUp = false,
}: {
  current?: ItemStatus;
  caption: string;
  onSelect: (status: ItemStatus) => void;
  dropUp?: boolean;
}) {
  return (
    <div
      role="menu"
      className={
        'absolute right-0 z-40 w-52 rounded-xl border border-zinc-200 bg-white shadow-lg shadow-zinc-900/10 p-1 ' +
        (dropUp ? 'bottom-full mb-1' : 'top-full mt-1')
      }
    >
      <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
        {caption}
      </div>
      {STATUS_ORDER.map(option => {
        const optionMeta = STATUS_META[option];
        const OptionIcon = optionMeta.icon;
        const isActive = option === current;
        return (
          <button
            key={option}
            type="button"
            role="menuitem"
            onClick={() => onSelect(option)}
            className={
              'w-full flex items-center gap-2 px-2 py-2 rounded-lg text-xs font-medium transition-colors ' +
              (isActive ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-600 hover:bg-zinc-50')
            }
          >
            <span className={'w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ' + optionMeta.soft}>
              <OptionIcon className={'w-3.5 h-3.5 ' + optionMeta.iconColor} />
            </span>
            <span className="flex-1 text-left">{optionMeta.label}</span>
            {isActive && <Check className="w-3.5 h-3.5 text-zinc-500" />}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Compact colour-coded status chip that opens a 4-option picker.
 * Used on every syllabus topic row so marking never needs a second page.
 */
export function StatusMenu({
  status,
  onChange,
  disabled = false,
  open: controlledOpen,
  onOpenChange,
}: StatusMenuProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const containerRef = useDismiss(open, setOpen);
  const [dropUp, setDropUp] = useState(false);

  // Open upwards when the row sits near the bottom of the screen (mobile nav).
  useEffect(() => {
    if (!open) return;
    const rect = containerRef.current?.getBoundingClientRect();
    setDropUp(Boolean(rect && rect.bottom + 240 > window.innerHeight - 72));
  }, [open, containerRef]);

  const meta = STATUS_META[status] || STATUS_META.not_started;
  const CurrentIcon = meta.icon;

  return (
    <div
      className="relative flex-shrink-0"
      ref={containerRef}
      onClick={e => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(!open)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Status: ${meta.label} — tap to change`}
        className={
          'flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ' +
          meta.chip +
          (disabled ? ' opacity-60 cursor-default' : ' cursor-pointer')
        }
      >
        <CurrentIcon className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="whitespace-nowrap">{meta.short}</span>
        {!disabled && <ChevronDown className={'w-3 h-3 flex-shrink-0 transition-transform ' + (open ? 'rotate-180' : '')} />}
      </button>

      {open && (
        <StatusOptions
          current={status}
          caption="Set status"
          dropUp={dropUp}
          onSelect={option => {
            onChange(option);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/**
 * Applies one status to a whole section / topic and everything inside it.
 * Sits on branch rows so a big chunk can be marked without opening each child.
 */
export function BulkStatusMenu({
  onApply,
  count,
  disabled = false,
  label = 'Mark all',
}: {
  onApply: (status: ItemStatus) => void;
  count: number;
  disabled?: boolean;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useDismiss(open, setOpen);
  const [dropUp, setDropUp] = useState(false);

  useEffect(() => {
    if (!open) return;
    const rect = containerRef.current?.getBoundingClientRect();
    setDropUp(Boolean(rect && rect.bottom + 240 > window.innerHeight - 72));
  }, [open, containerRef]);

  return (
    <div
      className="relative flex-shrink-0"
      ref={containerRef}
      onClick={e => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled || count === 0}
        onClick={() => setOpen(o => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`${label} ${count} topics at once`}
        className={
          'flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-lg border border-zinc-200 bg-white text-[11px] font-semibold text-zinc-600 transition-colors ' +
          (disabled
            ? ' opacity-60 cursor-default'
            : ' cursor-pointer hover:border-pink-300 hover:text-pink-600 hover:bg-pink-50/40')
        }
      >
        <CheckCheck className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="whitespace-nowrap">{label}</span>
        <span className="text-[10px] font-bold text-zinc-400 tabular-nums">{count}</span>
        {!disabled && <ChevronDown className={'w-3 h-3 flex-shrink-0 transition-transform ' + (open ? 'rotate-180' : '')} />}
      </button>

      {open && (
        <StatusOptions
          caption={`Apply to all ${count}`}
          dropUp={dropUp}
          onSelect={option => {
            onApply(option);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

export function StatusLegend({ className = '' }: { className?: string }) {
  return (
    <div className={'flex items-center gap-2.5 flex-wrap ' + className}>
      {STATUS_ORDER.map(status => {
        const meta = STATUS_META[status];
        return (
          <span key={status} className="inline-flex items-center gap-1 text-[10px] font-medium text-zinc-500">
            <span className={'w-2 h-2 rounded-full ' + meta.dot} />
            {meta.label}
          </span>
        );
      })}
    </div>
  );
}
