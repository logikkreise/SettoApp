// Translations: English, German and Swedish.
//
// The language follows the browser unless the user picks one in Settings. The choice is kept in
// localStorage (it belongs to this device, not to the backup) so the first render is already in
// the right language. Numbers and dates are formatted for the same language (see locale()).
//
// Strings live in js/i18n/<lang>.js. English is the reference; a missing key falls back to it.
// t('key', { n: 3 }) fills {n}. A string can also be { one, other } and is then picked by vars.n.

import en from './i18n/en.js';
import de from './i18n/de.js';
import sv from './i18n/sv.js';

const DICTS = { en, de, sv };

/** Languages offered in Settings, in their own names. */
export const LANGUAGES = [
  { id: 'en', name: 'English' },
  { id: 'de', name: 'Deutsch' },
  { id: 'sv', name: 'Svenska' },
];

const STORAGE_KEY = 'setto.lang';

function browserLanguages() {
  const nav = globalThis.navigator;
  if (!nav) return [];
  return nav.languages?.length ? [...nav.languages] : [nav.language].filter(Boolean);
}

/** First supported language among the browser's preferred ones, else English. */
export function detectLanguage(preferred = browserLanguages()) {
  for (const tag of preferred) {
    const base = String(tag).toLowerCase().split('-')[0];
    if (base === 'nb' || base === 'no' || base === 'nn' || base === 'da') continue; // close, but not Swedish
    if (DICTS[base]) return base;
  }
  return 'en';
}

function readChoice() {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return v && DICTS[v] ? v : 'auto';
  } catch {
    return 'auto';
  }
}

let choice = readChoice();
let lang = choice === 'auto' ? detectLanguage() : choice;
let localeTag = computeLocale();
const listeners = new Set();

function computeLocale() {
  // Keep the browser's regional formats (de-AT, en-GB, sv-FI…) when they match the language.
  const match = browserLanguages().find((tag) => String(tag).toLowerCase().split('-')[0] === lang);
  return match || lang;
}

/** 'auto' or a language id: what the user picked in Settings. */
export function languageChoice() {
  return choice;
}

/** The language in use: 'en', 'de' or 'sv'. */
export function getLanguage() {
  return lang;
}

/** BCP 47 tag for Intl number and date formatting. */
export function locale() {
  return localeTag;
}

/** Sets the language ('auto' follows the browser) and notifies listeners. */
export function setLanguage(next) {
  choice = next && DICTS[next] ? next : 'auto';
  try {
    if (choice === 'auto') globalThis.localStorage?.removeItem(STORAGE_KEY);
    else globalThis.localStorage?.setItem(STORAGE_KEY, choice);
  } catch { /* private mode: the choice lasts until the app is closed */ }
  lang = choice === 'auto' ? detectLanguage() : choice;
  localeTag = computeLocale();
  for (const fn of listeners) fn(lang);
}

export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

let pluralRules = null;
let pluralLang = null;
function pluralCategory(n) {
  if (pluralLang !== lang) {
    pluralRules = new Intl.PluralRules(lang);
    pluralLang = lang;
  }
  return pluralRules.select(n);
}

function lookup(dict, key) {
  return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : undefined;
}

/** Translates `key`, filling {placeholders} from vars. Unknown keys come back as the key. */
export function t(key, vars) {
  let s = lookup(DICTS[lang], key) ?? lookup(en, key);
  if (s === undefined) return key;
  if (typeof s === 'object') s = s[pluralCategory(vars?.n ?? 0)] ?? s.other;
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m));
}

/** Translation if there is one, otherwise `fallback`. For catalog texts and user-facing ids. */
export function tOr(key, fallback) {
  const s = lookup(DICTS[lang], key) ?? lookup(en, key);
  return typeof s === 'string' ? s : fallback;
}

/** All dictionaries, for tests. */
export const _dicts = DICTS;
