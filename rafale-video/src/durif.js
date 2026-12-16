/* LE DOSSIER — N°02 SYLVAIN DURIF, documentary style.
 * Real photographs of the places of the story (Wikimedia Commons, free licences: durif/CREDITS.md) with a slow
 * push-in, one big condensed title per idea (key word in red), red name cards and counters. No picture of the man
 * himself: his claims are shown as words, attributed to him. Voice: durif/narration.json, same music grid as N°01.
 * ?render -> window.seek / window.ready / window.DURATION for the frame-by-frame renderer (tools/render.mjs)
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
const IMG = params.get('img') || '../durif/img/';

const el = (cls, html = '', parent = $('#txt'), style = {}) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; Object.assign(e.style, style); parent.appendChild(e); return e; };
const items = [];
const add = (f) => items.push(f);
const imgs = [];
// photo credits (shown small, bottom-left, while the photo is on screen)
const CREDIT = {
  pic: 'Pic de Bugarach · Jcb-caz-11 · CC BY-SA 4.0',
  arques: 'Arques (Aude) · Antoine Forcellini · CC BY-SA 4.0',
  coq: 'Grille du Coq, Élysée · Diego Delso · CC BY 3.0',
  queyras: 'Fort Queyras · Olivier Cochard-Labbé · CC BY-SA 2.0',
  aldebaran: 'Aldébaran · NASA, ESA, STScI · CC BY-SA 4.0',
};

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
// interview clip: frames out/durif_frames/<id>/NNNN.jpg (tools/clipcut.py), 4:5 window on a blurred copy
const FRAMES = params.get('frames') || '../out/durif_frames/';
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
  const e = el('endcard', '<div><div class="b"><i></i>LE DOSSIER</div><div class="s">N°02 <span>·</span> SYLVAIN DURIF</div></div>', $('#bg'));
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
// 00 · hook: his face from the very first frame, he speaks on the first beat; the headline says what's at stake
clipShot('moi', { t0: 0 });
const tCos = L.moi.start + 2.19;   // "...le Christ cosmique"
title(0, C('bugarach'), [{ text: 'CET HOMME', size: 190, at: -0.2 }, { text: 'VEUT L’ÉLYSÉE', size: 200, cls: 'r', at: B(2) },
  { text: '<span class="tag">CANDIDAT DÉCLARÉ · PRÉSIDENTIELLE 2027</span>', cls: 'k', size: 34, at: Q(tCos) }], { y: 470, cls: 'hook' });
// 02 · Bugarach, December 2012
plate(C('bugarach'), 'pic', { zoom: 0.04, s0: 1.35, ox: 200, oy: -150 });
title(C('bugarach'), Q(M('bugarach', 'rumeur')), [{ text: 'DÉCEMBRE', cls: 'k', size: 44 }, { text: '2012', size: 380, cls: 'r' }]);
title(Q(M('bugarach', 'rumeur')), Q(M('bugarach', 'bugarach')), [{ text: 'UNE RUMEUR', size: 250 }]);
plate(Q(M('bugarach', 'bugarach')), 'pic', { zoom: 0.05, punch: 0.07 });
title(Q(M('bugarach', 'bugarach')), Q(M('bugarach', 'fin') - 0.45), [{ text: 'VILLAGE DE L’AUDE', cls: 'k', size: 44 }, { text: 'BUGARACH', size: 280 }]);
title(Q(M('bugarach', 'fin') - 0.45), C('vaisseaux'), [{ text: 'SURVIVRA À', size: 220 }, { text: 'LA FIN DU MONDE', size: 200, cls: 'r', at: Q(M('bugarach', 'fin')) }]);
// 03 · in front of the TV cameras
clipShot('vaisseaux');
clipShot('cataclysme');
// 04 · municipal election, Arques 2014
plate(C('arques'), 'arques', { zoom: 0.04 });
title(C('arques'), Q(M('arques', 'municipales')), [{ text: 'MARS', cls: 'k', size: 44 }, { text: '2014', size: 380, cls: 'r' }]);
title(Q(M('arques', 'municipales')), Q(M('arques', 'sept')), [{ text: 'MUNICIPALES', size: 200 }, { text: 'ARQUES (AUDE)', size: 150 }]);
counter(Q(M('arques', 'sept')), C('pres'), { steps: [{ at: Q(M('arques', 'sept')), from: 0, to: 7, dur: 0.4, kick: 'RÉSULTAT', lab: 'VOIX', sub: '5,03 % · DERNIÈRE PLACE' }] });
// 05 · presidential election 2017: his own announcement
plate(C('pres'), 'coq', { zoom: 0.04, s0: 1.25, oy: 120 });
title(C('pres'), Q(M('pres', 'vise')), [{ text: 'PRÉSIDENTIELLE', cls: 'k', size: 44 }, { text: '2017', size: 380, cls: 'r' }]);
title(Q(M('pres', 'vise')), C('c2017'), [{ text: 'IL VISE', size: 240 }, { text: 'L’ÉLYSÉE', size: 300, cls: 'r' }]);
clipShot('c2017');
plate(C('parrain'), 'coq', { zoom: 0.06, s0: 1.5, oy: -200, punch: 0.08 });
title(C('parrain'), Q(M('parrain', 'zero')), [{ text: 'PARRAINAGES', size: 230 }, { text: 'OBTENUS', size: 230 }]);
counter(Q(M('parrain', 'zero')), C('fort'), { steps: [
  { at: Q(M('parrain', 'zero')), from: 0, to: 0, dur: 0.1, kick: 'PARRAINAGES', lab: 'OBTENUS', sub: '' },
  { at: Q(M('parrain', 'cinq')), from: 0, to: 0, dur: 0.1, kick: 'PARRAINAGES', lab: 'SUR 500 NÉCESSAIRES', sub: 'PAS DE CANDIDATURE' }] });
// 07 · Fort Queyras, 2022
plate(C('fort'), 'queyras', { zoom: 0.04 });
title(C('fort'), Q(M('fort', 'fort')), [{ text: 'NOVEMBRE', cls: 'k', size: 44 }, { text: '2022', size: 380, cls: 'r' }]);
title(Q(M('fort', 'fort')), Q(M('fort', 'deux')), [{ text: 'HAUTES-ALPES', cls: 'k', size: 44 }, { text: 'FORT', size: 300 }, { text: 'QUEYRAS', size: 300, cls: 'r' }]);
plate(Q(M('fort', 'deux')), 'queyras', { zoom: 0.06, s0: 1.3, ox: 60, punch: 0.08 });
counter(Q(M('fort', 'deux')), C('siege'), { steps: [{ at: Q(M('fort', 'deux')), from: 0, to: 221, dur: 0.6, kick: 'IL VEUT LE RACHETER', lab: 'MILLIONS D’EUROS', sub: '' }] });
card(C('siege'), 'queyras', 'SIÈGE<br>DU COSMOS', 'SON PROJET POUR LE FORT', { cover: true,
  upd: (s, t) => { s.n.style.top = '960px'; s.ch.style.top = '1440px'; } });
// 08 · 2027
plate(C('retour'), 'coq', { zoom: 0.04 });
title(C('retour'), Q(M('retour', 'il')), [{ text: 'ET', size: 200 }, { text: '2027 ?', size: 380, cls: 'r' }]);
title(Q(M('retour', 'il')), C('fin'), [{ text: 'DE NOUVEAU', size: 230 }, { text: 'CANDIDAT', size: 300, cls: 'r', at: Q(M('retour', 'candidat')) },
  { text: 'IL LUI FAUT 500 PARRAINAGES', cls: 'k', size: 36, at: Q(M('retour', 'candidat') + 0.4) }]);
// finale: eighth-note strobe of the photographs under the last line, brand on the final hit
const strobe = ['coq', 'aldebaran', 'pic', 'arques', 'queyras', 'coq', 'pic', 'aldebaran'];
for (let i = 0, t = C('fin'); t < FINAL - 0.05; i++) {
  const dur = t < B(110) ? BT : BT / 2;
  plate(t, strobe[i % strobe.length], { zoom: 0.05, punch: 0.07 });
  t += dur;
}
title(C('fin'), FINAL, [{ text: 'LE CHRIST COSMIQUE', size: 170 }, { text: 'VISE TOUJOURS', size: 200, at: Q(M('fin', 'vise')) },
  { text: 'L’ÉLYSÉE', size: 300, cls: 'r', at: Q(M('fin', 'elysee')) }]);
const cta = el('cta', '<b>N°03</b> QUI ENSUITE ? DIS-LE EN COMMENTAIRE ↓', $('#txt'));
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
