import { Circle, Clock3, CheckCircle2, Ban } from 'lucide-react';
import type { ItemStatus } from '../../types';

interface StatusIconProps {
  status: ItemStatus;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}

export function StatusIcon({ status, size = 'md', interactive = false, onClick }: StatusIconProps) {
  const sizes = {
    sm: 'w-5 h-5',
    md: 'w-6 h-6',
    lg: 'w-9 h-9',
  };

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  const configs = {
    not_started: {
      Icon: Circle,
      className: 'border-2 border-zinc-200 text-zinc-400 bg-white',
      title: 'Not started',
    },
    in_progress: {
      Icon: Clock3,
      className: 'border-2 border-amber-300 text-amber-600 bg-amber-50',
      title: 'In progress',
    },
    completed: {
      Icon: CheckCircle2,
      className: 'border-2 border-emerald-500 text-white bg-emerald-500 shadow-sm',
      title: 'Completed',
    },
    out_of_syllabus: {
      Icon: Ban,
      className: 'border-2 border-rose-300 text-rose-500 bg-rose-50',
      title: 'Out of syllabus',
    },
  };

  const config = configs[status] || configs.not_started;
  const Icon = config.Icon;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!interactive}
      title={config.title}
      aria-label={config.title}
      className={
        sizes[size] +
        ' rounded-full flex items-center justify-center flex-shrink-0 transition-all ' +
        config.className +
        (interactive ? ' cursor-pointer hover:scale-105' : ' cursor-default')
      }
    >
      <Icon className={iconSizes[size]} />
    </button>
  );
}
