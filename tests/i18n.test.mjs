// Translations: every key the app uses exists, and German and Swedish are complete.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { _dicts, detectLanguage, t, setLanguage, LANGUAGES } from '../js/i18n.js';
import { IMAGE_KEYS } from '../js/illustrations.js';

const root = new URL('..', import.meta.url).pathname;
const { en, ...others } = _dicts;
const CATALOG_PREFIXES = ['desc.', 'setting.', 'option.', 'muscle.', 'drawing.'];
const placeholders = (v) => [...JSON.stringify(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

async function sources(dir) {
  const out = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'i18n') out.push(...await sources(p)); } else if (p.endsWith('.js') && e.name !== 'i18n.js') out.push(p);
  }
  return out;
}

test('every key used in the code is defined in English', async () => {
  const used = new Set();
  for (const file of await sources(join(root, 'js'))) {
    const src = await readFile(file, 'utf8');
    for (const m of src.matchAll(/\bt\('([\w.]+)'/g)) used.add(m[1]);
    for (const m of src.matchAll(/key: '([\w.]+)'/g)) if (m[1].includes('.')) used.add(m[1]);
  }
  for (const m of (await readFile(join(root, 'index.html'), 'utf8')).matchAll(/data-i18n="([\w.]+)"/g)) used.add(m[1]);
  for (const id of ['1m', '3m', '6m', '1y']) used.add(`progress.last.${id}`);
  const missing = [...used].filter((k) => !(k in en));
  assert.deepEqual(missing, []);
});

for (const [lang, dict] of Object.entries(others)) {
  test(`${lang} translates every English key with the same placeholders`, () => {
    const missing = Object.keys(en).filter((k) => !(k in dict));
    assert.deepEqual(missing, [], `missing in ${lang}`);
    for (const [k, v] of Object.entries(dict)) {
      if (!(k in en)) {
        assert.ok(CATALOG_PREFIXES.some((p) => k.startsWith(p)), `${lang}: unknown key ${k}`);
        continue;
      }
      assert.deepEqual(placeholders(v), placeholders(en[k]), `${lang}: placeholders of ${k}`);
      if (typeof en[k] === 'object') assert.ok(v.one && v.other, `${lang}: plural forms of ${k}`);
    }
  });

  test(`${lang} translates the whole machine catalog`, async () => {
    const catalog = JSON.parse(await readFile(join(root, 'data/catalog.json'), 'utf8'));
    const need = new Set();
    for (const m of catalog.machines) {
      need.add(`desc.${m.id}`);
      for (const mu of m.muscles) need.add(`muscle.${mu}`);
      for (const s of m.settings) {
        need.add(`setting.${s.id}`);
        for (const o of s.options || []) need.add(`option.${o}`);
      }
    }
    const { MUSCLES } = await import('../js/catalog.js').catch(() => ({ MUSCLES: [] }));
    for (const mu of MUSCLES) need.add(`muscle.${mu}`);
    for (const k of IMAGE_KEYS) need.add(`drawing.${k}`);
    assert.deepEqual([...need].filter((k) => !(k in dict)), []);
  });
}

test('language detection picks the first supported browser language', () => {
  assert.equal(detectLanguage(['sv-SE', 'en']), 'sv');
  assert.equal(detectLanguage(['de-AT']), 'de');
  assert.equal(detectLanguage(['fr-FR', 'de-DE']), 'de');
  assert.equal(detectLanguage(['nb-NO', 'en-GB']), 'en');
  assert.equal(detectLanguage(['fr']), 'en');
  assert.equal(detectLanguage([]), 'en');
  assert.deepEqual(LANGUAGES.map((l) => l.id).sort(), Object.keys(_dicts).sort());
});

test('t fills placeholders and picks plural forms', () => {
  setLanguage('de');
  assert.equal(t('count.workouts', { n: 1 }), '1 Training');
  assert.equal(t('count.workouts', { n: 3 }), '3 Trainings');
  assert.equal(t('entry.setWeight', { n: 2 }), 'Satz 2 Gewicht');
  setLanguage('sv');
  assert.equal(t('count.machines', { n: 2 }), '2 maskiner');
  setLanguage('en');
  assert.equal(t('count.photos', { n: 1 }), '1 photo');
  assert.equal(t('no.such.key'), 'no.such.key');
  setLanguage('auto');
});
