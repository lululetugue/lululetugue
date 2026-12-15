// WebGL layer: hero shots of the jet (black void, red light) + small jets flying over the maps.
// window.GL.render(state) is called by app.js once per frame with everything time-dependent.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildJet } from './jet.js';

const W = 1920, H = 1080;
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.localClippingEnabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// deterministic randomness (the texture mottling uses Math.random)
let seed = 12345; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ------------------------------------------------------------------ hero scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.4;
scene.fog = new THREE.FogExp2(0x000000, 0.012);

const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 2000);
const hero = buildJet(); scene.add(hero);
const J = hero.userData;

const key = new THREE.DirectionalLight(0xff2a1c, 5.5); scene.add(key); scene.add(key.target);
const rim = new THREE.DirectionalLight(0xffffff, 3.2); scene.add(rim); scene.add(rim.target);
const fill = new THREE.DirectionalLight(0x8a8f99, 0.35); fill.position.set(-5, -6, 8); scene.add(fill);
const sweep = new THREE.PointLight(0xff3020, 0, 14, 1.6); scene.add(sweep);
const burnLight = new THREE.PointLight(0xff4a1a, 0, 18, 1.4); scene.add(burnLight);

// backdrop glow (big red radial behind the jet)
function radialTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowTex = radialTex('rgba(255,30,20,0.55)', 'rgba(255,0,0,0)');
const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false }));
scene.add(backdrop);

// dust motes / embers
const DUST = 900;
const dustGeo = new THREE.BufferGeometry();
const dpos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) { dpos[i * 3] = (Math.random() - 0.5) * 80; dpos[i * 3 + 1] = (Math.random() - 0.5) * 40; dpos[i * 3 + 2] = (Math.random() - 0.5) * 80; }
dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
const dotTex = radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.06, map: dotTex, transparent: true, depthWrite: false, color: 0xff6050, blending: THREE.AdditiveBlending, opacity: 0.35 }));
scene.add(dust);

// speed streaks + clouds for the flight shot
const STREAKS = 500;
const streakGeo = new THREE.BufferGeometry();
const spos = new Float32Array(STREAKS * 6);
const sseed = Array.from({ length: STREAKS }, () => [(Math.random() - 0.5) * 70, (Math.random() - 0.5) * 40, Math.random()]);
streakGeo.setAttribute('position', new THREE.BufferAttribute(spos, 3));
const streaks = new THREE.LineSegments(streakGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
scene.add(streaks);
function cloudTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 40; i++) {
    const x = 128 + (Math.random() - 0.5) * 120, y = 128 + (Math.random() - 0.5) * 60, r = 30 + Math.random() * 60;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const ctex = cloudTex();
const clouds = [];
for (let i = 0; i < 26; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctex, color: 0xc8a8a0, transparent: true, depthWrite: false, opacity: 0 }));
  const near = i % 3 === 0; // a third of the clouds pass beside the camera for parallax
  s.userData = near ? { x: (Math.random() < 0.5 ? -1 : 1) * (28 + Math.random() * 25), y: -3 + Math.random() * 6, z: Math.random(), s: 10 + Math.random() * 10, near }
    : { x: (Math.random() - 0.5) * 120, y: -12 - Math.random() * 16, z: Math.random(), s: 16 + Math.random() * 22, near };
  scene.add(s); clouds.push(s);
}

// radar wave rings
const rings = [];
for (let i = 0; i < 4; i++) {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 64), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  r.rotation.y = Math.PI / 2; scene.add(r); rings.push(r);
}
// protective "Spectra" bubble
const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshBasicMaterial({ color: 0xff2020, wireframe: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
shield.scale.set(9.5, 4.5, 7); scene.add(shield);
const sensors = [[9.8, 0.0, 0.75], [9.8, 0.0, -0.75], [1.6, 3.5, 0], [2.0, -0.2, 5.5], [2.0, -0.2, -5.5]].map((p) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0 }));
  m.position.set(p[0] - 7.6, p[1], p[2]); hero.add(m); return m;
});

// ------------------------------------------------------------------ post-processing
const composer = new EffectComposer(renderer);
composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.7, 0.45, 0.94);
composer.addPass(bloom);
const finalPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uChroma: { value: 0 }, uFlash: { value: 0 }, uVig: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uChroma, uFlash, uVig; varying vec2 vUv;
    float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*13.0)*43758.5453); }
    void main(){
      vec2 d = (vUv - 0.5);
      vec2 off = d * uChroma * 0.03;
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      float v = smoothstep(0.95, 0.25, length(d * vec2(1.25, 1.0)));
      c *= mix(1.0, v, 0.75 * uVig);
      c += (rnd(vUv * 1000.0) - 0.5) * 0.05;
      c = mix(c, vec3(1.0), uFlash);
      gl_FragColor = vec4(c, 1.0);
    }`,
});
composer.addPass(finalPass);
composer.addPass(new OutputPass());

// ------------------------------------------------------------------ overlay scene (jets flying over the 2D maps)
const oscene = new THREE.Scene();
oscene.environment = scene.environment;
const ocam = new THREE.OrthographicCamera(0, W, 0, -H, -2000, 2000); // y up: screen y = -worldY
const okey = new THREE.DirectionalLight(0xffffff, 2.5); okey.position.set(-0.3, 1, 1); oscene.add(okey);
const ored = new THREE.DirectionalLight(0xff2a1c, 3.5); ored.position.set(1, 0.4, 0.6); oscene.add(ored);
oscene.add(new THREE.AmbientLight(0xffffff, 0.25));
const minis = [];
function mini() {
  const j = buildJet(); j.userData.flames.forEach((f) => (f.visible = false));
  j.userData.radome.visible = false; j.userData.skin.clippingPlanes = [];
  oscene.add(j); minis.push(j); return j;
}

// ------------------------------------------------------------------ helpers
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function setFlames(root, power, t) {
  const U = root.userData;
  U.flames.forEach((f, i) => { f.material.uniforms.uTime.value = t + i * 0.37; f.material.uniforms.uPower.value = power; f.visible = power > 0.01; f.scale.set(0.8 + 0.25 * power, 0.6 + 0.45 * power, 0.8 + 0.25 * power); f.position.x = -0.35 - f.userData.len * f.scale.y / 2; });
  U.burners.forEach((b) => b.material.color.setRGB(0.4 + 0.6 * power, 0.08 + 0.25 * power, 0.03));
}

/*
 state = {
   t, hero: { visible, cam:{pos,target,fov,roll}, jet:{pos,rot:[x,y,z]}, burner, xrayEngine, xrayRadar, radarRings, shield,
              sweep:{pos,intensity}, keyDir, rimDir, flight, chroma, flash, backdrop:{pos,scale,opacity} },
   minis: [{x, y, heading, scale, pitch, opacity}]
 }
*/
function render(st) {
  const t = st.t;
  const h = st.hero;
  renderer.autoClear = true;
  if (h && h.visible) {
    camera.position.copy(v3(h.cam.pos));
    camera.up.set(Math.sin(h.cam.roll || 0), Math.cos(h.cam.roll || 0), 0);
    camera.lookAt(v3(h.cam.target));
    camera.fov = h.cam.fov;
    if (h.cam.shift) camera.setViewOffset(W, H, -h.cam.shift[0], -h.cam.shift[1], W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    hero.position.copy(v3(h.jet.pos));
    hero.rotation.set(h.jet.rot[0], h.jet.rot[1], h.jet.rot[2], 'YZX');
    key.position.copy(v3(h.keyDir)).multiplyScalar(30).add(hero.position); key.target.position.copy(hero.position);
    rim.position.copy(v3(h.rimDir)).multiplyScalar(30).add(hero.position); rim.target.position.copy(hero.position);
    key.intensity = h.keyI ?? 5.5; rim.intensity = h.rimI ?? 3.2;
    sweep.position.copy(v3(h.sweep.pos)); sweep.intensity = h.sweep.intensity;
    setFlames(hero, h.burner, t);
    burnLight.intensity = h.burner * 14;
    burnLight.position.copy(hero.localToWorld(new THREE.Vector3(-9.5, 0, 0)));
    // x-ray modes
    J.engines.forEach((e) => (e.material.opacity = h.xrayEngine * 0.9));
    J.ghost.material.opacity = h.xrayEngine * 0.05;
    J.mats.skin.transparent = h.xrayEngine > 0.01; J.mats.skin.opacity = 1 - 0.75 * h.xrayEngine;
    J.mats.radomeMat.opacity = 1 - 0.92 * h.xrayRadar;
    J.disc.material.opacity = h.xrayRadar * 0.9; J.grid.material.opacity = h.xrayRadar * 0.6;
    const nose = hero.localToWorld(new THREE.Vector3(15.6 - 7.6, -0.2, 0));
    const fwd = new THREE.Vector3(1, 0, 0).applyEuler(hero.rotation);
    rings.forEach((r, i) => {
      const ph = ((h.ringPhase || 0) + i / rings.length) % 1;
      r.position.copy(nose).addScaledVector(fwd, 0.4 + ph * 8);
      r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd);
      r.scale.setScalar(0.5 + ph * 3);
      r.material.opacity = h.radarRings * (1 - ph) * 0.9;
    });
    shield.position.copy(hero.position); shield.rotation.copy(hero.rotation); shield.rotateY(t * 0.25);
    shield.material.opacity = h.shield * 0.35;
    sensors.forEach((s, i) => (s.material.opacity = h.shield * (0.6 + 0.4 * Math.sin(t * 9 + i))));
    J.navs.forEach((n, i) => (n.visible = Math.floor(t * 1.2 + i * 0.3) % 2 === 0));
    // backdrop
    const bd = h.backdrop || { opacity: 0 };
    backdrop.visible = bd.opacity > 0;
    if (backdrop.visible) { backdrop.position.copy(v3(bd.pos)); backdrop.scale.setScalar(bd.scale); backdrop.lookAt(camera.position); backdrop.material.opacity = bd.opacity; }
    // dust drifts with time
    dust.position.set(-t * 0.6, Math.sin(t * 0.2) * 0.5, 0); dust.material.opacity = (h.dust ?? 0.5) * 0.6;
    // flight effects
    const fl = h.flight || 0;
    streaks.material.opacity = fl * 0.55;
    if (fl > 0) {
      const p = streakGeo.attributes.position.array;
      for (let i = 0; i < STREAKS; i++) {
        const [sy, sz, ph] = sseed[i];
        const x = 60 - (((t * 90 + ph * 140) % 140));
        p.set([hero.position.x + x, hero.position.y + sy, hero.position.z + sz, hero.position.x + x + 6, hero.position.y + sy, hero.position.z + sz], i * 6);
      }
      streakGeo.attributes.position.needsUpdate = true;
    }
    clouds.forEach((c) => {
      const u = c.userData;
      const x = 70 - ((t * 55 + u.z * 140) % 140);
      c.position.set(hero.position.x + x, hero.position.y + u.y, hero.position.z + u.x * 0.6);
      c.scale.set(u.s * 1.8, u.s * 0.6, 1);
      c.material.opacity = fl * (u.near ? 0.3 : 0.6);
    });
    finalPass.uniforms.uTime.value = t;
    finalPass.uniforms.uChroma.value = h.chroma || 0;
    finalPass.uniforms.uFlash.value = h.flash || 0;
    bloom.strength = h.bloom ?? 0.7;
    composer.render();
  } else {
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
  }
  // overlay minis (jets flying over the tilted 2D map, seen from above)
  const ms = st.minis || [];
  while (minis.length < ms.length) mini();
  minis.forEach((m, i) => {
    const s = ms[i];
    m.visible = !!s && s.opacity > 0.01;
    if (!m.visible) return;
    m.position.set(s.x, -s.y, 0);
    m.scale.setScalar(s.scale);
    const q = new THREE.Quaternion().setFromAxisAngle(AX, -(s.tilt || 0));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(AZ, -s.heading));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(AX, Math.PI / 2));
    q.multiply(new THREE.Quaternion().setFromAxisAngle(AX, s.bank || 0));
    m.quaternion.copy(q);
    setFlames(m, s.burner ?? 0.7, t);
  });
  if (ms.some((s) => s && s.opacity > 0.01)) {
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(oscene, ocam);
  }
  // screen projections of requested jet-local anchor points (for 2D callouts)
  const out = {};
  if (h && h.visible && st.anchors) {
    hero.updateMatrixWorld(true);
    for (const k in st.anchors) {
      const a = st.anchors[k];
      const v = J.jet.localToWorld(new THREE.Vector3(a[0], a[1], a[2])).project(camera);
      out[k] = [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z < 1];
    }
  }
  return out;
}
const AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);

window.GL = { render, ready: true };
