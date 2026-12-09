// Runs inside the Preview (the real prototype). It measures where each part of the screen sits, so
// Loom can draw who owns it, and opens the access screen (below). It exposes nothing to the page.
const { ipcRenderer } = require('electron');

// The prototype's access screen (src/app/features/access-gate in the prototype) lets a browser in once
// 'app:access-granted' is '1' in its storage. Inside Loom the designer is already in their own tool, so
// every prototype view opens unlocked: set the key before the app boots. The password itself is never
// typed or kept. Only the prototype's own origins get this preload (main.cjs will-attach-webview).
try { if (localStorage.getItem('app:access-granted') !== '1') localStorage.setItem('app:access-granted', '1'); } catch { /* storage off */ }

let spec = null; // { regions: [{ id, selector, max }] } or null when Show owners is off
let queued = false;

function label(el) {
  // A real heading first; a "title" class only as a fallback (it often wraps buttons too).
  const h = el.querySelector('h1, h2, h3, h4') || el.querySelector('[class*="title"]');
  const text = (h && h.textContent) || el.getAttribute('aria-label') || '';
  return text.replace(/\s+/g, ' ').trim().slice(0, 60);
}

function measure() {
  queued = false;
  if (!spec) return; // Show owners is off: nothing to measure
  const regions = spec.regions.map((r) => ({
        id: r.id,
        boxes: Array.from(document.querySelectorAll(r.selector))
          .slice(0, r.max || 40)
          .map((el) => {
            const b = el.getBoundingClientRect();
            return { x: b.x, y: b.y, w: b.width, h: b.height, label: label(el) };
          })
          .filter((b) => b.w > 4 && b.h > 4),
      }));
  ipcRenderer.sendToHost('owners:boxes', { href: location.href, regions });
}

function schedule() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(measure);
}

ipcRenderer.on('owners:spec', (_event, next) => {
  spec = next;
  schedule();
});

// Where the Preview is now, and whether the prototype's password screen is showing.
let last = '';
setInterval(() => {
  const gate = !!document.querySelector('app-access-gate');
  const now = `${location.href}|${gate}`;
  if (now !== last) {
    last = now;
    ipcRenderer.sendToHost('page', { href: location.href, gate });
    schedule();
  }
}, 400);

// ---- Point (docs/after-figma.md §3): the designer points at one thing, Loom learns what it is.
// While Point is on, a click is caught before the page sees it (so it opens nothing) and the
// probe reports the element: its component tags, text, size, key styles and the design tokens
// whose value matches each style. It still adds nothing to the page and changes nothing in it.
let point = null; // { regions: [{ id, selector }] } while Point is on
let hovered = null;
let tokenCache = null;
let tokenHref = '';

function tokens() {
  if (tokenCache && tokenHref === location.href) return tokenCache;
  const names = new Set();
  const walkRules = (rules) => {
    for (const r of rules) {
      if (r.style) for (let i = 0; i < r.style.length; i++) if (r.style[i].startsWith('--')) names.add(r.style[i]);
      if (r.cssRules) walkRules(r.cssRules);
    }
  };
  for (const sheet of document.styleSheets) {
    try { walkRules(sheet.cssRules); } catch { /* a sheet from another origin cannot be read */ }
  }
  const root = getComputedStyle(document.documentElement);
  const rootPx = parseFloat(root.fontSize) || 16;
  const list = [];
  for (const name of names) {
    const raw = root.getPropertyValue(name).trim();
    if (!raw) continue;
    list.push({ name, value: norm(raw, rootPx) });
  }
  tokenCache = list;
  tokenHref = location.href;
  return list;
}

const ctx = (() => { try { return new OffscreenCanvas(1, 1).getContext('2d'); } catch { return null; } })();
/** One spelling per value, so a token "#003781" matches a computed "rgb(0, 55, 129)". */
function norm(v, rootPx) {
  const s = String(v).trim().toLowerCase();
  const rem = s.match(/^(-?[\d.]+)rem$/);
  if (rem) return `${+(parseFloat(rem[1]) * rootPx).toFixed(2)}px`;
  if (/^-?[\d.]+px$/.test(s)) return `${+parseFloat(s).toFixed(2)}px`;
  if (ctx && (/^(#|rgb|hsl)/.test(s) || /^[a-z]+$/.test(s))) {
    ctx.fillStyle = '#010203';
    ctx.fillStyle = s;
    const c = String(ctx.fillStyle);
    if (c !== '#010203' || s === '#010203') return c;
  }
  return s;
}

// A token only counts for a style when its name is about that kind of value: a font-weight token
// that happens to equal 600 says nothing about a padding of 600.
const KIND = {
  color: /(color|text|ui-|interactive|fill|ink|fg)/,
  'background-color': /(background|bg|color|ui-|interactive|surface|fill)/,
  'border-top-color': /(border|color|ui-|interactive|line|hair)/,
  'font-size': /font-size|text-size|size-text/,
  'font-weight': /font-weight|weight/,
  'line-height': /line-height|leading/,
  'border-radius': /radius|rounded|corner/,
  gap: /(space|spacing|gap|gutter|size-\d)/,
};
const kindOf = (prop) => KIND[prop] ?? (prop.startsWith('padding') ? KIND.gap : /./);

const STYLES = ['color', 'background-color', 'font-size', 'font-weight', 'line-height', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'gap', 'border-radius', 'border-top-color'];

function describe(el) {
  const tags = [];
  for (let e = el; e && e !== document.documentElement && tags.length < 10; e = e.parentElement) {
    const t = e.tagName.toLowerCase();
    if (t.includes('-')) tags.push(t);
  }
  const cs = getComputedStyle(el);
  const rootPx = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const list = tokens();
  const styles = [];
  for (const prop of STYLES) {
    const value = cs.getPropertyValue(prop).trim();
    if (!value || value === 'normal' || value === '0px' || value === 'rgba(0, 0, 0, 0)' || value === 'auto') continue;
    // A border colour means nothing without a border.
    if (prop === 'border-top-color' && cs.getPropertyValue('border-top-width') === '0px') continue;
    const n = norm(value, rootPx);
    const kind = kindOf(prop);
    const match = list.filter((t) => t.value === n && kind.test(t.name)).map((t) => t.name).slice(0, 3);
    styles.push({ prop, value, tokens: match });
  }
  // The owner region nearest to the element wins (its closest match is the deepest).
  let region = null;
  let depth = -1;
  for (const r of point?.regions ?? []) {
    let hit = null;
    try { hit = el.closest(r.selector); } catch { /* bad selector */ }
    if (!hit) continue;
    let d = 0;
    for (let e = hit; e; e = e.parentElement) d++;
    if (d > depth) { depth = d; region = r.id; }
  }
  const b = el.getBoundingClientRect();
  const cls = typeof el.className === 'string' ? el.className.split(/\s+/).filter(Boolean).slice(0, 3) : [];
  return {
    href: location.href,
    tag: el.tagName.toLowerCase(), cls, tags, region,
    text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80),
    box: { x: b.x, y: b.y, w: b.width, h: b.height },
    styles,
  };
}

function sendHover() {
  if (!point || !hovered) return;
  const b = hovered.getBoundingClientRect();
  let tag = '';
  for (let e = hovered; e && !tag; e = e.parentElement) if (e.tagName.toLowerCase().includes('-')) tag = e.tagName.toLowerCase();
  ipcRenderer.sendToHost('point:hover', { x: b.x, y: b.y, w: b.width, h: b.height, label: tag || hovered.tagName.toLowerCase() });
}

const swallow = (e) => {
  if (!point) return;
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();
};
for (const type of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'dblclick', 'contextmenu', 'submit']) window.addEventListener(type, swallow, true);
window.addEventListener('click', (e) => {
  if (!point) return;
  swallow(e);
  const el = e.target instanceof Element ? e.target : null;
  if (el) ipcRenderer.sendToHost('point:picked', describe(el));
}, true);
window.addEventListener('mousemove', (e) => {
  if (!point) return;
  const el = e.target instanceof Element ? e.target : null;
  if (el === hovered) return;
  hovered = el;
  requestAnimationFrame(sendHover);
}, true);
window.addEventListener('keydown', (e) => {
  if (point && e.key === 'Escape') { swallow(e); ipcRenderer.sendToHost('point:exit'); }
}, true);
ipcRenderer.on('point:spec', (_event, next) => {
  point = next;
  hovered = null;
  if (!point) ipcRenderer.sendToHost('point:hover', null);
});

window.addEventListener('scroll', () => { schedule(); if (point) requestAnimationFrame(sendHover); }, true);
window.addEventListener('resize', schedule);
window.addEventListener('DOMContentLoaded', () => {
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
});
