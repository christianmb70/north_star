// North Star: a Christmas letter for Daisy.
// 1 Dear Daisy  2 the question  3 our adventures (swipe)  4 all of them on one map
// 5-6 zoom out to the world  7 Merry Christmas. Words and photos come from content.json.
import { geoDistance } from 'd3-geo';
import { h, s, art, place, fitStage, stage, v, W, toStage } from './dom.js';
import { wait, tween, ease, lerp, clamp, fadeIn, fadeOut, animate, setSpeed, SPEED } from './anim.js';
const SPEED_NOW = () => SPEED;
const later = (fn, ms) => setTimeout(fn, ms * SPEED);
import { Globe } from './globe.js';
import { MapCard } from './mapcard.js';
import { Overview } from './overview.js';
import { milesAlong, NUMBER_WORDS } from './geo.js';

const $ = (id) => document.getElementById(id);
const stageEl = $('stage');
const topEl = $('stage-top');
const canvas = $('globe');
const STAGES = [stageEl, topEl];
const PARAMS = new URLSearchParams(location.search);
if (PARAMS.has('fast')) setSpeed(0.05);

let C, VIEWS, globe, mapcard, overview;
let mode = 'loading';
const UI = {};
const layoutHooks = [];
const on = (el) => el.classList.add('on');
const off = (el) => el.classList.remove('on');

const getJSON = (url, opts) => fetch(url, opts).then((r) => {
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
});
function loadImg(src) {
  return new Promise((resolve) => {
    const im = new Image();
    im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => resolve(im));
    im.onerror = () => resolve(im);
    im.src = src;
  });
}
function loadFonts() {
  if (!document.fonts || !document.fonts.load) return Promise.resolve();
  const faces = ["500 20px 'EB Garamond'", "400 20px 'EB Garamond'", "italic 400 20px 'EB Garamond'", "italic 500 20px 'EB Garamond'"];
  return Promise.race([Promise.all(faces.map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 4000))]).catch(() => {});
}

// ---------------------------------------------------------------- pieces
// an instant print (Instax mini proportions)
function instantPrint(src, w) {
  const hh = Math.round((w * 86) / 54), iw = Math.round((w * 46) / 54), ih = Math.round((w * 62) / 54);
  const side = (w - iw) / 2, topB = Math.round((w * 6.5) / 54);
  const box = `left:${side}px;top:${topB}px;width:${iw}px;height:${ih}px`;
  return h('div', { class: 'iprint', css: `width:${w}px;height:${hh}px` },
    h('img', { src, alt: '', draggable: 'false', css: box }),
    h('div', { class: 'edge', css: box }));
}

const quote = (t) => (t ? `“${t}”` : '');
// the other photos from that day (photo2 was the first way to give one)
const morePics = (a) => a.more || (a.photo2 ? [a.photo2] : []);
// prints lying in a little pile: tap any of them to bring the next one to the top
function pile(prints, spots, onTap) {
  const n = prints.length;
  let top = 0;
  const lay = () => prints.forEach((p, j) => {
    const k = (j - top + n) % n;
    Object.assign(p.style, spots[Math.min(k, spots.length - 1)], { zIndex: String(n - k) });
  });
  lay();
  for (const p of prints) {
    p.classList.add('piled');
    p.addEventListener('click', (e) => {
      e.stopPropagation();
      if (onTap && onTap() === false) return;
      top = (top + 1) % n;
      lay();
    });
  }
}

// a square Polaroid with tape across the top; tap to turn it over
function polaroid(a, w, rot, flips = true, src = a.photo, cap = a.caption || a.name) {
  const side = Math.round(w * 0.05), topB = Math.round(w * 0.058), iw = w - 2 * side, hh = Math.round(w * 1.215);
  const box = `left:${side}px;top:${topB}px;width:${iw}px;height:${iw}px`;
  const tape = () => {
    const t = art('tape');
    Object.assign(t.style, { left: `${w / 2 - 48}px`, top: '-12px', rotate: '3deg' });
    return t;
  };
  const front = h('div', { class: 'face front' },
    h('img', { class: 'ph', src, alt: a.caption || a.name, draggable: 'false', css: box }),
    h('div', { class: 'edge', css: box }),
    h('div', { class: 'cap', css: `top:${topB + iw + Math.round(w * 0.06)}px;font-size:${Math.round(w * 0.1)}px`, text: cap }),
    tape());
  const inner = h('div', { class: 'pol-in' }, front);
  if (flips) {
    inner.append(h('div', { class: 'face back' },
      h('div', { class: 'note', css: `font-size:${Math.round(w * 0.096)}px`, text: a.note || a.memory }),
      h('div', { class: 'note-when', text: a.when || '' }),
      tape()));
  }
  const pol = h('div', { class: 'pol', css: `width:${w}px;height:${hh}px;rotate:${rot}deg` }, inner);
  if (flips) {
    pol.addEventListener('click', () => {
      pol.classList.toggle('flipped');
      UI.adv.flipped = true;
      updateAdvHint();
    });
  }
  return pol;
}

// hand-drawn tick box, tick and scribble
const PEN_BOX = {
  yes: 'M2.2 2.5L5.3 2.6L8.9 2.8L12.1 2.5L15.3 2.6L18.6 2.2L22.3 2.4L22.1 6.0L21.5 9.1L21.3 12.4L21.2 15.8L20.9 18.6L20.9 22.1L17.9 22.2L14.5 21.9L11.4 21.4L8.8 20.9L5.3 21.0L2.9 20.9L2.6 17.8L2.3 14.4L1.8 11.0L2.0 8.1L1.7 4.6L1.6 1.4',
  no: 'M1.7 3.1L5.2 3.0L8.8 2.8L12.3 2.5L15.5 2.3L18.8 2.2L22.2 2.2L21.7 6.0L21.8 8.7L21.1 12.0L21.2 15.6L21.0 19.1L20.3 22.2L17.5 22.0L14.5 21.7L11.3 21.8L8.5 21.4L5.9 21.0L2.7 21.0L2.5 17.4L2.1 14.1L2.0 11.4L2.0 7.8L1.5 4.6L1.8 1.7',
};
const penBox = (k) => s('svg', { class: 'pen box', viewBox: '0 0 23 23', width: 23, height: 23 }, s('path', { d: PEN_BOX[k], 'stroke-width': 1.5, opacity: 0.92 }));
const penTick = () => s('svg', { class: 'pen ink tick', viewBox: '0 0 30 26', width: 30, height: 26 }, s('path', { d: 'M3 13.5C5.5 15 7.5 18 9.6 22.4C13 13.5 19 6.4 28 1.6', 'stroke-width': 2.2 }));
const penScribble = () => s('svg', { class: 'pen ink scribble', viewBox: '0 0 62 28', width: 62, height: 28 },
  s('path', { d: 'M-2 9C8 6 20 5 34 6C44 6.5 54 5 62 3C48 9 30 12 12 13C4 13.5 0 15 -1 17C14 16 34 15 50 14C56 13.6 60 13 63 12C50 17 32 21 14 23C6 24 1 25 -2 26', 'stroke-width': 2 }));
// get each pen line ready to be drawn
function primePens(root) {
  for (const p of root.querySelectorAll('.pen.ink path')) {
    const len = Math.ceil(p.getTotalLength ? p.getTotalLength() : 200) + 2;
    p.style.strokeDasharray = `${len} ${len}`;
    p.style.strokeDashoffset = `${len}`;
    p._len = len;
  }
}
function drawPen(svg, ms = 450) {
  const p = svg.querySelector('path');
  p.animate([{ strokeDashoffset: `${p._len}px` }, { strokeDashoffset: '0px' }], { duration: ms * SPEED_NOW(), easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
}

// ---------------------------------------------------------------- 1 + 2: the letter and the question
function buildLetter() {
  const L = (UI.letter = { el: h('section', { class: 'screen', id: 'letter' }) });
  L.dear = place(h('div', { class: 'line lp fx up', css: 'font-size:48px;font-weight:500', text: `Dear ${C.name},` }), { x: 0, w: W, y: [34, 56] });
  L.will = place(h('div', { class: 'line lp fx up', css: 'font-size:38px;font-weight:500', text: C.question.lead }), { x: 0, w: W, y: [40, 64] });
  L.doily = place(h('div', { class: 'grp fx tap' }), { cx: 196.5, cy: [104 + (391 * 0.86) / 2, 168 + 391 / 2], w: 301, h: 391, r: -1.2, s: [0.86, 1] });
  L.doily.append(art('doily-front'));
  L.daisy = art('daisy-front', null, 'fx');
  Object.assign(L.daisy.style, { left: '46px', top: '64px', rotate: '-34deg' });
  L.print = instantPrint(C.frontPhoto, 122);
  L.print.classList.add('fx', 'pop');
  Object.assign(L.print.style, { left: '90px', top: '95px', rotate: '4.5deg' });
  L.star = art('north-star', 54, 'fx pop');
  Object.assign(L.star.style, { left: `${301 / 2 - 27}px`, top: '88px' });
  L.ns = h('div', { class: 'ink-q fx' }, ...C.question.answer.map((t) => h('div', { text: t })));
  L.doily.append(L.daisy, L.print, L.star, L.ns);
  const [i1, i2, i3] = C.intro;
  L.l1 = place(h('div', { class: 'abs lp fx up', css: 'font-size:19.5px', text: i1 }), { x: 36, y: [494, 642] });
  L.l2 = place(h('div', { class: 'line lp fx up', css: 'font-size:19.5px', text: i2 }), { x: 0, w: W, y: [489, 637] });
  L.l3 = place(h('div', { class: 'abs lp fx up', css: 'font-size:19.5px', text: i3 }), { right: 36, y: [484, 632] });
  L.hint = place(h('div', { class: 'line hint fx breathe', text: 'tap the photo' }), { x: 0, w: W, y: [580, 718] });
  // yes / no
  L.tick = penTick();
  L.scribble = penScribble();
  L.yes = place(h('button', { class: 'choice fx', 'aria-label': 'yes' }, h('span', { class: 'pbox' }, penBox('yes'), L.tick), h('span', { class: 'lp', text: 'yes' })), { x: 46 - 12, y: [456 - 12, 586 - 12] });
  L.no = place(h('button', { class: 'choice fx', 'aria-label': 'no' }, h('span', { class: 'pbox' }, penBox('no'), L.scribble), h('span', { class: 'lp', text: 'no' })), { right: 52 - 12, y: [456 - 12, 586 - 12] });
  L.checkOne = place(h('div', { class: 'line hint fx', text: 'check one' }), { x: 0, w: W, y: [460, 590] });
  L.cats = place(h('div', { class: 'grp fx rise' }), { cx: 196, cy: [652 - 60.6 * 0.86, 770 - 60.6], w: 212, h: 140, s: [0.86, 1] });
  L.cats.append(art('cats'));
  L.el.append(L.cats, L.dear, L.will, L.doily, L.l1, L.l2, L.l3, L.hint, L.yes, L.no, L.checkOne);
  stageEl.append(L.el);
  L.doily.addEventListener('click', toQuestion);
  L.yes.addEventListener('click', () => answer('yes'));
  L.no.addEventListener('click', () => answer('no'));
}

async function startLetter() {
  const L = UI.letter;
  mode = 'letter-intro';
  on(L.el);
  fadeIn(L.dear, 250, 1300);
  fadeIn(L.doily, 650, 1300);
  fadeIn(L.daisy, 1000, 1100);
  fadeIn(L.print, 1250, 1100);
  fadeIn(L.l1, 2300);
  fadeIn(L.l2, 2800);
  fadeIn(L.l3, 3300);
  fadeIn(L.hint, 4300, 1200);
  await wait(1600);
  if (mode === 'letter-intro') mode = 'letter';
}

async function toQuestion() {
  if (mode !== 'letter') return;
  mode = 'to-question';
  const L = UI.letter;
  L.doily.classList.remove('tap');
  fadeOut(L.hint, 0, 300);
  const fly = 'cubic-bezier(.55,0,.75,.4)';
  animate(L.print, [{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: 'translate(190px,-560px) rotate(32deg)', opacity: 0.2 }], 1200, { easing: fly });
  animate(L.daisy, [{ transform: 'translate(0,0) rotate(0deg)', opacity: 1 }, { transform: 'translate(-200px,-500px) rotate(-90deg)', opacity: 0.2 }], 1200, { delay: 120, easing: fly });
  fadeOut(L.dear, 150, 600);
  fadeOut(L.l1, 60, 500);
  fadeOut(L.l2, 140, 500);
  fadeOut(L.l3, 220, 500);
  await wait(1000);
  fadeIn(L.will, 0, 1000);
  fadeIn(L.star, 500, 1000);
  fadeIn(L.ns, 1100, 1700);
  fadeIn(L.yes, 2300);
  fadeIn(L.no, 2450);
  fadeIn(L.checkOne, 2750);
  fadeIn(L.cats, 2900, 1300);
  await wait(2500);
  mode = 'question';
}

async function answer(said) {
  if (mode !== 'question') return;
  mode = 'answered';
  const L = UI.letter;
  fadeOut(L.checkOne, 0, 300);
  if (said === 'no') {
    drawPen(L.scribble, 520);
    await wait(750);
  }
  drawPen(L.tick, 480);
  await wait(1000);
  toAdventures();
}

// a copy of the North Star flies from one place to another
async function flyStar(fromEl, toEl, ms) {
  const a = fromEl.querySelector('img').getBoundingClientRect();
  const b = toEl.querySelector('img').getBoundingClientRect();
  const fl = h('img', { class: 'flyer', src: 'img/north-star.webp', alt: '' });
  document.body.append(fl);
  fromEl.style.visibility = 'hidden';
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const bx = b.left + b.width / 2, by = b.top + b.height / 2;
  const cx = Math.max(ax, bx) + 70 * stage.k, cy = (ay + by) / 2 - 30 * stage.k;
  const size = (e) => a.width + (b.width - a.width) * e;
  await tween(ms, (e) => {
    const x = (1 - e) * (1 - e) * ax + 2 * (1 - e) * e * cx + e * e * bx;
    const y = (1 - e) * (1 - e) * ay + 2 * (1 - e) * e * cy + e * e * by;
    const w = size(e);
    fl.style.width = fl.style.height = `${w}px`;
    fl.style.transform = `translate(${x - w / 2}px, ${y - w / 2}px) rotate(${e * 360}deg)`;
  }, ease.inOut);
  return () => fl.remove();
}

// ---------------------------------------------------------------- 3: our adventures
function buildAdventures() {
  const A = (UI.adv = { el: h('section', { class: 'screen', id: 'adv' }), flipped: false, swiped: false, piles: [] });
  const n = C.adventures.length;
  A.title = place(h('div', { class: 'line lp fx', css: 'font-size:28px;font-style:italic', text: C.adventuresTitle }), { x: 0, w: W, y: [8, 16] });
  A.prog = place(h('div', { class: 'prog fx' }), { x: 0, w: W, y: [46, 59], h: 13 });
  const x0 = (W - (n * 13 + (n - 1) * 11)) / 2;
  A.progStars = C.adventures.map((a, i) => {
    const ps = h('div', { class: 'pstar', css: `left:${x0 + i * 24}px;rotate:${((i * 37) % 24) - 12}deg` }, art('blind-star', 13), art('gold-star', 13, 'gold'));
    A.prog.append(ps);
    return ps;
  });
  A.scroller = place(h('div', { class: 'scroller fx' }), { x: 0, y: 0, w: W, h: [408, 482] });
  A.slides = C.adventures.map((a, i) => {
    const slide = h('div', { class: 'slide' });
    const grp = place(h('div', { class: 'slideart' }), { x: 0, y: [-14, 0], w: W, h: 480, s: [0.82, 1] });
    const doily = art('doily-slide');
    Object.assign(doily.style, { left: '46.5px', top: '78px', rotate: `${[1.6, -1.2, 1.1, -1.5][i % 4]}deg` });
    const sprig = art('sprig-slide');
    if (i % 2 === 0) Object.assign(sprig.style, { left: '258px', top: '56px', rotate: '-38deg' });
    else Object.assign(sprig.style, { left: `${W - 258 - 180}px`, top: '56px', rotate: '38deg', transform: 'scaleX(-1)' });
    grp.append(doily, sprig);
    const more = morePics(a);
    A.piles[i] = more.length > 1;
    if (more.length) {
      // more photos from that day: they lie beside the first print, tucked a little under it
      const r2 = i % 2 ? -4 : 4.5;
      const others = more.map((src) => {
        const p = polaroid(a, 176, r2, false, src, '');
        p.classList.add('second');
        return p;
      });
      if (others.length > 1) {
        pile(others, [
          { left: '191px', top: '124px', rotate: `${r2}deg` },
          { left: '198px', top: '116px', rotate: `${r2 + 4}deg` },
          { left: '184px', top: '131px', rotate: `${r2 - 3.5}deg` },
        ], () => { A.pileTapped = true; updateAdvHint(); });
      } else Object.assign(others[0].style, { left: '191px', top: '124px' });
      const pol = polaroid(a, 176, i % 2 ? 3 : -4);
      Object.assign(pol.style, { left: '26px', top: '144px', zIndex: '10' });
      grp.append(...others, pol);
    } else {
      const pol = polaroid(a, 228, [-2.5, 2, -1.6, 2.4][i % 4]);
      Object.assign(pol.style, { left: '82.5px', top: '104.5px' });
      grp.append(pol);
    }
    const when = place(h('div', { class: 'line lp caps', css: 'font-size:12px;letter-spacing:.32em', text: a.when || '' }), { x: 0, w: W, y: [344, 421] });
    const mem = place(h('div', { class: 'line lp', css: 'font-size:20px;font-style:italic', text: quote(a.memory) }), { x: 0, w: W, y: [362, 441] });
    slide.append(grp, when, mem);
    return slide;
  });
  const endText = place(h('div', { class: 'line lp', css: 'font-size:25px;font-style:italic' }, h('div', { text: 'and all of them,' }), h('div', { text: 'together' })), { x: 0, w: W, y: [170, 205] });
  A.end = h('div', { class: 'slide end' }, endText);
  A.scroller.append(...A.slides, A.end);
  A.hint = place(h('div', { class: 'line hint fx', css: 'font-size:13.5px' }), { x: 0, w: W, y: [386, 463] });
  A.mapWrap = place(h('div', { class: 'grp fx' }), { cx: 196.5, cy: [412 + (262 * 0.86) / 2, 486 + 131], w: 345, h: 262, r: 0.6, s: [0.86, 1] });
  mapcard = new MapCard(VIEWS, C.adventures);
  mapcard.mount(A.mapWrap);
  // arrows, for a computer
  A.prev = place(h('button', { class: 'arrow fx', 'aria-label': 'previous', html: '&#8249;' }), { x: 6, y: [180, 224], w: 38, h: 38 });
  A.next = place(h('button', { class: 'arrow fx', 'aria-label': 'next', html: '&#8250;' }), { x: W - 44, y: [180, 224], w: 38, h: 38 });
  A.prev.addEventListener('click', () => A.scroller.scrollBy({ left: -W, behavior: 'smooth' }));
  A.next.addEventListener('click', () => A.scroller.scrollBy({ left: W, behavior: 'smooth' }));
  A.el.append(A.scroller, A.title, A.prog, A.hint, A.mapWrap, A.prev, A.next);
  stageEl.append(A.el);
  A.scroller.addEventListener('scroll', () => {
    if (A.raf) return;
    A.raf = requestAnimationFrame(() => {
      A.raf = 0;
      updateAdv(A.scroller.scrollLeft / W);
    });
  }, { passive: true });
}

function updateAdv(p) {
  const A = UI.adv, n = C.adventures.length;
  mapcard.set(Math.min(p, n - 1));
  const cur = Math.round(p);
  A.progStars.forEach((ps, i) => ps.classList.toggle('lit', i <= Math.min(cur, n - 1)));
  if (Math.abs(p - Math.round(p)) > 0.08) A.swiped = A.swiped || p > 0.5;
  A.cur = cur;
  updateAdvHint(p);
  if (p > n - 0.03 && mode === 'adv') toOverview();
}
function updateAdvHint(p = UI.adv.cur) {
  const A = UI.adv, n = C.adventures.length;
  const moving = Math.abs(p - Math.round(p)) > 0.06;
  let text = '';
  const pileHint = A.piles[A.cur] && !A.pileTapped;
  if (A.cur === 0 && !A.swiped) text = A.flipped ? 'swipe for the next one' : 'tap the photo · swipe for the next one';
  else if (A.cur === n - 1) text = pileHint ? 'tap the pile for more · swipe once more' : 'swipe once more';
  else if (pileHint) text = 'tap the pile for more';
  if (text) A.hint.textContent = text;
  if (mode === 'adv') (text && !moving ? fadeIn : fadeOut)(A.hint, 0, 400);
}

async function toAdventures() {
  const L = UI.letter, A = UI.adv;
  mode = 'to-adv';
  on(A.el);
  A.scroller.scrollLeft = 0;
  updateAdv(0);
  const traveler = mapcard.travelerEl();
  traveler.style.visibility = 'hidden';
  fadeOut(L.will, 0, 600);
  fadeOut(L.ns, 0, 600);
  fadeOut(L.yes, 150, 600);
  fadeOut(L.no, 150, 600);
  animate(L.cats, [{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(70px)', opacity: 0 }], 900);
  await wait(450);
  fadeIn(A.mapWrap, 0, 900);
  fadeIn(A.title, 300, 900);
  fadeIn(A.prog, 500, 900);
  fadeOut(L.doily, 250, 900);
  fadeIn(A.scroller, 500, 1100);
  const done = await flyStar(L.star, traveler, 1700);
  traveler.style.visibility = '';
  done();
  off(L.el);
  mode = 'adv';
  fadeIn(A.prev, 0);
  fadeIn(A.next, 0);
  updateAdvHint(0);
  await wait(900);
  // a little nudge so she knows it swipes
  if (!A.swiped && mode === 'adv') {
    for (const sl of A.slides.slice(0, 2)) sl.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-46px)' }, { transform: 'translateX(0)' }], { duration: 1200 * SPEED, easing: 'ease-in-out' });
  }
}

// ---------------------------------------------------------------- 4: all our adventures on one map
function buildOverview() {
  const O = (UI.over = { el: h('section', { class: 'screen', id: 'over' }) });
  const n = C.adventures.length;
  const miles = milesAlong(C.adventures);
  O.title = place(h('div', { class: 'line lp fx up', css: 'font-size:30px;font-style:italic', text: C.overviewTitle }), { x: 0, w: W, y: [8, 14] });
  O.sub = place(h('div', { class: 'line lp fx up caps', css: 'font-size:11.5px;letter-spacing:.3em;color:rgba(248,239,228,.86)', text: `${NUMBER_WORDS[n] || n} ADVENTURES · ${miles.toLocaleString('en-US')} MILES` }), { x: 0, w: W, y: [46, 60] });
  O.card = place(h('div', { class: 'grp fx' }), { cx: 196.5, cy: [68 + (652 * 0.862) / 2, 96 + 326], w: 361, h: 652, r: -0.4, s: [0.862, 1] });
  overview = new Overview(VIEWS.overview, C.adventures, {
    onOpen: openLightbox,
    onZoomOut: toWorld,
    cardScale: () => stage.k * v([0.862, 1]),
    cardRot: -0.4,
  });
  O.card.append(overview.el);
  O.hint = place(h('button', { class: 'line hint fx live-btn', text: 'tap a photo · zoom out to keep reading' }), { x: 0, w: W, y: [638, 756], h: 30 });
  O.hint.addEventListener('click', () => overview.leave());
  O.el.append(O.card, O.title, O.sub, O.hint);
  stageEl.append(O.el);
}

async function toOverview() {
  if (mode !== 'adv') return;
  mode = 'to-over';
  const A = UI.adv, O = UI.over;
  on(O.el);
  [A.title, A.prog, A.hint, A.prev, A.next].forEach((el) => fadeOut(el, 0, 500));
  fadeOut(A.scroller, 0, 700);
  fadeOut(A.mapWrap, 120, 700);
  await wait(500);
  fadeIn(O.title, 0, 900);
  fadeIn(O.sub, 300, 900);
  fadeIn(O.card, 150, 1000);
  overview.prints.forEach((p, i) => p.animate([{ transform: 'scale(.55)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 650 * SPEED, delay: (900 + i * 230) * SPEED, easing: 'cubic-bezier(.3,1.45,.5,1)', fill: 'backwards' }));
  fadeIn(O.hint, 2000);
  await wait(1100);
  off(A.el);
  overview.locked = false;
  mode = 'over';
}

// ---------------------------------------------------------------- lightbox
function buildLightbox() {
  const LB = (UI.lb = { el: h('div', { class: 'lightbox live' }) });
  LB.el.append(h('div', { class: 'lb-bg' }));
  LB.body = h('div', { class: 'lb-body' });
  LB.hint = place(h('div', { class: 'line hint', text: 'tap anywhere to close' }), { x: 0, w: W, y: [616, 730] });
  LB.el.append(LB.body, LB.hint);
  LB.el.addEventListener('click', () => { if (performance.now() - (LB.openedAt || 0) > 450) off(LB.el); });
  topEl.append(LB.el);
}
function openLightbox(i) {
  const LB = UI.lb, a = C.adventures[i];
  const w = 286, hh = Math.round(w * 1.215);
  const top = Math.max(26, (stage.H - hh - 110) / 2);
  const pol = polaroid(a, w, -1.2, false);
  Object.assign(pol.style, { left: `${(W - w) / 2}px`, top: `${top}px` });
  const prints = [pol, ...morePics(a).map((src) => polaroid(a, w, 3.2, false, src, ''))];
  if (prints.length > 1) {
    // the other photos from that day wait underneath; tap the top one for the next
    const x = (W - w) / 2;
    pile(prints, [
      { left: `${x}px`, top: `${top}px`, rotate: '-1.2deg' },
      { left: `${x + 16}px`, top: `${top - 12}px`, rotate: '3.2deg' },
      { left: `${x - 13}px`, top: `${top - 7}px`, rotate: '-4.6deg' },
      { left: `${x + 7}px`, top: `${top - 17}px`, rotate: '1.4deg' },
    ], () => performance.now() - (LB.openedAt || 0) >= 450);
  }
  LB.hint.textContent = prints.length > 2 ? 'tap the photo for the next one · tap outside to close' : prints.length > 1 ? 'tap the photo to swap · tap outside to close' : 'tap anywhere to close';
  LB.body.replaceChildren(...prints,
    h('div', { class: 'line lp caps', css: `top:${top + hh + 26}px;font-size:12px;letter-spacing:.32em`, text: a.when || '' }),
    h('div', { class: 'line lp', css: `top:${top + hh + 46}px;font-size:21px;font-style:italic`, text: quote(a.memory) }));
  LB.openedAt = performance.now();
  on(LB.el);
}

// ---------------------------------------------------------------- 5 + 6: the world
const worldPose = () => ({ R: v([145, 170]), cx: 196, cy: v([375, 482]) });
const finalePose = () => ({ R: v([250, 292]), cx: 196, cy: v([835, 960]) });
let pose = worldPose;

function buildWorld() {
  const U = (UI.under = { el: h('section', { class: 'screen', id: 'under' }) });
  U.doily = place(h('div', { class: 'grp fx' }), { cx: 196, cy: [375, 482], w: 444, h: 444, s: [189 / 222, 1] });
  U.doily.append(art('round-doily'));
  U.big = place(h('div', { class: 'grp fx' }), { cx: 196, cy: [835, 960], w: 688, h: 688, s: [294.5 / 344, 1] });
  U.big.append(art('round-doily-big'));
  U.el.append(U.big, U.doily);
  stageEl.append(U.el);

  const Wd = (UI.world = { el: h('section', { class: 'screen', id: 'world' }) });
  const [w1, w2, w3] = C.world;
  Wd.and = place(h('div', { class: 'line lp fx', css: 'font-size:66px;font-style:italic', text: '…and' }), { x: 0, w: W, y: [24, 44] });
  Wd.l1 = place(h('div', { class: 'line lp fx up', css: 'font-size:25px;font-style:italic', text: w1 }), { x: 0, w: W, y: [12, 34] });
  Wd.l2 = place(h('div', { class: 'line lp fx up', css: 'font-size:46px;font-weight:500;letter-spacing:-.005em', text: w2 }), { x: 0, w: W, y: [42, 66] });
  Wd.l3 = place(h('div', { class: 'line lp fx up', css: 'font-size:25px;font-style:italic', text: w3 }), { x: 0, w: W, y: [98, 126] });
  Wd.pickTitle = place(h('div', { class: 'line lp fx up', css: 'font-size:34px;font-style:italic', text: C.nextTrip.title }), { x: 0, w: W, y: [40, 70] });
  Wd.axis = s('svg', { class: 'axis fx', width: 20, height: 200 }, s('path', { d: '' }), s('circle', { r: 2.3 }));
  Wd.axis.style.left = `${196 - 10}px`;
  Wd.star = place(art('north-star', 62, 'fx pop'), { cx: 196, cy: [184 - 31 * 0.85, 225], w: 62, h: 62, s: [0.85, 1] });
  Wd.hint = place(h('div', { class: 'line hint fx', text: 'drag to spin · tap a star' }), { x: 0, w: W, y: [584, 722] });
  Wd.pickHint = place(h('div', { class: 'line hint fx', text: C.nextTrip.hint }), { x: 0, w: W, y: [584, 722] });
  Wd.letterBtn = place(h('button', { class: 'pill fx up live' }, art('wax-seal', 30), h('span', { text: 'open your letter' })), { cx: 196.5, cy: [598, 735], w: 228, h: 48 });
  Wd.backBtn = place(h('button', { class: 'pill ghost fx up live', text: 'back to your letter' }), { cx: 196.5, cy: [626, 752], w: 210, h: 44 });
  Wd.dest = h('div', { class: 'dest live' }, h('div', { class: 'd-name' }), h('div', { class: 'd-note' }), h('div', { class: 'd-meta caps' }));
  Wd.el.append(Wd.and, Wd.l1, Wd.l2, Wd.l3, Wd.pickTitle, Wd.axis, Wd.star, Wd.hint, Wd.pickHint, Wd.letterBtn, Wd.backBtn, Wd.dest);
  topEl.append(Wd.el);
  Wd.letterBtn.addEventListener('click', toFinale);
  Wd.backBtn.addEventListener('click', toFinale);
  Wd.dest.addEventListener('click', hideDest);
  layoutHooks.push(layoutAxis);
}
// the dotted axis from the North Pole up to the star
function layoutAxis() {
  const Wd = UI.world;
  const { R, cy } = worldPose();
  const poleY = cy - R * Math.cos((58 * Math.PI) / 180);
  const top = cy - R * (222 / 170) + 2;
  Wd.axis.style.top = `${top}px`;
  Wd.axis.setAttribute('height', `${poleY - top + 4}`);
  Wd.axis.querySelector('path').setAttribute('d', `M10 ${(poleY - top).toFixed(1)}V0`);
  const c = Wd.axis.querySelector('circle');
  c.setAttribute('cx', 10);
  c.setAttribute('cy', (poleY - top).toFixed(1));
}

async function toWorld(st) {
  if (mode !== 'over') return;
  mode = 'to-world';
  const O = UI.over, U = UI.under, Wd = UI.world;
  const view = VIEWS.overview;
  const sc = v([0.862, 1]);
  const cardCy = v(O.card._spec.cy);
  // start from the paper map exactly as it sits on screen
  const lx = st.tx + st.s * view.translate[0], ly = st.ty + st.s * view.translate[1];
  const a = { R: view.scale * st.s * sc, cx: 196.5 + sc * (lx - view.W / 2), cy: cardCy + sc * (ly - view.H / 2), rotate: view.rotate.slice() };
  Object.assign(globe.opts, { dreamAlpha: 0, labels: true, arcs: true, route: true, clipArcs: false, dreamStarSize: 17 });
  globe.set(a);
  globe.draw();
  canvas.style.opacity = '0';
  on(U.el);
  on(Wd.el);
  fadeOut(O.title, 0, 500);
  fadeOut(O.sub, 0, 500);
  fadeOut(O.hint, 0, 400);
  O.card.style.transition = 'none';
  await tween(500, (e) => {
    canvas.style.opacity = `${e}`;
    O.card.style.opacity = `${1 - e}`;
  }, ease.inOutSine);
  off(O.el);
  // pull back until California is a speck on the globe
  pose = worldPose;
  const b = { ...worldPose(), rotate: [100, -58, 0] };
  const l0 = Math.log(a.R), l1 = Math.log(b.R);
  let and = false;
  await tween(3200, (e, raw) => {
    const R = Math.exp(lerp(l0, l1, e));
    const b2 = worldPose();
    globe.set({ R, cx: lerp(a.cx, b2.cx, e), cy: lerp(a.cy, b2.cy, e), rotate: [lerp(a.rotate[0], 100, e), lerp(a.rotate[1], -58, e), lerp(a.rotate[2], 0, e)] });
    globe.draw();
    if (!and && raw > 0.7) { and = true; fadeIn(Wd.and, 0, 1000); }
  }, ease.inOut);
  fadeIn(U.doily, 0, 1300);
  await wait(1000);
  fadeOut(Wd.and, 0, 700);
  fadeIn(Wd.l1, 500, 1000);
  fadeIn(Wd.l2, 1100, 1100);
  fadeIn(Wd.l3, 1800, 1000);
  await wait(2300);
  layoutAxis();
  fadeIn(Wd.axis, 0, 900);
  fadeIn(Wd.star, 250, 1000);
  tween(1500, (e) => { globe.opts.dreamAlpha = e; globe.draw(); });
  await wait(1500);
  fadeIn(Wd.hint, 0, 900);
  mode = 'world';
  canvas.classList.add('live');
  UI.world.idle = later(showLetterButton, 6500);
}
function showLetterButton() {
  const Wd = UI.world;
  clearTimeout(Wd.idle);
  if (mode !== 'world' || Wd.btnShown) return;
  Wd.btnShown = true;
  fadeOut(Wd.hint, 0, 500);
  fadeIn(Wd.letterBtn, 400, 900);
}
function noteSpin() {
  const Wd = UI.world;
  if (mode === 'world' && !Wd.btnShown) {
    clearTimeout(Wd.idle);
    Wd.idle = later(showLetterButton, 2600);
  }
}

// drag to spin, tap a star
function bindGlobe() {
  let drag = null, vel = 0, spin = 0;
  const live = () => mode === 'world' || mode === 'pick';
  canvas.addEventListener('pointerdown', (e) => {
    if (!live()) return;
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    const [x, y] = toStage(e.clientX, e.clientY);
    drag = { x0: x, y0: y, x, t: performance.now(), moved: 0, id: e.pointerId };
    vel = 0;
    cancelAnimationFrame(spin);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [x, y] = toStage(e.clientX, e.clientY);
    const now = performance.now();
    drag.moved = Math.max(drag.moved, Math.hypot(x - drag.x0, y - drag.y0));
    if (drag.moved < 7) return;
    if (!drag.spinning) { drag.spinning = true; hideDest(); noteSpin(); }
    const dl = ((x - drag.x) / globe.state.R) * (180 / Math.PI) * 1.15;
    const dt = Math.max(8, now - drag.t);
    vel = 0.7 * vel + 0.3 * (dl / dt);
    drag.x = x;
    drag.t = now;
    const r = globe.state.rotate;
    globe.set({ rotate: [r[0] + dl, r[1], r[2]] });
    globe.draw();
  });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.moved < 7) { tapGlobe(toStage(e.clientX, e.clientY)); return; }
    let v0 = performance.now() - d.t > 90 ? 0 : clamp(vel, -0.6, 0.6);
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(40, now - last);
      last = now;
      v0 *= Math.pow(0.9955, dt);
      if (Math.abs(v0) < 0.002 || !live()) return;
      const r = globe.state.rotate;
      globe.set({ rotate: [r[0] + v0 * dt, r[1], r[2]] });
      globe.draw();
      spin = requestAnimationFrame(step);
    };
    spin = requestAnimationFrame(step);
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { drag = null; });
}

const HOME = [-120.2, 36.4];
function tapGlobe([x, y]) {
  const hit = globe.hit(x, y, 28);
  if (!hit) { hideDest(); return; }
  const Wd = UI.world, d = hit.d;
  const [nm, nt, meta] = Wd.dest.children;
  if (mode === 'pick') {
    nm.textContent = `${C.nextTrip.stop} ${d.name}.`;
    nt.textContent = C.nextTrip.promise;
    meta.textContent = C.nextTrip.small;
  } else {
    const miles = Math.round((geoDistance(HOME, [d.lon, d.lat]) * 3958.8) / 10) * 10;
    nm.textContent = d.name;
    nt.textContent = d.note || '';
    meta.textContent = `SOMEDAY · ${miles.toLocaleString('en-US')} MILES AWAY`;
    noteSpin();
  }
  const cw = 280, ch = 98;
  const left = clamp(x - cw / 2, 10, W - cw - 10);
  // below a star in the top half of the globe, above one in the bottom half
  const top = y < globe.state.cy ? y + 24 : y - ch - 20;
  Object.assign(Wd.dest.style, { left: `${left}px`, top: `${top}px`, width: `${cw}px` });
  Wd.dest.classList.remove('on');
  void Wd.dest.offsetWidth;
  on(Wd.dest);
  clearTimeout(Wd.destT);
  Wd.destT = later(hideDest, mode === 'pick' ? 9000 : 5000);
}
function hideDest() {
  if (UI.world) off(UI.world.dest);
}

// ---------------------------------------------------------------- 7: Merry Christmas
function buildFinale() {
  const F = (UI.fin = { el: h('section', { class: 'screen', id: 'finale' }) });
  const t = C.letter;
  F.cats = place(h('div', { class: 'grp fx rise' }), { cx: 196, cy: [588 - 60.6 * 0.849, 671 - 60.6 * 0.962], w: 212, h: 140, s: [0.849, 0.962] });
  F.cats.append(art('cats'));
  F.card = place(h('div', { class: 'grp fx drop' }), { cx: 196.5, cy: [16 + (394 * 0.86) / 2, 36 + 197], w: 333, h: 394, r: -1.2, s: [0.86, 1] });
  const daisy = art('daisy-finale');
  Object.assign(daisy.style, { left: `${333 / 2 - 112}px`, top: `${394 - 92}px`, rotate: '-58deg' });
  const seal = art('wax-seal');
  Object.assign(seal.style, { left: `${333 / 2 - 37}px`, top: `${394 - 44}px` });
  F.card.append(art('card'),
    h('div', { class: 'cl', css: 'top:52px;font-size:42px;font-style:italic;color:#8E2E27', text: t.greeting }),
    h('div', { class: 'cl', css: 'top:104px;font-size:38px;font-style:italic;color:#8E2E27', text: t.name }),
    h('div', { class: 'cl body', css: 'top:172px;left:44px;width:245px;font-size:18px;line-height:1.5;color:#5E3B33;white-space:normal', text: t.body }),
    h('div', { class: 'cl', css: 'top:260px;font-size:30px;font-weight:500;color:#8E2E27', text: t.love }),
    h('div', { class: 'cl', css: 'top:304px;font-size:17px;font-style:italic;color:#5E3B33', text: t.signoff }),
    daisy, seal);
  F.sprig = place(art('sprig-finale', null, 'fx'), { cx: [101.5, 86], cy: [18.1, 38.5], w: 196, h: 105, r: -26, s: [0.86, 1] });
  F.replay = place(h('button', { class: 'pill ghost fx up live', text: 'Replay' }), { x: 30, y: [372, 476], w: 158, h: [44, 48] });
  F.pick = place(h('button', { class: 'pill fx up live', text: 'Pick our next trip' }), { x: 205, y: [372, 476], w: 158, h: [44, 48] });
  F.el.append(F.cats, F.card, F.sprig, F.replay, F.pick);
  topEl.append(F.el);
  F.replay.addEventListener('click', replay);
  F.pick.addEventListener('click', toPick);
}

async function moveGlobe(to, ms, rotTo) {
  const a = { ...globe.state, rotate: globe.state.rotate.slice() };
  const dl = ((((rotTo[0] - a.rotate[0]) % 360) + 540) % 360) - 180;
  await tween(ms, (e) => {
    const b = to();
    globe.set({ R: lerp(a.R, b.R, e), cx: lerp(a.cx, b.cx, e), cy: lerp(a.cy, b.cy, e), rotate: [a.rotate[0] + dl * e, lerp(a.rotate[1], rotTo[1], e), lerp(a.rotate[2], rotTo[2], e)] });
    globe.draw();
  }, ease.inOut);
}

async function toFinale() {
  if (mode !== 'world' && mode !== 'pick') return;
  mode = 'to-finale';
  const Wd = UI.world, U = UI.under, F = UI.fin;
  clearTimeout(Wd.idle);
  hideDest();
  canvas.classList.remove('live');
  [Wd.l1, Wd.l2, Wd.l3, Wd.hint, Wd.pickHint, Wd.pickTitle, Wd.letterBtn, Wd.backBtn, Wd.axis, Wd.star].forEach((el) => fadeOut(el, 0, 600));
  fadeOut(U.doily, 100, 900);
  on(F.el);
  fadeIn(U.big, 500, 1500);
  globe.opts.labels = false;
  globe.opts.clipArcs = true;
  globe.opts.dreamStarSize = 16;
  pose = finalePose;
  await moveGlobe(finalePose, 1900, [106, 4, 0]);
  fadeIn(F.cats, 0, 1000);
  fadeIn(F.card, 350, 1200);
  fadeIn(F.sprig, 800, 1000);
  fadeIn(F.replay, 1700);
  fadeIn(F.pick, 1850);
  await wait(1900);
  mode = 'finale';
}

async function toPick() {
  if (mode !== 'finale') return;
  mode = 'to-pick';
  const Wd = UI.world, U = UI.under, F = UI.fin;
  [F.card, F.sprig, F.replay, F.pick, F.cats].forEach((el) => fadeOut(el, 0, 600));
  fadeOut(U.big, 200, 900);
  fadeIn(U.doily, 700, 1100);
  await wait(400);
  globe.opts.labels = true;
  globe.opts.clipArcs = false;
  globe.opts.dreamStarSize = 17;
  pose = worldPose;
  await moveGlobe(worldPose, 1700, [100, -58, 0]);
  off(F.el);
  layoutAxis();
  fadeIn(Wd.pickTitle, 0, 900);
  fadeIn(Wd.axis, 200, 900);
  fadeIn(Wd.star, 300, 900);
  fadeIn(Wd.pickHint, 600, 900);
  fadeIn(Wd.backBtn, 1400, 900);
  mode = 'pick';
  canvas.classList.add('live');
}

async function replay() {
  if (mode !== 'finale') return;
  mode = 'replay';
  document.body.classList.add('leaving');
  await wait(700);
  location.reload();
}

// ---------------------------------------------------------------- start
function relayoutAll() {
  const probe = $('safe');
  const insets = probe ? { top: probe.offsetTop, bottom: probe.offsetHeight } : { top: 0, bottom: 0 };
  fitStage(STAGES, insets);
  layoutHooks.forEach((f) => f());
  if (globe) {
    globe.resize(stage.vw, window.innerHeight, stage.k, stage.ox, stage.oy);
    if (mode === 'world' || mode === 'pick' || mode === 'finale') {
      globe.set(pose());
      globe.draw();
    }
  }
}

function blockZoom() {
  // keep iOS from zooming the page when she pinches the map or globe
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault());
}

function keyboard() {
  document.addEventListener('keydown', (e) => {
    if (mode === 'adv' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) UI.adv.scroller.scrollBy({ left: e.key === 'ArrowRight' ? W : -W, behavior: 'smooth' });
    if (mode === 'letter' && (e.key === 'Enter' || e.key === ' ')) toQuestion();
    if (e.key === 'Escape') { off(UI.lb.el); hideDest(); }
  });
}

async function boot() {
  try {
    const [content, views, coarse] = await Promise.all([
      getJSON('content.json', { cache: 'no-cache' }),
      getJSON('data/views.json'),
      getJSON('data/globe-coarse.json'),
    ]);
    C = content;
    VIEWS = views;
    const [, , , , goldStar, grain] = await Promise.all([
      loadFonts(),
      loadImg('img/paper.jpg'),
      loadImg('img/doily-front.webp'),
      loadImg(C.frontPhoto),
      loadImg('img/gold-star.webp'),
      loadImg('img/grain.webp'),
      loadImg('img/daisy-front.webp'),
    ]);
    globe = new Globe(canvas, { coarse, goldStar, grain });
    globe.opts.adventures = C.adventures;
    globe.opts.dreams = C.dreams;
    globe.opts.home = HOME;
    buildLetter();
    buildAdventures();
    buildOverview();
    buildWorld();
    buildFinale();
    buildLightbox();
    primePens(stageEl);
    relayoutAll();
    window.addEventListener('resize', relayoutAll);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', relayoutAll);
    blockZoom();
    keyboard();
    bindGlobe();
    document.body.classList.add('ready');
    startLetter();
    // fetch everything else while she reads
    const rest = ['doily-slide', 'sprig-slide', 'tape', 'north-star', 'blind-star', 'cats', 'lace-tl', 'lace-tr', 'lace-br', 'lace-bl', 'round-doily', 'round-doily-big', 'card', 'wax-seal', 'daisy-finale', 'sprig-finale'].map((n) => `img/${n}.webp`);
    const more = [...rest, 'img/map-bay.jpg', 'img/map-ca.jpg', 'img/map-overview.jpg', ...C.adventures.flatMap((a) => [a.photo, ...morePics(a)])];
    for (const src of more) await loadImg(src);
    getJSON('data/globe-fine.json').then((f) => globe.setFine(f)).catch(() => {});
  } catch (err) {
    console.error(err);
    const msg = $('oops');
    if (msg) msg.hidden = false;
  }
}

if (PARAMS.has('test')) window.__ns = { get mode() { return mode; }, UI, stage, get globe() { return globe; }, get mapcard() { return mapcard; }, get overview() { return overview; }, setSpeed };
boot();
