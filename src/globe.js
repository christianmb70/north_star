// The globe, printed like an old atlas, drawn live on a canvas so she can spin it.
// Works in "stage" units (the 393 x 780 letter); the canvas covers the whole window.
import { geoOrthographic, geoPath, geoGraticule, geoDistance } from 'd3-geo';
import { INK, PAPER, LAND, CA_FILL, arcCurve, elevatedArcRuns } from './geo.js';

const GRAT = geoGraticule().step([15, 15])();
const SERIF = "'EB Garamond', Georgia, serif";

export class Globe {
  constructor(canvas, { coarse, goldStar, grain }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.coarse = coarse;
    this.fine = null;
    this.goldStar = goldStar;
    this.grainPattern = null;
    try { if (grain && grain.naturalWidth) this.grainPattern = this.ctx.createPattern(grain, 'repeat'); } catch (e) { this.grainPattern = null; }
    this.state = { rotate: [100, -58, 0], R: 170, cx: 196, cy: 482 };
    this.opts = { dreams: [], adventures: [], home: [-120.2, 36.4], arcs: true, labels: true, route: true, waterN: 3, alpha: 1 };
    this.view = { k: 1, ox: 0, oy: 0, dpr: 1, w: 0, h: 0 };
    this.proj = geoOrthographic().clipAngle(90).precision(0.35);
    this.path = geoPath(this.proj, this.ctx);
  }
  setFine(fine) { this.fine = fine; }
  // stage -> window mapping (k = stage scale, ox/oy = stage offset in CSS px)
  resize(w, h, k, ox, oy) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.view = { k, ox, oy, dpr, w, h };
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    // one grain pixel per screen point, whatever the zoom
    if (this.grainPattern && this.grainPattern.setTransform && typeof DOMMatrix === 'function') this.grainPattern.setTransform(new DOMMatrix([1 / k, 0, 0, 1 / k, 0, 0]));
    this.draw();
  }
  set(s) { Object.assign(this.state, s); }
  project(lonlat) {
    this.updateProj();
    const q = this.proj(lonlat);
    const { rotate } = this.state;
    if (!q) return null;
    const vis = geoDistance(lonlat, [-rotate[0], -rotate[1]]) < Math.PI / 2 - 0.02;
    return vis ? q : null;
  }
  updateProj() {
    const { rotate, R, cx, cy } = this.state;
    this.proj.rotate(rotate).scale(R).translate([cx, cy]);
  }
  clear() {
    const { ctx } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  draw() {
    const { ctx, view, state, opts } = this;
    this.clear();
    if (opts.alpha <= 0) return;
    const { R, cx, cy, rotate } = state;
    const z = view.k * view.dpr;
    ctx.setTransform(z, 0, 0, z, view.ox * view.dpr, view.oy * view.dpr);
    ctx.globalAlpha = opts.alpha;
    this.updateProj();
    const s = Math.max(0.7, Math.min(2, R / 165));
    const ls = opts.lineScale || s;
    const fine = R > 420 && this.fine;
    const D = fine ? this.fine : this.coarse;
    const path = this.path;

    // a soft shadow under the paper ball (a gradient: cheaper than canvas blur on phones)
    if (R < 1400) {
      const sx = cx + 2 * s, sy = cy + 9 * s, blur = 20 * s;
      const g = ctx.createRadialGradient(sx, sy, Math.max(0, R - blur), sx, sy, R + blur);
      g.addColorStop(0, 'rgba(58,12,7,.36)');
      g.addColorStop(0.45, 'rgba(58,12,7,.16)');
      g.addColorStop(1, 'rgba(58,12,7,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, R + blur, 0, Math.PI * 2); ctx.fill();
    }
    // project each shape once per frame and reuse it for fill and stroke
    const P = (obj) => { const p2 = new Path2D(); path.context(p2)(obj); return p2; };
    const sphere = P({ type: 'Sphere' });
    ctx.fillStyle = PAPER;
    ctx.fill(sphere);

    ctx.save();
    ctx.clip(sphere);
    // engraved water lines along the coasts
    if (opts.waterN) {
      const n = opts.waterN, gap = fine ? 3.3 : 2.6, lw = 0.5, max = 0.45;
      const big = P(D.big);
      ctx.lineJoin = 'round';
      for (let k = n; k >= 1; k--) {
        const w = 2 * k * gap * ls;
        ctx.globalAlpha = opts.alpha * max * Math.pow(1 - (k - 1) / n, 1.2);
        ctx.strokeStyle = INK; ctx.lineWidth = w + lw * ls; ctx.stroke(big);
        ctx.globalAlpha = opts.alpha;
        ctx.strokeStyle = PAPER; ctx.lineWidth = Math.max(0.1, w - lw * ls); ctx.stroke(big);
      }
    }
    ctx.globalAlpha = opts.alpha;
    // graticule
    ctx.strokeStyle = 'rgba(142,46,39,.16)'; ctx.lineWidth = 0.55 * ls; ctx.stroke(P(GRAT));
    // land
    const land = P(D.land);
    ctx.fillStyle = LAND; ctx.fill(land);
    ctx.save();
    ctx.setLineDash([2 * ls, 1.5 * ls]);
    ctx.strokeStyle = 'rgba(142,46,39,.32)'; ctx.lineWidth = 0.45 * ls; ctx.stroke(P(D.borders));
    ctx.restore();
    ctx.strokeStyle = INK; ctx.lineWidth = (fine ? 0.95 : 0.75) * ls; ctx.stroke(land);
    // California
    const ca = P(this.coarse.ca);
    ctx.fillStyle = CA_FILL; ctx.fill(ca);
    ctx.strokeStyle = INK; ctx.lineWidth = 1.1 * ls; ctx.stroke(ca);
    // shading and grain
    if (R < 1600) {
      // same as the printed globe: centre at (.43, .38) of the sphere box, radius .66 of its size
      const gx = cx - 0.14 * R, gy = cy - 0.24 * R;
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 1.32 * R);
      g.addColorStop(0, 'rgba(90,35,22,0)');
      g.addColorStop(0.55, 'rgba(90,35,22,0)');
      g.addColorStop(1, 'rgba(90,35,22,.2)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - R - 2, cy - R - 2, 2 * R + 4, 2 * R + 4);
    }
    if (this.grainPattern) {
      ctx.globalAlpha = opts.alpha * 0.12;
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(Math.max(cx - R, -400), Math.max(cy - R, -400), Math.min(2 * R, 1600), Math.min(2 * R, 1800));
      ctx.globalAlpha = opts.alpha;
    }
    ctx.restore();

    // rim
    ctx.strokeStyle = INK; ctx.lineWidth = 1.4 * ls; ctx.stroke(sphere);
    if (R < 1600) {
      ctx.beginPath(); ctx.arc(cx, cy, Math.max(1, R - 3.2 * ls), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(142,46,39,.55)'; ctx.lineWidth = 0.5 * ls; ctx.stroke();
    }

    // dotted flight lines to the dream trips
    const da = opts.alpha * (opts.dreamAlpha ?? 1);
    if (opts.arcs && opts.dreams.length && da > 0.01) {
      ctx.save();
      ctx.globalAlpha = da;
      if (opts.clipArcs) ctx.clip(sphere);
      ctx.beginPath();
      for (const d of opts.dreams) {
        for (const run of elevatedArcRuns(rotate, R, cx, cy, opts.home, [d.lon, d.lat], 0.16)) {
          ctx.moveTo(run[0][0], run[0][1]);
          for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
        }
      }
      ctx.setLineDash([0.1, 4.6 * ls]);
      ctx.lineCap = 'round';
      ctx.strokeStyle = INK; ctx.lineWidth = 1.7 * ls; ctx.stroke();
      ctx.restore();
    }

    // your adventures: the dotted route and small gold stars
    const advPts = opts.adventures.map((a) => this.project([a.lon, a.lat]));
    if (opts.route && advPts.length > 1) {
      const k = opts.routeScale || ls;
      ctx.save();
      ctx.beginPath();
      for (let i = 1; i < advPts.length; i++) {
        const a = advPts[i - 1], b = advPts[i];
        if (!a || !b) continue;
        const c = arcCurve(a, b, i % 2 ? 0.22 : -0.22).c;
        ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(c[0], c[1], b[0], b[1]);
      }
      ctx.setLineDash([0.1, 4.8 * k]); ctx.lineCap = 'round';
      ctx.strokeStyle = INK; ctx.lineWidth = 2 * k; ctx.stroke();
      ctx.restore();
    }
    const starSize = opts.advStarSize || Math.max(8, 8 * s);
    advPts.forEach((q, i) => { if (q) this.star(q[0], q[1], starSize, ((i * 37) % 30) - 15); });

    // dream trips: gold stars with names
    this.dreamHits = [];
    ctx.globalAlpha = da;
    for (const d of da > 0.01 ? opts.dreams : []) {
      const q = this.project([d.lon, d.lat]);
      if (!q) continue;
      const size = (opts.dreamStarSize || 17) * s;
      this.star(q[0], q[1], size, -10);
      this.dreamHits.push({ d, x: q[0], y: q[1] });
      if (opts.labels) {
        const [ldx, ldy, anchor] = d.label || [10, -8, 'start'];
        ctx.font = `italic 400 ${15 * s}px ${SERIF}`;
        ctx.textAlign = anchor === 'end' ? 'right' : anchor === 'middle' ? 'center' : 'left';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = PAPER; ctx.lineWidth = 3 * s; ctx.strokeText(d.name, q[0] + ldx * s, q[1] + ldy * s);
        ctx.fillStyle = INK; ctx.fillText(d.name, q[0] + ldx * s, q[1] + ldy * s);
      }
    }
    ctx.globalAlpha = 1;
  }
  star(x, y, size, rot) {
    const { ctx } = this;
    if (!this.goldStar || !this.goldStar.complete) return;
    // the star image has 6/36 padding on each side
    const full = size * (48 / 36);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.drawImage(this.goldStar, -full / 2, -full / 2, full, full);
    ctx.restore();
  }
  // nearest dream trip to a stage point
  hit(x, y, r = 24) {
    let best = null, bd = r;
    for (const h of this.dreamHits || []) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bd) { bd = d; best = h; }
    }
    return best;
  }
}
