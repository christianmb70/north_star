// Small geometry helpers shared by the maps and the globe.
import { geoDistance, geoInterpolate, geoRotation, geoOrthographic } from 'd3-geo';

export const INK = '#8E2E27';
export const PAPER = '#F4EDE2';
export const LAND = '#ECE1CD';
export const CA_FILL = '#E6D2B1';

export const projFrom = (v, dx = 0, dy = 0) =>
  geoOrthographic().rotate(v.rotate).scale(v.scale).translate([v.translate[0] + dx, v.translate[1] + dy]).clipAngle(90).precision(0.2);

// a gentle curve between two points, bent to one side
export function arcCurve(a, b, bend) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const c = [mx + (-dy / len) * len * bend, my + (dx / len) * len * bend];
  return { a, b, c };
}
export const curveD = ({ a, b, c }) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
export function qPoint({ a, b, c }, t) {
  const x = (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0];
  const y = (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1];
  return [x, y];
}
export function subCurveD({ a, b, c }, t1) {
  const p01 = [a[0] + (c[0] - a[0]) * t1, a[1] + (c[1] - a[1]) * t1];
  const p12 = [c[0] + (b[0] - c[0]) * t1, c[1] + (b[1] - c[1]) * t1];
  const e = [p01[0] + (p12[0] - p01[0]) * t1, p01[1] + (p12[1] - p01[1]) * t1];
  return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${p01[0].toFixed(1)} ${p01[1].toFixed(1)} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
}

export function milesAlong(places) {
  let rad = 0;
  for (let i = 1; i < places.length; i++) rad += geoDistance([places[i - 1].lon, places[i - 1].lat], [places[i].lon, places[i].lat]);
  return Math.round(rad * 3958.8);
}

// a flight arc lifted off the globe, as runs of screen points (hidden parts dropped)
export function elevatedArcRuns(rotate, R, cx, cy, from, to, hScale = 0.16) {
  const rot = geoRotation(rotate);
  const dist = geoDistance(from, to);
  const interp = geoInterpolate(from, to);
  const hMax = 0.06 + hScale * (dist / Math.PI);
  const runs = [];
  let cur = [];
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const [lam, phi] = rot(interp(t)).map((d) => (d * Math.PI) / 180);
    const x = Math.cos(phi) * Math.sin(lam), y = Math.sin(phi), z = Math.cos(phi) * Math.cos(lam);
    const e = 1 + hMax * Math.sin(Math.PI * t);
    const visible = z > 0 || Math.hypot(x, y) * e > 1.0;
    if (visible) cur.push([cx + R * e * x, cy - R * e * y]);
    else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  return runs;
}

export const NUMBER_WORDS = ['NO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE'];
