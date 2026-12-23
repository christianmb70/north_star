// The little map under the photos (screen 3). Two printed maps, the Bay Area and all of
// California, with the route, stars and her North Star drawn live on top.
import { h, s, art } from './dom.js';
import { projFrom, arcCurve, subCurveD, curveD, qPoint, INK, PAPER } from './geo.js';
import { smooth, clamp } from './anim.js';

const UI = 0.92; // the maps were printed at this line scale

export class MapCard {
  constructor(views, adventures) {
    this.adv = adventures;
    this.el = h('div', { class: 'mapcard' });
    this.layers = {};
    for (const key of ['ca', 'bay']) this.layers[key] = this.makeLayer(key, views[key]);
    this.p = -1;
  }

  makeLayer(key, view) {
    const proj = projFrom(view);
    const pts = this.adv.map((a) => proj([a.lon, a.lat]));
    const segs = pts.slice(1).map((b, i) => arcCurve(pts[i], b, (i + 1) % 2 ? 0.22 : -0.22));
    const el = h('div', { class: 'maplayer' });
    el.append(h('img', { class: 'mapbase', src: `img/map-${key}.jpg`, alt: '', draggable: 'false' }));
    const svg = s('svg', { class: 'mapov', viewBox: `0 0 ${view.W} ${view.H}` });
    const route = s('g', { fill: 'none', stroke: INK, 'stroke-linecap': 'round', 'stroke-width': (2.2 * UI).toFixed(2), 'stroke-dasharray': `${(0.1 * UI).toFixed(2)} ${(5.2 * UI).toFixed(2)}` });
    const paths = segs.map(() => route.appendChild(s('path', { d: '' })));
    const ring = s('g', { class: 'ring', style: 'opacity:0' },
      s('circle', { r: 10 * UI, fill: 'none', stroke: INK, 'stroke-opacity': 0.35, 'stroke-width': 0.8 * UI }),
      s('circle', { r: 5 * UI, fill: PAPER, stroke: INK, 'stroke-width': 1.1 * UI }),
      s('circle', { r: 1.8 * UI, fill: INK }));
    const labels = this.adv.map((a, i) => {
      const q = pts[i];
      const [dx, dy, anchor] = a.label || [12, 4, 'start'];
      const onThisMap = key === 'ca' ? a.map === 'ca' : a.map !== 'ca';
      if (!q || !onThisMap) return null;
      return s('text', { class: 'pin', x: (q[0] + dx * UI).toFixed(1), y: (q[1] + dy * UI).toFixed(1), 'text-anchor': anchor, 'font-size': (15 * UI).toFixed(1), 'stroke-width': (3 * UI).toFixed(1) }, a.name);
    });
    svg.append(route, ring, ...labels.filter(Boolean));
    el.append(svg);
    // gold stars where she has been
    const starSize = 17 * UI;
    const stars = pts.map((q, i) => {
      if (!q || q[0] < -10 || q[0] > view.W + 10 || q[1] < -10 || q[1] > view.H + 10) return null;
      const st = art('gold-star', starSize, 'mstar');
      st.style.left = `${q[0] - starSize / 2}px`;
      st.style.top = `${q[1] - starSize / 2}px`;
      st.style.rotate = `${((i * 37) % 30) - 15}deg`;
      el.append(st);
      return st;
    });
    // and the North Star itself, travelling the route
    const tsize = 44 * UI;
    const traveler = art('north-star', tsize, 'traveler');
    el.append(traveler);
    const layer = { key, view, el, pts, segs, paths, ring, labels, stars, traveler, tsize };
    return layer;
  }

  mount(parent) {
    parent.append(this.el);
    this.el.append(this.layers.ca.el, this.layers.bay.el);
  }

  // p: 0 = first adventure ... n-1 = last; fractions are the trip between two of them
  set(p) {
    const n = this.adv.length;
    p = clamp(p, 0, n - 1);
    if (Math.abs(p - this.p) < 1e-4) return;
    this.p = p;
    const bayMax = this.adv.findIndex((a) => a.map === 'ca');
    const bayEnd = bayMax < 0 ? n - 1 : Math.max(0, bayMax - 1);
    this.drawLayer(this.layers.bay, Math.min(p, bayEnd));
    this.drawLayer(this.layers.ca, p);
    // the Bay Area map gives way to California on the way south
    const fade = bayMax < 0 ? 0 : smooth(bayEnd + 0.02, bayEnd + 0.4, p);
    this.layers.bay.el.style.opacity = `${1 - fade}`;
  }

  drawLayer(L, p) {
    const nSeg = L.segs.length;
    const i = Math.min(Math.floor(p + 1e-6), nSeg - 1);
    const t = clamp(p - i, 0, 1);
    L.paths.forEach((path, j) => {
      let d = '';
      if (j < i) d = curveD(L.segs[j]);
      else if (j === i && t > 0.002) d = subCurveD(L.segs[j], t);
      if (path._d !== d) { path.setAttribute('d', d); path._d = d; }
    });
    const q = qPoint(L.segs[i], t);
    L.traveler.style.transform = `translate(${q[0] - L.tsize / 2}px, ${q[1] - L.tsize / 2}px)`;
    L.stars.forEach((st, j) => { if (st) st.classList.toggle('on', j <= p + 0.04); });
    L.labels.forEach((lb, j) => { if (lb) lb.classList.toggle('on', j <= p + 0.04); });
    const next = i + 1;
    const showRing = next < L.pts.length && p < next - 0.04 && L.pts[next];
    if (showRing) L.ring.setAttribute('transform', `translate(${L.pts[next][0].toFixed(1)} ${L.pts[next][1].toFixed(1)})`);
    L.ring.style.opacity = showRing ? '1' : '0';
  }

  // where the traveling star sits, for the flight from the question screen
  travelerEl() {
    return this.layers.bay.traveler;
  }
}
