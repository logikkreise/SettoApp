// Small pure helpers shared by the app and the tests.

import { locale } from './i18n.js';

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

/** Parses user input like "42,5" or "42.5" into a number; empty or invalid → null. */
export function parseNum(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim().replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Formats a number without trailing zeros, using the locale's decimal separator. */
export function fmtNum(n, maxDigits = 2) {
  if (n === null || n === undefined || n === '') return '';
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: maxDigits }).format(n);
}

/** Like fmtNum but without thousands separators, for values put back into inputs. */
export function fmtInputNum(n) {
  if (n === null || n === undefined || n === '') return '';
  return new Intl.NumberFormat(locale(), { maximumFractionDigits: 2, useGrouping: false }).format(n);
}

export function fmtDate(iso, opts = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Intl.DateTimeFormat(locale(), opts).format(new Date(iso));
}

export function fmtTime(iso) {
  return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

export function fmtDuration(ms) {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min`;
}

/** Total lifted volume (weight × reps) of a list of sets. */
export function volume(sets = []) {
  return sets.reduce((sum, s) => sum + (s.weight || 0) * (s.reps || 0), 0);
}

export function isoDay(date = new Date()) {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "HH:MM" in local time, for <input type="time">. */
export function isoTime(date = new Date()) {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Local "YYYY-MM-DD" + "HH:MM" from date/time inputs → ISO timestamp, or null if the date is missing or invalid. */
export function fromLocalInputs(day, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return null;
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = /^\d{1,2}:\d{2}/.test(time || '') ? time.split(':').map(Number) : [0, 0];
  const date = new Date(y, m - 1, d, hh, mm);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * Start and end of a workout from a day and two optional clock times.
 * - no start time: the clock time is unknown (stored at noon so sorting by day still works)
 * - no end time: a running workout keeps running; a finished one gets an unknown duration
 * - an end time before the start time is read as after midnight
 * Returns { startedAt, endedAt, timeUnknown, durationUnknown }, or null if the day is invalid.
 */
export function workoutTimes(day, startTime, endTime, { running = false } = {}) {
  const timeUnknown = !startTime;
  const startedAt = fromLocalInputs(day, startTime || '12:00');
  if (!startedAt) return null;
  let endedAt = !timeUnknown && endTime ? fromLocalInputs(day, endTime) : null;
  if (endedAt && endedAt <= startedAt) {
    const next = new Date(endedAt);
    next.setDate(next.getDate() + 1);
    endedAt = next.toISOString();
  }
  const durationUnknown = !endedAt;
  if (!endedAt && !running) endedAt = startedAt;
  return { startedAt, endedAt, timeUnknown, durationUnknown };
}

/** Length of a finished workout in ms, or null while running or when its times were not given. */
export function workoutDuration(w) {
  if (!w.endedAt || w.timeUnknown || w.durationUnknown) return null;
  return Math.max(0, new Date(w.endedAt) - new Date(w.startedAt));
}

/**
 * Copies a workout's entries for a new workout: fresh ids, same machines, settings and sets.
 * Notes stay behind. `rememberedSettings` (machineId → settings) are the user's current machine
 * settings and win over the old ones, like when a machine is added by hand.
 */
export function copyEntries(entries = [], rememberedSettings = {}) {
  return entries.map((e) => ({
    id: uid(),
    machineId: e.machineId,
    machineName: e.machineName,
    kind: e.kind,
    unit: e.unit,
    settings: { ...(e.settings || {}), ...(rememberedSettings[e.machineId] || {}) },
    sets: (e.sets || []).map((s) => ({ weight: s.weight ?? null, reps: s.reps ?? null })),
    note: '',
  }));
}
