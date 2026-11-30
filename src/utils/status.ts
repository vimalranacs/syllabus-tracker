import { Circle, Clock3, CheckCircle2, Ban } from 'lucide-react';
import type { ItemStatus, SyllabusNode } from '../types';

export interface StatusMeta {
  label: string;
  short: string;
  icon: typeof Circle;
  /** Solid dot used in legends and row markers. */
  dot: string;
  /** Soft background + icon colour used in menus/details. */
  soft: string;
  iconColor: string;
  /** Chip styling for the current status. */
  chip: string;
  /** Row tint + left accent so a whole row is scannable. */
  row: string;
  accent: string;
  text: string;
}

/** One semantic colour per status — used consistently everywhere. */
export const STATUS_META: Record<ItemStatus, StatusMeta> = {
  not_started: {
    label: 'Not started',
    short: 'To do',
    icon: Circle,
    dot: 'bg-zinc-300',
    soft: 'bg-zinc-100',
    iconColor: 'text-zinc-500',
    chip: 'border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50',
    row: 'bg-transparent',
    accent: 'border-l-transparent',
    text: 'text-zinc-700',
  },
  in_progress: {
    label: 'In progress',
    short: 'Doing',
    icon: Clock3,
    dot: 'bg-amber-400',
    soft: 'bg-amber-100',
    iconColor: 'text-amber-600',
    chip: 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100',
    row: 'bg-amber-50/40',
    accent: 'border-l-amber-400',
    text: 'text-amber-900',
  },
  completed: {
    label: 'Completed',
    short: 'Done',
    icon: CheckCircle2,
    dot: 'bg-emerald-500',
    soft: 'bg-emerald-100',
    iconColor: 'text-emerald-600',
    chip: 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100',
    row: 'bg-emerald-50/40',
    accent: 'border-l-emerald-500',
    text: 'text-zinc-600',
  },
  out_of_syllabus: {
    label: 'Out of syllabus',
    short: 'Skip',
    icon: Ban,
    dot: 'bg-rose-400',
    soft: 'bg-rose-100',
    iconColor: 'text-rose-500',
    chip: 'border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100',
    row: 'bg-rose-50/30',
    accent: 'border-l-rose-300',
    text: 'text-rose-500',
  },
};

export const STATUS_ORDER: ItemStatus[] = [
  'not_started',
  'in_progress',
  'completed',
  'out_of_syllabus',
];

/** Markable units under a node — a leaf is itself, a branch yields all its leaves. */
export function collectLeaves(node: SyllabusNode): SyllabusNode[] {
  if (node.children.length === 0) return [node];
  const leaves: SyllabusNode[] = [];
  for (const child of node.children) {
    for (const leaf of collectLeaves(child)) leaves.push(leaf);
  }
  return leaves;
}

export function countLeaves(node: SyllabusNode): number {
  if (node.children.length === 0) return 1;
  let total = 0;
  for (const child of node.children) total += countLeaves(child);
  return total;
}
