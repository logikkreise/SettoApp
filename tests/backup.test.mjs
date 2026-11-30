import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, validateBackup, mergeData, dataUrlToBlob, blobToDataUrl } from '../js/backup.js';

const dump = () => ({
  workouts: [{ id: 'w1', startedAt: '2026-11-01T10:00:00Z', endedAt: '2026-11-01T11:00:00Z', entries: [
    { id: 'e1', machineId: 'tg-chest-press', kind: 'strength', unit: 'kg', settings: { seat: '4' }, sets: [{ weight: 40, reps: 10 }] },
  ] }],
  machines: [{ id: 'custom-1', name: 'Old rack', custom: true, settings: [] }],
  profiles: [{ id: 'tg-chest-press', settings: { seat: '4' }, photoId: 'p1', updatedAt: '2026-11-01T10:00:00Z' }],
  photos: [{ id: 'p1', machineId: 'tg-chest-press', createdAt: '2026-11-01T10:00:00Z', blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }) }],
  prefs: { unit: 'kg' },
});

test('export round-trips through validation, including photos', async () => {
  const backup = await buildBackup(dump());
  const json = JSON.parse(JSON.stringify(backup));
  const result = validateBackup(json);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.counts, { workouts: 1, machines: 1, profiles: 1, photos: 1 });
  const blob = dataUrlToBlob(result.data.photos[0].dataUrl);
  assert.equal(blob.type, 'image/jpeg');
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [1, 2, 3]);
});

test('export without photos drops photo references', async () => {
  const backup = await buildBackup(dump(), { includePhotos: false });
  assert.equal(backup.data.photos.length, 0);
  assert.equal(backup.data.profiles[0].photoId, null);
});

test('rejects files that are not Setto backups or are from a newer format', () => {
  assert.equal(validateBackup({ hello: 1 }).ok, false);
  assert.equal(validateBackup(null).ok, false);
  assert.equal(validateBackup({ app: 'setto', format: 99, data: {} }).ok, false);
});

test('reports broken records', () => {
  const r = validateBackup({ app: 'setto', format: 1, data: { workouts: [{ id: 'x' }], photos: [{ id: 'p', dataUrl: 'data:text/html,<b>' }] } });
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 2);
});

test('missing lists default to empty', () => {
  const r = validateBackup({ app: 'setto', format: 1, data: {} });
  assert.equal(r.ok, true);
  assert.deepEqual(r.counts, { workouts: 0, machines: 0, profiles: 0, photos: 0 });
});

test('merge adds new records and keeps the newer version of shared ones', () => {
  const current = { workouts: [{ id: 'a', updatedAt: '2026-11-02' }, { id: 'b', updatedAt: '2026-11-05', v: 'mine' }], machines: [], profiles: [], photos: [], prefs: { unit: 'lb' } };
  const incoming = { workouts: [{ id: 'b', updatedAt: '2026-11-01', v: 'old' }, { id: 'c' }], machines: [{ id: 'm' }], profiles: [], photos: [], prefs: { unit: 'kg' } };
  const merged = mergeData(current, incoming);
  assert.deepEqual(merged.workouts.map((w) => w.id).sort(), ['a', 'b', 'c']);
  assert.equal(merged.workouts.find((w) => w.id === 'b').v, 'mine');
  assert.equal(merged.machines.length, 1);
  assert.equal(merged.prefs.unit, 'lb');
});

test('blobToDataUrl handles larger binary data', async () => {
  const bytes = new Uint8Array(100000).map((_, i) => i % 256);
  const url = await blobToDataUrl(new Blob([bytes], { type: 'image/png' }));
  const back = new Uint8Array(await dataUrlToBlob(url).arrayBuffer());
  assert.equal(back.length, bytes.length);
  assert.equal(back[99999], 99999 % 256);
});
