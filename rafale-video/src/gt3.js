/* LE DOSSIER — N°05 PORSCHE 911 GT3 RS, documentary style.
 * Real photographs (Wikimedia Commons, free licences, see gt3/CREDITS.md), one big condensed title per idea
 * (key word in red), red name cards, counters and lap timers.
 * Voice: gt3/narration.json (Kyutai TTS, one take), same music grid as N°01-N°04. Every shot keeps moving (re-cut every 2 beats).
 */
(() => {
'use strict';
const BT = TL.beat, PH = TL.phase, FINAL = TL.finalHit, TOTAL = FINAL + 0.45;
const L = TL.lines;
const M = (id, k) => L[id].marks[k];
const $ = (s) => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const P = (t, a, d) => clamp((t - a) / d);
const eOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
const eOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const B = (i) => PH + BT * i;
// cut points: the eighth-note of the grid closest to (just before) a spoken word
const Q = (t) => PH + (BT / 2) * Math.round((t - PH - 0.04) / (BT / 2));
const params = new URLSearchParams(location.search);
const IMG = params.get('img') || '../gt3/img/';

const el = (cls, html = '', parent = $('#txt'), style = {}) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; Object.assign(e.style, style); parent.appendChild(e); return e; };
const items = [];
const add = (f) => items.push(f);
const imgs = [];
// photo credits (shown small, bottom-left, while the photo is on screen) — filled from gt3/credits.js
const CREDIT = window.CREDITS || {};

// ---------------------------------------------------------------- shots (background layer)
const shots = [];
let seed = 3;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function plate(t0, name, o = {}) {
  const wrap = el('plate', '', $('#bg'));
  const im = document.createElement('img'); im.src = IMG + name + '.jpg'; wrap.appendChild(im); imgs.push(im);
  const s = { t0, wrap, kind: 'img', zoom: o.zoom ?? 0.035, dx: o.dx ?? (rnd() - 0.5) * 22, dy: o.dy ?? (rnd() - 0.5) * 14,
    s0: o.s0 ?? 1.0, ox: o.ox ?? 0, oy: o.oy ?? 0, punch: o.punch ?? 0.05, credit: CREDIT[name] || CREDIT[name.replace(/_v$/, '')] };
  if (o.pos) im.style.objectPosition = o.pos;
  shots.push(s); return s;
}
function card(t0, img, name, chip, o = {}) {
  const c = el('card', '', $('#bg'));
  const im = document.createElement('img'); im.src = IMG + img + '.jpg'; c.appendChild(im); imgs.push(im);
  Object.assign(im.style, o.img || { left: '-160px', top: '-60px', width: '1400px', height: '1400px' });
  if (o.cover) Object.assign(im.style, { left: '0', top: '0', width: '1080px', height: '1250px', objectFit: 'cover' });
  el('fade', '', c);
  const n = el('name', name, c);
  const ch = el('chip', chip, c);
  if (o.sub) el('sub2', o.sub, c);
  const s = { t0, wrap: c, kind: 'card', n, ch, im, upd: o.upd, credit: CREDIT[img] };
  shots.push(s); return s;
}
// interview clip: frames out/<proj>_frames/<id>/NNNN.jpg (tools/clipcut.py), 4:5 window on a blurred copy
const FRAMES = params.get('frames') || '../out/gt3_frames/';
function clipShot(id, o = {}) {
  const ln = L[id], c = ln.clip;
  const w = el('clipbg', '', $('#bg'));
  const bg = document.createElement('img'); bg.className = 'blur'; w.appendChild(bg);
  const fg = document.createElement('img'); fg.className = 'fg'; w.appendChild(fg);
  const first = FRAMES + id + '/0001.jpg'; bg.src = fg.src = first; imgs.push(fg);
  const n = Math.round((ln.dur + 1.0) * 30);   // clipcut.py keeps 1 s of picture after the words
  const s = { t0: o.t0 ?? ln.cut, wrap: w, kind: 'clip', id, start: ln.start, n, bg, fg, credit: 'SOURCE : ' + c.source };
  shots.push(s);
  // subtitles (black boxes, key words in red)
  const sub = el('csub', '', $('#txt'));
  add((t) => {
    const on = t >= s.t0 && t < ln.end + 0.25 && (s === curShot);
    sub.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    const u = t - ln.start;
    const ch = c.subs.filter((x) => u >= x[0] - 0.02).pop() || c.subs[0];
    if (sub.dataset.k !== ch[1]) { sub.dataset.k = ch[1]; sub.innerHTML = '<span>' + ch[1] + '</span>'; }
  });
  return s;
}
let curShot = null;
function docShot(t0, html, o = {}) {
  const bgd = el('docbg', '', $('#bg'));
  const d = el('doc', html, bgd);
  const dim = el('', '', bgd, { position: 'absolute', inset: '0', background: 'rgba(0,0,0,.42)' });
  const s = { t0, wrap: bgd, kind: 'doc', d, upd: o.upd };
  shots.push(s); return s;
}
function endShot(t0) {
  const e = el('endcard', '<div><div class="b"><i></i>LE DOSSIER</div><div class="s">N°05 <span>·</span> PORSCHE 911 GT3 RS</div></div>', $('#bg'));
  const s = { t0, wrap: e, kind: 'end' }; shots.push(s); return s;
}

// ---------------------------------------------------------------- overlays
// title: lines [{ text, at, cls, size }], centred block; shown from t0 to t1
function title(t0, t1, lines, o = {}) {
  const box = el('title' + (o.cls ? ' ' + o.cls : ''), '', $('#txt'));
  const ls = lines.map((l) => { const e = el('ln ' + (l.cls || ''), l.text, box); e.style.fontSize = (l.size || 250) + 'px'; return { ...l, e }; });
  const cy = o.y ?? 1160;
  add((t) => {
    const vis = t >= t0 && t < t1;
    box.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    for (const l of ls) {
      const at = l.at ?? t0;
      const on = t >= at;
      l.e.style.visibility = on ? 'inherit' : 'hidden';
      const a = eOutExpo(P(t, at, 0.11));
      l.e.style.opacity = P(t, at, 0.03);
      l.e.style.transform = `scale(${lerp(1.32, 1, a).toFixed(4)})`;
    }
    box.style.top = (cy - box.offsetHeight / 2) + 'px';
  });
  return box;
}
function fitTitles() {  // shrink any line wider than the safe width
  document.querySelectorAll('.title .ln').forEach((e) => {
    let fs = parseFloat(e.style.fontSize);
    e.style.display = 'inline-block';
    while (e.offsetWidth > 960 && fs > 60) { fs -= 4; e.style.fontSize = fs + 'px'; }
    e.style.display = 'block';
  });
}
function counter(t0, t1, o) {
  const c = el('counter', `<div class="kick"></div><div class="num"></div><div class="lab"></div><div class="sub"></div>`, $('#txt'));
  const [k, n, lab, sub] = c.children;
  add((t) => {
    const vis = t >= t0 && t < t1;
    c.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    const st = o.steps.filter((s) => t >= s.at).pop() || o.steps[0];
    k.textContent = st.kick || ' '; lab.textContent = st.lab; sub.innerHTML = st.sub || '';
    const v = Math.round(lerp(st.from, st.to, eOutCubic(P(t, st.at, Math.min(0.35, st.dur || 0.35)))));
    n.textContent = (st.pre || '') + v.toLocaleString('fr-FR').replace(/\s/g, '\u202f') + (st.suf || '');
    const a = eOutExpo(P(t, st.at, 0.12));
    n.style.transform = `scale(${lerp(1.3, 1, a).toFixed(4)})`;
    c.style.top = ((o.y ?? 1160) - c.offsetHeight / 2) + 'px';
  });
}

// ---------------------------------------------------------------- the cut
const C = (id) => L[id].cut;
const W = (id, k, d = 0) => Q(M(id, k) + d);   // cut on the eighth-note just before a word
// lap timer m:ss.mmm, counting up to `to` seconds (same look as the counters)
function chrono(t0, t1, o) {
  const c = el('counter', `<div class="kick"></div><div class="num"></div><div class="lab"></div><div class="sub"></div>`, $('#txt'));
  const [k, n, lab, sub] = c.children;
  k.textContent = o.kick || ' '; lab.textContent = o.lab || ''; sub.innerHTML = o.sub || '';
  add((t) => {
    const vis = t >= t0 && t < t1;
    c.style.visibility = vis ? 'visible' : 'hidden';
    if (!vis) return;
    const v = o.to * eOutCubic(P(t, o.at ?? t0, o.dur ?? 0.6));
    const m = Math.floor(v / 60), sec = v - 60 * m;
    n.textContent = m + ':' + sec.toFixed(3).padStart(6, '0');
    n.style.fontSize = (o.size || 230) + 'px';
    const a = eOutExpo(P(t, o.at ?? t0, 0.12));
    n.style.transform = `scale(${lerp(1.25, 1, a).toFixed(4)})`;
    c.style.top = ((o.y ?? 1160) - c.offsetHeight / 2) + 'px';
  });
}
const NAMECARD = { img: { left: '0px', top: '60px', width: '1080px', height: '1020px', objectFit: 'cover' },
  upd: (s) => { s.n.style.top = '1090px'; s.ch.style.top = '1430px'; } };
// 00 · hook: 525 hp against 1,250, one red card each, from frame 0
card(0, 'black', '525 CH', 'PORSCHE 911 GT3 RS', NAMECARD);
card(W('hook', 'contre', -0.05), 'zr1', '1 250 CH', 'CORVETTE ZR1X', NAMECARD);
// "Et c'est elle qui va le plus vite."
plate(C('gagne'), 'redfront_v', { zoom: 0.07, s0: 1.05, punch: 0.14 });
title(C('gagne'), C('nom'), [{ text: 'ET C’EST ELLE', size: 200 }, { text: 'QUI VA', size: 200 }, { text: 'LE PLUS VITE', size: 260, cls: 'r', at: W('gagne', 'vite', -0.2) }], { cls: 'hook' });
// 01 · the car, no turbo
plate(C('nom'), 'dark_v', { zoom: 0.06, s0: 1.1, punch: 0.12 });
title(C('nom'), W('nom', 'pas', -0.05), [{ text: 'PORSCHE 911', size: 220 }, { text: 'GT3 RS', size: 360, cls: 'r', at: W('nom', 'gt', -0.05) }]);
plate(W('nom', 'pas', -0.05), 'rear_v', { zoom: 0.07, s0: 1.15, punch: 0.1 });
title(W('nom', 'pas', -0.05), W('nom', 'six', -0.1), [{ text: 'PAS DE', size: 220 }, { text: 'TURBO', size: 360, cls: 'r' }]);
plate(W('nom', 'six', -0.1), 'blueside_v', { zoom: 0.07, s0: 1.2, punch: 0.1 });
counter(W('nom', 'six', -0.1), C('air'), { steps: [
  { at: W('nom', 'six', -0.1), from: 0, to: 6, dur: 0.25, kick: 'MOTEUR À PLAT', lab: 'CYLINDRES' },
  { at: W('nom', 'quatre', -0.1), from: 0, to: 4, dur: 0.25, kick: 'ATMOSPHÉRIQUE', lab: 'LITRES' },
  { at: W('nom', 'neuf', -0.1), from: 0, to: 9000, dur: 0.4, kick: 'JUSQU’À', lab: 'TOURS / MIN' }] });
plate(W('nom', 'neuf', -0.1), 'ssr_v', { zoom: 0.07, s0: 1.15, punch: 0.12 });
// 02 · the air: 860 kg of downforce at 285 km/h
plate(C('air'), 'bluewing_v', { zoom: 0.07, s0: 1.1, punch: 0.12 });
title(C('air'), W('air', 'deux', -0.1), [{ text: 'SON ARME', size: 220 }, { text: 'L’AIR', size: 380, cls: 'r', at: W('air', 'air', -0.05) }]);
plate(W('air', 'deux', -0.1), 'wing', { zoom: 0.07, s0: 1.1, punch: 0.1 });
counter(W('air', 'deux', -0.1), W('air', 'huit', -0.1), { steps: [{ at: W('air', 'deux', -0.1), from: 0, to: 285, dur: 0.35, kick: 'À', lab: 'KM/H', sub: 'SES AILERONS LA PLAQUENT AU SOL' }] });
plate(W('air', 'huit', -0.1), 'rear', { zoom: 0.07, s0: 1.5, oy: 120, punch: 0.12 });
counter(W('air', 'huit', -0.1), C('drs'), { steps: [{ at: W('air', 'huit', -0.1), from: 0, to: 860, dur: 0.35, kick: 'APPUI', lab: 'KILOS', sub: 'SELON PORSCHE' }] });
// 03 · DRS
plate(C('drs'), 'weissach_v', { zoom: 0.07, s0: 1.1, punch: 0.12 });
title(C('drs'), W('drs', 'aileron', -0.1), [{ text: 'D’UN', size: 220 }, { text: 'BOUTON', size: 340, cls: 'r', at: W('drs', 'bouton', -0.05) }]);
plate(W('drs', 'aileron', -0.1), 'redrear_v', { zoom: 0.07, s0: 1.2, punch: 0.1 });
title(W('drs', 'aileron', -0.1), W('drs', 'formule', -0.2), [{ text: 'L’AILERON', size: 250 }, { text: 'S’OUVRE', size: 320, cls: 'r' }]);
plate(W('drs', 'formule', -0.2), 'f1drs', { zoom: 0.07, s0: 1.15, punch: 0.12 });
title(W('drs', 'formule', -0.2), W('drs', 'premiere', -0.15), [{ text: 'COMME EN', size: 220 }, { text: 'F1', size: 420, cls: 'r' }, { text: 'LE « DRS »', size: 90, cls: 'k' }]);
plate(W('drs', 'premiere', -0.15), 'redfront', { zoom: 0.07, s0: 1.4, oy: 60, punch: 0.1 });
title(W('drs', 'premiere', -0.15), C('ring'), [{ text: 'UNE PREMIÈRE', size: 230, cls: 'r' }, { text: 'SUR UNE PORSCHE DE SÉRIE', size: 90, cls: 'k', at: W('drs', 'serie', -0.3) }]);
// 04 · Nürburgring, April 2026
plate(C('ring'), 'aerial', { zoom: 0.06, s0: 1.15, punch: 0.12 });
title(C('ring'), W('ring', 'nurburgring', -0.15), [{ text: 'AVRIL', size: 240 }, { text: '2026', size: 380, cls: 'r', at: W('ring', 'deux', -0.05) }]);
plate(W('ring', 'nurburgring', -0.15), 'fuchs', { zoom: 0.07, s0: 1.15, punch: 0.12 });
title(W('ring', 'nurburgring', -0.15), W('ring', 'enfer', -0.1), [{ text: 'NÜRBURGRING', size: 230, cls: 'r' }, { text: 'BOUCLE NORD · 20,8 KM', size: 80, cls: 'k' }]);
plate(W('ring', 'enfer', -0.1), 'ringlap', { zoom: 0.07, s0: 1.2, punch: 0.1 });
title(W('ring', 'enfer', -0.1), C('chrono'), [{ text: 'L’ENFER', size: 300 }, { text: 'VERT', size: 380, cls: 'r' }]);
// 05 · 6:45.389 with the Manthey kit
plate(C('chrono'), 'ringorange_v', { zoom: 0.07, s0: 1.15, punch: 0.12 });
title(C('chrono'), W('chrono', 'boucle', -0.15), [{ text: 'KIT', size: 220 }, { text: 'MANTHEY', size: 300, cls: 'r', at: W('chrono', 'mantai', -0.05) }]);
plate(W('chrono', 'boucle', -0.15), 'brunnchen', { zoom: 0.07, s0: 1.2, punch: 0.1 });
chrono(W('chrono', 'boucle', -0.15), C('corvette'), { at: W('chrono', 'six', -0.1), to: 405.389, dur: 0.7, kick: 'UN TOUR', lab: 'GT3 RS · KIT MANTHEY', sub: 'JÖRG BERGMEISTER · AVRIL 2026' });
// 06 · ahead of a 1,250 hp Corvette
plate(C('corvette'), 'zr1_v', { zoom: 0.07, s0: 1.15, punch: 0.14 });
title(C('corvette'), C('mustang'), [{ text: 'DEVANT', size: 220 }, { text: 'UNE CORVETTE', size: 220 }, { text: '1 250 CH', size: 340, cls: 'r', at: W('corvette', 'mille', -0.05) }]);
// 07 · the twist: the Mustang, the same day
plate(C('mustang'), 'gtdred_v', { zoom: 0.07, s0: 1.15, punch: 0.12 });
title(C('mustang'), W('mustang', 'mustang', -0.15), [{ text: 'MAIS', size: 220 }, { text: 'LE JOUR MÊME', size: 270, cls: 'r', at: W('mustang', 'jour', -0.05) }]);
plate(W('mustang', 'mustang', -0.15), 'gtd_v', { zoom: 0.07, s0: 1.15, punch: 0.12 });
title(W('mustang', 'mustang', -0.15), W('mustang', 'six', -0.15), [{ text: 'FORD', size: 200 }, { text: 'MUSTANG GTD', size: 270, cls: 'r' }]);
plate(W('mustang', 'six', -0.15), 'gtdblue_v', { zoom: 0.07, s0: 1.2, punch: 0.1 });
chrono(W('mustang', 'six', -0.15), C('fin'), { to: 400.835, dur: 0.7, kick: 'ENCORE MIEUX', lab: 'MUSTANG GTD COMPETITION', sub: 'ANNONCÉ LE MÊME JOUR' });
// 08 · power… or downforce?
plate(C('fin'), 'black_v', { zoom: 0.07, s0: 1.15, punch: 0.14 });
const tApp = W('fin', 'appui', -0.1);
plate(tApp, 'bluewing', { zoom: 0.07, s0: 1.3, punch: 0.14 });
const strobe = ['rear_v', 'zr1_v', 'wing', 'gtd_v', 'fuchs', 'redfront_v', 'f1drs', 'black_v', 'aerial', 'dark_v'];
for (let i = 0, t = tApp + 2 * BT; t < FINAL - 0.05; i++) {
  plate(t, strobe[i % strobe.length], { zoom: 0.05, punch: 0.07 });
  t += t < B(110) ? BT : BT / 2;
}
title(C('fin'), tApp, [{ text: 'ALORS', size: 200 }, { text: 'LA PUISSANCE…', size: 250, cls: 'r', at: W('fin', 'puissance', -0.05) }]);
title(tApp, FINAL, [{ text: 'OU', size: 220 }, { text: 'L’APPUI ?', size: 340, cls: 'r' }]);
const cta = el('cta', '<b>N°06</b> QUI ENSUITE ? DIS-LE EN COMMENTAIRE ↓', $('#txt'));
add((t) => { const v = t >= B(109) && t < FINAL; cta.style.visibility = v ? 'visible' : 'hidden'; cta.style.opacity = P(t, B(109), 0.15); });
endShot(FINAL);
shots.sort((a, b) => a.t0 - b.t0);

// ---------------------------------------------------------------- frame update
const BIG = [...TL.cuts, FINAL];
function seek(t) {
  let cur = null;
  for (const s of shots) if (t >= s.t0) cur = s;
  curShot = cur;
  let wait = null;
  for (const s of shots) {
    const on = s === cur;
    s.wrap.style.visibility = on ? 'visible' : 'hidden';
    if (!on) continue;
    const u = t - s.t0;
    if (s.kind === 'img') {
      // re-cut on the music: every 2 beats after the shot starts, jump between a wide and a tight framing
      const k = Math.floor(u / (2 * BT) + 1e-6), uk = u - k * 2 * BT;
      const tight = k % 2 === 1, jx = tight ? (k % 4 === 1 ? 70 : -70) : 0;
      const sc = s.s0 * (tight ? 1.16 : 1) + Math.max(0.09, s.zoom * 2) * u + (k ? 0.07 : s.punch) * Math.exp(-uk * 16);
      const ddx = (s.dx >= 0 ? 1 : -1) * Math.max(40, Math.abs(s.dx) * 3), ddy = s.dy * 3;
      s.wrap.style.transform = `translate(${(s.ox * (tight ? 1.16 : 1) + jx + ddx * u).toFixed(1)}px, ${(s.oy + ddy * u).toFixed(1)}px) scale(${sc.toFixed(4)})`;
    } else if (s.kind === 'card') {
      const k = Math.floor(u / (2 * BT) + 1e-6), uk = u - k * 2 * BT;   // red cards re-cut on the music too
      s.im.style.transform = `translate(${(k % 2 ? -60 : 40) + 30 * u}px, 0) scale(${((k % 2 ? 1.18 : 1.0) + 0.1 * u + 0.07 * Math.exp(-uk * 16)).toFixed(4)})`;
      s.n.style.letterSpacing = (0.01 * u).toFixed(3) + 'em';
      const a = eOutExpo(P(t, s.t0, 0.11));
      s.n.style.transform = `scale(${lerp(1.3, 1, a).toFixed(4)})`;
      s.ch.style.opacity = P(t, s.t0 + 0.12, 0.1);
      if (s.upd) s.upd(s, t);
    } else if (s.kind === 'clip') {
      const f = Math.min(s.n, Math.max(1, Math.floor((t - s.start) * 30) + 1));
      const src = FRAMES + s.id + '/' + String(f).padStart(4, '0') + '.jpg';
      if (s.fg.getAttribute('src') !== src) { s.fg.src = src; s.bg.src = src; wait = Promise.all([s.fg.decode(), s.bg.decode()]).catch(() => null); }
      const subs = L[s.id].clip.subs, us = t - s.start;
      let ci = 0; subs.forEach((x, i) => { if (us >= x[0] - 0.02) ci = i; });
      const cu = Math.max(0, us - subs[ci][0]);
      const z = [1.0, 1.2, 1.08, 1.3][ci % 4];
      s.fg.style.transform = `translate(${(ci % 2 ? -1 : 1) * 14 * cu}px, 0) scale(${(z + 0.05 * u + 0.06 * Math.exp(-(ci ? cu : u) * 16)).toFixed(4)})`;
    } else if (s.kind === 'doc') {
      if (s.upd) s.upd(s, t);
    } else if (s.kind === 'end') {
      const a = eOutExpo(P(t, s.t0, 0.25));
      s.wrap.firstChild.style.transform = `scale(${(lerp(1.3, 1, a) + 0.12 * u).toFixed(4)})`;
    }
  }
  for (const f of items) f(t);
  let bump = 0;
  if (t >= B(1) && t < FINAL) {
    const i = Math.floor((t - PH) / BT + 1e-6), db = t - B(i);
    bump = ((i - TL.down) % 4 === 0 ? 0.03 : 0.014) * Math.exp(-db * 14);
  }
  $('#world').style.transform = bump ? `scale(${(1 + bump).toFixed(4)})` : '';
  let fl = 0;
  for (const c of BIG) if (t >= c && t < c + 0.3) fl = Math.max(fl, (c === FINAL ? 0.9 : 0.35) * Math.exp(-(t - c) * 12));
  $('#flash').style.opacity = fl.toFixed(3);
  $('#brand').style.visibility = t < FINAL ? 'visible' : 'hidden';
  const cr = cur && cur.credit && t < FINAL ? cur.credit : '';
  const crs = $('#credit span'); if (crs.textContent !== cr) crs.textContent = cr;
  return wait;
}

window.seek = seek;
window.DURATION = TOTAL;
window.ready = Promise.all([document.fonts.ready, ...imgs.map((im) => im.decode().catch(() => null))]).then(() => { fitTitles(); seek(0); return true; });
if (params.has('render')) return;
if (params.has('t')) { window.ready.then(() => seek(+params.get('t'))); return; }
let t0 = null;
const loop = (now) => { if (t0 === null) t0 = now; seek(((now - t0) / 1000) % TOTAL); requestAnimationFrame(loop); };
window.ready.then(() => requestAnimationFrame(loop));
})();
