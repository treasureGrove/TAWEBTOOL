import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import * as TX from './textures.js';
import * as PR from './props.js';
import { HorrorAudio } from './audio.js';

const PI = Math.PI;
const BAY_Z = [8.75, 4.25, -0.25, -4.75, -9.25, -13.75, -18.25, -22.75];
const BOUNDARY_Z = [11, 6.5, 2, -2.5, -7, -11.5, -16, -20.5, -25];
const WALL_VARIANT = [1, 2, 0, 3, 2, 0, 3, 1];

const VIEWS = [
  {
    id: 'corridor', num: '01', name: '东翼走廊', en: 'EAST WING CORRIDOR', sub: '封锁第 47 小时 · 照明系统不稳定',
    pos: [0.55, 1.74, 9.5], target: [-0.15, 2.08, -10.5], fov: 57,
    yawMax: 0.3, pitchMax: 0.2, zoomMin: 0.88, zoomMax: 1.06, parallax: 0.22, lens: '24mm',
  },
  {
    id: 'save', num: '02', name: '存档点', en: 'SAVE ROOM', sub: '打字机 · 绿色草药 · 暂时安全',
    pos: [0.52, 1.67, -2.72], target: [3.62, 1.66, -4.78], fov: 53,
    yawMax: 0.56, pitchMax: 0.3, zoomMin: 0.62, zoomMax: 1.28, parallax: 0.08, lens: '35mm',
  },
  {
    id: 'morgue', num: '03', name: '停尸间', en: 'MORGUE · B4', sub: '门后有光 · 不要回应敲击声',
    pos: [0.18, 1.56, -6.15], target: [3.98, 1.36, -9.58], fov: 50,
    yawMax: 0.4, pitchMax: 0.26, zoomMin: 0.68, zoomMax: 1.22, parallax: 0.08, lens: '32mm',
  },
  {
    id: 'quarantine', num: '04', name: '隔离门', en: 'QUARANTINE GATE', sub: '锁链完好 · 但门后传来呼吸声',
    pos: [1.05, 1.72, -11.6], target: [-0.6, 2.05, -24.8], fov: 56,
    yawMax: 0.3, pitchMax: 0.18, zoomMin: 0.84, zoomMax: 1.2, parallax: 0.14, lens: '28mm',
  },
];

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
function easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

function makeFlickerSchedule(seed, opts) {
  const { base = 1, gapMin = 3.2, gapMax = 7, durMin = 0.12, durMax = 0.55, mode = 'sputter', lowMin = 0.05, lowMax = 0.35, highMin = 0.55, highMax = 1.0 } = opts;
  const r = mulberry32(seed);
  const bursts = [];
  let cursor = 0;
  function rand(k, s) { const q = Math.sin(k * 12.9898 + s * 78.233) * 43758.5453; return q - Math.floor(q); }
  function ensure(t) {
    while (cursor < t + 16) {
      const gap = gapMin + r() * (gapMax - gapMin);
      const dur = durMin + r() * (durMax - durMin);
      cursor += gap;
      bursts.push({ t0: cursor, t1: cursor + dur, id: bursts.length + 1 });
      cursor += dur;
    }
  }
  return function (t) {
    ensure(t);
    let cur = null;
    for (let i = 0; i < bursts.length; i++) {
      const b = bursts[i];
      if (b.t0 > t) break;
      if (t >= b.t0 && t <= b.t1) { cur = b; break; }
    }
    if (!cur) return base;
    const k = Math.floor(t * 26);
    const v = rand(k, seed + cur.id * 3.7);
    if (mode === 'spark') return 0.55 + rand(k, seed * 1.31) * 0.85;
    if (mode === 'sine') return lowMin + (highMin - lowMin) * (0.5 + 0.5 * Math.sin(t * 55 + seed));
    if (v < 0.5) return lowMin + rand(k * 1.7, seed + 2) * (lowMax - lowMin);
    return highMin + rand(k * 2.1, seed + 5) * (highMax - highMin);
  };
}

function makeFogMaterial(color, opacity, seed) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uSeed: { value: seed },
    },
    vertexShader: /* glsl */ '\n      varying vec2 vUv;\n      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }\n    ',
    fragmentShader: /* glsl */ '\n      uniform float uTime; uniform vec3 uColor; uniform float uOpacity; uniform float uSeed; varying vec2 vUv;\n      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }\n      float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x), f.y); }\n      float fbm(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p=p*2.03+vec2(17.1,9.2); a*=0.5; } return v; }\n      void main(){\n        vec2 p = vUv*vec2(3.0,12.5) + vec2(uSeed, uSeed*0.37);\n        float t = uTime*0.018;\n        vec2 q = p + vec2(t, -t*1.4);\n        float n = fbm(q + fbm(p*1.25 - vec2(t*0.7, t*0.4))*0.85);\n        float edge = smoothstep(0.0,0.09,vUv.x)*smoothstep(1.0,0.91,vUv.x)*smoothstep(0.0,0.045,vUv.y)*smoothstep(1.0,0.955,vUv.y);\n        float a = smoothstep(0.36,0.8,n)*edge*uOpacity;\n        gl_FragColor = vec4(uColor*(0.55+0.75*n), a);\n      }\n    ',
  });
}

function makeBeamMaterial(color, opacity, seed) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uSeed: { value: seed },
    },
    vertexShader: /* glsl */ '\n      varying vec2 vUv; varying vec3 vPos;\n      void main(){ vUv=uv; vPos=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }\n    ',
    fragmentShader: /* glsl */ '\n      uniform float uTime; uniform vec3 uColor; uniform float uOpacity; uniform float uSeed; varying vec2 vUv;\n      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453123); }\n      float noise(vec2 p){ vec2 i=floor(p); vec2 f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x), mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x), f.y); }\n      float fbm(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<3;i++){ v+=a*noise(p); p=p*2.07+vec2(7.3,3.1); a*=0.5; } return v; }\n      void main(){\n        float along = clamp(vUv.y, 0.0, 1.0);\n        float n = 0.52 + 0.48*fbm(vec2(vUv.x*3.2 + uSeed + uTime*0.015, vUv.y*3.4 - uTime*0.03 + uSeed));\n        float fall = pow(along, 2.2) * smoothstep(1.0, 0.92, along);\n        float across = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);\n        float a = fall*n*across*uOpacity;\n        gl_FragColor = vec4(uColor*(0.85+0.5*n), a);\n      }\n    ',
  });
}

function makeBeaconBeamMaterial(opacity = 0.17) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: opacity }, uColor: { value: new THREE.Color(0xff1a2a) } },
    vertexShader: /* glsl */ '\n      varying vec2 vUv;\n      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }\n    ',
    fragmentShader: /* glsl */ '\n      uniform float uTime; uniform float uOpacity; uniform vec3 uColor; varying vec2 vUv;\n      void main(){\n        float along = clamp(vUv.y, 0.0, 1.0);\n        float fall = pow(along, 1.7);\n        float bands = 0.72 + 0.28*sin(vUv.x*30.0 + uTime*1.2);\n        float a = fall*uOpacity*bands;\n        gl_FragColor = vec4(uColor*(0.9+0.4*along), a);\n      }\n    ',
  });
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
let booted = false;
function scheduleBoot() {
  if (booted) return;
  booted = true;
  requestAnimationFrame(() => requestAnimationFrame(boot));
}
if (document.readyState === 'complete') scheduleBoot();
else window.addEventListener('load', scheduleBoot, { once: true });

function boot() {
  const canvas = document.getElementById('stage');
  const loader = document.getElementById('loader');
  const loaderBar = document.getElementById('loaderBar');
  const params = new URLSearchParams(location.search);
  const skipIntro = params.get('skipintro') === '1' || params.has('view');
  const paramView = params.get('view');
  const hideHudParam = params.get('hud') === '0';

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' });
  } catch (err) {
    document.body.classList.add('fatal');
    const f = document.getElementById('fatal');
    if (f) f.hidden = false;
    if (loader) loader.classList.add('hidden');
    console.error(err);
    return;
  }
  const DPR = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(DPR);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030809);
  scene.fog = new THREE.FogExp2(0x061118, 0.027);
  const camera = new THREE.PerspectiveCamera(57, window.innerWidth / window.innerHeight, 0.07, 90);
  activeCamera = camera;

  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const T = buildTextures(aniso);
  if (loaderBar) loaderBar.style.width = '55%';
  const M = PR.createMaterials(T);
  if (loaderBar) loaderBar.style.width = '70%';

  // ---------------- environment reflections ----------------
  const envTex = buildEnvironment(renderer);
  scene.environment = envTex;
  scene.environmentIntensity = 0.46;

  // ---------------- room shell ----------------
  buildRoom(scene, T, M);

  // ---------------- props & architecture ----------------
  const flickerList = [];
  const shadowMeshes = [];
  const refs = {};

  buildWindows(scene, T, M, flickerList, refs);
  buildDoors(scene, T, M, refs);
  buildWallDecor(scene, T, M, refs);
  const desk = PR.createTypewriterDesk(T, M, T.glow);
  desk.group.position.set(3.70, 0, -4.75);
  desk.group.rotation.y = -PI / 2;
  scene.add(desk.group);
  refs.desk = desk;

  // chair near save desk
  const chair = PR.createChair(M);
  chair.position.set(2.86, 0, -3.28);
  chair.rotation.y = 0.62;
  scene.add(chair);

  // console table + plaque bay 5 right
  const consoleTable = PR.createConsoleTable(T, M);
  consoleTable.position.set(3.94, 0, -13.95);
  scene.add(consoleTable);

  // crates and barrels near the gate
  const cratePositions = [
    [-3.36, 0.40, -22.35, 1.13, 0.8, 0.92, -0.14], [-3.4, 1.13, -22.3, 0.84, 0.65, 0.78, 0.2], [-3.12, 0.33, -21.34, 0.8, 0.66, 0.76, 0.36],
    [3.48, 0.375, -21.48, 0.96, 0.75, 0.86, 0.12], [3.43, 1.06, -21.44, 0.74, 0.61, 0.7, -0.22],
  ];
  cratePositions.forEach((c, i) => {
    const crate = PR.createCrate(T, M, c[3], c[4], c[5], i + 1);
    crate.position.set(c[0], c[1], c[2]);
    crate.rotation.y = c[6];
    scene.add(crate);
  });
  const barrel = PR.createBarrel(T, M);
  barrel.position.set(3.45, 0, -22.86);
  scene.add(barrel);
  const barrel2 = PR.createBarrel(T, M, 0.28, 0.86);
  barrel2.position.set(-3.52, 0, -20.42);
  barrel2.rotation.y = 1.4;
  scene.add(barrel2);

  // camera tapes / hazard
  addTape(scene, T, 3.74, 1.62, -9.25, 1.95, 0.16, 0.05);
  addTape(scene, T, 3.74, 2.07, -9.25, 1.95, -0.13, 0.04);
  addTape(scene, T, 3.74, 2.18, -0.25, 2.2, 0.2, 0.06);
  addTape(scene, T, 3.74, 1.62, -18.25, 2.05, -0.12, 0.05);

  // ---------------- lighting ----------------
  buildLights(scene, T, M, desk, flickerList, refs);

  // ---------------- quarantine gate ----------------
  const gate = PR.createQuarantineGate(T, M, T.glow);
  gate.group.position.set(0, 0, -24.72);
  scene.add(gate.group);
  refs.gate = gate;
  // rotating red beacon beams
  const beaconBeams = new THREE.Group();
  beaconBeams.position.set(0, 4.76, -24.56);
  const bm = makeBeaconBeamMaterial(0.2);
  const bGeo = new THREE.CylinderGeometry(0.035, 1.5, 4.8, 22, 1, true);
  bGeo.translate(0, -2.4, 0);
  const b1 = new THREE.Mesh(bGeo, bm); b1.rotation.z = PI / 2; b1.rotation.order = 'ZYX';
  const b2 = new THREE.Mesh(bGeo, bm); b2.rotation.z = -PI / 2;
  beaconBeams.add(b1, b2);
  scene.add(beaconBeams);
  refs.beaconBeams = beaconBeams; refs.beaconBeamMat = bm;

  // ---------------- blood decals ----------------
  buildBlood(scene, T, M);

  // ---------------- atmosphere ----------------
  buildAtmosphere(scene, T, refs);

  // ---------------- post processing ----------------
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(DPR);
  composer.setSize(window.innerWidth, window.innerHeight);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.46, 0.62, 0.86);
  composer.addPass(bloomPass);
  const outputPass = new OutputPass();
  composer.addPass(outputPass);
  const GradeShader = {
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) }, uVig: { value: 1.0 } },
    vertexShader: /* glsl */ '\n      varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }\n    ',
    fragmentShader: /* glsl */ '\n      uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uVig; varying vec2 vUv;\n      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }\n      void main(){\n        vec2 uv=vUv; vec2 c=uv-0.5; float d=length(c*vec2(1.0,0.9));\n        float ca=0.0014*smoothstep(0.25,0.85,d);\n        vec3 col;\n        col.r=texture2D(tDiffuse, uv + c*ca).r;\n        col.g=texture2D(tDiffuse, uv).g;\n        col.b=texture2D(tDiffuse, uv - c*ca).b;\n        float luma=dot(col, vec3(0.2126,0.7152,0.0722));\n        // split tone: cold sickly green-teal in shadows, warm amber in highlights\n        vec3 shadowTint=vec3(0.78,0.99,1.08);\n        vec3 highTint=vec3(1.05,1.0,0.9);\n        col *= mix(shadowTint, highTint, smoothstep(0.06,0.74,luma));\n        col = mix(vec3(luma), col, 1.06);\n        col = (col-0.5)*1.075+0.5;\n        col.b += 0.01*(1.0-smoothstep(0.0,0.4,luma));\n        // vignette\n        float vig = 1.0 - smoothstep(0.38, 0.86, d)*0.62;\n        col *= mix(1.0, vig, uVig);\n        // film grain\n        float g = hash(floor(uv*uRes*0.75) + fract(uTime)*vec2(113.1,71.7)) - 0.5;\n        col += g*0.045*(0.55+0.45*(1.0-luma));\n        // very subtle scanlines\n        col *= 1.0 - 0.018*sin(gl_FragCoord.y*1.6);\n        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);\n      }\n    ',
  };
  const gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  const fxaaPass = new ShaderPass(FXAAShader);
  fxaaPass.material.uniforms.resolution.value.set(1 / (window.innerWidth * DPR), 1 / (window.innerHeight * DPR));
  composer.addPass(fxaaPass);

  // ---------------- audio ----------------
  const audio = new HorrorAudio();

  // ---------------- UI / controls ----------------
  const ui = setupUI({ params, skipIntro, paramView, hideHudParam, audio, refs });

  // ---------------- clock & animation ----------------
  const clock = new THREE.Clock();
  let elapsed = 0;
  const eyeBaseScale = { x: 0.029, y: 0.019 };
  const pickups = {};
  const perf = { frames: 0, time: 0, lowered: false };

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(DPR);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(DPR);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
    fxaaPass.material.uniforms.resolution.value.set(1 / (w * DPR), 1 / (h * DPR));
    gradePass.uniforms.uRes.value.set(w * DPR, h * DPR);
  }
  window.addEventListener('resize', resize);

  function tick() {
    const dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    elapsedGlobal = elapsed;
    lastTime = elapsed;
    const t = elapsed;

    // --- flicker lights ---
    let humFactor = 1;
    for (const f of flickerList) {
      const factor = f.fn(t);
      if (f.kind === 'pendant') {
        if (f.light) f.light.intensity = f.baseIntensity * factor;
        if (f.globeMat) f.globeMat.emissiveIntensity = f.baseEmissive * (0.05 + 0.95 * Math.min(1.05, factor));
        if (f.glow) f.glow.material.opacity = f.baseGlowOpacity * clamp(factor * 1.02, 0.02, 1.05);
        if (f.floorMat) f.floorMat.opacity = f.baseFloorOpacity * factor;
        if (f.sparkLight) {
          f.sparkLight.intensity = f.baseSpark * factor;
          if (f.sparkGlow) f.sparkGlow.material.opacity = clamp(factor * 0.75, 0, 0.95);
        }
        if (f.isHum) humFactor = factor;
      } else if (f.kind === 'sconce') {
        if (f.light) f.light.intensity = f.baseIntensity * factor;
        if (f.glassMat) f.glassMat.emissiveIntensity = f.baseEmissive * (0.04 + 0.96 * Math.min(1.08, factor));
        if (f.bulbMat) f.bulbMat.color.copy(f.bulbBase).multiplyScalar(0.06 + 0.94 * Math.max(0, factor));
        if (f.glow) f.glow.material.opacity = f.baseGlowOpacity * clamp(factor, 0.02, 1.05);
        if (f.floorMat) f.floorMat.opacity = f.baseFloorOpacity * factor;
        if (f.isHum) humFactor = factor;
      }
    }
    audio.updateHum(humFactor);

    // --- beacon ---
    const beaconPulse = 0.72 + 0.28 * Math.sin(t * 3.1);
    if (refs.beaconLight) refs.beaconLight.intensity = refs.beaconBase * beaconPulse;
    gate.beaconMat.emissiveIntensity = 1.75 + 0.85 * beaconPulse;
    gate.beaconGlow.material.opacity = 0.42 + 0.24 * beaconPulse;
    const gs = 1.75 + 0.22 * beaconPulse;
    gate.beaconGlow.scale.set(gs, gs, 1);
    beaconBeams.rotation.y = t * 1.35 + 0.4;
    refs.beaconBeamMat.uniforms.uTime.value = t;
    refs.beaconBeamMat.uniforms.uOpacity.value = 0.11 + 0.06 * beaconPulse;
    if (refs.beaconFloorMat) refs.beaconFloorMat.opacity = 0.058 + 0.032 * beaconPulse;
    // red beacon point light sweeps slightly
    if (refs.beaconLight) {
      refs.beaconLight.position.x = Math.sin(t * 1.35 + 0.4) * 0.45;
    }

    // --- green lamp gentle breathing ---
    if (refs.greenLight) refs.greenLight.intensity = refs.greenBase * (0.94 + 0.06 * Math.sin(t * 1.7));
    if (desk.lampGlow) desk.lampGlow.material.opacity = 0.3 + 0.045 * Math.sin(t * 1.7 + 0.4);
    if (gate.eyeGlow) gate.eyeGlow.material.opacity = 0.11 + 0.04 * Math.sin(t * 1.1);
    // watcher blinks every ~5.4 seconds
    const cyc = (t + 1.2) % 5.6;
    let open = 1;
    if (cyc > 5.38) open = 0.07;
    else if (cyc > 5.3) open = 0.55;
    for (const eye of [gate.eyeL, gate.eyeR, gate.pL, gate.pR]) {
      eye.scale.y = eyeBaseScale.y * open;
    }
    // small flicker to eye brightness
    gate.eyeMat.color.setRGB(2.3 + 0.35 * Math.sin(t * 13.0), 2.6 + 0.3 * Math.sin(t * 11.0), 3.0);

    // --- shader uniforms ---
    for (const m of refs.fogMats) m.uniforms.uTime.value = t;
    for (const m of refs.beamMats) m.uniforms.uTime.value = t;
    if (refs.dustMat) refs.dustMat.uniforms.uTime.value = t;
    gradePass.uniforms.uTime.value = t;

    // --- camera ---
    updateCamera(dt, t, camera, ui);
    camera.updateMatrixWorld();

    // --- audio ---
    audio.update(dt);

    // --- render ---
    composer.render();

    // adaptive quality: if the GPU struggles, drop resolution a little once
    if (!perf.lowered) {
      perf.frames++;
      perf.time += dt;
      if (perf.frames === 140) {
        if (perf.time / perf.frames > 0.036 && DPR > 1.0) {
          perf.lowered = true;
          renderer.setPixelRatio(1.0);
          composer.setPixelRatio(1.0);
          composer.setSize(window.innerWidth, window.innerHeight);
          fxaaPass.material.uniforms.resolution.value.set(1 / window.innerWidth, 1 / window.innerHeight);
        }
      }
    }
  }
  // ---------------- initial state / loader ----------------
  applyViewImmediate(VIEWS[Math.max(0, VIEWS.findIndex((v) => v.id === paramView))], camera, ui);
  resize();
  if (loaderBar) loaderBar.style.width = '100%';
  renderer.compile(scene, camera);
  composer.render();
  window.setTimeout(() => { if (loader) loader.classList.add('hidden'); document.body.classList.add('ready'); }, 260);
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    document.body.classList.add('fatal');
    const f = document.getElementById('fatal');
    if (f) { f.hidden = false; f.querySelector('p').textContent = 'WebGL 渲染上下文已丢失。请刷新页面重新进入东翼走廊。'; }
  });

  renderer.setAnimationLoop(tick);
}

/* ------------------------------------------------------------------ */
/* Textures bundle                                                     */
/* ------------------------------------------------------------------ */
function buildTextures(aniso) {
  const T = {};
  const floor = TX.makeFloorTextures(aniso);
  T.floorMap = floor.map; T.floorRough = floor.roughnessMap;
  T.wall = TX.makeWallTexture(aniso);
  T.wainscot = TX.makeWainscotTexture(aniso);
  T.wood = TX.makeWoodTexture(aniso, 77, '#3a1d11');
  T.crate = TX.makeCrateTexture(aniso, 5);
  T.barrel = TX.makeBarrelTexture(aniso);
  T.windows = [0, 1, 2].map((v) => TX.makeWindowTexture(v, aniso));
  T.reflection = TX.makeReflectionTexture(4);
  T.doorWood = TX.makeDoorTexture('wood', 1, aniso);
  T.doorSteel = TX.makeDoorTexture('steel', 2, aniso);
  T.doorQuarantine = TX.makeDoorTexture('quarantine', 3, aniso);
  T.hazard = TX.makeHazardTexture(aniso);
  T.tape = TX.makeCautionTapeTexture(aniso);
  T.glow = TX.makeGlowTexture();
  T.dust = TX.makeDustTexture();
  T.farWall = TX.makeFarWallTexture(aniso);
  T.morgueGlow = TX.makeMorgueGlowTexture(aniso);
  T.paperTyped = TX.makePaperTexture('typed', aniso);
  T.paperBlank = TX.makePaperTexture('blank', aniso);
  T.portraits = [0, 1, 2].map((v) => TX.makePortraitTexture(v, aniso));
  T.posters = {
    missing: TX.makePosterTexture('missing', aniso), curfew: TX.makePosterTexture('curfew', aniso),
    cdc: TX.makePosterTexture('cdc', aniso), map: TX.makePosterTexture('map', aniso),
  };
  T.bloodWriting = TX.makeBloodWritingTexture(aniso);
  T.handprints = [1, 2, 3].map((i) => TX.makeHandprintTexture(aniso, i));
  T.bloodPool = TX.makeBloodPoolTexture(aniso);
  T.drag = TX.makeDragMarkTexture(aniso);

  // signs
  T.signSave = TX.makeSignTexture({
    title: 'SAVE ROOM', sub: '存 档 室  ·  SAFE HAVEN', w: 1024, h: 320,
    bgTop: '#0b2518', bgBottom: '#05130c', fg: '#e7f0e2', subFg: '#8dcaa0', accent: '#69d98c', border: '#5c8065',
    smallTop: 'R.P.D. · EAST WING', titleWeight: '700', grunge: 0.5, seed: 3, aniso,
  });
  T.signRecords = TX.makeSignTexture({ title: 'RECORDS', sub: '档  案  室', w: 768, h: 224, seed: 11, grunge: 0.55, aniso });
  T.signArchive = TX.makeSignTexture({ title: 'ARCHIVE', sub: '机 密 档 案 室', w: 768, h: 224, seed: 12, grunge: 0.6, aniso });
  T.signMorgue = TX.makeSignTexture({ title: 'MORGUE', sub: '停  尸  间  ·  B4', w: 768, h: 224, bgTop: '#171b1b', bgBottom: '#080b0b', border: '#5c5d59', accent: '#b94a43', subFg: '#c6b7ad', seed: 13, grunge: 0.6, aniso });
  T.signIsolation = TX.makeSignTexture({ title: 'ISOLATION', sub: '隔 离 病 房  ·  WARD C', w: 768, h: 224, bgTop: '#22110e', bgBottom: '#0e0706', border: '#6e4f45', accent: '#c54a3b', subFg: '#d0b8a8', seed: 14, grunge: 0.7, aniso });
  T.signNotice = TX.makeSignTexture({ title: 'R.P.D. NOTICE', sub: '', w: 768, h: 160, bgTop: '#2c2317', bgBottom: '#17120c', fg: '#e2d3b2', border: '#8b7549', titleFamily: "'Georgia','Times New Roman',serif", titleWeight: '700', grunge: 0.5, seed: 15, aniso });
  T.signFounder = TX.makeSignTexture({ title: 'A. WESTON', sub: 'FOUNDER · 1962', w: 640, h: 160, bgTop: '#3b3120', bgBottom: '#1d170e', fg: '#e4d4ae', subFg: '#bca57a', border: '#9a7e48', grunge: 0.45, seed: 16, aniso });
  T.plantLabel = TX.makeSignTexture({ title: 'GREEN HERB', sub: '绿 色 草 药', w: 384, h: 192, bgTop: '#d5c9a9', bgBottom: '#b9ac87', fg: '#243720', subFg: '#3a4d2c', accent: '#3a4d2c', border: '#6d6247', grunge: 0.35, seed: 17, aniso });
  T.signQuarantine = TX.makeQuarantineSign(aniso);
  T.plaque = TX.makePlaqueTexture(aniso);
  return T;
}

/* ------------------------------------------------------------------ */
/* Environment map                                                     */
/* ------------------------------------------------------------------ */
function buildEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene();
  es.background = new THREE.Color(0x020405);
  const add = (r, g, b, x, y, z, w, h, rx, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); es.add(m);
  };
  add(1.65, 0.95, 0.5, 0, 5, 3.5, 7, 2.2, PI / 2, 0);
  add(1.5, 0.9, 0.46, 0, 5, -4.5, 6, 2.0, PI / 2, 0);
  add(0.28, 0.82, 1.35, -6, 2.5, -1, 4.5, 5.2, 0, PI / 2);
  add(1.35, 0.8, 0.42, 6, 2.2, 2.5, 3.2, 2.4, 0, -PI / 2);
  add(1.9, 0.1, 0.1, 0, 2.8, -9, 4.5, 2.4, 0, 0);
  add(0.16, 1.05, 0.36, 6, 1.3, 0.5, 1.4, 1.4, 0, -PI / 2);
  add(0.16, 0.2, 0.22, 0, -2, 0, 8, 8, -PI / 2, 0);
  const rt = pmrem.fromScene(es, 0.035, 0.1, 40);
  pmrem.dispose();
  return rt.texture;
}

/* ------------------------------------------------------------------ */
/* Room shell                                                          */
/* ------------------------------------------------------------------ */
function buildRoom(scene, T, M) {
  // floor
  T.floorMap.repeat.set(2.3, 9.2);
  T.floorRough.repeat.set(2.3, 9.2);
  const floorMat = new THREE.MeshPhysicalMaterial({
    map: T.floorMap, roughnessMap: T.floorRough, roughness: 1.0, metalness: 0.07,
    clearcoat: 0.92, clearcoatRoughness: 0.21, color: 0x918e87, envMapIntensity: 1.45,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 36.8), floorMat);
  floor.rotation.x = -PI / 2;
  floor.position.set(0, 0, -7.0);
  floor.receiveShadow = true;
  scene.add(floor);

  // ceiling
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.96, metalness: 0.0 });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 36.8), ceilMat);
  ceil.rotation.x = PI / 2;
  ceil.position.set(0, 4.9, -7.0);
  scene.add(ceil);

  // upper wall planes, 8 bays each side
  const wallMats = [];
  for (let v = 0; v < 4; v++) {
    const tex = T.wall.clone();
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(0.25, 1);
    tex.offset.set(v * 0.25, 0);
    tex.needsUpdate = true;
    wallMats.push(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.93, metalness: 0.01 }));
  }
  const wainMat = new THREE.MeshStandardMaterial({ map: T.wainscot, roughness: 0.57, metalness: 0.04, color: 0xf2e6d8 });
  const railBox = (w, h, d, mat, x, y, z, opts = {}) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
    m.castShadow = opts.cast ?? true;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };

  for (let i = 0; i < 8; i++) {
    const z = BAY_Z[i];
    const wm = wallMats[WALL_VARIANT[i]];
    // left (faces +x)
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.78), wm);
    wl.position.set(-4.2, 3.01, z); wl.rotation.y = PI / 2; wl.receiveShadow = true; scene.add(wl);
    const wlLow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.12), wainMat);
    wlLow.position.set(-4.13, 0.56, z); wlLow.rotation.y = PI / 2; wlLow.receiveShadow = true; scene.add(wlLow);
    // right (faces -x)
    const wr = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 3.78), wm);
    wr.position.set(4.2, 3.01, z); wr.rotation.y = -PI / 2; wr.receiveShadow = true; scene.add(wr);
    const wrLow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.12), wainMat);
    wrLow.position.set(4.13, 0.56, z); wrLow.rotation.y = -PI / 2; wrLow.receiveShadow = true; scene.add(wrLow);
  }

  // continuous rails, baseboards, crown
  for (const s of [-1, 1]) {
    railBox(0.16, 0.09, 36.3, M.woodTrim, s * 4.065, 1.155, -7.0);
    railBox(0.2, 0.22, 36.3, M.woodDark, s * 4.045, 0.11, -7.0);
    railBox(0.28, 0.16, 36.3, M.woodDark, s * 4.03, 4.79, -7.0);
    railBox(0.1, 0.07, 36.3, M.woodTrim, s * 4.11, 4.68, -7.0, { cast: false });
  }

  // pilasters at bay boundaries
  for (let i = 1; i < BOUNDARY_Z.length - 1; i++) {
    const z = BOUNDARY_Z[i];
    for (const s of [-1, 1]) {
      railBox(0.46, 0.1, 0.52, M.woodDark, s * 4.015, 1.25, z);
      railBox(0.38, 0.12, 0.44, M.woodTrim, s * 4.02, 1.37, z);
      railBox(0.28, 3.12, 0.32, M.woodDark, s * 4.04, 2.99, z);
      railBox(0.06, 2.9, 0.035, M.woodTrim, s * 3.885, 2.99, z, { cast: false });
      railBox(0.4, 0.14, 0.44, M.woodTrim, s * 4.03, 4.6, z);
      railBox(0.5, 0.1, 0.54, M.woodDark, s * 4.015, 4.72, z);
    }
  }

  // ceiling beams
  for (let i = 1; i < BOUNDARY_Z.length - 1; i++) {
    railBox(8.42, 0.26, 0.24, M.woodDark, 0, 4.64, BOUNDARY_Z[i]);
  }
  railBox(0.2, 0.2, 36.2, M.woodDark, -1.8, 4.69, -7.0);
  railBox(0.2, 0.2, 36.2, M.woodDark, 1.8, 4.69, -7.0);

  // near wall (behind start) and far wall
  const nearMat = new THREE.MeshStandardMaterial({ color: 0x0c100e, roughness: 1.0 });
  const near = new THREE.Mesh(new THREE.PlaneGeometry(9.2, 4.9), nearMat);
  near.position.set(0, 2.45, 11.02); near.rotation.y = PI; scene.add(near);
  const farMat = new THREE.MeshStandardMaterial({ map: T.farWall, roughness: 0.9, metalness: 0.08, emissiveMap: T.farWall, emissive: 0xffffff, emissiveIntensity: 0.025 });
  const far = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 4.9), farMat);
  far.position.set(0, 2.45, -25.1); scene.add(far);
}

/* ------------------------------------------------------------------ */
/* Windows, light shafts                                               */
/* ------------------------------------------------------------------ */
function buildWindows(scene, T, M, flickerList, refs) {
  refs.beamMats = [];
  const beamGeo = new THREE.CylinderGeometry(0.26, 1.08, 1, 22, 1, true);
  const windowZ = [BAY_Z[0], BAY_Z[2], BAY_Z[4]];
  windowZ.forEach((z, i) => {
    const win = PR.createArchWindow(z, T, M, T.glow, i);
    win.group.position.set(-4.19, 1.23, z);
    win.group.rotation.y = PI / 2;
    scene.add(win.group);

    // volumetric shaft from window down into the corridor
    if (i === 2) {
      const mat = makeBeamMaterial(0x4b9ed4, 0.09, i * 2.4 + 0.7);
      refs.beamMats.push(mat);
      const dir = new THREE.Vector3().subVectors(win.beamStart, win.beamEnd);
      const len = dir.length();
      const beam = new THREE.Mesh(beamGeo, mat);
      beam.position.copy(win.beamStart).add(win.beamEnd).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      beam.scale.set(1, len, 1);
      beam.renderOrder = 4;
      scene.add(beam);
    }

    // cold spot light
    const spot = new THREE.SpotLight(0x4a9bd4, 30, 18, 0.62, 0.95, 1.65);
    spot.position.copy(win.lightPos);
    spot.target.position.copy(win.targetPos);
    scene.add(spot, spot.target);

    // wet floor cold reflection / spill
    const floorMat = new THREE.MeshBasicMaterial({
      map: T.glow, color: new THREE.Color(0x3f92c8), transparent: true, opacity: 0.085,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-PI / 2);
    const pool = new THREE.Mesh(pg, floorMat);
    pool.position.set(0.55, 0.018, z + 1.15);
    pool.scale.set(3.6, 1, 4.2);
    pool.renderOrder = 1;
    scene.add(pool);

    // narrow mirror-like cold streak nearer the wall
    const reflMat = new THREE.MeshBasicMaterial({
      map: T.reflection, color: new THREE.Color(0x8cc3e6), transparent: true, opacity: 0.075,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const rp = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.2), reflMat);
    rp.rotation.x = -PI / 2;
    rp.position.set(-2.35, 0.019, z + 0.85);
    rp.rotation.z = -0.24;
    rp.renderOrder = 1;
    scene.add(rp);
  });

  // boarded-up window in bay 3 (left)
  const bw = PR.createBoardedWindow(BAY_Z[3], T, M);
  bw.group.position.set(-4.19, 1.23, BAY_Z[3]);
  bw.group.rotation.y = PI / 2;
  scene.add(bw.group);
}

/* ------------------------------------------------------------------ */
/* Doors, boards, tape                                                 */
/* ------------------------------------------------------------------ */
function buildDoors(scene, T, M, refs) {
  const X = 3.94;
  const defs = [
    { z: BAY_Z[0], width: 2.15, height: 3.05, texture: T.doorWood, signTex: T.signRecords, signW: 1.0, signH: 0.3, signGlow: 0.26 },
    { z: BAY_Z[2], width: 2.15, height: 3.05, texture: T.doorWood, signTex: T.signArchive, signW: 1.0, signH: 0.3, signGlow: 0.24, boards: 3, boardSeed: 5 },
    { z: BAY_Z[4], width: 1.4, height: 2.75, texture: T.doorSteel, doubleLeaf: false, frameMat: M.stoneDark, handleMat: M.steel, signTex: T.signMorgue, signW: 1.12, signH: 0.33, signGlow: 0.3, windowGlow: true, roughness: 0.52, metalness: 0.45 },
    { z: BAY_Z[6], width: 2.05, height: 3.05, texture: T.doorWood, signTex: T.signIsolation, signW: 1.06, signH: 0.31, signGlow: 0.2, boards: 4, boardSeed: 9 },
  ];
  refs.doors = {};
  defs.forEach((d) => {
    const door = PR.createDoor({ T, M, ...d });
    door.group.position.set(X, 0, d.z);
    door.group.rotation.y = -PI / 2;
    scene.add(door.group);
    refs.doors[d.z] = door;
  });

  // SAVE ROOM sign mounted on the wall above the typewriter desk
  PR.addBox(scene, 0.035, 0.58, 1.74, M.plateBack, 4.12, 2.96, BAY_Z[3], { cast: false });
  PR.addBox(scene, 0.045, 0.022, 1.8, M.brassDark, 4.1, 3.28, BAY_Z[3], { cast: false });
  const saveSignMat = new THREE.MeshStandardMaterial({
    map: T.signSave, roughness: 0.42, metalness: 0.18, emissiveMap: T.signSave, emissive: 0xffffff, emissiveIntensity: 0.72,
  });
  const saveSign = new THREE.Mesh(new THREE.PlaneGeometry(1.64, 0.51), saveSignMat);
  saveSign.position.set(4.098, 2.96, BAY_Z[3]);
  saveSign.rotation.y = -PI / 2;
  scene.add(saveSign);
  refs.saveSignMat = saveSignMat;

  // small green "safe" indicator beside save sign
  const indMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(0.3, 1.5, 0.62), fog: false });
  const ind = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.065, 0.055), indMat);
  ind.position.set(4.06, 2.48, -3.72);
  scene.add(ind);
  PR.addBox(scene, 0.045, 0.12, 0.1, M.darkMetal, 4.115, 2.48, -3.72, { cast: false });
  const indGlow = PR.makeGlow(T.glow, new THREE.Color(0x54e58a), 0.3);
  indGlow.scale.set(0.3, 0.3, 1);
  indGlow.position.set(4.03, 2.48, -3.72);
  scene.add(indGlow);

  // under-door red glow for the morgue
  const glowStripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(2.4, 0.24, 0.18), fog: false });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.034, 1.31), glowStripMat);
  strip.position.set(3.872, 0.019, BAY_Z[4]);
  scene.add(strip);
  // red light spilling from the door gap toward the corridor
  const redPoolMat = new THREE.MeshBasicMaterial({
    map: T.glow, color: new THREE.Color(0xff2d24), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-PI / 2);
  const redPool = new THREE.Mesh(pg, redPoolMat);
  redPool.position.set(3.18, 0.02, BAY_Z[4]);
  redPool.scale.set(2.1, 1, 2.8);
  redPool.renderOrder = 2;
  scene.add(redPool);
  refs.morguePoolMat = redPoolMat;
  // red light bar in the morgue window
  const mwGlow = PR.makeGlow(T.glow, new THREE.Color(0xff3b2e), 0.42);
  mwGlow.scale.set(0.95, 0.7, 1);
  mwGlow.position.set(3.835, 2.24, BAY_Z[4]);
  scene.add(mwGlow);
  refs.morgueWindowGlow = mwGlow;
}

function addTape(scene, T, x, y, z, width, rotZ, sag) {
  const geo = new THREE.PlaneGeometry(width, 0.17, 16, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const k = px / width;
    pos.setY(i, pos.getY(i) - sag * Math.cos(k * PI) + Math.sin(k * 9.0) * 0.008);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    map: T.tape, side: THREE.DoubleSide, roughness: 0.74, metalness: 0.02,
    emissiveMap: T.tape, emissive: 0xffffff, emissiveIntensity: 0.055,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(0, -PI / 2, rotZ);
  m.castShadow = false;
  scene.add(m);
  return m;
}

/* ------------------------------------------------------------------ */
/* Wall decor                                                          */
/* ------------------------------------------------------------------ */
function makeHandMat(T, idx, opacity = 0.92) {
  return new THREE.MeshStandardMaterial({
    map: T.handprints[idx % T.handprints.length], transparent: true, opacity, depthWrite: false,
    roughness: 0.36, metalness: 0.02, emissive: 0x2a0404, emissiveIntensity: 0.2, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -2,
  });
}

function addHand(scene, T, side, y, z, w, h, roll = 0, matIdx = 0, x = null) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), makeHandMat(T, matIdx));
  m.position.set(x ?? (side * 4.176), y, z);
  m.rotation.set(0, side > 0 ? -PI / 2 : PI / 2, roll);
  m.renderOrder = 4;
  m.castShadow = false;
  scene.add(m);
}

function buildWallDecor(scene, T, M, refs) {
  // ---- LEFT WALL ----
  // bay 1: founder portrait + plaque
  const p0 = PR.createPortrait({ texture: T.portraits[0], M, w: 1.02, h: 1.3, plaqueTex: T.signFounder });
  p0.position.set(-4.17, 3.02, BAY_Z[1]);
  p0.rotation.y = PI / 2;
  scene.add(p0);

  // bay 5: slashed portrait of a woman, crooked
  const p1 = PR.createPortrait({ texture: T.portraits[1], M, w: 1.02, h: 1.32, tilt: 0.055, slashed: true });
  p1.position.set(-4.17, 2.94, BAY_Z[5]);
  p1.rotation.y = PI / 2;
  scene.add(p1);

  // bay 6: blood writing
  const bwMat = new THREE.MeshStandardMaterial({
    map: T.bloodWriting, transparent: true, depthWrite: false, roughness: 0.3, metalness: 0.06,
    emissiveMap: T.bloodWriting, emissive: 0xffffff, emissiveIntensity: 0.12,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -2,
  });
  const bw = new THREE.Mesh(new THREE.PlaneGeometry(3.38, 1.69), bwMat);
  bw.position.set(-4.174, 2.82, BAY_Z[6] - 0.08);
  bw.rotation.set(0, PI / 2, 0.012);
  bw.renderOrder = 4;
  scene.add(bw);
  // blood running down past the wainscot / handprints under it
  addHand(scene, T, -1, 1.92, BAY_Z[6] - 1.35, 0.32, 0.42, 0.15, 0);
  addHand(scene, T, -1, 1.72, BAY_Z[6] + 1.25, 0.28, 0.37, -0.25, 1);
  addHand(scene, T, -1, 2.15, BAY_Z[5] - 1.02, 0.3, 0.4, 0.1, 2);
  addHand(scene, T, -1, 2.35, BAY_Z[5] + 0.68, 0.25, 0.33, -0.18, 0);
  addHand(scene, T, -1, 1.78, BAY_Z[6] + 0.15, 0.3, 0.42, 0.3, 2);

  // ---- RIGHT WALL ----
  // notice board bay 1
  const nb = PR.createNoticeBoard(T, M);
  nb.position.set(4.165, 2.52, BAY_Z[1]);
  nb.rotation.y = -PI / 2;
  scene.add(nb);
  // wooden bench beneath the notice board
  const bench = new THREE.Group();
  PR.addBox(bench, 0.44, 0.07, 1.55, M.woodTrim, 0, 0.48, 0);
  for (const sz of [-1, 1]) {
    PR.addBox(bench, 0.38, 0.44, 0.07, M.woodDark, 0, 0.24, sz * 0.62);
    PR.addBox(bench, 0.46, 0.05, 0.1, M.woodDark, 0, 0.025, sz * 0.62);
  }
  PR.addBox(bench, 0.06, 0.2, 1.3, M.woodDark, 0, 0.3, 0, { cast: false });
  bench.position.set(3.94, 0, BAY_Z[1]);
  scene.add(bench);

  // plaque bay 5 right
  const plBack = PR.addBox(scene, 0.05, 0.94, 2.36, M.stoneDark, 4.17, 3.02, BAY_Z[5], { cast: false });
  const plMat = new THREE.MeshStandardMaterial({
    map: T.plaque, roughness: 0.72, metalness: 0.12, emissiveMap: T.plaque, emissive: 0xffffff, emissiveIntensity: 0.1,
  });
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 0.85), plMat);
  pl.position.set(4.135, 3.02, BAY_Z[5]);
  pl.rotation.y = -PI / 2;
  scene.add(pl);

  // handprints on the isolation door / right wall
  addHand(scene, T, 1, 1.58, BAY_Z[6] - 0.62, 0.3, 0.4, -0.15, 1, 3.83);
  addHand(scene, T, 1, 2.18, BAY_Z[6] + 0.48, 0.3, 0.4, 0.22, 0, 3.83);
  addHand(scene, T, 1, 1.85, BAY_Z[6] + 1.38, 0.27, 0.36, -0.1, 2, 4.12);
  addHand(scene, T, 1, 2.2, BAY_Z[4] - 0.95, 0.28, 0.38, 0.18, 0, 4.12);
  addHand(scene, T, 1, 2.05, BAY_Z[2] - 1.25, 0.27, 0.36, -0.3, 1, 4.12);
}

/* ------------------------------------------------------------------ */
/* Floor blood                                                         */
/* ------------------------------------------------------------------ */
function buildBlood(scene, T, M) {
  const poolMat = new THREE.MeshPhysicalMaterial({
    map: T.bloodPool, transparent: true, roughness: 0.07, metalness: 0.05, clearcoat: 1.0, clearcoatRoughness: 0.04,
    depthWrite: false, color: 0xffffff, envMapIntensity: 1.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const dragMat = new THREE.MeshStandardMaterial({
    map: T.drag, transparent: true, roughness: 0.16, metalness: 0.05, depthWrite: false, color: 0xffffff,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, opacity: 0.95,
  });
  const poolGeo = new THREE.PlaneGeometry(1, 1); poolGeo.rotateX(-PI / 2);
  function pool(x, z, sx, sz, rot = 0, y = 0.012) {
    const m = new THREE.Mesh(poolGeo, poolMat);
    m.position.set(x, y, z); m.scale.set(sx, 1, sz); m.rotation.y = rot; m.renderOrder = 2;
    m.receiveShadow = true;
    scene.add(m);
  }
  function drag(x, z, w, len, rot, op = 1) {
    const g = new THREE.PlaneGeometry(w, len); g.rotateX(-PI / 2);
    const mat = op === 1 ? dragMat : dragMat.clone();
    if (op !== 1) mat.opacity = op;
    const m = new THREE.Mesh(g, mat);
    m.position.set(x, 0.013, z); m.rotation.y = rot; m.renderOrder = 2;
    m.receiveShadow = true;
    scene.add(m);
  }
  // pools
  pool(3.3, BAY_Z[4] - 0.18, 1.85, 2.4, 0.3);
  pool(2.25, -10.55, 1.35, 1.8, -0.5);
  pool(0.42, -15.65, 1.2, 1.9, 0.15);
  pool(-3.1, BAY_Z[6] - 0.2, 1.95, 2.1, -0.2);
  pool(-0.28, -22.3, 1.75, 2.2, 0.4);
  pool(0.35, -24.05, 1.15, 1.35, 0.1);
  // drag trail from morgue toward the quarantine gate
  const pts = [
    [3.25, -9.75], [2.65, -10.45], [2.05, -11.35], [1.42, -12.5], [0.95, -13.8],
    [0.62, -15.2], [0.38, -16.8], [0.12, -18.6], [-0.05, -20.35], [-0.2, -21.9], [-0.25, -23.35],
  ];
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1];
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz) + 0.55;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    drag(mx + (i % 2 ? 0.12 : -0.1), mz, 0.66 + (i % 3) * 0.08, len, Math.atan2(dx, dz) + (i % 2 ? 0.06 : -0.05), i > 2 ? 0.88 : 1);
  }
  // trail from left blood-writing wall toward center
  drag(-3.35, -18.4, 0.72, 2.2, 1.12, 0.85);
  drag(-2.25, -17.6, 0.6, 1.9, 1.0, 0.72);
  // small splatters near doors
  pool(3.2, BAY_Z[2] + 0.25, 0.95, 1.4, 0.8, 0.012);
  pool(2.9, BAY_Z[6] + 0.1, 1.1, 1.6, -0.6, 0.012);
}

/* ------------------------------------------------------------------ */
/* Lighting                                                            */
/* ------------------------------------------------------------------ */
function makeFloorGlow(scene, T, x, z, w, l, color, opacity, rot = 0) {
  const mat = new THREE.MeshBasicMaterial({
    map: T.glow, color: new THREE.Color(color), transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, 0.016, z);
  m.scale.set(w, 1, l);
  m.rotation.y = rot;
  m.renderOrder = 1;
  scene.add(m);
  return mat;
}

function makeGlowSprite(scene, T, color, opacity, x, y, z, sx, sy = sx) {
  const s = PR.makeGlow(T.glow, new THREE.Color(color), opacity);
  s.position.set(x, y, z);
  s.scale.set(sx, sy, 1);
  scene.add(s);
  return s;
}

function buildLights(scene, T, M, desk, flickerList, refs) {
  // ambient base
  const hemi = new THREE.HemisphereLight(0x3b6d86, 0x0a1115, 0.7);
  scene.add(hemi);
  const fill = new THREE.DirectionalLight(0x4d8bad, 0.4);
  fill.position.set(-2, 3, 5);
  scene.add(fill);

  // ---- ceiling pendants ----
  const pendantSpecs = [
    { z: BAY_Z[0], color: 0xffc280, base: 21, glowScale: 1.85, shadow: false },
    { z: BAY_Z[2], color: 0xffc688, base: 26, glowScale: 2.0, shadow: true },
    { z: BAY_Z[4], color: 0xffbe7a, base: 20, glowScale: 1.85, shadow: false, flicker: true },
    { z: BAY_Z[6], color: 0xffc280, base: 0, glowScale: 1.7, dead: true, askew: true },
  ];
  refs.pendants = [];
  pendantSpecs.forEach((sp, i) => {
    const p = PR.createPendant(sp.z, { glowTex: T.glow, color: sp.color, dead: !!sp.dead, askew: !!sp.askew, glowScale: sp.glowScale });
    scene.add(p.group);
    refs.pendants.push(p);
    const flMat = makeFloorGlow(scene, T, 0.05, sp.z + 0.15, 0.7, 3.9, sp.color, sp.dead ? 0 : 0.036);
    if (sp.dead) {
      const sparkLight = new THREE.PointLight(0xffc27a, 0, 10, 1.8);
      sparkLight.position.set(0, 3.45, sp.z);
      scene.add(sparkLight);
      const sparkGlow = makeGlowSprite(scene, T, 0xffc98a, 0, -0.25, 3.45, sp.z + 0.12, 1.5);
      const fn = makeFlickerSchedule(404, { base: 0, gapMin: 4.5, gapMax: 10.5, durMin: 0.08, durMax: 0.38, mode: 'spark' });
      flickerList.push({ kind: 'pendant', fn, globeMat: p.globeMat, baseEmissive: 1.8, glow: null, baseGlowOpacity: 0, floorMat: null, baseFloorOpacity: 0, sparkLight, baseSpark: 26, sparkGlow, isHum: false });
      return;
    }
    const light = new THREE.PointLight(sp.color, sp.base, 19, 1.85);
    light.position.set(0, 3.52, sp.z);
    scene.add(light);
    let fn = () => 1;
    if (sp.flicker) fn = makeFlickerSchedule(313, { base: 1, gapMin: 2.6, gapMax: 6.2, durMin: 0.12, durMax: 0.52, mode: 'sputter', lowMin: 0.06, lowMax: 0.3, highMin: 0.55, highMax: 1.0 });
    flickerList.push({
      kind: 'pendant', fn, light, baseIntensity: sp.base, globeMat: p.globeMat, baseEmissive: 1.55,
      glow: p.glow, baseGlowOpacity: 0.46, floorMat: flMat, baseFloorOpacity: 0.036, isHum: !!sp.flicker,
    });

    if (sp.shadow) {
      // shadow-casting key spot from the same pendant
      const spot = new THREE.SpotLight(0xffc688, 35, 23, 1.03, 0.92, 1.7);
      spot.position.set(0, 3.97, sp.z);
      spot.target.position.set(0, 0, sp.z - 0.2);
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.camera.near = 0.35;
      spot.shadow.camera.far = 17;
      spot.shadow.bias = -0.0012;
      spot.shadow.normalBias = 0.025;
      spot.shadow.radius = 2.5;
      scene.add(spot, spot.target);
      refs.keySpot = spot;
    }
  });

  // ---- wall sconces ----
  const sconceSpecs = [
    { side: -1, z: 6.15, lit: true, point: true, intensity: 3.1, flicker: null, color: 0xffc282 },
    { side: 1, z: 6.95, lit: false, point: false, intensity: 0, flicker: null, color: 0xffbe7c },
    { side: 1, z: 2.12, lit: true, point: true, intensity: 2.9, flicker: 'soft', color: 0xffc280 },
    { side: -1, z: -2.82, lit: true, point: false, intensity: 0, flicker: 'soft', color: 0xffbc7a },
    { side: 1, z: -11.02, lit: true, point: true, intensity: 2.7, flicker: null, color: 0xffc282 },
    { side: -1, z: -12.02, lit: true, point: true, intensity: 3.2, flicker: null, color: 0xffc486 },
    { side: -1, z: -16.36, lit: true, point: true, intensity: 3.0, flicker: 'heavy', color: 0xffbe7c },
    { side: 1, z: -20.95, lit: true, point: false, intensity: 0, flicker: 'soft', color: 0xffc07e },
  ];
  refs.sconces = [];
  sconceSpecs.forEach((sp, i) => {
    const sc = PR.createSconce(sp.side, sp.z, { glowTex: T.glow, color: sp.color, lit: sp.lit });
    scene.add(sc.group);
    refs.sconces.push(sc);
    let fn = () => 1;
    if (sp.flicker === 'soft') fn = makeFlickerSchedule(500 + i * 13, { base: 0.98, gapMin: 3.2, gapMax: 7.5, durMin: 0.1, durMax: 0.42, mode: 'sputter', lowMin: 0.25, lowMax: 0.55, highMin: 0.78, highMax: 1.0 });
    if (sp.flicker === 'heavy') fn = makeFlickerSchedule(777, { base: 0.86, gapMin: 1.5, gapMax: 3.8, durMin: 0.2, durMax: 0.68, mode: 'sputter', lowMin: 0.03, lowMax: 0.22, highMin: 0.5, highMax: 1.0 });
    let light = null;
    if (sp.point) {
      light = new THREE.PointLight(sp.color, sp.intensity, 8.5, 1.85);
      light.position.copy(sc.lightPos);
      light.position.x = sp.side * 3.62;
      scene.add(light);
    }
    const floorMat = makeFloorGlow(scene, T, sp.side * 3.35, sp.z, 0.8, 2.0, sp.color, sp.point ? 0.055 : 0.0);
    if (sp.lit) {
      const bulbBase = sc.bulbMat.color.clone();
      flickerList.push({
        kind: 'sconce', fn, light, baseIntensity: sp.intensity, glassMat: sc.glassMat, baseEmissive: 1.25,
        bulbMat: sc.bulbMat, bulbBase, glow: sc.glow, baseGlowOpacity: 0.36, floorMat, baseFloorOpacity: sp.point ? 0.055 : 0.0, isHum: false,
      });
    }
  });

  // ---- small picture light for the founder portrait ----
  const picLight = new THREE.PointLight(0xffd4a0, 1.5, 3.2, 1.8);
  picLight.position.set(-3.55, 3.42, BAY_Z[1] + 0.3);
  scene.add(picLight);

  // ---- desk lamp ----
  const greenLight = new THREE.PointLight(0x5ff08f, 1.25, 5.2, 1.8);
  greenLight.position.copy(desk.lampLightPos);
  greenLight.position.x = 3.42;
  scene.add(greenLight);
  refs.greenLight = greenLight; refs.greenBase = 1.25;
  const deskFloor = makeFloorGlow(scene, T, 3.25, -4.65, 1.3, 2.3, 0x4fe086, 0.05);
  refs.deskFloorMat = deskFloor;

  // ---- morgue red spill ----
  const morgueLight = new THREE.PointLight(0xff2c24, 2.3, 5.5, 1.8);
  morgueLight.position.set(3.42, 0.62, BAY_Z[4] + 0.1);
  scene.add(morgueLight);
  refs.morgueLight = morgueLight; refs.morgueBase = 2.3;

  // ---- red beacon ----
  const beaconLight = new THREE.PointLight(0xff1c2a, 31, 13, 1.7);
  beaconLight.position.set(0, 3.55, -22.7);
  scene.add(beaconLight);
  refs.beaconLight = beaconLight; refs.beaconBase = 31;
  refs.beaconFloorMat = makeFloorGlow(scene, T, 0, -23.75, 4.0, 3.8, 0xff1c2a, 0.075);
}

/* ------------------------------------------------------------------ */
/* Atmosphere: fog, dust, dust shafts                                  */
/* ------------------------------------------------------------------ */
function buildAtmosphere(scene, T, refs) {
  refs.fogMats = [];
  // ground mist layers
  const mistGeo = new THREE.PlaneGeometry(8.2, 35.5);
  const specs = [
    { y: 0.1, z: -7, opacity: 0.085, seed: 1.7, color: 0x6fa3b2 },
    { y: 0.26, z: -7, opacity: 0.06, seed: 4.3, color: 0x5c93a6 },
    { y: 0.45, z: -8, opacity: 0.035, seed: 8.1, color: 0x547f90 },
  ];
  for (const sp of specs) {
    const mat = makeFogMaterial(sp.color, sp.opacity, sp.seed);
    refs.fogMats.push(mat);
    const m = new THREE.Mesh(mistGeo, mat);
    m.rotation.x = -PI / 2;
    m.position.set(0, sp.y, sp.z);
    m.renderOrder = 5;
    scene.add(m);
  }
  // red mist near the gate
  const redMat = makeFogMaterial(0xd83630, 0.055, 12.4);
  refs.fogMats.push(redMat);
  const redMist = new THREE.Mesh(mistGeo, redMat);
  redMist.rotation.x = -PI / 2;
  redMist.position.set(0, 0.2, -21.2);
  redMist.scale.set(0.86, 0.42, 1);
  redMist.renderOrder = 5;
  scene.add(redMist);

  // floating dust motes
  const N = 270;
  const rng = mulberry32(90210);
  const pos = new Float32Array(N * 3);
  const phase = new Float32Array(N);
  const size = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (rng() - 0.5) * 7.6;
    pos[i * 3 + 1] = 0.25 + rng() * 4.25;
    pos[i * 3 + 2] = 10.6 - rng() * 35.0;
    phase[i] = rng();
    size[i] = 0.35 + rng() * rng() * 1.35;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const dustMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uTex: { value: T.dust }, uColor: { value: new THREE.Color(0xffe4bc) }, uOpacity: { value: 0.3 } },
    vertexShader: /* glsl */ '\n      attribute float aPhase; attribute float aSize; uniform float uTime; varying float vA;\n      void main(){\n        vec3 p = position;\n        p.x += sin(uTime*0.12 + aPhase*6.283)*0.32 + sin(uTime*0.31 + aPhase*17.0)*0.05;\n        p.y += sin(uTime*0.18 + aPhase*11.0)*0.22;\n        p.z += cos(uTime*0.09 + aPhase*4.0)*0.36;\n        vec4 mv = modelViewMatrix*vec4(p,1.0);\n        gl_PointSize = clamp(aSize * (130.0 / max(1.0, -mv.z)), 1.0, 5.5);\n        vA = 0.35 + 0.65*(0.5+0.5*sin(uTime*0.8 + aPhase*39.0));\n        gl_Position = projectionMatrix*mv;\n      }\n    ',
    fragmentShader: /* glsl */ '\n      uniform sampler2D uTex; uniform vec3 uColor; uniform float uOpacity; varying float vA;\n      void main(){\n        vec4 t = texture2D(uTex, gl_PointCoord);\n        float a = t.a * vA * uOpacity;\n        gl_FragColor = vec4(uColor, a);\n      }\n    ',
  });
  const dust = new THREE.Points(geo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 6;
  scene.add(dust);
  refs.dustMat = dustMat;
}

/* ------------------------------------------------------------------ */
/* Camera state & controls                                             */
/* ------------------------------------------------------------------ */
const camState = {
  entered: false,
  viewIndex: 0,
  yaw: 0, pitch: 0, zoom: 1,
  tYaw: 0, tPitch: 0, tZoom: 1,
  dragging: false, lastX: 0, lastY: 0, dragMoved: 0,
  px: 0, py: 0, tpx: 0, tpy: 0,
  trans: null,
  introT: 0,
  hudHidden: false,
  lookTarget: new THREE.Vector3(-0.15, 2.08, -10.5),
};
const _pos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _sph = new THREE.Spherical();
const _offset = new THREE.Vector3();

function applyViewImmediate(view, camera, ui) {
  camera.position.fromArray(view.pos);
  camera.fov = view.fov;
  camState.lookTarget.fromArray(view.target);
  camera.lookAt(camState.lookTarget);
  camera.updateProjectionMatrix();
  camState.yaw = camState.tYaw = 0;
  camState.pitch = camState.tPitch = 0;
  camState.zoom = camState.tZoom = 1;
  camState.trans = null;
  if (ui) ui.setActiveView(VIEWS.indexOf(view), false);
}

function updateCamera(dt, t, camera, ui) {
  const v = VIEWS[camState.viewIndex];
  const k = 1 - Math.exp(-dt * 9.0);

  if (camState.trans) {
    const tr = camState.trans;
    const p = clamp((t - tr.t0) / tr.dur, 0, 1);
    const e = easeInOutCubic(p);
    _pos.lerpVectors(tr.fromPos, tr.toPos, e);
    // gentle lift on long moves
    _pos.y += Math.sin(e * PI) * 0.16 * tr.lift;
    _target.lerpVectors(tr.fromTarget, tr.toTarget, e);
    camera.fov = lerp(tr.fromFov, tr.toFov, e);
    camera.position.copy(_pos);
    camera.lookAt(_target);
    camera.updateProjectionMatrix();
    camState.lookTarget.copy(_target);
    if (p >= 1) {
      camState.trans = null;
      camState.yaw = camState.tYaw = camState.pitch = camState.tPitch = 0;
      camState.zoom = camState.tZoom = 1;
      camState.px = camState.tpx = 0; camState.py = camState.tpy = 0;
    }
    return;
  }

  if (!camState.entered) {
    // slow cinematic drift behind the title screen
    camState.introT += dt;
    camState.tYaw = Math.sin(t * 0.11) * 0.035;
    camState.tPitch = Math.sin(t * 0.083 + 1.2) * 0.014;
    camState.tZoom = 1.018 + Math.sin(t * 0.07) * 0.012;
  }

  camState.yaw += (camState.tYaw - camState.yaw) * k;
  camState.pitch += (camState.tPitch - camState.pitch) * k;
  camState.zoom += (camState.tZoom - camState.zoom) * k;
  camState.px += (camState.tpx - camState.px) * (1 - Math.exp(-dt * 4));
  camState.py += (camState.tpy - camState.py) * (1 - Math.exp(-dt * 4));

  _target.fromArray(v.target);
  _offset.fromArray(v.pos).sub(_target);
  _sph.setFromVector3(_offset);
  _sph.theta -= camState.yaw;
  _sph.phi = clamp(_sph.phi - camState.pitch, 0.42, 1.92);
  _sph.radius *= camState.zoom;
  _offset.setFromSpherical(_sph);
  _pos.copy(_target).add(_offset);

  // clamp inside the room to prevent clipping through walls
  _pos.x = clamp(_pos.x, -3.55, 3.55);
  _pos.y = clamp(_pos.y, 0.55, 4.3);
  _pos.z = clamp(_pos.z, -24.15, 10.45);

  // subtle handheld breathing
  if (camState.entered) {
    _pos.y += Math.sin(t * 0.85) * 0.004 + Math.sin(t * 1.9) * 0.0015;
    _pos.x += Math.sin(t * 0.6 + 1.1) * 0.003;
  }

  // pointer parallax offset on the look target
  const px = camState.entered ? camState.px * v.parallax : 0;
  const py = camState.entered ? camState.py * v.parallax * 0.5 : 0;
  camera.position.copy(_pos);
  camState.lookTarget.copy(_target);
  camera.lookAt(_target.x + px * (v.id === 'corridor' ? 1.0 : 0.5), _target.y + py, _target.z);
  if (Math.abs(camera.fov - v.fov) > 0.01) {
    camera.fov += (v.fov - camera.fov) * k;
    camera.updateProjectionMatrix();
  }
}

function goToView(idx, ui, audio, immediate = false) {
  idx = clamp(idx, 0, VIEWS.length - 1);
  if (idx === camState.viewIndex && !camState.trans && !immediate) {
    // re-center orbit
    camState.tYaw = camState.tPitch = 0; camState.tZoom = 1;
    return;
  }
  const fromPos = activeCamera.position.clone();
  const fromTarget = camState.lookTarget.clone();
  const fromFov = activeCamera.fov;
  camState.viewIndex = idx;
  const v = VIEWS[idx];
  const toPos = new THREE.Vector3().fromArray(v.pos);
  const toTarget = new THREE.Vector3().fromArray(v.target);
  const dist = fromPos.distanceTo(toPos);
  if (immediate || dist < 0.05) {
    camState.trans = null;
    camState.yaw = camState.tYaw = camState.pitch = camState.tPitch = 0;
    camState.zoom = camState.tZoom = 1;
  } else {
    camState.trans = {
      t0: lastTime, dur: clamp(1.5 + dist * 0.065, 1.7, 3.0), lift: clamp(dist / 9, 0.15, 1),
      fromPos: fromPos.clone(), fromTarget: fromTarget.clone(), fromFov,
      toPos, toTarget, toFov: v.fov,
    };
  }
  ui.setActiveView(idx, true);
  if (audio && camState.entered) audio.onViewChange(v.id);
}

let lastTime = 0;

/* ------------------------------------------------------------------ */
/* UI                                                                  */
/* ------------------------------------------------------------------ */
function setupUI({ params, skipIntro, paramView, hideHudParam, audio, refs }) {
  const $ = (id) => document.getElementById(id);
  const intro = $('intro');
  const body = document.body;
  const hud = $('hud');
  const viewsEl = $('views');
  const caption = $('viewCaption');
  const capIdx = $('capIdx');
  const capName = $('capName');
  const capEn = $('capEn');
  const capSub = $('capSub');
  const camIndex = $('camIndex');
  const camLens = $('camLens');
  const clockEl = $('clock');
  const tempEl = $('temp');
  const audioBtn = $('audioBtn');
  const audioLabel = $('audioLabel');
  const soundToggle = $('soundToggle');
  const enterBtn = $('enterBtn');
  const hudRestore = $('hudRestore');
  const hintText = $('hintText');
  let currentIdx = 0;

  // build nav buttons
  VIEWS.forEach((v, i) => {
    const b = document.createElement('button');
    b.className = 'view-btn';
    b.type = 'button';
    b.dataset.view = v.id;
    b.innerHTML = '<span class="vb-idx">' + v.num + '</span><span class="vb-text"><span class="vb-name">' + v.name + '</span><span class="vb-en">' + v.en + '</span></span><span class="vb-dot"></span>';
    b.addEventListener('click', () => {
      if (!camState.entered) return;
      if (camState.viewIndex !== i) {
        lastTime = elapsedGlobal;
        goToView(i, ui, audio);
      } else {
        camState.tYaw = 0; camState.tPitch = 0; camState.tZoom = 1;
      }
    });
    viewsEl.appendChild(b);
  });

  function setActiveView(idx, animate) {
    currentIdx = idx;
    const v = VIEWS[idx];
    [...viewsEl.children].forEach((el, i) => {
      el.classList.toggle('active', i === idx);
      el.setAttribute('aria-pressed', i === idx ? 'true' : 'false');
    });
    if (caption) {
      caption.classList.remove('swap');
      void caption.offsetWidth;
      capIdx.textContent = v.num;
      capName.textContent = v.name;
      capEn.textContent = v.en;
      capSub.textContent = v.sub;
      if (animate) caption.classList.add('swap');
    }
    if (camIndex) camIndex.textContent = v.num;
    if (camLens) camLens.textContent = v.lens;
  }

  function updateSoundUI() {
    const on = audio.enabled;
    if (audioBtn) {
      audioBtn.classList.toggle('on', on);
      audioBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (audioLabel) audioLabel.textContent = on ? 'SOUND ON' : 'SOUND OFF';
  }

  if (enterBtn) {
    enterBtn.addEventListener('click', () => {
      if (camState.entered) return;
      camState.entered = true;
      body.classList.add('entered');
      intro.classList.add('leaving');
      intro.setAttribute('aria-hidden', 'true');
      camState.tYaw = 0; camState.tPitch = 0; camState.tZoom = 1;
      camState.trans = { t0: elapsedGlobal, dur: 2.2, lift: 0.25, fromPos: activeCamera.position.clone(), fromTarget: camState.lookTarget.clone(), fromFov: activeCamera.fov, toPos: new THREE.Vector3().fromArray(VIEWS[0].pos), toTarget: new THREE.Vector3().fromArray(VIEWS[0].target), toFov: VIEWS[0].fov };
      window.setTimeout(() => { intro.style.display = 'none'; }, 1100);
      if (soundToggle && soundToggle.checked) audio.start().then(updateSoundUI);
      try { canvasFocus(); } catch (e) { /* ignore */ }
    });
  }
  function canvasFocus() { const c = document.getElementById('stage'); if (c) c.focus({ preventScroll: true }); }

  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      if (!audio.enabled) audio.start().then(updateSoundUI); else { audio.stop(); updateSoundUI(); }
    });
  }
  if (soundToggle) {
    soundToggle.addEventListener('change', () => {
      // only reflects intent before entering; after entering it toggles immediately
      if (camState.entered) { if (soundToggle.checked) audio.start().then(updateSoundUI); else { audio.stop(); updateSoundUI(); } }
    });
  }
  if (hudRestore) {
    hudRestore.addEventListener('click', () => { camState.hudHidden = false; body.classList.remove('hud-hidden'); });
  }

  // pointer orbit / zoom
  const stage = document.getElementById('stage');
  let downX = 0, downY = 0, downId = null;
  stage.addEventListener('pointerdown', (e) => {
    if (!camState.entered) return;
    if (e.button !== undefined && e.button !== 0) return;
    camState.dragging = true; downId = e.pointerId;
    downX = camState.lastX = e.clientX; downY = camState.lastY = e.clientY; camState.dragMoved = 0;
    try { stage.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!camState.entered) return;
    // parallax always
    const nx = (e.clientX / window.innerWidth) * 2 - 1;
    const ny = -((e.clientY / window.innerHeight) * 2 - 1);
    camState.tpx = nx; camState.tpy = ny;
    if (!camState.dragging || e.pointerId !== downId) return;
    const dx = e.clientX - camState.lastX;
    const dy = e.clientY - camState.lastY;
    camState.lastX = e.clientX; camState.lastY = e.clientY;
    camState.dragMoved += Math.abs(dx) + Math.abs(dy);
    const v = VIEWS[camState.viewIndex];
    camState.tYaw = clamp(camState.tYaw - dx * 0.0027, -v.yawMax, v.yawMax);
    camState.tPitch = clamp(camState.tPitch + dy * 0.0021, -v.pitchMax, v.pitchMax);
  });
  const endDrag = (e) => {
    if (downId !== null) {
      try { stage.releasePointerCapture(downId); } catch (err) { /* ignore */ }
    }
    camState.dragging = false; downId = null;
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', () => { camState.tpx = 0; camState.tpy = 0; });
  stage.addEventListener('wheel', (e) => {
    if (!camState.entered) return;
    e.preventDefault();
    const v = VIEWS[camState.viewIndex];
    camState.tZoom = clamp(camState.tZoom + e.deltaY * 0.0007, v.zoomMin, v.zoomMax);
  }, { passive: false });
  stage.addEventListener('dblclick', () => {
    if (!camState.entered) return;
    camState.tYaw = 0; camState.tPitch = 0; camState.tZoom = 1;
  });

  // keyboard
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !camState.entered) {
      if (enterBtn) enterBtn.click();
      return;
    }
    if (e.key === 'h' || e.key === 'H') {
      if (!camState.entered) return;
      camState.hudHidden = !camState.hudHidden;
      body.classList.toggle('hud-hidden', camState.hudHidden);
      return;
    }
    if (e.key === 'm' || e.key === 'M') {
      if (!audio.enabled) audio.start().then(updateSoundUI); else { audio.stop(); updateSoundUI(); }
      return;
    }
    if (!camState.entered) return;
    if (e.key >= '1' && e.key <= '4') {
      const idx = parseInt(e.key, 10) - 1;
      if (idx !== camState.viewIndex) { lastTime = elapsedGlobal; goToView(idx, ui, audio); }
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const dir = e.key === 'ArrowRight' ? 1 : -1;
      const idx = (camState.viewIndex + dir + VIEWS.length) % VIEWS.length;
      lastTime = elapsedGlobal; goToView(idx, ui, audio);
    }
  });

  // live HUD values (clock & temp)
  const t0 = 3 * 3600 + 17 * 60 + 12;
  let lastClock = -1;
  window.setInterval(() => {
    if (clockEl) {
      const s = Math.floor(t0 + elapsedGlobal);
      const hh = String(Math.floor(s / 3600) % 24).padStart(2, '0');
      const mm = String(Math.floor(s / 60) % 60).padStart(2, '0');
      const ss = String(s % 60).padStart(2, '0');
      clockEl.textContent = hh + ':' + mm + ':' + ss;
    }
    if (tempEl) tempEl.textContent = (11.4 + Math.sin(elapsedGlobal * 0.11) * 0.3 + Math.sin(elapsedGlobal * 0.7) * 0.05).toFixed(1) + '°C';
  }, 250);

  // applying query params
  if (paramView) {
    const idx = VIEWS.findIndex((v) => v.id === paramView);
    if (idx >= 0) { camState.viewIndex = idx; }
  }
  if (hideHudParam) body.classList.add('hud-hidden');
  if (skipIntro) {
    camState.entered = true;
    body.classList.add('entered', 'skip-intro');
    if (intro) { intro.style.display = 'none'; intro.classList.add('leaving'); }
  }

  const ui = {
    setActiveView,
    updateSoundUI,
  };
  ui.setActiveView(camState.viewIndex, false);
  updateSoundUI();
  return ui;
}

let elapsedGlobal = 0;
let activeCamera = null;
