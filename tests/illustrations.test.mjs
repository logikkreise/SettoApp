// Every machine type in the catalog and in the custom-machine picker has its own drawing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DRAWINGS, IMAGE_KEYS, illustrationSvg } from '../js/illustrations.js';

test('every catalog image key has a drawing', async () => {
  const catalog = JSON.parse(await readFile(new URL('../data/catalog.json', import.meta.url), 'utf8'));
  const missing = [...new Set(catalog.machines.map((m) => m.image?.key))].filter((k) => !DRAWINGS[k]);
  assert.deepEqual(missing, []);
});

test('every selectable image key has a drawing', () => {
  assert.deepEqual(IMAGE_KEYS.filter((k) => !DRAWINGS[k]), []);
});

test('unknown keys fall back to a generic drawing', () => {
  assert.match(illustrationSvg({ name: 'X', image: { key: 'nope' } }), /^<svg /);
});
