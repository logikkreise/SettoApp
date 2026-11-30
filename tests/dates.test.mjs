import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workoutTimes, workoutDuration, fromLocalInputs, isoDay, isoTime } from '../js/util.js';

test('workoutTimes builds local start and end on the chosen day', () => {
  const { startedAt, endedAt } = workoutTimes('2026-11-29', '18:00', '19:15');
  assert.equal(isoDay(startedAt), '2026-11-29');
  assert.equal(isoTime(startedAt), '18:00');
  assert.equal(isoTime(endedAt), '19:15');
  assert.equal(new Date(endedAt) - new Date(startedAt), 75 * 60000);
});

test('an end time before the start time is after midnight', () => {
  const { startedAt, endedAt } = workoutTimes('2026-11-29', '23:30', '00:30');
  assert.equal(new Date(endedAt) - new Date(startedAt), 60 * 60000);
  assert.equal(isoDay(endedAt), '2026-11-30');
});

test('times are optional', () => {
  const running = workoutTimes('2026-11-29', '18:00', '', { running: true });
  assert.equal(running.endedAt, null);
  const noEnd = workoutTimes('2026-11-29', '18:00', '');
  assert.equal(noEnd.endedAt, noEnd.startedAt);
  assert.equal(noEnd.durationUnknown, true);
  assert.equal(noEnd.timeUnknown, false);
  const none = workoutTimes('2026-11-29', '', '19:00');
  assert.equal(isoDay(none.startedAt), '2026-11-29');
  assert.equal(none.timeUnknown, true);
  assert.equal(none.durationUnknown, true);
  assert.equal(workoutDuration(none), null);
  assert.equal(workoutDuration(workoutTimes('2026-11-29', '18:00', '19:15')), 75 * 60000);
});

test('bad dates are rejected', () => {
  assert.equal(workoutTimes('', '18:00', '19:00'), null);
  assert.equal(fromLocalInputs('29.11.2026', '18:00'), null);
});
