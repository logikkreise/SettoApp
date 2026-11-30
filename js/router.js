// Hash router helpers, kept separate from app.js so views can import them without cycles.

let renderFn = null;
const leaveHooks = new Set();

export function setRenderer(fn) {
  renderFn = fn;
}

export function go(hash) {
  if (location.hash === hash) rerender();
  else location.hash = hash;
}

export function rerender() {
  return renderFn?.({ keepScroll: true });
}

/** Runs before the current view is replaced (e.g. to flush pending saves). */
export function onLeave(fn) {
  leaveHooks.add(fn);
}

export async function runLeaveHooks({ clear = true } = {}) {
  for (const fn of [...leaveHooks]) {
    try { await fn(); } catch (err) { console.error(err); }
  }
  if (clear) leaveHooks.clear();
}

// Flush pending saves when the app is backgrounded (phone locked, app switched).
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') runLeaveHooks({ clear: false });
});

/** Debounces a save function; pending calls are flushed when leaving the view. */
export function debounced(fn, ms = 300) {
  let timer = null;
  let pending = false;
  const flush = async () => {
    clearTimeout(timer);
    if (!pending) return;
    pending = false;
    await fn();
  };
  const call = () => {
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(flush, ms);
  };
  call.flush = flush;
  onLeave(flush);
  return call;
}

export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(qs)) };
}
