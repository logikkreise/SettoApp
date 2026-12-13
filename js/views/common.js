// Building blocks shared by several views.

import { h } from '../ui.js';
import * as store from '../store.js';
import { illustrationSvg } from '../illustrations.js';
import { fmtNum, fmtInputNum, parseNum } from '../util.js';
import { isCardio } from '../catalog.js';
import { t, tOr } from '../i18n.js';

export const ICONS = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
  settings: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="17" r="2" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
};

// Setto logo (weight plate with an S), same drawing as icons/setto.svg. Takes the accent colour.
export const LOGO = '<svg viewBox="91 91 330 330" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="30"><circle cx="256" cy="256" r="150"/><path d="M310 196c-14-18-34-26-56-26-30 0-52 17-52 42 0 54 112 34 112 92 0 26-24 44-58 44-26 0-46-10-60-30" stroke-linecap="round"/></svg>';

export function icon(name, cls = 'icon') {
  return h('span', { class: cls, html: ICONS[name] });
}

/** Page header with optional back link (or app logo), trailing actions and a settings link. */
export function pageHeader(title, { back, actions = [], sub, logo, settings, thumb } = {}) {
  return h('header', { class: 'page-header' },
    back ? h('a', { class: 'icon-btn', href: back, 'aria-label': t('common.back') }, icon('back')) : null,
    logo ? h('span', { class: 'logo', html: LOGO }) : null,
    thumb || null,
    h('div', { class: 'page-title' }, h('h1', {}, title), sub ? h('p', { class: 'muted small' }, sub) : null),
    h('div', { class: 'page-actions' }, actions,
      settings ? h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': t('nav.settings') }, icon('settings')) : null),
  );
}

/** The user's photo of the machine if there is one, otherwise our illustration. */
export async function machineThumb(machine, profile, size = 'sm') {
  const url = profile?.photoId ? await store.photoUrl(profile.photoId) : null;
  if (url) return h('div', { class: `thumb ${size} photo` }, h('img', { src: url, alt: machine?.name || '' }));
  return h('div', { class: `thumb ${size}`, html: illustrationSvg(machine) });
}

/** One input for a machine setting. onChange(value) gets a string, number or null. */
export function settingField(setting, value, onChange, { onRemove, compact } = {}) {
  const id = `set-${setting.id}`;
  let input;
  if (setting.type === 'choice') {
    input = h('select', { id, onchange: (e) => onChange(e.target.value || null) },
      h('option', { value: '' }, '–'),
      setting.options.map((o) => h('option', { value: o, selected: value === o }, tOr(`option.${o}`, o))),
    );
  } else if (setting.type === 'number') {
    input = h('input', {
      id, type: 'text', inputmode: 'decimal', autocomplete: 'off', value: fmtInputNum(value),
      oninput: (e) => onChange(parseNum(e.target.value)),
    });
  } else {
    // 'position': free value matching the machine's scale, e.g. "4" or "C".
    input = h('input', {
      id, type: 'text', autocomplete: 'off', autocapitalize: 'characters', value: value ?? '',
      oninput: (e) => onChange(e.target.value.trim() || null),
    });
  }
  if (compact) {
    // Pill: "Sitzhöhe [4]" with an optional × for user-added settings.
    return h('div', { class: 'field pill-field' },
      h('label', { for: id }, setting.label),
      h('div', { class: 'input-wrap' }, input, setting.unit ? h('span', { class: 'unit' }, setting.unit) : null),
      onRemove ? h('button', { type: 'button', class: 'icon-btn small', onclick: onRemove, 'aria-label': t('setting.removeLabel', { name: setting.label }) }, icon('close')) : null,
    );
  }
  return h('div', { class: 'field' },
    h('div', { class: 'field-head' },
      h('label', { for: id }, setting.label),
      onRemove ? h('button', { type: 'button', class: 'link-btn', onclick: onRemove, 'aria-label': t('setting.removeLabel', { name: setting.label }) }, t('setting.remove')) : null),
    h('div', { class: 'input-wrap' }, input, setting.unit ? h('span', { class: 'unit' }, setting.unit) : null),
  );
}

/** "3 × 10 @ 40 kg" when all sets are equal, otherwise "40×10 · 42,5×8". */
export function setsSummary(entry) {
  const sets = (entry.sets || []).filter((s) => s.weight != null || s.reps != null);
  if (!sets.length) return '';
  const unit = entry.unit || 'kg';
  const same = sets.every((s) => s.weight === sets[0].weight && s.reps === sets[0].reps);
  if (same) {
    const w = sets[0].weight != null ? ` @ ${fmtNum(sets[0].weight)} ${unit}` : '';
    return `${sets.length} × ${sets[0].reps ?? '?'}${w}`;
  }
  return sets.map((s) => `${s.weight != null ? fmtNum(s.weight) : '–'}×${s.reps ?? '?'}`).join(' · ') + ` ${unit}`;
}

/** Short one-line description of an entry: sets for strength, values for cardio. */
export function entrySummary(entry, machine) {
  if (entry.kind === 'cardio' || isCardio(machine)) {
    const parts = [];
    for (const s of machine?.settings || []) {
      const v = entry.settings?.[s.id];
      if (v != null && v !== '') parts.push(`${s.label} ${fmtNum(v)}${s.unit ? ` ${s.unit}` : ''}`);
    }
    if (!parts.length) {
      for (const [k, v] of Object.entries(entry.settings || {})) if (v != null && v !== '') parts.push(`${k} ${v}`);
    }
    return parts.join(' · ');
  }
  return setsSummary(entry);
}

/** Small chips with the settings used, e.g. "Seat 4 · Back pad C". Leaves out cardio metrics. */
export function settingsChips(entry, machine, profile) {
  if (entry.kind === 'cardio') return null;
  const defs = [...(machine?.settings || []), ...(profile?.extraSettings || [])];
  const chips = [];
  for (const [k, v] of Object.entries(entry.settings || {})) {
    if (v == null || v === '') continue;
    const def = defs.find((d) => d.id === k);
    const shown = def?.type === 'choice' ? tOr(`option.${v}`, v) : v;
    chips.push(h('span', { class: 'chip' }, `${def?.label || k} ${shown}${def?.unit ? ` ${def.unit}` : ''}`));
  }
  return chips.length ? h('div', { class: 'chips' }, chips) : null;
}

export function emptyState(title, text, action) {
  return h('div', { class: 'empty' }, h('h2', {}, title), text ? h('p', { class: 'muted' }, text) : null, action || null);
}
