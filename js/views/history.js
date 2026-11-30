// Workout history list. A workout's detail page is the workout view (views/workout.js).

import { h } from '../ui.js';
import * as store from '../store.js';
import { fmtDate, fmtTime } from '../util.js';
import { pageHeader, emptyState, icon } from './common.js';
import { workoutStats } from './workout.js';

export async function renderHistory() {
  const workouts = await store.listWorkouts();
  if (!workouts.length) {
    return h('section', { class: 'view' },
      pageHeader('History'),
      emptyState('No workouts yet', 'Finished workouts show up here.', h('a', { class: 'btn primary', href: '#/' }, 'Start a workout')),
    );
  }

  const months = new Map();
  for (const w of workouts) {
    const key = fmtDate(w.startedAt, { month: 'long', year: 'numeric' });
    if (!months.has(key)) months.set(key, []);
    months.get(key).push(w);
  }

  return h('section', { class: 'view' },
    pageHeader('History', { sub: `${workouts.length} ${workouts.length === 1 ? 'workout' : 'workouts'}` }),
    [...months].map(([month, items]) => h('div', { class: 'month' },
      h('h2', { class: 'group-title' }, month),
      h('div', { class: 'stack' }, items.map((w) => h('a', { class: 'card link-card workout-row', href: `#/w/${w.id}` },
        h('div', {},
          h('h3', {}, fmtDate(w.startedAt, { weekday: 'long', day: 'numeric', month: 'short' }), ' ',
            h('span', { class: 'muted small' }, fmtTime(w.startedAt)),
            !w.endedAt ? h('span', { class: 'badge' }, 'In progress') : null),
          h('p', { class: 'muted small' }, workoutStats(w)),
          w.entries.length ? h('p', { class: 'small' }, w.entries.map((e) => e.machineName).join(', ')) : null,
        ),
        icon('chevron', 'icon chevron'),
      ))),
    )),
  );
}
