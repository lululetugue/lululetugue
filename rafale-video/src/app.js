/* LE DOSSIER — N°01 RAFALE
 * Every frame is a pure function of time: seek(t) sets the whole stage for second t.
 * ?render  -> exposes window.seek / window.ready for the frame-by-frame renderer
 * (default) -> plays in real time, with the soundtrack if ../out/soundtrack.m4a exists
 */
(() => {
'use strict';
const L = TL.lines, TOTAL = TL.total, VEND = TL.voiceEnd;
const $ = (s) => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs = {}, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
};
const el = (cls, html = '', parent = $('#txt'), style = {}) => {
  const e = document.createElement('div');
  e.className = cls; e.innerHTML = html; Object.assign(e.style, style);
  parent.appendChild(e);
  return e;
};

// ---------- maths ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const P = (t, a, d) => clamp((t - a) / d);
const eOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const eOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const eInCubic = (t) => t * t * t;
const eInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eOutBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const mixC = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const C = { land: [19, 34, 61], blue: [61, 123, 255], red: [255, 59, 78], ink: [238, 242, 248], border: [42, 63, 104] };

// ---------- sound cues (read by the renderer, mixed by tools/mix.py) ----------
const CUES = [];
const cue = (type, t, gain = 1) => CUES.push({ type, t: Math.round(t * 1000) / 1000, gain });

// ---------- scenes ----------
const X = 0.4;
const S = {
  jet: [0, L.equipe.start - X],
  eu: [L.equipe.start - X, L.gripen.start - X],
  gr: [L.gripen.start - X, L.libre.start - X],
  lib: [L.libre.start - X, L.export.start - X],
  exp: [L.export.start - X, L.combat.start - X],
  com: [L.combat.start - X, L.outro.start - X],
  out: [L.outro.start - X, VEND + 1.3],
  end: [VEND + 1.3, TOTAL],
};
const CHAPTERS = [
  { t: 0, n: '01', name: "L’appareil" },
  { t: S.eu[0], n: '02', name: 'La rupture' },
  { t: S.gr[0], n: '03', name: "L’indépendance" },
  { t: S.exp[0], n: '04', name: "L’export" },
  { t: S.com[0], n: '05', name: 'Le combat' },
  { t: S.out[0], n: '06', name: 'Le bilan' },
];
const TRANSITIONS = [S.eu[0], S.gr[0], S.lib[0], S.exp[0], S.com[0], S.out[0], S.end[0]];
TRANSITIONS.forEach((t) => cue('whoosh', t - 0.25));

const items = []; // everything with an update(t)
const add = (update) => items.push({ update });

// ---------- text helpers ----------
function title(lines, o) {
  const e = el('txt title', '', $('#txt'), { fontSize: o.size + 'px', top: o.y + 'px' });
  if (o.align === 'center') Object.assign(e.style, { left: 0, width: '1920px', textAlign: 'center' });
  else e.style.left = o.x + 'px';
  if (o.lh) e.style.lineHeight = o.lh;
  const lns = lines.map((l) => el('ln', l, el('mask', '', e)));
  if (o.hit) cue('hit', o.tin + 0.05, o.hit);
  add((t) => {
    const vis = t >= o.tin && t < o.tout + 0.5;
    e.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    lns.forEach((s, i) => {
      const a = eOutExpo(P(t, o.tin + i * 0.07, 0.8));
      const b = eInCubic(P(t, o.tout + i * 0.04, 0.32));
      s.style.transform = `translate3d(0,${((1 - a) - b) * 130}%,0)`;
    });
  });
  return e;
}
function fade(e, tin, tout, dy = 22, dur = 0.5) {
  add((t) => {
    const a = eOutCubic(P(t, tin, dur)), b = eInCubic(P(t, tout, 0.3));
    const o = a * (1 - b);
    e.style.opacity = o;
    e.style.visibility = o > 0.001 ? 'visible' : 'hidden';
    e.style.transform = `translate3d(0,${(1 - a) * dy}px,0)`;
  });
  return e;
}
function sub(html, x, y, tin, tout, extra = {}) {
  return fade(el('txt sub', html, $('#txt'), { left: x + 'px', top: y + 'px', ...extra }), tin, tout);
}
function typed(e, text, tin, tout, cps = 38) {
  add((t) => {
    const n = Math.floor(clamp((t - tin) * cps, 0, text.length));
    const vis = t >= tin && t < tout;
    e.style.visibility = vis ? 'visible' : 'hidden';
    const cur = n < text.length || Math.floor(t * 2.5) % 2 === 0 ? '<i class="cur"></i>' : '';
    e.innerHTML = text.slice(0, n) + (vis && t - tin < text.length / cps + 1.2 ? cur : '');
  });
  return e;
}
function tag(text, x, y, tin, tout) {
  const e = el('txt tag', '', $('#txt'), { left: x + 'px', top: y + 'px' });
  return typed(e, text, tin, tout, 30);
}

// ---------- overlay (screen-space svg) ----------
const OV = $('#ov');
function partial(pts, f) { // polyline points truncated at fraction f of its length
  const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(d); total += d; }
  let left = total * f; const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (left >= segs[i - 1]) { out.push(pts[i]); left -= segs[i - 1]; continue; }
    const r = segs[i - 1] ? left / segs[i - 1] : 0;
    out.push([lerp(pts[i - 1][0], pts[i][0], r), lerp(pts[i - 1][1], pts[i][1], r)]);
    break;
  }
  return out;
}
const ptsAttr = (pts) => pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
function quadPartial(a, c, b, f) { // de Casteljau split of a quadratic bezier at f
  const p01 = [lerp(a[0], c[0], f), lerp(a[1], c[1], f)];
  const p12 = [lerp(c[0], b[0], f), lerp(c[1], b[1], f)];
  const p = [lerp(p01[0], p12[0], f), lerp(p01[1], p12[1], f)];
  return { d: `M${a[0].toFixed(1)},${a[1].toFixed(1)} Q${p01[0].toFixed(1)},${p01[1].toFixed(1)} ${p[0].toFixed(1)},${p[1].toFixed(1)}`, head: p };
}

/* callout: ring on an anchor + elbow leader + mono label box */
function callout(o) {
  const g = mk('g', {}, OV);
  const ring = mk('circle', { r: 14, fill: 'none', stroke: o.red ? '#ff3b4e' : '#dfe8ff', 'stroke-width': 2 }, g);
  const dot = mk('circle', { r: 4, fill: o.red ? '#ff3b4e' : '#dfe8ff' }, g);
  const pulse = mk('circle', { r: 14, fill: 'none', stroke: o.red ? '#ff3b4e' : '#8fb2ff', 'stroke-width': 1.5 }, g);
  const line = mk('polyline', { fill: 'none', stroke: '#dfe8ff', 'stroke-width': 1.6 }, g);
  const box = el('txt callout' + (o.red ? ' red' : ''), '', $('#txt'));
  const k = el('k', '', box);
  const rows = o.lines.map(() => el('', '', box));
  cue('blip', o.tin + 0.1, 0.7);
  o.lines.forEach((l) => cue('blip', l.t, 0.5));
  add((t) => {
    const vis = t >= o.tin && t < o.tout + 0.3;
    g.style.display = vis ? '' : 'none';
    box.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    const out = 1 - eInCubic(P(t, o.tout, 0.3));
    const [ax, ay] = o.anchor(t);
    const a = eOutBack(P(t, o.tin, 0.45));
    ring.setAttribute('cx', ax); ring.setAttribute('cy', ay); ring.setAttribute('r', 14 * a);
    dot.setAttribute('cx', ax); dot.setAttribute('cy', ay);
    const pp = ((t - o.tin) % 1.2) / 1.2;
    pulse.setAttribute('cx', ax); pulse.setAttribute('cy', ay);
    pulse.setAttribute('r', 14 + pp * 34); pulse.setAttribute('opacity', (1 - pp) * 0.8);
    const ex = ax + o.dx, ey = ay + o.dy;
    const pts = [[ax, ay], [ax + o.dx * 0.35, ey], [ex, ey]];
    line.setAttribute('points', ptsAttr(partial(pts, eOutCubic(P(t, o.tin + 0.1, 0.45)))));
    g.setAttribute('opacity', out);
    const bo = P(t, o.tin + 0.4, 0.2) * out;
    box.style.opacity = bo;
    box.style.top = (ey - 14 - (o.lines.length * 32 + 24) / 2) + 'px';
    if (o.dx >= 0) { box.style.left = ex + 'px'; box.style.right = ''; }
    else { box.style.left = ''; box.style.right = (1920 - ex) + 'px'; }
    const kn = Math.floor(clamp((t - o.tin - 0.45) * 45, 0, o.key.length));
    k.textContent = o.key.slice(0, kn);
    o.lines.forEach((l, i) => {
      const n = Math.floor(clamp((t - l.t) * 40, 0, l.text.length));
      rows[i].textContent = l.text.slice(0, n) || ' ';
    });
  });
}

// ======================================================================
// JET — planform blueprint, drawn in metres (x: tail 0 → nose 15.3, y: lateral)
// ======================================================================
const JG = $('#jetcam');
const jetEls = [];
function catmull(pts, closed = false) {
  const p = closed ? [pts[pts.length - 1], ...pts, pts[0], pts[1]] : [pts[0], ...pts, pts[pts.length - 1]];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < p.length - 2; i++) {
    const [p0, p1, p2, p3] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(3)},${c1[1].toFixed(3)} ${c2[0].toFixed(3)},${c2[1].toFixed(3)} ${p2[0]},${p2[1]}`;
  }
  return d;
}
const poly = (pts, close = true) => 'M' + pts.map((p) => p.join(',')).join(' L') + (close ? ' Z' : '');
const mirror = (pts) => pts.map(([x, y]) => [x, -y]);
function jpath(d, cls, order, extra = {}) {
  const p = mk('path', { d, class: 'ln ' + cls, pathLength: 1, ...extra }, JG);
  jetEls.push({ p, order, cls });
  return p;
}
(function buildJet() {
  const fus = [[15.3, 0], [14.85, 0.16], [14.1, 0.33], [13.1, 0.46], [12.1, 0.55], [10.9, 0.61], [10.1, 0.66], [9.6, 0.95], [9.25, 1.12], [8.0, 1.17], [6.0, 1.17], [3.0, 1.13], [1.6, 1.08], [0.9, 1.02], [0.55, 0.98]];
  const fusAll = [...fus, ...mirror(fus).reverse().slice(0)];
  const wing = [[7.4, 1.12], [2.75, 5.3], [1.65, 5.3], [1.0, 1.1]];
  const canard = [[9.35, 1.1], [8.3, 2.5], [7.8, 2.5], [7.95, 1.12]];
  // x-ray engines (drawn first, under everything, dashed)
  const eng = (s) => poly([[6.3, s * 0.2], [6.3, s * 0.86], [0.7, s * 0.86], [0.7, s * 0.2]]);
  const e1 = jpath(eng(1), 'dash engine', 9); const e2 = jpath(eng(-1), 'dash engine', 9);
  // wings, missiles, canards
  [1, -1].forEach((s) => {
    jpath(poly(wing.map(([x, y]) => [x, s * y])), 'solid', 0);
    jpath(poly([[3.75, s * 5.45], [3.45, s * 5.37], [1.25, s * 5.37], [1.25, s * 5.53], [3.45, s * 5.53]]), 'solid', 3);
    [[2.65, 4.6, 2.2], [3.9, 4.75, 1.9]].forEach(([yy, x0, x1]) =>
      jpath(poly([[x0 + 0.3, s * yy], [x0, s * (yy - 0.09)], [x1, s * (yy - 0.09)], [x1, s * (yy + 0.09)], [x0, s * (yy + 0.09)]]), 'solid', 4));
    jpath(poly(canard.map(([x, y]) => [x, s * y])), 'solid', 2);
    // elevon hinge + wing panel lines
    jpath(`M1.55,${s * 1.25} L2.0,${s * 3.1} M2.05,${s * 3.3} L2.5,${s * 5.15}`, 'dash', 6);
    jpath(`M6.4,${s * 1.2} L2.2,${s * 4.9}`, 'dash', 6);
  });
  jpath(catmull(fusAll, true), 'solid', 1);
  // canopy
  jpath('M13.05,0 C12.6,0.36 10.8,0.4 10.15,0.3 C9.9,0.2 9.9,-0.2 10.15,-0.3 C10.8,-0.4 12.6,-0.36 13.05,0 Z', 'solid canopy', 5);
  jpath('M12.25,-0.37 L12.25,0.37', '', 6);
  // fin (seen from above) + spine
  jpath('M5.8,0 C5.0,0.12 2.0,0.13 0.5,0.08 L0.5,-0.08 C2.0,-0.13 5.0,-0.12 5.8,0 Z', 'solid', 5);
  jpath('M10.0,0 L5.9,0', 'dash', 7);
  // intakes
  [1, -1].forEach((s) => jpath(`M10.0,${s * 0.68} Q9.7,${s * 0.86} 9.45,${s * 1.12}`, '', 6));
  // nozzles
  [0.52, -0.52].forEach((c) => {
    jpath(poly([[0.62, c - 0.42], [-0.25, c - 0.38], [-0.25, c + 0.38], [0.62, c + 0.42]]), 'solid nozzle', 4);
    jpath(`M0.35,${c - 0.4} L0.35,${c + 0.4} M0.05,${c - 0.39} L0.05,${c + 0.39}`, 'nozzle', 7);
  });
  // radar antenna (x-ray) + refuelling probe
  jpath('M14.35,-0.3 Q14.1,0 14.35,0.3', 'dash radar', 9);
  jpath('M12.6,0.42 L13.9,0.3', '', 7);
})();
const JET = { radar: [14.3, 0], nozzle: [0.0, -0.52], canardRoot: [9.7, -0.75], fin: [0.9, 0], spectra: [[9.7, -0.75], [9.7, 0.75], [0.9, 0], [3.6, -5.45], [3.6, 5.45]] };

// exhaust glow + radar beam + spectra bubble (behind / over the jet, in jet units)
const defs = mk('defs', {}, $('#jet'));
defs.innerHTML = `
  <radialGradient id="glow" cx="1" cy=".5" r="1"><stop offset="0" stop-color="#ff3b4e" stop-opacity=".85"/><stop offset=".4" stop-color="#ff3b4e" stop-opacity=".25"/><stop offset="1" stop-color="#ff3b4e" stop-opacity="0"/></radialGradient>
  <linearGradient id="beam" x1="0" x2="1"><stop offset="0" stop-color="#ff3b4e" stop-opacity=".55"/><stop offset="1" stop-color="#ff3b4e" stop-opacity="0"/></linearGradient>`;
const exhaust = mk('ellipse', { cx: -1.4, cy: 0, rx: 1.6, ry: 1.4, fill: 'url(#glow)', opacity: 0 }, JG);
JG.insertBefore(exhaust, JG.firstChild);
const beam = mk('path', { d: 'M14.5,0 L22,-3.2 L22,3.2 Z', fill: 'url(#beam)', opacity: 0 }, JG);
const bubble = mk('ellipse', { cx: 7.4, cy: 0, rx: 9.6, ry: 7.1, fill: 'none', stroke: '#ff3b4e', 'stroke-dasharray': '0.35 0.25', opacity: 0 }, JG);
// dimension lines
const dims = mk('g', { opacity: 0 }, JG);
dims.innerHTML = `<path d="M-0.25,6.6 L15.3,6.6 M-0.25,6.3 L-0.25,6.9 M15.3,6.3 L15.3,6.9 M16.4,-5.53 L16.4,5.53 M16.1,-5.53 L16.7,-5.53 M16.1,5.53 L16.7,5.53" fill="none" stroke="#8fb2ff"/>`;
const dimTxt = [el('txt mono', 'env. 15 m', $('#txt'), { fontSize: '18px', color: '#8fb2ff' }), el('txt mono', 'env. 11 m', $('#txt'), { fontSize: '18px', color: '#8fb2ff' })];

// jet camera keyframes: c = jet point placed at screen f, s = px per metre, r = rotation (deg)
const jetKeys = [
  { t: -1, c: [7.6, 0], s: 58, f: [1270, 560], r: 0, d: 0.1 },
  { t: L.moteur.start - 0.3, c: [1.0, 0], s: 150, f: [1330, 560], r: 0, d: 0.9 },
  { t: L.radar.start - 0.3, c: [13.5, 0], s: 165, f: [1270, 600], r: 0, d: 0.9 },
  { t: L.spectra.start - 0.3, c: [7.0, 0], s: 66, f: [1330, 560], r: 0, d: 0.9 },
  { t: L.france.start - 0.3, c: [7.6, 0], s: 52, f: [1330, 560], r: 0, d: 0.8 },
  { t: S.lib[0], c: [7.6, 0], s: 40, f: [1360, 520], r: -14, d: 0.01 },
  { t: S.out[0], c: [7.6, 0], s: 70, f: [960, 640], r: 0, d: 0.01 },
];
[L.moteur, L.radar, L.spectra, L.france].forEach((l) => cue('whoosh', l.start - 0.3, 0.55));
function camAt(keys, t, lerpFn) {
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= t) i++;
  const k = keys[i], prev = keys[Math.max(0, i - 1)];
  return lerpFn(prev, k, eInOut(P(t, k.t, k.d)));
}
const jetLerp = (a, b, e) => ({
  c: [lerp(a.c[0], b.c[0], e), lerp(a.c[1], b.c[1], e)],
  s: Math.exp(lerp(Math.log(a.s), Math.log(b.s), e)),
  f: [lerp(a.f[0], b.f[0], e), lerp(a.f[1], b.f[1], e)],
  r: lerp(a.r, b.r, e),
});
let jetCam = jetKeys[0];
const jetToScreen = ([x, y]) => {
  const { c, s, f, r } = jetCam;
  const a = (r * Math.PI) / 180, dx = (x - c[0]) * s, dy = (y - c[1]) * s;
  return [f[0] + dx * Math.cos(a) - dy * Math.sin(a), f[1] + dx * Math.sin(a) + dy * Math.cos(a)];
};

function updateJet(t) {
  let cam = camAt(jetKeys, t, jetLerp);
  // gentle life: slow push-in, and the flight drift in the "libre" scene
  const drift = t < S.eu[0] ? 1 + 0.012 * (t % 4) : 1;
  cam = { ...cam, s: cam.s * drift };
  if (t >= S.lib[0] && t < S.exp[0]) cam.f = [cam.f[0] + (t - S.lib[0]) * 22, cam.f[1] - (t - S.lib[0]) * 6];
  if (t >= S.out[0]) cam.s *= 1 + 0.02 * (t - S.out[0]);
  jetCam = cam;
  const { c, s, f, r } = cam;
  JG.setAttribute('transform', `translate(${f[0]} ${f[1]}) rotate(${r}) scale(${s}) translate(${-c[0]} ${-c[1]})`);
  JG.style.strokeWidth = (1.7 / s).toFixed(4);

  // visibility per scene
  let op = 0, t0 = 0.1, stagger = 0.12, dur = 0.9;
  if (t < S.eu[0]) { op = 1 - P(t, S.eu[0] - 0.35, 0.35); }
  else if (t >= S.lib[0] && t < S.exp[0]) { op = P(t, S.lib[0], 0.3) * (1 - P(t, S.exp[0] - 0.3, 0.3)); t0 = S.lib[0]; stagger = 0.04; dur = 0.5; }
  else if (t >= S.out[0] && t < S.end[0] + 0.5) { op = P(t, S.out[0], 0.4) * (1 - P(t, S.end[0] - 0.2, 0.5)) * (t > L.outro.marks.seul - 0.1 ? 0.55 : 0.4); t0 = S.out[0]; stagger = 0.05; dur = 0.8; }
  // exit of first scene: jet flies through camera
  if (t < S.eu[0] && t > S.eu[0] - 0.5) JG.setAttribute('transform', JG.getAttribute('transform').replace(/scale\(([\d.]+)\)/, (m, v) => `scale(${v * (1 + 1.6 * eInCubic(P(t, S.eu[0] - 0.5, 0.5)))})`));
  [...radarArcs, ...spectraPings, ...spectraDots, ...trails].forEach((e) => e.setAttribute('opacity', 0));
  $('#jet').style.opacity = op;
  $('#jet').style.visibility = op > 0.001 ? 'visible' : 'hidden';
  if (op <= 0.001) return;

  for (const j of jetEls) {
    const pr = eOutCubic(P(t, t0 + j.order * stagger, dur));
    j.p.style.strokeDasharray = j.cls.includes('dash') ? '' : '1 1';
    j.p.style.strokeDashoffset = j.cls.includes('dash') ? '' : (1 - pr).toFixed(4);
    if (j.cls.includes('dash')) j.p.style.opacity = 0.5 * pr;
    if (j.cls.includes('solid')) j.p.style.fillOpacity = P(t, t0 + 0.6 + j.order * stagger, 0.6);
  }
  // part highlights
  const hl = (cls, on) => jetEls.filter((j) => j.cls.includes(cls)).forEach((j) => {
    j.p.style.stroke = on > 0.01 ? rgb(mixC([169, 196, 255], C.red, on)) : '';
    if (cls === 'engine' || cls === 'radar') { j.p.style.opacity = 0.5 + 0.5 * on; j.p.style.fill = on > 0.01 ? rgb(C.red, 0.28 * on) : 'none'; j.p.style.strokeDasharray = on > 0.01 ? 'none' : ''; }
  });
  const inWin = (a, b) => P(t, a, 0.4) * (1 - P(t, b, 0.3));
  const engOn = inWin(L.moteur.marks.m88 - 0.2, L.radar.start - 0.35);
  const radOn = inWin(L.radar.marks.rbe2 - 0.2, L.spectra.start - 0.35);
  const spOn = inWin(L.spectra.marks.spectra - 0.2, L.france.start - 0.35);
  hl('engine', engOn); hl('nozzle', engOn); hl('radar', radOn);
  exhaust.setAttribute('opacity', (engOn * (0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 17))).toFixed(3));
  const bp = (t * 1.4) % 1;
  beam.setAttribute('opacity', (radOn * (0.55 + 0.25 * Math.sin(t * 9))).toFixed(3));
  bubble.setAttribute('opacity', (spOn * 0.9).toFixed(3));
  bubble.setAttribute('stroke-dashoffset', (t * 0.8).toFixed(3));
  bubble.setAttribute('rx', 9.6 + spOn * 0.4 * Math.sin(t * 3));
  // dimension lines: intro + "100 %" moments
  const dimOp = inWin(1.6, L.moteur.start - 0.4) + inWin(L.france.start, S.eu[0] - 0.4);
  dims.setAttribute('opacity', dimOp * 0.8);
  const p1 = jetToScreen([7.5, 6.6]), p2 = jetToScreen([16.4, 0]);
  Object.assign(dimTxt[0].style, { left: p1[0] - 40 + 'px', top: p1[1] + 10 + 'px', opacity: dimOp * op, visibility: dimOp > 0.01 ? 'visible' : 'hidden' });
  Object.assign(dimTxt[1].style, { left: p2[0] + 16 + 'px', top: p2[1] - 12 + 'px', opacity: dimOp * op, visibility: dimOp > 0.01 ? 'visible' : 'hidden' });
  // radar pulses + spectra sensor pings are drawn on the overlay
  radarArcs.forEach((a, i) => {
    const ph = ((t * 1.3 + i / radarArcs.length) % 1);
    const [nx, ny] = jetToScreen([14.6 + ph * 7, 0]);
    const h = (0.6 + ph * 2.8) * jetCam.s;
    a.setAttribute('d', `M${nx},${ny - h} Q${nx + h * 0.35},${ny} ${nx},${ny + h}`);
    a.setAttribute('opacity', (radOn * (1 - ph) * op).toFixed(3));
  });
  spectraPings.forEach((c, i) => {
    const [x, y] = jetToScreen(JET.spectra[i]);
    const ph = ((t * 0.9 + i * 0.23) % 1);
    c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 6 + ph * 40);
    c.setAttribute('opacity', (spOn * (1 - ph) * op).toFixed(3));
    spectraDots[i].setAttribute('cx', x); spectraDots[i].setAttribute('cy', y);
    spectraDots[i].setAttribute('opacity', (spOn * op).toFixed(3));
  });
  // contrails in the flight scene
  const trailOp = t >= S.lib[0] && t < S.exp[0] ? op * P(t, S.lib[0] + 0.3, 0.6) : 0;
  trails.forEach((tr, i) => {
    const y = i ? 5.45 : -5.45;
    const a = jetToScreen([1.2, y]), b = jetToScreen([-11, y]);
    tr.setAttribute('x1', a[0]); tr.setAttribute('y1', a[1]); tr.setAttribute('x2', b[0]); tr.setAttribute('y2', b[1]);
    const g = trailGrads[i];
    g.setAttribute('x1', a[0]); g.setAttribute('y1', a[1]); g.setAttribute('x2', b[0]); g.setAttribute('y2', b[1]);
    tr.setAttribute('opacity', trailOp);
  });
}
const radarArcs = [0, 1, 2, 3].map(() => mk('path', { fill: 'none', stroke: '#ff3b4e', 'stroke-width': 2.5 }, OV));
const spectraPings = JET.spectra.map(() => mk('circle', { fill: 'none', stroke: '#ff3b4e', 'stroke-width': 2 }, OV));
const spectraDots = JET.spectra.map(() => mk('circle', { r: 6, fill: '#ff3b4e' }, OV));
const trailGrads = [0, 1].map((i) => {
  const g = mk('linearGradient', { id: 'tg' + i, gradientUnits: 'userSpaceOnUse' }, defs);
  g.innerHTML = '<stop offset="0" stop-color="#dfe8ff" stop-opacity=".9"/><stop offset="1" stop-color="#dfe8ff" stop-opacity="0"/>';
  return g;
});
const trails = [0, 1].map((i) => mk('line', { stroke: `url(#tg${i})`, 'stroke-width': 3, 'stroke-linecap': 'round' }, OV));

// ======================================================================
// MAP
// ======================================================================
const K0 = MAP.w / (2 * Math.PI);
const proj = (lon, lat) => [MAP.w / 2 + (K0 * lon * Math.PI) / 180, MAP.ty - K0 * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
const unproj = (x, y) => [((x - MAP.w / 2) / K0) * (180 / Math.PI), (2 * Math.atan(Math.exp((MAP.ty - y) / K0)) - Math.PI / 2) * (180 / Math.PI)];
const landG = $('#land'), hlG = $('#hl');
const countryEl = {};
for (const id in MAP.paths) countryEl[id] = mk('path', { d: MAP.paths[id] }, landG);
const ID = { fr: '250', uk: '826', de: '276', it: '380', es: '724', se: '752', us: '840',
  ae: '784', in: '356', eg: '818', id: '360', qa: '634', gr: '300', hr: '191', rs: '688',
  af: '004', ly: '434', ml: '466', iq: '368', sy: '760' };
const hlEl = {};
for (const k in ID) hlEl[k] = mk('path', { d: MAP.paths[ID[k]], opacity: 0 }, hlG);
hlG.style.filter = 'drop-shadow(0 0 6px rgba(255,255,255,.35))';

const mapKeys = [
  { t: -1, lon: 2, lat: 47, span: 70, fx: 1150, fy: 560, d: 0.1 },
  { t: S.eu[0] - 0.2, lon: 5, lat: 48, span: 62, fx: 1240, fy: 560, d: 1.8 },
  { t: S.gr[0] - 0.1, lon: 14, lat: 60, span: 60, fx: 1300, fy: 560, d: 1.2 },
  { t: L.veto.start - 0.4, lon: -30, lat: 46, span: 170, fx: 1150, fy: 520, d: 1.5 },
  { t: S.lib[0] + 0.5, lon: 2.35, lat: 47.5, span: 30, fx: 960, fy: 560, d: 0.01 },
  { t: S.exp[0] + 0.1, lon: 56, lat: 21.5, span: 185, fx: 1100, fy: 540, d: 1.9 },
  { t: S.com[0] - 0.1, lon: 31, lat: 26, span: 125, fx: 1230, fy: 540, d: 1.3 },
  { t: S.out[0], lon: 10, lat: 40, span: 200, fx: 960, fy: 540, d: 2.0 },
];
const mapLerp = (a, b, e) => ({
  lon: lerp(a.lon, b.lon, e), lat: lerp(a.lat, b.lat, e),
  span: Math.exp(lerp(Math.log(a.span), Math.log(b.span), e)),
  fx: lerp(a.fx, b.fx, e), fy: lerp(a.fy, b.fy, e),
});
let mapCam = { z: 1, c: [0, 0], fx: 960, fy: 540 };
const toScreen = ([x, y]) => [mapCam.fx + (x - mapCam.c[0]) * mapCam.z, mapCam.fy + (y - mapCam.c[1]) * mapCam.z];
const ptS = (k) => toScreen(MAP.pts[k]);

function mapOpacity(t) {
  if (t < S.eu[0]) return 0;
  if (t < S.lib[0]) return P(t, S.eu[0] - 0.1, 0.7);
  if (t < S.exp[0]) return 1 - P(t, S.lib[0], 0.4);
  if (t < S.out[0]) return P(t, S.exp[0] - 0.1, 0.5);
  return 1 - P(t, S.out[0], 0.6);
}

// per-country colour: returns [fillRGB, fillMix, strokeRGB, strokeOpacity]
const win = (t, a, b, fi = 0.4, fo = 0.5) => P(t, a, fi) * (1 - P(t, b, fo));
const EXPORTS = [
  { k: 'ae', name: 'Émirats', n: 80, dx: 22, dy: 34 },
  { k: 'in', name: 'Inde', n: 62, dx: 34, dy: -6 },
  { k: 'eg', name: 'Égypte', n: 54, dx: -30, dy: 46, left: true },
  { k: 'id', name: 'Indonésie', n: 42, dx: 10, dy: 52 },
  { k: 'qa', name: 'Qatar', n: 36, dx: -26, dy: 40, left: true },
  { k: 'gr', name: 'Grèce', n: 24, dx: 30, dy: 20 },
  { k: 'hr', name: 'Croatie', n: 12, dx: -56, dy: 66, left: true },
  { k: 'rs', name: 'Serbie', n: 12, dx: 34, dy: -40 },
];
EXPORTS.forEach((e, i) => { e.t = L.export.start + 0.05 + i * 0.27; cue('blip', e.t + 0.4, 0.55); });
const COMBAT = [
  { k: 'af', name: 'Afghanistan', y: 2007, dx: -30, dy: -46, left: true },
  { k: 'ly', name: 'Libye', y: 2011, dx: 30, dy: -40 },
  { k: 'ml', name: 'Mali', y: 2013, dx: 30, dy: 40 },
  { k: 'iq', name: 'Irak', y: 2014, dx: 34, dy: 36 },
  { k: 'sy', name: 'Syrie', y: 2015, dx: -30, dy: -40, left: true },
];
COMBAT.forEach((c) => { c.t = L.combat.marks[c.k] - 0.05; cue('lock', c.t, 0.7); });
const EU4 = ['uk', 'de', 'it', 'es'];

function countryStyle(k, t) {
  const frBlue = win(t, L.equipe.start + 0.1, 1e9, 0.5, 1);
  const frRed = P(t, L.sortie.marks.france, 0.35);
  const sceneGate = (a, b) => win(t, a, b, 0.01, 0.6);
  switch (k) {
    case 'fr': {
      const col = mixC(C.blue, C.red, frRed);
      const dim = t >= S.gr[0] && t < S.exp[0] ? 0.55 : 1;
      return [col, frBlue * 0.85 * dim, frRed > 0.5 ? C.red : C.blue, frBlue * dim];
    }
    case 'uk': case 'de': case 'it': case 'es': {
      const i = EU4.indexOf(k);
      const on = win(t, L.equipe.start + 0.35 + i * 0.3, S.gr[0], 0.4, 0.6);
      const lit = 0.55 + 0.3 * P(t, L.euro.marks[k], 0.3);
      return [C.blue, on * lit, C.blue, on];
    }
    case 'se': { const on = sceneGate(L.gripen.marks.gripen - 0.4, S.lib[0]); return [C.blue, on * 0.8, C.blue, on]; }
    case 'us': { const on = sceneGate(L.gripen.marks.moteur, S.lib[0]); return [C.ink, on * 0.3, C.ink, on]; }
    default: {
      const ex = EXPORTS.find((e) => e.k === k);
      if (ex) { const on = win(t, ex.t + 0.3, S.com[0] + 0.3, 0.35, 0.6); return [C.red, on * 0.78, C.red, on]; }
      const cb = COMBAT.find((e) => e.k === k);
      if (cb) { const on = win(t, cb.t, S.out[0], 0.3, 0.6); return [C.red, on * 0.35, C.ink, on]; }
    }
  }
  return [C.land, 0, C.land, 0];
}

// network lines between the five partner countries
const NET = [];
const net5 = ['fr', 'uk', 'de', 'it', 'es'];
for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) NET.push({ a: net5[i], b: net5[j], fr: i === 0, el: mk('line', { 'stroke-width': 2, 'stroke-linecap': 'round' }, OV), n: NET.length });
cue('crack', L.sortie.marks.france, 0.9);

// arcs (Paris → clients, Washington → Stockholm)
function arc(o) {
  const p = mk('path', { fill: 'none', stroke: o.color, 'stroke-width': o.w || 2.2, 'stroke-linecap': 'round' }, OV);
  const head = mk('circle', { r: 4.5, fill: o.color }, OV);
  add((t) => {
    const vis = t >= o.tin && t < o.tout + 0.4 && mapOpacity(t) > 0.01;
    p.style.display = head.style.display = vis ? '' : 'none';
    if (!vis) return;
    const a = toScreen(o.from()), b = toScreen(o.to());
    const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const c = [mx, my - dist * (o.bend || 0.28)];
    const f = eInOut(P(t, o.tin, o.dur || 0.6));
    const { d, head: h } = quadPartial(a, c, b, Math.max(f, 0.001));
    const op = (1 - P(t, o.tout, 0.4)) * mapOpacity(t);
    p.setAttribute('d', d); p.setAttribute('opacity', op * (o.op || 0.9));
    head.setAttribute('cx', h[0]); head.setAttribute('cy', h[1]); head.setAttribute('opacity', f < 1 ? op : 0);
  });
}
const DC = proj(-77.04, 38.9), STO = proj(18.07, 59.33), PARIS = proj(2.35, 48.86);
arc({ from: () => DC, to: () => STO, tin: L.gripen.marks.moteur, tout: S.lib[0], color: '#eef2f8', dur: 1.1, bend: 0.32, w: 2.5 });
EXPORTS.forEach((e) => arc({ from: () => PARIS, to: () => MAP.pts[e.k], tin: e.t, tout: S.com[0], color: '#ff3b4e', dur: 0.55, bend: 0.22, op: 0.85 }));
cue('whoosh', L.gripen.marks.moteur, 0.4);

// map labels (HTML), positioned each frame from map coordinates
function mapLabel(html, cls, at, o) {
  const e = el('txt maplabel ' + cls, html);
  const ln = mk('polyline', { fill: 'none', stroke: o.red ? '#ff3b4e' : '#8fb2ff', 'stroke-width': 1.4 }, OV);
  add((t) => {
    const a = eOutCubic(P(t, o.tin, 0.35)), b = P(t, o.tout, 0.3);
    const op = a * (1 - b) * (o.noMap ? 1 : mapOpacity(t));
    e.style.visibility = ln.style.visibility = op > 0.01 ? 'visible' : 'hidden';
    if (op <= 0.01) return;
    const [x, y] = toScreen(typeof at === 'function' ? at() : MAP.pts[at]);
    const ex = x + (o.dx || 0), ey = y + (o.dy || 0);
    e.style.opacity = op; ln.setAttribute('opacity', op * 0.9);
    if (o.left) { e.style.left = ''; e.style.right = (1920 - ex) + 'px'; } else { e.style.right = ''; e.style.left = ex + 'px'; }
    e.style.top = (ey - e.offsetHeight / 2) + 'px';
    e.style.transform = `translate3d(${(1 - a) * (o.left ? 14 : -14)}px,0,0)`;
    if (o.dx || o.dy) ln.setAttribute('points', ptsAttr([[x, y], [ex, ey]])); else ln.setAttribute('points', '');
  });
  return e;
}

// reticle (combat) / pin
function reticle(at, tin, tout, color = '#eef2f8') {
  const g = mk('g', {}, OV);
  const corners = [0, 1, 2, 3].map(() => mk('path', { fill: 'none', stroke: color, 'stroke-width': 2.5 }, g));
  const dot = mk('circle', { r: 4, fill: '#ff3b4e' }, g);
  const ring = mk('circle', { fill: 'none', stroke: '#ff3b4e', 'stroke-width': 2 }, g);
  add((t) => {
    const op = P(t, tin, 0.15) * (1 - P(t, tout, 0.4)) * mapOpacity(t);
    g.style.display = op > 0.01 ? '' : 'none';
    if (op <= 0.01) return;
    const [x, y] = toScreen(typeof at === 'function' ? at() : MAP.pts[at]);
    const a = eOutCubic(P(t, tin, 0.45));
    const r = lerp(90, 26, a), l = 12;
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy], i) => {
      const cx = x + sx * r, cy = y + sy * r;
      corners[i].setAttribute('d', `M${cx},${cy - sy * l} L${cx},${cy} L${cx - sx * l},${cy}`);
    });
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
    const ph = ((t - tin) % 1.1) / 1.1;
    ring.setAttribute('cx', x); ring.setAttribute('cy', y); ring.setAttribute('r', 6 + ph * 30); ring.setAttribute('opacity', 1 - ph);
    g.setAttribute('opacity', op);
  });
}

// padlock (veto)
function padlock(at, tin, tout) {
  const g = mk('g', {}, OV);
  g.innerHTML = `<rect x="-26" y="-6" width="52" height="40" rx="5" fill="#ff3b4e"/><path class="shackle" d="M-15,-6 L-15,-20 A15,15 0 0 1 15,-20 L15,-6" fill="none" stroke="#ff3b4e" stroke-width="7"/><circle cx="0" cy="12" r="5" fill="#060c18"/><rect x="-2.5" y="12" width="5" height="11" fill="#060c18"/>`;
  const shackle = g.querySelector('.shackle');
  cue('lock', tin + 0.32, 1);
  add((t) => {
    const op = P(t, tin, 0.2) * (1 - P(t, tout, 0.3)) * mapOpacity(t);
    g.style.display = op > 0.01 ? '' : 'none';
    if (op <= 0.01) return;
    const [x, y] = toScreen(typeof at === 'function' ? at() : MAP.pts[at]);
    const s = eOutBack(P(t, tin, 0.35));
    const close = eOutCubic(P(t, tin + 0.25, 0.15));
    shackle.setAttribute('transform', `translate(0 ${-10 * (1 - close)})`);
    g.setAttribute('transform', `translate(${x} ${y - 70}) scale(${s})`);
    g.setAttribute('opacity', op);
  });
}

function updateMap(t) {
  const m = camAt(mapKeys, t, mapLerp);
  const z = 1920 / ((m.span * K0 * Math.PI) / 180);
  const c = proj(m.lon, m.lat);
  mapCam = { z, c, fx: m.fx, fy: m.fy, lon: m.lon, lat: m.lat };
  const op = mapOpacity(t);
  $('#map').style.opacity = op;
  $('#map').style.visibility = op > 0.001 ? 'visible' : 'hidden';
  $('#mapcam').setAttribute('transform', `translate(${m.fx} ${m.fy}) scale(${z}) translate(${-c[0]} ${-c[1]})`);
  landG.style.strokeWidth = (0.9 / z).toFixed(4);
  hlG.style.strokeWidth = (2.2 / z).toFixed(4);
  $('#grid').style.transform = `translate3d(${((-c[0] * z * 0.06) % 240).toFixed(1)}px, ${((-c[1] * z * 0.06) % 240).toFixed(1)}px, 0)`;
  if (op > 0.001) {
    for (const k in ID) {
      const [fc, fm, sc, so] = countryStyle(k, t);
      countryEl[ID[k]].style.fill = fm > 0.001 ? rgb(mixC(C.land, fc, fm)) : '';
      hlEl[k].setAttribute('stroke', rgb(sc));
      hlEl[k].setAttribute('opacity', so.toFixed(3));
    }
  }
  // partner network
  NET.forEach((n) => {
    const a = ptS(n.a), b = ptS(n.b);
    const tin = L.equipe.start + 1.0 + n.n * 0.09;
    let f = eOutCubic(P(t, tin, 0.5));
    let o = f * (1 - P(t, S.gr[0] - 0.3, 0.4)) * op;
    if (n.fr) { // links to Paris snap at "la France claque la porte"
      const brk = P(t, L.sortie.marks.france, 0.25);
      o *= 1 - brk; if (brk > 0 && brk < 1) o *= Math.sin(t * 90) > 0 ? 1 : 0.2;
    }
    const pts = partial([a, b], f);
    n.el.setAttribute('x1', pts[0][0]); n.el.setAttribute('y1', pts[0][1]);
    n.el.setAttribute('x2', pts[1][0]); n.el.setAttribute('y2', pts[1][1]);
    n.el.setAttribute('stroke', n.fr ? '#dfe8ff' : '#8fb2ff');
    n.el.setAttribute('stroke-dasharray', n.fr ? '' : '7 6');
    n.el.setAttribute('opacity', (o * 0.8).toFixed(3));
  });
}

// ======================================================================
// SCENE CONTENT
// ======================================================================
const LX = 120; // text column

// --- 01 L'APPAREIL ---
title(['RAFALE'], { x: LX, y: 330, size: 230, tin: L.intro.start + 0.1, tout: L.moteur.start - 0.4, hit: 1 });
sub('Conçu, motorisé et équipé par <b>un seul pays</b>', LX, 590, L.intro.start + 0.6, L.moteur.start - 0.4);
fade(el('txt mono', 'Dassault Aviation · vue de dessus', $('#txt'), { left: LX + 'px', top: '640px', fontSize: '20px', color: '#8fb2ff' }), L.intro.start + 1.0, L.moteur.start - 0.4);

title(['MOTEUR'], { x: LX, y: 360, size: 190, tin: L.moteur.start - 0.2, tout: L.radar.start - 0.4 });
sub('La poussée : deux réacteurs', LX, 580, L.moteur.start + 0.1, L.radar.start - 0.4);
callout({ anchor: () => jetToScreen([-0.1, -0.52]), dx: 250, dy: -250, key: 'Propulsion', lines: [{ text: 'M88 × 2', t: L.moteur.marks.m88 }, { text: 'Safran · France', t: L.moteur.marks.safran }], tin: L.moteur.start + 0.25, tout: L.radar.start - 0.4 });

title(['RADAR'], { x: LX, y: 360, size: 190, tin: L.radar.start - 0.2, tout: L.spectra.start - 0.4 });
sub('Les yeux de l’avion, dans le nez', LX, 580, L.radar.start + 0.1, L.spectra.start - 0.4);
callout({ anchor: () => jetToScreen(JET.radar), dx: -330, dy: -260, key: 'Détection', lines: [{ text: 'RBE2', t: L.radar.marks.rbe2 }, { text: 'Thales · France', t: L.radar.marks.thales }], tin: L.radar.start + 0.2, tout: L.spectra.start - 0.4 });

title(['GUERRE', 'ÉLECTRONIQUE'], { x: LX, y: 285, size: 130, lh: 1.08, tin: L.spectra.start - 0.2, tout: L.france.start - 0.4 });
sub('Détecter, brouiller, leurrer', LX, 580, L.spectra.start + 0.2, L.france.start - 0.4);
callout({ anchor: () => jetToScreen(JET.canardRoot), dx: -230, dy: -300, key: 'Autoprotection', lines: [{ text: 'Spectra', t: L.spectra.marks.spectra }, { text: 'Thales · MBDA', t: L.spectra.marks.thales }], tin: L.spectra.start + 0.3, tout: L.france.start - 0.4 });

title(['<span class="red">100 %</span>', 'FRANÇAIS'], { x: LX, y: 230, size: 160, tin: L.france.start - 0.2, tout: S.eu[0] - 0.45, hit: 0.8 });
[['Cellule', 'Dassault Aviation'], ['Moteur M88', 'Safran'], ['Radar RBE2', 'Thales'], ['Spectra', 'Thales · MBDA']].forEach(([a, b], i) => {
  const tin = L.france.start + 0.05 + i * 0.16;
  fade(el('txt check', `<span class="box"><svg viewBox="0 0 20 20" width="20" height="20"><path d="M4 10.5 L8.5 15 L16 5" fill="none" stroke="#ff3b4e" stroke-width="3"/></svg></span><span>${a}</span><span class="who">— ${b}</span>`, $('#txt'), { left: LX + 'px', top: 600 + i * 52 + 'px' }), tin, S.eu[0] - 0.45, 0, 0.25);
  cue('tick', tin + 0.05, 0.8);
});
tag("01 — L’appareil", LX, 250, 0.4, L.france.start - 0.4);

// --- 02 LA RUPTURE ---
tag('02 — La rupture', LX, 300, S.eu[0] + 0.4, S.gr[0] - 0.3);
title(['À CINQ'], { x: LX, y: 350, size: 210, tin: L.equipe.start + 0.1, tout: L.sortie.start - 0.25 });
sub('Au départ, un chasseur européen commun', LX, 590, L.equipe.start + 0.5, L.sortie.start - 0.25);
const y85 = title(['1985'], { x: LX, y: 340, size: 250, tin: L.sortie.marks.y1985 - 0.05, tout: L.euro.marks.eurofighter - 0.35, hit: 1 });
y85.querySelector('.ln').classList.add('red');
sub('La France <b>quitte</b> le programme', LX, 620, L.sortie.marks.france - 0.1, L.euro.marks.eurofighter - 0.35);
title(['<span class="blue">EUROFIGHTER</span>'], { x: LX, y: 360, size: 150, tin: L.euro.marks.eurofighter - 0.15, tout: L.euro.marks.france - 0.3 });
sub('Royaume-Uni · Allemagne · Italie · Espagne', LX, 560, L.euro.marks.eurofighter + 0.1, L.euro.marks.france - 0.3, { fontSize: '27px' });
title(['EN SOLO'], { x: LX, y: 350, size: 210, tin: L.euro.marks.france - 0.1, tout: S.gr[0] - 0.45, hit: 0.9 });
sub('La France lance le <b>Rafale</b>', LX, 590, L.euro.marks.france + 0.3, S.gr[0] - 0.45);
const euLabel = { uk: 'Royaume-Uni', de: 'Allemagne', it: 'Italie', es: 'Espagne' };
const euOff = { uk: [-10, -40, true], de: [40, -30], it: [40, 30], es: [-20, 50, true] };
EU4.forEach((k) => { mapLabel(euLabel[k], '', k, { tin: L.euro.marks[k], tout: S.gr[0] - 0.4, dx: euOff[k][0], dy: euOff[k][1], left: euOff[k][2] }); cue('blip', L.euro.marks[k], 0.45); });
mapLabel('France', 'red', 'fr', { tin: L.equipe.start + 0.2, tout: L.sortie.marks.france - 0.05, dx: -60, dy: -20, left: true, red: true });
mapLabel('Sortie · 1985', 'red', 'fr', { tin: L.sortie.marks.france + 0.1, tout: L.euro.marks.france - 0.2, dx: -60, dy: -20, left: true, red: true });
mapLabel('Rafale', 'red big', 'fr', { tin: L.euro.marks.france, tout: S.gr[0] - 0.4, dx: -70, dy: 10, left: true, red: true });
mapLabel('Eurofighter', 'big', () => { const p = EU4.map((k) => MAP.pts[k]); return [p.reduce((s, q) => s + q[0], 0) / 4 + 30, p.reduce((s, q) => s + q[1], 0) / 4 - 40]; }, { tin: L.euro.marks.eurofighter, tout: S.gr[0] - 0.4 });

// --- 03 L'INDÉPENDANCE ---
tag("03 — L’indépendance", LX, 300, S.gr[0] + 0.4, L.veto.start - 0.3);
title(['GRIPEN'], { x: LX, y: 350, size: 210, tin: L.gripen.marks.gripen - 0.25, tout: L.veto.start - 0.35 });
sub('Suède · Saab', LX, 590, L.gripen.marks.gripen + 0.1, L.veto.start - 0.35);
mapLabel('Suède', '', 'se', { tin: L.gripen.marks.gripen, tout: L.veto.start - 0.3, dx: 70, dy: 40 });
mapLabel('<span style="color:#8a9abb">Moteur :</span> GE F404 / F414<br><span style="color:#ff3b4e">Origine : États-Unis</span>', 'red', 'se', { tin: L.gripen.marks.americaine - 0.3, tout: L.veto.start - 0.3, dx: 110, dy: 150, red: true });
// veto: text sits over the Atlantic
tag("03 — L’indépendance", 900, 560, L.veto.start + 0.2, S.lib[0] - 0.3);
title(['FEU VERT', 'REQUIS'], { x: 900, y: 610, size: 130, tin: L.veto.marks.feu_vert - 0.25, tout: S.lib[0] - 0.45 });
sub('Chaque export du Gripen dépend<br>de l’accord des <b>États-Unis</b>', 900, 890, L.veto.marks.feu_vert + 0.1, S.lib[0] - 0.45, { fontSize: '25px', whiteSpace: 'normal', lineHeight: '1.35' });
padlock(() => STO, L.veto.marks.feu_vert - 0.1, S.lib[0] - 0.3);
reticle(() => DC, L.veto.marks.washington - 0.1, S.lib[0] - 0.3);
mapLabel('Washington', '', () => DC, { tin: L.veto.marks.washington, tout: S.lib[0] - 0.3, dx: -40, dy: -50, left: true });

// --- 03b AUCUNE PERMISSION (flight) ---
title(['<span class="red">AUCUNE</span>', 'PERMISSION'], { x: LX, y: 250, size: 150, tin: L.libre.marks.rafale - 0.15, tout: S.exp[0] - 0.45, hit: 0.9 });
sub('Le Rafale s’exporte sans veto étranger', LX, 570, L.libre.marks.rafale + 0.3, S.exp[0] - 0.45);
const rows = [
  ['Pays concepteur', 'France', L.libre.start + 0.45],
  ['Moteur et radar', 'Français', L.libre.start + 1.15],
  ['Feu vert étranger requis', 'Non', L.libre.marks.personne - 38 / 70 - 0.05],
];
rows.forEach(([k, v, tin], i) => {
  const e = el('txt readout', '', $('#txt'), { left: LX + 'px', top: 660 + i * 50 + 'px' });
  const dots = '.'.repeat(34 - k.length);
  add((t) => {
    const vis = t >= tin && t < S.exp[0] - 0.25;
    e.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    const full = `> ${k} ${dots} `;
    const n = Math.floor((t - tin) * 70);
    const a = full.slice(0, n), b = v.slice(0, Math.max(0, n - full.length));
    const last = i === rows.length - 1;
    e.innerHTML = a.replace(/(\.+)/, '<span class="dots">$1</span>') + `<span class="${last ? 'ok' : ''}" style="${last ? '' : 'color:#eef2f8;font-weight:700'}">${b}</span>`;
    e.style.opacity = 1 - P(t, S.exp[0] - 0.5, 0.25);
  });
  cue(i === rows.length - 1 ? 'hit2' : 'tick', tin + 38 / 70, i === rows.length - 1 ? 0.8 : 0.6);
});

// --- 04 L'EXPORT ---
tag("04 — L’export", LX, 560, S.exp[0] + 0.3, S.com[0] - 0.3);
title(['8 PAYS'], { x: LX, y: 610, size: 200, tin: L.export.marks.huit - 0.1, tout: S.com[0] - 0.45, hit: 1 });
const counter = el('txt sub', '', $('#txt'), { left: LX + 'px', top: '840px', fontSize: '34px' });
fade(counter, L.export.start + 0.2, S.com[0] - 0.45);
add((t) => {
  const f = eOutCubic(P(t, L.export.start + 0.2, L.export.marks.trois_cents + 0.4 - L.export.start - 0.2));
  counter.innerHTML = `<b style="color:#ff3b4e;font-family:'JetBrains Mono';font-size:40px">${Math.round(322 * f)}</b> avions commandés à l’export`;
});
for (let i = 0; i < 14; i++) cue('tick', L.export.start + 0.25 + i * ((L.export.marks.trois_cents + 0.3 - L.export.start - 0.25) / 14), 0.25);
mapLabel('Paris', 'red', () => PARIS, { tin: S.exp[0] + 0.4, tout: S.com[0] + 0.5, dx: -30, dy: -36, left: true, red: true });
EXPORTS.forEach((e) => mapLabel(`${e.name}<span class="n">${e.n}</span>`, 'red', e.k, { tin: e.t + 0.45, tout: S.com[0] - 0.3, dx: e.dx, dy: e.dy, left: e.left, red: true }));
fade(el('txt mono', 'Commandes fermes annoncées, 2026', $('#txt'), { left: LX + 'px', top: '905px', fontSize: '16px', color: '#6f7fa1' }), L.export.start + 1, S.com[0] - 0.45, 0);

// --- 05 LE COMBAT ---
tag('05 — Le combat', LX, 300, S.com[0] + 0.3, S.out[0] - 0.3);
title(['ÉPROUVÉ', 'AU FEU'], { x: LX, y: 350, size: 150, tin: L.combat.start + 0.1, tout: S.out[0] - 0.45 });
sub('5 théâtres depuis <b>2007</b>', LX, 680, L.combat.marks.combat, S.out[0] - 0.45);
COMBAT.forEach((c) => {
  reticle(c.k, c.t, S.out[0] - 0.3);
  mapLabel(`${c.name}<span class="n">${c.y}</span>`, 'red', c.k, { tin: c.t + 0.15, tout: S.out[0] - 0.3, dx: c.dx, dy: c.dy, left: c.left, red: true });
});

// --- 06 LE BILAN ---
const ARROW = '<svg width="150" height="90" viewBox="0 0 150 90" style="vertical-align:.02em;margin:0 .12em"><path d="M6 45 H128 M96 14 L136 45 L96 76" fill="none" stroke="#ff3b4e" stroke-width="14"/></svg>';
const yr = el('txt title', '', $('#txt'), { left: 0, width: '1920px', textAlign: 'center', top: '160px', fontSize: '200px' });
const yrIn = L.outro.start - 0.1, yrOut = L.outro.marks.seul - 0.35;
fade(yr, yrIn, yrOut, 30);
add((t) => {
  const f = eInOut(P(t, L.outro.marks.quarante - 0.1, 1.1));
  yr.innerHTML = `<span style="color:#8a9abb">1985</span> ${ARROW} ${Math.round(1985 + 41 * f)}`;
});
for (let i = 0; i < 10; i++) cue('tick', L.outro.marks.quarante + i * 0.11, 0.3);
sub('Dans l’<b>Union européenne</b>, aucun autre pays ne sait le faire seul', 0, 420, L.outro.marks.ue - 0.1, yrOut, { width: '1920px', textAlign: 'center', fontSize: '34px' });
title(["L’EXCEPTION <span class=\"red\">FRANÇAISE</span>"], { align: 'center', y: 330, size: 150, tin: L.outro.marks.seul - 0.12, tout: S.end[0] - 0.3, hit: 1.2 });
const tri = el('txt tricolor', '<span></span><span></span><span></span>', $('#txt'), { left: '660px', top: '540px', width: '600px' });
add((t) => {
  const f = eOutExpo(P(t, L.outro.marks.seul + 0.15, 0.7)), o = 1 - P(t, S.end[0] - 0.3, 0.3);
  tri.style.clipPath = `inset(0 ${(1 - f) * 100}% 0 0)`; tri.style.opacity = o;
  tri.style.visibility = f > 0 && o > 0 ? 'visible' : 'hidden';
});
cue('boom', L.outro.marks.seul - 0.1, 1);

// --- END CARD ---
const end = $('#end');
end.innerHTML = `
  <div style="position:absolute;left:0;right:0;top:330px;text-align:center">
    <div class="brand"><i></i>LE DOSSIER</div>
    <div class="mono" style="font-size:30px;letter-spacing:.3em;color:#8a9abb;margin-top:10px">N°01 — Rafale</div>
    <div class="tricolor" style="width:420px;margin:44px auto 0"><span></span><span></span><span></span></div>
    <div style="font-size:20px;color:#6f7fa1;margin-top:80px;font-weight:400;letter-spacing:.02em;line-height:1.7">Sources : Dassault Aviation · Safran · Thales · MBDA · ministère des Armées · commandes fermes annoncées<br>Voix de synthèse : Piper, base SIWIS (CC BY 4.0) · Cartes : Natural Earth</div>
  </div>`;
add((t) => {
  const a = eOutCubic(P(t, S.end[0], 0.7));
  end.style.opacity = a; end.style.visibility = a > 0 ? 'visible' : 'hidden';
  end.style.transform = `scale(${1.04 - 0.04 * a})`;
});
cue('hit', S.end[0] + 0.05, 0.6);

// ---------- HUD ----------
const hudCh = $('#hudChapter'), hudTime = $('#hudTime'), hudCoord = $('#hudCoord'), fill = $('#progress .fill');
CHAPTERS.forEach((c) => { const k = document.createElement('div'); k.className = 'tick'; k.style.left = (c.t / TOTAL) * 100 + '%'; $('#progress').appendChild(k); });
function updateHud(t) {
  const ch = [...CHAPTERS].reverse().find((c) => t >= c.t) || CHAPTERS[0];
  const label = `<span class="r">${ch.n}</span> / 06 &nbsp;${ch.name}`;
  if (hudCh.dataset.l !== label) { hudCh.innerHTML = label; hudCh.dataset.l = label; }
  hudCh.style.opacity = 0.35 + 0.65 * P(t, ch.t + 0.2, 0.4);
  const s = Math.max(0, t);
  hudTime.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}:${String(Math.floor((s % 1) * 30)).padStart(2, '0')}`;
  fill.style.width = (clamp(t / TOTAL) * 100).toFixed(2) + '%';
  if (mapOpacity(t) > 0.5) {
    const [lon, lat] = unproj(mapCam.c[0], mapCam.c[1]);
    hudCoord.textContent = `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} · ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'O'}`;
  } else {
    hudCoord.textContent = `Vue de dessus · éch. ×${(jetCam.s / 58).toFixed(2)}`;
  }
  const intro = eOutCubic(P(t, 0, 0.8)), outro = 1 - P(t, S.end[0], 0.5);
  $('#hud').style.opacity = intro * outro;
  // scrims behind left-column text
  const leftText = (t >= S.eu[0] && t < L.veto.start - 0.2) || (t >= S.exp[0] && t < S.out[0]);
  const closeUp = win(t, L.moteur.start - 0.5, L.france.start - 0.4, 0.5, 0.5);
  $('#scrim').style.opacity = Math.max((leftText ? 1 : 0) * mapOpacity(t), closeUp * 0.9);
  $('#scrimB').style.opacity = (t >= S.exp[0] && t < S.com[0] ? 1 : 0) * mapOpacity(t);
}

// ---------- transitions: scan sweep + flash on hits ----------
const sweep = $('#sweep'), flash = $('#flash');
function updateFx(t) {
  let x = -100;
  for (const tb of TRANSITIONS) { const p = P(t, tb - 0.25, 0.5); if (p > 0 && p < 1) x = lerp(-60, 1980, eInOut(p)); }
  sweep.style.transform = `translate3d(${x}px,0,0)`;
  let f = 0;
  for (const c of CUES) if (c.type === 'hit' || c.type === 'boom') f = Math.max(f, (1 - P(t, c.t, 0.28)) * (t >= c.t ? 0.16 * c.gain : 0));
  flash.style.opacity = f;
}

// ---------- seek ----------
function seek(t) {
  updateJet(t);
  updateMap(t);
  for (const it of items) it.update(t);
  updateHud(t);
  updateFx(t);
}
window.seek = seek;
window.CUES = CUES.sort((a, b) => a.t - b.t);
window.DURATION = TOTAL;
window.ready = document.fonts.ready.then(() => { seek(0); return true; });

// ---------- live playback ----------
const params = new URLSearchParams(location.search);
function fit() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  const st = $('#stage'); st.style.transform = `scale(${s})`;
  st.style.marginRight = `${1920 * s - 1920}px`; st.style.marginBottom = `${1080 * s - 1080}px`;
}
if (!params.has('render')) {
  fit(); addEventListener('resize', fit);
  if (params.has('t')) { window.ready.then(() => seek(+params.get('t'))); return; }
  const audio = new Audio('../out/soundtrack.m4a');
  let t0 = null;
  const loop = (now) => {
    if (t0 === null) t0 = now;
    const t = !audio.paused && audio.currentTime > 0 ? audio.currentTime : (now - t0) / 1000;
    seek(t % TOTAL);
    requestAnimationFrame(loop);
  };
  window.ready.then(() => {
    document.body.addEventListener('click', () => { audio.currentTime = 0; t0 = null; audio.play().catch(() => {}); });
    requestAnimationFrame(loop);
  });
}
})();
