/* LE DOSSIER — N°01 RAFALE, documentary cut.
 * Same voice-over and same beat grid as the motion-design cut (src/app.js), new look: full-bleed photographs
 * (Blender stills in out/doc/, see tools/blender/doc_plates.py) with a slow push-in, one big condensed title per
 * idea (key word in red), red name cards, counters and archive documents. Cuts fall on the music's grid.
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
const IMG = params.get('img') || '../out/doc/';   // ?img=<dir/> to preview with other stills

const el = (cls, html = '', parent = $('#txt'), style = {}) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; Object.assign(e.style, style); parent.appendChild(e); return e; };
const items = [];
const add = (f) => items.push(f);
const imgs = [];

// ---------------------------------------------------------------- shots (background layer)
const shots = [];
let seed = 3;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function plate(t0, name, o = {}) {
  const wrap = el('plate', '', $('#bg'));
  const im = document.createElement('img'); im.src = IMG + name + '.jpg'; wrap.appendChild(im); imgs.push(im);
  const s = { t0, wrap, kind: 'img', zoom: o.zoom ?? 0.035, dx: o.dx ?? (rnd() - 0.5) * 22, dy: o.dy ?? (rnd() - 0.5) * 14,
    s0: o.s0 ?? 1.0, ox: o.ox ?? 0, oy: o.oy ?? 0, punch: o.punch ?? 0.05 };
  shots.push(s); return s;
}
function card(t0, img, name, chip, o = {}) {
  const c = el('card', '', $('#bg'));
  const im = document.createElement('img'); im.src = IMG + img; c.appendChild(im); imgs.push(im);
  Object.assign(im.style, o.img || { left: '-160px', top: '-60px', width: '1400px', height: '1400px' });
  if (o.cover) Object.assign(im.style, { left: '0', top: '0', width: '1080px', height: '1250px', objectFit: 'cover' });
  el('fade', '', c);
  const n = el('name', name, c);
  const ch = el('chip', chip, c);
  const s = { t0, wrap: c, kind: 'card', n, ch, im, upd: o.upd };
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
  const e = el('endcard', '<div><div class="b"><i></i>LE DOSSIER</div><div class="s">N°01 <span>·</span> RAFALE</div></div>', $('#bg'));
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
    n.textContent = (st.pre || '') + v;
    const a = eOutExpo(P(t, st.at, 0.2));
    n.style.transform = `scale(${lerp(1.15, 1, a).toFixed(4)})`;
    c.style.top = ((o.y ?? 1160) - c.offsetHeight / 2) + 'px';
  });
}

// ---------------------------------------------------------------- the cut
// 01 · intro: "Le Rafale. Pensé, motorisé et équipé par un seul pays."
plate(0, 'hangar_front', { zoom: 0.025, s0: 1.02 });
title(0, B(1), [{ text: 'POURQUOI LA FRANCE FAIT', cls: 'k', size: 44 }, { text: 'SON AVION SEULE ?', cls: 'k', size: 44 }], { y: 420 });
title(B(1), Q(M('intro', 'pense')), [{ text: 'LE', size: 110 }, { text: 'RAFALE', size: 330 }]);
plate(Q(M('intro', 'pense')), 'hangar_side');
title(Q(M('intro', 'pense')), Q(M('intro', 'motorise')), [{ text: 'PENSÉ', size: 300 }]);
plate(Q(M('intro', 'motorise')), 'nozzles');
title(Q(M('intro', 'motorise')), Q(M('intro', 'equipe')), [{ text: 'MOTORISÉ', size: 300 }]);
plate(Q(M('intro', 'equipe')), 'wing_stores');
title(Q(M('intro', 'equipe')), Q(M('intro', 'equipe') + 0.4), [{ text: 'ÉQUIPÉ', size: 300 }]);
const tSeul = Q(M('intro', 'equipe') + 0.4);
plate(tSeul, 'head_on', { zoom: 0.05 });
title(tSeul, L.moteur.cut, [{ text: 'PAR UN', size: 200 }, { text: 'SEUL PAYS', size: 260, cls: 'r', at: Q(M('intro', 'seul')) }]);

// moteur / radar / brouillage: question on a photo, answer on a red name card
plate(L.moteur.cut, 'rear_burner');
title(L.moteur.cut, Q(M('moteur', 'safran')), [{ text: 'LE MOTEUR ?', size: 230 }]);
card(Q(M('moteur', 'safran')), 'c_engine.png', 'SAFRAN', 'MOTEUR M88');
plate(L.radar.cut, 'radome');
title(L.radar.cut, Q(M('radar', 'thales')), [{ text: 'LE RADAR ?', size: 230 }]);
card(Q(M('radar', 'thales')), 'c_radar.png', 'THALES', 'RADAR RBE2');
plate(L.spectra.cut, 'night_sky');
title(L.spectra.cut, Q(M('spectra', 'thales')), [{ text: 'LE BROUILLAGE ?', size: 230 }]);
const tMbda = Q(M('spectra', 'mbda'));
card(Q(M('spectra', 'thales')), 'c_jet.png', 'THALES', 'SYSTÈME SPECTRA', {
  upd: (s, t) => { s.n.innerHTML = t >= tMbda ? 'THALES<br><span style="font-size:.62em">+ MBDA</span>' : 'THALES'; s.n.style.top = (t >= tMbda ? 1040 : 1120) + 'px'; s.ch.style.top = (t >= tMbda ? 1450 : 1380) + 'px'; } });
plate(L.france.cut, 'flag_fr', { zoom: 0.05 });
title(L.france.cut, L.sortie.cut, [{ text: 'FABRIQUÉ', size: 260 }, { text: 'EN FRANCE', size: 260, cls: 'r', at: Q(M('france', 'france')) }]);

// 02 · 1985: archive document, FRANCE struck out in red
const tQuitte = Q(M('sortie', 'france'));
docShot(L.sortie.cut, `<h1>PROJET D’AVION DE<br>COMBAT EUROPÉEN</h1><div class="meta">DOSSIER DE TRAVAIL · 1985</div>
  <div class="row">PAYS PARTENAIRES :</div><div class="row">— ROYAUME-UNI</div><div class="row">— RFA</div><div class="row">— ITALIE</div>
  <div class="row">— ESPAGNE</div><div class="row">— FRANCE<div class="bar" id="barFr" style="width:300px"></div></div>
  <div class="row" style="margin-top:40px;opacity:.75">OBJET : AVION DE COMBAT COMMUN</div>`, {
  upd: (s, t) => {
    const u = t - L.sortie.cut;
    s.d.style.transform = `perspective(1600px) rotateX(${(8 - u * 0.6).toFixed(2)}deg) rotateZ(-3deg) scale(${(1.02 + u * 0.02).toFixed(4)})`;
    $('#barFr').style.transform = `scaleX(${eOutExpo(P(t, tQuitte + 0.1, 0.25)).toFixed(3)})`;
  } });
title(L.sortie.cut, Q(14.35), [{ text: '1985', size: 380, cls: 'r' }], { y: 1400 });
title(Q(14.35), tQuitte, [{ text: 'POUR GARDER', size: 210 }, { text: 'LA MAIN', size: 250, cls: 'r', at: Q(14.9) }], { y: 1400 });
title(tQuitte, L.euro.cut, [{ text: 'LA FRANCE', size: 230 }, { text: 'QUITTE', size: 260, cls: 'r', at: Q(M('sortie', 'quitte')) },
  { text: 'LE PROJET EUROPÉEN', cls: 'k', size: 44, at: Q(16.45) }], { y: 1400 });

// Eurofighter / solo
plate(L.euro.cut, 'flag_eu', { zoom: 0.045 });
title(L.euro.cut, Q(M('euro', 'eurofighter')), [{ text: 'SES PARTENAIRES', size: 220 }]);
card(Q(M('euro', 'eurofighter')), 'flag_eu.jpg', 'EUROFIGHTER', 'ROYAUME-UNI · ALLEMAGNE · ITALIE · ESPAGNE', { cover: true });
plate(Q(M('euro', 'france')), 'dusk_solo', { zoom: 0.03 });
title(Q(M('euro', 'france')), L.gripen.cut, [{ text: 'LA FRANCE', size: 230 }, { text: 'EN SOLO', size: 300, cls: 'r', at: Q(M('euro', 'solo')) }]);

// 03 · Gripen and the US veto
plate(L.gripen.cut, 'flag_se', { zoom: 0.045 });
title(L.gripen.cut, Q(M('gripen', 'gripen')), [{ text: 'ET LA SUÈDE ?', size: 230 }]);
card(Q(M('gripen', 'gripen')), 'flag_se.jpg', 'GRIPEN', 'SAAB · SUÈDE', { cover: true });
plate(Q(M('gripen', 'moteur')), 'flag_us', { zoom: 0.05 });
title(Q(M('gripen', 'moteur')), L.veto.cut, [{ text: 'MOTEUR', size: 240 }, { text: 'AMÉRICAIN', size: 260, cls: 'r', at: Q(M('gripen', 'americain')) }]);
const tWash = Q(M('veto', 'washington'));
docShot(L.veto.cut, `<h1>DEMANDE<br>D’EXPORTATION</h1><div class="meta">AVION DE COMBAT · PIÈCES D’ORIGINE AMÉRICAINE</div>
  <div class="row">PAYS ACHETEUR : ............</div><div class="row">MOTEUR : ORIGINE U.S.</div><div class="row">QUANTITÉ : ............</div>
  <div class="row" style="margin-top:40px">DÉCISION : ............</div>
  <div class="stamp" id="stampUS" style="left:260px;top:520px">FEU VERT<br>DE WASHINGTON<br>REQUIS</div>`, {
  upd: (s, t) => {
    const u = t - L.veto.cut;
    s.d.style.transform = `perspective(1600px) rotateX(${(6 - u * 0.5).toFixed(2)}deg) rotateZ(2.5deg) scale(${(1.02 + u * 0.02).toFixed(4)})`;
    const st = $('#stampUS'); const a = P(t, tWash, 0.12);
    st.style.visibility = t >= tWash ? 'visible' : 'hidden';
    st.style.transform = `rotate(-12deg) scale(${lerp(1.8, 1, eOutCubic(a)).toFixed(3)})`; st.style.opacity = a;
  } });
title(L.veto.cut, Q(M('veto', 'feu')), [{ text: 'L’EXPORTER ?', size: 240 }], { y: 1400 });
title(Q(M('veto', 'feu')), L.libre.cut, [{ text: 'FEU VERT', size: 250 }, { text: 'DE WASHINGTON', size: 210, cls: 'r', at: tWash }], { y: 1400 });

// 04 · free to export
plate(L.libre.cut, 'bank_fast', { zoom: 0.05 });
title(L.libre.cut, Q(M('libre', 'feu')), [{ text: 'LE RAFALE', size: 260 }, { text: 'S’EXPORTE', size: 230, at: Q(M('libre', 'exporte')) }]);
plate(Q(M('libre', 'feu')), 'takeoff', { zoom: 0.04 });
title(Q(M('libre', 'feu')), L.export.cut, [{ text: 'SANS FEU VERT', size: 230 }, { text: 'AMÉRICAIN', size: 270, cls: 'r', at: Q(M('libre', 'americain')) }]);

// 05 · export: counters over the line of jets
plate(L.export.cut, 'fleet', { zoom: 0.03 });
title(L.export.cut, Q(M('export', 'huit')), [{ text: 'RÉSULTAT', size: 260 }]);
counter(Q(M('export', 'huit')), L.combat.cut, { steps: [
  { at: Q(M('export', 'huit')), from: 0, to: 8, dur: 0.5, lab: 'PAYS CLIENTS', sub: 'ÉMIRATS · INDE · ÉGYPTE · INDONÉSIE<br>QATAR · GRÈCE · CROATIE · SERBIE' },
  { at: Q(M('export', 'trois_cents')), from: 116, to: 300, dur: 0.7, kick: 'ENVIRON', lab: 'AVIONS COMMANDÉS' }] });

// 06 · combat: one photograph per theatre
plate(L.combat.cut, 'night_sky', { zoom: 0.05, s0: 1.15, ox: 60, oy: -120 });
title(L.combat.cut, Q(M('combat', 'af')), [{ text: 'ET PARIS L’ENVOIE', size: 200 }, { text: 'OÙ IL VEUT', size: 250, cls: 'r', at: Q(M('combat', 'veut')) }]);
[['af', 'afghanistan', 'AFGHANISTAN', '2007'], ['ly', 'libya', 'LIBYE', '2011'], ['ml', 'mali', 'MALI', '2013'], ['iq', 'iraq', 'IRAK', '2014'], ['sy', 'syria', 'SYRIE', '2015']]
  .forEach(([k, img, name, yr], i, arr) => {
    const t0 = Q(M('combat', k)), t1 = i + 1 < arr.length ? Q(M('combat', arr[i + 1][0])) : L.outro.cut;
    plate(t0, img, { zoom: 0.06, punch: 0.08 });
    title(t0, t1, [{ text: name, size: 270 }, { text: yr, size: 190, cls: 'r' }]);
  });

// 07 · forty years later
plate(L.outro.cut, 'climb', { zoom: 0.04 });
counter(L.outro.cut, Q(M('outro', 'aucun')), { steps: [{ at: Q(M('outro', 'quarante')), from: 0, to: 40, dur: 0.6, lab: 'ANS PLUS TARD' }] });
plate(Q(M('outro', 'aucun')), 'fleet', { zoom: 0.05, s0: 1.18, ox: -80, oy: 60 });
title(Q(M('outro', 'aucun')), Q(M('outro', 'seul') - 0.4), [{ text: 'AUCUN AUTRE', size: 240 }, { text: 'CHASSEUR DE L’UNION', size: 200, at: Q(M('outro', 'union')) }]);
plate(Q(M('outro', 'seul') - 0.4), 'studio_red', { zoom: 0.04 });
title(Q(M('outro', 'seul') - 0.4), L.fin.cut, [{ text: 'N’EST FAIT PAR', size: 200 }, { text: 'UN SEUL PAYS', size: 260, cls: 'r', at: Q(M('outro', 'seul')) }]);

// finale: eighth-note strobe of the photographs under the last line, brand on the final hit
const strobe = ['head_on', 'takeoff', 'hangar_front', 'rear_burner', 'bank_fast', 'night_sky', 'flag_fr', 'studio_red'];
for (let i = 0, t = L.fin.cut; t < FINAL - 0.05; i++) {
  const dur = t < B(110) ? BT : BT / 2;
  plate(t, strobe[i % strobe.length], { zoom: 0.05, punch: 0.07 });
  t += dur;
}
title(Q(M('fin', 'independance')), FINAL, [{ text: 'L’INDÉPENDANCE', size: 220 }, { text: 'ÇA SE CONSTRUIT.', size: 230, cls: 'r', at: Q(M('fin', 'construit')) }]);
const cta = el('cta', '<b>N°02</b> QUEL AVION ? DIS-LE EN COMMENTAIRE ↓', $('#txt'));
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
