import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { ItemStatus } from '../../types';
import { STATUS_META, STATUS_ORDER } from '../../utils/status';

interface StatusMenuProps {
  status: ItemStatus;
  onChange: (status: ItemStatus) => void;
  disabled?: boolean;
}

/**
 * Compact colour-coded status chip that opens a 4-option picker.
 * Used on every syllabus topic row so marking never needs a second page.
 */
export function StatusMenu({ status, onChange, disabled = false }: StatusMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const meta = STATUS_META[status] || STATUS_META.not_started;
  const CurrentIcon = meta.icon;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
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
  }, [open]);

  return (
    <div
      className="relative flex-shrink-0"
      ref={containerRef}
      onClick={e => e.stopPropagation()}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(o => !o)}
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
        <div
          role="menu"
          className="absolute right-0 top-full mt-1 z-40 w-48 rounded-xl border border-zinc-200 bg-white shadow-lg shadow-zinc-900/10 p-1"
        >
          <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            Set status
          </div>
          {STATUS_ORDER.map(option => {
            const optionMeta = STATUS_META[option];
            const OptionIcon = optionMeta.icon;
            const isActive = option === status;
            return (
              <button
                key={option}
                type="button"
                role="menuitem"
                onClick={() => {
                  onChange(option);
                  setOpen(false);
                }}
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
