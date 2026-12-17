/* LE DOSSIER — N°04 LA FRANC-MAÇONNERIE, documentary style.
 * Real photographs (Wikimedia Commons: period postcards in the public domain, recent photos under free licences,
 * see macon/CREDITS.md), one big condensed title per idea (key word in red), red name cards, counters.
 * Voice: macon/narration.json (Kyutai TTS, one take), same music grid as N°01/N°02. Every shot keeps moving (re-cut every 2 beats).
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
const IMG = params.get('img') || '../macon/img/';

const el = (cls, html = '', parent = $('#txt'), style = {}) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; Object.assign(e.style, style); parent.appendChild(e); return e; };
const items = [];
const add = (f) => items.push(f);
const imgs = [];
// photo credits (shown small, bottom-left, while the photo is on screen) — filled from macon/credits.js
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
const FRAMES = params.get('frames') || '../out/macon_frames/';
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
  const e = el('endcard', '<div><div class="b"><i></i>LE DOSSIER</div><div class="s">N°04 <span>·</span> LA FRANC-MAÇONNERIE</div></div>', $('#bg'));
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
const NAMECARD = { img: { left: '140px', top: '40px', width: '800px', height: '1050px', objectFit: 'cover' },
  upd: (s) => { s.n.style.top = '1090px'; s.ch.style.top = '1430px'; } };
// 00 · hook: three famous faces, one red card each, from frame 0
card(0, 'mozart', 'MOZART', 'COMPOSITEUR · 1756-1791', NAMECARD);
card(W('hook', 'washington', -0.1), 'washington', 'WASHINGTON', '1ER PRÉSIDENT DES ÉTATS-UNIS', NAMECARD);
card(W('hook', 'voltaire', -0.1), 'voltaire', 'VOLTAIRE', 'PHILOSOPHE · 1694-1778', NAMECARD);
// "Tous membres de la même société."
plate(C('meme'), 'equerre_v', { zoom: 0.07, s0: 1.0, punch: 0.14 });
title(C('meme'), C('loges'), [{ text: 'TOUS MEMBRES', size: 210 }, { text: 'DE LA MÊME', size: 200 }, { text: 'SOCIÉTÉ', size: 330, cls: 'r', at: W('meme', 'societe', -0.05) }], { cls: 'hook' });
// 01 · medieval builders
plate(C('loges'), 'fouquet', { zoom: 0.06, s0: 1.1, punch: 0.1 });
title(C('loges'), W('loges', 'batisseurs', -0.1), [{ text: 'AU', size: 200 }, { text: 'MOYEN ÂGE', size: 290 }]);
title(W('loges', 'batisseurs', -0.1), W('loges', 'loges', -0.3), [{ text: 'LES BÂTISSEURS', size: 220 }, { text: 'DE CATHÉDRALES', size: 200, cls: 'r' }]);
plate(W('loges', 'loges', -0.3), 'fouquet', { zoom: 0.07, s0: 1.7, ox: 160, oy: -260, punch: 0.1 });
title(W('loges', 'loges', -0.3), W('loges', 'signes', -0.1), [{ text: 'S’ORGANISENT', size: 200 }, { text: 'EN LOGES', size: 300, cls: 'r' }]);
plate(W('loges', 'signes', -0.1), 'initiation', { zoom: 0.07, s0: 1.35, punch: 0.1 });
title(W('loges', 'signes', -0.1), C('londres'), [{ text: 'DES SIGNES', size: 240 }, { text: 'SECRETS', size: 320, cls: 'r' }, { text: 'POUR SE RECONNAÎTRE', size: 90, cls: 'k' }]);
// 02 · London, 1717
plate(C('londres'), 'taverne', { zoom: 0.06, s0: 1.1, punch: 0.12 });
title(C('londres'), W('londres', 'quatre', -0.1), [{ text: '1717', size: 360, cls: 'r' }, { text: 'LONDRES', size: 250 }]);
plate(W('londres', 'quatre', -0.1), 'taverne', { zoom: 0.07, s0: 1.6, ox: -40, oy: 140, punch: 0.08 });
counter(W('londres', 'quatre', -0.1), W('londres', 'franc', -0.2), { steps: [{ at: W('londres', 'quatre', -0.1), from: 0, to: 4, dur: 0.3, kick: 'SELON LA TRADITION', lab: 'LOGES', sub: 'S’UNISSENT DANS UNE TAVERNE' }] });
plate(W('londres', 'franc', -0.2), 'anderson', { zoom: 0.07, s0: 1.15, punch: 0.1 });
title(W('londres', 'franc', -0.2), C('symboles'), [{ text: 'LA FRANC-', size: 230 }, { text: 'MAÇONNERIE', size: 230 }, { text: 'EST NÉE', size: 280, cls: 'r', at: W('londres', 'nee', -0.05) }]);
// 03 · symbols
plate(C('symboles'), 'equerre_v', { zoom: 0.07, s0: 1.25, oy: 40, punch: 0.1 });
title(C('symboles'), W('symboles', 'architecte', -0.5), [{ text: 'L’ÉQUERRE', size: 250, at: W('symboles', 'equerre', -0.05) }, { text: 'LE COMPAS', size: 250, cls: 'r', at: W('symboles', 'compas', -0.05) }]);
plate(W('symboles', 'architecte', -0.5), 'geometre', { zoom: 0.06, s0: 1.15, oy: 60, punch: 0.12 });
title(W('symboles', 'architecte', -0.5), C('pape'), [{ text: 'LE GRAND', size: 200 }, { text: 'ARCHITECTE', size: 270, cls: 'r' }, { text: 'DE L’UNIVERS', size: 200 }], { y: 1350 });
// 04 · the Pope bans it
plate(C('pape'), 'pape', { zoom: 0.06, s0: 1.15, punch: 0.1 });
title(C('pape'), W('pape', 'pape', -0.1), [{ text: 'MAIS DÈS', size: 200 }, { text: '1738', size: 360, cls: 'r' }]);
title(W('pape', 'pape', -0.1), W('pape', 'excom', -0.2), [{ text: 'LE PAPE', size: 260 }, { text: 'L’INTERDIT', size: 280, cls: 'r' }]);
plate(W('pape', 'excom', -0.2), 'bulle', { zoom: 0.07, s0: 1.2, oy: 120, punch: 0.12 });
title(W('pape', 'excom', -0.2), C('voltaire'), [{ text: 'SOUS PEINE', size: 200 }, { text: 'D’EXCOMMU-', size: 250, cls: 'r' }, { text: 'NICATION', size: 250, cls: 'r' }], { y: 1350 });
// 05 · Voltaire, initiated at 83
plate(C('voltaire'), 'voltaire_vieux', { zoom: 0.06, s0: 1.15, punch: 0.1 });
title(C('voltaire'), W('voltaire', 'ans', -0.5), [{ text: 'EN FRANCE', size: 200 }, { text: 'VOLTAIRE', size: 300, cls: 'r', at: W('voltaire', 'voltaire', -0.05) }]);
counter(W('voltaire', 'ans', -0.5), W('voltaire', 'mort', -1.1), { steps: [{ at: W('voltaire', 'ans', -0.5), from: 0, to: 83, dur: 0.35, kick: 'INITIÉ À', lab: 'ANS', sub: 'LOGE DES NEUF SŒURS · PARIS, AVRIL 1778' }] });
plate(W('voltaire', 'mort', -1.1), 'voltaire_vieux', { zoom: 0.07, s0: 1.6, oy: 200, punch: 0.1 });
title(W('voltaire', 'mort', -1.1), C('vichy'), [{ text: 'QUELQUES SEMAINES', size: 180 }, { text: 'AVANT SA MORT', size: 230, cls: 'r', at: W('voltaire', 'mort', -0.4) }]);
// 06 · Vichy (typographic reconstruction of the law and of the published lists, not a facsimile)
const tDis = W('vichy', 'dissout', -0.05), tNoms = W('vichy', 'noms', -0.1);
docShot(C('vichy'), `<h1>JOURNAL OFFICIEL<br>DE L’ÉTAT FRANÇAIS</h1><div class="meta">LOI DU 13 AOÛT 1940</div>
  <div class="row">PORTANT INTERDICTION</div><div class="row">DES ASSOCIATIONS SECRÈTES</div>
  <div class="row" id="vListe" style="margin-top:36px">LISTE DES DIGNITAIRES :</div>
  <div class="row vred" style="width:620px"></div><div class="row vred" style="width:520px"></div><div class="row vred" style="width:580px"></div>
  <div class="stamp" id="stampVichy" style="left:300px;top:560px">DISSOUTE</div>`, {
  upd: (s, t) => {
    const u = t - C('vichy');
    const k = Math.floor(u / (2 * BT) + 1e-6), uk = u - k * 2 * BT, tight = k % 2 === 1;
    const sc = (tight ? 1.22 : 1.0) + 0.06 * u + (k ? 0.07 : 0.1) * Math.exp(-uk * 16);
    const tx = (tight ? (k % 4 === 1 ? -60 : 60) : 0) + 35 * u, ty = tight ? -90 : 0;
    s.d.style.transform = `translate(${tx.toFixed(1)}px, ${ty}px) perspective(1600px) rotateX(${(7 - u * 1.2).toFixed(2)}deg) rotateZ(${(-2.5 + u * 0.7).toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    const st = $('#stampVichy'); const a = P(t, tDis, 0.12);
    st.style.visibility = t >= tDis ? 'visible' : 'hidden';
    st.style.transform = `rotate(-12deg) scale(${lerp(1.8, 1, eOutCubic(a)).toFixed(3)})`; st.style.opacity = a;
    document.querySelectorAll('.vred').forEach((b, i) => { b.style.transform = `scaleX(${eOutCubic(P(t, tNoms + i * 0.1, 0.2)).toFixed(3)})`; });
  } });
title(C('vichy'), W('vichy', 'vichy', -0.1), [{ text: 'EN', size: 200 }, { text: '1940', size: 380, cls: 'r' }], { y: 1450 });
title(W('vichy', 'vichy', -0.1), tNoms, [{ text: 'VICHY', size: 300, cls: 'r' }, { text: 'LA DISSOUT', size: 230, at: tDis }], { y: 1450 });
title(tNoms, C('auj'), [{ text: 'ET PUBLIE', size: 200 }, { text: 'LES NOMS', size: 300, cls: 'r' }, { text: 'AU JOURNAL OFFICIEL', size: 90, cls: 'k', at: W('vichy', 'journal', -0.05) }], { y: 1450 });
// 07 · today
plate(C('auj'), 'godf', { zoom: 0.07, s0: 1.2, punch: 0.12 });
title(C('auj'), W('auj', 'millions', -0.3), [{ text: 'AUJOURD’HUI ?', size: 250 }]);
plate(W('auj', 'millions', -0.3), 'hall', { zoom: 0.07, s0: 1.15, punch: 0.1 });
title(W('auj', 'millions', -0.3), C('fin'), [{ text: 'PLUSIEURS', size: 220 }, { text: 'MILLIONS', size: 330, cls: 'r' }, { text: 'DE MEMBRES DANS LE MONDE', size: 80, cls: 'k', at: W('auj', 'monde', -0.4) }]);
// 08 · secret? "discrète"
plate(C('fin'), 'loge', { zoom: 0.07, s0: 1.2, punch: 0.12 });
const tDisc = W('fin', 'discrete', -0.05);
// finale: eighth-note strobe of the pictures after the last word, brand on the final hit
const strobe = ['temple', 'mozart', 'taverne', 'geometre', 'washington', 'initiation', 'voltaire', 'equerre_v', 'anderson', 'fouquet'];
for (let i = 0, t = tDisc + 2 * BT; t < FINAL - 0.05; i++) {
  plate(t, strobe[i % strobe.length], { zoom: 0.05, punch: 0.07 });
  t += t < B(110) ? BT : BT / 2;
}
plate(tDisc, 'temple', { zoom: 0.07, s0: 1.15, punch: 0.14 });
title(C('fin'), tDisc, [{ text: 'UNE SOCIÉTÉ', size: 220 }, { text: 'SECRÈTE ?', size: 310, cls: 'r', at: W('fin', 'secrete', -0.05) }]);
title(tDisc, FINAL, [{ text: 'EUX DISENT', size: 200 }, { text: 'DISCRÈTE.', size: 320, cls: 'r' }]);
const cta = el('cta', '<b>N°05</b> QUI ENSUITE ? DIS-LE EN COMMENTAIRE ↓', $('#txt'));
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
