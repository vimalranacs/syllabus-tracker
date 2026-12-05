import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

/** Friendly, consistent placeholder for lists and panels with no data. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div className={'px-6 py-12 text-center ' + className}>
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl border border-pink-100 bg-pink-50 text-pink-500">
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-3 text-xs font-semibold text-zinc-700">{title}</p>
      {description && (
        <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-zinc-400">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
