// 海螺小姐骑章鱼 —— 入口：场景组装、两种模式（骑行 / 三视图）、交互与 UI。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { shared } from './toon.js';
import { loadTextures } from './textures.js';
import { createGirl } from './character.js';
import { createOctopus } from './octopus.js';
import { createEnvironment, WATER } from './environment.js';
import { createFx } from './fx.js';
import { REF_SHEET } from './assets.js';

const params = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const stage = $('#stage');
if (params.get('ui') === '0') document.body.classList.add('no-ui');

// ---------------------------------------------------------------- 渲染器

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
} catch (err) {
  $('#loading').hidden = true;
  $('#fallback').hidden = false;
  throw err;
}
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(WATER.horizon);
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const fog = new THREE.Fog(WATER.horizon, 36, 120);
const studioBg = new THREE.Color('#fdfbf7');
const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.5, 500);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 7;
controls.maxDistance = 80;
controls.maxPolarAngle = Math.PI * 0.64;
controls.autoRotateSpeed = 1.6;

const env = createEnvironment();
scene.add(env.group);
const octo = createOctopus();
scene.add(octo.root);
const fx = createFx(scene);

// ---------------------------------------------------------------- 状态

const JUMP_T = 0.85;
const RIDE_SCALE = 1.15; // 骑在章鱼上时把角色放大一点，主体更突出
const EXPR_NAMES = { smile: '微笑', happy: '开心', wow: '惊讶', wink: '眨眼' };
const state = {
  mode: 'ride', // ride | studio
  view: null, // front | side | back | null（默认 3/4 视角）
  expr: 'smile',
  tempExpr: null, // 动作触发的临时表情
  speed: 0, // 0..1 冲刺程度
  dashLeft: 0, // 冲刺剩余时间；按住空格时为 Infinity
  jump: -1, // 跳跃计时
  ink: -1, // 喷墨计时
  autoRotate: false,
  frozen: params.has('freeze'),
  time: +(params.get('t') || 0),
  userMoved: false,
};

// 相机取景：每种模式的注视点、默认方位角 / 仰角，以及需要完整入镜的宽高
const FRAME = {
  ride: { target: new THREE.Vector3(0, 3.0, 0), az: 0.4, el: 0.1, w: 15.5, h: 16.5 },
  studio: { target: new THREE.Vector3(0, 2.75, 0), az: 0, el: 0.0, w: 8.6, h: 9.4 },
};

function frameDistance(mode) {
  const f = FRAME[mode];
  const t = Math.tan((camera.fov * Math.PI) / 360);
  const byHeight = f.h / (2 * t);
  const byWidth = f.w / (2 * t * camera.aspect);
  return Math.max(byHeight, byWidth) * 1.04;
}

function viewPosition(mode, view) {
  const f = FRAME[mode];
  const az = view === 'front' ? 0 : view === 'side' ? Math.PI / 2 : view === 'back' ? Math.PI : f.az;
  const el = view ? 0.02 : f.el;
  const d = frameDistance(mode);
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(f.target);
}

// 相机过渡：在以注视点为球心的球坐标里插值，转动时距离不会塌陷
let tween = null;
function flyTo(mode, view, dur = 0.7) {
  state.view = view;
  state.userMoved = false;
  const target = FRAME[mode].target;
  const to = viewPosition(mode, view);
  if (dur <= 0) {
    tween = null;
    camera.position.copy(to);
    controls.target.copy(target);
    controls.update();
    return;
  }
  const sph = (p) => {
    const o = p.clone().sub(target);
    const d = o.length();
    return { az: Math.atan2(o.x, o.z), el: Math.asin(o.y / d), d };
  };
  const a = sph(camera.position);
  const b = sph(to);
  let daz = b.az - a.az;
  while (daz > Math.PI) daz -= Math.PI * 2;
  while (daz < -Math.PI) daz += Math.PI * 2;
  tween = { a, daz, b, from: controls.target.clone(), to: target.clone(), t: 0, dur };
}
controls.addEventListener('start', () => {
  tween = null;
  state.userMoved = true;
});

function updateCamera(dt) {
  if (tween) {
    tween.t = Math.min(1, tween.t + dt / tween.dur);
    const k = tween.t * tween.t * (3 - 2 * tween.t);
    const az = tween.a.az + tween.daz * k;
    const el = tween.a.el + (tween.b.el - tween.a.el) * k;
    const d = tween.a.d + (tween.b.d - tween.a.d) * k;
    controls.target.lerpVectors(tween.from, tween.to, k);
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(controls.target);
    if (tween.t >= 1) tween = null;
  }
  controls.autoRotate = state.autoRotate && !tween;
  controls.update();
}

// ---------------------------------------------------------------- 模式与动作

let girl = null;

function setMode(mode, instant = false) {
  if (mode !== 'ride' && mode !== 'studio') return;
  state.mode = mode;
  const ride = mode === 'ride';
  env.group.visible = ride;
  octo.root.visible = ride;
  fx.studioShadow.visible = !ride;
  scene.fog = ride ? fog : null;
  scene.background = ride ? null : studioBg;
  renderer.setClearColor(ride ? WATER.horizon : studioBg);
  if (ride) {
    octo.tilt.add(girl.root);
    girl.root.position.copy(octo.seat);
    girl.root.scale.setScalar(RIDE_SCALE);
    girl.snapPose('ride');
  } else {
    scene.add(girl.root);
    girl.root.position.set(0, 0, 0);
    girl.root.scale.setScalar(1);
    girl.snapPose('stand');
    state.dashLeft = 0;
    state.jump = -1;
    state.ink = -1;
  }
  document.body.classList.toggle('studio', !ride);
  for (const b of document.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === mode);
  $('#actions').querySelectorAll('button').forEach((b) => (b.disabled = !ride));
  $('#btn-theme').disabled = !ride;
  flyTo(mode, ride ? null : 'front', instant ? 0 : 0.8);
  syncViewButtons();
}

function syncViewButtons() {
  for (const b of document.querySelectorAll('[data-view]')) b.classList.toggle('on', b.dataset.view === state.view);
}

function setExpression(name) {
  state.expr = name;
  state.tempExpr = null;
  $('#btn-expr').textContent = `表情：${EXPR_NAMES[name]}`;
}
function cycleExpression() {
  const list = Object.keys(EXPR_NAMES);
  setExpression(list[(list.indexOf(state.expr) + 1) % list.length]);
}
function tempExpression(name, seconds) {
  state.tempExpr = { name, left: seconds };
}

function dash(seconds = 1.5) {
  if (state.mode !== 'ride') return;
  state.dashLeft = seconds;
  tempExpression('happy', seconds);
}
function jump() {
  if (state.mode !== 'ride' || state.jump >= 0) return;
  state.jump = 0;
  tempExpression('happy', 1.0);
}
function ink() {
  if (state.mode !== 'ride') return;
  state.ink = 0;
  tempExpression('wow', 1.3);
  octo.body.updateWorldMatrix(true, false);
  const origin = octo.spout.clone().applyMatrix4(octo.body.matrixWorld);
  fx.squirt(origin, new THREE.Vector3(0, -0.25, 1).normalize());
}

function updateActions(dt) {
  // 冲刺
  if (state.dashLeft > 0) state.dashLeft -= dt;
  const want = state.mode === 'ride' && state.dashLeft > 0 ? 1 : 0;
  state.speed += (want - state.speed) * (1 - Math.exp(-dt * (want ? 5 : 3)));
  if (state.speed < 0.002 && !want) state.speed = 0;
  // 跳跃 / 喷墨计时
  if (state.jump >= 0) {
    state.jump += dt;
    if (state.jump >= JUMP_T) state.jump = -1;
  }
  if (state.ink >= 0) {
    state.ink += dt;
    if (state.ink >= 1.4) state.ink = -1;
  }
  if (state.tempExpr) {
    state.tempExpr.left -= dt;
    if (state.tempExpr.left <= 0) state.tempExpr = null;
  }
  const cur = state.tempExpr ? state.tempExpr.name : state.expr;
  girl.setExpression(cur);
  octo.setExpression(cur === 'wow' ? 'wow' : cur === 'happy' ? 'happy' : 'smile');
}

// ---------------------------------------------------------------- 每帧

const _light = new THREE.Vector3();
const _cam = new THREE.Vector3();

function updateLight() {
  // 主光来自相机左上方：转动视角时角色始终受光均匀，接近人设图的平光效果
  _cam.copy(camera.position).sub(controls.target).setY(0).normalize();
  _light.set(0, 0.8, 0).addScaledVector(_cam, 0.55);
  _light.x += _cam.z * 0.4;
  _light.z += -_cam.x * 0.4;
  _light.normalize().transformDirection(camera.matrixWorldInverse);
  shared.uLightDir.value.copy(_light);
}

function updateRide(t, dt) {
  const sp = state.speed;
  const ju = state.jump >= 0 ? state.jump / JUMP_T : -1;
  const arc = ju >= 0 ? Math.sin(Math.PI * ju) : 0;
  const jumpY = ju >= 0 ? 3.4 * 4 * ju * (1 - ju) : 0;
  const bob = 0.35 * Math.sin(t * 1.1) + 0.08 * Math.sin(t * 2.2 + 1);
  octo.root.position.set(0, 0.6 + bob + jumpY, 0.8 * sp);
  octo.root.scale.set(1 - 0.06 * arc, 1 + 0.1 * arc, 1 - 0.06 * arc);
  octo.tilt.rotation.set(0.24 * sp + 0.04 * Math.sin(t * 0.9) - 0.16 * arc, 0, 0.035 * Math.sin(t * 0.7));
  // 喷墨：先猛地一缩，再慢慢舒展
  const ik = state.ink >= 0 ? state.ink : -1;
  const squeeze = ik >= 0 ? Math.max(0, 1 - ik / 0.35) * Math.min(1, ik / 0.05) : 0;
  const curl = ik >= 0 ? Math.min(1, ik / 0.12) * Math.max(0, 1 - (ik - 0.25) / 0.9) : 0;
  octo.update(t, dt, { speed: sp, stretch: arc, curl, squeeze });
  girl.setPose(sp > 0.45 ? 'dash' : 'ride');
  girl.update(t, dt, sp);
  shared.uWind.value.set(1 - sp, 0, 0.8 - 1.8 * sp, 0.03 + 0.27 * sp);
  const h = renderer.domElement.height;
  env.update(t, dt, camera, octo.root.position, sp, h);
  env.setShadow(octo.root.position.x, octo.root.position.z, 6.5 + jumpY * 0.9, 0.34 - jumpY * 0.045);
  const pxScale = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
  fx.update(t, dt, sp, octo.root.position, pxScale);
}

function updateStudio(t, dt) {
  girl.setPose('stand');
  girl.update(t, dt, 0);
  shared.uWind.value.set(1, 0, 0.8, 0.03);
}

let last = performance.now();
function frame(now) {
  const dt = state.frozen ? 0 : Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  const t = state.time;
  shared.uTime.value = t;
  updateActions(dt);
  if (state.mode === 'ride') updateRide(t, dt);
  else updateStudio(t, dt);
  camera.fov = 35 + 7 * state.speed;
  camera.updateProjectionMatrix();
  updateCamera(dt);
  updateLight();
  renderer.render(scene, camera);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  // 用户没动过相机时，随窗口比例重新取景（竖屏会自动拉远）
  if (!state.userMoved) flyTo(state.mode, state.view, 0);
}
window.addEventListener('resize', resize);

// ---------------------------------------------------------------- UI

function bindUI() {
  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
  for (const b of document.querySelectorAll('[data-view]')) {
    b.addEventListener('click', () => {
      flyTo(state.mode, b.dataset.view);
      syncViewButtons();
    });
  }
  $('#btn-expr').addEventListener('click', cycleExpression);
  $('#btn-theme').addEventListener('click', () => {
    $('#btn-theme').textContent = `章鱼：${octo.cycleTheme().name}`;
  });
  $('#btn-dash').addEventListener('click', () => dash(1.5));
  $('#btn-jump').addEventListener('click', jump);
  $('#btn-ink').addEventListener('click', ink);
  const toggle = (btn, on) => {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
  };
  $('#btn-rotate').addEventListener('click', () => {
    state.autoRotate = !state.autoRotate;
    toggle($('#btn-rotate'), state.autoRotate);
  });
  const ref = $('#ref');
  $('#ref-img').src = REF_SHEET;
  const setRef = (on) => {
    ref.hidden = !on;
    toggle($('#btn-ref'), on);
  };
  $('#btn-ref').addEventListener('click', () => setRef(ref.hidden));
  $('#ref-close').addEventListener('click', () => setRef(false));

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key.toLowerCase()) {
      case ' ':
        e.preventDefault();
        dash(Infinity);
        break;
      case 'j':
        jump();
        break;
      case 'i':
        ink();
        break;
      case 'e':
        cycleExpression();
        break;
      case 'r':
        $('#btn-rotate').click();
        break;
      case 'h':
        $('#btn-ref').click();
        break;
      case 'm':
        setMode(state.mode === 'ride' ? 'studio' : 'ride');
        break;
      case '1':
      case '2':
      case '3':
        flyTo(state.mode, ['front', 'side', 'back'][+e.key - 1]);
        syncViewButtons();
        break;
      default:
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ' && state.dashLeft === Infinity) state.dashLeft = 0.35;
  });
}

// ---------------------------------------------------------------- 启动

window.__app = {
  state,
  scene,
  camera,
  controls,
  renderer,
  get girl() {
    return girl;
  },
  octo,
  setMode,
  flyTo,
  setExpression,
  dash,
  jump,
  ink,
  setTime: (t) => (state.time = t),
  freeze: (v) => (state.frozen = v),
};

bindUI();
loadTextures()
  .then(() => {
    girl = createGirl();
    const mode = params.get('mode') === 'studio' ? 'studio' : 'ride';
    setMode(mode, true);
    if (params.get('view')) {
      flyTo(mode, params.get('view'), 0);
      syncViewButtons();
    }
    if (params.get('expr')) setExpression(params.get('expr'));
    // 调试用：直接指定相机方位角 / 仰角 / 距离
    if (params.has('az') || params.has('el') || params.has('dist')) {
      const az = (+params.get('az') || 0) * (Math.PI / 180);
      const el = (+params.get('el') || 0) * (Math.PI / 180);
      const d = +params.get('dist') || frameDistance(mode);
      const target = FRAME[mode].target.clone();
      target.x = +params.get('tx') || 0;
      target.y = +params.get('ty') || target.y;
      tween = null;
      state.userMoved = true;
      controls.target.copy(target);
      camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(target);
      controls.update();
    }
    resize();
    $('#loading').hidden = true;
    renderer.setAnimationLoop(frame);
    window.__ready = true;
  })
  .catch((err) => {
    $('#loading').hidden = true;
    $('#fallback').hidden = false;
    console.error(err);
  });
