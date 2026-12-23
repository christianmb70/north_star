// Timing helpers. Everything waits on real time so slower phones stay in step.
export const REDUCED = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export let SPEED = REDUCED ? 0.3 : 1;
export function setSpeed(x) { SPEED = x; }

export const wait = (ms) => new Promise((r) => setTimeout(r, ms * SPEED));
export const frame = () => new Promise((r) => requestAnimationFrame(r));
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const ease = {
  linear: (t) => t,
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2),
};

// run fn(easedT, rawT) every frame for ms milliseconds
export function tween(ms, fn, e = ease.inOut) {
  const d = Math.max(1, ms * SPEED);
  return new Promise((resolve) => {
    const t0 = performance.now();
    const step = (now) => {
      const raw = Math.min(1, (now - t0) / d);
      fn(e(raw), raw);
      if (raw < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

// fade an element in or out with the .fx classes (see site.css)
export function fadeIn(el, delay = 0, ms = null) {
  if (!el) return;
  el.style.transitionDelay = `${delay * SPEED}ms`;
  if (ms != null) el.style.transitionDuration = `${ms * SPEED}ms`;
  el.classList.add('on');
}
export function fadeOut(el, delay = 0, ms = null) {
  if (!el) return;
  el.style.transitionDelay = `${delay * SPEED}ms`;
  if (ms != null) el.style.transitionDuration = `${ms * SPEED}ms`;
  el.classList.remove('on');
}

// Web Animations helper that resolves when done (and keeps the end state)
export function animate(el, keyframes, ms, opts = {}) {
  const a = el.animate(keyframes, { duration: ms * SPEED, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'forwards', ...opts, delay: (opts.delay || 0) * SPEED });
  return a.finished.catch(() => {});
}
