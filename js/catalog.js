// Machine catalog: preset machines from data/catalog.json plus the user's custom machines.

import * as store from './store.js';
import { t, tOr, getLanguage } from './i18n.js';

let catalogPromise = null;

export function loadCatalog() {
  if (!catalogPromise) {
    catalogPromise = fetch('data/catalog.json').then((r) => {
      if (!r.ok) throw new Error(`Catalog failed to load (${r.status})`);
      return r.json();
    });
  }
  return catalogPromise;
}

export const MANUFACTURERS = { technogym: 'Technogym', gym80: 'gym80' };

export function manufacturerLabel(machine) {
  return MANUFACTURERS[machine.manufacturer] || machine.manufacturer || t('machines.custom');
}

export function subtitle(machine) {
  return [manufacturerLabel(machine), machine.series].filter(Boolean).join(' · ');
}

/**
 * A catalog machine with its description and setting names in the current language.
 * Machine and series names are product names and stay as they are. Custom machines are the
 * user's own text and are never translated.
 */
export function localizeMachine(machine) {
  if (machine.custom) return machine;
  return {
    ...machine,
    description: tOr(`desc.${machine.id}`, machine.description),
    settings: (machine.settings || []).map((s) => ({ ...s, label: tOr(`setting.${s.id}`, s.label) })),
  };
}

let localized = { lang: null, machines: null };

export async function allMachines() {
  const [catalog, custom] = await Promise.all([loadCatalog(), store.listCustomMachines()]);
  if (localized.lang !== getLanguage() || localized.source !== catalog) {
    localized = { lang: getLanguage(), source: catalog, machines: catalog.machines.map(localizeMachine) };
  }
  return [...localized.machines, ...custom.sort((a, b) => a.name.localeCompare(b.name))];
}

export async function getMachine(id) {
  return (await allMachines()).find((m) => m.id === id) || null;
}

export function isCardio(machine) {
  return machine?.category === 'cardio' || machine?.load === 'cardio';
}

/** Catalog settings plus the user's own extra settings for this machine. */
export function settingsFor(machine, profile) {
  return [
    ...(machine?.settings || []),
    ...((profile?.extraSettings || []).map((s) => ({ ...s, type: s.type || 'position', extra: true }))),
  ];
}

export function matchesQuery(machine, query) {
  if (!query) return true;
  const muscles = machine.muscles || [];
  const hay = [machine.name, machine.series, manufacturerLabel(machine), machine.description,
    ...muscles, ...muscles.map((mu) => tOr(`muscle.${mu}`, mu))]
    .join(' ')
    .toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every((word) => hay.includes(word));
}

export const MUSCLES = [
  'chest', 'shoulders', 'back', 'lower back', 'biceps', 'triceps', 'abs', 'obliques',
  'quads', 'hamstrings', 'glutes', 'adductors', 'calves', 'hip flexors', 'full body', 'cardio',
];
