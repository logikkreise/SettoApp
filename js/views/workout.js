// Today / workout / exercise entry views.

import { h, toast, confirmDialog, dialog } from '../ui.js';
import * as store from '../store.js';
import { getMachine, isCardio, settingsFor, subtitle } from '../catalog.js';
import { go, rerender, debounced } from '../router.js';
import { uid, fmtDate, fmtTime, fmtDuration, fmtNum, fmtInputNum, parseNum, volume, isoDay, isoTime, workoutTimes, workoutDuration } from '../util.js';
import { pageHeader, machineThumb, settingField, entrySummary, settingsChips, emptyState, icon } from './common.js';
import { weekStart, weekStreak } from '../progress.js';
import { t, locale } from '../i18n.js';

// ---- Today ----

export async function renderToday() {
  const active = await store.getActiveWorkout();
  if (active) return renderWorkout({ id: active.id });

  const workouts = await store.listWorkouts();
  const last = workouts[0];
  const startBtn = h('button', {
    class: 'btn primary big block',
    onclick: async () => {
      const w = await store.startWorkout();
      go(`#/machines?pick=${w.id}`);
    },
  }, t('today.start'));

  const pastBtn = h('button', {
    class: 'link-btn center',
    onclick: async () => {
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const times = await askWorkoutTimes(t('today.pastTitle'), { startedAt: yesterday.toISOString(), timeUnknown: true, durationUnknown: true });
      if (!times) return;
      const w = await store.createPastWorkout(times);
      go(`#/machines?pick=${w.id}`);
    },
  }, t('today.logPast'));

  return h('section', { class: 'view' },
    pageHeader('Setto', { logo: true, settings: true }),
    weekCard(workouts, startBtn),
    workouts.length ? null : h('p', { class: 'muted' }, t('today.intro')),
    last?.entries.length ? await lastWorkoutCard(last) : null,
    await favoritesRow(),
    pastBtn,
  );
}

/** Dark card with this week's training days (Mon–Sun), the week streak and the start button. */
function weekCard(workouts, startBtn) {
  const logged = workouts.filter((w) => w.entries?.length);
  const monday = weekStart(Date.now());
  const trained = new Set(logged.map((w) => isoDay(new Date(w.startedAt))));
  const todayKey = isoDay();
  const narrow = new Intl.DateTimeFormat(locale(), { weekday: 'narrow' });
  const long = new Intl.DateTimeFormat(locale(), { weekday: 'long' });
  let count = 0;
  const days = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const key = isoDay(d);
    const done = trained.has(key);
    days.push(h('div', { class: `day${done ? ' done' : ''}${key === todayKey ? ' today' : ''}`, title: long.format(d) },
      h('span', { class: 'dot', html: done ? CHECK : '' }),
      h('span', { 'aria-hidden': 'true' }, narrow.format(d)),
    ));
  }
  for (const w of logged) if (weekStart(new Date(w.startedAt).getTime()) === monday) count += 1;
  const streak = weekStreak(logged);
  return h('div', { class: 'week-card' },
    h('div', { class: 'week-top' },
      h('div', {},
        h('p', { class: 'week-label' }, t('progress.thisWeek')),
        h('p', { class: 'week-count' }, `${count} ${t('unit.workouts', { n: count })}`),
      ),
      streak ? h('div', { class: 'week-streak' }, h('strong', {}, String(streak)), h('span', {}, t('today.inARow', { n: streak }))) : null,
    ),
    h('div', { class: 'week-days', role: 'img', 'aria-label': t('today.weekDays', { n: count }) }, days),
    startBtn,
  );
}

const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const REPEAT = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/></svg>';

async function lastWorkoutCard(last) {
  const ids = [...new Set(last.entries.map((e) => e.machineId))].slice(0, 6);
  const thumbs = await Promise.all(ids.map(async (id) => {
    const [machine, profile] = await Promise.all([getMachine(id), store.getProfile(id)]);
    return machineThumb(machine || { name: id }, profile, 'xs');
  }));
  return h('div', { class: 'card last-card' },
    h('a', { href: `#/w/${last.id}`, class: 'last-head' },
      h('p', { class: 'muted small' }, `${t('today.last')} · ${fmtDate(last.startedAt, { weekday: 'short', day: 'numeric', month: 'short' })}`),
      h('h3', {}, workoutStats(last)),
      h('div', { class: 'mini-thumbs' }, thumbs),
    ),
    h('button', {
      class: 'btn soft block',
      'aria-label': t('today.repeatLast'),
      onclick: async () => {
        const w = await store.copyWorkout(last);
        toast(t('workout.copied'));
        go(`#/w/${w.id}`);
      },
    }, h('span', { class: 'icon', html: REPEAT }), t('today.repeat')),
  );
}

/** Favourite machines as tiles; a tap starts a workout with that machine. */
async function favoritesRow() {
  const favs = (await store.listProfiles()).filter((p) => p.favorite);
  if (!favs.length) return null;
  const tiles = (await Promise.all(favs.map(async (profile) => {
    const machine = await getMachine(profile.id);
    if (!machine) return null;
    const last = await store.lastEntryFor(machine.id);
    let info = subtitle(machine);
    if (last) {
      const weights = (last.entry.sets || []).map((s) => s.weight).filter((v) => v != null);
      info = weights.length ? `${fmtNum(Math.max(...weights))} ${last.entry.unit || 'kg'}` : entrySummary(last.entry, machine) || info;
    }
    return { machine, profile, info, lastAt: last?.workout.startedAt || '' };
  }))).filter(Boolean);
  if (!tiles.length) return null;
  tiles.sort((a, b) => b.lastAt.localeCompare(a.lastAt) || a.machine.name.localeCompare(b.machine.name));
  return h('section', { class: 'section' },
    h('div', { class: 'section-head' }, h('h2', {}, t('machines.favorites')), h('span', { class: 'muted small' }, t('today.favHint'))),
    h('div', { class: 'fav-row' }, await Promise.all(tiles.map(async ({ machine, profile, info }) => h('button', {
      class: 'fav-tile',
      'aria-label': t('today.startWith', { name: machine.name }),
      onclick: async () => {
        const w = await store.startWorkout();
        const eid = await addEntry(w.id, machine.id);
        go(`#/w/${w.id}/e/${eid}`);
      },
    }, await machineThumb(machine, profile, 'md'), h('strong', {}, machine.name), h('span', { class: 'muted small' }, info))))),
  );
}

function workoutStats(w) {
  const parts = [t('count.machines', { n: w.entries.length })];
  const ms = workoutDuration(w);
  if (ms != null) parts.push(fmtDuration(ms));
  const byUnit = {};
  for (const e of w.entries) byUnit[e.unit || 'kg'] = (byUnit[e.unit || 'kg'] || 0) + volume(e.sets);
  for (const [unit, v] of Object.entries(byUnit)) if (v) parts.push(t('workout.volume', { value: `${fmtNum(v, 0)} ${unit}` }));
  return parts.join(' · ');
}

export { workoutStats };

// ---- Workout ----

export async function renderWorkout({ id }) {
  const w = await store.getWorkout(id);
  if (!w) return emptyState(t('workout.notFound'), t('workout.notFoundText'), h('a', { class: 'btn', href: '#/' }, t('common.backToStart')));
  const active = !w.endedAt;

  const saveNote = debounced(() => store.saveWorkout(w));

  const entries = await Promise.all(w.entries.map(async (e) => {
    const machine = await getMachine(e.machineId);
    const profile = await store.getProfile(e.machineId);
    const gain = await weightGain(e, w);
    return h('a', { class: 'card entry-card', href: `#/w/${w.id}/e/${e.id}` },
      await machineThumb(machine || { name: e.machineName }, profile),
      h('div', { class: 'entry-body' },
        h('div', { class: 'name-row' },
          h('h3', {}, machine?.name || e.machineName || t('workout.unknownMachine')),
          gain ? h('span', { class: 'badge up' }, gain) : null),
        setChips(e) || h('p', {}, entrySummary(e, machine) || h('span', { class: 'muted' }, t('workout.nothingLogged'))),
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
          if (!(await confirmDialog(t('workout.discardTitle'), t('workout.discardText'), t('workout.discard'), true))) return;
          await store.deleteWorkout(w.id);
          go('#/');
          return;
        }
        if (w.timeUnknown || Date.now() - new Date(w.startedAt) > STALE_MS) {
          // Backdated or left open for long: "now" would be a wrong end, so the duration stays unknown.
          // The real times can still be added with "Change date".
          w.endedAt = w.startedAt;
          w.durationUnknown = true;
        } else {
          w.endedAt = new Date().toISOString();
        }
        await store.saveWorkout(w);
        toast(t('workout.saved'));
        go(`#/w/${w.id}`);
      },
    }, t('workout.finish')));
  } else {
    if (w.entries.length) actions.push(h('button', { class: 'btn', onclick: () => copyWorkoutDialog(w) }, icon('copy'), t('workout.copy')));
    actions.push(h('button', {
      class: 'btn ghost danger-text',
      onclick: async () => {
        if (!(await confirmDialog(t('workout.deleteTitle'), t('workout.deleteText', { date: fmtDate(w.startedAt) }), t('common.delete'), true))) return;
        await store.deleteWorkout(w.id);
        toast(t('workout.deleted'));
        go('#/history');
      },
    }, t('workout.delete')));
  }

  const duration = workoutDuration(w);
  let sub = null;
  if (w.timeUnknown) sub = null;
  else if (active) sub = t('workout.started', { time: fmtTime(w.startedAt) });
  else if (duration == null) sub = fmtTime(w.startedAt);
  else sub = `${fmtTime(w.startedAt)}–${fmtTime(w.endedAt)} · ${fmtDuration(duration)}`;

  const editTimes = h('button', {
    class: 'link-btn',
    onclick: async () => {
      const times = await askWorkoutTimes(t('workout.whenTitle'), w, { running: active });
      if (!times) return;
      await saveNote.flush();
      store.setTimes(w, times);
      await store.saveWorkout(w);
      toast(t('common.saved'));
      // Giving a running workout an end time finishes it; show it on its own page then.
      if (active && w.endedAt) go(`#/w/${w.id}`);
      else rerender();
    },
  }, t('workout.changeDate'));

  // A running workout with a known start shows a live timer; tapping it changes the date and times.
  const live = active && !w.timeUnknown;
  const headerAction = live ? liveTimer(w.startedAt, editTimes) : editTimes;

  let bottom;
  if (active) {
    const kg = totalVolume(w);
    bottom = h('div', { class: 'action-bar' },
      h('span', { class: 'action-sum' }, [t('count.machines', { n: w.entries.length }), kg].filter(Boolean).join(' · ')),
      actions);
  } else {
    bottom = h('div', { class: 'row-actions' }, actions);
  }

  return h('section', { class: `view${active ? ' has-action-bar' : ''}` },
    pageHeader(active ? t('workout.title') : fmtDate(w.startedAt), { back: active ? null : '#/history', sub, actions: [headerAction], settings: active }),
    entries.length ? h('div', { class: 'stack' }, entries) : emptyState(t('workout.noMachines'), t('workout.noMachinesText')),
    h('a', { class: 'btn block dashed', href: `#/machines?pick=${w.id}` }, icon('plus'), t('workout.addMachine')),
    h('div', { class: 'field' },
      h('label', { for: 'w-note' }, t('workout.notes')),
      h('textarea', { id: 'w-note', rows: 2, placeholder: t('workout.notesPlaceholder'), oninput: (e) => { w.note = e.target.value; saveNote(); } }, w.note || ''),
    ),
    bottom,
  );
}

/** Ticking "12:34" pill for a running workout. Keeps the button's action (change date and times). */
function liveTimer(startedAt, button) {
  const start = new Date(startedAt).getTime();
  const text = h('span', { class: 'timer-text' });
  const tick = () => {
    const sec = Math.max(0, Math.floor((Date.now() - start) / 1000));
    const pad = (n) => String(n).padStart(2, '0');
    const hrs = Math.floor(sec / 3600);
    text.textContent = hrs ? `${hrs}:${pad(Math.floor(sec / 60) % 60)}:${pad(sec % 60)}` : `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;
  };
  tick();
  const timer = setInterval(() => {
    if (!text.isConnected) clearInterval(timer);
    else tick();
  }, 1000);
  button.className = 'timer';
  button.setAttribute('aria-label', t('workout.changeDate'));
  button.replaceChildren(h('span', { class: 'live', 'aria-hidden': 'true' }), text);
  return button;
}

/** Strength sets as chips, e.g. [42,5×10] [42,5×9] kg. Null for cardio or empty entries. */
function setChips(entry) {
  if (entry.kind === 'cardio') return null;
  const sets = (entry.sets || []).filter((s) => s.weight != null || s.reps != null);
  if (!sets.length) return null;
  return h('div', { class: 'set-chips' },
    sets.map((s) => h('span', { class: 'set-chip' }, `${s.weight != null ? fmtNum(s.weight) : '–'}×${s.reps ?? '?'}`)),
    h('span', { class: 'muted small' }, entry.unit || 'kg'));
}

/** "+2,5 kg" when the heaviest set beats the heaviest set of the previous time on this machine. */
async function weightGain(entry, workout) {
  if (entry.kind === 'cardio') return null;
  if (!entry.sets?.some((s) => s.weight != null)) return null;
  const prev = (await store.entriesFor(entry.machineId)).find((r) =>
    r.entry.id !== entry.id && r.workout.startedAt < workout.startedAt && (r.entry.unit || 'kg') === (entry.unit || 'kg'));
  const gain = prev ? gainOver(entry.sets, prev.entry.sets) : null;
  return gain ? `+${fmtNum(gain)} ${entry.unit || 'kg'}` : null;
}

/** "3.850 kg" total volume of a workout's strength sets, or null. */
function totalVolume(w) {
  const byUnit = {};
  for (const e of w.entries) if (e.kind !== 'cardio') byUnit[e.unit || 'kg'] = (byUnit[e.unit || 'kg'] || 0) + volume(e.sets);
  const parts = Object.entries(byUnit).filter(([, v]) => v).map(([u, v]) => `${fmtNum(v, 0)} ${u}`);
  return parts.length ? parts.join(' + ') : null;
}

// ---- Copying a workout ----

/** Asks where the copy goes: started now (or added to the running workout), or logged on another day. */
async function copyWorkoutDialog(w) {
  const running = await store.getActiveWorkout();
  const choice = await dialog({
    title: t('workout.copyTitle'),
    body: running ? t('workout.copyTextRunning') : t('workout.copyText'),
    buttons: [
      { label: t('common.cancel'), value: 'cancel', class: 'ghost' },
      { label: t('workout.copyOtherDay'), value: 'past' },
      { label: running ? t('workout.copyAddToRunning') : t('workout.copyNow'), value: 'now', class: 'primary' },
    ],
  });
  let times = null;
  if (choice === 'past') {
    times = await askWorkoutTimes(t('today.pastTitle'), { startedAt: new Date().toISOString(), timeUnknown: true, durationUnknown: true });
    if (!times) return;
  } else if (choice !== 'now') return;
  const copy = await store.copyWorkout(w, times);
  toast(t('workout.copied'));
  go(`#/w/${copy.id}`);
}

// ---- Date and time of a workout ----

const STALE_MS = 12 * 60 * 60000;

/**
 * Dialog with a date and two optional clock times. Resolves the result of util.workoutTimes(), or null.
 * For a running workout an empty end time keeps it running.
 */
async function askWorkoutTimes(title, w, { running = false } = {}) {
  const field = (id, label, input) => h('div', { class: 'field' }, h('label', { for: id }, label), input);
  const knownEnd = w.endedAt && !w.timeUnknown && !w.durationUnknown;
  const day = h('input', { id: 'wt-day', type: 'date', value: isoDay(w.startedAt), max: isoDay() });
  const start = h('input', { id: 'wt-start', type: 'time', value: w.timeUnknown ? '' : isoTime(w.startedAt) });
  const end = h('input', { id: 'wt-end', type: 'time', value: knownEnd ? isoTime(w.endedAt) : '' });
  const error = h('p', { class: 'small danger-text', role: 'alert' });
  const body = h('div', { class: 'stack' },
    field('wt-day', t('workout.date'), day),
    h('div', { class: 'grid-fields' },
      field('wt-start', t('workout.fromOptional'), start),
      field('wt-end', t('workout.toOptional'), end),
    ),
    h('p', { class: 'muted small' }, t('workout.timesHelp')),
    error,
  );
  for (;;) {
    const result = await dialog({
      title,
      body,
      buttons: [{ label: t('common.cancel'), value: 'cancel', class: 'ghost' }, { label: t('common.save'), value: 'ok', class: 'primary' }],
    });
    if (result !== 'ok') return null;
    const times = workoutTimes(day.value, start.value, end.value, { running });
    if (!times) error.textContent = t('workout.dateInvalid');
    else if (day.value > isoDay() || (!times.timeUnknown && new Date(times.startedAt) > new Date())) error.textContent = t('workout.dateFuture');
    else return times;
  }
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
  if (!entry) return emptyState(t('entry.notFound'), null, h('a', { class: 'btn', href: '#/' }, t('common.back')));

  const machine = (await getMachine(entry.machineId)) || { id: entry.machineId, name: entry.machineName, settings: [] };
  const [profile, last, prefs] = await Promise.all([
    store.getProfile(entry.machineId), store.lastEntryFor(entry.machineId, entry.id), store.getPrefs(),
  ]);
  const isActive = !w.endedAt;
  const cardio = entry.kind === 'cardio';
  const step = entry.unit === 'lb' ? prefs.stepLb : prefs.stepKg;

  const gainText = h('span', { class: 'gain-hint' });
  const updateGain = () => {
    const g = !cardio && last && (last.entry.unit || 'kg') === (entry.unit || 'kg') ? gainOver(entry.sets, last.entry.sets) : null;
    gainText.textContent = g ? t('entry.gain', { value: `${fmtNum(g)} ${entry.unit || 'kg'}` }) : '';
  };
  updateGain();

  const save = debounced(async () => {
    updateGain();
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
    compact: !cardio,
    onRemove: async () => {
      profile.extraSettings = profile.extraSettings.filter((x) => x.id !== s.id);
      delete profile.settings[s.id];
      await save.flush();
      await store.saveProfile(profile);
      rerender();
    },
  } : { compact: !cardio }));

  const addSettingBtn = h('button', {
    type: 'button', class: cardio ? 'link-btn' : 'add-pill',
    onclick: async () => {
      const label = await promptText(t('setting.addTitle'), t('setting.addPlaceholder'));
      if (!label) return;
      await save.flush();
      profile.extraSettings = [...(profile.extraSettings || []), { id: `x-${uid().slice(0, 8)}`, label, type: 'position' }];
      await store.saveProfile(profile);
      rerender();
    },
  }, t('setting.add'));

  // Sets
  let setsSection = null;
  if (!cardio) {
    const rows = entry.sets.map((s, i) => h('div', { class: 'set-row' },
      h('span', { class: 'set-no' }, i + 1),
      stepper({ value: s.weight, step, label: t('entry.setWeight', { n: i + 1 }), suffix: entry.unit, onChange: (v) => { s.weight = v; save(); } }),
      stepper({ value: s.reps, step: 1, label: t('entry.setReps', { n: i + 1 }), suffix: t('unit.reps'), onChange: (v) => { s.reps = v; save(); } }),
      h('button', {
        class: 'icon-btn small', 'aria-label': t('entry.removeSet', { n: i + 1 }),
        onclick: async () => { entry.sets.splice(i, 1); await save.flush(); await store.saveWorkout(w); rerender(); },
      }, icon('close')),
    ));
    setsSection = h('section', { class: 'section' },
      h('div', { class: 'section-head' },
        h('h2', {}, t('entry.sets')),
        h('button', {
          type: 'button', class: 'link-btn',
          onclick: async () => { entry.unit = entry.unit === 'kg' ? 'lb' : 'kg'; await store.saveWorkout(w); rerender(); },
          title: t('entry.switchUnit'),
        }, t('entry.unit', { unit: entry.unit })),
      ),
      h('div', { class: 'sets' }, rows),
      h('button', {
        class: 'btn block dashed',
        onclick: async () => {
          const prev = entry.sets[entry.sets.length - 1];
          entry.sets.push({ weight: prev?.weight ?? null, reps: prev?.reps ?? null });
          await store.saveWorkout(w);
          await rerender();
          document.querySelectorAll('.set-row')[entry.sets.length - 1]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        },
      }, icon('plus'), t('entry.addSet')),
    );
  }

  // Last time
  let lastBox = null;
  if (last) {
    lastBox = h('div', { class: 'last-strip' },
      h('span', { class: 'muted small' }, `${t('entry.lastTime')} · ${fmtDate(last.workout.startedAt, { day: 'numeric', month: 'short' })}`),
      h('strong', {}, entrySummary(last.entry, machine) || '–'),
      !cardio && last.entry.sets.length ? h('button', {
        class: 'link-btn',
        onclick: async () => {
          entry.sets = last.entry.sets.map((s) => ({ weight: s.weight, reps: s.reps }));
          entry.unit = last.entry.unit || entry.unit;
          await store.saveWorkout(w);
          rerender();
        },
      }, t('entry.copySets')) : null,
    );
  }

  const thumb = h('a', { href: `#/machine/${encodeURIComponent(machine.id)}`, class: 'head-thumb', 'aria-label': t('entry.machineDetails') }, await machineThumb(machine, profile, 'sm'));
  const settingsBlock = cardio
    ? h('section', { class: 'section' },
      h('div', { class: 'section-head' }, h('h2', {}, t('entry.session')), addSettingBtn),
      settingFields.length ? h('div', { class: 'grid-fields' }, settingFields) : h('p', { class: 'muted small' }, t('entry.noSettings')))
    : h('section', { class: 'section', 'aria-label': t('entry.machineSettings') },
      h('div', { class: 'setting-pills' }, settingFields, addSettingBtn));

  return h('section', { class: 'view has-action-bar' },
    pageHeader(machine.name, { back: `#/w/${w.id}`, sub: subtitle(machine), thumb }),
    settingsBlock,
    lastBox || h('p', { class: 'muted small' }, t('entry.firstTime')),
    setsSection,
    h('div', { class: 'field' },
      h('label', { for: 'e-note' }, t('common.note')),
      h('input', { id: 'e-note', type: 'text', value: entry.note || '', placeholder: t('entry.notePlaceholder'), oninput: (e) => { entry.note = e.target.value; save(); } }),
    ),
    h('button', {
      class: 'link-btn center danger-text',
      onclick: async () => {
        if (!(await confirmDialog(t('entry.removeTitle'), t('entry.removeText', { name: machine.name }), t('common.remove'), true))) return;
        await save.flush();
        w.entries = w.entries.filter((e) => e.id !== entry.id);
        await store.saveWorkout(w);
        go(`#/w/${w.id}`);
      },
    }, t('entry.removeMachine')),
    h('div', { class: 'action-bar' },
      gainText,
      h('a', { class: 'btn primary', href: `#/w/${w.id}` }, t('common.done')),
    ),
  );
}

/** How much heavier the heaviest set is than the heaviest set of `before`, or null. */
function gainOver(sets, before) {
  const max = (list) => Math.max(-Infinity, ...(list || []).map((x) => x.weight).filter((v) => v != null));
  const a = max(sets);
  const b = max(before);
  return Number.isFinite(a) && Number.isFinite(b) && a > b ? Math.round((a - b) * 100) / 100 : null;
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
    h('button', { type: 'button', class: 'step-btn', 'aria-label': t('entry.decrease', { label }), onclick: () => bump(-1) }, icon('minus')),
    h('div', { class: 'step-input' }, input, h('span', { class: 'unit' }, suffix)),
    h('button', { type: 'button', class: 'step-btn', 'aria-label': t('entry.increase', { label }), onclick: () => bump(1) }, icon('plus')),
  );
}

async function promptText(title, placeholder) {
  const input = h('input', { type: 'text', placeholder, autocomplete: 'off', name: 'value' });
  const result = await dialog({
    title,
    body: input,
    buttons: [{ label: t('common.cancel'), value: 'cancel', class: 'ghost' }, { label: t('common.add'), value: 'ok', class: 'primary' }],
  });
  return result === 'ok' ? input.value.trim() : null;
}

export { promptText };
