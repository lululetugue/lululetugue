// Procedural delta-canard twin-engine fighter, modelled in metres.
// Axes: +x = nose (forward), +y = up, +z = right wing. Tail of the fuselage at x = 0.
import * as THREE from 'three';

const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ textures
function panelTexture(w, h, opts) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = opts.base; g.fillRect(0, 0, w, h);
  // soft mottling
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 120;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const v = Math.random() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    gr.addColorStop(0, v); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.strokeStyle = opts.line; g.lineWidth = opts.lw;
  // frames (across) and stringers (along)
  for (const f of opts.frames) { g.beginPath(); g.moveTo(0, f * h); g.lineTo(w, f * h); g.stroke(); }
  for (const s of opts.stringers) {
    g.beginPath(); g.moveTo(s[0] * w, s[1] * h); g.lineTo(s[0] * w, s[2] * h); g.stroke();
  }
  // panels
  for (const p of opts.panels) g.strokeRect(p[0] * w, p[1] * h, p[2] * w, p[3] * h);
  // rivets
  g.fillStyle = opts.rivet;
  for (const f of opts.frames) for (let x = 0; x < w; x += 9) g.fillRect(x, f * h + 4, 2, 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ fuselage (loft)
const FX = [0.0, 0.6, 1.5, 3.0, 5.0, 6.5, 8.0, 9.2, 10.0, 11.0, 12.0, 13.0, 13.8, 14.6, 15.05, 15.3];
const WU = [0.96, 1.0, 1.02, 1.03, 1.0, 0.92, 0.78, 0.66, 0.6, 0.57, 0.55, 0.47, 0.37, 0.22, 0.09, 0.0];
const WL = [0.96, 1.0, 1.08, 1.15, 1.2, 1.22, 1.2, 1.12, 0.8, 0.62, 0.55, 0.47, 0.37, 0.22, 0.09, 0.0];
const HT = [0.44, 0.5, 0.56, 0.63, 0.72, 0.75, 0.72, 0.64, 0.57, 0.52, 0.5, 0.42, 0.33, 0.2, 0.08, 0.0];
const HB = [0.44, 0.5, 0.55, 0.62, 0.7, 0.78, 0.82, 0.82, 0.72, 0.6, 0.52, 0.42, 0.31, 0.19, 0.08, 0.0];
const YC = [0.06, 0.05, 0.03, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, -0.02, -0.05, -0.1, -0.14, -0.18, -0.2, -0.21];
function prof(arr, x) {
  let i = 0; while (i < FX.length - 2 && FX[i + 1] < x) i++;
  const t = (x - FX[i]) / (FX[i + 1] - FX[i]);
  const p0 = arr[Math.max(0, i - 1)], p1 = arr[i], p2 = arr[i + 1], p3 = arr[Math.min(arr.length - 1, i + 2)];
  const t2 = t * t, t3 = t2 * t; // catmull-rom
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
function fuselageGeometry() {
  const N = 140, M = 72;
  const xs = [];
  for (let i = 0; i <= N; i++) { const u = i / N; xs.push(15.3 * (1 - Math.pow(1 - u, 1.35))); } // denser at the nose
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const x = xs[i];
    const wu = Math.max(0, prof(WU, x)), wl = Math.max(0, prof(WL, x)), ht = Math.max(0, prof(HT, x)), hb = Math.max(0, prof(HB, x)), yc = prof(YC, x);
    const n = lerp(2.6, 2.1, smooth(11, 15, x)); // boxier mid-body, round nose
    const p = 2 / n;
    for (let j = 0; j <= M; j++) {
      const th = (j / M) * Math.PI * 2;
      const c = Math.cos(th), s = Math.sin(th);
      const w = lerp(wl, wu, smooth(-0.35, 0.35, s));
      const z = Math.sign(c) * Math.pow(Math.abs(c), p) * w;
      const y = yc + Math.sign(s) * Math.pow(Math.abs(s), p) * (s >= 0 ? ht : hb);
      pos.push(x, y, z); uv.push(j / M, x / 15.3);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + M + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function plate(points, thickness, bevel = 0.05) {
  const sh = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: thickness, bevelEnabled: true, bevelThickness: bevel * 0.6, bevelSize: bevel, bevelSegments: 3, curveSegments: 4 });
  g.translate(0, 0, -thickness / 2);
  return g;
}

// ------------------------------------------------------------------ build
export function buildJet() {
  const root = new THREE.Group();
  const jet = new THREE.Group(); root.add(jet);
  jet.position.x = -7.6; // pivot near the centre of gravity

  const skinTex = panelTexture(2048, 1024, {
    base: '#34383e', line: 'rgba(8,9,10,0.6)', lw: 2, rivet: 'rgba(20,20,22,0.35)',
    frames: [0.08, 0.17, 0.29, 0.38, 0.47, 0.56, 0.63, 0.7, 0.79, 0.86],
    stringers: [[0.25, 0.1, 0.8], [0.75, 0.1, 0.8], [0.12, 0.3, 0.65], [0.38, 0.3, 0.65], [0.62, 0.3, 0.65], [0.88, 0.3, 0.65]],
    panels: [[0.18, 0.4, 0.1, 0.12], [0.72, 0.4, 0.1, 0.12], [0.3, 0.2, 0.05, 0.08], [0.65, 0.2, 0.05, 0.08], [0.45, 0.58, 0.1, 0.05]],
  });
  const wingTex = panelTexture(1024, 1024, {
    base: '#34383e', line: 'rgba(8,9,10,0.55)', lw: 2, rivet: 'rgba(20,20,22,0.3)',
    frames: [0.2, 0.4, 0.6, 0.8], stringers: [[0.2, 0, 1], [0.45, 0, 1], [0.7, 0, 1]], panels: [[0.1, 0.1, 0.3, 0.2], [0.55, 0.5, 0.25, 0.2]],
  });
  wingTex.wrapS = wingTex.wrapT = THREE.RepeatWrapping; wingTex.repeat.set(0.16, 0.16);

  const skin = new THREE.MeshPhysicalMaterial({ map: skinTex, bumpMap: skinTex, bumpScale: 0.5, metalness: 0.38, roughness: 0.55, clearcoat: 0.2, clearcoatRoughness: 0.5 });
  const wingMat = new THREE.MeshPhysicalMaterial({ map: wingTex, bumpMap: wingTex, bumpScale: 0.5, metalness: 0.35, roughness: 0.62, clearcoat: 0.05, clearcoatRoughness: 0.6 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2a2b2e, metalness: 0.9, roughness: 0.35 });
  const black = new THREE.MeshStandardMaterial({ color: 0x050505, metalness: 0.2, roughness: 0.8 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x3a2808, metalness: 0.85, roughness: 0.12, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.8 }); // gold-tinted canopy
  const radomeMat = new THREE.MeshPhysicalMaterial({ color: 0x2e3135, metalness: 0.2, roughness: 0.5, clearcoat: 0.4, transparent: true });
  const mats = { skin, wingMat, darkMetal, black, glass, radomeMat };

  // fuselage, split at the radome so the nose can turn transparent
  const fus = new THREE.Mesh(fuselageGeometry(), skin);
  fus.castShadow = true;
  jet.add(fus);
  const radome = new THREE.Mesh(fuselageGeometry(), radomeMat);
  radome.material.clippingPlanes = [new THREE.Plane(new THREE.Vector3(1, 0, 0), -13.2)];
  jet.add(radome);
  skin.clippingPlanes = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 13.2)];

  // canopy + frame
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), glass); // upper half: a bubble, not an egg
  canopy.scale.set(2.3, 0.6, 0.48); canopy.position.set(10.9, 0.33, 0); jet.add(canopy);
  for (const [fx, k] of [[11.9, 0.9], [10.0, 0.92]]) { // thin canopy arches
    const frame = new THREE.Mesh(new THREE.TorusGeometry(1, 0.035, 8, 40, Math.PI), darkMetal);
    frame.rotation.y = Math.PI / 2; frame.scale.set(0.48 * k + 0.01, 0.6 * k + 0.01, 1); frame.position.set(fx, 0.33, 0); jet.add(frame);
  }

  // intakes (dark mouths under the canards)
  for (const s of [1, -1]) { // real ducts along the lower fuselage sides, dark mouth + half-cone
    const duct = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.8, 32), skin);
    duct.rotation.z = Math.PI / 2; duct.scale.set(1, 1, 0.85); duct.position.set(8.2, -0.45, s * 0.95); jet.add(duct);
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.37, 32), black);
    mouth.rotation.y = Math.PI / 2; mouth.scale.set(0.85, 1, 1); mouth.position.set(9.61, -0.45, s * 0.95); jet.add(mouth);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 8, 32), darkMetal);
    lip.rotation.y = Math.PI / 2; lip.scale.set(0.85, 1, 1); lip.position.set(9.6, -0.45, s * 0.95); jet.add(lip);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 20), darkMetal);
    cone.rotation.z = -Math.PI / 2; cone.position.set(9.72, -0.32, s * 0.82); jet.add(cone);
  }

  // wings (delta) with elevons
  const wingPts = [[7.75, 0.6], [2.7, 5.3], [1.6, 5.3], [0.85, 0.6]];
  for (const s of [1, -1]) {
    const g = plate(wingPts.map(([x, z]) => [x, s * z]), 0.1, 0.06);
    g.rotateX(Math.PI / 2);
    const w = new THREE.Mesh(g, wingMat); w.position.y = -0.22; w.rotation.x = s * 0.035; jet.add(w);
    // wingtip missile rail + MICA
    jet.add(missile(3.4, -0.22, s * 5.42, 3.0, 0.085, skin, darkMetal));
    // underwing missiles + pylons
    for (const [zz, len] of [[2.75, 3.6], [4.0, 2.9]]) {
      const py = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 0.07), darkMetal); py.position.set(3.6, -0.4, s * zz); jet.add(py);
      jet.add(missile(4.9, -0.66, s * zz, len, 0.1, skin, darkMetal));
    }
  }
  // centreline tank
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 3.8, 8, 24), skin);
  tank.rotation.z = Math.PI / 2; tank.position.set(6.3, -1.18, 0); jet.add(tank);
  const tpy = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.4, 0.08), darkMetal); tpy.position.set(6.3, -0.9, 0); jet.add(tpy);

  // canards
  const canPts = [[9.5, 0.55], [8.3, 2.45], [7.85, 2.45], [7.95, 0.55]];
  for (const s of [1, -1]) {
    const g = plate(canPts.map(([x, z]) => [x, s * z]), 0.06, 0.03); g.rotateX(Math.PI / 2);
    const c = new THREE.Mesh(g, wingMat); c.position.y = 0.06; c.rotation.x = -s * 0.07; jet.add(c);
  }
  // fin + tip fairing
  const fin = new THREE.Mesh(plate([[6.1, 0.55], [2.75, 3.45], [1.75, 3.45], [0.7, 0.5]], 0.11, 0.05), wingMat); jet.add(fin);
  const pod = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 1.3, 6, 16), darkMetal); pod.rotation.z = Math.PI / 2; pod.position.set(2.3, 3.47, 0); jet.add(pod);
  // dorsal spine
  const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 4.5, 6, 20), skin); spine.rotation.z = Math.PI / 2; spine.scale.set(1, 1, 0.9); spine.position.set(7.4, 0.62, 0); jet.add(spine);
  // refuelling probe + pitot
  const probe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 1.7, 10), darkMetal); probe.rotation.z = Math.PI / 2 - 0.08; probe.position.set(13.1, 0.32, 0.42); jet.add(probe);
  const pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.7, 6), darkMetal); pitot.rotation.z = Math.PI / 2; pitot.position.set(15.55, -0.21, 0); jet.add(pitot);

  // nozzles, burners, flames
  const engines = [], flames = [], burners = [];
  for (const s of [1, -1]) {
    const z = s * 0.5;
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.48, 1.0, 40, 1, true), darkMetal);
    shell.rotation.z = Math.PI / 2; shell.position.set(-0.15, 0.02, z); shell.material.side = THREE.DoubleSide; jet.add(shell);
    for (let k = 0; k < 12; k++) { // petals
      const a = (k / 12) * Math.PI * 2;
      const pet = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.015, 0.06), black);
      pet.position.set(-0.15, 0.02 + Math.sin(a) * 0.455, z + Math.cos(a) * 0.455); pet.rotation.x = a; jet.add(pet);
    }
    const burner = new THREE.Mesh(new THREE.CircleGeometry(0.38, 32), new THREE.MeshBasicMaterial({ map: burnerTex(), color: 0xff3a10 }));
    burner.rotation.y = -Math.PI / 2; burner.position.set(0.05, 0.02, z); jet.add(burner); burners.push(burner);
    // x-ray engine core (hidden unless highlighted)
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 5.6, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff1a1a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, wireframe: true }));
    core.rotation.z = Math.PI / 2; core.position.set(3.2, 0.02, z); jet.add(core); engines.push(core);
    flames.push(...flameSet(z, jet));
  }

  // radar antenna inside the nose (visible when the radome fades)
  const radar = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 40), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  disc.rotation.y = Math.PI / 2; radar.add(disc);
  const grid = new THREE.Mesh(new THREE.CircleGeometry(0.42, 12, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0 }));
  grid.rotation.y = Math.PI / 2; grid.position.x = 0.01; radar.add(grid);
  radar.position.set(13.75, -0.12, 0); radar.rotation.z = 0.05; jet.add(radar);

  // wireframe ghost of the whole fuselage for x-ray shots
  const ghost = new THREE.Mesh(fus.geometry, new THREE.MeshBasicMaterial({ color: 0xff5040, wireframe: true, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  jet.add(ghost);

  // navigation lights / strobes
  const navs = [];
  for (const [x, y, z, col] of [[2.0, -0.2, 5.5, 0xffffff], [2.0, -0.2, -5.5, 0xff2020], [1.6, 3.5, 0, 0xffffff]]) {
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), new THREE.MeshBasicMaterial({ color: col }));
    l.position.set(x, y, z); jet.add(l); navs.push(l);
  }

  root.userData = { jet, mats, engines, flames, burners, radar, disc, grid, ghost, radome, navs, skin, fus };
  return root;
}

function missile(xNose, y, z, len, r, body, fins) {
  const g = new THREE.Group();
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 16), body);
  tube.rotation.z = Math.PI / 2; tube.position.x = -len / 2; g.add(tube);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(r, r * 3.2, 16), new THREE.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 0.2, roughness: 0.4 }));
  nose.rotation.z = -Math.PI / 2; nose.position.x = r * 1.6; g.add(nose);
  for (let k = 0; k < 4; k++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(r * 3.5, 0.01, r * 2.4), fins);
    f.position.x = -len + r * 2; f.rotation.x = (k * Math.PI) / 2 + Math.PI / 4; g.add(f);
  }
  g.position.set(xNose, y, z);
  return g;
}

function burnerTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, '#ffb070'); gr.addColorStop(0.7, '#ff3010'); gr.addColorStop(1, '#300000');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 16; k++) { g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 64); const a = k / 16 * Math.PI * 2; g.lineTo(64 + Math.cos(a) * 64, 64 + Math.sin(a) * 64); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// afterburner: nested additive cones with an animated shader
const flameVS = `uniform float uLen; varying float vAlong; varying vec3 vN; varying vec3 vV;
void main(){ vAlong = 0.5 - position.y / uLen; vec4 mv = modelViewMatrix * vec4(position,1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const flameFS = `uniform float uTime; uniform float uPower; uniform vec3 uColA; uniform vec3 uColB; varying float vAlong; varying vec3 vN; varying vec3 vV;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){
  float along = clamp(vAlong, 0.0, 1.0);          // 1 at the nozzle, 0 at the tip
  float flick = 0.88 + 0.12*sin(uTime*57.0 + along*23.0) * (0.5 + h(floor(uTime*30.0)));
  float diamonds = 0.8 + 0.35*pow(max(0.0, sin(along*26.0 - uTime*3.0)), 6.0) * along;
  float facing = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);   // soft, volumetric-looking edges
  float a = pow(along, 1.7) * flick * diamonds * uPower * facing;
  vec3 col = mix(uColB, uColA, pow(along, 2.5));
  gl_FragColor = vec4(col * a * 1.3, a);
}`;
function flameSet(z, parent) {
  const out = [];
  for (const [r, len, a, b] of [[0.42, 7.0, [1, 0.35, 0.18], [0.9, 0.04, 0.01]], [0.3, 4.5, [1, 0.7, 0.5], [1, 0.15, 0.05]], [0.18, 2.2, [0.85, 0.9, 1], [1, 0.55, 0.3]]]) {
    const m = new THREE.ShaderMaterial({
      vertexShader: flameVS, fragmentShader: flameFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uLen: { value: len }, uTime: { value: 0 }, uPower: { value: 0 }, uColA: { value: new THREE.Color(...a) }, uColB: { value: new THREE.Color(...b) } },
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, len, 40, 12, true), m);
    cone.rotation.z = Math.PI / 2; cone.position.set(-0.35 - len / 2, 0.02, z); cone.userData.len = len;
    parent.add(cone); out.push(cone);
  }
  return out;
}
