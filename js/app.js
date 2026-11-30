// App entry: routing, navigation, service worker registration.

import { h, toast } from './ui.js';
import { setRenderer, runLeaveHooks, parseHash } from './router.js';
import { renderToday, renderWorkout, renderEntry } from './views/workout.js';
import { renderMachines, renderMachineDetail, renderMachineForm } from './views/machines.js';
import { renderHistory } from './views/history.js';
import { renderSettings } from './views/settings.js';
import { renderProgress, renderMachineProgress } from './views/progress.js';
import { emptyState } from './views/common.js';
import { t, getLanguage, onLanguageChange } from './i18n.js';

// [pattern, view, nav tab].
const ROUTES = [
  [/^\/$/, renderToday, 'today'],
  [/^\/w\/(?<id>[^/]+)$/, renderWorkout, 'today'],
  [/^\/w\/(?<wid>[^/]+)\/e\/(?<eid>[^/]+)$/, renderEntry, 'today'],
  [/^\/machines$/, renderMachines, 'machines'],
  [/^\/machine\/(?<id>[^/]+)$/, renderMachineDetail, 'machines'],
  [/^\/machine-new$/, renderMachineForm, 'machines'],
  [/^\/machine-edit\/(?<id>[^/]+)$/, renderMachineForm, 'machines'],
  [/^\/history$/, renderHistory, 'history'],
  [/^\/progress$/, renderProgress, 'progress'],
  [/^\/progress\/(?<id>[^/]+)$/, renderMachineProgress, 'progress'],
  [/^\/settings$/, renderSettings, 'settings'],
];

const main = document.getElementById('app');
let renderSeq = 0;

async function render({ keepScroll = false } = {}) {
  const seq = ++renderSeq;
  await runLeaveHooks();
  const { path, query } = parseHash();
  let node;
  let tab = null;
  const route = ROUTES.find(([re]) => re.test(path));
  try {
    if (route) {
      const params = Object.fromEntries(
        Object.entries(path.match(route[0]).groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]),
      );
      tab = route[2];
      node = await route[1]({ ...params, query });
    } else {
      node = emptyState(t('app.notFound'), null, h('a', { class: 'btn', href: '#/' }, t('app.goToStart')));
    }
  } catch (err) {
    console.error(err);
    node = emptyState(t('app.error'), String(err.message || err), h('a', { class: 'btn', href: '#/' }, t('app.goToStart')));
  }
  if (seq !== renderSeq) return; // a newer navigation started meanwhile
  const y = window.scrollY;
  main.replaceChildren(node);
  window.scrollTo(0, keepScroll ? y : 0);
  for (const a of document.querySelectorAll('.tabbar a')) {
    const on = a.dataset.tab === tab;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// Static texts in index.html (tab bar) and the document language.
function applyStaticTexts() {
  document.documentElement.lang = getLanguage();
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  document.querySelector('.tabbar')?.setAttribute('aria-label', t('nav.label'));
}

applyStaticTexts();
onLanguageChange(() => { applyStaticTexts(); render({ keepScroll: true }); });

setRenderer(render);
window.addEventListener('hashchange', () => render());
render();

// ---- Service worker (offline + install) ----
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      const offerUpdate = (worker) => {
        toast(t('app.updateReady'), {
          label: t('app.update'),
          run: () => worker.postMessage({ type: 'SKIP_WAITING' }),
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
        });
      });
      // Reload once a new version takes over, but not on the very first install.
      const hadController = !!navigator.serviceWorker.controller;
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading || !hadController) return;
        reloading = true;
        location.reload();
      });
    } catch (err) {
      console.warn('Service worker registration failed', err);
    }
  });
}
