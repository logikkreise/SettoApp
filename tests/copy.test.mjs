import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyEntries } from '../js/util.js';

const source = [
  { id: 'a', machineId: 'chest', machineName: 'Chest Press', kind: 'strength', unit: 'kg',
    settings: { seat: '4', back: 'C' }, sets: [{ weight: 42.5, reps: 10 }, { weight: 42.5, reps: 9 }], note: 'heavy' },
  { id: 'b', machineId: 'run', machineName: 'Treadmill', kind: 'cardio', unit: 'kg',
    settings: { duration: 20, speed: 10.5 }, sets: [], note: '' },
];

test('copies machines, settings and sets with fresh ids and no notes', () => {
  const copy = copyEntries(source);
  assert.equal(copy.length, 2);
  assert.notEqual(copy[0].id, 'a');
  assert.notEqual(copy[0].id, copy[1].id);
  assert.deepEqual(copy[0].sets, source[0].sets);
  assert.deepEqual(copy[0].settings, source[0].settings);
  assert.equal(copy[0].note, '');
  assert.deepEqual(copy[1].sets, []);
  assert.equal(copy[1].settings.duration, 20);
});

test('the copy does not share objects with the original', () => {
  const copy = copyEntries(source);
  copy[0].sets[0].weight = 50;
  copy[0].settings.seat = '5';
  assert.equal(source[0].sets[0].weight, 42.5);
  assert.equal(source[0].settings.seat, '4');
});

test('remembered machine settings win over the old ones', () => {
  const copy = copyEntries(source, { chest: { seat: '6' } });
  assert.deepEqual(copy[0].settings, { seat: '6', back: 'C' });
});
