// Preferences, backup (JSON export/import) and storage info.

import { h, toast, dialog, confirmDialog } from '../ui.js';
import * as store from '../store.js';
import { buildBackup, validateBackup, mergeData, dataUrlToBlob } from '../backup.js';
import { rerender } from '../router.js';
import { isoDay, fmtNum } from '../util.js';
import { pageHeader } from './common.js';
import { APP_VERSION } from '../version.js';

export async function renderSettings() {
  const prefs = await store.getPrefs();

  const unitSwitch = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Weight unit' },
    ['kg', 'lb'].map((u) => h('button', {
      class: prefs.unit === u ? 'on' : '', role: 'radio', 'aria-checked': String(prefs.unit === u),
      onclick: async () => { await store.setPrefs({ unit: u }); rerender(); },
    }, u)),
  );

  const stepKey = prefs.unit === 'lb' ? 'stepLb' : 'stepKg';
  const stepSelect = h('select', {
    'aria-label': 'Weight step',
    onchange: async (e) => { await store.setPrefs({ [stepKey]: Number(e.target.value) }); toast('Saved'); },
  }, (prefs.unit === 'lb' ? [1, 2.5, 5, 10] : [0.5, 1, 1.25, 2.5, 5]).map((v) => h('option', { value: v, selected: prefs[stepKey] === v }, `${fmtNum(v)} ${prefs.unit}`)));

  // Export
  const includePhotos = h('input', { type: 'checkbox', checked: true, id: 'inc-photos' });
  const exportFile = async () => {
    const backup = await buildBackup(await store.dumpAll(), { includePhotos: includePhotos.checked });
    const json = JSON.stringify(backup);
    return new File([json], `setto-backup-${isoDay()}.json`, { type: 'application/json' });
  };
  const download = async () => {
    const file = await exportFile();
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    await store.setPrefs({ lastExportAt: new Date().toISOString() });
    toast('Backup downloaded');
  };
  const canShareFiles = !!navigator.canShare && navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] });
  const share = async () => {
    const file = await exportFile();
    try {
      await navigator.share({ files: [file], title: 'Setto backup' });
      await store.setPrefs({ lastExportAt: new Date().toISOString() });
    } catch (err) {
      if (err.name !== 'AbortError') toast('Sharing failed, try Download instead');
    }
  };

  // Import
  const importInput = h('input', {
    type: 'file', accept: 'application/json,.json', hidden: true,
    onchange: async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await importBackup(file);
    },
  });

  // Storage
  const storageInfo = h('p', { class: 'muted small' }, 'Checking storage…');
  const persistBtn = h('button', { class: 'btn small', hidden: true }, 'Keep data safe');
  (async () => {
    const persisted = await navigator.storage?.persisted?.();
    const est = await navigator.storage?.estimate?.();
    const used = est?.usage != null ? `${fmtNum(est.usage / 1024 / 1024, 1)} MB used. ` : '';
    storageInfo.textContent = used + (persisted
      ? 'The browser will keep this data unless you delete it.'
      : 'The browser may clear this data if the device runs low on space. Export a backup now and then.');
    if (!persisted && navigator.storage?.persist) {
      persistBtn.hidden = false;
      persistBtn.onclick = async () => {
        const ok = await navigator.storage.persist();
        toast(ok ? 'Storage is now persistent' : 'The browser declined. Installing the app usually helps.');
        rerender();
      };
    }
  })();

  return h('section', { class: 'view' },
    pageHeader('Settings'),
    h('section', { class: 'section card' },
      h('h2', {}, 'Units'),
      h('div', { class: 'setting-row' }, h('span', {}, 'Weight unit'), unitSwitch),
      h('div', { class: 'setting-row' }, h('span', {}, 'Step for + / −'), stepSelect),
      h('p', { class: 'muted small' }, 'Applies to new exercises. Each logged exercise keeps the unit it was logged in.'),
    ),
    h('section', { class: 'section card' },
      h('h2', {}, 'Backup'),
      h('p', { class: 'muted small' },
        'Your data lives only on this device. Export a backup file to keep it safe or move it to another phone.',
        prefs.lastExportAt ? ` Last export: ${new Date(prefs.lastExportAt).toLocaleDateString()}.` : ''),
      h('label', { class: 'check-row', for: 'inc-photos' }, includePhotos, 'Include machine photos'),
      h('div', { class: 'row-actions left' },
        h('button', { class: 'btn primary', onclick: download }, 'Export backup'),
        canShareFiles ? h('button', { class: 'btn', onclick: share }, 'Share…') : null,
      ),
      h('div', { class: 'row-actions left' },
        importInput,
        h('button', { class: 'btn', onclick: () => importInput.click() }, 'Import backup…'),
      ),
    ),
    h('section', { class: 'section card' },
      h('h2', {}, 'Storage'),
      storageInfo,
      persistBtn,
    ),
    h('section', { class: 'section card' },
      h('h2', {}, 'About'),
      h('p', { class: 'small' }, `Setto ${APP_VERSION}. A slim gym log that works offline. No account, no tracking, no server storage.`),
      h('p', { class: 'muted small' }, 'Technogym and gym80 are trademarks of their owners. Setto is not affiliated with them. Machine names are used only to describe the equipment; drawings are Setto’s own.'),
    ),
  );
}

async function importBackup(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    toast('That file is not valid JSON.');
    return;
  }
  const result = validateBackup(parsed);
  if (!result.ok) {
    await dialog({
      title: 'Cannot import',
      body: h('div', {}, result.errors.slice(0, 6).map((e) => h('p', { class: 'small' }, e))),
      buttons: [{ label: 'OK', value: 'ok', class: 'primary' }],
    });
    return;
  }
  const c = result.counts;
  const choice = await dialog({
    title: 'Import backup',
    body: h('div', {},
      h('p', {}, `${c.workouts} workouts, ${c.machines} custom machines, ${c.profiles} machine settings, ${c.photos} photos.`),
      h('p', { class: 'muted small' }, 'Merge keeps your current data and adds the backup. Replace deletes everything on this device first.'),
    ),
    buttons: [
      { label: 'Cancel', value: 'cancel', class: 'ghost' },
      { label: 'Replace', value: 'replace', class: 'danger' },
      { label: 'Merge', value: 'merge', class: 'primary' },
    ],
  });
  if (choice !== 'merge' && choice !== 'replace') return;
  if (choice === 'replace' && !(await confirmDialog('Replace all data?', 'All workouts, machines and photos on this device will be replaced by the backup.', 'Replace', true))) return;

  try {
    const incoming = {
      ...result.data,
      photos: result.data.photos.map((p) => ({ id: p.id, machineId: p.machineId, createdAt: p.createdAt, blob: dataUrlToBlob(p.dataUrl) })),
    };
    const final = choice === 'merge' ? mergeData(await store.dumpAll(), incoming) : incoming;
    await store.restoreAll(final, { replace: true });
    toast('Backup imported');
    rerender();
  } catch (err) {
    console.error(err);
    toast('Import failed. Your data was not changed.');
  }
}
