// 章鱼坐骑：圆脑袋 + 八条程序化触手（每帧按方向角积分出中心线）+ 吸盘 + 可换配色。
import * as THREE from 'three';
import { toon, addOutline, weldNormals } from './toon.js';
import { Strand, smoothstep, lathe, dir } from './geo.js';
import { makeOctoFaceTexture, OCTO_RANGE, OCTO_CY } from './textures.js';

export const OCTO_THEMES = [
  { name: '珊瑚粉', body: '#ff7d85', belly: '#ffd9cf', spot: '#ffa3a8', cup: '#fff1e6', shade: [0.9, 0.66, 0.76] },
  { name: '蜜桃橙', body: '#ff9a5c', belly: '#ffe4c7', spot: '#ffb884', cup: '#fff3e0', shade: [0.92, 0.7, 0.66] },
  { name: '薄荷绿', body: '#58cfae', belly: '#dcf7ea', spot: '#8be3c8', cup: '#f2fff8', shade: [0.74, 0.84, 0.9] },
  { name: '葡萄紫', body: '#a98bf0', belly: '#e9e0ff', spot: '#c5b0ff', cup: '#f6f1ff', shade: [0.8, 0.72, 0.92] },
];

const MANTLE = { rx: 2.7, ry: 2.3, rz: 2.6 };

/** 头部曲面：上圆下收，头顶向后仰、后脑更鼓 */
function mantleShape(d, out) {
  let x = d.x * MANTLE.rx;
  let y = d.y * MANTLE.ry;
  let z = d.z * MANTLE.rz;
  if (d.y > 0) {
    z -= 0.4 * d.y * d.y;
    y += 0.22 * d.y * smoothstep(0.1, 0.9, -d.z);
  } else {
    const k = 1 - 0.24 * smoothstep(0.25, 1.0, -d.y);
    x *= k;
    z *= k;
  }
  return out.set(x, y, z);
}

// 头顶 / 后脑的浅色斑点（单位方向 + 角半径）
const SPOTS = [
  [0.5, 0.72, -0.48, 0.2],
  [-0.58, 0.62, -0.52, 0.24],
  [0.08, 0.93, -0.36, 0.17],
  [-0.3, 0.8, 0.5, 0.15],
  [0.78, 0.42, 0.12, 0.16],
  [-0.82, 0.34, -0.2, 0.18],
  [0.32, 0.5, -0.8, 0.2],
  [-0.22, 0.3, -0.93, 0.16],
  [0.7, 0.6, -0.38, 0.13],
].map(([x, y, z, r]) => ({ d: new THREE.Vector3(x, y, z).normalize(), r }));

const TENT_SEGS = 34;
const TENT_RADIAL = 10;
const CUPS_PER_ROW = 10;

// 八条触手的方位角（度，0 = 正前方）。正面两条偏向两侧当「手」，不挡脸。
const ANGLES = [50, 100, 145, 168, 192, 215, 260, 310];
const TENTACLES = ANGLES.map((deg, k) => {
  const ang = (deg * Math.PI) / 180;
  const front = k === 0 || k === ANGLES.length - 1;
  return {
    front,
    rx: Math.sin(ang),
    rz: Math.cos(ang),
    dx: Math.sin(ang), // 冲刺时会向后偏
    dz: Math.cos(ang),
    sx: Math.cos(ang),
    sz: -Math.sin(ang),
    len: front ? 4.9 : 5.6,
    phi0: front ? -0.16 : -0.55, // 起始方向角：向外、略向下
    tc0: front ? 0.4 : 0.5, // 从哪里开始卷
    curl: front ? 3.9 : 4.4, // 发梢卷过的角度
    phase: k * 1.7,
    phase2: k * 2.3 + 0.5,
    table: new Float32Array((TENT_SEGS + 1) * 3),
  };
});

const tentRadius = (t) => 0.72 * Math.pow(1 - t, 0.8) + 0.07;

/**
 * 在「径向 - 竖直」平面里按方向角积分出一条触手的中心线，存进 p.table（r, y, 侧摆）。
 * 方向角先平后卷，越到发梢卷得越急，形成一个小卷。
 * @param {number} speed   0..1 冲刺：触手向后拖直
 * @param {number} stretch 0..1 跳跃：触手下伸
 * @param {number} curl    0..1 喷墨：触手猛地蜷紧
 */
function integrate(p, time, speed, stretch, curl) {
  const n = TENT_SEGS;
  const ds = p.len / n;
  const tab = p.table;
  const phi0 = p.phi0 + (-0.12 - p.phi0) * speed - 0.95 * stretch;
  const turn = p.curl + (1.2 - p.curl) * speed + 2.2 * curl;
  // 冲刺时整条触手甩向身后
  let dx = p.rx * (1 - 0.92 * speed);
  let dz = p.rz * (1 - 0.92 * speed) - 0.92 * speed;
  const dl = Math.hypot(dx, dz) || 1;
  dx /= dl;
  dz /= dl;
  p.dx = dx;
  p.dz = dz;
  p.sx = dz;
  p.sz = -dx;
  let r = 1.7;
  let y = -1.75;
  let lat = 0;
  for (let i = 0; i <= n; i++) {
    tab[i * 3] = r;
    tab[i * 3 + 1] = y;
    tab[i * 3 + 2] = lat;
    const t = i / n;
    const u = Math.max(0, (t - p.tc0) / (1 - p.tc0));
    const phi = phi0 + turn * Math.pow(u, 1.7) + 0.3 * Math.sin(5.2 * t - 2.2 * time + p.phase) * t * (1 - 0.6 * speed);
    r += Math.cos(phi) * ds;
    y += Math.sin(phi) * ds;
    lat += 0.16 * Math.cos(4.4 * t - 1.8 * time + p.phase2) * t * ds * (1 - 0.5 * speed);
  }
}

/** 中心线上参数 t 处的点（对积分表做 Catmull-Rom 插值） */
function tentaclePoint(p, t, out) {
  const f = Math.min(0.9999, Math.max(0, t)) * TENT_SEGS;
  const i = Math.floor(f);
  const k = f - i;
  const tab = p.table;
  const a = Math.max(0, i - 1) * 3;
  const b = i * 3;
  const c = Math.min(TENT_SEGS, i + 1) * 3;
  const d = Math.min(TENT_SEGS, i + 2) * 3;
  const k2 = k * k;
  const k3 = k2 * k;
  const w0 = -0.5 * k3 + k2 - 0.5 * k;
  const w1 = 1.5 * k3 - 2.5 * k2 + 1;
  const w2 = -1.5 * k3 + 2 * k2 + 0.5 * k;
  const w3 = 0.5 * k3 - 0.5 * k2;
  const r = tab[a] * w0 + tab[b] * w1 + tab[c] * w2 + tab[d] * w3;
  const y = tab[a + 1] * w0 + tab[b + 1] * w1 + tab[c + 1] * w2 + tab[d + 1] * w3;
  const lat = tab[a + 2] * w0 + tab[b + 2] * w1 + tab[c + 2] * w2 + tab[d + 2] * w3;
  return out.set(p.dx * r + p.sx * lat, y, p.dz * r + p.sz * lat);
}

export function createOctopus() {
  const root = new THREE.Group();
  root.name = 'octopus';
  const tilt = new THREE.Group(); // 冲刺时整体前倾
  root.add(tilt);
  const body = new THREE.Group(); // 喷水推进的收缩
  tilt.add(body);

  const cBody = new THREE.Color();
  const cBelly = new THREE.Color();
  const cSpot = new THREE.Color();
  const cTmp = new THREE.Color();

  // ---------- 头部 ----------
  const mantleGeo = new THREE.SphereGeometry(1, 64, 44).rotateY(-Math.PI / 2);
  const dirs = new Float32Array(mantleGeo.attributes.position.count * 3);
  {
    const p = mantleGeo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      dirs[i * 3] = v.x;
      dirs[i * 3 + 1] = v.y;
      dirs[i * 3 + 2] = v.z;
      mantleShape(v, v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    mantleGeo.computeVertexNormals();
    weldNormals(mantleGeo);
  }
  const mantleColors = new Float32Array(mantleGeo.attributes.position.count * 3);
  mantleGeo.setAttribute('color', new THREE.BufferAttribute(mantleColors, 3));
  const mantleMat = toon({ vertexColors: true, rim: 0.22, rimColor: 0xffffff });
  const mantle = new THREE.Mesh(mantleGeo, mantleMat);
  addOutline(mantle, 0.034);
  body.add(mantle);

  // 脸：正面投影贴图
  const face = makeOctoFaceTexture();
  {
    const LON = 66;
    const LAT0 = -50;
    const LAT1 = 46;
    const NX = 40;
    const NY = 32;
    const pos = [];
    const uv = [];
    const idx = [];
    const p = new THREE.Vector3();
    const px = new THREE.Vector3();
    const py = new THREE.Vector3();
    const n = new THREE.Vector3();
    const at = (lon, lat, out) => mantleShape(dir(lon, lat, 1, out), out);
    for (let j = 0; j <= NY; j++) {
      for (let i = 0; i <= NX; i++) {
        const lon = -LON + (2 * LON * i) / NX;
        const lat = LAT0 + ((LAT1 - LAT0) * j) / NY;
        at(lon, lat, p);
        at(lon + 0.5, lat, px).sub(p);
        at(lon, lat + 0.5, py).sub(p);
        n.crossVectors(px, py).normalize();
        p.addScaledVector(n, 0.03);
        pos.push(p.x, p.y, p.z);
        uv.push(0.5 + p.x / (2 * OCTO_RANGE), 0.5 + (p.y - OCTO_CY) / (2 * OCTO_RANGE));
        if (i < NX && j < NY) {
          const a = j * (NX + 1) + i;
          const b = a + NX + 1;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const faceMesh = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        map: face.texture,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    faceMesh.renderOrder = 2;
    body.add(faceMesh);
  }

  // 裙边（触手根部连在一起的那一圈）
  const webMat = toon({ rim: 0.15 });
  const web = new THREE.Mesh(lathe([[2.9, -2.35], [2.62, -1.98], [2.1, -1.72], [1.4, -1.62]], 56), webMat);
  addOutline(web, 0.034);
  body.add(web);
  const webUnder = new THREE.Mesh(lathe([[0.0001, -2.02], [1.6, -2.2], [2.86, -2.35]], 48), toon({ color: '#ffffff' }));
  body.add(webUnder);

  // ---------- 触手 ----------
  const tentMat = toon({ vertexColors: true, rim: 0.2 });
  for (const p of TENTACLES) integrate(p, 0, 0, 0, 0);
  const tentacles = TENTACLES.map((p) => {
    const strand = new Strand({
      point: (t, out) => tentaclePoint(p, t, out),
      radius: tentRadius,
      out: (pt, t, target) => target.set(0, 1, 0),
      transport: true,
      colorAt: (t, ang, out) => {
        // 截面下半圈是浅色肚皮
        const b = smoothstep(0.2, -0.6, Math.sin(ang)) * smoothstep(0.02, 0.22, t);
        return out.copy(cBody).lerp(cBelly, b);
      },
      segs: TENT_SEGS,
      radial: TENT_RADIAL,
    });
    const mesh = new THREE.Mesh(strand.geometry, tentMat);
    mesh.frustumCulled = false;
    addOutline(mesh, 0.03);
    tilt.add(mesh);
    return { p, strand, mesh };
  });

  // ---------- 吸盘 ----------
  const cupMat = toon({ color: '#ffffff' });
  const cupGeo = new THREE.SphereGeometry(1, 12, 8).scale(1, 0.42, 1);
  const cups = new THREE.InstancedMesh(cupGeo, cupMat, TENTACLES.length * CUPS_PER_ROW * 2);
  cups.frustumCulled = false;
  tilt.add(cups);

  const _p = new THREE.Vector3();
  const _n = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const _d = new THREE.Vector3();
  const _x = new THREE.Vector3();
  const _z = new THREE.Vector3();
  const _sc = new THREE.Vector3();
  const _m = new THREE.Matrix4();

  function updateCups() {
    let n = 0;
    for (const { strand } of tentacles) {
      const f = strand.frames;
      for (let i = 0; i < CUPS_PER_ROW; i++) {
        const t = 0.16 + (0.7 * i) / (CUPS_PER_ROW - 1);
        const ring = Math.round(t * TENT_SEGS) * 9;
        _p.set(f[ring], f[ring + 1], f[ring + 2]);
        _n.set(f[ring + 3], f[ring + 4], f[ring + 5]);
        _s.set(f[ring + 6], f[ring + 7], f[ring + 8]);
        const r = tentRadius(t);
        const size = 0.36 * Math.pow(r / 0.79, 0.75);
        for (const side of [-1, 1]) {
          // 肚皮一侧（-n）左右各一排
          _d.copy(_n).multiplyScalar(-Math.cos(0.5)).addScaledVector(_s, side * Math.sin(0.5));
          _x.crossVectors(_d, _s).normalize();
          _z.crossVectors(_x, _d);
          _sc.set(size, size, size);
          _m.makeBasis(_x, _d, _z).scale(_sc);
          _m.setPosition(_p.x + _d.x * r * 0.9, _p.y + _d.y * r * 0.9, _p.z + _d.z * r * 0.9);
          cups.setMatrixAt(n++, _m);
        }
      }
    }
    cups.instanceMatrix.needsUpdate = true;
  }

  // ---------- 配色 ----------
  function applyTheme(theme) {
    cBody.set(theme.body);
    cBelly.set(theme.belly);
    cSpot.set(theme.spot);
    const shade = new THREE.Color().setRGB(...theme.shade);
    for (const m of [mantleMat, webMat, tentMat, cupMat, webUnder.material]) m.uniforms.uShadeTint.value.copy(shade);
    webMat.uniforms.uColor.value.copy(cBody);
    webUnder.material.uniforms.uColor.value.copy(cBelly).multiplyScalar(0.82);
    cupMat.uniforms.uColor.value.set(theme.cup);
    // 头部：底色 + 头顶斑点 + 底部肚皮色
    const v = new THREE.Vector3();
    for (let i = 0; i < mantleColors.length / 3; i++) {
      v.set(dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]);
      cTmp.copy(cBody);
      for (const s of SPOTS) {
        const ang = Math.acos(Math.min(1, Math.max(-1, v.dot(s.d))));
        cTmp.lerp(cSpot, 1 - smoothstep(s.r * 0.72, s.r, ang));
      }
      cTmp.lerp(cBelly, 0.75 * smoothstep(-0.35, -0.9, v.y));
      mantleColors[i * 3] = cTmp.r;
      mantleColors[i * 3 + 1] = cTmp.g;
      mantleColors[i * 3 + 2] = cTmp.b;
    }
    mantleGeo.attributes.color.needsUpdate = true;
    for (const { strand } of tentacles) {
      const col = strand.geometry.attributes.color;
      for (let i = 0; i <= TENT_SEGS; i++) {
        const t = i / TENT_SEGS;
        for (let j = 0; j <= TENT_RADIAL; j++) {
          const b = smoothstep(0.2, -0.6, Math.sin((j / TENT_RADIAL) * Math.PI * 2)) * smoothstep(0.02, 0.22, t);
          cTmp.copy(cBody).lerp(cBelly, b);
          col.setXYZ(i * (TENT_RADIAL + 1) + j, cTmp.r, cTmp.g, cTmp.b);
        }
      }
      col.needsUpdate = true;
    }
  }

  let themeIndex = 0;
  applyTheme(OCTO_THEMES[0]);

  // ---------- 动画 ----------
  let expr = 'smile';
  let blinkTimer = 2.4;
  let blinkClock = -1;
  let drawn = '';
  const applyFace = (blink) => {
    const key = `${expr}:${blink}`;
    if (key !== drawn) {
      face.redraw(expr, blink);
      drawn = key;
    }
  };

  const api = {
    root,
    tilt,
    body,
    /** 骑乘点：章鱼头顶略靠后，裙摆刚好搭在头顶上 */
    seat: new THREE.Vector3(0, 2.6, -0.3),
    /** 墨汁喷口（正面下方） */
    spout: new THREE.Vector3(0, -1.3, 2.5),
    get theme() {
      return themeIndex;
    },
    cycleTheme() {
      themeIndex = (themeIndex + 1) % OCTO_THEMES.length;
      applyTheme(OCTO_THEMES[themeIndex]);
      return OCTO_THEMES[themeIndex];
    },
    get expression() {
      return expr;
    },
    setExpression(name) {
      expr = name;
      applyFace(0);
    },
    /**
     * @param {number} t 秒
     * @param {number} dt 帧间隔
     * @param {object} s  { speed, stretch, curl, squeeze }，均为 0..1
     */
    update(t, dt, s = {}) {
      const speed = s.speed ?? 0;
      const stretch = s.stretch ?? 0;
      const curl = s.curl ?? 0;
      const squeeze = s.squeeze ?? 0;
      // 喷水推进：慢涨快缩
      const beat = Math.sin(t * 2.2);
      const pulse = 0.028 * beat - 0.09 * squeeze;
      body.scale.set(1 + pulse, 1 - pulse * 0.8, 1 + pulse);
      for (const { p, strand } of tentacles) {
        integrate(p, t, speed, stretch, curl);
        strand.update();
      }
      updateCups();

      blinkTimer -= dt;
      if (blinkTimer <= 0 && blinkClock < 0) {
        blinkClock = 0;
        blinkTimer = 2.6 + Math.random() * 3.4;
      }
      let blink = 0;
      if (blinkClock >= 0) {
        blinkClock += dt;
        const b = blinkClock / 0.18;
        if (b >= 1) blinkClock = -1;
        else blink = b < 0.25 || b > 0.75 ? 0.5 : 1;
      }
      applyFace(blink);
    },
  };
  return api;
}
