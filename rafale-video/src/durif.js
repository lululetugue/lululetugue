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
  const box = el('title', '', $('#txt'));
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
      const a = eOutExpo(P(t, at, 0.2));
      l.e.style.opacity = P(t, at, 0.05);
      l.e.style.transform = `scale(${lerp(1.22, 1, a).toFixed(4)})`;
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
    const v = Math.round(lerp(st.from, st.to, eOutCubic(P(t, st.at, st.dur || 0.6))));
    n.textContent = (st.pre || '') + v.toLocaleString('fr-FR').replace(/\s/g, '\u202f') + (st.suf || '');
    const a = eOutExpo(P(t, st.at, 0.2));
    n.style.transform = `scale(${lerp(1.15, 1, a).toFixed(4)})`;
    c.style.top = ((o.y ?? 1160) - c.offsetHeight / 2) + 'px';
  });
}

// ---------------------------------------------------------------- the cut
const C = (id) => L[id].cut;
// 00 · hook (before the first word)
plate(0, 'aldebaran', { zoom: 0.03, s0: 1.6, ox: 260, oy: 420 });
title(0, C('intro'), [{ text: 'IL DIT ÊTRE', size: 200 }, { text: 'LE MESSIE', size: 260, cls: 'r' }]);
// 01 · "Il se fait appeler le Christ cosmique."
plate(C('intro'), 'aldebaran', { zoom: 0.05, s0: 1.8, ox: -300, oy: -380, punch: 0.08 });
title(C('intro'), Q(M('intro', 'christ')), [{ text: 'IL SE FAIT', size: 210 }, { text: 'APPELER', size: 250 }]);
title(Q(M('intro', 'christ')), C('nom'), [{ text: 'LE CHRIST', size: 250 }, { text: 'COSMIQUE', size: 270, cls: 'r' }]);
// "Son nom : Sylvain Durif." -> red name card (no photograph of him: typographic card on his mountain)
card(C('nom'), 'pic', 'SON NOM ?', 'NÉ EN 1969 À NANTUA (AIN)', { cover: true,
  upd: (s, t) => {
    const n = t >= Q(M('nom', 'durif')) ? 'SYLVAIN<br>DURIF' : t >= Q(M('nom', 'sylvain')) ? 'SYLVAIN' : 'SON NOM ?';
    if (s.n.innerHTML !== n) s.n.innerHTML = n;
    s.n.style.top = (n.includes('<br>') ? 960 : 1120) + 'px';
    s.ch.style.top = (n.includes('<br>') ? 1440 : 1380) + 'px';
    s.ch.style.visibility = n.includes('<br>') ? 'inherit' : 'hidden';
    if (n.includes('<br>')) s.n.style.transform = `scale(${lerp(1.2, 1, eOutExpo(P(t, Q(M('nom', 'durif')), 0.18))).toFixed(4)})`;
  } });
// 02 · Bugarach, December 2012
plate(C('bugarach'), 'pic', { zoom: 0.04, s0: 1.35, ox: 200, oy: -150 });
title(C('bugarach'), Q(M('bugarach', 'rumeur')), [{ text: 'DÉCEMBRE', cls: 'k', size: 44 }, { text: '2012', size: 380, cls: 'r' }]);
title(Q(M('bugarach', 'rumeur')), Q(M('bugarach', 'bugarach')), [{ text: 'UNE RUMEUR', size: 250 }]);
plate(Q(M('bugarach', 'bugarach')), 'pic', { zoom: 0.05, punch: 0.07 });
title(Q(M('bugarach', 'bugarach')), Q(M('bugarach', 'fin') - 0.45), [{ text: 'VILLAGE DE L’AUDE', cls: 'k', size: 44 }, { text: 'BUGARACH', size: 280 }]);
title(Q(M('bugarach', 'fin') - 0.45), C('christ'), [{ text: 'SURVIVRA À', size: 220 }, { text: 'LA FIN DU MONDE', size: 200, cls: 'r', at: Q(M('bugarach', 'fin')) }]);
// "Lui s'y présente en Christ cosmique."
card(C('christ'), 'aldebaran', 'LUI', 'SELON LUI', { cover: true, sub: 'PROPOS RAPPORTÉS PAR LE PARISIEN',
  upd: (s, t) => {
    const big = t >= Q(M('christ', 'christ'));
    const n = big ? 'CHRIST<br>COSMIQUE' : 'LUI';
    if (s.n.innerHTML !== n) s.n.innerHTML = n;
    s.n.style.top = (big ? 960 : 1120) + 'px';
    s.ch.style.top = '1440px';
    s.ch.style.visibility = big ? 'inherit' : 'hidden';
    s.wrap.querySelector('.sub2').style.top = '1515px';
    s.wrap.querySelector('.sub2').style.visibility = big ? 'inherit' : 'hidden';
    if (big) s.n.style.transform = `scale(${lerp(1.2, 1, eOutExpo(P(t, Q(M('christ', 'christ')), 0.18))).toFixed(4)})`;
  } });
// 03 · the titles he gives himself, one per cut
plate(C('titres'), 'arques', { zoom: 0.04, s0: 1.3, ox: -200 });
title(C('titres'), Q(M('titres', 'monarque')), [{ text: 'DEPUIS,', size: 200 }, { text: 'IL SE DIT AUSSI', size: 170 }]);
[['monarque', 'pic', 'GRAND', 'MONARQUE'], ['messie', 'aldebaran', '', 'MESSIE'], ['roi', 'coq', '', 'ROI'], ['pape', 'pic', 'ET…', 'PAPE']]
  .forEach(([k, img, a, b], i, arr) => {
    const t0 = Q(M('titres', k)), t1 = i + 1 < arr.length ? Q(M('titres', arr[i + 1][0])) : C('aldebaran');
    plate(t0, img, { zoom: 0.06, punch: 0.09, s0: 1.1 + 0.25 * (i % 2), ox: i % 2 ? -220 : 160 });
    title(t0, t1, [...(a ? [{ text: a, size: 200 }] : []), { text: b, size: 320, cls: 'r' }]);
  });
// 04 · the abduction story, as he tells it
plate(C('aldebaran'), 'aldebaran', { zoom: 0.05, s0: 2.0, ox: 420, oy: -520 });
title(C('aldebaran'), Q(M('aldebaran', 'enleve')), [{ text: 'IL RACONTE', size: 260 }]);
title(Q(M('aldebaran', 'enleve')), Q(M('aldebaran', 'vierge') - 0.5), [{ text: 'AVOIR ÉTÉ', size: 200 }, { text: 'ENLEVÉ ENFANT', size: 220, cls: 'r' }]);
title(Q(M('aldebaran', 'vierge') - 0.5), Q(M('aldebaran', 'direction')), [{ text: 'PAR UN VAISSEAU', size: 190 }, { text: 'DE LA VIERGE MARIE', size: 190, cls: 'r', at: Q(M('aldebaran', 'vierge')) }]);
plate(Q(M('aldebaran', 'direction')), 'aldebaran', { zoom: 0.08, punch: 0.1 });
title(Q(M('aldebaran', 'direction')), C('vues'), [{ text: 'DIRECTION', cls: 'k', size: 44 }, { text: 'ALDÉBARAN', size: 290, cls: 'r', at: Q(M('aldebaran', 'alde')) },
  { text: 'ÉTOILE À 65 ANNÉES-LUMIÈRE', cls: 'k', size: 34, at: Q(M('aldebaran', 'alde') + 0.4) }]);
// "Sa vidéo : plus de 4 millions de vues."
plate(C('vues'), 'aldebaran', { zoom: 0.03, s0: 1.3 });
title(C('vues'), Q(M('vues', 'quatre')), [{ text: 'SA VIDÉO', size: 300 }]);
counter(Q(M('vues', 'quatre')), C('arques'), { steps: [
  { at: Q(M('vues', 'quatre')), from: 0, to: 4, dur: 0.5, kick: 'PLUS DE', lab: 'MILLIONS DE VUES', sub: 'SA VIDÉO LA PLUS VUE · YOUTUBE' }] });
// 05 · municipal election, Arques 2014
plate(C('arques'), 'arques', { zoom: 0.04 });
title(C('arques'), Q(M('arques', 'municipales')), [{ text: 'MARS', cls: 'k', size: 44 }, { text: '2014', size: 380, cls: 'r' }]);
title(Q(M('arques', 'municipales')), Q(M('arques', 'sept')), [{ text: 'MUNICIPALES', size: 200 }, { text: 'ARQUES (AUDE)', size: 150 }]);
counter(Q(M('arques', 'sept')), C('pres'), { steps: [{ at: Q(M('arques', 'sept')), from: 0, to: 7, dur: 0.4, kick: 'RÉSULTAT', lab: 'VOIX', sub: '5,03 % · DERNIÈRE PLACE' }] });
// 06 · presidential election 2017
plate(C('pres'), 'coq', { zoom: 0.04, s0: 1.25, oy: 120 });
title(C('pres'), Q(M('pres', 'vise')), [{ text: 'PRÉSIDENTIELLE', cls: 'k', size: 44 }, { text: '2017', size: 380, cls: 'r' }]);
title(Q(M('pres', 'vise')), Q(M('pres', 'parrainages')), [{ text: 'IL VISE', size: 240 }, { text: 'L’ÉLYSÉE', size: 300, cls: 'r' }]);
counter(Q(M('pres', 'parrainages')), C('fort'), { steps: [
  { at: Q(M('pres', 'parrainages')), from: 0, to: 0, dur: 0.1, kick: 'PARRAINAGES', lab: 'OBTENUS', sub: '' },
  { at: Q(M('pres', 'cinq')), from: 0, to: 0, dur: 0.1, kick: 'PARRAINAGES', lab: 'SUR 500 NÉCESSAIRES', sub: 'PAS DE CANDIDATURE' }] });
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
  for (const s of shots) {
    const on = s === cur;
    s.wrap.style.visibility = on ? 'visible' : 'hidden';
    if (!on) continue;
    const u = t - s.t0;
    if (s.kind === 'img') {
      const sc = s.s0 + s.zoom * u + s.punch * Math.exp(-u * 14);
      s.wrap.style.transform = `translate(${(s.ox + s.dx * u).toFixed(1)}px, ${(s.oy + s.dy * u).toFixed(1)}px) scale(${sc.toFixed(4)})`;
    } else if (s.kind === 'card') {
      s.im.style.transform = `scale(${(1.0 + 0.03 * u + 0.06 * Math.exp(-u * 14)).toFixed(4)})`;
      const a = eOutExpo(P(t, s.t0, 0.18));
      s.n.style.transform = `scale(${lerp(1.2, 1, a).toFixed(4)})`;
      s.ch.style.opacity = P(t, s.t0 + 0.12, 0.1);
      if (s.upd) s.upd(s, t);
    } else if (s.kind === 'doc') {
      if (s.upd) s.upd(s, t);
    } else if (s.kind === 'end') {
      const a = eOutExpo(P(t, s.t0, 0.25));
      s.wrap.firstChild.style.transform = `scale(${lerp(1.3, 1, a).toFixed(4)})`;
    }
  }
  for (const f of items) f(t);
  let fl = 0;
  for (const c of BIG) if (t >= c && t < c + 0.3) fl = Math.max(fl, (c === FINAL ? 0.9 : 0.35) * Math.exp(-(t - c) * 12));
  $('#flash').style.opacity = fl.toFixed(3);
  $('#brand').style.visibility = t < FINAL ? 'visible' : 'hidden';
  const cr = cur && cur.credit && t < FINAL ? cur.credit : '';
  const crs = $('#credit span'); if (crs.textContent !== cr) crs.textContent = cr;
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
