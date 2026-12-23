// Screen 4: the big paper map with every photo pinned to it. Pinch or drag to look closer,
// tap a photo to see it big, and zoom out past the edge of the map to go on to the globe.
import { h, s, art } from './dom.js';
import { projFrom, arcCurve, curveD, INK } from './geo.js';
import { tween, ease, clamp } from './anim.js';

const MAX = 3;
const OUT = 0.8; // zooming out below this goes on to the globe

export class Overview {
  constructor(view, adventures, { onOpen, onZoomOut, cardScale, cardRot = -0.4 }) {
    this.view = view;
    this.W = view.W;
    this.H = view.H;
    this.onOpen = onOpen;
    this.onZoomOut = onZoomOut;
    this.cardScale = cardScale;
    this.cardRot = cardRot;
    this.state = { s: 1, tx: 0, ty: 0 };
    this.locked = true;

    const { W, H } = this;
    const S = Math.min(W, H) / 393;
    const proj = projFrom(view);
    const pts = adventures.map((a) => proj([a.lon, a.lat]));

    this.el = h('div', { class: 'ovcard' });
    this.shadow = h('div', { class: 'ovshadow' });
    this.frame = h('div', { class: 'ovframe' });
    this.zoom = h('div', { class: 'ovzoom' });
    this.zoom.append(h('img', { class: 'ovbase', src: 'img/map-overview.jpg', alt: '', draggable: 'false' }));

    // the dotted route and the threads from each place to its photo
    const svg = s('svg', { class: 'ovsvg', viewBox: `0 0 ${W} ${H}` });
    const route = s('g', { fill: 'none', stroke: INK, 'stroke-linecap': 'round', 'stroke-width': (2.2 * S).toFixed(2), 'stroke-dasharray': `${(0.1 * S).toFixed(2)} ${(5.2 * S).toFixed(2)}` });
    for (let i = 1; i < pts.length; i++) route.append(s('path', { d: curveD(arcCurve(pts[i - 1], pts[i], i % 2 ? 0.22 : -0.22)) }));
    svg.append(route);
    const at = adventures.map((a, i) => {
      const [dx, dy, rot] = a.pin || [0, -60, 0];
      return { x: pts[i][0] + dx * S, y: pts[i][1] + dy * S, rot };
    });
    at.forEach((p, i) => svg.append(s('path', { d: `M${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)}L${p.x.toFixed(1)} ${p.y.toFixed(1)}`, stroke: INK, 'stroke-opacity': 0.6, 'stroke-width': (0.8 * S).toFixed(2), 'stroke-dasharray': `${(0.1 * S).toFixed(2)} ${(2.6 * S).toFixed(2)}`, 'stroke-linecap': 'round' })));
    this.zoom.append(svg);
    // gold stars
    const ss = 15 * S;
    pts.forEach((q, i) => {
      const st = art('gold-star', ss, 'ovstar');
      st.style.left = `${q[0] - ss / 2}px`;
      st.style.top = `${q[1] - ss / 2}px`;
      st.style.rotate = `${((i * 37) % 30) - 15}deg`;
      this.zoom.append(st);
    });
    // the little prints
    const fw = 60 * S, fh = fw * 1.215, m = fw * 0.06, iw = fw * 0.88;
    this.prints = adventures.map((a, i) => {
      const p = at[i];
      const el = h('div', { class: 'mprint', 'data-i': i, css: `left:${p.x - fw / 2}px;top:${p.y - fh / 2}px;width:${fw}px;height:${fh}px;rotate:${p.rot}deg` },
        h('img', { src: a.photo, alt: a.caption, draggable: 'false', css: `left:${m}px;top:${m}px;width:${iw}px;height:${iw}px` }),
        h('div', { class: 'mp-edge', css: `left:${m}px;top:${m}px;width:${iw}px;height:${iw}px` }),
        h('div', { class: 'mp-cap', css: `top:${m + iw + fw * 0.02}px;font-size:${(fw * 0.13).toFixed(2)}px`, text: a.name }),
        h('div', { class: 'mp-tape', css: `left:${fw * 0.31}px;top:${-3.2 * S}px;width:${fw * 0.38}px;height:${7.5 * S}px` }));
      this.zoom.append(el);
      return el;
    });
    this.frame.append(this.zoom);
    this.corners = ['tl', 'tr', 'br', 'bl'].map((c) => art(`lace-${c}`, 44, 'ovlace'));
    this.el.append(this.shadow, this.frame, ...this.corners);
    this.apply();
    this.bind();
  }

  apply() {
    const { s: sc, tx, ty } = this.state;
    this.zoom.style.transform = `translate(${tx}px, ${ty}px) scale(${sc})`;
    // the shadow and lace corners hold whatever part of the map is showing
    const x0 = Math.max(0, tx), y0 = Math.max(0, ty);
    const x1 = Math.min(this.W, tx + this.W * sc), y1 = Math.min(this.H, ty + this.H * sc);
    Object.assign(this.shadow.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    const S = 44, o = 6;
    const pos = [[x0 - o, y0 - o], [x1 - S + o, y0 - o], [x1 - S + o, y1 - S + o], [x0 - o, y1 - S + o]];
    this.corners.forEach((c, i) => { c.style.left = `${pos[i][0]}px`; c.style.top = `${pos[i][1]}px`; });
  }

  // window point -> map point (undoing the stage scale, the card scale and its small tilt)
  toLocal(x, y) {
    const r = this.el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const k = this.cardScale();
    const a = (-this.cardRot * Math.PI) / 180;
    const dx = (x - cx) / k, dy = (y - cy) / k;
    return [dx * Math.cos(a) - dy * Math.sin(a) + this.W / 2, dx * Math.sin(a) + dy * Math.cos(a) + this.H / 2];
  }

  bind() {
    const f = this.frame;
    const ptrs = new Map();
    let base = null, tap = null;
    const rebase = () => {
      const list = [...ptrs.values()];
      const { s: s0, tx, ty } = this.state;
      if (list.length === 1) base = { n: 1, p: list[0], s0, tx, ty };
      else if (list.length >= 2) {
        const [a, b] = list;
        base = { n: 2, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, s0, tx, ty };
      } else base = null;
    };
    f.addEventListener('pointerdown', (e) => {
      if (this.locked) return;
      e.preventDefault();
      f.setPointerCapture?.(e.pointerId);
      ptrs.set(e.pointerId, this.toLocal(e.clientX, e.clientY));
      if (ptrs.size === 1) tap = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      else tap = null;
      this.anim = null;
      this.zoom.style.willChange = 'transform';
      rebase();
    });
    f.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId) || this.locked) return;
      const p = this.toLocal(e.clientX, e.clientY);
      ptrs.set(e.pointerId, p);
      if (tap) tap.moved = Math.max(tap.moved, Math.hypot(e.clientX - tap.x, e.clientY - tap.y));
      if (!base) return;
      const st = this.state;
      if (base.n === 1 && ptrs.size === 1) {
        if (st.s <= 1.001) return; // nothing to pan at full view
        st.tx = base.tx + (p[0] - base.p[0]);
        st.ty = base.ty + (p[1] - base.p[1]);
        this.clampPan();
      } else if (ptrs.size >= 2) {
        const [a, b] = [...ptrs.values()];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1;
        const sc = clamp(base.s0 * (d / base.d), 0.5, MAX);
        const cx = (base.mid[0] - base.tx) / base.s0, cy = (base.mid[1] - base.ty) / base.s0;
        st.s = sc;
        st.tx = mid[0] - cx * sc;
        st.ty = mid[1] - cy * sc;
        if (sc >= 1) this.clampPan();
        if (sc < OUT) { this.leave(); return; }
      }
      this.apply();
    });
    const end = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (tap && ptrs.size === 0 && tap.moved < 10 && performance.now() - tap.t < 450 && !this.locked) {
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        const pr = hit && hit.closest('.mprint');
        if (pr) this.onOpen(+pr.dataset.i, pr);
      }
      if (ptrs.size === 0) { tap = null; this.settle(); }
      rebase();
    };
    f.addEventListener('pointerup', end);
    f.addEventListener('pointercancel', end);
    // trackpads and mouse wheels on a computer
    f.addEventListener('wheel', (e) => {
      if (this.locked) return;
      e.preventDefault();
      const p = this.toLocal(e.clientX, e.clientY);
      const st = this.state;
      const sc = clamp(st.s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025)), 0.5, MAX);
      const cx = (p[0] - st.tx) / st.s, cy = (p[1] - st.ty) / st.s;
      st.s = sc;
      st.tx = p[0] - cx * sc;
      st.ty = p[1] - cy * sc;
      if (sc >= 1) this.clampPan();
      if (sc < OUT) { this.leave(); return; }
      this.apply();
      clearTimeout(this.wheelT);
      this.wheelT = setTimeout(() => this.settle(), 220);
    }, { passive: false });
  }

  clampPan() {
    const st = this.state;
    st.tx = clamp(st.tx, this.W * (1 - st.s), 0);
    st.ty = clamp(st.ty, this.H * (1 - st.s), 0);
  }

  // spring back to the full map if she let go while zoomed out a little
  settle() {
    if (this.locked) return;
    const st = this.state;
    const from = { ...st };
    let to = { ...st };
    if (st.s < 1) to = { s: 1, tx: 0, ty: 0 };
    else { this.clampPan(); to = { ...st }; Object.assign(st, from); }
    const token = (this.anim = {});
    tween(320, (e) => {
      if (this.anim !== token) return;
      st.s = from.s + (to.s - from.s) * e;
      st.tx = from.tx + (to.tx - from.tx) * e;
      st.ty = from.ty + (to.ty - from.ty) * e;
      this.apply();
    }, ease.out).then(() => { if (this.anim === token) this.zoom.style.willChange = ''; });
  }

  leave() {
    if (this.locked) return;
    this.locked = true;
    this.apply();
    this.onZoomOut({ ...this.state });
  }
}
