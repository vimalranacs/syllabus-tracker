/** Local calendar-date helpers for the weekly plan. */

import type { DayPlan, PlanEntry } from '../types';

export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Monday-first week start, at local midnight. */
export function startOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const weekday = copy.getDay(); // Sunday = 0
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addDays(copy, offset);
}

export function getWeekDays(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

function shortMonth(date: Date): string {
  return date.toLocaleDateString('en-GB', { month: 'short' });
}

export function formatWeekRange(start: Date): string {
  const end = addDays(start, 6);

  if (start.getFullYear() !== end.getFullYear()) {
    return `${start.getDate()} ${shortMonth(start)} ${start.getFullYear()} – ${end.getDate()} ${shortMonth(end)} ${end.getFullYear()}`;
  }

  if (start.getMonth() !== end.getMonth()) {
    return `${start.getDate()} ${shortMonth(start)} – ${end.getDate()} ${shortMonth(end)} ${end.getFullYear()}`;
  }

  return `${start.getDate()} – ${end.getDate()} ${shortMonth(end)} ${end.getFullYear()}`;
}

export function formatDayShort(dateKey: string): string {
  return fromDateKey(dateKey).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function formatDayLong(dateKey: string): string {
  return fromDateKey(dateKey).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/** "07:30" → 450 minutes past midnight. Returns null for empty/invalid input. */
export function parseTimeToMinutes(time?: string | null): number | null {
  if (!time) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** 450 → "07:30" (used by <input type="time">). */
export function minutesToTime(total: number): string {
  const clamped = ((Math.round(total) % 1440) + 1440) % 1440;
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** 450 → "7:30 AM". */
export function formatClock(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  const suffix = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return minutes === 0
    ? `${hours12} ${suffix}`
    : `${hours12}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

/** 90 → "1h 30m". */
export function formatDuration(minutes?: number | null): string {
  if (!minutes || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours && rest) return `${hours}h ${rest}m`;
  if (hours) return `${hours}h`;
  return `${rest}m`;
}

export interface ScheduleSlot {
  entry: PlanEntry;
  /** Minutes past midnight, or null when no start time is set. */
  startMin: number | null;
  endMin: number | null;
  minutes: number;
}

/**
 * Lays the day's topics out in order. If a start time is set, each topic gets a
 * clock window; otherwise the caller still gets an ordered list with durations.
 */
export function buildDaySchedule(entries: PlanEntry[], day?: DayPlan): ScheduleSlot[] {
  if (entries.length === 0) return [];

  const hasExplicitDurations = entries.some(entry => entry.durationMins && entry.durationMins > 0);
  const budget = day?.studyMinutes && day.studyMinutes > 0 ? day.studyMinutes : null;
  const evenSplit = budget ? Math.max(5, Math.round(budget / entries.length)) : 30;
  const startMin = parseTimeToMinutes(day?.startTime);

  let cursor = startMin;
  return entries.map(entry => {
    const minutes =
      entry.durationMins && entry.durationMins > 0
        ? Math.round(entry.durationMins)
        : hasExplicitDurations
          ? 30
          : evenSplit;

    const slotStart = cursor;
    const slotEnd = cursor !== null ? cursor + minutes : null;
    if (cursor !== null) cursor += minutes;

    return { entry, startMin: slotStart, endMin: slotEnd, minutes };
  });
}

/** True when the given clock minute falls inside the slot. */
export function slotContains(slot: ScheduleSlot, minuteOfDay: number): boolean {
  return (
    slot.startMin !== null &&
    slot.endMin !== null &&
    minuteOfDay >= slot.startMin &&
    minuteOfDay < slot.endMin
  );
}
