// Tiny DOM helpers: element builder, toast, dialogs.

import { t } from './i18n.js';

/**
 * h('button', { class: 'btn', onclick: fn }, 'Label')
 * Props starting with "on" become listeners; `html` sets trusted innerHTML (our own SVGs only);
 * `value`/`checked` are set as properties; false/null props are skipped.
 */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, val] of Object.entries(props || {})) {
    if (val === false || val === null || val === undefined) continue;
    if (key.startsWith('on') && typeof val === 'function') el.addEventListener(key.slice(2), val);
    else if (key === 'html') el.innerHTML = val;
    else if (key === 'value' || key === 'checked' || key === 'selected') el[key] = val;
    else if (key === 'class') el.className = val;
    else el.setAttribute(key, val === true ? '' : val);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(el, child);
    else el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

let toastTimer;
export function toast(message, action) {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  el.replaceChildren(h('span', {}, message));
  if (action) {
    el.append(h('button', { class: 'btn small', onclick: () => { el.classList.remove('show'); action.run(); } }, action.label));
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), action ? 10000 : 2600);
}

/** Promise-based modal built on <dialog>. buttons: [{ label, value, class }] */
export function dialog({ title, body, buttons }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog' },
        title && h('h2', {}, title),
        body && (typeof body === 'string' ? h('p', {}, body) : body),
        h('div', { class: 'dialog-actions' },
          buttons.map((b) => h('button', { class: `btn ${b.class || ''}`, value: b.value }, b.label)),
        ),
      ),
    );
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue || null);
      dlg.remove();
    });
    document.body.append(dlg);
    dlg.showModal();
  });
}

export async function confirmDialog(title, body, okLabel = t('common.ok'), danger = false) {
  const result = await dialog({
    title,
    body,
    buttons: [
      { label: t('common.cancel'), value: 'cancel', class: 'ghost' },
      { label: okLabel, value: 'ok', class: danger ? 'danger' : 'primary' },
    ],
  });
  return result === 'ok';
}

/** A text input that accepts decimals with comma or dot (German keyboards). */
export function numInput(props = {}) {
  return h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', ...props });
}
