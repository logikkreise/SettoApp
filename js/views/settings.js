// Preferences, backup (JSON export/import) and storage info.

import { h, toast, dialog, confirmDialog } from '../ui.js';
import * as store from '../store.js';
import { buildBackup, validateBackup, mergeData, dataUrlToBlob } from '../backup.js';
import { rerender } from '../router.js';
import { isoDay, fmtNum, fmtDate } from '../util.js';
import { pageHeader } from './common.js';
import { APP_VERSION, REPO_URL } from '../version.js';
import { t, LANGUAGES, languageChoice, setLanguage, detectLanguage } from '../i18n.js';

export async function renderSettings() {
  const prefs = await store.getPrefs();

  const autoName = LANGUAGES.find((l) => l.id === detectLanguage()).name;
  const langSelect = h('select', {
    id: 'lang',
    onchange: (e) => setLanguage(e.target.value),
  },
    h('option', { value: 'auto', selected: languageChoice() === 'auto' }, t('settings.languageAuto', { name: autoName })),
    LANGUAGES.map((l) => h('option', { value: l.id, lang: l.id, selected: languageChoice() === l.id }, l.name)),
  );

  const unitSwitch = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': t('settings.weightUnit') },
    ['kg', 'lb'].map((u) => h('button', {
      class: prefs.unit === u ? 'on' : '', role: 'radio', 'aria-checked': String(prefs.unit === u),
      onclick: async () => { await store.setPrefs({ unit: u }); rerender(); },
    }, u)),
  );

  const stepKey = prefs.unit === 'lb' ? 'stepLb' : 'stepKg';
  const stepSelect = h('select', {
    'aria-label': t('settings.step'),
    onchange: async (e) => { await store.setPrefs({ [stepKey]: Number(e.target.value) }); toast(t('common.saved')); },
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
    toast(t('settings.downloaded'));
  };
  const canShareFiles = !!navigator.canShare && navigator.canShare({ files: [new File(['{}'], 'x.json', { type: 'application/json' })] });
  const share = async () => {
    const file = await exportFile();
    try {
      await navigator.share({ files: [file], title: t('settings.shareTitle') });
      await store.setPrefs({ lastExportAt: new Date().toISOString() });
    } catch (err) {
      if (err.name !== 'AbortError') toast(t('settings.shareFailed'));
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
  const storageInfo = h('p', { class: 'muted small' }, t('settings.checkingStorage'));
  const persistBtn = h('button', { class: 'btn small', hidden: true }, t('settings.persist'));
  (async () => {
    const persisted = await navigator.storage?.persisted?.();
    const est = await navigator.storage?.estimate?.();
    const used = est?.usage != null ? `${t('settings.used', { size: `${fmtNum(est.usage / 1024 / 1024, 1)} MB` })} ` : '';
    storageInfo.textContent = used + (persisted ? t('settings.persisted') : t('settings.notPersisted'));
    if (!persisted && navigator.storage?.persist) {
      persistBtn.hidden = false;
      persistBtn.onclick = async () => {
        const ok = await navigator.storage.persist();
        toast(ok ? t('settings.persistOk') : t('settings.persistDeclined'));
        rerender();
      };
    }
  })();

  return h('section', { class: 'view' },
    pageHeader(t('settings.title'), { back: '#/' }),
    h('section', { class: 'section card' },
      h('h2', {}, t('settings.language')),
      h('div', { class: 'setting-row' }, h('label', { for: 'lang' }, t('settings.appLanguage')), langSelect),
      h('p', { class: 'muted small' }, t('settings.languageHelp')),
    ),
    h('section', { class: 'section card' },
      h('h2', {}, t('settings.units')),
      h('div', { class: 'setting-row' }, h('span', {}, t('settings.weightUnit')), unitSwitch),
      h('div', { class: 'setting-row' }, h('span', {}, t('settings.stepLabel')), stepSelect),
      h('p', { class: 'muted small' }, t('settings.unitsHelp')),
    ),
    h('section', { class: 'section card' },
      h('h2', {}, t('settings.backup')),
      h('p', { class: 'muted small' },
        t('settings.backupHelp'),
        prefs.lastExportAt ? ` ${t('settings.lastExport', { date: fmtDate(prefs.lastExportAt, { day: 'numeric', month: 'short', year: 'numeric' }) })}` : ''),
      h('label', { class: 'check-row', for: 'inc-photos' }, includePhotos, t('settings.includePhotos')),
      h('div', { class: 'row-actions left' },
        h('button', { class: 'btn primary', onclick: download }, t('settings.export')),
        canShareFiles ? h('button', { class: 'btn', onclick: share }, t('settings.share')) : null,
      ),
      h('div', { class: 'row-actions left' },
        importInput,
        h('button', { class: 'btn', onclick: () => importInput.click() }, t('settings.import')),
      ),
    ),
    h('section', { class: 'section card' },
      h('h2', {}, t('settings.storage')),
      storageInfo,
      persistBtn,
    ),
    h('section', { class: 'section card' },
      h('h2', {}, t('settings.about')),
      h('p', { class: 'small' }, t('settings.aboutText', { version: APP_VERSION })),
      h('p', { class: 'small' },
        t('settings.sourceText') + ' ',
        h('a', { class: 'text-link', href: REPO_URL, target: '_blank', rel: 'noopener' }, t('settings.sourceLink')),
      ),
      h('p', { class: 'muted small' }, t('settings.trademarks')),
    ),
  );
}

async function importBackup(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    toast(t('import.notJson'));
    return;
  }
  const result = validateBackup(parsed);
  if (!result.ok) {
    await dialog({
      title: t('import.cannot'),
      body: h('div', {}, result.errors.slice(0, 6).map((e) => h('p', { class: 'small' }, t(e.key, e.vars)))),
      buttons: [{ label: t('common.ok'), value: 'ok', class: 'primary' }],
    });
    return;
  }
  const c = result.counts;
  const choice = await dialog({
    title: t('import.title'),
    body: h('div', {},
      h('p', {}, [
        t('count.workouts', { n: c.workouts }), t('count.customMachines', { n: c.machines }),
        t('count.machineSettings', { n: c.profiles }), t('count.photos', { n: c.photos }),
      ].join(', ') + '.'),
      h('p', { class: 'muted small' }, t('import.help')),
    ),
    buttons: [
      { label: t('common.cancel'), value: 'cancel', class: 'ghost' },
      { label: t('import.replace'), value: 'replace', class: 'danger' },
      { label: t('import.merge'), value: 'merge', class: 'primary' },
    ],
  });
  if (choice !== 'merge' && choice !== 'replace') return;
  if (choice === 'replace' && !(await confirmDialog(t('import.replaceTitle'), t('import.replaceText'), t('import.replace'), true))) return;

  try {
    const incoming = {
      ...result.data,
      photos: result.data.photos.map((p) => ({ id: p.id, machineId: p.machineId, createdAt: p.createdAt, blob: dataUrlToBlob(p.dataUrl) })),
    };
    const final = choice === 'merge' ? mergeData(await store.dumpAll(), incoming) : incoming;
    await store.restoreAll(final, { replace: true });
    toast(t('import.done'));
    rerender();
  } catch (err) {
    console.error(err);
    toast(t('import.failed'));
  }
}
