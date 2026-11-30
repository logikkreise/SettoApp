// Small SVG charts, drawn by hand so Setto has no chart dependency and works offline.
// The layout functions are pure (they return an SVG string plus mark positions) and unit-tested;
// mountChart() adds sizing and the tap/hover tooltip in the browser.
// Colors come from the CSS tokens, so light and dark mode follow the app theme.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const r1 = (n) => Math.round(n * 10) / 10;

/** About `count` round tick values covering [min, max] (steps of 1, 2, 2.5 or 5 × 10^n). */
export function niceTicks(min, max, count = 4) {
  if (!(max > min)) {
    const pad = Math.abs(min) * 0.1 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 1e6; v += step) ticks.push(Math.round(v / step) * step);
  return ticks;
}

/** Up to `count` evenly spaced timestamps between t0 and t1, for x-axis labels. */
export function timeTicks(t0, t1, count = 4) {
  if (t1 <= t0) return [t0];
  const out = [];
  for (let i = 0; i < count; i++) out.push(t0 + ((t1 - t0) * i) / (count - 1));
  return out;
}

/**
 * Line chart over time. points: [{ t, value }] oldest first.
 * Returns { svg, marks: [{ x, y }] } with mark positions in px for the tooltip layer.
 */
export function lineChart(points, { width, height = 200, fmtY = String, fmtX = String, zero = false } = {}) {
  const values = points.map((p) => p.value);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (zero) lo = Math.min(0, lo);
  const ticks = niceTicks(lo, hi);
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const labelW = Math.max(...ticks.map((t) => fmtY(t).length)) * 7 + 10;
  const pad = { l: labelW, r: 14, t: 12, b: 26 };
  const w = Math.max(width - pad.l - pad.r, 10);
  const hgt = height - pad.t - pad.b;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t) => pad.l + (t1 > t0 ? ((t - t0) / (t1 - t0)) * w : w / 2);
  const y = (v) => pad.t + hgt - ((v - y0) / (y1 - y0)) * hgt;
  const marks = points.map((p) => ({ x: r1(x(p.t)), y: r1(y(p.value)) }));

  const parts = [];
  for (const tv of ticks) {
    const ty = r1(y(tv));
    parts.push(`<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis" x="${pad.l - 8}" y="${ty}" text-anchor="end" dominant-baseline="middle">${esc(fmtY(tv))}</text>`);
  }
  const xt = t1 > t0 ? timeTicks(t0, t1, w < 260 ? 3 : 4) : [t0];
  xt.forEach((tv, i) => {
    const anchor = xt.length === 1 ? 'middle' : i === 0 ? 'start' : i === xt.length - 1 ? 'end' : 'middle';
    parts.push(`<text class="axis" x="${r1(x(tv))}" y="${height - 6}" text-anchor="${anchor}">${esc(fmtX(tv))}</text>`);
  });
  if (marks.length > 1) {
    const line = marks.map((m, i) => `${i ? 'L' : 'M'}${m.x} ${m.y}`).join('');
    const base = r1(y(y0));
    parts.push(`<path class="area" d="${line}L${marks[marks.length - 1].x} ${base}L${marks[0].x} ${base}Z"/>`);
    parts.push(`<path class="line" d="${line}"/>`);
  }
  const showAll = marks.length <= 40;
  marks.forEach((m, i) => {
    if (showAll || i === marks.length - 1) parts.push(`<circle class="dot" cx="${m.x}" cy="${m.y}" r="4"/>`);
  });
  return { svg: svgWrap(width, height, parts), marks };
}

/**
 * Bar chart with a zero baseline. bars: [{ t, value }].
 * Returns { svg, marks: [{ x, y }] } (x = bar center, y = bar top).
 */
export function barChart(bars, { width, height = 160, fmtY = String, fmtX = String, labelEvery = 1 } = {}) {
  const hi = Math.max(...bars.map((b) => b.value), 0);
  const ticks = niceTicks(0, hi || 1, 3).filter((t) => t >= 0);
  const y1 = ticks[ticks.length - 1];
  const labelW = Math.max(...ticks.map((t) => fmtY(t).length)) * 7 + 10;
  const pad = { l: labelW, r: 6, t: 12, b: 26 };
  const w = Math.max(width - pad.l - pad.r, 10);
  const hgt = height - pad.t - pad.b;
  const step = w / bars.length;
  const bw = Math.max(Math.min(step - 4, 28), 2);
  const y = (v) => pad.t + hgt - (v / y1) * hgt;

  const parts = [];
  for (const tv of ticks) {
    const ty = r1(y(tv));
    parts.push(`<line class="grid${tv === 0 ? ' base' : ''}" x1="${pad.l}" x2="${width - pad.r}" y1="${ty}" y2="${ty}"/>`);
    parts.push(`<text class="axis" x="${pad.l - 8}" y="${ty}" text-anchor="end" dominant-baseline="middle">${esc(fmtY(tv))}</text>`);
  }
  const marks = bars.map((b, i) => {
    const cx = r1(pad.l + step * i + step / 2);
    const top = r1(y(b.value));
    const base = r1(y(0));
    if (b.value > 0) {
      const rad = Math.min(4, bw / 2, base - top);
      const xl = r1(cx - bw / 2);
      const xr = r1(cx + bw / 2);
      parts.push(`<path class="bar" d="M${xl} ${base}V${r1(top + rad)}Q${xl} ${top} ${r1(xl + rad)} ${top}H${r1(xr - rad)}Q${xr} ${top} ${xr} ${r1(top + rad)}V${base}Z"/>`);
    }
    if ((bars.length - 1 - i) % labelEvery === 0) {
      parts.push(`<text class="axis" x="${cx}" y="${height - 6}" text-anchor="middle">${esc(fmtX(b.t))}</text>`);
    }
    return { x: cx, y: top };
  });
  return { svg: svgWrap(width, height, parts), marks };
}

/** Tiny trend line without axes, for lists. */
export function sparkline(values, { width = 72, height = 28 } = {}) {
  if (!values.length) return '';
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = 3;
  const x = (i) => r1(values.length > 1 ? pad + (i / (values.length - 1)) * (width - 2 * pad) : width / 2);
  const y = (v) => r1(hi > lo ? pad + (1 - (v - lo) / (hi - lo)) * (height - 2 * pad) : height / 2);
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');
  const last = values.length - 1;
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">`
    + (values.length > 1 ? `<path class="line" d="${d}"/>` : '')
    + `<circle class="dot" cx="${x(last)}" cy="${y(values[last])}" r="2.5"/></svg>`;
}

function svgWrap(width, height, parts) {
  return `<svg class="chart-svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">${parts.join('')}</svg>`;
}

/**
 * Draws a chart into `el` at the element's width and keeps it sized.
 * draw(width) → { svg, marks }. tip(i) → { title, value } for the tooltip of mark i.
 * Tap, hover or arrow keys select a mark; the tooltip stays until another mark is chosen.
 */
export function mountChart(el, { draw, tip, label, select = null }) {
  el.classList.add('chart');
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  el.tabIndex = 0;
  const plot = document.createElement('div');
  plot.className = 'chart-plot';
  const cross = document.createElement('div');
  cross.className = 'chart-cross';
  const dot = document.createElement('div');
  dot.className = 'chart-hl';
  const box = document.createElement('div');
  box.className = 'chart-tip';
  el.replaceChildren(plot, cross, dot, box);

  let marks = [];
  let width = 0;
  let current = select;

  const show = (i) => {
    if (i == null || !marks[i]) {
      cross.hidden = dot.hidden = box.hidden = true;
      return;
    }
    current = i;
    const m = marks[i];
    const t = tip(i);
    cross.hidden = dot.hidden = box.hidden = false;
    cross.style.transform = `translateX(${m.x}px)`;
    dot.style.transform = `translate(${m.x}px, ${m.y}px)`;
    box.replaceChildren();
    const title = document.createElement('span');
    title.className = 'tip-title';
    title.textContent = t.title;
    const value = document.createElement('strong');
    value.textContent = t.value;
    box.append(title, value);
    if (t.note) {
      const note = document.createElement('span');
      note.className = 'tip-note';
      note.textContent = t.note;
      box.append(note);
    }
    // Next to the mark, above it unless that would leave the chart, and never over the finger's x.
    const bw = box.offsetWidth;
    const bh = box.offsetHeight;
    const above = m.y - bh - 14 >= 0;
    let left = m.x + 14;
    if (left + bw > width) left = m.x - 14 - bw;
    if (left < 0) left = Math.min(Math.max(m.x - bw / 2, 0), width - bw);
    const top = left === m.x + 14 || left === m.x - 14 - bw ? Math.max(0, Math.min(m.y - bh / 2, el.clientHeight - bh)) : (above ? m.y - bh - 14 : m.y + 14);
    box.style.transform = `translate(${left}px, ${top}px)`;
  };

  const render = () => {
    const w = Math.round(el.clientWidth);
    if (!w || w === width) return;
    width = w;
    const out = draw(width);
    marks = out.marks;
    plot.innerHTML = out.svg;
    show(current);
  };

  const nearest = (clientX) => {
    const x = clientX - el.getBoundingClientRect().left;
    let best = null;
    let bestD = Infinity;
    marks.forEach((m, i) => {
      const d = Math.abs(m.x - x);
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  };

  el.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') show(nearest(e.clientX)); });
  el.addEventListener('pointerdown', (e) => show(nearest(e.clientX)));
  el.addEventListener('keydown', (e) => {
    if (!marks.length) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const i = current == null ? marks.length - 1 : current + (e.key === 'ArrowLeft' ? -1 : 1);
      show(Math.max(0, Math.min(marks.length - 1, i)));
    } else if (e.key === 'Escape') {
      current = null;
      show(null);
    }
  });

  if ('ResizeObserver' in window) new ResizeObserver(render).observe(el);
  requestAnimationFrame(render);
  show(null);
  return el;
}
