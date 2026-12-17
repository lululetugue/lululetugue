/* LE DOSSIER — N°03 LE FACTEUR CHEVAL, documentary style.
 * Real photographs (Wikimedia Commons: period postcards in the public domain, recent photos under free licences,
 * see cheval/CREDITS.md), one big condensed title per idea (key word in red), red name cards, counters.
 * Voice: cheval/narration.json, same music grid as N°01/N°02. Every shot keeps moving (re-cut every 2 beats).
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
const IMG = params.get('img') || '../cheval/img/';

const el = (cls, html = '', parent = $('#txt'), style = {}) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; Object.assign(e.style, style); parent.appendChild(e); return e; };
const items = [];
const add = (f) => items.push(f);
const imgs = [];
// photo credits (shown small, bottom-left, while the photo is on screen) — filled from cheval/CREDITS.md
const CREDIT = window.CREDITS || {};

// ---------------------------------------------------------------- shots (background layer)
const shots = [];
let seed = 3;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function plate(t0, name, o = {}) {
  const wrap = el('plate', '', $('#bg'));
  const im = document.createElement('img'); im.src = IMG + name + '.jpg'; wrap.appendChild(im); imgs.push(im);
  const s = { t0, wrap, kind: 'img', zoom: o.zoom ?? 0.035, dx: o.dx ?? (rnd() - 0.5) * 22, dy: o.dy ?? (rnd() - 0.5) * 14,
    s0: o.s0 ?? 1.0, ox: o.ox ?? 0, oy: o.oy ?? 0, punch: o.punch ?? 0.05, credit: CREDIT[name] };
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
const FRAMES = params.get('frames') || '../out/cheval_frames/';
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
  const e = el('endcard', '<div><div class="b"><i></i>LE DOSSIER</div><div class="s">N°03 <span>·</span> LE FACTEUR CHEVAL</div></div>', $('#bg'));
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
// 00 · hook: the stone itself, before the first word
plate(0, 'pierre', { zoom: 0.05, s0: 1.45, ox: -290, oy: -380 });
title(0, C('intro'), [{ text: 'CETTE PIERRE', size: 210, at: -0.2 }, { text: 'A TOUT CHANGÉ', size: 200, cls: 'r', at: -0.2 }], { y: 1250, cls: 'hook' });
// 01 · "Un facteur trébuche sur une pierre."
plate(C('intro'), 'pierre', { zoom: 0.06, s0: 1.9, ox: -380, oy: -560, punch: 0.08 });
title(C('intro'), Q(M('intro', 'pierre')), [{ text: 'AVRIL 1879', cls: 'k', size: 44 }, { text: 'UN FACTEUR', size: 250 }, { text: 'TRÉBUCHE', size: 270, cls: 'r', at: Q(M('intro', 'pierre') - 0.55) }], { y: 1250 });
title(Q(M('intro', 'pierre')), C('ca'), [{ text: 'SUR UNE', size: 220 }, { text: 'PIERRE', size: 330, cls: 'r' }], { y: 1250 });
// "33 ans plus tard, il a construit ça." -> reveal
plate(C('ca'), 'cp_est', { zoom: 0.05 });
title(C('ca'), Q(M('ca', 'ca')), [{ text: '33 ANS', size: 330, cls: 'r' }, { text: 'PLUS TARD', size: 230 }]);
const tReveal = Q(M('ca', 'ca'));
plate(tReveal, 'facade', { zoom: 0.07, s0: 1.05, punch: 0.14 });
title(tReveal + 0.25, C('facteur'), [{ text: 'HAUTERIVES · DRÔME', cls: 'k', size: 40 }], { y: 1500 });
// 02 · who: Ferdinand Cheval, rural postman
card(C('facteur'), 'portrait', 'FERDINAND<br>CHEVAL', 'FACTEUR RURAL · 1836-1924', {
  img: { left: '140px', top: '40px', width: '800px', height: '1050px', objectFit: 'cover' },
  upd: (s) => { s.n.style.top = '1050px'; s.n.style.fontSize = '220px'; s.ch.style.top = '1450px'; } });
plate(Q(M('facteur', 'drome')), 'village', { zoom: 0.06 });
title(Q(M('facteur', 'drome')), Q(M('facteur', 'trente')), [{ text: 'FACTEUR', size: 240 }, { text: 'DANS LA DRÔME', size: 200, cls: 'r' }]);
plate(Q(M('facteur', 'trente')), 'village', { zoom: 0.07, s0: 1.35, ox: 140, punch: 0.08 });
counter(Q(M('facteur', 'trente')), C('poche'), { steps: [{ at: Q(M('facteur', 'trente')), from: 0, to: 30, dur: 0.35, kick: 'PLUS DE', lab: 'KILOMÈTRES', sub: 'À PIED · CHAQUE JOUR' }] });
// 03 · the stone in his pocket, then the wheelbarrow
plate(C('poche'), 'pierre', { zoom: 0.07, s0: 2.3, ox: -250, oy: -500 });
title(C('poche'), Q(M('poche', 'poche') - 0.4), [{ text: 'LA PIERRE', size: 220 }, { text: 'SI BIZARRE', size: 280, cls: 'r', at: Q(M('poche', 'bizarre')) }]);
title(Q(M('poche', 'poche') - 0.4), C('brouette'), [{ text: 'DANS SA', size: 220 }, { text: 'POCHE', size: 330, cls: 'r', at: Q(M('poche', 'poche')) }]);
plate(C('brouette'), 'detail', { zoom: 0.06 });
title(C('brouette'), Q(M('brouette', 'soir')), [{ text: 'PUIS', size: 220 }, { text: 'D’AUTRES', size: 280 }]);
plate(Q(M('brouette', 'soir')), 'brouette', { zoom: 0.06, punch: 0.08 });
title(Q(M('brouette', 'soir')), C('fou'), [{ text: 'LE SOIR', size: 230 }, { text: 'AVEC SA BROUETTE', size: 190, cls: 'r', at: Q(M('brouette', 'brouette')) }]);
// 04 · "un pauvre fou"
plate(C('fou'), 'cp_nord', { zoom: 0.06, s0: 1.2 });
title(C('fou'), Q(M('fou', 'fou') - 0.5), [{ text: 'POUR LES', size: 220 }, { text: 'VOISINS', size: 280 }]);
title(Q(M('fou', 'fou') - 0.5), C('seul'), [{ text: 'UN', size: 200 }, { text: 'PAUVRE FOU', size: 290, cls: 'r' }]);
plate(C('seul'), 'cp_est2', { zoom: 0.06, s0: 1.25, ox: -100 });
title(C('seul'), Q(M('seul', 'ans')), [{ text: 'IL BÂTIT', size: 240 }, { text: 'SEUL', size: 330, cls: 'r', at: Q(M('seul', 'seul')) }]);
counter(Q(M('seul', 'ans')), C('taille'), { steps: [{ at: Q(M('seul', 'ans')), from: 0, to: 33, dur: 0.35, kick: 'PENDANT', lab: 'ANS', sub: 'AVRIL 1879 → 1912' }] });
// 05 · the size
plate(C('taille'), 'j10', { zoom: 0.06 });
counter(C('taille'), C('artistes'), { steps: [
  { at: C('taille'), from: 0, to: 26, dur: 0.35, suf: ' M', kick: 'LE PALAIS IDÉAL', lab: 'DE LONG', sub: '' },
  { at: Q(M('taille', 'douze')), from: 0, to: 12, dur: 0.3, suf: ' M', kick: 'LE PALAIS IDÉAL', lab: 'DE HAUT', sub: 'DES PIERRES RAMASSÉES SUR SA TOURNÉE' }] });
// 06 · artists love it, the ministry hates it
card(C('artistes'), 'detail', 'PICASSO', 'ILS SOUTIENNENT SON ŒUVRE', { cover: true,
  upd: (s, t) => {
    const n = t >= Q(M('artistes', 'breton')) ? 'PICASSO<br><span style="font-size:.7em">ANDRÉ BRETON</span>' : 'PICASSO';
    if (s.n.innerHTML !== n) s.n.innerHTML = n;
    s.n.style.top = (n.includes('<br>') ? 1000 : 1120) + 'px'; s.ch.style.top = (n.includes('<br>') ? 1440 : 1380) + 'px';
  } });
const tHid = Q(M('hideux', 'hideux'));
docShot(C('hideux'), `<h1>RAPPORT<br>SUR LE PALAIS IDÉAL</h1><div class="meta">MINISTÈRE DES AFFAIRES CULTURELLES · 1964</div>
  <div class="row">OBJET : DEMANDE DE CLASSEMENT</div><div class="row">COMMUNE : HAUTERIVES (DRÔME)</div>
  <div class="row" style="margin-top:36px">« LE TOUT EST ABSOLUMENT</div><div class="row">HIDEUX. AFFLIGEANT RAMASSIS</div><div class="row">D’INSANITÉS… »</div>
  <div class="stamp" id="stampHid" style="left:250px;top:600px">AVIS<br>DÉFAVORABLE</div>`, {
  upd: (s, t) => {
    const u = t - C('hideux');
    // re-cut every 2 beats (wide / tight on the quote) and keep it moving
    const k = Math.floor(u / (2 * BT) + 1e-6), uk = u - k * 2 * BT, tight = k % 2 === 1;
    const sc = (tight ? 1.22 : 1.0) + 0.06 * u + (k ? 0.07 : 0.1) * Math.exp(-uk * 16);
    const tx = (tight ? (k % 4 === 1 ? -60 : 60) : 0) + 35 * u, ty = tight ? -90 : 0;
    s.d.style.transform = `translate(${tx.toFixed(1)}px, ${ty}px) perspective(1600px) rotateX(${(7 - u * 1.2).toFixed(2)}deg) rotateZ(${(-2.5 + u * 0.7).toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    const st = $('#stampHid'); const a = P(t, tHid, 0.12);
    st.style.visibility = t >= tHid ? 'visible' : 'hidden';
    st.style.transform = `rotate(-12deg) scale(${lerp(1.8, 1, eOutCubic(a)).toFixed(3)})`; st.style.opacity = a;
  } });
title(C('hideux'), Q(M('hideux', 'rapport')), [{ text: 'MAIS EN', size: 200 }, { text: '1964', size: 380, cls: 'r' }], { y: 1450 });
title(Q(M('hideux', 'rapport')), tHid, [{ text: 'UN RAPPORT', size: 230 }, { text: 'DU MINISTÈRE', size: 200 }], { y: 1450 });
title(tHid, C('malraux'), [{ text: '« ABSOLUMENT', size: 220 }, { text: 'HIDEUX »', size: 330, cls: 'r' }], { y: 1450 });
// 07 · Malraux, monument historique
plate(C('malraux'), 'facade', { zoom: 0.06, s0: 1.3, ox: 120 });
title(C('malraux'), Q(M('malraux', 'classe')), [{ text: 'GRÂCE À', size: 200 }, { text: 'MALRAUX', size: 320, cls: 'r', at: Q(M('malraux', 'malraux')) }]);
plate(Q(M('malraux', 'classe')), 'malraux', { zoom: 0.06, punch: 0.08 });
title(Q(M('malraux', 'classe')), C('tombeau'), [{ text: 'MONUMENT', size: 260 }, { text: 'HISTORIQUE', size: 250, cls: 'r' },
  { text: '1969', size: 200, at: Q(M('malraux', 'annee')) }]);
// 08 · his own tomb
plate(C('tombeau'), 'portrait', { zoom: 0.06, s0: 1.15 });
title(C('tombeau'), Q(M('tombeau', 'huit')), [{ text: 'ET LE', size: 220 }, { text: 'FACTEUR ?', size: 290, cls: 'r' }]);
counter(Q(M('tombeau', 'huit')), Q(M('tombeau', 'tombeau') - 0.4), { steps: [{ at: Q(M('tombeau', 'huit')), from: 0, to: 8, dur: 0.3, kick: 'ENCORE', lab: 'ANS DE PLUS', sub: '1914 → 1922' }] });
plate(Q(M('tombeau', 'tombeau') - 0.4), 'cp_tombe', { zoom: 0.07, s0: 1.1, punch: 0.1 });
title(Q(M('tombeau', 'tombeau') - 0.4), C('fin'), [{ text: 'SON PROPRE', size: 230 }, { text: 'TOMBEAU', size: 320, cls: 'r', at: Q(M('tombeau', 'tombeau')) }]);
// finale: eighth-note strobe of the photographs under the last line, brand on the final hit
const strobe = ['facade', 'cp_est', 'j10', 'detail', 'sudouest', 'cp_nord', 'village', 'cp_est2', 'portrait', 'brouette'];
for (let i = 0, t = C('fin'); t < FINAL - 0.05; i++) {
  const dur = t < B(110) ? BT : BT / 2;
  plate(t, strobe[i % strobe.length], { zoom: 0.05, punch: 0.07 });
  t += dur;
}
title(C('fin'), FINAL, [{ text: 'LE PAUVRE FOU', size: 220 }, { text: 'AVAIT BÂTI', size: 200, at: Q(M('fin', 'fou') + 0.3) },
  { text: 'UN PALAIS', size: 300, cls: 'r', at: Q(M('fin', 'palais')) }]);
const cta = el('cta', '<b>N°04</b> QUI ENSUITE ? DIS-LE EN COMMENTAIRE ↓', $('#txt'));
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
