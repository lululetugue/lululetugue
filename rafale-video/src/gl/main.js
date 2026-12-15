// WebGL layer (9:16). Hero shots: the jet itself is a Cycles render from Blender (one PNG per frame,
// rendered from the very camera/jet state this page computes), composited here with the effects that
// must stay live and beat-synced: afterburner flames, radar waves, Spectra bubble, contrails, clouds,
// speed streaks, bloom and chromatic punch. The same Blender model (rafale.glb) is drawn depth-only so
// those effects hide behind the jet exactly where they should, and drawn plainly for the small jets
// that fly over the maps. window.GL.render(state) is called by app.js once per frame.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const W = 1080, H = 1920;
const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

// deterministic randomness
let seed = 12345; Math.random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ------------------------------------------------------------------ hero scene
const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.4;
const camera = new THREE.PerspectiveCamera(60, W / H, 0.1, 3000);

// full-screen layers: dark-red radial background, then the Blender plate
const screenVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const bgMat = new THREE.ShaderMaterial({
  vertexShader: screenVS, depthTest: false, depthWrite: false, toneMapped: false,
  uniforms: { uC: { value: new THREE.Vector2(0.5, 0.36) }, uK: { value: 1 } },
  fragmentShader: `varying vec2 vUv; uniform vec2 uC; uniform float uK;
    void main(){ vec2 d = (vUv - uC) * vec2(1.0, 1.78); float r = length(d);
      vec3 a = vec3(0.045, 0.0016, 0.0024) * uK, b = vec3(0.006, 0.0, 0.0), c = vec3(0.0016);
      vec3 col = mix(a, b, smoothstep(0.0, 0.6, r)); col = mix(col, c, smoothstep(0.6, 1.2, r));
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
    }`,
});
const bgQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat); bgQuad.frustumCulled = false; bgQuad.renderOrder = -10;
scene.add(bgQuad);
const plateMat = new THREE.ShaderMaterial({
  vertexShader: screenVS, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  uniforms: { map: { value: null } },
  fragmentShader: `varying vec2 vUv; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, vUv); }`,
});
const plate = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), plateMat);
plate.frustumCulled = false; plate.renderOrder = -5; plate.visible = false;
scene.add(plate);

// backdrop glow (red radial behind the jet)
function radialTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d'); const gr = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  gr.addColorStop(0, inner); gr.addColorStop(1, outer); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const glowTex = radialTex('rgba(255,30,20,0.55)', 'rgba(255,0,0,0)');
const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, depthTest: false, fog: false }));
backdrop.renderOrder = -8; scene.add(backdrop);

// afterburner: nested additive cones with an animated shader + shock diamonds
const flameVS = `uniform float uLen; varying float vAlong; varying vec3 vN; varying vec3 vV;
void main(){ vAlong = 0.5 - position.y / uLen; vec4 mv = modelViewMatrix * vec4(position,1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const flameFS = `uniform float uTime; uniform float uPower; uniform vec3 uColA; uniform vec3 uColB; varying float vAlong; varying vec3 vN; varying vec3 vV;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){
  float along = clamp(vAlong, 0.0, 1.0);
  float flick = 0.88 + 0.12*sin(uTime*57.0 + along*23.0) * (0.5 + h(floor(uTime*30.0)));
  float facing = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);
  float a = pow(along, 1.7) * flick * uPower * facing;
  vec3 col = mix(uColB, uColA, pow(along, 2.5));
  gl_FragColor = vec4(col * a * 1.3, a);
}`;
const NOZ = -1.0; // nozzle exit (jet-local x)
function flameSet(z, parent) {
  const out = [];
  for (const [r, len, a, b] of [[0.42, 7.0, [1, 0.35, 0.18], [0.9, 0.04, 0.01]], [0.3, 4.5, [1, 0.7, 0.5], [1, 0.15, 0.05]], [0.18, 2.2, [0.85, 0.9, 1], [1, 0.55, 0.3]]]) {
    const m = new THREE.ShaderMaterial({
      vertexShader: flameVS, fragmentShader: flameFS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uLen: { value: len }, uTime: { value: 0 }, uPower: { value: 0 }, uColA: { value: new THREE.Color(...a) }, uColB: { value: new THREE.Color(...b) } },
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, len, 40, 12, true), m);
    cone.rotation.z = Math.PI / 2; cone.position.set(NOZ - len / 2, 0.02, z); cone.userData.len = len;
    parent.add(cone); out.push(cone);
  }
  return out;
}
const dotTex = radialTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
function diamondSet(z, parent) {
  const out = [];
  for (let k = 0; k < 5; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xffd0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.position.set(NOZ - 0.5 - k * 0.8, 0.02, z); s.userData.k = k;
    parent.add(s); out.push(s);
  }
  return out;
}

// the jet: glTF exported by tools/blender/build_rafale.py
let proto = null, hero = null, J = null;
const DEPTH = new THREE.MeshBasicMaterial({ colorWrite: false });
function cloneJet(depthOnly) {
  const root = proto.clone(true);
  const model = root.getObjectByName('model');
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (depthOnly) { o.material = DEPTH; o.renderOrder = -1; return; }
    o.material = o.material.clone();
    if (o.material.map && o.material.transparent) { o.material.depthWrite = false; o.material.polygonOffset = true; o.material.polygonOffsetFactor = -2; }
    if (/canopy/.test(o.material.name)) { o.material = new THREE.MeshPhysicalMaterial({ color: 0x3a2808, metalness: 0.85, roughness: 0.1 }); }
  });
  const flames = [], diamonds = [];
  for (const z of [0.5, -0.5]) { flames.push(...flameSet(z, model)); diamonds.push(...diamondSet(z, model)); }
  root.userData = { model, flames, diamonds };
  return root;
}
const loaded = new GLTFLoader().loadAsync('rafale.glb').then((gltf) => {
  proto = gltf.scene.getObjectByName('rafale');
  hero = cloneJet(true); scene.add(hero);
  J = hero.userData;
  return true;
});

// dust motes
const DUST = 700;
const dustGeo = new THREE.BufferGeometry();
const dpos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) { dpos[i * 3] = (Math.random() - 0.5) * 80; dpos[i * 3 + 1] = (Math.random() - 0.5) * 60; dpos[i * 3 + 2] = (Math.random() - 0.5) * 80; }
dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.06, map: dotTex, transparent: true, depthWrite: false, color: 0xff6050, blending: THREE.AdditiveBlending, opacity: 0.3 }));
scene.add(dust);

// speed streaks + clouds for the flight shots
const STREAKS = 500;
const streakGeo = new THREE.BufferGeometry();
const spos = new Float32Array(STREAKS * 6);
const sseed = Array.from({ length: STREAKS }, () => [(Math.random() - 0.5) * 60, (Math.random() - 0.5) * 70, Math.random()]);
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
for (let i = 0; i < 30; i++) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: ctex, color: 0xd0a8a0, transparent: true, depthWrite: false, opacity: 0 }));
  const near = i % 3 === 0;
  s.userData = near ? { x: (Math.random() < 0.5 ? -1 : 1) * (22 + Math.random() * 20), y: -6 + Math.random() * 12, z: Math.random(), s: 10 + Math.random() * 10, near }
    : { x: (Math.random() - 0.5) * 120, y: -14 - Math.random() * 20, z: Math.random(), s: 16 + Math.random() * 22, near };
  scene.add(s); clouds.push(s);
}

// radar: expanding rings + additive beam out of the nose
const rings = [];
for (let i = 0; i < 4; i++) {
  const r = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 64), new THREE.MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  scene.add(r); rings.push(r);
}
const beamMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uA: { value: 0 }, uT: { value: 0 } },
  vertexShader: `varying float vY; varying vec3 vN; varying vec3 vV; void main(){ vY = uv.y; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uA, uT; varying float vY; varying vec3 vN; varying vec3 vV;
    void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 1.5); float bands = 0.6 + 0.4*sin(vY*40.0 - uT*18.0);
      float a = uA * vY * vY * f * bands; gl_FragColor = vec4(vec3(1.0, 0.12, 0.08)*a, a); }`,
});
const beam = new THREE.Mesh(new THREE.ConeGeometry(2.6, 12, 48, 1, true), beamMat);
scene.add(beam);
// Spectra bubble: fresnel shell, hex sheen, and a wave sweeping over it on every beat
const shieldMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uA: { value: 0 }, uWave: { value: 0 } },
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform float uA, uWave; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.2);
      float hex = step(0.94, max(abs(sin(vP.x*16.0)), abs(sin((vP.y+vP.z)*16.0))));
      float w = exp(-pow((vP.x*0.5+0.5) - uWave, 2.0) * 60.0);
      float a = uA * (f*0.9 + hex*0.1 + w*0.7);
      gl_FragColor = vec4(vec3(1.0, 0.15, 0.1)*a + vec3(1.0)*w*uA*0.25, a); }`,
});
const shield = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), shieldMat);
shield.scale.set(10, 4.8, 7.5); scene.add(shield);

// wingtip contrails (ribbons rebuilt every frame from past wingtip positions)
const TRAIL_N = 24;
function ribbon() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2 * 3), 3));
  g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 2), 1));
  const idx = []; for (let i = 0; i < TRAIL_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(1.0, 0.95, 0.92)*vA, vA); }` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
const trails = [ribbon(), ribbon()];
const TIPS = [new THREE.Vector3(2.2 - 7.6, -0.22, 5.45), new THREE.Vector3(2.2 - 7.6, -0.22, -5.45)];

// ------------------------------------------------------------------ post-processing
const composer = new EffectComposer(renderer);
composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.7, 0.45, 0.9);
composer.addPass(bloom);
const finalPass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uChroma: { value: 0 }, uFlash: { value: 0 }, uVig: { value: 1 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uChroma, uFlash, uVig; varying vec2 vUv;
    void main(){
      vec2 d = (vUv - 0.5);
      vec2 off = d * uChroma * 0.03;
      vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
      float v = smoothstep(0.95, 0.25, length(d * vec2(1.0, 1.25)));
      c *= mix(1.0, v, 0.7 * uVig);
      c = mix(c, vec3(1.0), uFlash);
      gl_FragColor = vec4(c, 1.0);
    }`,
});
composer.addPass(finalPass);
composer.addPass(new OutputPass());

// ------------------------------------------------------------------ overlay scene (jets flying over the 2D maps)
const oscene = new THREE.Scene();
oscene.environment = scene.environment;
oscene.environmentIntensity = 0.6;
const ocam = new THREE.OrthographicCamera(0, W, 0, -H, -2000, 2000); // y up: screen y = -worldY
const okey = new THREE.DirectionalLight(0xffffff, 3.0); okey.position.set(-0.3, 1, 1); oscene.add(okey);
const ored = new THREE.DirectionalLight(0xff2a1c, 3.0); ored.position.set(1, 0.4, 0.6); oscene.add(ored);
oscene.add(new THREE.AmbientLight(0xffffff, 0.4));
const minis = [];
function mini() { const j = cloneJet(false); oscene.add(j); minis.push(j); return j; }

// ------------------------------------------------------------------ Blender plates
let plateTex = null, plateIdx = -1;
const loader = new THREE.TextureLoader();
function prepare(idx, dir) {
  if (idx === plateIdx) return Promise.resolve(true);
  return new Promise((res) => {
    loader.load(`${dir}/f_${String(idx).padStart(5, '0')}.png`, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      if (plateTex) plateTex.dispose();
      plateTex = tex; plateIdx = idx; res(true);
    }, undefined, () => { if (plateTex) plateTex.dispose(); plateTex = null; plateIdx = -1; res(false); });
  });
}

// ------------------------------------------------------------------ helpers
const v3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
function setFlames(root, power, t) {
  const U = root.userData;
  U.flames.forEach((f, i) => {
    f.material.uniforms.uTime.value = t + i * 0.37; f.material.uniforms.uPower.value = power; f.visible = power > 0.01;
    f.scale.set(0.8 + 0.25 * power, 0.6 + 0.45 * power, 0.8 + 0.25 * power); f.position.x = NOZ - f.userData.len * f.scale.y / 2;
  });
  U.diamonds.forEach((d) => {
    const k = d.userData.k;
    d.visible = power > 0.3;
    d.material.opacity = Math.max(0, power - 0.3) * (0.9 - k * 0.15) * (0.75 + 0.25 * Math.sin(t * 40 + k * 2));
    const s = (0.55 - k * 0.06) * (0.8 + 0.4 * power); d.scale.set(s * 1.6, s, 1);
  });
}
function setCamera(cam, c) {
  cam.position.copy(v3(c.pos));
  cam.up.set(Math.sin(c.roll || 0), Math.cos(c.roll || 0), 0);
  cam.lookAt(v3(c.target));
  cam.fov = c.fov;
  if (c.shift) cam.setViewOffset(W, H, -c.shift[0], -c.shift[1], W, H); else cam.clearViewOffset();
  cam.updateProjectionMatrix();
}
const pose = new THREE.Object3D();
function setPose(obj, p) { obj.position.copy(v3(p.pos)); obj.rotation.set(p.rot[0], p.rot[1], p.rot[2], 'YZX'); }

function render(st) {
  const t = st.t;
  const h = st.hero;
  renderer.autoClear = true;
  if (h && h.visible) {
    setCamera(camera, h.cam);
    setPose(hero, h.jet);
    plate.visible = !!(plateTex && st.usePlate);
    plateMat.uniforms.map.value = plateTex;
    bgMat.uniforms.uK.value = h.bgK ?? 1;
    setFlames(hero, h.burner, t);
    hero.updateMatrixWorld(true);
    const nose = J.model.localToWorld(new THREE.Vector3(15.6, -0.2, 0));
    const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(hero.quaternion);
    rings.forEach((r, i) => {
      const ph = ((h.ringPhase || 0) + i / rings.length) % 1;
      r.position.copy(nose).addScaledVector(fwd, 0.4 + ph * 8);
      r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), fwd);
      r.scale.setScalar(0.5 + ph * 3);
      r.material.opacity = h.radarRings * (1 - ph) * 0.9;
    });
    beam.visible = h.radarRings > 0.01;
    beam.position.copy(nose).addScaledVector(fwd, 6.2);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), fwd);
    beamMat.uniforms.uA.value = h.radarRings * 0.5; beamMat.uniforms.uT.value = t;
    shield.position.copy(hero.position); shield.quaternion.copy(hero.quaternion);
    shield.visible = h.shield > 0.01;
    shieldMat.uniforms.uA.value = h.shield * 0.5; shieldMat.uniforms.uWave.value = h.shieldWave ?? 0;
    const bd = h.backdrop || { opacity: 0 };
    backdrop.visible = bd.opacity > 0;
    if (backdrop.visible) { backdrop.position.copy(v3(bd.pos)); backdrop.scale.setScalar(bd.scale); backdrop.lookAt(camera.position); backdrop.material.opacity = bd.opacity; }
    dust.position.set(-t * 0.6, Math.sin(t * 0.2) * 0.5, 0); dust.material.opacity = (h.dust ?? 0.5) * 0.5;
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
      c.material.opacity = fl * (u.near ? 0.35 : 0.7);
    });
    // contrails: past wingtip positions, blown aft by the airflow
    const tr = h.trail || [];
    trails.forEach((rb, side) => {
      rb.visible = tr.length > 1 && (h.trailA ?? 0) > 0.01;
      if (!rb.visible) return;
      const Pa = rb.geometry.attributes.position.array, Aa = rb.geometry.attributes.alpha.array;
      const pts = [];
      for (let i = 0; i < TRAIL_N; i++) {
        const s = tr[Math.min(tr.length - 1, i)];
        setPose(pose, s); pose.updateMatrixWorld(true);
        const back = new THREE.Vector3(-1, 0, 0).applyQuaternion(pose.quaternion).multiplyScalar(s.age * (h.trailSpeed ?? 70));
        pts.push(TIPS[side].clone().applyMatrix4(pose.matrixWorld).add(back));
      }
      for (let i = 0; i < TRAIL_N; i++) {
        const a = pts[i], b = pts[Math.min(TRAIL_N - 1, i + 1)], c0 = pts[Math.max(0, i - 1)];
        const dir = b.clone().sub(c0).normalize();
        const view = a.clone().sub(camera.position).normalize();
        const n = dir.clone().cross(view).normalize().multiplyScalar(0.06 + i * 0.012);
        Pa.set([a.x + n.x, a.y + n.y, a.z + n.z, a.x - n.x, a.y - n.y, a.z - n.z], i * 6);
        Aa[i * 2] = Aa[i * 2 + 1] = (h.trailA ?? 0) * Math.pow(1 - i / TRAIL_N, 1.5) * Math.min(1, i / 2);
      }
      rb.geometry.attributes.position.needsUpdate = true; rb.geometry.attributes.alpha.needsUpdate = true;
    });
    finalPass.uniforms.uChroma.value = h.chroma || 0;
    finalPass.uniforms.uFlash.value = h.flash || 0;
    bloom.strength = h.bloom ?? 0.6;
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
  // screen projections of jet-local anchor points (for 2D callouts)
  const out = {};
  if (h && h.visible && st.anchors) {
    hero.updateMatrixWorld(true);
    for (const k in st.anchors) {
      const a = st.anchors[k];
      const v = J.model.localToWorld(new THREE.Vector3(a[0], a[1], a[2])).project(camera);
      out[k] = [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z < 1];
    }
  }
  return out;
}
const AX = new THREE.Vector3(1, 0, 0), AZ = new THREE.Vector3(0, 0, 1);

window.GL = { render, prepare, ready: loaded };
