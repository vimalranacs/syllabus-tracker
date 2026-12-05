import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../utils/theme';

interface ThemeToggleProps {
  collapsed?: boolean;
  className?: string;
}

export function ThemeToggle({ collapsed = false, className = '' }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <button
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={
        'flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 ' +
        (collapsed ? 'w-full justify-center px-0 ' : 'w-full ') +
        className
      }
    >
      <span className="flex h-4 w-4 shrink-0 items-center justify-center">
        {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </span>
      {!collapsed && (
        <>
          <span className="flex-1 text-left">{isDark ? 'Light mode' : 'Dark mode'}</span>
          <span
            className={
              'inline-flex h-4 w-7 shrink-0 items-center rounded-full p-0.5 transition-colors ' +
              (isDark ? 'bg-pink-500' : 'bg-zinc-300')
            }
          >
            <span
              className={
                'h-3 w-3 rounded-full bg-white shadow-sm transition-transform ' +
                (isDark ? 'translate-x-3' : 'translate-x-0')
              }
            />
          </span>
        </>
      )}
    </button>
  );
}
