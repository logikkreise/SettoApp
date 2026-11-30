import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  e1rm, convertWeight, metricsFor, entryValue, series, availableMetrics, inRange, summarize,
  weekStart, weeklyTotals, weekStreak, machinesLogged,
} from '../js/progress.js';
import { niceTicks, lineChart, barChart, sparkline } from '../js/chart.js';

const strength = (id, startedAt, sets, unit = 'kg') => ({
  entry: { id: `e-${id}`, machineId: 'm1', machineName: 'Chest Press', kind: 'strength', unit, settings: {}, sets },
  workout: { id: `w-${id}`, startedAt, endedAt: null, entries: [] },
});

const treadmill = { id: 'tg-run', category: 'cardio', settings: [
  { id: 'speed', label: 'Speed', type: 'number', unit: 'km/h' },
  { id: 'incline', label: 'Incline', type: 'number', unit: '%' },
  { id: 'duration', label: 'Duration', type: 'number', unit: 'min' },
  { id: 'distance', label: 'Distance', type: 'number', unit: 'm' },
] };
const bike = { id: 'tg-bike', category: 'cardio', settings: [
  { id: 'seat', label: 'Seat', type: 'position' },
  { id: 'level', label: 'Level', type: 'number' },
  { id: 'duration', label: 'Duration', type: 'number', unit: 'min' },
  { id: 'distance', label: 'Distance', type: 'number', unit: 'm' },
] };

test('e1rm uses Epley and skips sets it cannot judge', () => {
  assert.equal(e1rm(100, 1), 100);
  assert.equal(e1rm(60, 10), 80);
  assert.equal(e1rm(60, 15), null);
  assert.equal(e1rm(null, 5), null);
  assert.equal(e1rm(50, 0), null);
});

test('weights convert between kg and lb', () => {
  assert.ok(Math.abs(convertWeight(100, 'kg', 'lb') - 220.462) < 0.01);
  assert.ok(Math.abs(convertWeight(220.462262, 'lb', 'kg') - 100) < 1e-6);
  assert.equal(convertWeight(50, 'kg', 'kg'), 50);
});

test('strength entry values: top weight, e1rm, volume, in the display unit', () => {
  const [weight, e1, vol] = metricsFor(null, 'strength');
  const { entry } = strength(1, '2026-11-02T10:00:00', [{ weight: 40, reps: 10 }, { weight: 45, reps: 6 }, { weight: null, reps: null }]);
  assert.equal(entryValue(entry, weight, 'kg'), 45);
  assert.ok(Math.abs(entryValue(entry, e1, 'kg') - 54) < 1e-9);
  assert.equal(entryValue(entry, vol, 'kg'), 670);
  const lb = strength(2, '2026-11-02T10:00:00', [{ weight: 100, reps: 5 }], 'lb').entry;
  assert.ok(Math.abs(entryValue(lb, weight, 'kg') - 45.359) < 0.001);
});

test('cardio metrics come from the machine, with distance in km and a derived speed', () => {
  assert.deepEqual(metricsFor(treadmill, 'cardio').map((m) => m.id), ['duration', 'distance', 'speed', 'incline']);
  const bikeMetrics = metricsFor(bike, 'cardio');
  assert.deepEqual(bikeMetrics.map((m) => m.id), ['duration', 'distance', 'speed', 'level']);
  const entry = { kind: 'cardio', settings: { duration: 30, distance: 12000, level: 8 } };
  const byId = Object.fromEntries(bikeMetrics.map((m) => [m.id, m]));
  assert.equal(entryValue(entry, byId.distance, 'kg'), 12);
  assert.equal(entryValue(entry, byId.speed, 'kg'), 24);
  assert.equal(entryValue(entry, byId.level, 'kg'), 8);
  assert.equal(entryValue({ kind: 'cardio', settings: { duration: 30 } }, byId.speed, 'kg'), null);
});

test('series has one point per day, oldest first, combining entries of the same day', () => {
  const [weight, , vol] = metricsFor(null, 'strength');
  const rows = [
    strength(3, '2026-11-09T18:00:00', [{ weight: 50, reps: 8 }]),
    strength(2, '2026-11-02T19:00:00', [{ weight: 45, reps: 8 }]),
    strength(1, '2026-11-02T10:00:00', [{ weight: 40, reps: 10 }]),
  ];
  const s = series(rows, weight, 'kg');
  assert.deepEqual(s.map((p) => p.value), [45, 50]);
  assert.equal(s[0].day, '2026-11-02');
  assert.deepEqual(series(rows, vol, 'kg').map((p) => p.value), [760, 400]);
});

test('reps are only offered when no weights were logged', () => {
  const withWeight = availableMetrics([strength(1, '2026-11-02T10:00:00', [{ weight: 40, reps: 10 }])], null, 'strength', 'kg');
  assert.deepEqual(withWeight.map((m) => m.metric.id), ['weight', 'e1rm', 'volume']);
  const bodyweight = availableMetrics([strength(1, '2026-11-02T10:00:00', [{ weight: null, reps: 12 }])], null, 'strength', 'kg');
  assert.deepEqual(bodyweight.map((m) => m.metric.id), ['reps']);
});

test('summarize reports latest, best, change and new records', () => {
  const pts = [{ t: 1, value: 40 }, { t: 2, value: 45 }, { t: 3, value: 50 }];
  const s = summarize(pts);
  assert.equal(s.latest.value, 50);
  assert.equal(s.best.value, 50);
  assert.equal(s.change, 10);
  assert.equal(s.changePct, 0.25);
  assert.equal(s.isRecord, true);
  assert.equal(summarize([{ t: 1, value: 50 }, { t: 2, value: 45 }]).isRecord, false);
  assert.equal(summarize([{ t: 1, value: 50 }]).change, null);
  assert.equal(summarize([]), null);
});

test('inRange keeps points from the last n days', () => {
  const now = new Date('2026-11-30T12:00:00').getTime();
  const pts = [new Date('2026-08-01T00:00:00'), new Date('2026-11-20T00:00:00')].map((d, i) => ({ t: d.getTime(), value: i }));
  assert.equal(inRange(pts, 31, now).length, 1);
  assert.equal(inRange(pts, 0, now).length, 2);
});

test('weekly totals, streak and machine list', () => {
  const now = new Date('2026-11-30T12:00:00').getTime(); // a Monday
  assert.equal(weekStart(now), new Date('2026-11-30T00:00:00').getTime());
  assert.equal(weekStart(new Date('2026-11-29T23:00:00').getTime()), new Date('2026-11-23T00:00:00').getTime());
  const w = (id, start, end, entries) => ({ id, startedAt: start, endedAt: end, entries });
  const e = (machineId, sets, unit = 'kg') => ({ id: `${machineId}-${Math.random()}`, machineId, machineName: machineId, kind: 'strength', unit, sets });
  const workouts = [
    w('a', '2026-11-17T10:00:00', '2026-11-17T11:00:00', [e('m1', [{ weight: 40, reps: 10 }])]),
    w('b', '2026-11-24T10:00:00', '2026-11-24T10:30:00', [e('m2', [{ weight: 100, reps: 10 }], 'lb'), e('m1', [{ weight: 42.5, reps: 10 }])]),
    w('c', '2026-11-26T10:00:00', null, []),
  ];
  const weeks = weeklyTotals(workouts, 4, 'kg', now);
  assert.equal(weeks.length, 4);
  assert.deepEqual(weeks.map((x) => x.workouts), [0, 1, 1, 0]);
  assert.equal(weeks[1].minutes, 60);
  assert.ok(Math.abs(weeks[2].volume - (425 + 1000 / 2.20462262)) < 0.01);
  assert.equal(weekStreak(workouts, now), 2);
  assert.equal(weekStreak(workouts, new Date('2026-12-14T12:00:00').getTime()), 0);
  const machines = machinesLogged(workouts);
  assert.deepEqual(machines.map((m) => m.machineId), ['m2', 'm1']);
  assert.equal(machines[1].rows.length, 2);
  assert.equal(machines[1].rows[0].workout.id, 'b');
});

test('nice ticks are round and cover the range', () => {
  assert.deepEqual(niceTicks(42.5, 57.5), [40, 45, 50, 55, 60]);
  assert.deepEqual(niceTicks(0, 3, 3), [0, 1, 2, 3]);
  const flat = niceTicks(50, 50);
  assert.ok(flat[0] < 50 && flat[flat.length - 1] > 50);
});

test('charts render SVG with one mark per point inside the plot', () => {
  const pts = [{ t: 0, value: 40 }, { t: 86400000, value: 42.5 }, { t: 2 * 86400000, value: 45 }];
  const { svg, marks } = lineChart(pts, { width: 320, height: 200 });
  assert.match(svg, /^<svg /);
  assert.equal(marks.length, 3);
  assert.ok(marks[0].x < marks[2].x && marks[0].y > marks[2].y);
  for (const m of marks) assert.ok(m.x >= 0 && m.x <= 320 && m.y >= 0 && m.y <= 200);
  const single = lineChart([{ t: 5, value: 10 }], { width: 300 });
  assert.equal(single.marks.length, 1);
  assert.ok(Number.isFinite(single.marks[0].x) && Number.isFinite(single.marks[0].y));
  const bars = barChart([{ t: 0, value: 0 }, { t: 1, value: 3 }], { width: 300 });
  assert.equal((bars.svg.match(/class="bar"/g) || []).length, 1);
  assert.match(sparkline([1, 2, 3]), /<path/);
  assert.equal(sparkline([]), '');
});
