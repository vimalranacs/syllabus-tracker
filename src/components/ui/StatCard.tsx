import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

type Accent = 'indigo' | 'emerald' | 'amber' | 'rose' | 'blue';

interface StatCardProps {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  hint?: string;
  accent?: Accent;
  onClick?: () => void;
}

const ACCENTS: Record<Accent, { tile: string; icon: string }> = {
  indigo: { tile: 'bg-pink-50 border border-pink-100', icon: 'text-pink-600' },
  emerald: { tile: 'bg-emerald-50 border border-emerald-100', icon: 'text-emerald-600' },
  amber: { tile: 'bg-amber-50 border border-amber-100', icon: 'text-amber-600' },
  rose: { tile: 'bg-rose-50 border border-rose-100', icon: 'text-rose-500' },
  blue: { tile: 'bg-blue-50 border border-blue-100', icon: 'text-blue-600' },
};

export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  accent = 'indigo',
  onClick,
}: StatCardProps) {
  const tone = ACCENTS[accent];
  const interactive = Boolean(onClick);

  return (
    <div
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      className={
        'hover-lift group rounded-2xl border border-zinc-200/80 bg-white p-3.5 shadow-xs ' +
        (interactive ? 'cursor-pointer hover:border-pink-300' : '')
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
            {label}
          </div>
          <div className="mt-1 text-xl font-extrabold tracking-tight text-zinc-900 tabular-nums">
            {value}
          </div>
          {hint && <div className="mt-0.5 truncate text-[10px] text-zinc-400">{hint}</div>}
        </div>
        <span
          className={
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-110 ' +
            tone.tile
          }
        >
          <Icon className={'h-4 w-4 ' + tone.icon} />
        </span>
      </div>
    </div>
  );
}
