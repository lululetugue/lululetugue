/* LE DOSSIER — N°01 RAFALE (v2: black / red / white, cut to the music's beat grid)
 * Every frame is a pure function of time: seek(t) sets the whole stage for second t.
 * The music itself is NOT in the video: TL.beat / TL.phase describe the beat grid of the track the
 * video is meant to be posted with, and every cut, slam and punch below lands on that grid.
 * ?render -> exposes window.seek / window.ready for the frame-by-frame renderer
 */
(() => {
'use strict';
const BT = TL.beat, PH = TL.phase;
const W = 1080, H = 1920;                    // vertical 9:16 stage
const B = (i) => PH + BT * i;                 // time of beat i
const FINAL = TL.finalHit;                    // = B(113)
const TOTAL = FINAL + 0.45;                  // ends on the final hit: the loop restarts on the nose close-up
const $ = (s) => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const el = (cls, html = '', parent = $('#txt'), style = {}) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; Object.assign(e.style, style); parent.appendChild(e); return e; };

// ---------- maths ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const P = (t, a, d) => clamp((t - a) / d);
const eOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const eOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const eInCubic = (t) => t * t * t;
const eInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const eOutBack = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const V = { add: (a, b) => a.map((v, i) => v + b[i]), sub: (a, b) => a.map((v, i) => v - b[i]), mul: (a, s) => a.map((v) => v * s),
  norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); } };
const D2R = Math.PI / 180;
const orbit = (r, az, el, tg = [0, 0, 0]) => [tg[0] + r * Math.cos(el * D2R) * Math.cos(az * D2R), tg[1] + r * Math.sin(el * D2R), tg[2] + r * Math.cos(el * D2R) * Math.sin(az * D2R)];

// ---------- beat helpers ----------
const beatF = (t) => (t - PH) / BT;                      // continuous beat index
const sinceBeat = (t) => { const f = beatF(t); if (f < 0) return 99; return (f - Math.floor(f)) * BT; };
const beatPulse = (t, k = 9) => Math.exp(-sinceBeat(t) * k);
const downPulse = (t) => { const f = beatF(t) - 1; if (f < 0) return 0; return Math.exp(-((f % 4) * BT) * 7); };
// beat punches only while the music plays (it kicks in on the first downbeat)
const live = (t) => t >= B(1) - 0.02 && t < FINAL + 0.05;

// ---------- cuts (all on the grid) ----------
const SC = {
  A1: [0, B(5)], A2: [B(5), B(10)], A3: [B(10), B(15)], A4: [B(15), B(20)], A5: [B(20), B(24)], A5b: [B(24), B(27)], A6: [B(27), B(31)],
  M1: [B(31), B(51)], M2: [B(51), B(65)],
  D1: [B(65), B(69)], D2: [B(69), B(73)], D3: [B(73), B(75)],
  M3: [B(75), B(85)], M4: [B(85), B(97)],
  G1: [B(97), B(101)], G2: [B(101), B(105)], G3: [B(105), B(108)], G4: [B(108), FINAL], END: [FINAL, TOTAL + 1],
};
const CUTS = Object.values(SC).map((s) => s[0]).filter((x) => x > 0);
const BIG_CUTS = [SC.M1[0], SC.D1[0], SC.M3[0], SC.G1[0], FINAL];
const inS = (t, k) => t >= SC[k][0] && t < SC[k][1];
const uS = (t, k) => P(t, SC[k][0], SC[k][1] - SC[k][0]);
const CHAPTERS = [
  { t: 0, name: '01 · L’appareil' }, { t: SC.M1[0], name: '02 · La rupture' }, { t: SC.M2[0], name: '03 · Le veto' },
  { t: SC.D1[0], name: '04 · La liberté' }, { t: SC.M3[0], name: '05 · L’export' }, { t: SC.M4[0], name: '06 · Le combat' }, { t: SC.G1[0], name: '07 · Le bilan' },
];

const items = [];
const add = (update) => items.push({ update });
let ANCH = {};          // screen positions of 3D anchor points, filled by GL each frame

// ======================================================================
// TEXT
// ======================================================================
/* slam: appears exactly on its beat (scale-in punch), pulses on every beat, cuts out */
function slam(html, o) {
  const e = el('t slam', html, $('#txt'), { fontSize: o.size + 'px', top: o.y + 'px' });
  if (o.align === 'center') Object.assign(e.style, { left: 0, width: W + 'px', textAlign: 'center' });
  else if (o.align === 'right') Object.assign(e.style, { right: (W - o.x) + 'px', textAlign: 'right' });
  else e.style.left = o.x + 'px';
  e.style.transformOrigin = o.align === 'center' ? '50% 50%' : o.align === 'right' ? '100% 50%' : '0% 50%';
  add((t) => {
    const vis = t >= o.tin && t < o.tout;
    e.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    if (!e._fit) { // shrink the font until the line fits the safe area (TikTok buttons on the right)
      e._fit = true; let fs = o.size; const maxW = o.maxW ?? (W - (o.x || 0) - 150);
      while (e.offsetWidth > maxW && fs > 40) { fs -= 4; e.style.fontSize = fs + 'px'; }
    }
    const a = eOutCubic(P(t, o.tin, 0.14));
    const out = eInCubic(P(t, o.tout - 0.12, 0.12));
    const s = lerp(o.from ?? 1.45, 1, a) * (1 + 0.035 * beatPulse(t, 12) * (t > o.tin + 0.1 ? 1 : 0));
    const sk = (1 - a) * (o.skew ?? -8);
    e.style.opacity = P(t, o.tin, 0.05) * (1 - out);
    e.style.transform = `translate3d(0,${-out * 40}px,0) scale(${s.toFixed(4)}) skewX(${sk.toFixed(2)}deg)`;
    e.style.filter = a < 0.6 ? `blur(${((1 - a) * 6).toFixed(1)}px)` : '';
  });
  return e;
}
/* chip: mono label in a red (or white) box, typed in fast */
function chip(html, plain, o) {
  const e = el('t chip' + (o.white ? ' w' : ''), '', $('#txt'), { top: o.y + 'px', left: o.x + 'px' });
  e.style.transformOrigin = '0 50%';
  add((t) => {
    const vis = t >= o.tin && t < o.tout;
    e.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    const n = Math.floor(clamp((t - o.tin) * 60, 0, plain.length));
    e.innerHTML = n >= plain.length ? html : plain.slice(0, n) + '<span style="opacity:.5">_</span>';
    const a = eOutExpo(P(t, o.tin, 0.2));
    e.style.transform = `scaleX(${lerp(0.2, 1, a).toFixed(3)})`;
    e.style.opacity = 1 - P(t, o.tout - 0.1, 0.1);
  });
  return e;
}
function small(html, x, y, tin, tout) {
  const e = el('t small', html, $('#txt'), { left: x + 'px', top: y + 'px' });
  add((t) => { const vis = t >= tin && t < tout; e.style.visibility = vis ? 'visible' : 'hidden'; e.style.opacity = P(t, tin, 0.15) * (1 - P(t, tout - 0.1, 0.1)); });
  return e;
}
function bar(x, y, w, tin, tout) {
  const e = el('bar', '', $('#txt'), { left: x + 'px', top: y + 'px', width: w + 'px' });
  add((t) => { const vis = t >= tin && t < tout; e.style.visibility = vis ? 'visible' : 'hidden'; e.style.transform = `scaleX(${eOutExpo(P(t, tin, 0.3)) * (1 - eInCubic(P(t, tout - 0.12, 0.12)))})`; });
}

// ======================================================================
// OVERLAY (screen-space svg): callout lines from 3D anchors, arcs, reticles
// ======================================================================
const OV = $('#ov');
function partial(pts, f) {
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
function callout3d(anchor, o) {
  const g = mk('g', {}, OV);
  const line = mk('polyline', { fill: 'none', stroke: '#fff', 'stroke-width': 2 }, g);
  const ring = mk('circle', { r: 16, fill: 'none', stroke: '#ff1a12', 'stroke-width': 3 }, g);
  const dot = mk('circle', { r: 5, fill: '#fff' }, g);
  const pulse = mk('circle', { r: 16, fill: 'none', stroke: '#ff1a12', 'stroke-width': 2 }, g);
  add((t) => {
    const p = ANCH[anchor];
    const vis = t >= o.tin && t < o.tout && p;
    g.style.display = vis ? '' : 'none';
    if (!vis) return;
    const [ax, ay] = p;
    const a = eOutBack(P(t, o.tin, 0.25));
    ring.setAttribute('cx', ax); ring.setAttribute('cy', ay); ring.setAttribute('r', (16 * a).toFixed(1));
    dot.setAttribute('cx', ax); dot.setAttribute('cy', ay);
    const sb = sinceBeat(t) / BT;
    pulse.setAttribute('cx', ax); pulse.setAttribute('cy', ay); pulse.setAttribute('r', (16 + sb * 40).toFixed(1)); pulse.setAttribute('opacity', ((1 - sb) * 0.9).toFixed(2));
    const [ex, ey] = o.toEl ? [o.toEl.offsetLeft + o.toEl.offsetWidth + 16, o.toEl.offsetTop + o.toEl.offsetHeight / 2] : o.to;
    const f = eOutExpo(P(t, o.tin, 0.3));
    const pts = [[ax, ay], [lerp(ax, ex, 0.55), ey], [ex, ey]];
    line.setAttribute('points', partial(pts, f).map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '));
    g.setAttribute('opacity', (1 - P(t, o.tout - 0.1, 0.1)).toFixed(2));
  });
}

// ======================================================================
// 3D HERO SHOTS — GL hero state for time t
// ======================================================================
function baseHero() {
  return { visible: true, cam: { pos: [20, 3, 20], target: [0, 0, 0], fov: 30, roll: 0, shift: [0, 0] }, jet: { pos: [0, 0, 0], rot: [0, 0, 0] },
    burner: 0.25, xrayEngine: 0, xrayRadar: 0, radarRings: 0, ringPhase: 0, shield: 0, sweep: { pos: [0, 0, 0], intensity: 0 },
    keyDir: [0.5, 0.8, 0.6], rimDir: [-0.7, 0.45, -0.6], keyI: 5.5, rimI: 1.3, flight: 0, chroma: 0, flash: 0, bloom: 0.45, dust: 0.5, backdrop: { opacity: 0 } };
}
function backdropFor(h, op = 0.6, dist = 45, scale = 80) {
  const d = V.norm(V.sub(h.cam.target, h.cam.pos));
  h.backdrop = { pos: V.add(h.cam.target, V.mul(d, dist)), scale, opacity: op };
}
function rimBehind(h, up = 0.5) { up = Math.min(up, 0.25); const d = V.norm(V.sub(h.cam.target, h.cam.pos)); h.rimDir = V.norm([d[0], d[1] + up, d[2]]); }

// shots were designed as 16:9 vertical fov; keep (slightly less) horizontal coverage in 9:16
const portraitFov = (f) => { const hf = 2 * Math.atan(Math.tan(f * D2R / 2) * 16 / 9) * 0.92; return 2 * Math.atan(Math.tan(hf / 2) * H / W) / D2R; };
function heroState(t, noTrail) {
  const h = baseHero();
  if (inS(t, 'A1')) {
    const u = uS(t, 'A1');
    h.cam.target = [5.2, 0.25, 0];
    h.cam.pos = orbit(lerp(8.5, 10.5, eInOut(u)), lerp(28, 52, u), lerp(4, 9, u), h.cam.target);
    h.cam.shift = [0, 330];
    h.jet.rot = [Math.sin(t * 0.9) * 0.05, 0, Math.sin(t * 0.7) * 0.02];
    const on = t >= B(1) ? 1 : 0.4;
    h.keyI = 5.5 * on; h.rimI = 1.3 * on;
    if (t >= B(1)) h.flash = 0.55 * Math.exp(-(t - B(1)) * 10);
    h.sweep = { pos: [lerp(13, -6, P(t, 0, B(1) + 0.3)), 2.2, 3.2], intensity: 16 * (1 - P(t, B(1), 0.6)) };
    rimBehind(h, 0.7);
    backdropFor(h, 0.35 * on);
    h.burner = 0.15;
  } else if (inS(t, 'A2')) {
    const u = uS(t, 'A2');
    h.cam.pos = orbit(lerp(31, 27, u), lerp(62, 104, u), lerp(14, 6, u));
    h.cam.shift = [0, 330];
    h.jet.rot = [Math.sin(t * 1.3) * 0.12, 0, Math.sin(t * 0.9) * 0.04];
    rimBehind(h, 0.6); backdropFor(h, 0.35);
    h.burner = 0.35;
  } else if (inS(t, 'A3')) {
    const u = uS(t, 'A3');
    h.cam.target = [-5.2, 0.25, 0];
    h.cam.pos = orbit(lerp(16, 13.5, eOutCubic(u)), lerp(203, 222, u), lerp(9, 4, u), h.cam.target);
    h.cam.fov = 32; h.cam.shift = [0, 300];
    h.burner = t < B(11) ? 0.12 : 0.55 + 0.45 * Math.min(1, 0.5 + 0.5 * beatPulse(t, 5));
    h.xrayEngine = eOutCubic(P(t, B(12), 0.35));
    h.keyDir = [-0.2, 0.8, 0.7]; rimBehind(h, 0.5);
    h.flash = t >= B(11) ? 0.3 * Math.exp(-(t - B(11)) * 14) : 0;
    h.chroma = t >= B(11) ? 1.2 * Math.exp(-(t - B(11)) * 6) : 0;
    backdropFor(h, 0.25);
  } else if (inS(t, 'A4')) {
    const u = uS(t, 'A4');
    h.cam.target = [6, 0, 0];
    h.cam.pos = orbit(lerp(17, 15, u), lerp(32, 52, u), lerp(10, 6, u), h.cam.target);
    h.cam.fov = 34; h.cam.shift = [0, 330];
    h.xrayRadar = eOutCubic(P(t, B(16), 0.3));
    h.radarRings = P(t, B(16), 0.05);
    h.ringPhase = beatF(t) / 4;
    h.keyDir = [0.6, 0.6, -0.6]; rimBehind(h, 0.5);
    backdropFor(h, 0.2);
  } else if (inS(t, 'A5') || inS(t, 'A5b')) {
    if (inS(t, 'A5')) {
      const u = uS(t, 'A5');
      h.cam.pos = orbit(lerp(32, 29, u), lerp(70, 120, u), 58);
      h.cam.shift = [0, 330];
    } else {
      const u = uS(t, 'A5b');
      h.cam.target = [1, 0, 0];
      h.cam.pos = orbit(lerp(25, 22, u), lerp(-30, -10, u), lerp(16, 10, u), h.cam.target);
      h.cam.shift = [0, 330];
    }
    h.cam.fov = 32;
    h.jet.rot = [Math.sin(t * 1.1) * 0.08, 0, 0];
    h.shield = P(t, B(21), 0.12) * (0.55 + 0.9 * beatPulse(t, 7)) + (t >= B(26) ? 1.2 * Math.exp(-(t - B(26)) * 8) : 0);
    h.shieldWave = (beatF(t) % 1 + 1) % 1;
    rimBehind(h, 0.6); backdropFor(h, 0.25);
  } else if (inS(t, 'A6')) {
    const u = uS(t, 'A6');
    h.cam.target = [0, 0.6, 0];
    h.cam.pos = [0, 1.2, 27];
    h.cam.shift = [0, 420];
    h.jet.pos = [lerp(-4.5, 4.5, u), 0, 0];
    h.jet.rot = [Math.sin(t * 2) * 0.05, 0, 0.03];
    h.burner = 0.85;
    h.keyDir = [0.3, 0.9, 0.5]; h.rimDir = [-0.2, 0.6, -1];
    backdropFor(h, 0.3, 40, 70);
  } else if (t >= SC.D1[0] && t < SC.D3[1]) {
    h.flight = 1; h.burner = 0.8; h.dust = 0;
    const sway = [Math.sin(t * 1.7) * 0.6, Math.sin(t * 1.1) * 0.5, Math.sin(t * 0.8) * 0.8];
    h.jet.pos = sway;
    if (inS(t, 'D1')) {
      const u = uS(t, 'D1');
      h.cam.target = [2, 0.5, 0];
      h.cam.pos = orbit(lerp(26, 22, u), lerp(196, 205, u), lerp(12, 8, u));
      h.cam.shift = [0, 300];
      h.jet.rot = [Math.sin(t * 1.4) * 0.18, 0, 0.04];
    } else if (inS(t, 'D2')) {
      const u = uS(t, 'D2');
      h.cam.target = [0, 0, 0];
      h.cam.pos = orbit(lerp(24, 20, u), lerp(105, 80, u), 6);
      h.cam.shift = [0, 330];
      const roll = eInOut(P(t, B(69), BT * 2)) * Math.PI * 2;   // barrel roll from the downbeat
      h.jet.rot = [roll, 0, 0.05];
    } else {
      const u = uS(t, 'D3');
      h.cam.target = [0, 0, 0];
      h.cam.pos = orbit(lerp(24, 17, u), lerp(-24, -14, u), lerp(-4, -2, u));
      h.cam.shift = [0, 300];
      h.jet.rot = [Math.sin(t * 2) * 0.12, 0, 0];
    }
    h.cam.fov = 34;
    h.cam.roll = Math.sin(t * 0.9) * 0.05;
    rimBehind(h, 0.6); backdropFor(h, 0.15);
  } else if (t >= SC.G1[0] && t < FINAL) {
    h.burner = 1;
    h.cam.fov = 32;
    if (inS(t, 'G1')) {       // vertical climb seen from below
      const u = uS(t, 'G1');
      h.jet.rot = [0, 0, lerp(0.9, 1.25, u)];
      h.jet.pos = [0, lerp(-2, 4, u), 0];
      h.cam.target = h.jet.pos;
      h.cam.pos = V.add(h.cam.target, orbit(26, lerp(110, 70, u), -38));
      h.cam.shift = [0, 300];
      h.cam.roll = lerp(0.3, 0.1, u);
    } else if (inS(t, 'G2')) {
      const u = uS(t, 'G2');
      h.jet.rot = [Math.sin(t * 1.3) * 0.2, 0, 0.15];
      h.cam.pos = orbit(lerp(30, 25, u), lerp(140, 175, u), lerp(20, 12, u));
      h.cam.shift = [0, 330];
    } else if (inS(t, 'G3')) {
      const u = uS(t, 'G3');
      h.jet.rot = [lerp(-0.4, 0.4, u), 0, 0.05];
      h.cam.target = [0, 0.5, 0];
      h.cam.pos = orbit(lerp(19, 23, u), lerp(250, 285, u), lerp(-6, 4, u), h.cam.target);
      h.cam.shift = [0, 380];
    } else {                  // G4: the jet charges the camera and passes it on the final hit
      const u = uS(t, 'G4');
      const k = Math.pow(u, 3);
      h.jet.pos = [lerp(-60, 27.5, k), lerp(0, 2.6, Math.pow(u, 4)), 0];
      h.jet.rot = [Math.sin(t * 2.5) * 0.15, 0, -0.08 * u];
      const sh = 0.15 * k;
      h.cam.pos = [26 + Math.sin(t * 61) * sh, 1.4 + Math.cos(t * 53) * sh, 1.8];
      h.cam.target = [0, 0.6, 0];
      h.cam.fov = lerp(30, 55, k);
      h.cam.shift = [0, 250];
      h.chroma = k * 1.2;
    }
    rimBehind(h, 0.6); backdropFor(h, inS(t, 'G3') ? 0.8 : 0.3);
  } else {
    h.visible = false;
  }
  if (h.visible) {
    if (live(t) && t < BUILD) {   // beat punch: tiny zoom on every beat, chroma kick on downbeats
      h.cam.fov -= 1.6 * beatPulse(t, 10);
      h.chroma += 0.55 * downPulse(t);
      h.bloom += 0.2 * beatPulse(t, 8);
    }
    const bp = buildPulse(t);      // eighth-note strobe of the build-up before the final hit
    h.cam.fov -= 3 * bp; h.chroma += 0.7 * bp; h.flash = Math.max(h.flash, 0.09 * bp);
    for (const c of CUTS) if (t >= c && t < c + 0.2) h.flash = Math.max(h.flash, (BIG_CUTS.includes(c) ? 0.35 : 0.1) * Math.exp(-(t - c) * 22));
    h.chroma += CUTS.reduce((m, c) => (t >= c ? Math.max(m, 1.4 * Math.exp(-(t - c) * 12)) : m), 0);
  }
  // wingtip contrails during the flight and the climb: past poses of the jet in the current shot
  const trailShot = ['D1', 'D2', 'D3', 'G1'].find((k) => inS(t, k));
  if (!noTrail && h.visible && trailShot) {
    const s0 = SC[trailShot][0];
    h.trail = [];
    for (let k = 0; k < 24; k++) { const tk = Math.max(s0, t - k * 0.03); const hk = heroState(tk, true); h.trail.push({ pos: hk.jet.pos, rot: hk.jet.rot, age: t - tk }); }
    h.trailA = trailShot === 'D2' ? 0.9 : 0.5; h.trailSpeed = 70;
  }
  if (h.visible) h.cam.fov = portraitFov(h.cam.fov);
  return h;
}

// ======================================================================
// MAP — tilted Mercator plane, black / grey / red / white
// ======================================================================
const K0 = MAP.w / (2 * Math.PI);
const proj = (lon, lat) => [MAP.w / 2 + (K0 * lon * Math.PI) / 180, MAP.ty - K0 * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];
const landG = $('#land'), hlG = $('#hl');
const countryEl = {};
for (const id in MAP.paths) countryEl[id] = mk('path', { d: MAP.paths[id] }, landG);
const ID = { fr: '250', uk: '826', de: '276', it: '380', es: '724', se: '752', us: '840',
  ae: '784', in: '356', eg: '818', id: '360', qa: '634', gr: '300', hr: '191', rs: '688',
  af: '004', ly: '434', ml: '466', iq: '368', sy: '760' };
const hlEl = {};
for (const k in ID) hlEl[k] = mk('path', { d: MAP.paths[ID[k]], opacity: 0 }, hlG);

// map camera keys: each move starts on a beat
const mapKeys = [  // span = landscape-equivalent width in degrees (the 9:16 frame shows 56 % of it)
  { t: -1, lon: 4, lat: 48, span: 46, tilt: 46, fx: 540, fy: 1330, d: 0.01 },
  { t: B(31), lon: 4, lat: 48, span: 40, tilt: 40, fx: 540, fy: 1330, d: BT * 8 },
  { t: B(42), lon: 6, lat: 47, span: 30, tilt: 50, fx: 540, fy: 1330, d: 0.01 },
  { t: B(42) + 0.01, lon: 5, lat: 47.5, span: 34, tilt: 44, fx: 540, fy: 1330, d: BT * 5 },
  { t: B(47), lon: 0, lat: 46.5, span: 38, tilt: 40, fx: 560, fy: 1330, d: BT * 4 },
  { t: B(51) - 0.01, lon: 16, lat: 61, span: 52, tilt: 36, fx: 540, fy: 1280, d: 0.01 },
  { t: B(51), lon: 17, lat: 61, span: 44, tilt: 34, fx: 540, fy: 1280, d: BT * 7 },
  { t: B(58), lon: -28, lat: 52, span: 215, tilt: 30, fx: 540, fy: 1280, d: BT * 1.2 },
  { t: B(75) - 0.01, lon: 20, lat: 41, span: 72, tilt: 40, fx: 540, fy: 1250, d: 0.01 },
  { t: B(75), lon: 22, lat: 40, span: 64, tilt: 38, fx: 540, fy: 1250, d: BT * 2 },
  { t: B(77), lon: 46, lat: 30, span: 84, tilt: 38, fx: 540, fy: 1250, d: BT * 1.5 },
  { t: B(78.5), lon: 85, lat: 14, span: 110, tilt: 38, fx: 540, fy: 1250, d: BT * 1.5 },
  { t: B(80.5), lon: 70, lat: 20, span: 232, tilt: 36, fx: 540, fy: 1300, d: BT * 2 },
  { t: B(85) - 0.01, lon: 30, lat: 30, span: 150, tilt: 42, fx: 540, fy: 1420, d: 0.01 },
  { t: B(85), lon: 31, lat: 29, span: 138, tilt: 38, fx: 540, fy: 1420, d: BT * 11 },
];
function mapCamAt(t) {
  let i = 0;
  while (i + 1 < mapKeys.length && mapKeys[i + 1].t <= t) i++;
  const k = mapKeys[i], prev = mapKeys[Math.max(0, i - 1)];
  const e = i === 0 ? 1 : (k.d > 1 ? eInOut : eOutExpo)(P(t, k.t, k.d));
  const r = {};
  for (const f of ['lon', 'lat', 'fx', 'fy', 'tilt']) r[f] = lerp(prev[f], k[f], e);
  r.span = Math.exp(lerp(Math.log(prev.span), Math.log(k.span), e));
  return r;
}
let MC = { z: 1, c: [0, 0], fx: W / 2, fy: H / 2, tilt: 0 };
const PERSP = 1500;
// map coords -> screen, optionally lifted h px above the tilted plane
function mapToScreen([x, y], h = 0) {
  const sx = MC.fx + (x - MC.c[0]) * MC.z - W / 2, sy = MC.fy + (y - MC.c[1]) * MC.z - H / 2;
  const th = MC.tilt * D2R;
  const yy = sy * Math.cos(th) - h * Math.sin(th);
  const zz = sy * Math.sin(th) + h * Math.cos(th);
  const s = PERSP / (PERSP - zz);
  return [W / 2 + sx * s, H / 2 + yy * s, s];
}
const planeXY = ([x, y]) => [MC.fx + (x - MC.c[0]) * MC.z, MC.fy + (y - MC.c[1]) * MC.z];
const MP = (k) => MAP.pts[k];
const mapOn = (t) => inS(t, 'M1') || inS(t, 'M2') || inS(t, 'M3') || inS(t, 'M4');

const C = { land: [20, 20, 20], red: [235, 20, 12], white: [255, 255, 255], dark: [90, 6, 4] };
const mixC = (a, b, t) => a.map((v, i) => Math.round(lerp(v, b[i], t)));
const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
const EU4 = ['uk', 'de', 'it', 'es'];
const FR_RED = B(36);
const EXPORTS = [  // west -> east, so the camera can pan with them
  { k: 'hr', name: 'Croatie', n: 12 }, { k: 'rs', name: 'Serbie', n: 12 }, { k: 'gr', name: 'Grèce', n: 24 }, { k: 'eg', name: 'Égypte', n: 54 },
  { k: 'qa', name: 'Qatar', n: 36 }, { k: 'ae', name: 'Émirats', n: 80 }, { k: 'in', name: 'Inde', n: 62 }, { k: 'id', name: 'Indonésie', n: 42 },
];
EXPORTS.forEach((e, i) => { e.t = B(75.5 + i * 0.5); });
const EXP_OFF = { hr: [24, -50], rs: [24, -10], gr: [24, 34], eg: [0, 66, 0, 1], qa: [24, 128], ae: [24, 44], in: [30, -60], id: [-20, -56, 1] };
const COMBAT = [
  { k: 'af', name: 'Afghanistan', y: '2007', b: 88.5, off: [-30, -60, 1] }, { k: 'ly', name: 'Libye', y: '2011', b: 91, off: [-30, -60, 1] },
  { k: 'ml', name: 'Mali', y: '2013', b: 92.5, off: [-40, 50, 1] }, { k: 'iq', name: 'Irak', y: '2014', b: 94, off: [44, 50] },
  { k: 'sy', name: 'Syrie', y: '2015', b: 95.5, off: [-40, -70, 1] },
];
COMBAT.forEach((c) => { c.t = B(c.b); });

function countryStyle(k, t) { // -> [fill rgb, fill amount, stroke rgb, stroke opacity]
  const m1 = inS(t, 'M1'), m2 = inS(t, 'M2'), m3 = inS(t, 'M3'), m4 = inS(t, 'M4');
  if (k === 'fr') {
    if (m1) { const r = P(t, FR_RED, 0.08); return [mixC(C.white, C.red, r), lerp(0.25, 1, r), r > 0.5 ? C.red : C.white, 1]; }
    if (m3 || m4) return [C.red, 1, C.red, 1];
    if (m2) return [C.red, 0.7, C.red, 0.6];
  }
  if (EU4.includes(k) && m1) {
    const on = P(t, B(32 + EU4.indexOf(k) * 0.5), 0.1);
    return [C.white, on * lerp(0.2, 0.6, P(t, B(45), 0.1)), C.white, on];
  }
  if (k === 'se' && m2) return [C.white, 0.42 * P(t, B(51), 0.1), C.white, P(t, B(51), 0.1)];
  if (k === 'us' && m2) { const on = P(t, B(59) + 0.2, 0.2); return [C.white, on * 0.28, C.white, on * 0.8]; }
  if (m3) { const ex = EXPORTS.find((e) => e.k === k); if (ex) { const on = P(t, ex.t, 0.08); return [mixC(C.white, C.red, P(t, ex.t + 0.1, 0.15)), on, C.white, on]; } }
  if (m4) { const cb = COMBAT.find((e) => e.k === k); if (cb) { const on = P(t, cb.t, 0.06); return [C.dark, on, C.red, on]; } }
  return [C.land, 0, C.land, 0];
}

const NET = [];
const net5 = ['fr', 'uk', 'de', 'it', 'es'];
const CAP = { fr: 'paris', uk: 'london', de: 'berlin', it: 'rome', es: 'madrid' };
for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) NET.push({ a: CAP[net5[i]], b: CAP[net5[j]], fr: i === 0, el: mk('line', { 'stroke-width': 2.5, 'stroke-linecap': 'round' }, OV), n: NET.length });

function updateMap(t) {
  const m = mapCamAt(t);
  const z = 1920 / ((m.span * K0 * Math.PI) / 180) * (live(t) ? 1 + 0.018 * beatPulse(t, 9) : 1);
  const c = proj(m.lon, m.lat);
  MC = { z, c, fx: m.fx, fy: m.fy, tilt: m.tilt };
  const on = mapOn(t);
  $('#mapwrap').style.visibility = on ? 'visible' : 'hidden';
  $('#mapfade').style.visibility = on ? 'visible' : 'hidden';
  if (!on) return;
  $('#plane').style.transform = `rotateX(${m.tilt.toFixed(3)}deg)`;
  $('#mapcam').setAttribute('transform', `translate(${m.fx} ${m.fy}) scale(${z}) translate(${-c[0]} ${-c[1]})`);
  landG.style.strokeWidth = (1.1 / z).toFixed(4);
  hlG.style.strokeWidth = (2.6 / z).toFixed(4);
  $('#mgrid').style.transform = `translate3d(${((m.fx - c[0] * z) % 48).toFixed(1)}px, ${((m.fy - c[1] * z) % 48).toFixed(1)}px, 0)`;
  for (const k in ID) {
    const [fc, fm, sc, so] = countryStyle(k, t);
    countryEl[ID[k]].style.fill = fm > 0.001 ? rgb(mixC(C.land, fc, fm)) : '';
    hlEl[k].setAttribute('stroke', rgb(sc));
    hlEl[k].setAttribute('opacity', so.toFixed(3));
  }
}
add((t) => { // partner network: drawn on the beat, France's links snap at FR_RED
  const vis = inS(t, 'M1');
  NET.forEach((n) => {
    if (!vis) { n.el.setAttribute('opacity', 0); return; }
    const a = mapToScreen(MP(n.a)), b = mapToScreen(MP(n.b));
    const f = eOutExpo(P(t, B(33) + n.n * BT / 4, 0.3));
    let o = f * (1 - P(t, B(45), 0.15) * (n.fr ? 1 : 0.5));
    if (n.fr) { const brk = P(t, FR_RED, 0.12); o *= 1 - brk; if (brk > 0 && brk < 1) o *= Math.sin(t * 120) > 0 ? 1 : 0.1; }
    const pts = partial([a, b], f);
    n.el.setAttribute('x1', pts[0][0]); n.el.setAttribute('y1', pts[0][1]);
    n.el.setAttribute('x2', pts[1][0]); n.el.setAttribute('y2', pts[1][1]);
    n.el.setAttribute('stroke', n.fr && t >= FR_RED ? '#ff1a12' : '#ffffff');
    n.el.setAttribute('stroke-dasharray', n.fr ? '' : '8 7');
    n.el.setAttribute('opacity', (o * 0.85).toFixed(3));
  });
});

function mapLabel(html, cls, at, o) {
  const e = el('t maplabel ' + cls, html, $('#txt'));
  add((t) => {
    const vis = t >= o.tin && t < o.tout && mapOn(t);
    e.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    const [x, y] = mapToScreen(typeof at === 'function' ? at(t) : MP(at), o.h || 0);
    const a = eOutBack(P(t, o.tin, 0.22));
    // anchor panned out of the 9:16 frame: fade the label instead of clamping it over other text
    const edge = Math.min(1, Math.max(0, Math.min(x, W - x) / 40));
    e.style.opacity = P(t, o.tin, 0.05) * (1 - P(t, o.tout - 0.1, 0.1)) * edge;
    const dx = o.dx || 0, dy = o.dy || 0;
    const w = e.offsetWidth, hh = e.offsetHeight;
    const lx = o.left ? x + dx - w : o.center ? x - w / 2 : x + dx;
    e.style.left = Math.max(36, Math.min(W - 36 - w, lx)) + 'px';   // never cut by the 9:16 frame
    e.style.top = (y + dy - hh / 2) + 'px';
    e.style.transformOrigin = o.left ? '100% 50%' : o.center ? '50% 50%' : '0 50%';
    e.style.transform = `scale(${a.toFixed(3)})`;
  });
  return e;
}
function pin(at, o) {
  const g = mk('g', {}, OV);
  const d = mk('circle', { r: 7, fill: o.red ? '#ff1a12' : '#fff' }, g);
  const p = mk('circle', { r: 7, fill: 'none', stroke: o.red ? '#ff1a12' : '#fff', 'stroke-width': 2 }, g);
  add((t) => {
    const vis = t >= o.tin && t < o.tout && mapOn(t);
    g.style.display = vis ? '' : 'none';
    if (!vis) return;
    const [x, y] = mapToScreen(MP(at));
    d.setAttribute('cx', x); d.setAttribute('cy', y); d.setAttribute('r', (7 * eOutBack(P(t, o.tin, 0.2))).toFixed(1));
    const sb = sinceBeat(t) / BT;
    p.setAttribute('cx', x); p.setAttribute('cy', y); p.setAttribute('r', (8 + sb * 30).toFixed(1)); p.setAttribute('opacity', ((1 - sb) * 0.9).toFixed(2));
  });
}
function reticle(at, o) {
  const g = mk('g', {}, OV);
  const sq = mk('rect', { fill: 'none', stroke: '#ff1a12', 'stroke-width': 3 }, g);
  const cross = mk('path', { fill: 'none', stroke: '#fff', 'stroke-width': 2 }, g);
  add((t) => {
    const vis = t >= o.tin - 0.12 && t < o.tout && mapOn(t);
    g.style.display = vis ? '' : 'none';
    if (!vis) return;
    const [x, y] = mapToScreen(MP(at));
    const a = eOutCubic(P(t, o.tin - 0.12, 0.12));
    const r = lerp(140, 30, a) + 5 * beatPulse(t, 10);
    sq.setAttribute('x', x - r); sq.setAttribute('y', y - r); sq.setAttribute('width', 2 * r); sq.setAttribute('height', 2 * r);
    sq.setAttribute('transform', `rotate(${((1 - a) * 90).toFixed(1)} ${x} ${y})`);
    sq.setAttribute('opacity', a);
    const q = r + 16;
    cross.setAttribute('d', `M${x - q},${y} h20 M${x + q},${y} h-20 M${x},${y - q} v20 M${x},${y + q} v-20`);
    cross.setAttribute('opacity', a);
  });
}
/* path between two map points, lifted above the tilted plane */
function arcPath(from, to, lift) {
  return (u) => {
    const a = from(), b = to();
    return { p: [lerp(a[0], b[0], u), lerp(a[1], b[1], u)], h: lift * 4 * u * (1 - u) * MC.z };
  };
}
function arc(sample, o) {
  const pth = mk('path', { fill: 'none', stroke: o.color || '#ff1a12', 'stroke-width': o.w || 3, 'stroke-linecap': 'round' }, OV);
  if (o.dash) pth.setAttribute('stroke-dasharray', o.dash);
  add((t) => {
    const vis = t >= o.tin && t < o.tout && mapOn(t);
    pth.style.display = vis ? '' : 'none';
    if (!vis) return;
    const f = (o.ease || eOutCubic)(P(t, o.tin, o.dur));
    const N = 40, pts = [];
    for (let i = 0; i <= N; i++) { const s = sample((i / N) * f); pts.push(mapToScreen(s.p, s.h)); }
    pth.setAttribute('d', 'M' + pts.map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' L'));
    pth.setAttribute('opacity', ((o.op ?? 0.9) * (1 - P(t, o.tout - 0.15, 0.15))).toFixed(2));
  });
}
function padlock(at, o) {
  const g = mk('g', {}, OV);
  mk('rect', { x: -26, y: -8, width: 52, height: 40, rx: 4, fill: '#ff1a12' }, g);
  mk('path', { d: 'M-15,-8 v-12 a15,15 0 0 1 30,0 v12', fill: 'none', stroke: '#ff1a12', 'stroke-width': 7 }, g);
  mk('circle', { cx: 0, cy: 10, r: 5, fill: '#000' }, g);
  add((t) => {
    const vis = t >= o.tin && t < o.tout && mapOn(t);
    g.style.display = vis ? '' : 'none';
    if (!vis) return;
    const [x, y] = mapToScreen(MP(at), 60);
    const a = eOutBack(P(t, o.tin, 0.25));
    g.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - 40).toFixed(1)}) scale(${(a * 1.4 * (1 + 0.06 * beatPulse(t, 10))).toFixed(3)})`);
  });
}

// ---------- mini 3D jets over the map ----------
const MINIS = [];
const miniJet = (o) => MINIS.push(o);
function miniState(t) {
  return MINIS.map((o) => {
    if (!(t >= o.tin && t < o.tout) || !mapOn(t)) return { opacity: 0 };
    const u = (o.ease || eInOut)(P(t, o.tin, o.dur));
    const s = o.path(u), s2 = o.path(Math.min(1, u + 0.01)), s0 = o.path(Math.max(0, u - 0.01));
    const [x, y, k] = mapToScreen(s.p, s.h);
    const a = planeXY(s0.p), b = planeXY(s2.p);
    const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const fade = P(t, o.tin, 0.1) * (1 - P(t, o.tout - 0.15, 0.15));
    return { x, y, heading, scale: (o.scale || 7) * k * (0.3 + 0.7 * fade), tilt: MC.tilt * D2R, bank: Math.sin(t * 2 + o.tin) * 0.25, opacity: fade, burner: 0.8 };
  });
}

// ======================================================================
// SCENE CONTENT (9:16) — text lives in the top half (x 70..930, y 300..1000), the jet / map below,
// nothing under the TikTok buttons (right edge) or the caption (bottom 22 %).
// ======================================================================
const LX = 70;
function kicker(html, x, y, tin, tout) {
  const e = el('t kicker wrap', '<i></i>' + html, $('#txt'), { left: x + 'px', top: y + 'px' });
  add((t) => { const vis = t >= tin && t < tout; e.style.visibility = vis ? 'visible' : 'hidden'; if (!vis) return;
    e.style.opacity = P(t, tin, 0.08) * (1 - P(t, tout - 0.1, 0.1)); e.style.transform = `translateX(${((1 - eOutExpo(P(t, tin, 0.3))) * -40).toFixed(1)}px)`; });
  return e;
}
function smallWrap(html, x, y, tin, tout) { const e = small(html, x, y, tin, tout); e.classList.add('wrap'); return e; }

// --- A: the aircraft (3D) ----------------------------------------------
// hook, readable from the very first frame (before the music's first downbeat)
kicker('Pourquoi la France fait<br>son avion seule ?', LX, 300, 0, B(8));
slam('RAFALE', { x: LX, y: 440, size: 290, tin: B(1), tout: B(8) });
bar(LX + 6, 720, 300, B(1) + 0.05, B(8));
slam('Pensé.', { x: LX, y: 760, size: 120, tin: B(3), tout: B(8) });
slam('Motorisé.', { x: LX, y: 870, size: 120, tin: B(5), tout: B(8) });
slam('Équipé.', { x: LX, y: 980, size: 120, tin: B(7), tout: B(8) });
slam('Par <span class="box">un seul</span><br>pays', { x: LX, y: 380, size: 190, tin: B(8.5), tout: B(10) });

kicker('Le cœur', LX, 300, B(10), B(15));
slam('Moteur ?', { x: LX, y: 370, size: 200, tin: B(11), tout: B(15) });
slam('<span class="box">Safran</span>', { x: LX, y: 580, size: 200, tin: B(13), tout: B(15) });
const cM = chip('M88 ×2 · post-combustion', 'M88 ×2 · POST-COMBUSTION', { x: LX + 8, y: 820, tin: B(13.5), tout: B(15), white: true });
callout3d('nozzle', { toEl: cM, tin: B(13.5), tout: B(15) });

kicker('Les yeux', LX, 300, B(15), B(20));
slam('Radar ?', { x: LX, y: 370, size: 200, tin: B(16), tout: B(20) });
slam('<span class="box">Thales</span>', { x: LX, y: 580, size: 200, tin: B(17), tout: B(20) });
const cR = chip('RBE2 · antenne active', 'RBE2 · ANTENNE ACTIVE', { x: LX + 8, y: 820, tin: B(18), tout: B(20), white: true });
callout3d('radar', { toEl: cR, tin: B(18), tout: B(20) });

kicker('Le bouclier', LX, 300, B(20), B(27));
slam('Brouillage ?', { x: LX, y: 370, size: 170, tin: B(21), tout: B(27) });
slam('<span class="box">Thales</span>', { x: LX, y: 560, size: 180, tin: B(22), tout: B(27) });
chip('Système Spectra', 'SYSTÈME SPECTRA', { x: LX + 8, y: 770, tin: B(23), tout: B(27), white: true });
slam('<span class="box">+ MBDA France</span>', { x: LX, y: 870, size: 100, tin: B(24), tout: B(27) });

slam('Fabriqué', { x: LX, y: 360, size: 210, tin: B(27), tout: B(31) });
slam('<span class="box">en France</span>', { x: LX, y: 570, size: 210, tin: B(28.5), tout: B(31) });

// --- M1: the break -----------------------------------------------------
slam('<span class="r">1985</span>', { x: LX, y: 330, size: 280, tin: B(31), tout: FR_RED });
smallWrap('Projet de chasseur européen à cinq pays', LX + 8, 620, B(32), FR_RED);
net5.forEach((k, i) => pin(CAP[k], { tin: B(32 + i * 0.5), tout: SC.M1[1], red: k === 'fr' }));
const EUN = { uk: 'Royaume-Uni', de: 'Allemagne', it: 'Italie', es: 'Espagne' };
const EUO = { uk: [24, -40], de: [-24, -36, 1], it: [24, 50], es: [-20, 50, 1] };
mapLabel('France', '', 'fr', { tin: B(32), tout: FR_RED, dx: -36, dy: 10, left: true });
EU4.forEach((k, i) => mapLabel(EUN[k], '', k, { tin: B(32.5 + i * 0.5), tout: k === 'uk' ? FR_RED : B(42), dx: EUO[k][0], dy: EUO[k][1], left: !!EUO[k][2] }));
slam('La France<br><span class="box">quitte</span>', { x: LX, y: 330, size: 190, tin: FR_RED, tout: B(42) });
smallWrap('Elle veut un avion plus léger, capable d’apponter, et garder la main sur le projet', LX + 8, 720, FR_RED + 0.15, B(42));
mapLabel('Sortie', 'fill', 'fr', { tin: FR_RED, tout: B(47), dx: -36, dy: 10, left: true });
slam('Ses partenaires', { x: LX, y: 330, size: 130, tin: B(42), tout: B(47) });
slam('<span class="wbox">Eurofighter</span>', { x: LX, y: 470, size: 170, tin: B(44), tout: B(47) });
smallWrap('Royaume-Uni · Allemagne · Italie · Espagne', LX + 8, 680, B(44) + 0.1, B(47));
mapLabel('Paris', 'red', 'paris', { tin: B(47), tout: SC.M1[1], dx: -24, dy: 34, left: true });
const soloPath = arcPath(() => MP('paris'), () => [MP('paris')[0] - 90, MP('paris')[1] + 40], 30);
const soloEase = (u) => eInCubic(u) * 0.6 + u * 0.4;
miniJet({ tin: B(47), dur: BT * 4, tout: SC.M1[1], path: soloPath, scale: 14, ease: soloEase });
arc(soloPath, { tin: B(47), tout: SC.M1[1], dur: BT * 4, color: '#ff1a12', w: 6, ease: soloEase });
slam('La France', { x: LX, y: 330, size: 140, tin: B(47), tout: B(51) });
slam('en <span class="box">solo</span>', { x: LX, y: 470, size: 240, tin: B(49), tout: B(51) });

// --- M2: the veto ------------------------------------------------------
slam('Et la Suède ?', { x: LX, y: 330, size: 140, tin: B(51), tout: B(58) });
slam('<span class="wbox">Gripen</span>', { x: LX, y: 480, size: 210, tin: B(52), tout: B(58) });
slam('Moteur', { x: LX, y: 730, size: 120, tin: B(55.5), tout: B(58) });
slam('<span class="box">américain</span>', { x: LX, y: 850, size: 130, tin: B(56.5), tout: B(58) });
// US flag (simplified, palette-friendly) next to "américain"
const usFlag = el('t flag', '<svg width="150" height="96" viewBox="0 0 150 96">' + Array.from({ length: 7 }, (_, i) => `<rect y="${i * 13.7}" width="150" height="6.9" fill="#fff"/>`).join('') + '<rect width="64" height="48" fill="#ff1a12"/>' + Array.from({ length: 12 }, (_, i) => `<circle cx="${9 + (i % 4) * 15}" cy="${9 + Math.floor(i / 4) * 15}" r="3" fill="#fff"/>`).join('') + '</svg>', $('#txt'), { left: '760px', top: '870px' });
add((t) => { const vis = t >= B(56.5) && t < B(58); usFlag.style.visibility = vis ? 'visible' : 'hidden'; if (vis) usFlag.style.transform = `scale(${eOutBack(P(t, B(56.5), 0.25)).toFixed(3)}) rotate(${(-6 + 3 * beatPulse(t, 10)).toFixed(2)}deg)`; });
// Gripen silhouette (top view, single engine, delta + canards) flying over Sweden
const grip = mk('g', {}, OV);
mk('path', { d: 'M0,-80 L7,-52 L9,-30 L28,-30 L10,-20 L11,4 L62,40 L64,50 L12,44 L10,58 L26,70 L26,76 L4,72 L0,80 L-4,72 L-26,76 L-26,70 L-10,58 L-12,44 L-64,50 L-62,40 L-11,4 L-10,-20 L-28,-30 L-9,-30 L-7,-52 Z', fill: 'rgba(255,255,255,.08)', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round' }, grip);
const gripEng = mk('circle', { cx: 0, cy: 66, r: 9, fill: '#ff1a12' }, grip);
add((t) => {
  const vis = t >= B(52) && t < B(58) && mapOn(t);
  grip.style.display = vis ? '' : 'none';
  if (!vis) return;
  const [x, y] = mapToScreen(MP('stockholm'), 0);
  const a = eOutBack(P(t, B(52), 0.3));
  const drift = (t - B(52)) * 14;
  grip.setAttribute('transform', `translate(${(x - 230 + drift).toFixed(1)} ${(y - 90 - drift * 0.6).toFixed(1)}) rotate(38) scale(${(2.2 * a).toFixed(3)})`);
  gripEng.setAttribute('r', (9 + (t >= B(55.5) ? 6 * beatPulse(t, 8) : 0)).toFixed(1));
  gripEng.setAttribute('opacity', t >= B(55.5) ? 1 : 0);
});
mapLabel('Suède', '', 'stockholm', { tin: B(51), tout: SC.M2[1], dx: 30, dy: 0 });
pin('stockholm', { tin: B(51), tout: SC.M2[1] });
slam('L’exporter ?', { x: LX, y: 330, size: 170, tin: B(58), tout: B(62) });
pin('washington', { tin: B(59), tout: SC.M2[1], red: true });
mapLabel('Washington', 'red', 'washington', { tin: B(59), tout: SC.M2[1], dx: -24, dy: 40, left: true });
const vetoArc = arcPath(() => MP('washington'), () => MP('stockholm'), 260);
arc(vetoArc, { tin: B(60), tout: SC.M2[1], dur: BT * 2, color: '#ffffff', w: 5, dash: '14 10' });
slam('Feu vert', { x: LX, y: 330, size: 170, tin: B(62), tout: SC.M2[1] });
slam('de <span class="box">Washington</span>', { x: LX, y: 500, size: 150, tin: B(62.5), tout: SC.M2[1] });
padlock('stockholm', { tin: B(63), tout: SC.M2[1] });
mapLabel('Veto possible', 'fill', 'stockholm', { tin: B(63) + 0.05, tout: SC.M2[1], dx: -60, dy: -90, h: 60, left: true });

// --- D: freedom (3D flight) ---------------------------------------------
slam('Et le Rafale ?', { x: LX, y: 330, size: 140, tin: B(66), tout: B(69) });
slam('Export', { x: LX, y: 330, size: 140, tin: B(69), tout: B(75) });
slam('sans feu vert', { x: LX, y: 470, size: 160, tin: B(70), tout: B(75) });
slam('<span class="box">américain</span>', { x: LX, y: 640, size: 190, tin: B(71), tout: B(75) });

// --- M3: export --------------------------------------------------------
const counter8 = el('t counter', '', $('#txt'), { left: LX + 'px', top: '330px' });
add((t) => {
  const vis = inS(t, 'M3');
  counter8.style.visibility = vis ? 'visible' : 'hidden';
  if (!vis) return;
  const n = EXPORTS.filter((e) => t >= e.t).length;
  const big = t >= B(81);
  const planes = big ? Math.round(300 * eOutCubic(P(t, B(81), BT * 3))) : 0;
  counter8.innerHTML = big
    ? `<span style="font-size:300px">≈${planes}</span><span class="lab"><b>AVIONS COMMANDÉS</b></span><span class="lab">${n} PAYS CLIENTS</span>`
    : `<span style="font-size:320px">${n}</span><span class="lab"><b>PAYS CLIENTS</b></span>`;
  const lastPop = big ? B(81) : (EXPORTS.filter((e) => t >= e.t).pop() || { t: -9 }).t;
  counter8.style.transformOrigin = '0 50%';
  counter8.style.transform = `scale(${(1 + 0.12 * Math.exp(-(t - lastPop) * 14)).toFixed(3)})`;
});
pin('paris', { tin: SC.M3[0], tout: SC.M3[1], red: true });
EXPORTS.forEach((e) => {
  const path = arcPath(() => MP('paris'), () => MP(e.k), 110);
  arc(path, { tin: e.t - BT, tout: SC.M3[1], dur: BT, color: '#ff1a12', w: 4, op: 0.85, ease: (u) => u });
  miniJet({ tin: e.t - BT, dur: BT * 1.05, tout: e.t + 0.05, path, scale: 9, ease: (u) => u });
  const o = EXP_OFF[e.k];
  mapLabel(`${e.name}<span class="n">${e.n}</span>`, 'fill', e.k, { tin: e.t, tout: SC.M3[1], dx: o[0], dy: o[1], left: !!o[2], center: !!o[3] });
});

// --- M4: combat --------------------------------------------------------
slam('Au <span class="box">combat</span>', { x: LX, y: 330, size: 190, tin: B(85), tout: SC.M4[1] });
chip('Là où Paris décide', 'LÀ OÙ PARIS DÉCIDE', { x: LX + 8, y: 560, tin: B(86.5), tout: SC.M4[1], white: true });
COMBAT.forEach((c) => {
  reticle(c.k, { tin: c.t, tout: SC.M4[1] });
  // the jet in action: a sortie from France to each theatre, landing on its beat
  const path = arcPath(() => MP('paris'), () => MP(c.k), 140);
  miniJet({ tin: c.t - BT * 1.5, dur: BT * 1.5, tout: c.t + 0.08, path, scale: 11, ease: eInOut });
  arc(path, { tin: c.t - BT * 1.5, tout: SC.M4[1], dur: BT * 1.5, color: '#ffffff', w: 3, op: 0.45, dash: '10 8', ease: eInOut });
});
const combatList = el('t', '', $('#txt'), { left: LX + 'px', top: '680px' });
add((t) => {
  const vis = inS(t, 'M4');
  combatList.style.visibility = vis ? 'visible' : 'hidden';
  if (!vis) return;
  combatList.innerHTML = COMBAT.filter((c) => t >= c.t).map((c) => `<div class="small" style="color:#fff;margin-bottom:8px;font-size:46px"><span style="color:#ff1a12">${c.y}</span>&nbsp;&nbsp;${c.name}</div>`).join('');
});

// --- G: the verdict (3D) -----------------------------------------------
slam('<span class="r">40</span> ans', { x: LX, y: 330, size: 280, tin: B(96.75), tout: B(100) });
slam('plus tard', { x: LX, y: 620, size: 130, tin: B(98), tout: B(100) });
slam('Aucun autre', { x: LX, y: 330, size: 150, tin: B(100), tout: B(105) });
slam('chasseur', { x: LX, y: 480, size: 150, tin: B(101), tout: B(105) });
slam('de l’<span class="box">UE</span>', { x: LX, y: 630, size: 150, tin: B(102), tout: B(105) });
slam('fait par un…', { x: LX, y: 800, size: 110, tin: B(103.5), tout: B(105) });
slam('<span class="box">Seul.</span>', { x: LX, y: 330, size: 360, tin: B(105), tout: B(108) });
slam('pays.', { x: LX + 30, y: 700, size: 150, tin: B(105.5), tout: B(108) });
slam('L’indépendance', { x: LX, y: 330, size: 150, tin: B(108), tout: FINAL });
slam('ça se <span class="box">construit.</span>', { x: LX, y: 490, size: 150, tin: B(111), tout: FINAL });
const cta = el('t cta', '<b>N°02</b> : quel avion ?<br>Dis-le en commentaire ↓', $('#txt'), { left: LX + 'px', top: '700px' });
add((t) => { const vis = t >= B(108.5) && t < FINAL; cta.style.visibility = vis ? 'visible' : 'hidden'; if (!vis) return;
  cta.style.opacity = P(t, B(108.5), 0.1); cta.style.transform = `translateY(${((1 - eOutExpo(P(t, B(108.5), 0.3))) * 30).toFixed(1)}px)`; });

// brand stinger on the final hit (black ink on the white flash), then the loop restarts on the nose
const end = $('#end');
end.innerHTML = '<div class="card"><div class="brand"><i></i>LE DOSSIER</div><div class="sub">N°01 <span>/</span> RAFALE</div></div>';
add((t) => {
  const vis = t >= FINAL;
  end.style.visibility = vis ? 'visible' : 'hidden';
  if (!vis) return;
  const k = Math.exp(-(t - FINAL) * 10);
  const s = lerp(1.35, 1, eOutExpo(P(t, FINAL, 0.25)));
  end.firstChild.style.transform = `translate(${(Math.sin(t * 190) * 16 * k).toFixed(1)}px,${(Math.cos(t * 170) * 12 * k).toFixed(1)}px) scale(${s.toFixed(3)})`;
  end.firstChild.style.opacity = 1 - P(t, TOTAL - 0.12, 0.12);
});

// ======================================================================
// HUD + FX
// ======================================================================
const progress = $('#progress');
CHAPTERS.slice(1).forEach((c) => el('tick', '', progress, { left: (c.t / FINAL) * 100 + '%' }));
function updateHud(t) {
  $('#hud').style.visibility = t >= B(1) && t < FINAL ? 'visible' : 'hidden';
  const ch = [...CHAPTERS].reverse().find((c) => t >= c.t);
  $('#hudChapter').textContent = ch ? ch.name : '';
  progress.querySelector('.fill').style.width = (clamp(t / FINAL) * 100).toFixed(2) + '%';
  $('#beatdot').style.opacity = live(t) ? (0.25 + 0.75 * beatPulse(t, 8)).toFixed(2) : 0.3;
}
// build-up: the music thins out into eighth notes from beat 108 to the final hit
const BUILD = B(108);
const buildPulse = (t) => { if (t < BUILD || t >= FINAL) return 0; const f = (t - BUILD) / (BT / 2); return Math.exp(-(f - Math.floor(f)) * (BT / 2) * 16) * lerp(0.2, 1, (t - BUILD) / (FINAL - BUILD)); };
function updateFx(t) {
  let s = 1, sx = 0, sy = 0;
  if (live(t) && t < BUILD) s += 0.012 * beatPulse(t, 10) + 0.02 * downPulse(t);
  s += 0.035 * buildPulse(t);
  for (const c of [...BIG_CUTS, FR_RED, B(38), B(108)]) if (t >= c && t < c + 0.3) { const k = Math.exp(-(t - c) * 14); s += 0.05 * k; sx += Math.sin(t * 190) * 14 * k; sy += Math.cos(t * 170) * 10 * k; }
  $('#world').style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0) scale(${s.toFixed(4)})`;
  // white flashes: soft on map cuts, strongest reserved for the final hit
  let f = 0;
  if (mapOn(t)) for (const c of CUTS) if (t >= c && t < c + 0.25) f = Math.max(f, (BIG_CUTS.includes(c) ? 0.38 : 0.14) * Math.exp(-(t - c) * 16));
  if (inS(t, 'M1') && t >= FR_RED) f = Math.max(f, 0.3 * Math.exp(-(t - FR_RED) * 18));
  if (inS(t, 'M1') && t >= B(42)) f = Math.max(f, 0.18 * Math.exp(-(t - B(42)) * 18));
  if (inS(t, 'M2') && t >= B(58)) f = Math.max(f, 0.18 * Math.exp(-(t - B(58)) * 18));
  if (t >= FINAL) f = Math.max(f, Math.exp(-(t - FINAL) * 9));
  $('#flash').style.opacity = f.toFixed(3);
}

// ======================================================================
// seek
// ======================================================================
const ANCHORS = { nozzle: [-0.3, 0.02, 0.5], radar: [13.75, -0.12, 0] };
// Blender plates: out/hero/f_<frame>.png, rendered from the states this page exports (tools/blender/states.mjs)
const PLATES = '../out/hero', FPS = 30;
const params0 = new URLSearchParams(location.search);
const usePlates = !params0.has('noplates');
async function seek(t) {
  updateMap(t);
  const hero = heroState(t);
  let usePlate = false;
  if (hero.visible && usePlates) usePlate = await window.GL.prepare(Math.round(t * FPS), PLATES);
  ANCH = window.GL.render({ t, hero, minis: miniState(t), anchors: ANCHORS, usePlate }) || {};
  for (const it of items) it.update(t);
  updateHud(t);
  updateFx(t);
}
window.seek = seek;
// per-frame hero state for the Blender plate renderer (tools/blender/states.mjs)
window.heroFor = (t) => { const h = heroState(t); delete h.trail; return h; };
window.SHOT_AT = (t) => Object.keys(SC).find((k) => inS(t, k)) || '';
window.CUES = [];
window.DURATION = TOTAL;
window.BEATS = { beat: BT, phase: PH, cuts: CUTS, final: FINAL };
window.ready = Promise.all([document.fonts.ready, window.GL.ready]).then(() => { seek(0); return true; });

// ---------- live playback (silent: the music is added on TikTok) ----------
const params = new URLSearchParams(location.search);
function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  const st = $('#stage'); st.style.transform = `scale(${s})`;
  st.style.marginRight = `${W * s - W}px`; st.style.marginBottom = `${H * s - H}px`;
}
if (!params.has('render')) {
  fit(); addEventListener('resize', fit);
  if (params.has('t')) { window.ready.then(() => seek(+params.get('t'))); return; }
  let t0 = null;
  const loop = (now) => { if (t0 === null) t0 = now; seek(((now - t0) / 1000) % TOTAL); requestAnimationFrame(loop); };
  window.ready.then(() => requestAnimationFrame(loop));
}
})();
