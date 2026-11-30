// Progress numbers: per-machine series and overall trends. Pure functions, unit-tested
// (tests/progress.test.mjs); the views in views/progress.js only format and draw them.

import { isoDay } from './util.js';

const LB_PER_KG = 2.20462262;
const DAY = 86400000;

/** Converts a weight between kg and lb. */
export function convertWeight(value, from, to) {
  if (value == null || from === to) return value;
  return from === 'lb' ? value / LB_PER_KG : value * LB_PER_KG;
}

/**
 * Estimated one-rep max (Epley). Sets above 12 reps say little about a 1RM and are skipped.
 * Returns null when the set can't be used.
 */
export function e1rm(weight, reps) {
  if (!(weight > 0) || !(reps > 0) || reps > 12) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

const STRENGTH_METRICS = [
  { id: 'weight', label: 'Top weight', short: 'Top weight', weight: true, agg: 'max',
    help: 'Heaviest set of the day.' },
  { id: 'e1rm', label: 'Est. 1RM', short: 'Est. 1RM', weight: true, agg: 'max',
    help: 'Estimated one-rep max from your best set (Epley formula, sets up to 12 reps).' },
  { id: 'volume', label: 'Volume', short: 'Volume', weight: true, agg: 'sum',
    help: 'Weight × reps, added up over all sets of the day.' },
  { id: 'reps', label: 'Reps', short: 'Reps', unit: 'reps', agg: 'sum',
    help: 'All reps of the day.' },
];

/** Metrics a machine can be charted by: strength metrics, or its numeric cardio values. */
export function metricsFor(machine, kind) {
  if (kind !== 'cardio') return STRENGTH_METRICS;
  const defs = (machine?.settings || []).filter((s) => s.type === 'number');
  const byId = Object.fromEntries(defs.map((s) => [s.id, s]));
  const out = [];
  if (byId.duration) out.push({ id: 'duration', label: 'Duration', unit: byId.duration.unit || 'min', agg: 'sum' });
  if (byId.distance) {
    const km = byId.distance.unit === 'm';
    out.push({ id: 'distance', label: 'Distance', unit: km ? 'km' : (byId.distance.unit || ''), scale: km ? 0.001 : 1, agg: 'sum' });
  }
  if (byId.speed) out.push({ id: 'speed', label: 'Speed', unit: byId.speed.unit || 'km/h', agg: 'max' });
  else if (byId.duration && byId.distance && byId.distance.unit === 'm' && (byId.duration.unit || 'min') === 'min') {
    out.push({ id: 'speed', label: 'Avg speed', unit: 'km/h', derived: true, agg: 'max',
      help: 'Distance divided by duration.' });
  }
  for (const s of defs) {
    if (!['duration', 'distance', 'speed'].includes(s.id)) out.push({ id: s.id, label: s.label, unit: s.unit || '', agg: 'max' });
  }
  return out;
}

/** The metric shown first: top weight for strength, duration for cardio. */
export function primaryMetric(metrics) {
  return metrics[0];
}

/** Value of one metric for one entry, in the display unit. null when the entry has no data for it. */
export function entryValue(entry, metric, unit) {
  if (entry.kind === 'cardio') {
    const s = entry.settings || {};
    if (metric.derived && metric.id === 'speed') {
      const dist = num(s.distance);
      const dur = num(s.duration);
      return dist > 0 && dur > 0 ? (dist / 1000) / (dur / 60) : null;
    }
    const v = num(s[metric.id]);
    return v == null ? null : v * (metric.scale || 1);
  }
  const sets = (entry.sets || []).filter((x) => x.weight != null || x.reps != null);
  const from = entry.unit || 'kg';
  let out = null;
  for (const set of sets) {
    let v = null;
    if (metric.id === 'weight') v = set.weight > 0 ? set.weight : null;
    else if (metric.id === 'e1rm') v = e1rm(set.weight, set.reps);
    else if (metric.id === 'volume') v = (set.weight || 0) * (set.reps || 0) || null;
    else if (metric.id === 'reps') v = set.reps > 0 ? set.reps : null;
    if (v == null) continue;
    if (metric.weight) v = convertWeight(v, from, unit);
    out = out == null ? v : (metric.id === 'volume' || metric.id === 'reps' ? out + v : Math.max(out, v));
  }
  return out;
}

function num(v) {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/**
 * One point per training day for a metric, oldest first: [{ t, day, value, workoutId, entryId }].
 * rows: [{ entry, workout }] as returned by store.entriesFor().
 * Several entries of the same machine on one day are combined (max or sum, per metric).
 */
export function series(rows, metric, unit) {
  const byDay = new Map();
  for (const { entry, workout } of rows) {
    const value = entryValue(entry, metric, unit);
    if (value == null) continue;
    const day = isoDay(workout.startedAt);
    const prev = byDay.get(day);
    if (!prev) {
      byDay.set(day, { t: dayStart(workout.startedAt), day, value, workoutId: workout.id, entryId: entry.id });
    } else {
      prev.value = metric.agg === 'sum' ? prev.value + value : Math.max(prev.value, value);
    }
  }
  return [...byDay.values()].sort((a, b) => a.t - b.t);
}

function dayStart(iso) {
  const d = new Date(iso);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Metrics that have at least one data point, with their series. Reps are only offered without weights. */
export function availableMetrics(rows, machine, kind, unit) {
  const out = [];
  for (const metric of metricsFor(machine, kind)) {
    const points = series(rows, metric, unit);
    if (points.length) out.push({ metric, points });
  }
  if (out.some((m) => m.metric.weight)) return out.filter((m) => m.metric.id !== 'reps');
  return out;
}

/** Points within the last `days` days before `now` (all points when days is falsy). */
export function inRange(points, days, now = Date.now()) {
  if (!days) return points;
  const from = dayStart(new Date(now - days * DAY).toISOString());
  return points.filter((p) => p.t >= from);
}

/**
 * Headline numbers for a series: latest value, best value (and whether the latest is a new best),
 * and the change over the series (latest minus first). null for an empty series.
 */
export function summarize(points) {
  if (!points.length) return null;
  const latest = points[points.length - 1];
  const first = points[0];
  let best = points[0];
  for (const p of points) if (p.value >= best.value) best = p;
  const before = points.slice(0, -1);
  const prevBest = before.length ? Math.max(...before.map((p) => p.value)) : null;
  return {
    latest,
    first,
    best,
    count: points.length,
    change: points.length > 1 ? latest.value - first.value : null,
    changePct: points.length > 1 && first.value ? (latest.value - first.value) / first.value : null,
    isRecord: prevBest != null && latest.value > prevBest,
  };
}

// ---- overall trends ----

/** Monday 00:00 (local time) of the week that contains `t`. */
export function weekStart(t) {
  const d = new Date(t);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day).getTime();
}

/**
 * Per-week totals for the last `weeks` weeks, oldest first:
 * [{ t, workouts, volume (in `unit`), minutes }]. Workouts without entries don't count.
 */
export function weeklyTotals(workouts, weeks, unit, now = Date.now()) {
  const current = weekStart(now);
  const buckets = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date(current);
    buckets.push({ t: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7 * i).getTime(), workouts: 0, volume: 0, minutes: 0 });
  }
  const index = new Map(buckets.map((b, i) => [b.t, i]));
  for (const w of workouts) {
    if (!w.entries?.length) continue;
    const i = index.get(weekStart(new Date(w.startedAt).getTime()));
    if (i == null) continue;
    const b = buckets[i];
    b.workouts += 1;
    if (w.endedAt) b.minutes += Math.max(0, (new Date(w.endedAt) - new Date(w.startedAt)) / 60000);
    for (const e of w.entries) {
      if (e.kind === 'cardio') continue;
      for (const s of e.sets || []) b.volume += convertWeight((s.weight || 0) * (s.reps || 0), e.unit || 'kg', unit);
    }
  }
  return buckets;
}

/** Weeks in a row with at least one workout, counting back from this week (or last week, if this one is still empty). */
export function weekStreak(workouts, now = Date.now()) {
  const weeks = new Set(workouts.filter((w) => w.entries?.length).map((w) => weekStart(new Date(w.startedAt).getTime())));
  let t = weekStart(now);
  if (!weeks.has(t)) t = prevWeek(t);
  let streak = 0;
  while (weeks.has(t)) {
    streak += 1;
    t = prevWeek(t);
  }
  return streak;
}

function prevWeek(t) {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 7).getTime();
}

/**
 * Every machine that was logged, most recently used first:
 * [{ machineId, machineName, kind, rows, lastAt }]. rows are newest first, like store.entriesFor().
 */
export function machinesLogged(workouts) {
  const map = new Map();
  const sorted = [...workouts].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  for (const w of sorted) {
    for (const e of w.entries || []) {
      if (!map.has(e.machineId)) {
        map.set(e.machineId, { machineId: e.machineId, machineName: e.machineName, kind: e.kind, rows: [], lastAt: w.startedAt });
      }
      map.get(e.machineId).rows.push({ entry: e, workout: w });
    }
  }
  return [...map.values()];
}
