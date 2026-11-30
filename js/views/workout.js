// Today / workout / exercise entry views.

import { h, toast, confirmDialog, dialog } from '../ui.js';
import * as store from '../store.js';
import { getMachine, isCardio, settingsFor, subtitle } from '../catalog.js';
import { go, rerender, debounced } from '../router.js';
import { uid, fmtDate, fmtTime, fmtDuration, fmtNum, fmtInputNum, parseNum, volume } from '../util.js';
import { pageHeader, machineThumb, settingField, entrySummary, settingsChips, emptyState, icon } from './common.js';

// ---- Today ----

export async function renderToday() {
  const active = await store.getActiveWorkout();
  if (active) return renderWorkout({ id: active.id });

  const workouts = await store.listWorkouts();
  const last = workouts[0];
  const startBtn = h('button', {
    class: 'btn primary big',
    onclick: async () => {
      const w = await store.startWorkout();
      go(`#/machines?pick=${w.id}`);
    },
  }, 'Start workout');

  let lastCard = null;
  if (last) {
    lastCard = h('a', { class: 'card link-card', href: `#/w/${last.id}` },
      h('p', { class: 'muted small' }, 'Last workout'),
      h('h3', {}, fmtDate(last.startedAt)),
      h('p', { class: 'muted' }, workoutStats(last)),
    );
  }

  return h('section', { class: 'view' },
    pageHeader('Setto'),
    h('div', { class: 'hero' },
      h('p', { class: 'muted' }, last ? 'Ready for the next session?' : 'Log machines, settings and weights. Everything stays on this device.'),
      startBtn,
    ),
    lastCard,
  );
}

function workoutStats(w) {
  const parts = [`${w.entries.length} ${w.entries.length === 1 ? 'machine' : 'machines'}`];
  if (w.endedAt) parts.push(fmtDuration(new Date(w.endedAt) - new Date(w.startedAt)));
  const byUnit = {};
  for (const e of w.entries) byUnit[e.unit || 'kg'] = (byUnit[e.unit || 'kg'] || 0) + volume(e.sets);
  for (const [unit, v] of Object.entries(byUnit)) if (v) parts.push(`${fmtNum(v, 0)} ${unit} volume`);
  return parts.join(' · ');
}

export { workoutStats };

// ---- Workout ----

export async function renderWorkout({ id }) {
  const w = await store.getWorkout(id);
  if (!w) return emptyState('Workout not found', 'It may have been deleted.', h('a', { class: 'btn', href: '#/' }, 'Back to start'));
  const active = !w.endedAt;

  const saveNote = debounced(() => store.saveWorkout(w));

  const entries = await Promise.all(w.entries.map(async (e) => {
    const machine = await getMachine(e.machineId);
    const profile = await store.getProfile(e.machineId);
    return h('a', { class: 'card entry-card', href: `#/w/${w.id}/e/${e.id}` },
      await machineThumb(machine || { name: e.machineName }, profile),
      h('div', { class: 'entry-body' },
        h('h3', {}, machine?.name || e.machineName || 'Unknown machine'),
        h('p', {}, entrySummary(e, machine) || h('span', { class: 'muted' }, 'Nothing logged yet')),
        settingsChips(e, machine, profile),
      ),
      icon('chevron', 'icon chevron'),
    );
  }));

  const actions = [];
  if (active) {
    actions.push(h('button', {
      class: 'btn primary',
      onclick: async () => {
        await saveNote.flush();
        if (!w.entries.length) {
          if (!(await confirmDialog('Discard workout?', 'Nothing was logged, so the workout will be removed.', 'Discard', true))) return;
          await store.deleteWorkout(w.id);
          go('#/');
          return;
        }
        w.endedAt = new Date().toISOString();
        await store.saveWorkout(w);
        toast('Workout saved');
        go(`#/w/${w.id}`);
      },
    }, 'Finish workout'));
  } else {
    actions.push(h('button', {
      class: 'btn ghost danger-text',
      onclick: async () => {
        if (!(await confirmDialog('Delete workout?', `${fmtDate(w.startedAt)} will be removed from this device.`, 'Delete', true))) return;
        await store.deleteWorkout(w.id);
        toast('Workout deleted');
        go('#/history');
      },
    }, 'Delete workout'));
  }

  const sub = active
    ? `Started ${fmtTime(w.startedAt)}`
    : `${fmtTime(w.startedAt)}–${fmtTime(w.endedAt)} · ${fmtDuration(new Date(w.endedAt) - new Date(w.startedAt))}`;

  return h('section', { class: 'view' },
    pageHeader(active ? 'Workout' : fmtDate(w.startedAt), { back: active ? null : '#/history', sub }),
    entries.length ? h('div', { class: 'stack' }, entries) : emptyState('No machines yet', 'Add the first machine you are using.'),
    h('a', { class: 'btn block', href: `#/machines?pick=${w.id}` }, icon('plus'), 'Add machine'),
    h('div', { class: 'field' },
      h('label', { for: 'w-note' }, 'Notes'),
      h('textarea', { id: 'w-note', rows: 2, placeholder: 'How did it go?', oninput: (e) => { w.note = e.target.value; saveNote(); } }, w.note || ''),
    ),
    h('div', { class: 'row-actions' }, actions),
  );
}

// ---- Adding a machine to a workout ----

/** Creates an entry prefilled with the user's saved settings and last weights. Returns its id. */
export async function addEntry(workoutId, machineId) {
  const w = await store.getWorkout(workoutId);
  const machine = await getMachine(machineId);
  if (!w || !machine) throw new Error('Workout or machine not found');
  const [profile, last, prefs] = await Promise.all([
    store.getProfile(machineId), store.lastEntryFor(machineId), store.getPrefs(),
  ]);
  const cardio = isCardio(machine);
  const lastSet = last?.entry.sets?.[0];
  const entry = {
    id: uid(),
    machineId,
    machineName: machine.name,
    kind: cardio ? 'cardio' : 'strength',
    unit: last?.entry.unit || prefs.unit,
    settings: { ...(last?.entry.settings || {}), ...profile.settings },
    sets: cardio ? [] : [{ weight: lastSet?.weight ?? null, reps: lastSet?.reps ?? null }],
    note: '',
  };
  w.entries.push(entry);
  await store.saveWorkout(w);
  return entry.id;
}

// ---- Entry editor ----

export async function renderEntry({ wid, eid }) {
  const w = await store.getWorkout(wid);
  const entry = w?.entries.find((e) => e.id === eid);
  if (!entry) return emptyState('Exercise not found', null, h('a', { class: 'btn', href: '#/' }, 'Back'));

  const machine = (await getMachine(entry.machineId)) || { id: entry.machineId, name: entry.machineName, settings: [] };
  const [profile, last, prefs] = await Promise.all([
    store.getProfile(entry.machineId), store.lastEntryFor(entry.machineId, entry.id), store.getPrefs(),
  ]);
  const isActive = !w.endedAt;
  const cardio = entry.kind === 'cardio';
  const step = entry.unit === 'lb' ? prefs.stepLb : prefs.stepKg;

  const save = debounced(async () => {
    await store.saveWorkout(w);
    // The live workout's settings become the remembered settings for this machine.
    if (isActive) {
      profile.settings = { ...profile.settings, ...entry.settings };
      await store.saveProfile(profile);
    }
  });

  // Settings
  const defs = settingsFor(machine, profile);
  const settingFields = defs.map((s) => settingField(s, entry.settings[s.id], (v) => {
    entry.settings[s.id] = v;
    save();
  }, s.extra ? {
    onRemove: async () => {
      profile.extraSettings = profile.extraSettings.filter((x) => x.id !== s.id);
      delete profile.settings[s.id];
      await save.flush();
      await store.saveProfile(profile);
      rerender();
    },
  } : {}));

  const addSettingBtn = h('button', {
    type: 'button', class: 'link-btn',
    onclick: async () => {
      const label = await promptText('Add a setting', 'e.g. Foot plate, Pin hole, Bench angle');
      if (!label) return;
      await save.flush();
      profile.extraSettings = [...(profile.extraSettings || []), { id: `x-${uid().slice(0, 8)}`, label, type: 'position' }];
      await store.saveProfile(profile);
      rerender();
    },
  }, '+ Add setting');

  // Sets
  let setsSection = null;
  if (!cardio) {
    const rows = entry.sets.map((s, i) => h('div', { class: 'set-row' },
      h('span', { class: 'set-no' }, i + 1),
      stepper({ value: s.weight, step, label: `Set ${i + 1} weight`, suffix: entry.unit, onChange: (v) => { s.weight = v; save(); } }),
      stepper({ value: s.reps, step: 1, label: `Set ${i + 1} reps`, suffix: 'reps', onChange: (v) => { s.reps = v; save(); } }),
      h('button', {
        class: 'icon-btn small', 'aria-label': `Remove set ${i + 1}`,
        onclick: async () => { entry.sets.splice(i, 1); await save.flush(); await store.saveWorkout(w); rerender(); },
      }, icon('close')),
    ));
    setsSection = h('section', { class: 'section' },
      h('div', { class: 'section-head' },
        h('h2', {}, 'Sets'),
        h('button', {
          type: 'button', class: 'link-btn',
          onclick: async () => { entry.unit = entry.unit === 'kg' ? 'lb' : 'kg'; await store.saveWorkout(w); rerender(); },
          title: 'Switch unit for this exercise',
        }, `Unit: ${entry.unit}`),
      ),
      h('div', { class: 'sets' }, rows),
      h('button', {
        class: 'btn block',
        onclick: async () => {
          const prev = entry.sets[entry.sets.length - 1];
          entry.sets.push({ weight: prev?.weight ?? null, reps: prev?.reps ?? null });
          await store.saveWorkout(w);
          await rerender();
          document.querySelectorAll('.set-row')[entry.sets.length - 1]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        },
      }, icon('plus'), 'Add set'),
    );
  }

  // Last time
  let lastBox = null;
  if (last) {
    lastBox = h('div', { class: 'last-time' },
      h('span', { class: 'muted small' }, `Last time · ${fmtDate(last.workout.startedAt, { day: 'numeric', month: 'short' })}`),
      h('span', {}, entrySummary(last.entry, machine) || '–'),
      !cardio && last.entry.sets.length ? h('button', {
        class: 'link-btn',
        onclick: async () => {
          entry.sets = last.entry.sets.map((s) => ({ weight: s.weight, reps: s.reps }));
          entry.unit = last.entry.unit || entry.unit;
          await store.saveWorkout(w);
          rerender();
        },
      }, 'Copy sets') : null,
    );
  }

  return h('section', { class: 'view' },
    pageHeader(machine.name, { back: `#/w/${w.id}`, sub: subtitle(machine) }),
    h('div', { class: 'machine-head' },
      h('a', { href: `#/machine/${encodeURIComponent(machine.id)}`, 'aria-label': 'Machine details' }, await machineThumb(machine, profile, 'md')),
      lastBox || h('p', { class: 'muted small' }, 'First time on this machine.'),
    ),
    h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', {}, cardio ? 'Session' : 'Machine settings'), addSettingBtn),
      settingFields.length ? h('div', { class: 'grid-fields' }, settingFields) : h('p', { class: 'muted small' }, 'No settings yet.'),
    ),
    setsSection,
    h('div', { class: 'field' },
      h('label', { for: 'e-note' }, 'Note'),
      h('input', { id: 'e-note', type: 'text', value: entry.note || '', placeholder: 'e.g. felt easy, go up next time', oninput: (e) => { entry.note = e.target.value; save(); } }),
    ),
    h('div', { class: 'row-actions' },
      h('button', {
        class: 'btn ghost danger-text',
        onclick: async () => {
          if (!(await confirmDialog('Remove exercise?', `${machine.name} will be removed from this workout.`, 'Remove', true))) return;
          await save.flush();
          w.entries = w.entries.filter((e) => e.id !== entry.id);
          await store.saveWorkout(w);
          go(`#/w/${w.id}`);
        },
      }, 'Remove'),
      h('a', { class: 'btn primary', href: `#/w/${w.id}` }, 'Done'),
    ),
  );
}

function stepper({ value, step, label, suffix, onChange }) {
  const input = h('input', {
    type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': label,
    value: fmtInputNum(value),
    oninput: (e) => onChange(parseNum(e.target.value.replace(/[^\d.,-]/g, ''))),
  });
  const bump = (dir) => {
    const current = parseNum(input.value) ?? 0;
    const next = Math.max(0, Math.round((current + dir * step) * 100) / 100);
    input.value = fmtInputNum(next);
    onChange(next);
  };
  return h('div', { class: 'stepper' },
    h('button', { type: 'button', class: 'step-btn', 'aria-label': `Decrease ${label}`, onclick: () => bump(-1) }, icon('minus')),
    h('div', { class: 'step-input' }, input, h('span', { class: 'unit' }, suffix)),
    h('button', { type: 'button', class: 'step-btn', 'aria-label': `Increase ${label}`, onclick: () => bump(1) }, icon('plus')),
  );
}

async function promptText(title, placeholder) {
  const input = h('input', { type: 'text', placeholder, autocomplete: 'off', name: 'value' });
  const result = await dialog({
    title,
    body: input,
    buttons: [{ label: 'Cancel', value: 'cancel', class: 'ghost' }, { label: 'Add', value: 'ok', class: 'primary' }],
  });
  return result === 'ok' ? input.value.trim() : null;
}

export { promptText };
