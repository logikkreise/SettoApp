// Machine list (browse + pick for a workout), machine detail, custom machine form.

import { h, toast, confirmDialog } from '../ui.js';
import * as store from '../store.js';
import {
  allMachines, getMachine, matchesQuery, subtitle, settingsFor, isCardio, MANUFACTURERS, MUSCLES,
} from '../catalog.js';
import { IMAGE_KEYS } from '../illustrations.js';
import { go, rerender, debounced } from '../router.js';
import { uid, fmtDate } from '../util.js';
import { pageHeader, machineThumb, settingField, entrySummary, emptyState, icon } from './common.js';
import { addEntry, promptText } from './workout.js';
import { progressTeaser } from './progress.js';

const FILTERS = [
  { id: 'fav', label: 'Favorites', test: (m, p) => p?.favorite },
  { id: 'all', label: 'All', test: () => true },
  { id: 'technogym', label: 'Technogym', test: (m) => m.manufacturer === 'technogym' },
  { id: 'gym80', label: 'gym80', test: (m) => m.manufacturer === 'gym80' },
  { id: 'custom', label: 'My machines', test: (m) => m.custom },
  { id: 'cardio', label: 'Cardio', test: (m) => isCardio(m) },
];


// ---- List ----

export async function renderMachines({ query: params }) {
  const pickFor = params.pick || null;
  let currentQuery = '';
  const [machines, profiles] = await Promise.all([allMachines(), store.listProfiles()]);
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const hasFavorites = profiles.some((p) => p.favorite);
  // Each visit starts on Favorites (if any) or All, with an empty search.
  let currentFilter = null;
  const filterId = () => currentFilter || (hasFavorites ? 'fav' : 'all');

  const list = h('div', { class: 'machine-list' });
  const rows = [];

  const groups = new Map();
  for (const m of machines) {
    const key = m.custom ? 'My machines' : subtitle(m);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  }

  for (const [title, items] of groups) {
    const groupRows = [];
    for (const m of items) {
      const profile = profileMap.get(m.id);
      const star = h('button', {
        class: `icon-btn star ${profile?.favorite ? 'on' : ''}`,
        'aria-label': profile?.favorite ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`,
        'aria-pressed': profile?.favorite ? 'true' : 'false',
        onclick: async (e) => {
          e.preventDefault();
          e.stopPropagation();
          const p = await store.getProfile(m.id);
          p.favorite = !p.favorite;
          await store.saveProfile(p);
          profileMap.set(m.id, p);
          star.classList.toggle('on', p.favorite);
          star.setAttribute('aria-pressed', String(p.favorite));
        },
      }, icon('star'));
      const row = h(pickFor ? 'button' : 'a', {
        class: 'machine-row',
        href: pickFor ? null : `#/machine/${encodeURIComponent(m.id)}`,
        type: pickFor ? 'button' : null,
        onclick: pickFor ? async () => {
          const eid = await addEntry(pickFor, m.id);
          go(`#/w/${pickFor}/e/${eid}`);
        } : null,
      },
        await machineThumb(m, profile),
        h('div', { class: 'machine-row-body' },
          h('span', { class: 'name' }, m.name),
          h('span', { class: 'muted small' }, (m.muscles || []).join(', ')),
        ),
        star,
      );
      row.machine = m;
      rows.push(row);
      groupRows.push(row);
    }
    const group = h('div', { class: 'machine-group' }, h('h2', { class: 'group-title' }, title), groupRows);
    group.rows = groupRows;
    list.append(group);
  }

  const empty = h('p', { class: 'muted empty-inline', hidden: true }, 'No machines match. You can add your own.');

  const applyFilter = () => {
    const f = FILTERS.find((x) => x.id === filterId());
    for (const row of rows) {
      row.hidden = !(f.test(row.machine, profileMap.get(row.machine.id)) && matchesQuery(row.machine, currentQuery));
    }
    let any = false;
    for (const group of list.children) {
      const visible = group.rows.some((r) => !r.hidden);
      group.hidden = !visible;
      any ||= visible;
    }
    empty.hidden = any;
    for (const chip of chips.children) {
      chip.classList.toggle('on', chip.dataset.id === filterId());
      chip.setAttribute('aria-selected', String(chip.dataset.id === filterId()));
    }
  };

  const chips = h('div', { class: 'filter-chips', role: 'tablist' },
    FILTERS.filter((f) => f.id !== 'fav' || hasFavorites).map((f) => h('button', {
      class: 'chip-btn', 'data-id': f.id, role: 'tab',
      onclick: () => { currentFilter = f.id; applyFilter(); },
    }, f.label)),
  );

  const search = h('input', {
    type: 'search', placeholder: 'Search machines or muscles', value: currentQuery, 'aria-label': 'Search machines',
    oninput: (e) => { currentQuery = e.target.value; applyFilter(); },
  });

  applyFilter();

  return h('section', { class: 'view' },
    pageHeader(pickFor ? 'Add machine' : 'Machines', {
      back: pickFor ? `#/w/${pickFor}` : null,
      actions: [h('a', { class: 'btn small', href: `#/machine-new${pickFor ? `?pick=${pickFor}` : ''}` }, icon('plus'), 'Custom')],
    }),
    h('div', { class: 'sticky-tools' }, search, chips),
    list,
    empty,
  );
}

// ---- Detail ----

export async function renderMachineDetail({ id }) {
  const machine = await getMachine(id);
  if (!machine) return emptyState('Machine not found', null, h('a', { class: 'btn', href: '#/machines' }, 'All machines'));
  const profile = await store.getProfile(id);
  const [history, active] = await Promise.all([store.entriesFor(id), store.getActiveWorkout()]);

  const saveProfile = debounced(() => store.saveProfile(profile));

  const fav = h('button', {
    class: `icon-btn star ${profile.favorite ? 'on' : ''}`,
    'aria-label': 'Favorite', 'aria-pressed': String(!!profile.favorite),
    onclick: async () => {
      profile.favorite = !profile.favorite;
      await store.saveProfile(profile);
      fav.classList.toggle('on', profile.favorite);
      fav.setAttribute('aria-pressed', String(profile.favorite));
    },
  }, icon('star'));

  // Photo
  const fileInput = h('input', {
    type: 'file', accept: 'image/*', hidden: true,
    onchange: async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await saveProfile.flush();
        const blob = await store.shrinkImage(file);
        await store.setMachinePhoto(id, blob);
        toast('Photo saved on this device');
        rerender();
      } catch (err) {
        console.error(err);
        toast('Could not read that image');
      }
    },
  });
  const photoActions = h('div', { class: 'photo-actions' },
    fileInput,
    h('button', { class: 'btn small', onclick: () => fileInput.click() }, icon('camera'), profile.photoId ? 'Change photo' : 'Add photo'),
    profile.photoId ? h('button', {
      class: 'btn small ghost',
      onclick: async () => { await saveProfile.flush(); await store.clearMachinePhoto(id); rerender(); },
    }, 'Use drawing') : null,
  );

  // My settings
  const defs = settingsFor(machine, profile).filter((s) => !(isCardio(machine) && s.type === 'number' && ['duration', 'distance'].includes(s.id)));
  const fields = defs.map((s) => settingField(s, profile.settings[s.id], (v) => { profile.settings[s.id] = v; saveProfile(); },
    s.extra ? {
      onRemove: async () => {
        await saveProfile.flush();
        profile.extraSettings = profile.extraSettings.filter((x) => x.id !== s.id);
        delete profile.settings[s.id];
        await store.saveProfile(profile);
        rerender();
      },
    } : {}));

  const historyList = history.slice(0, 30).map(({ entry, workout }) => h('a', { class: 'history-row', href: `#/w/${workout.id}/e/${entry.id}` },
    h('span', { class: 'muted small' }, fmtDate(workout.startedAt, { day: 'numeric', month: 'short', year: '2-digit' })),
    h('span', {}, entrySummary(entry, machine) || '–'),
  ));

  return h('section', { class: 'view' },
    pageHeader(machine.name, { back: '#/machines', sub: subtitle(machine), actions: [fav] }),
    h('div', { class: 'machine-hero' }, await machineThumb(machine, profile, 'lg'), photoActions),
    machine.description ? h('p', {}, machine.description) : null,
    machine.muscles?.length ? h('div', { class: 'chips' }, machine.muscles.map((mu) => h('span', { class: 'chip' }, mu))) : null,
    h('button', {
      class: 'btn primary block',
      onclick: async () => {
        await saveProfile.flush();
        const w = active || await store.startWorkout();
        const eid = await addEntry(w.id, id);
        go(`#/w/${w.id}/e/${eid}`);
      },
    }, active ? 'Add to current workout' : 'Start workout with this machine'),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' },
        h('h2', {}, 'My settings'),
        h('button', {
          class: 'link-btn',
          onclick: async () => {
            const label = await promptText('Add a setting', 'e.g. Foot plate, Pin hole, Bench angle');
            if (!label) return;
            await saveProfile.flush();
            profile.extraSettings = [...(profile.extraSettings || []), { id: `x-${uid().slice(0, 8)}`, label, type: 'position' }];
            await store.saveProfile(profile);
            rerender();
          },
        }, '+ Add setting'),
      ),
      h('p', { class: 'muted small' }, 'Saved for next time. Updated automatically when you log this machine.'),
      fields.length ? h('div', { class: 'grid-fields' }, fields) : null,
      h('div', { class: 'field' },
        h('label', { for: 'm-note' }, 'Note'),
        h('textarea', { id: 'm-note', rows: 2, placeholder: 'e.g. use the 3rd hole for the foot plate', oninput: (e) => { profile.note = e.target.value; saveProfile(); } }, profile.note || ''),
      ),
    ),
    h('section', { class: 'section' },
      h('h2', {}, 'History'),
      await progressTeaser(machine, history),
      historyList.length ? h('div', { class: 'history-list' }, historyList) : h('p', { class: 'muted small' }, 'Not logged yet.'),
    ),
    machine.custom ? h('div', { class: 'row-actions' },
      h('button', {
        class: 'btn ghost danger-text',
        onclick: async () => {
          if (!(await confirmDialog('Delete machine?', 'Past workouts keep their entries, shown under the machine’s name.', 'Delete', true))) return;
          await store.deleteCustomMachine(id);
          toast('Machine deleted');
          go('#/machines');
        },
      }, 'Delete'),
      h('a', { class: 'btn', href: `#/machine-edit/${encodeURIComponent(id)}` }, 'Edit'),
    ) : null,
  );
}

// ---- Custom machine form ----

const CARDIO_DEFAULT_SETTINGS = [
  { id: 'level', label: 'Level', type: 'number' },
  { id: 'duration', label: 'Duration', type: 'number', unit: 'min' },
  { id: 'distance', label: 'Distance', type: 'number', unit: 'm' },
];

export async function renderMachineForm({ id, query }) {
  const existing = id ? await getMachine(id) : null;
  if (id && !existing?.custom) return emptyState('Only your own machines can be edited', null, h('a', { class: 'btn', href: '#/machines' }, 'Back'));

  const m = existing ? structuredClone(existing) : {
    id: `custom-${uid()}`, manufacturer: '', series: '', name: '', description: '',
    category: 'strength', load: 'stack', muscles: [], settings: [], image: { type: 'illustration', key: 'chest-press' },
  };
  const pickFor = query.pick;

  const settingsList = h('div', { class: 'settings-editor' });
  const drawSettings = () => {
    settingsList.replaceChildren(...m.settings.map((s, i) => h('div', { class: 'setting-edit-row' },
      h('input', { type: 'text', value: s.label, placeholder: 'Setting name, e.g. Seat height', 'aria-label': 'Setting name', oninput: (e) => { s.label = e.target.value; } }),
      h('input', { type: 'text', value: s.unit || '', placeholder: 'Unit', class: 'unit-input', 'aria-label': 'Unit (optional)', oninput: (e) => { s.unit = e.target.value.trim(); } }),
      h('button', { type: 'button', class: 'icon-btn small', 'aria-label': 'Remove setting', onclick: () => { m.settings.splice(i, 1); drawSettings(); } }, icon('close')),
    )));
  };
  drawSettings();

  const field = (label, input) => h('div', { class: 'field' }, h('label', {}, label, input));
  const select = (value, options, onchange) => h('select', { onchange: (e) => onchange(e.target.value) },
    options.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));

  const form = h('form', {
    class: 'form',
    onsubmit: async (e) => {
      e.preventDefault();
      m.name = m.name.trim();
      if (!m.name) { toast('Please give the machine a name'); return; }
      const known = Object.entries(MANUFACTURERS).find(([, label]) => label.toLowerCase() === m.manufacturer.trim().toLowerCase());
      m.manufacturer = known ? known[0] : m.manufacturer.trim();
      m.settings = m.settings
        .filter((s) => s.label.trim())
        .map((s) => ({
          id: s.id || `s-${uid().slice(0, 8)}`,
          label: s.label.trim(),
          type: s.unit ? 'number' : 'position',
          ...(s.unit ? { unit: s.unit } : {}),
        }));
      if (m.category === 'cardio') {
        m.load = 'cardio';
        if (!m.settings.length) m.settings = structuredClone(CARDIO_DEFAULT_SETTINGS);
      } else if (m.load === 'cardio') {
        m.load = 'stack';
      }
      await store.saveCustomMachine(m);
      if (pickFor) {
        const eid = await addEntry(pickFor, m.id);
        go(`#/w/${pickFor}/e/${eid}`);
      } else {
        go(`#/machine/${encodeURIComponent(m.id)}`);
      }
    },
  },
    field('Name', h('input', { type: 'text', value: m.name, required: true, placeholder: 'e.g. Leg Press', oninput: (e) => { m.name = e.target.value; } })),
    h('div', { class: 'grid-fields' },
      field('Manufacturer', h('input', { type: 'text', list: 'manufacturers', value: MANUFACTURERS[m.manufacturer] || m.manufacturer, placeholder: 'optional', oninput: (e) => { m.manufacturer = e.target.value; } })),
      field('Series / model', h('input', { type: 'text', value: m.series, placeholder: 'optional', oninput: (e) => { m.series = e.target.value; } })),
    ),
    h('datalist', { id: 'manufacturers' }, Object.values(MANUFACTURERS).map((v) => h('option', { value: v }))),
    field('Short description', h('input', { type: 'text', value: m.description, placeholder: 'optional', oninput: (e) => { m.description = e.target.value; } })),
    h('div', { class: 'grid-fields' },
      field('Type', select(m.category, [['strength', 'Strength'], ['cardio', 'Cardio']], (v) => { m.category = v; })),
      field('Load', select(m.load === 'cardio' ? 'stack' : m.load, [['stack', 'Weight stack'], ['plate', 'Plate-loaded'], ['bodyweight', 'Bodyweight'], ['other', 'Other']], (v) => { m.load = v; })),
    ),
    field('Drawing', select(m.image?.key, IMAGE_KEYS.map((k) => [k, k.replace(/-/g, ' ')]), (v) => { m.image = { type: 'illustration', key: v }; })),
    h('fieldset', { class: 'muscles' },
      h('legend', {}, 'Muscles'),
      MUSCLES.map((mu) => h('label', { class: 'check-chip' },
        h('input', {
          type: 'checkbox', checked: m.muscles.includes(mu),
          onchange: (e) => { m.muscles = e.target.checked ? [...m.muscles, mu] : m.muscles.filter((x) => x !== mu); },
        }),
        h('span', {}, mu))),
    ),
    h('section', { class: 'section' },
      h('h2', {}, 'Settings on this machine'),
      h('p', { class: 'muted small' }, 'Things you adjust, like seat height or back pad. Add a unit (e.g. cm, °) for numeric settings. Cardio machines get level, duration and distance if you leave this empty.'),
      settingsList,
      h('button', { type: 'button', class: 'btn small', onclick: () => { m.settings.push({ label: '' }); drawSettings(); settingsList.querySelector('.setting-edit-row:last-child input')?.focus(); } }, icon('plus'), 'Add setting'),
    ),
    h('div', { class: 'row-actions' },
      h('a', { class: 'btn ghost', href: existing ? `#/machine/${encodeURIComponent(m.id)}` : (pickFor ? `#/machines?pick=${pickFor}` : '#/machines') }, 'Cancel'),
      h('button', { class: 'btn primary', type: 'submit' }, existing ? 'Save' : (pickFor ? 'Create and log' : 'Create machine')),
    ),
  );

  return h('section', { class: 'view' },
    pageHeader(existing ? 'Edit machine' : 'New machine', { back: existing ? `#/machine/${encodeURIComponent(m.id)}` : (pickFor ? `#/machines?pick=${pickFor}` : '#/machines') }),
    form,
  );
}
