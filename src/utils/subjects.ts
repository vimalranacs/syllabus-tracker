/**
 * Subject definitions for the mock catalogue.
 *
 * Each subject is a top-level grouping users land on when they open Mocks.
 * `key` is used as the `category`/`subject` tag on mock JSON files so all
 * mocks for a subject share one stable identifier.
 */

export interface Subject {
  key: string;
  name: string;
  icon: string; // lucide-react icon name
  color: 'indigo' | 'teal' | 'amber' | 'rose' | 'emerald' | 'violet' | 'blue';
}

export const SUBJECTS: Subject[] = [
  {
    key: 'Indian Polity',
    name: 'Indian Polity',
    icon: 'BookOpen',
    color: 'teal',
  },
  {
    key: 'History',
    name: 'History',
    icon: 'Book',
    color: 'amber',
  },
  {
    key: 'Geography',
    name: 'Geography',
    icon: 'Globe',
    color: 'blue',
  },
  {
    key: 'Indian Economy',
    name: 'Indian Economy',
    icon: 'TrendingUp',
    color: 'emerald',
  },
  {
    key: 'General Science',
    name: 'General Science',
    icon: 'Microscope',
    color: 'rose',
  },
  {
    key: 'Current Affairs',
    name: 'Current Affairs',
    icon: 'Calendar',
    color: 'violet',
  },
];

export function subjectByKey(key: string): Subject | undefined {
  return SUBJECTS.find(s => s.key === key);
}

export function subjectColorClass(subject: Subject, shade = '500') {
  const map: Record<string, string> = {
    indigo: 'indigo',
    teal: 'teal',
    amber: 'amber',
    rose: 'rose',
    emerald: 'emerald',
    violet: 'violet',
    blue: 'blue',
  };
  const base = map[subject.color] ?? 'zinc';
  return `text-${base}-${shade}`;
}

export function subjectBgClass(subject: Subject) {
  const map: Record<string, string> = {
    indigo: 'bg-indigo-50',
    teal: 'bg-teal-50',
    amber: 'bg-amber-50',
    rose: 'bg-rose-50',
    emerald: 'bg-emerald-50',
    violet: 'bg-violet-50',
    blue: 'bg-blue-50',
  };
  return map[subject.color] ?? 'bg-zinc-50';
}

export function subjectBorderClass(subject: Subject) {
  const map: Record<string, string> = {
    indigo: 'border-indigo-100',
    teal: 'border-teal-100',
    amber: 'border-amber-100',
    rose: 'border-rose-100',
    emerald: 'border-emerald-100',
    violet: 'border-violet-100',
    blue: 'border-blue-100',
  };
  return map[subject.color] ?? 'border-zinc-100';
}
