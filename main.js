/* =====================================================================
   DEEP SPACE HABITAT — MODULE 7
   Futuristic spaceship bedroom / living quarters for Meta Quest 3
   Three.js + WebXR · procedural geometry & textures · no build step
   ---------------------------------------------------------------------
   Sections:
     1. Config, state & registries
     2. Renderer / scene / camera rig
     3. Texture & material helpers
     4. Space exterior (nebula sky, stars, planet, shooting stars)
     5. Room architecture (walls, window, ceiling, ladder)
     6. Bedroom (platform bed, bedding, headboard, underglow)
     7. Console station + control pedestal (animated displays)
     8. Lighting & presets
     9. Controllers, interaction & locomotion
    10. Audio · main loop · desktop fallback
===================================================================== */

import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ===================== 1. CONFIG / STATE ============================ */

const ROOM = { w: 6.0, d: 5.4, h: 2.9 };            // interior size (metres)
// Panoramic window opening in the front wall (z = -d/2)
const WIN  = { xMin: -2.35, xMax: 2.35, yMin: 0.45, yMax: 2.70 };

// Interior lighting moods cycled by the pedestal MODE button
const PRESETS = [
  { name: 'BLUE',   strip: 0x3f8cff, underA: 0x3d6bff, underB: 0x8a4dff, hemi: 0x25375e, dir: 0x7fb4ff },
  { name: 'PURPLE', strip: 0xa15cff, underA: 0x9040ff, underB: 0xd94fff, hemi: 0x3a2666, dir: 0xb49bff },
  { name: 'WARM',   strip: 0xffab5e, underA: 0xff8a4d, underB: 0xffc46b, hemi: 0x503a24, dir: 0xcfaeFF },
];
const WINDOW_LEVELS = [0.35, 0.65, 1.0, 1.35];      // exterior brightness steps
const BRIGHT_LEVELS = [0.6, 1.0, 1.5];              // interior brightness steps

const state = { lightMode: 0, winLevel: 2, brightLevel: 1, displaysOn: true };

// Registries populated by the builders below
const ledStripMats = [];      // accent strips recoloured per lighting preset
const blinkLeds    = [];      // { mat, base, speed, phase } status lights
const holoPanels   = [];      // holographic planes (bob + flicker)
const windowGlows  = [];      // additive glow planes scaled by window level
let nebulaUniforms = null;    // exterior sky shader uniforms
let dirLight, hemiLight, underA, underB, warmPoint, consoleRed;

/* ===================== 2. RENDERER / SCENE / RIG ==================== */

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;                                   // WebXR on Quest 3
if (renderer.xr.setFoveation) renderer.xr.setFoveation(1.0);  // Quest perf: foveated rendering
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;                 // single small shadow map only
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x02040a);
// Very subtle haze — sells volumetric mood without post-processing
scene.fog = new THREE.FogExp2(0x070b16, 0.035);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 400);
camera.position.set(0, 1.6, 0);          // desktop eye-height (XR overrides via local-floor)
camera.rotation.order = 'YXZ';

// Player rig ("dolly"): locomotion moves this group; headset/controllers are children
const rig = new THREE.Group();
rig.position.set(0, 0, 1.95);            // spawn near the foot of the bed, facing window
scene.add(rig);
rig.add(camera);

document.body.appendChild(VRButton.createButton(renderer));

// ---------- XR controllers (Quest Touch models + pointer rays) -------
const controllerModelFactory = new XRControllerModelFactory();
const controllers = [];

for (let i = 0; i < 2; i++) {
  const controller = renderer.xr.getController(i);
  // Pointer ray used for hover / selection feedback
  const rayGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1),
  ]);
  const ray = new THREE.Line(rayGeo, new THREE.LineBasicMaterial({
    color: 0x6fd3ff, transparent: true, opacity: 0.55,
  }));
  ray.scale.z = 4;
  controller.add(ray);
  controller.userData.ray = ray;
  rig.add(controller);

  const grip = renderer.xr.getControllerGrip(i);
  grip.add(controllerModelFactory.createControllerModel(grip)); // real Quest model when available
  rig.add(grip);

  controllers.push({ obj: controller, hover: null });
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ===================== 3. TEXTURE / MATERIAL HELPERS ================ */

// Soft radial-gradient texture reused for fake-bloom glow planes (cheap "bloom" on Quest)
function makeGlowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
const glowTex = makeGlowTexture();

function addGlow(parent, color, scale, pos, opacity = 0.3) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: glowTex, color, transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    })
  );
  m.scale.setScalar(scale);
  m.position.copy(pos);
  parent.add(m);
  return m;
}

// Dark polished floor with faint panel seams + micro-noise (procedural)
function makeFloorTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#11141c'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {                       // micro speckle noise
    const v = 14 + Math.random() * 22;
    ctx.fillStyle = `rgba(${v},${v + 3},${v + 8},0.5)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5);
  }
  for (let i = 0; i <= 4; i++) {                         // panel seams + bevel highlight
    const p = i * 128;
    ctx.strokeStyle = '#05070c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,140,170,0.10)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(p + 2, 0); ctx.lineTo(p + 2, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p + 2); ctx.lineTo(512, p + 2); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2.7);
  t.anisotropy = 4;
  return t;
}

// Shared materials — small palette keeps shader permutations low for Quest
const MAT = {
  wallDark: new THREE.MeshStandardMaterial({ color: 0x1b202a, metalness: 0.55, roughness: 0.6 }),
  panelA:   new THREE.MeshStandardMaterial({ color: 0x232937, metalness: 0.65, roughness: 0.48 }),
  panelB:   new THREE.MeshStandardMaterial({ color: 0x1a1f2b, metalness: 0.6, roughness: 0.55 }),
  trim:     new THREE.MeshStandardMaterial({ color: 0x39404f, metalness: 0.85, roughness: 0.35 }),
  beam:     new THREE.MeshStandardMaterial({ color: 0x161a23, metalness: 0.7, roughness: 0.5 }),
  pipe:     new THREE.MeshStandardMaterial({ color: 0x2b3140, metalness: 0.8, roughness: 0.4 }),
  fabricNavy:   new THREE.MeshStandardMaterial({ color: 0x1c2742, roughness: 0.96 }),
  duvet:        new THREE.MeshStandardMaterial({ color: 0x18203a, roughness: 1.0 }),
  pillowA:      new THREE.MeshStandardMaterial({ color: 0x39456b, roughness: 0.95 }),
  pillowB:      new THREE.MeshStandardMaterial({ color: 0x707aa8, roughness: 0.95 }),
  accentPillow: new THREE.MeshStandardMaterial({ color: 0x5c3d8f, roughness: 0.92 }),
};

// Emissive strip material factory (Basic = zero lighting cost, reads as LED)
function ledMat(color) { return new THREE.MeshBasicMaterial({ color }); }
function addStrip(parent, w, h, d, pos, color = PRESETS[0].strip, register = true) {
  const mat = ledMat(color);
  if (register) ledStripMats.push(mat);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.copy(pos);
  parent.add(mesh);
  return mesh;
}

// Rivets — one InstancedMesh at the end keeps draw calls tiny
const rivetPts = [];
function addRivet(x, y, z) { rivetPts.push(new THREE.Vector3(x, y, z)); }
function buildRivets(parent) {
  const geo = new THREE.IcosahedronGeometry(0.014, 0);
  const mat = new THREE.MeshStandardMaterial({ color: 0x59616f, metalness: 0.9, roughness: 0.35 });
  const inst = new THREE.InstancedMesh(geo, mat, rivetPts.length);
  const m4 = new THREE.Matrix4();
  rivetPts.forEach((p, i) => { m4.setPosition(p); inst.setMatrixAt(i, m4); });
  inst.instanceMatrix.needsUpdate = true;
  parent.add(inst);
}

/* ===================== 4. SPACE EXTERIOR ============================ */

const spaceGroup = new THREE.Group();     // everything visible through the window
scene.add(spaceGroup);

// ---- Nebula sky dome: procedural fbm shader, slow drift, no textures --
function buildNebulaSky() {
  const uniforms = {
    uTime:       { value: 0 },
    uBrightness: { value: WINDOW_LEVELS[state.winLevel] },
    uMood:       { value: 0 },            // shifts palette toward magenta with lighting mode
  };
  nebulaUniforms = uniforms;

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uBrightness; uniform float uMood;
      varying vec3 vDir;

      float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float noise(vec3 p) {
        vec3 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) {
        float a = 0.5, s = 0.0;
        for (int k = 0; k < 4; k++) { s += a * noise(p); p *= 2.03; a *= 0.5; }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float t = uTime * 0.010;                       // very slow drift
        vec3 q = d * 3.0 + vec3(t, t * 0.6, -t * 0.4);

        // domain-warped fbm -> billowing nebula clouds
        float warp = fbm(q * 1.7);
        float n    = fbm(q + warp * 0.85);

        // faint galactic band across the sky for depth
        float bandAxis = dot(d, normalize(vec3(0.35, 0.85, -0.25)));
        float band = smoothstep(0.42, 0.0, abs(bandAxis));

        float cloud = pow(smoothstep(0.42, 0.9, n), 1.6) * (0.55 + band * 1.3);
        float core  = pow(smoothstep(0.62, 0.97, n), 3.0);

        vec3 blue    = vec3(0.09, 0.21, 0.55);
        vec3 purple  = vec3(0.42, 0.17, 0.68);
        vec3 magenta = vec3(0.72, 0.22, 0.58);

        float hueMix = fbm(q * 0.5 + 7.0);
        vec3 base = mix(blue, purple, hueMix);
        base = mix(base, magenta, uMood * 0.45 * (0.4 + 0.6 * fbm(d * 2.0 - t)));

        // deep-space black between clouds; bright cores inside them
        vec3 col = base * cloud + vec3(0.85, 0.92, 1.0) * core * 0.7;
        col *= uBrightness;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), mat);
  spaceGroup.add(sky);
}

// ---- Star layers: custom point shader with twinkle + size attenuation --
function buildStarLayer(count, rMin, rMax) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const siz = new Float32Array(count);
  const pha = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    // random point on shell, biased away from straight down
    const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2;
    const r = rMin + Math.pow(Math.random(), 0.7) * (rMax - rMin);
    const s = Math.sqrt(1 - u * u);
    pos[i * 3]     = r * s * Math.cos(th);
    pos[i * 3 + 1] = r * Math.abs(u) * 0.9 - r * 0.15;
    pos[i * 3 + 2] = r * s * Math.sin(th);
    // mostly white/blue, a few warm giants
    const warm = Math.random() < 0.08;
    const b = 0.5 + Math.random() * 0.5;
    col[i * 3]     = b * (warm ? 1.0 : 0.75 + Math.random() * 0.2);
    col[i * 3 + 1] = b * (warm ? 0.8 : 0.82 + Math.random() * 0.18);
    col[i * 3 + 2] = b * (warm ? 0.65 : 1.0);
    siz[i] = (Math.random() < 0.04) ? 3.5 + Math.random() * 3 : 1.0 + Math.random() * 1.8;
    pha[i] = Math.random() * Math.PI * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aColor',   new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize',    new THREE.BufferAttribute(siz, 1));
  geo.setAttribute('aPhase',   new THREE.BufferAttribute(pha, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uBrightness: { value: WINDOW_LEVELS[state.winLevel] } },
    vertexShader: /* glsl */`
      attribute vec3 aColor; attribute float aSize; attribute float aPhase;
      uniform float uTime;
      varying vec3 vColor; varying float vTw;
      void main() {
        vColor = aColor;
        vTw = 0.72 + 0.28 * sin(uTime * (1.5 + fract(aPhase) * 2.0) + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = aSize * (340.0 / -mv.z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uBrightness;
      varying vec3 vColor; varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.08, d);
        gl_FragColor = vec4(vColor * vTw * uBrightness, a * vTw);
      }`,
  });
  return new THREE.Points(geo, mat);
}

// ---- Banded gas planet + ring + moon (baked canvas shading — no lights) --
function makePlanetTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const ctx = c.getContext('2d');
  for (let y = 0; y < 256; y++) {                        // latitude bands, cold tones
    const n = Math.sin(y * 0.11) * 0.5 + Math.sin(y * 0.031 + 2.0) * 0.5;
    ctx.fillStyle = `rgb(${(40 + n * 26) | 0},${(70 + n * 34) | 0},${(130 + n * 50) | 0})`;
    ctx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 60; i++) {                         // storm smudges
    ctx.fillStyle = `rgba(${180 + Math.random() * 60 | 0},${200 + Math.random() * 40 | 0},255,${Math.random() * 0.07})`;
    ctx.beginPath();
    ctx.ellipse(Math.random() * 512, Math.random() * 256,
                30 + Math.random() * 90, 4 + Math.random() * 8, 0, 0, 7);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

function buildPlanet() {
  const g = new THREE.Group();
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(7, 40, 28),
    new THREE.MeshBasicMaterial({ map: makePlanetTexture(), fog: false })
  );
  g.add(planet);
  // thin atmosphere rim (backside additive shell)
  const rim = new THREE.Mesh(
    new THREE.SphereGeometry(7.35, 40, 28),
    new THREE.MeshBasicMaterial({
      color: 0x6fa0ff, transparent: true, opacity: 0.16, side: THREE.BackSide,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  g.add(rim);
  // faint ring system
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(9.5, 14.5, 64),
    new THREE.MeshBasicMaterial({
      color: 0x8fb4ff, transparent: true, opacity: 0.20, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  ring.rotation.x = Math.PI / 2 - 0.35;
  g.add(ring);
  const halo = addGlow(g, 0x4a6fd8, 30, new THREE.Vector3(0, 0, -1), 0.10); // bloom halo
  halo.material.fog = false;                             // keep it visible at distance
  g.position.set(-26, 7, -95);
  spaceGroup.add(g);

  const moon = new THREE.Mesh(                                 // companion moon
    new THREE.SphereGeometry(1.8, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x9aa7bd, fog: false })
  );
  moon.position.set(19, 13, -80);
  spaceGroup.add(moon);
  return { planetG: g, moon };
}

// ---- Shooting stars: small pool of additive line segments -------------
const shootingStars = [];
function buildShootingStars() {
  for (let i = 0; i < 3; i++) {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(), new THREE.Vector3(1, 0, 0),
    ]);
    const mesh = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: 0xd8ecff, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    }));
    spaceGroup.add(mesh);
    shootingStars.push({
      mesh, active: false, t: -Math.random() * 8, dur: 0.9, wait: Math.random() * 6,
      from: new THREE.Vector3(), dir: new THREE.Vector3(), len: 14, tail: 5,
    });
  }
}
function respawnShootingStar(s) {
  const th = (Math.random() - 0.5) * Math.PI * 1.2;       // launch across upper sky
  s.from.set(Math.sin(th) * 70, 34 + Math.random() * 40, -60 - Math.cos(th) * 60);
  s.dir.set((Math.random() - 0.5), -0.45 - Math.random() * 0.4, (Math.random() - 0.5)).normalize();
  s.len = 12 + Math.random() * 16;
  s.tail = 3 + Math.random() * 5;
  s.dur = 0.7 + Math.random() * 0.8;
  s.active = true;
}

let starLayersNear, starLayersFar, planetRef;
function buildSpace() {
  buildNebulaSky();
  // two depth layers rotate at different rates -> subtle parallax drift
  starLayersNear = buildStarLayer(3500, 45, 85);
  starLayersFar  = buildStarLayer(4200, 95, 165);
  spaceGroup.add(starLayersNear, starLayersFar);
  planetRef = buildPlanet();
  buildShootingStars();
}

const _headPos = new THREE.Vector3();
function updateSpace(t, dt) {
  nebulaUniforms.uTime.value = t;
  starLayersNear.material.uniforms.uTime.value = t;
  starLayersFar.material.uniforms.uTime.value  = t;
  starLayersNear.rotation.y += dt * 0.0035;               // slow cosmic drift
  starLayersFar.rotation.y  -= dt * 0.0016;

  camera.getWorldPosition(_headPos);
  // keep the dome centred on the viewer so it never clips while walking
  spaceGroup.position.x = _headPos.x * 0.85;
  spaceGroup.position.z = _headPos.z * 0.85 + 2;

  if (planetRef) {                                        // planet/moon drift slowly
    planetRef.planetG.rotation.y += dt * 0.01;
    planetRef.planetG.position.x = -26 + Math.sin(t * 0.008) * 3.5;
    planetRef.moon.position.y = 13 + Math.sin(t * 0.02) * 0.8;
  }

  for (const s of shootingStars) {                        // shooting-star cycle
    if (!s.active) {
      s.wait += dt;
      if (s.wait > 4 + Math.random() * 6) { respawnShootingStar(s); s.wait = 0; }
      continue;
    }
    const p = (s.t += dt) / s.dur;
    if (p >= 1) { s.active = false; s.mesh.material.opacity = 0; continue; }
    const head = s.from.clone().addScaledVector(s.dir, s.len * p);
    const tail = head.clone().addScaledVector(s.dir, -s.tail * Math.sin(Math.PI * p));
    const attr = s.mesh.geometry.attributes.position;
    attr.setXYZ(0, tail.x, tail.y, tail.z);
    attr.setXYZ(1, head.x, head.y, head.z);
    attr.needsUpdate = true;
    s.mesh.material.opacity = Math.sin(Math.PI * p) * 0.9;
  }
}

/* ===================== 5. ROOM ARCHITECTURE ========================= */

const room = new THREE.Group();
scene.add(room);

// ---- Floor / ceiling -------------------------------------------------
function buildShell() {
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(ROOM.w, ROOM.d),
    new THREE.MeshStandardMaterial({ map: makeFloorTexture(), metalness: 0.75, roughness: 0.32 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  room.add(floor);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(ROOM.w, ROOM.d), MAT.wallDark);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = ROOM.h;
  room.add(ceil);

  // illuminated floor-edge strips along side & back walls (accent colour)
  const hw = ROOM.w / 2 - 0.1, hd = ROOM.d / 2 - 0.1;
  addStrip(room, 0.035, 0.03, ROOM.d - 0.4, new THREE.Vector3(-hw, 0.02, 0));
  addStrip(room, 0.035, 0.03, ROOM.d - 0.4, new THREE.Vector3( hw, 0.02, 0));
  addStrip(room, ROOM.w - 0.4, 0.03, 0.035, new THREE.Vector3(0, 0.02, hd));
}

// ---- Walls with recessed industrial panel grid ------------------------
function buildWalls() {
  const T = 0.1;                                          // wall thickness
  const hw = ROOM.w / 2, hd = ROOM.d / 2;

  const back = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, ROOM.h, T), MAT.wallDark);
  back.position.set(0, ROOM.h / 2, hd + T / 2);           // back wall (z = +hd)
  room.add(back);

  for (const s of [-1, 1]) {                              // side walls x = ±hw
    const wall = new THREE.Mesh(new THREE.BoxGeometry(T, ROOM.h, ROOM.d), MAT.wallDark);
    wall.position.set(s * (hw + T / 2), ROOM.h / 2, 0);
    room.add(wall);
  }

  // front wall — built AROUND the panoramic window opening
  const zf = -hd - T / 2;
  const sill = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, WIN.yMin, T), MAT.wallDark);
  sill.position.set(0, WIN.yMin / 2, zf);                 // below-window segment
  room.add(sill);

  const headH = ROOM.h - WIN.yMax;
  const header = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, headH, T), MAT.wallDark);
  header.position.set(0, WIN.yMax + headH / 2, zf);       // above-window header
  room.add(header);

  const segW = hw - Math.abs(WIN.xMin);                   // narrow side segments
  for (const s of [-1, 1]) {
    const wSeg = new THREE.Mesh(new THREE.BoxGeometry(segW, WIN.yMax - WIN.yMin, T), MAT.wallDark);
    wSeg.position.set(s * (hw + Math.abs(WIN.xMin)) / 2, (WIN.yMax + WIN.yMin) / 2, zf);
    room.add(wSeg);
  }

  // ---- Recessed panel grid on side & back walls (instanced, 3 tones) --
  const panels = [];                                      // {p, rY, s:[w,h]}
  const rows = [0.62, 1.42, 2.22];
  for (const y of rows)                                   // side walls: grid along z
    for (let zi = -2; zi <= 2; zi++) {
      panels.push({ p: new THREE.Vector3(-hw + 0.05, y, zi * 1.05), rY: Math.PI / 2, s: [0.95, 0.7] });
      panels.push({ p: new THREE.Vector3( hw - 0.05, y, zi * 1.05), rY: Math.PI / 2, s: [0.95, 0.7] });
    }
  for (const y of rows)                                   // back wall grid along x
    for (let xi = -2; xi <= 2; xi++) {
      if (y === 1.42 && xi === -1) continue;              // gap where the door goes
      panels.push({ p: new THREE.Vector3(xi * 1.1, y, hd - 0.05), rY: 0, s: [1.0, 0.7] });
    }

  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.035), MAT.panelA, panels.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3();
  const tones = [new THREE.Color(0x262d3c), new THREE.Color(0x1b2130), new THREE.Color(0x2e3547)];
  panels.forEach((pn, i) => {
    q.setFromEuler(e.set(0, pn.rY, 0));
    sc.set(pn.s[0], pn.s[1], 1);
    m4.compose(pn.p, q, sc);
    inst.setMatrixAt(i, m4);
    inst.setColorAt(i, tones[i % 3]);                     // per-instance variation
  });
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  room.add(inst);

  // rivets around every panel corner + window frame + beams
  for (const pn of panels) {
    const hx = pn.s[0] / 2 - 0.06, hy = pn.s[1] / 2 - 0.05;
    const dx = Math.cos(pn.rY), dz = -Math.sin(pn.rY);   // panel local x-axis in world
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      addRivet(pn.p.x + dx * hx * sx, pn.p.y + hy * sy, pn.p.z + dz * hx * sx);
    }
  }
}

// ---- Panoramic window: metallic frame, mullions, chamfers, glass ------
function buildWindow() {
  const zf = -ROOM.d / 2;
  const wW = WIN.xMax - WIN.xMin, wH = WIN.yMax - WIN.yMin;
  const cx = (WIN.xMax + WIN.xMin) / 2, cy = (WIN.yMax + WIN.yMin) / 2;

  // main frame members
  const mk = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), MAT.trim);
    m.position.set(x, y, z); room.add(m); return m;
  };
  mk(wW + 0.34, 0.16, 0.20, cx, WIN.yMin - 0.02, zf);     // bottom rail
  mk(wW + 0.34, 0.16, 0.20, cx, WIN.yMax + 0.02, zf);     // top rail
  mk(0.16, wH + 0.30, 0.20, WIN.xMin - 0.05, cy, zf);     // left jamb
  mk(0.16, wH + 0.30, 0.20, WIN.xMax + 0.05, cy, zf);     // right jamb

  // two vertical mullions -> three huge observation panes
  for (const mx of [-wW / 6, wW / 6]) mk(0.075, wH, 0.12, cx + mx, cy, zf);

  // angular chamfer struts at the four inner corners — sci-fi framing language
  const chGeo = new THREE.BoxGeometry(0.62, 0.09, 0.14);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const c = new THREE.Mesh(chGeo, MAT.trim);
    c.position.set(cx + sx * (wW / 2 - 0.20), cy + sy * (wH / 2 - 0.18), zf);
    c.rotation.z = (sx * sy > 0) ? Math.PI / 4 : -Math.PI / 4;   // diagonal into corner
    room.add(c);
    addRivet(cx + sx * (wW / 2 - 0.34), cy + sy * (wH / 2 - 0.30), zf + 0.09);
  }

  // glass: faint cool tint + diagonal sheen streaks (no refraction cost)
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(140,180,255,0.05)'; ctx.fillRect(0, 0, 256, 256);
  const grd = ctx.createLinearGradient(0, 256, 256, 0);
  grd.addColorStop(0.30, 'rgba(190,220,255,0)');
  grd.addColorStop(0.42, 'rgba(190,220,255,0.10)');
  grd.addColorStop(0.50, 'rgba(190,220,255,0)');
  grd.addColorStop(0.68, 'rgba(190,220,255,0.06)');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 256, 256);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(wW, wH),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })
  );
  glass.position.set(cx, cy, zf + 0.02);
  room.add(glass);

  // blue glow spilling from the window into the bedroom (fake volumetrics)
  const spill = addGlow(room, 0x4a7fe8, 5.6, new THREE.Vector3(cx, cy + 0.2, zf + 0.55), 0.16);
  windowGlows.push(spill);
  const spillFloor = addGlow(room, 0x3d6fd8, 4.2, new THREE.Vector3(cx, 0.05, zf + 1.6), 0.20);
  spillFloor.rotation.x = -Math.PI / 2; windowGlows.push(spillFloor);

  // illuminated sill lip under the glass
  addStrip(room, wW + 0.2, 0.025, 0.03, new THREE.Vector3(cx, WIN.yMin + 0.10, zf + 0.10));
}

// ---- Ceiling beams + integrated blue light channels -------------------
function buildCeiling() {
  const hw = ROOM.w / 2;
  for (const bz of [-1.6, -0.2, 1.2]) {                   // three cross-beams
    const beam = new THREE.Mesh(new THREE.BoxGeometry(ROOM.w, 0.14, 0.2), MAT.beam);
    beam.position.set(0, ROOM.h - 0.07, bz);
    room.add(beam);
    // LED channel strip under each beam (accent colour) + soft glow plane
    addStrip(room, ROOM.w * 0.96, 0.025, 0.05, new THREE.Vector3(0, ROOM.h - 0.155, bz));
    const g = addGlow(room, PRESETS[0].strip, 3.4, new THREE.Vector3(0, ROOM.h - 0.2, bz), 0.10);
    g.rotation.x = Math.PI / 2;                           // lies flat, shines downward
    for (let i = -2; i <= 2; i++) addRivet(i * 1.3, ROOM.h - 0.145, bz + 0.11);
  }

  // exposed conduit pipes running along the ceiling corners
  const pipeGeo = new THREE.CylinderGeometry(0.045, 0.045, ROOM.d, 10);
  for (const s of [-1, 1]) {
    const pipe = new THREE.Mesh(pipeGeo, MAT.pipe);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(s * (hw - 0.35), ROOM.h - 0.16, 0);
    room.add(pipe);
    for (let z = -2; z <= 2; z++) {                       // pipe clamps
      const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.06), MAT.beam);
      clamp.position.set(s * (hw - 0.35), ROOM.h - 0.16, z * 1.1);
      room.add(clamp);
    }
  }

  // ventilation grilles on the left wall (slat texture)
  const vc = document.createElement('canvas'); vc.width = 128; vc.height = 64;
  const vx = vc.getContext('2d');
  vx.fillStyle = '#0c0f15'; vx.fillRect(0, 0, 128, 64);
  for (let y = 4; y < 64; y += 8) { vx.fillStyle = '#232a38'; vx.fillRect(4, y, 120, 4); }
  const ventTex = new THREE.CanvasTexture(vc);
  for (const vz of [-1.9, 0.4]) {
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.62), MAT.beam);
    vent.position.set(-hw + 0.07, 2.45, vz);
    room.add(vent);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.30),
      new THREE.MeshStandardMaterial({ map: ventTex, roughness: 0.8 }));
    face.rotation.y = Math.PI / 2;
    face.position.set(-hw + 0.10, 2.45, vz);
    room.add(face);
  }

  // ceiling hatch frame above the ladder (reference-image access structure)
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 1.1), MAT.beam);
  hatch.position.set(-2.35, ROOM.h - 0.03, 0.9);
  room.add(hatch);
  addStrip(room, 0.86, 0.02, 0.03, new THREE.Vector3(-2.35, ROOM.h - 0.07, 0.9 + 0.42), PRESETS[0].strip);

  // access ladder — rails + rungs up to the hatch
  const railGeo = new THREE.CylinderGeometry(0.028, 0.028, ROOM.h - 0.15, 8);
  for (const rz of [0.62, 1.18]) {
    const rail = new THREE.Mesh(railGeo, MAT.trim);
    rail.position.set(-hw + 0.32, (ROOM.h - 0.15) / 2 + 0.075, rz);
    room.add(rail);
  }
  for (let y = 0.35; y < ROOM.h - 0.25; y += 0.34) {     // rungs
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 8), MAT.trim);
    rung.rotation.x = Math.PI / 2;
    rung.position.set(-hw + 0.32, y, 0.9);
    room.add(rung);
    addRivet(-hw + 0.32, y, 0.62); addRivet(-hw + 0.32, y, 1.18);
  }

  // crew door on the back wall with status light (red accent detail)
  const hd = ROOM.d / 2;
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.14, 0.05), MAT.trim);
  doorFrame.position.set(-1.1, 1.07, hd - 0.03);
  room.add(doorFrame);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.04, 0.05), MAT.panelB);
  door.position.set(-1.1, 1.07, hd - 0.06);
  room.add(door);
  const statusMat = ledMat(0xff3b4d);                     // blinking red indicator
  blinkLeds.push({ mat: statusMat, base: new THREE.Color(0xff3b4d), speed: 1.4, phase: 0 });
  const status = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.02), statusMat);
  status.position.set(-0.48, 1.9, hd - 0.06);
  room.add(status);
}

/* ===================== 6. BEDROOM =================================== */

const bedGlowMeshes = [];          // additive glow planes tinted by lighting preset

// Displace vertices of a geometry with layered sine "noise" → rumpled fabric
function rumple(geo, amp) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y > 0) {                   // only disturb the top surface
      const n = Math.sin(x * 9.7 + z * 5.1) * 0.55
              + Math.sin(z * 12.3 - x * 3.7) * 0.3
              + Math.sin((x + z) * 21.0) * 0.15;
      p.setY(i, y + n * amp);
      p.setX(i, x + Math.sin(z * 8.0) * amp * 0.25);   // slight side bunching
    }
  }
  geo.computeVertexNormals();
}

function buildBed() {
  const bed = new THREE.Group();
  bed.position.set(0, 0, 0.45);    // foot of bed toward the window; head at +z
  room.add(bed);

  // recessed pedestal base (creates the "floating platform" gap for underglow)
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.26, 1.95), MAT.beam);
  base.position.y = 0.13;
  bed.add(base);

  // floating platform slab
  const slab = new THREE.Mesh(new RoundedBoxGeometry(1.78, 0.14, 2.28, 2, 0.03), MAT.trim);
  slab.position.y = 0.33;
  slab.castShadow = true;
  bed.add(slab);

  // LED underglow: emissive rim around the pedestal + tinted glow planes on floor
  const rimA = addStrip(bed, 1.50, 0.025, 1.98, new THREE.Vector3(0, 0.245, 0), PRESETS[0].underA);
  bedGlowMeshes.push({ mesh: rimA, key: 'underA' });
  const under = addGlow(bed, PRESETS[0].underA, 2.6, new THREE.Vector3(0, 0.045, 0), 0.30);
  under.rotation.x = -Math.PI / 2; bedGlowMeshes.push({ mesh: under, key: 'underA' });
  const underB = addGlow(bed, PRESETS[0].underB, 1.8, new THREE.Vector3(0.75, 0.045, -0.6), 0.22);
  underB.rotation.x = -Math.PI / 2; bedGlowMeshes.push({ mesh: underB, key: 'underB' });

  // mattress
  const mattGeo = new RoundedBoxGeometry(1.62, 0.24, 2.12, 3, 0.07);
  rumple(mattGeo, 0.008);           // very slight softness on top surface
  const mattress = new THREE.Mesh(mattGeo, MAT.fabricNavy);
  mattress.position.y = 0.52;
  mattress.castShadow = true;
  bed.add(mattress);

  // rumpled duvet covering the lower two-thirds of the bed
  const duvGeo = new RoundedBoxGeometry(1.74, 0.18, 1.45, 5, 0.09);
  rumple(duvGeo, 0.035);            // pronounced folds & bunching
  const duvet = new THREE.Mesh(duvGeo, MAT.duvet);
  duvet.position.set(0.02, 0.62, -0.38);
  duvet.rotation.y = 0.04;          // slightly askew = lived-in look
  duvet.castShadow = true;
  bed.add(duvet);

  // folded duvet edge near the pillows
  const fold = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.09, 0.3, 2, 0.045), MAT.fabricNavy);
  fold.position.set(-0.01, 0.68, 0.34);
  fold.rotation.y = -0.03;
  bed.add(fold);

  // pillows — chunky rounded boxes with slight rotations
  const mkPillow = (mat, x, z, ry) => {
    const g = new RoundedBoxGeometry(0.62, 0.17, 0.42, 3, 0.08);
    rumple(g, 0.015);
    const pil = new THREE.Mesh(g, mat);
    pil.position.set(x, 0.70, z);
    pil.rotation.y = ry;
    pil.castShadow = true;
    bed.add(pil);
  };
  mkPillow(MAT.pillowA, -0.42, 0.86, 0.10);
  mkPillow(MAT.pillowB,  0.38, 0.90, -0.14);
  mkPillow(MAT.accentPillow, 0.05, 0.72, 0.05);   // small purple accent cushion

  // ---- Minimalist headboard with integrated ambient lighting ---------
  const hb = new THREE.Group();
  hb.position.set(0, 0, 1.42);      // world z ≈ +1.87, against back area of bed
  bed.add(hb);

  const panel = new THREE.Mesh(new RoundedBoxGeometry(1.95, 1.1, 0.07, 2, 0.02), MAT.panelB);
  panel.position.y = 0.85;
  hb.add(panel);
  // brushed metal edge frame
  const edgeT = new THREE.Mesh(new THREE.BoxGeometry(2.03, 0.06, 0.1), MAT.trim);
  edgeT.position.y = 1.42; hb.add(edgeT);
  for (const s of [-1, 1]) {
    const edgeS = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.18, 0.1), MAT.trim);
    edgeS.position.set(s * 1.0, 0.85, 0); hb.add(edgeS);
  }
  // warm ambient light channel across the headboard top (comfort glow)
  addStrip(hb, 1.9, 0.035, 0.045, new THREE.Vector3(0, 1.46, -0.02), 0xffc98a);
  const hbGlow = addGlow(hb, 0xffbe7d, 2.2, new THREE.Vector3(0, 1.5, -0.25), 0.16);
  bedGlowMeshes.push({ mesh: hbGlow, key: 'warmHead' });

  // small tech inset on the headboard — charging port + tiny display dot row
  const inset = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.03), MAT.beam);
  inset.position.set(0.55, 1.12, -0.045); hb.add(inset);
  for (let i = 0; i < 4; i++) {
    const dotMat = ledMat(i === 1 ? 0x6fd3ff : 0x2a6f8f);
    blinkLeds.push({ mat: dotMat, base: new THREE.Color(i === 1 ? 0x6fd3ff : 0x2a6f8f), speed: 0.7 + i * 0.35, phase: i * 1.7 });
    const dot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.015), dotMat);
    dot.position.set(0.40 + i * 0.10, 1.12, -0.062); hb.add(dot);
  }
}

/* ===================== 7. CONSOLE STATION & DISPLAYS ================ */

// ---- Canvas-based animated screens -------------------------------------
const screens = [];                // { ctx, tex, draw(t), interval, acc }

function makeScreen(w, h, draw, interval) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  screens.push({ ctx, tex, draw, interval, acc: Math.random() });
  return tex;
}

function screenBase(ctx, w, h, title) {                      // shared chrome
  ctx.fillStyle = '#03101c'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(70,140,220,0.25)'; ctx.lineWidth = 1;
  for (let y = 16; y < h; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.fillStyle = '#7fd4ff'; ctx.font = 'bold 13px monospace';
  ctx.fillText(title, 10, 15);
  // header underline — reads as a real spacecraft UI
  ctx.strokeStyle = 'rgba(127,212,255,0.6)';
  ctx.beginPath(); ctx.moveTo(8, 20); ctx.lineTo(w - 8, 20); ctx.stroke();
}

const telemetryRows = [];
for (let i = 0; i < 34; i++) {
  telemetryRows.push({
    txt: `SYS ${String(i).padStart(2, '0')} :: ${(Math.random() * 100).toFixed(1)}%`,
    warn: Math.random() < 0.12, v: Math.random(),
  });
}

// Oscilloscope / waveform screen (double-stroke = cheap glow)
function drawScope(ctx, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  screenBase(ctx, w, h, 'NAV // SIGNAL ARRAY');
  const yAt = x => h * 0.58 + Math.sin(x * 0.045 + t * 2.1) * 26 * Math.sin(t * 0.7 + x * 0.01);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(60,180,255,0.35)';
  ctx.beginPath();
  for (let x = 0; x < w; x += 4) { const y = yAt(x) + (Math.random() - 0.5) * 6; x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  ctx.stroke();
  ctx.lineWidth = 1; ctx.strokeStyle = '#9fe2ff';
  ctx.beginPath();
  for (let x = 0; x < w; x += 4) { const y = yAt(x) + (Math.random() - 0.5) * 6; x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
  ctx.stroke();
  const sx = (t * 90) % w;                                   // scanning line sweep
  ctx.fillStyle = 'rgba(127,212,255,0.18)'; ctx.fillRect(sx, 24, 3, h - 40);
}

// Scrolling telemetry with bar-graph column + occasional red warnings
function drawTelemetry(ctx, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  screenBase(ctx, w, h, 'LIFE SUPPORT // TELEMETRY');
  if (Math.random() < 0.3) {                                 // churn one row slowly
    const idx = (Math.random() * telemetryRows.length) | 0;
    const r = telemetryRows[idx];
    r.v = Math.max(0.02, Math.min(0.99, r.v + (Math.random() - 0.5) * 0.1));
    r.txt = `SYS ${String(idx).padStart(2, '0')} :: ${(r.v * 100).toFixed(1)}%`;
  }
  ctx.font = '12px monospace';
  const scroll = (t * 22) % 16;                              // smooth upward scroll
  telemetryRows.forEach((r, i) => {
    const y = h - 8 - i * 16 + scroll;
    if (y < 30 || y > h) return;
    ctx.fillStyle = r.warn ? '#ff5b66' : (r.v > 0.75 ? '#ffb35e' : '#59c8ff');
    ctx.fillText((r.warn ? '▲ ' : '   ') + r.txt, 12, y);
    if (!r.warn) {
      ctx.fillStyle = 'rgba(60,140,230,0.5)'; ctx.fillRect(w - 90, y - 8, r.v * 76, 7);
      ctx.strokeStyle = 'rgba(120,190,255,0.4)'; ctx.strokeRect(w - 90, y - 8, 76, 7);
    }
  });
}

// Proximity radar sweep with fading blips
function drawRadar(ctx, t) {
  const w = ctx.canvas.width, h = ctx.canvas.height;
  screenBase(ctx, w, h, 'PROXIMITY // SECTOR K-49');
  const cx = w / 2, cy = h / 2 + 8, R = Math.min(w, h) * 0.36;
  ctx.strokeStyle = 'rgba(90,170,255,0.35)';
  for (const rr of [R, R * 0.66, R * 0.33]) { ctx.beginPath(); ctx.arc(cx, cy, rr, 0, Math.PI * 2); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy);
  ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
  const ang = t * 1.15;                                      // sweep wedge
  for (let i = 0; i < 24; i++) {
    const a = ang - i * 0.035;
    ctx.strokeStyle = `rgba(111,211,255,${0.4 * (1 - i / 24)})`;
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {                              // blips fading behind sweep
    const ba = i * 1.7 + 0.6, br = R * (0.25 + (i % 3) * 0.28);
    let diff = (ang - ba) % (Math.PI * 2); if (diff < 0) diff += Math.PI * 2;
    const alpha = Math.max(0, 1 - diff / 4.5);
    ctx.fillStyle = i === 2 ? `rgba(255,91,102,${alpha})` : `rgba(160,235,255,${alpha})`;
    ctx.beginPath(); ctx.arc(cx + Math.cos(ba) * br, cy + Math.sin(ba) * br, 2.6, 0, 7); ctx.fill();
  }
}

// ---- Pedestal status screen (redrawn only when state changes) ----------
let pedestalCtx = null, pedestalTex = null;
function drawPedestalScreen() {
  if (!pedestalCtx) return;
  const ctx = pedestalCtx, w = 256, h = 148;
  screenBase(ctx, w, h, 'HAB MODULE 7');
  ctx.font = 'bold 14px monospace';
  const p = PRESETS[state.lightMode];
  ctx.fillStyle = '#' + new THREE.Color(p.strip).getHexString();
  ctx.fillText(`LIGHTS : ${p.name}`, 12, 50);
  ctx.fillStyle = '#7fd4ff';
  ctx.fillText(`WINDOW : ${(WINDOW_LEVELS[state.winLevel] * 100) | 0}%`, 12, 72);
  ctx.fillText(`BRIGHT : ${(BRIGHT_LEVELS[state.brightLevel] * 100) | 0}%`, 12, 94);
  ctx.fillStyle = state.displaysOn ? '#63ffa8' : '#ff5b66';
  ctx.fillText(state.displaysOn ? 'SCREENS: ON' : 'SCREENS: STBY', 12, 120);
  pedestalTex.needsUpdate = true;
}

// ---- Holographic interface panels (additive canvas textures) -----------
function makeHoloTexture(kind) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = 'rgba(111,211,255,0.85)'; ctx.fillStyle = 'rgba(111,211,255,0.85)';
  if (kind === 'rings') {
    for (let r = 14; r < 84; r += 16) { ctx.beginPath(); ctx.arc(88, 96, r, 0, Math.PI * 2); ctx.stroke(); }
    ctx.fillRect(170, 30, 60, 4); ctx.fillRect(170, 42, 44, 4); ctx.fillRect(170, 54, 52, 4);
    for (let i = 0; i < 8; i++) ctx.fillRect(170 + (i % 4) * 16, 90 + ((i / 4) | 0) * 18, 10, 12);
  } else {
    for (let i = 0; i < 5; i++) {                            // bar readout
      const bh = 30 + Math.random() * 90;
      ctx.globalAlpha = 0.75; ctx.fillRect(30 + i * 42, 160 - bh, 22, bh);
    }
    ctx.globalAlpha = 1; ctx.strokeRect(24, 28, 210, 136);
  }
  return new THREE.CanvasTexture(c);
}

// ---- Cockpit-inspired control station along the right wall -------------
const screenMeshes = [];            // toggled by the SCREENS button

function buildConsole() {
  const hw = ROOM.w / 2;
  const con = new THREE.Group();
  room.add(con);

  // desk shelf cantilevered from the right wall (x = +hw)
  const desk = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.06, 1.9, 2, 0.02), MAT.trim);
  desk.position.set(hw - 0.32, 0.94, 0.2);
  con.add(desk);
  for (const dz of [-0.75, 0.2, 1.15]) {                     // support brackets
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.34, 0.05), MAT.beam);
    br.position.set(hw - 0.28, 0.75, 0.2 + dz);
    con.add(br);
  }

  // illuminated keyboard panel lying on the desk
  const kc = document.createElement('canvas'); kc.width = 256; kc.height = 96;
  const kx = kc.getContext('2d');
  kx.fillStyle = '#0a1524'; kx.fillRect(0, 0, 256, 96);
  for (let r = 0; r < 3; r++) for (let cIdx = 0; cIdx < 10; cIdx++) {
    kx.fillStyle = Math.random() < 0.14 ? '#1d4a6f' : '#122c44';
    kx.fillRect(8 + cIdx * 24, 12 + r * 26, 19, 20);
  }
  const kb = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.17),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(kc) }));
  kb.rotation.x = -Math.PI / 2; kb.rotation.z = Math.PI / 2;
  kb.position.set(hw - 0.34, 0.975, 0.2);
  con.add(kb);

  // three wall-mounted displays with metal bezels + animated canvases
  const defs = [
    { tex: makeScreen(384, 288, drawScope, 0.06),      z: -0.45 },
    { tex: makeScreen(384, 288, drawTelemetry, 0.12),  z:  0.20 },
    { tex: makeScreen(384, 288, drawRadar, 0.06),      z:  0.85 },
  ];
  defs.forEach((d, i) => {
    const y = 1.62;
    // bezel frame
    const bez = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.47, 0.63, 2, 0.015), MAT.beam);
    bez.position.set(hw - 0.05, y, d.z);
    con.add(bez);
    // screen face (Basic material = self-lit display, no light cost)
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.40),
      new THREE.MeshBasicMaterial({ map: d.tex }));
    scr.rotation.y = -Math.PI / 2;
    scr.rotation.z = (i - 1) * 0.02;                        // tiny misalignment = used hardware
    scr.position.set(hw - 0.085, y, d.z);
    con.add(scr);
    screenMeshes.push(scr);
    addGlow(con, 0x3d7fd8, 1.15, new THREE.Vector3(hw - 0.25, y, d.z), 0.14)
      .rotation.y = -Math.PI / 2;                           // display spill glow
  });

  // blinking status LED row along the desk edge — red + cyan accents
  const ledColors = [0xff3b4d, 0x6fd3ff, 0x63ffa8, 0xffb35e, 0x6fd3ff, 0xff3b4d];
  ledColors.forEach((colr, i) => {
    const m = ledMat(colr);
    blinkLeds.push({ mat: m, base: new THREE.Color(colr), speed: 1.2 + Math.random() * 2.5, phase: Math.random() * 6 });
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.035), m);
    led.position.set(hw - 0.615, 0.94, -0.5 + i * 0.28);
    con.add(led);
  });

  // floating holographic interface panels above the desk
  const holos = [
    { kind: 'rings', pos: new THREE.Vector3(hw - 0.62, 2.15, -0.45), ry: -Math.PI / 2 + 0.25 },
    { kind: 'bars',  pos: new THREE.Vector3(hw - 0.78, 2.05,  0.85), ry: -Math.PI / 2 - 0.15 },
  ];
  holos.forEach((hDef, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.47),
      new THREE.MeshBasicMaterial({
        map: makeHoloTexture(hDef.kind), transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
    m.position.copy(hDef.pos);
    m.rotation.y = hDef.ry;
    con.add(m);
    holoPanels.push({ mesh: m, baseY: hDef.pos.y, phase: i * 2.1 });
  });

  // red accent light from the control hardware (single small point light)
  consoleRed = new THREE.PointLight(0xff3b4d, 0.55, 2.6, 2);
  consoleRed.position.set(hw - 0.7, 1.15, 0.2);
  con.add(consoleRed);
}

// ---- Interactive control pedestal beside the bed -----------------------
const interactives = [];            // { mesh, action } with hover/press feedback

function makeButton(parent, x, z, color, id) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x16202f, metalness: 0.4, roughness: 0.35,
    emissive: color, emissiveIntensity: 0.75,
  });
  const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.036, 0.028, 14), mat);
  btn.position.set(x, 0, z);        // local coords; parent panel is angled
  btn.userData.pressT = -1;         // press-animation timer (-1 = idle)
  btn.userData.baseY = 0;
  parent.add(btn);

  // halo ring under the button communicates "interactive"
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.042, 0.056, 20),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, -0.012, z);
  parent.add(ring);

  interactives.push({ mesh: btn, id });
  return btn;
}

function buildPedestal() {
  const ped = new THREE.Group();
  ped.position.set(1.62, 0, -0.55); // right of the bed foot, near the console
  room.add(ped);

  // column + base plate
  const col = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.98, 0.24, 2, 0.03), MAT.panelB);
  col.position.y = 0.50;
  col.castShadow = true;
  ped.add(col);
  const foot = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.05, 0.34, 2, 0.02), MAT.trim);
  foot.position.y = 0.025;
  ped.add(foot);
  addStrip(ped, 0.26, 0.02, 0.01, new THREE.Vector3(0, 0.86, 0.125));   // accent seam

  // angled control deck facing the bed / spawn side (+z)
  const deck = new THREE.Group();
  deck.position.set(0, 1.02, 0);
  deck.rotation.x = -0.5;           // tilt toward a standing user
  ped.add(deck);

  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.03, 0.30, 2, 0.01), MAT.trim);
  deck.add(plate);

  // status screen on the pedestal (live readout of habitat state)
  const sc = document.createElement('canvas'); sc.width = 256; sc.height = 148;
  pedestalCtx = sc.getContext('2d');
  pedestalTex = new THREE.CanvasTexture(sc);
  const info = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.15),
    new THREE.MeshBasicMaterial({ map: pedestalTex }));
  info.rotation.x = -Math.PI / 2;
  info.position.set(0, 0.017, -0.06);
  deck.add(info);

  // button row below the status screen: MODE · WIN- · WIN+ · BRIGHT · SCREENS
  makeButton(deck, -0.116, 0.095, PRESETS[0].strip, 'mode');
  makeButton(deck, -0.058, 0.095, 0x2f6fd8, 'winDown');
  makeButton(deck,  0.000, 0.095, 0x6fd3ff, 'winUp');
  makeButton(deck,  0.058, 0.095, 0xffc46b, 'bright');
  makeButton(deck,  0.116, 0.095, 0x63ffa8, 'screens');

  drawPedestalScreen();
}

/* ===================== 8. LIGHTING & PRESETS ======================== */

function setupLights() {
  // dim cool base fill so nothing ever goes fully black (Quest-friendly)
  hemiLight = new THREE.HemisphereLight(PRESETS[0].hemi, 0x0b0d16, 0.55);
  scene.add(hemiLight);

  // cold "starlight" key light streaming through the panoramic window.
  // The ONLY shadow caster — one 1024px map keeps Quest GPU happy.
  dirLight = new THREE.DirectionalLight(PRESETS[0].dir, 1.6);
  dirLight.position.set(-0.5, 3.4, -7.5);
  dirLight.target.position.set(0, 0.6, 0.8);
  scene.add(dirLight, dirLight.target);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  const sc = dirLight.shadow.camera;
  sc.left = -3.5; sc.right = 3.5; sc.top = 3.5; sc.bottom = -3.5;
  sc.near = 1; sc.far = 16;
  dirLight.shadow.bias = -0.0015;

  // blue/purple under-bed accent lights (short range = cheap)
  underA = new THREE.PointLight(PRESETS[0].underA, 2.4, 3.2, 2);
  underA.position.set(-0.75, 0.16, 0.9);
  scene.add(underA);
  underB = new THREE.PointLight(PRESETS[0].underB, 2.0, 3.0, 2);
  underB.position.set(0.8, 0.14, -0.15);
  scene.add(underB);

  // warm comfort light near the headboard — keeps the room cosy, not clinical
  warmPoint = new THREE.PointLight(0xffb27a, 0.9, 3.2, 2);
  warmPoint.position.set(0, 1.6, 2.15);
  scene.add(warmPoint);
}

// Apply the current preset + brightness/window levels to every light & strip
function applyLighting() {
  const p = PRESETS[state.lightMode];
  const winF = WINDOW_LEVELS[state.winLevel];
  const brtF = BRIGHT_LEVELS[state.brightLevel];

  ledStripMats.forEach(m => m.color.set(p.strip));        // accent LED channels
  bedGlowMeshes.forEach(({ mesh, key }) => {              // bed & headboard glows
    if (key === 'underA') mesh.material.color.set(p.underA);
    else if (key === 'underB') mesh.material.color.set(p.underB);
    else /* warmHead stays warm */ mesh.material.color.set(0xffbe7d);
  });

  hemiLight.color.set(p.hemi);
  hemiLight.intensity = 0.55 * brtF;
  dirLight.color.set(p.dir);
  dirLight.intensity = 1.6 * winF;                        // window mood drives key light
  underA.color.set(p.underA); underA.intensity = 2.4 * brtF;
  underB.color.set(p.underB); underB.intensity = 2.0 * brtF;
  warmPoint.intensity = 0.9 * brtF;

  // exterior responds to the WINDOW button (nebula + stars brighten)
  nebulaUniforms.uBrightness.value = winF;
  nebulaUniforms.uMood.value = state.lightMode / (PRESETS.length - 1);
  starLayersNear.material.uniforms.uBrightness.value = winF;
  starLayersFar.material.uniforms.uBrightness.value = winF;
  windowGlows.forEach(g => { g.material.opacity = (g.userData.baseOpacity ??= g.material.opacity) * winF; });

  drawPedestalScreen();
}

// ---- Button actions -----------------------------------------------------
const ACTIONS = {
  mode()    { state.lightMode = (state.lightMode + 1) % PRESETS.length; },
  winDown() { state.winLevel = Math.max(0, state.winLevel - 1); },
  winUp()   { state.winLevel = Math.min(WINDOW_LEVELS.length - 1, state.winLevel + 1); },
  bright()  { state.brightLevel = (state.brightLevel + 1) % BRIGHT_LEVELS.length; },
  screens() {
    state.displaysOn = !state.displaysOn;
    screenMeshes.forEach(s => { s.visible = state.displaysOn; });
    holoPanels.forEach(h => { h.mesh.visible = state.displaysOn; });
    consoleRed.intensity = state.displaysOn ? 0.55 : 0.12;
  },
};

/* ===================== 9. CONTROLLERS & INTERACTION ================= */

const raycaster = new THREE.Raycaster();
raycaster.far = 8;
const tmpMat = new THREE.Matrix4();
const HIGHLIGHT = new THREE.Color(0x9fdcff);

// Which interactive (if any) is a given controller pointing at?
function castFromController(cObj) {
  tmpMat.identity().extractRotation(cObj.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(cObj.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpMat);
  const hits = raycaster.intersectObjects(interactives.map(i => i.mesh), false);
  return hits.length ? hits[0] : null;
}

function setHover(entry, on) {
  if (!entry) return;
  entry.mesh.material.emissiveIntensity = on ? 2.6 : 0.75; // glow feedback when targeted
  entry.mesh.scale.setScalar(on ? 1.18 : 1.0);
}

function pressEntry(entry) {
  entry.mesh.userData.pressT = 0;                          // start press animation
  ACTIONS[entry.id]();
  applyLighting();
  blip(entry.id === 'screens' && !state.displaysOn ? 320 : 880);
}

function updateControllerPointers() {
  for (const c of controllers) {
    const hit = castFromController(c.obj);
    const entry = hit ? interactives.find(i => i.mesh === hit.object) : null;
    if (entry !== c.hover) {
      setHover(c.hover, false);
      setHover(entry, true);
      c.hover = entry;
    }
    // ray length snaps to the hit point for readable feedback
    c.obj.userData.ray.scale.z = hit ? Math.max(0.2, hit.distance - 0.05) : 4;
  }
}

// Press animation sink — called every frame from the main loop
function updateButtonAnims(dt) {
  for (const it of interactives) {
    const ud = it.mesh.userData;
    if (ud.pressT >= 0) {
      ud.pressT += dt;
      const p = ud.pressT / 0.22;                          // 220 ms press cycle
      if (p >= 1) { ud.pressT = -1; it.mesh.position.y = ud.baseY; }
      else it.mesh.position.y = ud.baseY - Math.sin(Math.PI * p) * 0.014;
    }
  }
}

// ---- Trigger events ------------------------------------------------------
for (const c of controllers) {
  c.obj.addEventListener('selectstart', () => { if (c.hover) pressEntry(c.hover); });
}

/* ===================== LOCOMOTION & COLLISION ======================= */

let snapArmed = true;

// Keep the player inside the hull and out of major furniture.
function collide(pos) {
  const hw = ROOM.w / 2 - 0.3, hd = ROOM.d / 2 - 0.3;
  pos.x = THREE.MathUtils.clamp(pos.x, -hw, hw);           // walls
  pos.z = THREE.MathUtils.clamp(pos.z, -hd, hd);

  const pushOut = (cx, cz, ex, ez) => {                    // AABB resolve on min axis
    const dx = pos.x - cx, dz = pos.z - cz;
    if (Math.abs(dx) < ex && Math.abs(dz) < ez) {
      if (ex - Math.abs(dx) < ez - Math.abs(dz)) pos.x = cx + Math.sign(dx || 1) * ex;
      else pos.z = cz + Math.sign(dz || 1) * ez;
    }
  };
  pushOut(0, 0.45, 1.25, 1.55);                            // bed + headboard
  pushOut(1.62, -0.55, 0.42, 0.38);                        // control pedestal
  pushOut(ROOM.w / 2 - 0.35, 0.2, 0.6, 1.15);              // console desk
  pushOut(-ROOM.w / 2 + 0.4, 0.9, 0.4, 0.75);              // ladder zone
}

// Rotate the rig around the headset position (comfortable snap turning)
const _before = new THREE.Vector3(), _after = new THREE.Vector3();
function snapTurn(sign) {
  camera.getWorldPosition(_before);
  rig.rotation.y += sign * Math.PI / 6;                    // 30° steps
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(_after);
  rig.position.add(_before.sub(_after));                   // keep head anchored
}

function locomotion(dt) {
  const session = renderer.xr.getSession();
  if (!session) return;

  for (const src of session.inputSources) {
    const gp = src.gamepad;
    if (!gp || gp.axes.length < 4) continue;

    if (src.handedness === 'left') {                       // smooth move on left stick
      const dead = v => Math.abs(v) > 0.15 ? v : 0;
      const mx = dead(gp.axes[2]), my = dead(gp.axes[3]);
      if (mx || my) {
        camera.getWorldDirection(_fwd);                    // head-relative movement
        _fwd.y = 0; _fwd.normalize();
        _right.crossVectors(_fwd, UP).normalize();
        rig.position.addScaledVector(_fwd, -my * 1.7 * dt);
        rig.position.addScaledVector(_right, mx * 1.7 * dt);
        collide(rig.position);
      }
    } else if (src.handedness === 'right') {               // snap turn on right stick X
      const rxv = gp.axes[2];
      if (Math.abs(rxv) > 0.7 && snapArmed) { snapTurn(Math.sign(rxv)); snapArmed = false; }
      else if (Math.abs(rxv) < 0.3) snapArmed = true;
    }
  }
}
const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

/* ===================== 10. AUDIO ==================================== */

let audioCtx = null, masterGain = null;

// Procedural spaceship ambience: layered hum + filtered-noise ventilation.
// No audio files needed — everything is synthesised with WebAudio.
function initAudio() {
  if (audioCtx) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.22;                          // understated by design
    masterGain.connect(audioCtx.destination);

    // low engine hum: two detuned oscillators through a gentle lowpass
    const humFilter = audioCtx.createBiquadFilter();
    humFilter.type = 'lowpass'; humFilter.frequency.value = 180;
    humFilter.connect(masterGain);
    for (const [freq, type, g] of [[46, 'sine', 0.5], [92.5, 'triangle', 0.12]]) {
      const osc = audioCtx.createOscillator();
      osc.type = type; osc.frequency.value = freq;
      const og = audioCtx.createGain(); og.gain.value = g;
      osc.connect(og); og.connect(humFilter); osc.start();
    }
    // slow "breathing" LFO on the hum — the ship feels alive
    const lfo = audioCtx.createOscillator(), lfoG = audioCtx.createGain();
    lfo.frequency.value = 0.07; lfoG.gain.value = 0.12;
    lfo.connect(lfoG); lfoG.connect(masterGain.gain); lfo.start();

    // ventilation hiss: looping white noise through a bandpass
    const len = audioCtx.sampleRate * 2;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = buf; noise.loop = true;
    const bp = audioCtx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    const ng = audioCtx.createGain(); ng.gain.value = 0.05;
    noise.connect(bp); bp.connect(ng); ng.connect(masterGain); noise.start();
  } catch (e) { /* audio unavailable — non-fatal */ }
}

// Short interface blip for button presses / ambient computer ticks
function blip(freq = 880, dur = 0.09, vol = 0.12) {
  if (!audioCtx || audioCtx.state !== 'running') return;
  const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
  osc.type = 'sine'; osc.frequency.value = freq;
  g.gain.setValueAtTime(vol, audioCtx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
  osc.connect(g); g.connect(masterGain);
  osc.start(); osc.stop(audioCtx.currentTime + dur);
}

// start audio on the first meaningful gesture (browser autoplay policy)
renderer.xr.addEventListener('sessionstart', () => { initAudio(); audioCtx?.resume(); });
window.addEventListener('pointerdown', () => { initAudio(); audioCtx?.resume(); });

/* ===================== DESKTOP FALLBACK CONTROLS ==================== */
// Lets you preview the habitat in a normal browser before entering VR.

const keys = {};
let dragging = false, lastX = 0, lastY = 0;

window.addEventListener('keydown', e => { keys[e.code] = true; });
window.addEventListener('keyup',   e => { keys[e.code] = false; });
renderer.domElement.addEventListener('pointerdown', e => { dragging = true; lastX = e.clientX; lastY = e.clientY; });
window.addEventListener('pointerup', () => { dragging = false; });
window.addEventListener('pointermove', e => {
  if (dragging && !renderer.xr.isPresenting) {
    camera.rotation.y -= (e.clientX - lastX) * 0.004;      // mouse-look preview
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - (e.clientY - lastY) * 0.004, -1.2, 1.2);
    lastX = e.clientX; lastY = e.clientY;
  }
});

// click-to-press on desktop: raycast from the mouse position
const mouseNDC = new THREE.Vector2();
renderer.domElement.addEventListener('click', e => {
  if (renderer.xr.isPresenting) return;
  mouseNDC.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(mouseNDC, camera);
  const hits = raycaster.intersectObjects(interactives.map(i => i.mesh), false);
  if (hits.length) pressEntry(interactives.find(i => i.mesh === hits[0].object));
});

function desktopControls(dt) {
  const speed = keys.ShiftLeft ? 2.4 : 1.5;
  const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
  const r = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
  if (!f && !r) return;
  camera.getWorldDirection(_fwd); _fwd.y = 0; _fwd.normalize();
  _right.crossVectors(_fwd, UP).normalize();
  rig.position.addScaledVector(_fwd, f * speed * dt);
  rig.position.addScaledVector(_right, r * speed * dt);
  collide(rig.position);
}

/* ===================== MAIN LOOP ==================================== */

const clock = new THREE.Clock();
let nextTickBlip = 8;                                      // occasional ambient computer tick

function animate() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  updateSpace(t, dt);                                      // nebula / stars / shooting stars

  // animated displays — round-robin so canvas redraws stay cheap
  if (state.displaysOn) {
    for (const s of screens) {
      s.acc += dt;
      if (s.acc >= s.interval) {
        s.acc = 0;
        s.draw(s.ctx, t);
        s.tex.needsUpdate = true;
      }
    }
  }

  // blinking status LEDs & breathing pulses (sinusoidal intensity)
  for (const b of blinkLeds) {
    const k = 0.35 + 0.65 * Math.max(0, Math.sin(t * b.speed + b.phase));
    b.mat.color.copy(b.base).multiplyScalar(k);
  }

  // holographic panels: gentle bob + opacity flicker
  for (const h of holoPanels) {
    h.mesh.position.y = h.baseY + Math.sin(t * 0.9 + h.phase) * 0.015;
    h.mesh.material.opacity = 0.42 + Math.sin(t * 7.3 + h.phase) * 0.06 + Math.random() * 0.02;
  }

  updateButtonAnims(dt);
  if (renderer.xr.isPresenting) {
    updateControllerPointers();                            // Quest ray hover/press
    locomotion(dt);                                        // thumbstick movement
  } else {
    desktopControls(dt);                                   // browser preview controls
  }

  // occasional faint interface tick while the displays are live
  if (audioCtx && audioCtx.state === 'running' && state.displaysOn) {
    nextTickBlip -= dt;
    if (nextTickBlip <= 0) { blip(1400 + Math.random() * 600, 0.05, 0.03); nextTickBlip = 6 + Math.random() * 9; }
  }

  renderer.render(scene, camera);
}

/* ===================== BOOT ========================================= */

buildSpace();          // nebula sky, star layers, planet, shooting stars
buildShell();          // floor / ceiling / floor-edge LED strips
buildWalls();          // walls + instanced panel grid + rivet points
buildWindow();         // panoramic window frame, mullions, glass, glow spill
buildCeiling();        // beams with light channels, pipes, vents, ladder, door
buildBed();            // platform bed, bedding, headboard, underglow
buildConsole();        // desk, three animated displays, LEDs, holograms
buildPedestal();       // interactive control column + status screen
buildRivets(room);     // flush rivet InstancedMesh (single draw call)
setupLights();         // hemisphere + window key light + accent point lights
applyLighting();       // push initial preset into everything

renderer.setAnimationLoop(animate);