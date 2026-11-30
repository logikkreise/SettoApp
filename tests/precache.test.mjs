// Every file the app needs offline must be in the service worker's ASSETS list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(p));
    else out.push(relative(root, p));
  }
  return out;
}

test('service worker precaches every app file', async () => {
  const sw = await readFile(join(root, 'sw.js'), 'utf8');
  const assets = new Set([...sw.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]));
  const files = [
    'index.html', 'manifest.webmanifest',
    ...(await walk(join(root, 'js'))), ...(await walk(join(root, 'css'))), ...(await walk(join(root, 'data'))),
    ...(await walk(join(root, 'icons'))).filter((f) => f.endsWith('.png') || f === 'icons/setto.svg'),
  ];
  const missing = files.filter((f) => !assets.has(f));
  assert.deepEqual(missing, [], `Add to ASSETS in sw.js: ${missing.join(', ')}`);
  for (const a of assets) {
    if (a === './') continue;
    await readFile(join(root, a)); // throws if listed but missing
  }
});

test('app version and cache version match', async () => {
  const sw = await readFile(join(root, 'sw.js'), 'utf8');
  const version = await readFile(join(root, 'js/version.js'), 'utf8');
  const cache = sw.match(/CACHE_VERSION = 'setto-v([^']+)'/)[1];
  const app = version.match(/APP_VERSION = '([^']+)'/)[1];
  assert.equal(cache, app);
});

test('catalog machines are well formed and ids are unique', async () => {
  const catalog = JSON.parse(await readFile(join(root, 'data/catalog.json'), 'utf8'));
  const ids = new Set();
  for (const m of catalog.machines) {
    assert.ok(m.id && m.name && m.manufacturer && Array.isArray(m.settings), m.id);
    assert.ok(!ids.has(m.id), `duplicate id ${m.id}`);
    ids.add(m.id);
  }
});
