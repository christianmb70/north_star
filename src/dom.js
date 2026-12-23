// Tiny DOM helpers, plus the "stage": a 393-wide letter, between 660 and 780 tall,
// scaled to the phone. Positions can be [compact, roomy] pairs; they are blended by how
// tall the screen is, so short screens tighten the gaps instead of shrinking the text.
export const W = 393;
export const H_MIN = 660;
export const H_MAX = 780;

export const stage = { k: 1, H: H_MAX, T: 1, ox: 0, oy: 0, vw: 393, vh: 780 };

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'css') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null) el.append(c);
  return el;
}

const SVGNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of children.flat()) if (c != null) el.append(c);
  return el;
}

// The painted pieces were exported with transparent padding around their box.
// name: [box width, box height, padding]
export const ART = {
  'doily-front': [301, 391, 14], 'doily-slide': [300, 330, 14], 'daisy-front': [78, 117, 10], 'daisy-finale': [74, 111, 10],
  'north-star': [62, 62, 8], 'gold-star': [36, 36, 6], 'blind-star': [13, 13, 4], cats: [212, 140, 16],
  'sprig-slide': [180, 102, 14], 'sprig-finale': [196, 105, 14], tape: [96, 26, 6],
  'lace-tl': [44, 44, 8], 'lace-tr': [44, 44, 8], 'lace-br': [44, 44, 8], 'lace-bl': [44, 44, 8],
  'round-doily': [444, 444, 20], 'round-doily-big': [688, 688, 24], card: [333, 394, 26], 'wax-seal': [74, 74, 10],
};
// a box of width w showing one piece (its padding spills outside the box)
export function art(name, w = null, cls = '') {
  const [bw, bh, pad] = ART[name];
  const k = (w ?? bw) / bw;
  const box = h('div', { class: `art ${cls}`.trim() });
  box.style.width = `${bw * k}px`;
  box.style.height = `${bh * k}px`;
  const img = h('img', { src: `img/${name}.webp`, alt: '', draggable: 'false', decoding: 'async' });
  img.style.cssText = `left:${-pad * k}px;top:${-pad * k}px;width:${(bw + 2 * pad) * k}px;height:${(bh + 2 * pad) * k}px`;
  box.append(img);
  return box;
}

// ---------------------------------------------------------------- placement
const placed = new Set();
export const v = (x) => (Array.isArray(x) ? x[0] + (x[1] - x[0]) * stage.T : x);
// spec: x/y (left/top) or cx/cy (centre), w, h, r (degrees), s (scale); any value may be [compact, roomy]
export function place(el, spec) {
  el._spec = spec;
  placed.add(el);
  applyPlace(el);
  return el;
}
function applyPlace(el) {
  const sp = el._spec, st = el.style;
  const w = sp.w != null ? v(sp.w) : null;
  const hh = sp.h != null ? v(sp.h) : null;
  if (w != null) st.width = `${w}px`;
  if (hh != null) st.height = `${hh}px`;
  if (sp.cx != null) st.left = `${v(sp.cx) - w / 2}px`;
  else if (sp.x != null) st.left = `${v(sp.x)}px`;
  else if (sp.right != null) st.right = `${v(sp.right)}px`;
  if (sp.cy != null) st.top = `${v(sp.cy) - hh / 2}px`;
  else if (sp.y != null) st.top = `${v(sp.y)}px`;
  if (sp.r != null) st.rotate = `${v(sp.r)}deg`;
  if (sp.s != null) st.scale = `${v(sp.s)}`;
}
export function relayout() {
  for (const el of placed) applyPlace(el);
}

// fit the stage to the window
export function fitStage(stages, insets = { top: 0, bottom: 0 }) {
  const vw = window.innerWidth, vh = window.innerHeight - insets.top - insets.bottom;
  const k = Math.min(vw / W, vh / H_MIN);
  const H = Math.max(H_MIN, Math.min(H_MAX, vh / k));
  Object.assign(stage, { k, H, T: (H - H_MIN) / (H_MAX - H_MIN), vw, vh, ox: (vw - W * k) / 2, oy: insets.top + (vh - H * k) / 2 });
  for (const el of stages) {
    el.style.width = `${W}px`;
    el.style.height = `${H}px`;
    el.style.transform = `translate(${stage.ox}px, ${stage.oy}px) scale(${k})`;
  }
  relayout();
}

// window point -> stage point
export const toStage = (clientX, clientY) => [(clientX - stage.ox) / stage.k, (clientY - stage.oy) / stage.k];
