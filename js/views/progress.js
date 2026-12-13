// Progress: an overview of training trends and a chart per machine.

import { h } from '../ui.js';
import * as store from '../store.js';
import { getMachine, isCardio, subtitle } from '../catalog.js';
import { fmtDate, fmtNum } from '../util.js';
import { lineChart, barChart, sparkline, mountChart } from '../chart.js';
import {
  availableMetrics, inRange, summarize, weeklyTotals, weekStreak, machinesLogged,
} from '../progress.js';
import { pageHeader, emptyState, machineThumb, icon } from './common.js';
import { t } from '../i18n.js';

const RANGES = [
  { id: '1m', key: 'range.1m', days: 31 },
  { id: '3m', key: 'range.3m', days: 92 },
  { id: '6m', key: 'range.6m', days: 183 },
  { id: '1y', key: 'range.1y', days: 366 },
  { id: 'all', key: 'range.all', days: 0 },
];
const withLabels = (items) => items.map((x) => ({ ...x, label: t(x.key) }));

// Remembered while the app is open, so going back and forth keeps the chosen view.
const viewState = { range: 'all', metric: {}, weekly: 'workouts' };

// ---- formatting ----

function unitOf(metric, prefs) {
  return metric.weight ? prefs.unit : metric.unit;
}

function digits(metric) {
  if (metric.id === 'volume' || metric.id === 'reps' || metric.id === 'duration') return 0;
  if (metric.id === 'e1rm' || metric.id === 'speed') return 1;
  return 2;
}

export function fmtValue(metric, value, prefs, { sign = false } = {}) {
  const unit = unitOf(metric, prefs);
  const s = fmtNum(Math.abs(value) < 1e-9 ? 0 : value, digits(metric));
  const signed = sign && value > 0 ? `+${s}` : s;
  return unit ? `${signed} ${unit}` : signed;
}

function fmtAxis(v) {
  if (Math.abs(v) >= 10000) return `${fmtNum(v / 1000, 0)}k`;
  if (Math.abs(v) >= 1000) return `${fmtNum(v / 1000, 1)}k`;
  return fmtNum(v, 2);
}

const fmtDay = (ts) => fmtDate(new Date(ts).toISOString(), { day: 'numeric', month: 'short' });
const fmtDayLong = (ts) => fmtDate(new Date(ts).toISOString(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const fmtMonth = (ts) => fmtDate(new Date(ts).toISOString(), { month: 'short', year: '2-digit' });

function chipRow(items, current, onPick, label) {
  const row = h('div', { class: 'filter-chips', role: 'tablist', 'aria-label': label });
  for (const item of items) {
    row.append(h('button', {
      class: `chip-btn ${item.id === current ? 'on' : ''}`, role: 'tab', 'aria-selected': String(item.id === current),
      onclick: () => onPick(item.id),
    }, item.label));
  }
  return row;
}

/** The machine for a progress page; falls back to what the entries know if it was deleted. */
async function machineFor(id, rows) {
  const machine = await getMachine(id);
  if (machine) return machine;
  const latest = rows[0]?.entry;
  const keys = new Set();
  for (const { entry } of rows) for (const k of Object.keys(entry.settings || {})) keys.add(k);
  return {
    id, name: latest?.machineName || t('progress.machine'), category: latest?.kind === 'cardio' ? 'cardio' : 'strength',
    settings: [...keys].map((k) => ({ id: k, label: k, type: 'number' })), deleted: true,
  };
}

// ---- overview ----

const WEEKLY = [
  { id: 'workouts', key: 'progress.weeklyWorkouts' },
  { id: 'volume', key: 'metric.volume' },
  { id: 'minutes', key: 'progress.weeklyTime' },
];

export async function renderProgress() {
  const [workouts, prefs] = await Promise.all([store.listWorkouts(), store.getPrefs()]);
  const logged = workouts.filter((w) => w.entries?.length);
  if (!logged.length) {
    return h('section', { class: 'view' },
      pageHeader(t('progress.title'), { settings: true }),
      emptyState(t('progress.empty'), t('progress.emptyText'),
        h('a', { class: 'btn primary', href: '#/' }, t('common.startAWorkout'))),
    );
  }

  const weeks = weeklyTotals(logged, 12, prefs.unit);
  const thisWeek = weeks[weeks.length - 1].workouts;
  const avg = weeks.slice(0, -1).reduce((s, w) => s + w.workouts, 0) / (weeks.length - 1);
  const streak = weekStreak(logged);

  const tiles = h('div', { class: 'stat-tiles' },
    statTile(t('progress.thisWeek'), String(thisWeek), t('unit.workouts', { n: thisWeek })),
    statTile(t('progress.weeklyAvg'), fmtNum(avg, 1), t('progress.last11Weeks')),
    statTile(t('progress.streak'), String(streak), t('unit.weeks', { n: streak })),
  );

  const weeklyBox = h('div', {});
  const drawWeekly = () => {
    const kind = viewState.weekly;
    const fmt = kind === 'volume' ? (v) => `${fmtNum(v, 0)} ${prefs.unit}`
      : kind === 'minutes' ? (v) => `${fmtNum(v, 0)} min` : (v) => `${fmtNum(v, 0)} ${t('unit.workouts', { n: v })}`;
    const bars = weeks.map((w) => ({ t: w.t, value: w[kind] }));
    const chart = mountChart(h('div', {}), {
      label: t('progress.weeklyChartLabel', { what: t(WEEKLY.find((x) => x.id === kind).key) }),
      draw: (width) => barChart(bars, { width, height: 160, fmtY: fmtAxis, fmtX: fmtDay, labelEvery: width < 420 ? 3 : 2 }),
      tip: (i) => ({ title: t('progress.weekOf', { date: fmtDay(bars[i].t) }), value: fmt(bars[i].value) }),
    });
    weeklyBox.replaceChildren(...[
      chipRow(withLabels(WEEKLY), kind, (id) => { viewState.weekly = id; drawWeekly(); }, t('progress.weeklyMeasure')),
      chart,
      kind === 'minutes' ? h('p', { class: 'muted small' }, t('progress.timeHelp')) : null,
      kind === 'volume' ? h('p', { class: 'muted small' }, t('progress.volumeHelp')) : null,
    ].filter(Boolean));
  };
  drawWeekly();

  const machineRows = [];
  for (const m of machinesLogged(logged)) {
    const machine = await machineFor(m.machineId, m.rows);
    const kind = m.kind === 'cardio' || isCardio(machine) ? 'cardio' : 'strength';
    const metrics = availableMetrics(m.rows, machine, kind, prefs.unit);
    const profile = machine.deleted ? null : await store.getProfile(m.machineId);
    let detail = t('progress.noNumbersYet');
    let trend = null;
    let spark = '';
    let record = false;
    if (metrics.length) {
      const { metric, points } = metrics[0];
      const s = summarize(points);
      const recent = summarize(inRange(points, 92));
      detail = `${metric.label} ${fmtValue(metric, s.latest.value, prefs)}`;
      if (recent?.change) {
        trend = h('span', { class: `small trend ${recent.change > 0 ? 'up' : ''}` },
          t('progress.in3Months', { change: fmtValue(metric, recent.change, prefs, { sign: true }) }));
      }
      spark = sparkline(points.slice(-12).map((p) => p.value));
      record = s.isRecord;
    }
    machineRows.push(h('a', { class: 'machine-row', href: `#/progress/${encodeURIComponent(m.machineId)}` },
      await machineThumb(machine, profile),
      h('div', { class: 'machine-row-body' },
        h('span', { class: 'name' }, machine.name, record ? h('span', { class: 'badge' }, t('progress.best')) : null),
        h('span', { class: 'muted small' }, detail),
        trend,
      ),
      h('span', { class: 'spark-wrap', html: spark }),
    ));
  }

  return h('section', { class: 'view' },
    pageHeader(t('progress.title'), { sub: t('progress.loggedCount', { n: logged.length }), settings: true }),
    tiles,
    h('section', { class: 'card section' }, h('h2', {}, t('progress.perWeek')), weeklyBox),
    h('section', { class: 'section' },
      h('h2', {}, t('machines.title')),
      h('p', { class: 'muted small' }, t('progress.machinesHelp')),
      h('div', { class: 'machine-group' }, machineRows),
    ),
  );
}

function statTile(label, value, unit) {
  return h('div', { class: 'stat-tile' },
    h('span', { class: 'muted small' }, label),
    h('strong', {}, value),
    h('span', { class: 'muted small' }, unit),
  );
}

// ---- per machine ----

export async function renderMachineProgress({ id }) {
  const [rows, prefs] = await Promise.all([store.entriesFor(id), store.getPrefs()]);
  const machine = await machineFor(id, rows);
  const kind = rows[0]?.entry.kind === 'cardio' || isCardio(machine) ? 'cardio' : 'strength';
  const metrics = availableMetrics(rows, machine, kind, prefs.unit);
  const header = pageHeader(machine.name, {
    back: '#/progress',
    sub: machine.deleted ? t('progress.deletedMachine') : subtitle(machine),
    actions: machine.deleted ? [] : [h('a', { class: 'btn small', href: `#/machine/${encodeURIComponent(id)}` }, t('progress.machine'))],
  });
  if (!metrics.length) {
    return h('section', { class: 'view' }, header,
      emptyState(t('progress.noNumbers'), rows.length ? t('progress.noNumbersText') : t('progress.notLoggedText')));
  }

  const body = h('div', { class: 'stack-lg' });
  const draw = () => {
    const chosen = metrics.find((m) => m.metric.id === viewState.metric[kind]) || metrics[0];
    const { metric } = chosen;
    const range = RANGES.find((r) => r.id === viewState.range) || RANGES[RANGES.length - 1];
    const points = inRange(chosen.points, range.days);
    const all = summarize(chosen.points);
    const s = summarize(points);

    const controls = h('div', { class: 'stack' },
      metrics.length > 1 ? chipRow(metrics.map((m) => ({ id: m.metric.id, label: m.metric.label })), metric.id,
        (mid) => { viewState.metric[kind] = mid; draw(); }, t('progress.measure')) : null,
      chipRow(withLabels(RANGES), range.id, (rid) => { viewState.range = rid; draw(); }, t('progress.timeRange')),
    );

    if (!s) {
      body.replaceChildren(controls, h('p', { class: 'muted empty-inline' },
        t('progress.noneInRange', { metric: metric.label, value: fmtValue(metric, all.latest.value, prefs), date: fmtDayLong(all.latest.t) })));
      return;
    }

    const spanDays = (points[points.length - 1].t - points[0].t) / 86400000;
    const fmtX = spanDays > 300 ? fmtMonth : fmtDay;
    const tipNote = (i) => {
      if (i === 0) return null;
      const d = points[i].value - points[i - 1].value;
      return d ? t('progress.vsBefore', { change: fmtValue(metric, d, prefs, { sign: true }) }) : t('progress.sameAsBefore');
    };
    const chart = mountChart(h('div', {}), {
      label: t('progress.chartLabel', { metric: metric.label, name: machine.name, n: points.length, value: fmtValue(metric, s.latest.value, prefs) }),
      draw: (width) => lineChart(points, { width, height: 210, fmtY: fmtAxis, fmtX, zero: metric.id === 'volume' || metric.id === 'reps' }),
      tip: (i) => ({ title: fmtDayLong(points[i].t), value: fmtValue(metric, points[i].value, prefs), note: tipNote(i) }),
    });

    const change = s.change != null
      ? h('p', { class: `trend ${s.change > 0 ? 'up' : s.change < 0 ? 'down' : ''}` },
        `${fmtValue(metric, s.change, prefs, { sign: true })}`,
        s.changePct != null && Math.abs(s.changePct) >= 0.005 ? ` (${s.changePct > 0 ? '+' : ''}${fmtNum(s.changePct * 100, 0)} %)` : '',
        h('span', { class: 'muted' }, ` ${t('progress.since', { date: fmtDay(s.first.t) })}`))
      : h('p', { class: 'muted small' }, t('progress.oneSession'));

    const headline = h('div', { class: 'headline' },
      h('span', { class: 'muted small' }, t('progress.latest', { metric: metric.label })),
      h('div', { class: 'headline-row' },
        h('strong', { class: 'big-num' }, fmtValue(metric, s.latest.value, prefs)),
        all.isRecord && all.latest === s.latest ? h('span', { class: 'badge' }, t('progress.newBest')) : null),
      change,
    );

    const list = [...points].reverse().map((p) => h('a', { class: 'history-row', href: `#/w/${p.workoutId}/e/${p.entryId}` },
      h('span', { class: 'muted small' }, fmtDate(new Date(p.t).toISOString(), { day: 'numeric', month: 'short', year: '2-digit' })),
      h('span', { class: 'grow' }, fmtValue(metric, p.value, prefs)),
      p === all.best ? h('span', { class: 'badge' }, t('progress.best')) : null,
    ));

    body.replaceChildren(...[
      controls,
      h('section', { class: 'card section' }, headline, chart,
        metric.help ? h('p', { class: 'muted small' }, metric.help) : null),
      h('div', { class: 'stat-tiles' },
        statTile(t('progress.best'), fmtValue(metric, all.best.value, prefs), fmtDay(all.best.t)),
        statTile(t('progress.sessions'), String(s.count), range.days ? t(`progress.last.${range.id}`) : t('progress.inTotal')),
        statTile(t('progress.first'), fmtValue(metric, all.first.value, prefs), fmtDay(all.first.t)),
      ),
      h('section', { class: 'section' },
        h('h2', {}, t('progress.sessions')),
        h('div', { class: 'history-list' }, list),
      ),
    ].filter(Boolean));
  };
  draw();

  return h('section', { class: 'view' }, header, body);
}

/** Small progress teaser for the machine detail page. null when there's nothing to show. */
export async function progressTeaser(machine, rows) {
  if (!rows.length) return null;
  const prefs = await store.getPrefs();
  const kind = rows[0].entry.kind === 'cardio' || isCardio(machine) ? 'cardio' : 'strength';
  const metrics = availableMetrics(rows, machine, kind, prefs.unit);
  if (!metrics.length) return null;
  const { metric, points } = metrics[0];
  const s = summarize(points);
  return h('a', { class: 'card link-card progress-teaser', href: `#/progress/${encodeURIComponent(machine.id)}` },
    h('div', { class: 'grow' },
      h('span', { class: 'muted small' }, metric.label),
      h('strong', {}, fmtValue(metric, s.latest.value, prefs)),
      s.change != null ? h('span', { class: 'muted small' }, `${fmtValue(metric, s.change, prefs, { sign: true })} ${t('progress.since', { date: fmtDay(s.first.t) })}`) : null,
    ),
    h('span', { class: 'spark-wrap', html: sparkline(points.slice(-12).map((p) => p.value), { width: 96, height: 36 }) }),
    icon('chevron', 'icon chevron'),
  );
}
