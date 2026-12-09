// 海底环境：渐变水色穹顶、带焦散和软阴影的沙地、石头 / 珊瑚 / 海草 / 海星、光柱、气泡、浮游颗粒。
import * as THREE from 'three';
import { toon } from './toon.js';
import { Strand } from './geo.js';
import { makeSoftDotTexture } from './textures.js';

export const WATER = {
  top: '#9be8f2',
  horizon: '#3aa7cf',
  deep: '#0e5c94',
};

export const FLOOR_Y = -7;

/** 固定种子的随机数，保证每次打开布局一致 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SKY_FRAG = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uDeep;
varying vec3 vDir;
void main() {
  float y = normalize(vDir).y;
  // 地平线以下保持水色：沙地远处会融进这个颜色，接缝才看不出来
  vec3 c = y > 0.0 ? mix(uHorizon, uTop, pow(y, 0.5)) : uHorizon;
  c += vec3(0.22, 0.26, 0.2) * pow(max(y, 0.0), 5.0); // 水面透下来的光晕
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;

const FLOOR_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FLOOR_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSand;
uniform vec3 uSandDark;
uniform vec3 uFog;
uniform vec3 uShadow; // xy = 阴影中心 xz，z = 半径
uniform float uShadowStrength;
varying vec3 vWorld;

// 平铺的水面焦散（改写自 Dave Hoskins 的 Tileable Water Caustic）
float caustic(vec2 uv, float time) {
  const mat3 m = mat3(-2.0, -1.0, 2.0, 3.0, -2.0, 1.0, 1.0, 2.0, 2.0);
  vec3 a = vec3(uv, time) * m;
  vec3 b = a * m * 0.4;
  vec3 c = b * m * 0.3;
  return pow(min(min(length(0.5 - fract(a)), length(0.5 - fract(b))), length(0.5 - fract(c))), 7.0) * 25.0;
}

void main() {
  vec2 p = vWorld.xz;
  // 沙纹
  float ripple = sin(p.x * 0.8 + sin(p.y * 0.33 + p.x * 0.11) * 2.2) * 0.5 + 0.5;
  float ripple2 = sin(p.y * 1.7 + sin(p.x * 0.5) * 1.6) * 0.5 + 0.5;
  vec3 col = mix(uSandDark, uSand, 0.35 + 0.45 * smoothstep(0.25, 0.8, ripple) + 0.2 * ripple2);
  // 焦散
  float c = caustic(p * 0.11, uTime * 0.45);
  col += vec3(0.5, 0.72, 0.66) * c * 0.42;
  // 角色脚下的软阴影
  float d = length(p - uShadow.xy);
  col *= 1.0 - uShadowStrength * (1.0 - smoothstep(uShadow.z * 0.25, uShadow.z, d));
  // 远处融进水色
  float dist = length(p - cameraPosition.xz);
  col = mix(col, uFog, smoothstep(22.0, 95.0, dist));
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const RAY_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying float vV;
void main() {
  vV = uv.y;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const RAY_FRAG = /* glsl */ `
uniform float uTime;
uniform float uPhase;
uniform float uAlpha;
varying vec3 vNormal;
varying vec3 vView;
varying float vV;
void main() {
  // 边缘淡出，让光柱看起来有体积
  float facing = abs(dot(normalize(vNormal), normalize(vView)));
  float a = pow(facing, 2.0) * pow(vV, 1.6) * uAlpha;
  a *= 0.75 + 0.25 * sin(uTime * 0.7 + uPhase);
  gl_FragColor = vec4(vec3(0.85, 1.0, 0.95) * a, 1.0);
  #include <colorspace_fragment>
}`;

const BUBBLE_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vView = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const BUBBLE_FRAG = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vView);
  float fres = pow(1.0 - abs(dot(n, v)), 2.0);
  float h = smoothstep(0.9, 0.97, dot(n, normalize(v + vec3(-0.4, 0.7, 0.5))));
  vec3 col = mix(vec3(0.75, 0.95, 1.0), vec3(1.0), fres) + h;
  float a = clamp(0.1 + 0.8 * fres + h, 0.0, 1.0);
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`;

const DUST_VERT = /* glsl */ `
uniform float uTime;
uniform float uSize;
varying float vAlpha;
void main() {
  vec3 p = position;
  p.x += sin(uTime * 0.31 + p.y * 1.7) * 0.6;
  p.y += sin(uTime * 0.23 + p.x * 1.3) * 0.5;
  p.z += cos(uTime * 0.27 + p.y * 1.1) * 0.6;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (1.0 + 0.5 * sin(p.x * 7.0 + uTime)) / -mv.z;
  vAlpha = 0.35 + 0.3 * sin(uTime * 0.9 + p.z * 3.0);
}`;
const DUST_FRAG = /* glsl */ `
uniform sampler2D map;
varying float vAlpha;
void main() {
  float a = texture2D(map, gl_PointCoord).a * vAlpha;
  gl_FragColor = vec4(vec3(0.85, 1.0, 0.97) * a, 1.0);
  #include <colorspace_fragment>
}`;

function rockGeometry(rand, detail = 2) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  const a = rand() * 6;
  const b = rand() * 6;
  const c = rand() * 6;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * 2.6 + a) * Math.sin(v.y * 2.2 + b) * Math.sin(v.z * 2.9 + c);
    v.multiplyScalar(1 + 0.22 * n);
    if (v.y < -0.35) v.y = -0.35 + (v.y + 0.35) * 0.2; // 压平底部
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function starfishGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.36 : 1;
    const a = (i / 10) * Math.PI * 2;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3, curveSegments: 4 });
  g.rotateX(-Math.PI / 2);
  return g;
}

/** 递归分叉的珊瑚：返回若干根锥形管 */
function coralBranches(rand, origin, dirVec, len, rad, depth, out) {
  const end = origin.clone().addScaledVector(dirVec, len);
  const mid = origin.clone().lerp(end, 0.5).add(new THREE.Vector3((rand() - 0.5) * len * 0.3, 0, (rand() - 0.5) * len * 0.3));
  out.push({ pts: [origin, mid, end], r0: rad, r1: rad * 0.62 });
  if (depth <= 0) return;
  const n = depth > 1 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const d = dirVec
      .clone()
      .add(new THREE.Vector3((rand() - 0.5) * 1.5, 0.35 + rand() * 0.5, (rand() - 0.5) * 1.5))
      .normalize();
    coralBranches(rand, end, d, len * (0.62 + rand() * 0.16), rad * 0.62, depth - 1, out);
  }
}

export function createEnvironment() {
  const group = new THREE.Group();
  group.name = 'environment';
  const rand = mulberry32(20261209);

  // ---------- 水色穹顶 ----------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(190, 32, 20),
    new THREE.ShaderMaterial({
      uniforms: {
        uTop: { value: new THREE.Color(WATER.top) },
        uHorizon: { value: new THREE.Color(WATER.horizon) },
        uDeep: { value: new THREE.Color(WATER.deep) },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);

  // ---------- 沙地 ----------
  const floorMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSand: { value: new THREE.Color('#8fd3c6') },
      uSandDark: { value: new THREE.Color('#62b3b6') },
      uFog: { value: new THREE.Color(WATER.horizon) },
      uShadow: { value: new THREE.Vector3(0, 0, 6) },
      uShadowStrength: { value: 0.32 },
    },
    vertexShader: FLOOR_VERT,
    fragmentShader: FLOOR_FRAG,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(170, 96).rotateX(-Math.PI / 2), floorMat);
  floor.position.y = FLOOR_Y;
  group.add(floor);

  // ---------- 石头 / 珊瑚 / 海草 / 海星 ----------
  const decor = new THREE.Group();
  group.add(decor);
  const rockMats = ['#5f8fa8', '#4f7f9c', '#7a86b0', '#6aa3ad'].map((c) => toon({ color: c, shade: [0.72, 0.8, 0.92] }));
  const coralCols = ['#ff8fa3', '#ffab66', '#b79cff', '#ffd166', '#ff7d9c'];
  const starGeo = starfishGeometry();
  const starMats = ['#ff9a5c', '#ff7d9c', '#ffd166'].map((c) => toon({ color: c, shade: [0.9, 0.72, 0.74] }));
  const seaCols = ['#3fbf8f', '#2fa37a', '#6fd08c', '#38b2a6'];

  // 以角色为圆心摆一圈，正前方（朝向默认相机）只放矮的东西，不挡视线
  const frontness = (x, z) => z / (Math.hypot(x, z) || 1); // 1 = 正前方
  const place = (obj, x, z, y = 0) => {
    obj.position.set(x, FLOOR_Y + y, z);
    decor.add(obj);
    return obj;
  };

  for (let i = 0; i < 26; i++) {
    const ang = rand() * Math.PI * 2;
    const r = 11 + rand() * 24;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const front = frontness(x, z);
    const big = 1.2 + rand() * 2.6;
    const rock = new THREE.Mesh(rockGeometry(rand), rockMats[i % rockMats.length]);
    rock.scale.set(big * (0.9 + rand() * 0.6), big * (front > 0.55 ? 0.45 : 0.7 + rand() * 0.7), big * (0.9 + rand() * 0.6));
    rock.rotation.y = rand() * 6;
    place(rock, x, z, big * 0.3);
    if (rand() < 0.55) {
      const s = new THREE.Mesh(rockGeometry(rand, 1), rockMats[(i + 1) % rockMats.length]);
      const sb = big * 0.5;
      s.scale.set(sb * 1.2, sb * 0.8, sb);
      place(s, x + big * 1.3 * (rand() - 0.5) * 2, z + big * 1.3 * (rand() - 0.5) * 2, sb * 0.25);
    }
  }

  // 珊瑚
  for (let i = 0; i < 13; i++) {
    const ang = rand() * Math.PI * 2;
    const r = 12 + rand() * 20;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    if (frontness(x, z) > 0.6) continue;
    const col = coralCols[i % coralCols.length];
    const mat = toon({ color: col, shade: [0.88, 0.7, 0.8] });
    const coral = new THREE.Group();
    const kind = i % 3;
    if (kind === 0) {
      // 分叉珊瑚
      const branches = [];
      coralBranches(rand, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 1, 0), 1.5 + rand() * 0.8, 0.3, 2, branches);
      for (const b of branches) {
        const c = new THREE.CatmullRomCurve3(b.pts);
        const strand = new Strand({
          point: (t, out) => c.getPoint(t, out),
          radius: (t) => b.r0 + (b.r1 - b.r0) * t,
          out: (p, t, target) => target.set(p.x, 0.2, p.z).normalize(),
          segs: 8,
          radial: 7,
        });
        coral.add(new THREE.Mesh(strand.geometry, mat));
      }
      coral.scale.setScalar(1.1 + rand() * 0.9);
    } else if (kind === 1) {
      // 管状珊瑚
      const n = 5 + Math.floor(rand() * 4);
      for (let k = 0; k < n; k++) {
        const h = 1.2 + rand() * 2.2;
        const rr = 0.28 + rand() * 0.22;
        const tube = new THREE.Mesh(
          new THREE.LatheGeometry(
            [
              [rr * 0.7, 0],
              [rr, h * 0.85],
              [rr * 1.25, h],
              [rr * 0.95, h + 0.06],
              [rr * 0.7, h - 0.2],
              [0.0001, h - 0.3],
            ].map(([a, b]) => new THREE.Vector2(a, b)),
            12,
          ),
          mat,
        );
        const a = (k / n) * Math.PI * 2;
        tube.position.set(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
        tube.rotation.set((rand() - 0.5) * 0.5, 0, (rand() - 0.5) * 0.5);
        coral.add(tube);
      }
      coral.scale.setScalar(1.0 + rand() * 0.8);
    } else {
      // 圆球珊瑚
      const ball = new THREE.Mesh(rockGeometry(rand, 3), mat);
      ball.scale.set(1.5, 1.1, 1.5);
      ball.position.y = 0.8;
      coral.add(ball);
      coral.scale.setScalar(1.0 + rand() * 0.9);
    }
    place(coral, x + 2, z - 1);
  }

  // 海草
  const seaMats = seaCols.map((c) => toon({ color: c, shade: [0.72, 0.84, 0.86], sway: true, swayAmp: 5.5, side: THREE.DoubleSide }));
  for (let i = 0; i < 34; i++) {
    const ang = rand() * Math.PI * 2;
    const r = 10.5 + rand() * 26;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const front = frontness(x, z);
    const h = (front > 0.5 ? 2.2 : 3.5) + rand() * 3.5;
    const w = 0.42 + rand() * 0.3;
    const lean = (rand() - 0.5) * 1.2;
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(lean * 0.3, h * 0.35, lean * 0.2),
      new THREE.Vector3(-lean * 0.2, h * 0.7, lean * 0.5),
      new THREE.Vector3(lean * 0.5, h, lean * 0.3),
    ]);
    const strand = new Strand({
      point: (t, out) => c.getPoint(t, out),
      width: (t) => w * (1 - 0.75 * t * t),
      thick: () => 0.06,
      out: (p, t, target) => target.set(Math.cos(i * 1.3), 0, Math.sin(i * 1.3)),
      segs: 14,
      radial: 6,
    });
    const m = new THREE.Mesh(strand.geometry, seaMats[i % seaMats.length]);
    m.frustumCulled = false;
    place(m, x, z);
  }

  // 海星
  for (let i = 0; i < 9; i++) {
    const ang = rand() * Math.PI * 2;
    const r = 7 + rand() * 16;
    const star = new THREE.Mesh(starGeo, starMats[i % starMats.length]);
    star.scale.setScalar(0.6 + rand() * 0.6);
    star.rotation.set((rand() - 0.5) * 0.25, rand() * 6, (rand() - 0.5) * 0.25);
    place(star, Math.sin(ang) * r, Math.cos(ang) * r, 0.02);
  }

  // ---------- 光柱 ----------
  const rays = [];
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPhase: { value: i * 1.9 }, uAlpha: { value: 0.05 + rand() * 0.035 } },
      vertexShader: RAY_VERT,
      fragmentShader: RAY_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    const len = 70;
    const top = 0.8 + rand() * 0.9;
    const bottom = top * (2.4 + rand() * 1.2);
    const ray = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, len, 20, 1, true), mat);
    const ang = rand() * Math.PI * 2;
    // 离角色远一点，别把主体冲淡
    const r = 14 + rand() * 22;
    ray.position.set(Math.sin(ang) * r, FLOOR_Y + len / 2 - 4, Math.cos(ang) * r);
    ray.rotation.set(0.16 + rand() * 0.1, 0, -0.22 - rand() * 0.1);
    ray.renderOrder = 5;
    group.add(ray);
    rays.push(ray);
  }

  // ---------- 气泡 ----------
  const BUBBLES = 72;
  const bubbles = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 14, 10),
    new THREE.ShaderMaterial({
      vertexShader: BUBBLE_VERT,
      fragmentShader: BUBBLE_FRAG,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
    BUBBLES,
  );
  bubbles.frustumCulled = false;
  bubbles.renderOrder = 6;
  group.add(bubbles);
  const bubbleState = [];
  const TOP = 22;
  for (let i = 0; i < BUBBLES; i++) {
    bubbleState.push({ follow: i < 22, x: 0, y: -99, z: 0, speed: 1.2 + rand() * 1.6, size: 0.1 + rand() * 0.2, phase: rand() * 6, delay: rand() * 4 });
  }
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _pos = new THREE.Vector3();
  const respawn = (b, origin) => {
    if (b.follow && origin) {
      const a = rand() * Math.PI * 2;
      const r = 1.5 + rand() * 3.5;
      b.x = origin.x + Math.sin(a) * r;
      b.z = origin.z + Math.cos(a) * r - 1.0;
      b.y = origin.y - 3.2 - rand() * 1.5;
    } else {
      const a = rand() * Math.PI * 2;
      const r = 5 + rand() * 24;
      b.x = Math.sin(a) * r;
      b.z = Math.cos(a) * r;
      b.y = FLOOR_Y + rand() * 1.5;
    }
  };
  bubbleState.forEach((b) => {
    respawn(b, null);
    b.y = FLOOR_Y + rand() * (TOP - FLOOR_Y);
  });

  // ---------- 浮游颗粒 ----------
  const dustGeo = new THREE.BufferGeometry();
  {
    const n = 320;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = (rand() - 0.5) * 60;
      pos[i * 3 + 1] = FLOOR_Y + 1 + rand() * 30;
      pos[i * 3 + 2] = (rand() - 0.5) * 60;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  }
  const dust = new THREE.Points(
    dustGeo,
    new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uSize: { value: 70 }, map: { value: makeSoftDotTexture(64) } },
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  dust.frustumCulled = false;
  dust.renderOrder = 4;
  group.add(dust);

  return {
    group,
    floorMat,
    /**
     * @param {number} t 秒
     * @param {number} dt 帧间隔
     * @param {THREE.Camera} camera
     * @param {THREE.Vector3} [origin] 章鱼位置（气泡从它身边冒出）
     * @param {number} [burst] 0..1 冲刺时气泡更密
     * @param {number} [viewportH] 画布像素高度（点精灵按像素换算大小）
     */
    update(t, dt, camera, origin, burst = 0, viewportH = 800) {
      sky.position.copy(camera.position);
      floorMat.uniforms.uTime.value = t;
      dust.material.uniforms.uTime.value = t;
      dust.material.uniforms.uSize.value = (70 * viewportH) / 800;
      for (const r of rays) r.material.uniforms.uTime.value = t;

      for (let i = 0; i < BUBBLES; i++) {
        const b = bubbleState[i];
        if (b.delay > 0) {
          b.delay -= dt * (1 + burst * 3);
        } else {
          b.y += b.speed * dt * (1 + burst * 1.5);
          if (b.y > TOP) {
            respawn(b, origin);
            b.delay = b.follow ? rand() * 1.2 : 0;
          }
        }
        const wob = Math.sin(t * 1.6 + b.phase) * 0.25;
        _pos.set(b.x + wob, b.y, b.z + Math.cos(t * 1.3 + b.phase) * 0.2);
        const sc = b.size * (1 + 0.12 * Math.sin(t * 3 + b.phase)) * (b.follow ? 0.8 : 1);
        _s.set(sc, sc * 1.08, sc);
        _m.compose(_pos, _q, _s);
        bubbles.setMatrixAt(i, _m);
      }
      bubbles.instanceMatrix.needsUpdate = true;
    },
    /** 沙地上的软阴影：中心 (x, z)、半径、浓度 */
    setShadow(x, z, radius, strength) {
      floorMat.uniforms.uShadow.value.set(x, z, radius);
      floorMat.uniforms.uShadowStrength.value = strength;
    },
  };
}
