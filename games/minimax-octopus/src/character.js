// Q 版「海螺小姐」——按 MiniMax 人设图建模。
//
// 坐标约定（人设单位）：头部中心为原点，脸朝 +z，角色左侧为 +x，y 向上；
// 1 单位 ≈ 半个脸宽。整只角色挂在 root 下，root 原点是坐垫（骑乘点）。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, addOutline, weldNormals } from './toon.js';
import { Strand, keys, smoothstep, dir, curve, lathe, taperOutline } from './geo.js';
import {
  C,
  FACE_RANGE,
  drawLogo,
  makeFaceTexture,
  makeBandTexture,
  makeTrimTexture,
  makeTartanTexture,
  makeCoatTexture,
  makeBadgeTexture,
  makeBagTexture,
  makeBuckleTexture,
  makeDeviceTexture,
} from './textures.js';
import { LOGO_MASK_SIZE } from './assets.js';

const SEAT_Y = -3.5; // 坐垫在模型坐标里的高度
const HIP_Y = -3.0; // 髋部（身体前倾的支点）
const COAT_TOP = -1.14;
const COAT_BOT = -3.43;
const COAT_Z = 0.66; // 外套前后压扁比例
const BELT_Y = -2.52;

// ------------------------------------------------------------------ 头部曲面

const HEAD_N = 3.5;

/**
 * 头部曲面：上半球 + 下半「麻薯」形超椭球（脸颊鼓、下巴平）。
 * 人设图里脸在眼睛高度几乎和脸宽一样宽，普通球体会把腮红和眼角挤出轮廓。
 * @param {THREE.Vector3} d 单位方向
 */
function headShape(d, target = new THREE.Vector3()) {
  let { x, y, z } = d;
  if (y < 0) {
    const a = -y;
    const k = Math.pow(1 - Math.pow(a, HEAD_N), 1 / HEAD_N) / Math.sqrt(Math.max(1e-6, 1 - a * a));
    x *= k;
    z *= k;
  }
  return target.set(x, y, z);
}

/** 头部曲面上的一点（lon/lat 为球面角，s 为相对头部的放大倍数） */
function hp(lon, lat, s = 1, target = new THREE.Vector3()) {
  return headShape(dir(lon, lat, 1, target), target).multiplyScalar(s);
}

/** 柱坐标点：ang=0 朝正面，+90° 朝角色左侧 */
function cyl(ang, r, y, target = new THREE.Vector3()) {
  const a = (ang * Math.PI) / 180;
  return target.set(r * Math.sin(a), y, r * Math.cos(a));
}

function deform(geo, fn) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    fn(v, v);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return geo;
}

/** 一维 Catmull-Rom 样条：pts = [[x, y], ...]，x 递增 */
function spline1d(pts) {
  const n = pts.length;
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0;
    while (i < n - 2 && x > pts[i + 1][0]) i++;
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[i + 1];
    const h = x1 - x0;
    const t = (x - x0) / h;
    const m0 = i > 0 ? (y1 - pts[i - 1][1]) / (x1 - pts[i - 1][0]) : (y1 - y0) / h;
    const m1 = i < n - 2 ? (pts[i + 2][1] - y0) / (pts[i + 2][0] - x0) : (y1 - y0) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * m1;
  };
}

const coatRadius = spline1d([
  [COAT_BOT, 1.58],
  [-3.2, 1.47],
  [-2.75, 1.27],
  [-2.3, 1.12],
  [-1.9, 1.01],
  [-1.6, 0.92],
  [-1.42, 0.8],
  [-1.27, 0.58],
  [COAT_TOP, 0.36],
]);
const coatFrontZ = (y) => coatRadius(y) * COAT_Z;

// ------------------------------------------------------------------ 头发轮廓

// 头发整体是一个「钟形」大发量：人设图里脸只占中间一小块，两侧头发比脸宽一倍多。
// [y, r]：从发梢到头顶
const BELL = [
  [-1.4, 2.3],
  [-1.15, 2.26],
  [-0.85, 2.2],
  [-0.4, 2.08],
  [0.1, 1.85],
  [0.6, 1.55],
  [1.0, 1.22],
  [1.3, 1.05],
  [1.52, 0.7],
  [1.62, 0.0],
];
const bellR = spline1d(BELL);
/**
 * 各方向的发量系数：耳朵后面（120° 附近）最蓬，后脑收一些；
 * 太阳穴到耳朵这一段上半部鼓起来盖住头侧，下半部收紧让耳朵和耳坠露出来。
 */
const hairF = (ang, y) => {
  const a = Math.abs(ang);
  let f = a <= 125 ? 0.52 + 0.6 * smoothstep(96, 118, a) : 1.12 - 0.38 * smoothstep(125, 180, a);
  f += 0.4 * smoothstep(50, 75, a) * (1 - smoothstep(96, 118, a)) * (1 - smoothstep(0.3, -0.35, y));
  return f;
};
const hairR = (ang, y) => bellR(y) * (1 + (hairF(ang, y) - 1) * (1 - smoothstep(0.9, 1.3, y)));

// ------------------------------------------------------------------ 小部件几何

/** 海螺（塔形螺）：尖端在 y=0，宽端在 y=length；带顶点色的橙/奶油条纹 */
function shellGeometry({ length = 0.6, radius = 0.17, whorls = 4, tipUp = false, pinkTip = false }) {
  const steps = 44;
  const profile = [];
  const tOf = (i) => (tipUp ? 1 - i / steps : i / steps); // t=0 尖端；y 随 i 递增，法线才朝外
  for (let i = 0; i <= steps; i++) {
    const t = tOf(i);
    const body = Math.pow(Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.5), 0.72);
    const cap = 1 - 0.9 * smoothstep(0.84, 1.0, t);
    const ridge = 1 + 0.17 * Math.sin(t * whorls * Math.PI * 2 - 0.9);
    profile.push([Math.max(0.0001, radius * body * cap * ridge), (tipUp ? 1 - t : t) * length]);
  }
  const g = lathe(profile, 20);
  const orange = new THREE.Color('#f59a4a');
  const cream = new THREE.Color('#fde2c0');
  const pink = new THREE.Color('#f28ba0');
  const col = new Float32Array(g.attributes.position.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i <= steps; i++) {
    const t = tOf(i);
    const ridge = Math.sin(t * whorls * Math.PI * 2 - 0.9);
    c.copy(orange).lerp(cream, smoothstep(0.1, 0.95, ridge));
    if (pinkTip) c.lerp(pink, 1 - smoothstep(0.0, 0.42, t));
    for (let j = 0; j <= 20; j++) {
      const k = (j * (steps + 1) + i) * 3;
      col[k] = c.r;
      col[k + 1] = c.g;
      col[k + 2] = c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return taperOutline(g, 0.06);
}

/** 毛球（录音笔防风罩）：带噪声起伏的球 */
function pomGeometry(r, seed = 1) {
  const g = new THREE.IcosahedronGeometry(r, 3);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n =
      Math.sin((v.x * 23) / r + seed) * Math.sin((v.y * 19) / r + seed * 2) * Math.sin((v.z * 21) / r + seed * 3) +
      0.5 * Math.sin((v.x * 47) / r + 1.3) * Math.sin((v.z * 43) / r + 2.1);
    v.multiplyScalar(1 + 0.1 * n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return weldNormals(g);
}

/** 蝴蝶结的一只耳朵：靠近结的一端收窄 */
function bowLoopGeometry() {
  const g = new THREE.SphereGeometry(1, 22, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (p.getX(i) + 1) / 2; // 0 靠结 → 1 远端
    const pinch = 0.22 + 0.78 * smoothstep(0.0, 0.8, u);
    p.setXYZ(i, u * 0.62, p.getY(i) * pinch * 0.3, p.getZ(i) * (0.07 + 0.05 * u));
  }
  g.computeVertexNormals();
  return weldNormals(g);
}

/** 单色 logo 贴图（透明底），用于帽子上的贴花 */
function makeLogoTexture(color, width) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = Math.round((width * LOGO_MASK_SIZE[1]) / LOGO_MASK_SIZE[0]);
  drawLogo(c.getContext('2d'), c.width / 2, c.height / 2, c.width, color);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ------------------------------------------------------------------ 姿态

/**
 * 姿态参数（弧度）。手臂静止时自然下垂（沿 -y）。
 * arm/elbow = [rx, ry, rz]，leg = [rx 前摆, ry, rz 外展]。
 */
const POSES = {
  // 人设图站姿：右手自然下垂，左手托着海螺
  stand: {
    lean: 0,
    head: [0, 0, 0],
    legL: [0, 0, 0.06],
    legR: [0, 0, -0.06],
    armL: [-0.3, 0, 0.24],
    elbowL: [-1.3, 0, 0.1],
    armR: [0.12, 0, -0.82],
    elbowR: [-0.15, 0, 0.28],
    wave: 0,
  },
  // 骑乘：双腿跨坐，右手举起挥手
  ride: {
    lean: 0.1,
    head: [-0.06, 0, 0.05],
    legL: [0, -0.45, 0.98],
    legR: [0, 0.45, -0.98],
    armL: [-0.5, 0, 0.55],
    elbowL: [-1.4, 0, 0],
    armR: [0, 0, -2.05],
    elbowR: [0, 0, -0.5],
    wave: 1,
  },
  // 冲刺：身体前倾，右手抓住章鱼
  dash: {
    lean: 0.34,
    head: [-0.26, 0, 0],
    legL: [0, 0.5, 1.05],
    legR: [0, -0.5, -1.05],
    armL: [-0.7, 0, 0.5],
    elbowL: [-1.25, 0, 0],
    armR: [-0.5, 0, -0.75],
    elbowR: [-0.7, 0, 0.2],
    wave: 0,
  },
};

const EXPR_LIST = ['smile', 'happy', 'wow', 'wink'];

// ------------------------------------------------------------------ 主体

export function createGirl() {
  const root = new THREE.Group();
  root.name = 'girl';
  const model = new THREE.Group();
  model.position.y = -SEAT_Y;
  root.add(model);

  // ---------- 材质 ----------
  const skin = toon({ color: C.skin, shade: [0.98, 0.8, 0.76] });
  const hairMat = toon({ vertexColors: true, sway: true, shade: [0.93, 0.72, 0.7], rim: 0.28 });
  const cream = toon({ color: C.cream, shade: [0.87, 0.73, 0.75], rim: 0.18 });
  const pink = toon({ color: C.pink, shade: [0.88, 0.68, 0.76] });
  const pinkLight = toon({ color: '#f7a8b8', shade: [0.9, 0.72, 0.78] });
  const white = toon({ color: C.white, shade: [0.86, 0.78, 0.84] });
  const gold = toon({ color: C.gold, shade: [0.85, 0.66, 0.6] });
  const dark = toon({ color: '#3a3238', shade: [0.75, 0.72, 0.8] });
  const gray = toon({ color: '#a8a2a8', shade: [0.8, 0.76, 0.84] });
  const tan = toon({ color: '#e2b48e', shade: [0.86, 0.72, 0.7] });
  const shellMat = toon({ vertexColors: true, shade: [0.9, 0.72, 0.7] });
  const trimMat = toon({ map: makeTrimTexture(3, 1), shade: [0.88, 0.7, 0.76], side: THREE.DoubleSide });
  const tartanMat = toon({ map: makeTartanTexture(9, 1.6), shade: [0.84, 0.72, 0.74] });
  const sleeveDark = toon({ color: '#b98c86', shade: [0.86, 0.74, 0.76] });

  const part = (geo, mat, outline = 0.022, opts = {}) => {
    const m = new THREE.Mesh(geo, mat);
    if (outline) addOutline(m, outline, opts);
    return m;
  };

  // ---------- 头部 ----------
  const head = new THREE.Group(); // 颈部支点
  head.position.set(0, -1.02, 0);
  const headParts = new THREE.Group();
  headParts.position.y = 1.02;
  head.add(headParts);

  const headGeo = deform(new THREE.SphereGeometry(1, 56, 40).rotateY(-Math.PI / 2), headShape);
  headGeo.computeVertexNormals();
  weldNormals(headGeo);
  headParts.add(part(headGeo, skin, 0.024));

  // 五官：把正面投影坐标的贴图贴到头部曲面上（从正面看与人设图一致）
  const face = makeFaceTexture();
  {
    const LON = 105;
    const LAT0 = -82;
    const LAT1 = 36;
    const NX = 48;
    const NY = 36;
    const pos = [];
    const uv = [];
    const idx = [];
    const p = new THREE.Vector3();
    const px = new THREE.Vector3();
    const py = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let j = 0; j <= NY; j++) {
      for (let i = 0; i <= NX; i++) {
        const lon = -LON + (2 * LON * i) / NX;
        const lat = LAT0 + ((LAT1 - LAT0) * j) / NY;
        hp(lon, lat, 1, p);
        hp(lon + 0.5, lat, 1, px).sub(p);
        hp(lon, lat + 0.5, 1, py).sub(p);
        n.crossVectors(px, py).normalize();
        p.addScaledVector(n, 0.006);
        pos.push(p.x, p.y, p.z);
        uv.push(0.5 + p.x / (2 * FACE_RANGE), 0.5 + p.y / (2 * FACE_RANGE));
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
    headParts.add(faceMesh);
  }

  // 耳朵 + 海螺耳坠
  const earrings = [];
  for (const s of [-1, 1]) {
    const ear = part(new THREE.SphereGeometry(1, 20, 16), skin, 0.02);
    ear.scale.set(0.36, 0.38, 0.13);
    ear.position.set(1.3 * s, -0.52, -0.1);
    ear.rotation.y = 0.25 * s;
    headParts.add(ear);
    const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), toon({ color: '#f6c3b6', shade: [0.95, 0.8, 0.8] }));
    inner.scale.set(0.2, 0.24, 0.07);
    inner.position.set(1.34 * s, -0.52, -0.03);
    inner.rotation.y = 0.25 * s;
    headParts.add(inner);

    const swing = new THREE.Group();
    swing.position.set(1.3 * s, -0.86, -0.1);
    const hook = part(new THREE.TorusGeometry(0.05, 0.018, 6, 14), gold, 0);
    hook.position.y = -0.03;
    const shell = part(shellGeometry({ length: 0.62, radius: 0.17, whorls: 4, pinkTip: true }), shellMat, 0.016);
    shell.position.y = -0.68;
    swing.add(hook, shell);
    headParts.add(swing);
    earrings.push({ swing, side: s });
  }

  // ---------- 头发 ----------
  const HAIR_TOP = new THREE.Color(C.hairTop);
  const HAIR_MID = new THREE.Color(C.hairMid);
  const HAIR_TIP = new THREE.Color(C.hairTip);
  const HAIR_LIGHT = new THREE.Color(C.hairLight);
  const HAIR_PINK = new THREE.Color(C.hairPink);
  const hairGrad = (t, out, tipFrom = 0.5) =>
    out.copy(HAIR_TOP).lerp(HAIR_MID, smoothstep(0.25, 0.7, t)).lerp(HAIR_TIP, smoothstep(tipFrom, 1.0, t));
  const hairGroup = new THREE.Group();
  headParts.add(hairGroup);

  // 发壳：钟形发量的本体。正面在刘海下面收口，两侧和后面一直包到发梢。
  // 发束盖在它外面，它负责填掉发束之间的缝。
  {
    const NA = 96;
    const NY = 30;
    const yTop = 1.6;
    const pos = [];
    const col = [];
    const idx = [];
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i <= NA; i++) {
      const ang = -180 + (360 * i) / NA;
      const a = Math.abs(ang);
      const yEnd = 0.8 - 1.6 * smoothstep(50, 72, a);
      const wide = smoothstep(96, 118, a); // 耳朵后面的大发量部分
      for (let j = 0; j <= NY; j++) {
        const y = yTop + ((yEnd - yTop) * j) / NY;
        let r = hairR(ang, y) - (0.1 + 0.12 * wide) * smoothstep(1.35, 0.95, y);
        r -= (0.12 + 0.28 * wide) * smoothstep(yEnd + 0.22, yEnd, y); // 底边向内收，避免露出一圈硬边
        cyl(ang, r, y, p);
        pos.push(p.x, p.y, p.z);
        c.copy(HAIR_TOP).lerp(HAIR_TIP, 0.85 * smoothstep(-0.4, -1.1, y));
        col.push(c.r, c.g, c.b);
        if (i < NA && j < NY) {
          const k = i * (NY + 1) + j;
          idx.push(k, k + 1, k + NY + 1, k + NY + 1, k + 1, k + NY + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    weldNormals(g);
    hairGroup.add(part(g, hairMat, 0.02, { sway: true }));
  }

  // 发束
  const lock = (points, { w, th, color, out, segs = 18 }) => {
    const c = curve(points);
    const strand = new Strand({
      point: (t, target) => c.getPoint(t, target),
      width: keys(w),
      thick: keys(th),
      color,
      out,
      transport: true,
      segs,
      radial: 8,
    });
    const m = new THREE.Mesh(strand.geometry, hairMat);
    m.frustumCulled = false;
    addOutline(m, 0.019, { sway: true });
    hairGroup.add(m);
    return m;
  };
  /**
   * 发束截面的朝向：默认背对头部中心；脸两侧的发束把宽面转向正面，
   * 这样从正面看是「一片片带发丝线的头发」而不是一条条细边。
   */
  const lockOut = (ang, front = 0.6) => {
    const a = Math.abs(ang);
    const w = front * smoothstep(40, 70, a) * (1 - smoothstep(92, 128, a));
    const r = (ang * Math.PI) / 180;
    const v = new THREE.Vector3(Math.sin(r) * (1 - w), 0, Math.cos(r) * (1 - w) + w).normalize();
    return (p, t, target) => target.copy(v);
  };

  // 刘海：从钟形发量的前沿垂下，中间一绺最长，伸到两眼之间；发梢尖尖的、互相分开。
  // lift 让相邻发束前后错开一点，描边才画得出发丝线。
  const bang = (lon, tipLon, tipLat, { w = 1, lean = 0, lift = 0 } = {}) =>
    lock(
      [
        cyl(lon * 0.5, 1.1 + lift, 1.36),
        cyl(lon * 0.8, 1.34 + lift, 1.0),
        cyl(lon + lean * 0.4, 1.38 + lift, 0.6),
        cyl(lon + lean * 0.8, 1.2 + lift, 0.22),
        hp(tipLon, tipLat, 1.09 + lift * 0.5),
      ],
      {
        w: [[0, 0.36 * w], [0.35, 0.6 * w], [0.7, 0.46 * w], [0.92, 0.2 * w], [1, 0]],
        th: [[0, 0.12], [0.5, 0.18], [0.9, 0.1], [1, 0]],
        color: (t, out) => {
          hairGrad(t, out, 0.75);
          // 天使环高光：每绺刘海同一高度一条浅色
          out.lerp(HAIR_LIGHT, 0.55 * smoothstep(0.38, 0.45, t) * (1 - smoothstep(0.5, 0.57, t)));
          return out;
        },
      },
    );
  bang(0, 3, -15, { w: 1.0, lean: 3, lift: 0.035 });
  for (const s of [-1, 1]) {
    bang(12 * s, 19 * s, -3, { w: 0.9, lean: 2 * s });
    bang(25 * s, 36 * s, -2, { w: 0.9, lean: 3 * s, lift: 0.035 });
    bang(38 * s, 53 * s, -8, { w: 0.85, lean: 4 * s });
    // 鬓发：贴着脸颊外缘垂下，发梢外翘；耳朵和耳坠露在它外侧
    lock(
      [
        cyl(50 * s, hairR(50 * s, 1.25) + 0.1, 1.25),
        cyl(60 * s, hairR(60 * s, 0.8) + 0.1, 0.8),
        cyl(66 * s, hairR(66 * s, 0.3) + 0.1, 0.3),
        cyl(70 * s, hairR(70 * s, -0.2) + 0.1, -0.2),
        cyl(72 * s, hairR(72 * s, -0.6) + 0.08, -0.6),
        cyl(73 * s, hairR(73 * s, -0.9) + 0.1, -0.9),
        cyl(74 * s, hairR(74 * s, -1.0) + 0.32, -1.02),
      ],
      {
        w: [[0, 0.45], [0.3, 0.62], [0.7, 0.52], [0.92, 0.26], [1, 0]],
        th: [[0, 0.14], [0.5, 0.2], [0.9, 0.12], [1, 0]],
        color: (t, out) => hairGrad(t, out, 0.45),
        out: lockOut(72 * s, 0.6),
      },
    );
  }

  // 侧发 / 后发：从耳朵后面开始的两层花瓣式发束，贴着钟形发量，发梢外翘
  const sideLock = (ang, { layer = 0, drift = 0 } = {}) => {
    const A = (d) => ang + drift * d;
    // 中段加一点前后起伏，发束才是「卷发」而不是笔直的花瓣
    const wave = (i) => (i >= 1 && i <= 6 ? 0.085 * Math.sin(i * 2.3 + ang * 0.37) : 0);
    const R = (y, off, i = 9) => hairR(ang, y) + off + wave(i);
    const pts =
      layer === 0
        ? [
            cyl(A(0), R(1.32, -0.12, 0), 1.32),
            cyl(A(0.15), R(0.95, 0.0, 1), 0.95),
            cyl(A(0.4), R(0.5, 0.03, 2), 0.5),
            cyl(A(0.7), R(0.0, 0.04, 3), 0.0),
            cyl(A(0.9), R(-0.5, 0.04, 4), -0.5),
            cyl(A(1), R(-0.95, 0.03, 5), -0.95),
            cyl(A(1), R(-1.28, 0.05, 6), -1.28),
            cyl(A(1), R(-1.4, 0.16, 7), -1.4),
            cyl(A(1), R(-1.4, 0.36, 8), -1.38),
            cyl(A(1), R(-1.24, 0.48, 9), -1.24),
          ]
        : [
            cyl(A(0), R(1.32, -0.06, 0), 1.32),
            cyl(A(0.15), R(0.95, 0.14, 1), 0.95),
            cyl(A(0.4), R(0.5, 0.28, 2), 0.5),
            cyl(A(0.7), R(0.05, 0.32, 3), 0.05),
            cyl(A(0.9), R(-0.35, 0.32, 4), -0.35),
            cyl(A(1), R(-0.58, 0.36, 5), -0.58),
            cyl(A(1), R(-0.62, 0.52, 6), -0.62),
            cyl(A(1), R(-0.48, 0.64, 7), -0.48),
          ];
    return lock(pts, {
      w:
        layer === 0
          ? [[0, 0.7], [0.2, 1.15], [0.6, 1.25], [0.85, 0.9], [1, 0]]
          : [[0, 0.6], [0.25, 1.0], [0.65, 1.05], [0.88, 0.7], [1, 0]],
      th: layer === 0 ? [[0, 0.2], [0.5, 0.36], [0.85, 0.24], [1, 0]] : [[0, 0.18], [0.5, 0.3], [0.88, 0.2], [1, 0]],
      color: (t, out) => hairGrad(t, out, layer === 0 ? 0.5 : 0.6),
      out: lockOut(ang),
      segs: 24,
    });
  };
  [106, 122, 141, 162, 180, 198, 219, 238, 254].forEach((a, i) => sideLock(a, { layer: 0, drift: i % 2 ? 4 : -4 }));
  [114, 131, 151, 170.5, 189.5, 209, 229, 246].forEach((a, i) => sideLock(a, { layer: 1, drift: i % 2 ? -5 : 5 }));

  // 挑染的粉色月牙发绺（角色左侧、贝雷帽檐下，从太阳穴向后翘起）
  lock(
    [cyl(60, 1.45, 1.2), cyl(80, 1.76, 0.98), cyl(100, 2.02, 0.86), cyl(112, 2.18, 0.92), cyl(118, 2.28, 1.1), cyl(120, 2.3, 1.28)],
    {
      w: [[0, 0.2], [0.4, 0.34], [0.8, 0.26], [1, 0]],
      th: [[0, 0.08], [0.5, 0.13], [1, 0]],
      color: (t, out) => out.copy(HAIR_PINK),
      out: lockOut(95, 0.4),
    },
  );

  // ---------- 贝雷帽 ----------
  const beret = new THREE.Group();
  beret.position.set(0, 1.02, -0.06);
  beret.rotation.set(-0.35, 0, -0.14); // 向后仰 + 向角色左侧歪
  headParts.add(beret);

  const band = part(
    lathe([[1.4, 0.0], [1.43, 0.14], [1.45, 0.28]], 72),
    toon({ map: makeBandTexture(6), side: THREE.DoubleSide, shade: [0.88, 0.72, 0.78] }),
    0.02,
  );
  beret.add(band);

  const CROWN = [
    [1.46, 0.24],
    [1.78, 0.3],
    [2.08, 0.46],
    [2.22, 0.72],
    [2.22, 0.98],
    [2.04, 1.3],
    [1.62, 1.6],
    [0.95, 1.82],
    [0.0001, 1.9],
  ];
  const CROWN_Z = 1.05;
  const CROWN_SHIFT = -0.12;
  const crownCurve = new THREE.SplineCurve(CROWN.map(([r, y]) => new THREE.Vector2(r, y)));
  const crownGeo = lathe(
    crownCurve.getPoints(44).map((p) => [Math.max(0.0001, p.x), p.y]),
    72,
  );
  crownGeo.scale(1, 1, CROWN_Z);
  crownGeo.translate(0, 0, CROWN_SHIFT);
  beret.add(part(crownGeo, cream, 0.024));

  // 帽里（粉色内衬，从下往上看得到）
  beret.add(
    part(
      lathe([[0.0001, 0.9], [0.5, 0.8], [1.05, 0.5], [1.4, 0.0]], 48),
      toon({ color: '#f7a8b8', shade: [0.88, 0.7, 0.76] }),
      0,
    ),
  );
  for (const [r, y, mat] of [[1.455, 0.28, pink], [1.4, 0.0, cream]]) {
    const ring = part(new THREE.TorusGeometry(r, 0.035, 8, 72), mat, 0);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    beret.add(ring);
  }

  // 帽徽：把 logo 贴到帽冠正面的曲面上
  {
    const N = 14;
    const pos = [];
    const uv = [];
    const idx = [];
    const p = new THREE.Vector3();
    const px = new THREE.Vector3();
    const py = new THREE.Vector3();
    const n = new THREE.Vector3();
    const at = (lon, s, out) => {
      const q = crownCurve.getPoint(s, new THREE.Vector2());
      const a = (lon * Math.PI) / 180;
      return out.set(q.x * Math.sin(a), q.y, q.x * Math.cos(a) * CROWN_Z + CROWN_SHIFT);
    };
    // 贴花范围：按 logo 宽高比和目标尺寸换算
    const sC = 0.43;
    const size = 0.6;
    const mid = at(0, sC, new THREE.Vector3());
    at(1, sC, px);
    const dLon = mid.distanceTo(px); // 每 1° 的弧长
    const halfLon = (size * (LOGO_MASK_SIZE[0] / LOGO_MASK_SIZE[1])) / 2 / dLon;
    at(0, sC + 0.01, py);
    const dS = mid.distanceTo(py) / 0.01;
    const halfS = size / 2 / dS;
    for (let j = 0; j <= N; j++) {
      for (let i = 0; i <= N; i++) {
        const lon = -halfLon + (2 * halfLon * i) / N;
        const s = sC - halfS + (2 * halfS * j) / N;
        at(lon, s, p);
        at(lon + 0.5, s, px).sub(p);
        at(lon, s + 0.005, py).sub(p);
        n.crossVectors(px, py).normalize();
        p.addScaledVector(n, 0.012);
        pos.push(p.x, p.y, p.z);
        uv.push(i / N, j / N);
        if (i < N && j < N) {
          const a = j * (N + 1) + i;
          const b = a + N + 1;
          idx.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const decal = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        map: makeLogoTexture(C.pink, 512),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    );
    decal.renderOrder = 2;
    beret.add(decal);
  }

  // 蝴蝶结（角色右侧）
  {
    const bow = new THREE.Group();
    const f = new THREE.Vector3(-0.42, 0.3, 0.86).normalize();
    const x = new THREE.Vector3(0.55, 0.83, 0);
    x.addScaledVector(f, -x.dot(f)).normalize();
    const y = new THREE.Vector3().crossVectors(f, x);
    bow.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, f));
    cyl(-62, 1.92, -0.02, bow.position);
    bow.scale.setScalar(1.2);
    // 另一只耳朵绕 y 轴转半圈得到（直接镜像会把三角形绕序翻过来）
    bow.add(part(bowLoopGeometry(), pink, 0.018), part(bowLoopGeometry().rotateY(Math.PI), pink, 0.018));
    const knot = part(new THREE.SphereGeometry(1, 16, 12), pink, 0.018);
    knot.scale.set(0.12, 0.15, 0.11);
    bow.add(knot);
    for (const s of [-1, 1]) {
      const tail = part(new THREE.SphereGeometry(1, 14, 10), pink, 0.016);
      tail.scale.set(0.1, 0.27, 0.05);
      tail.position.set(0.17 * s, -0.3, -0.02);
      tail.rotation.z = 0.42 * s;
      bow.add(tail);
    }
    beret.add(bow);
  }

  // ---------- 躯干 ----------
  const torso = new THREE.Group(); // 髋部支点：身体前倾、呼吸都绕这里
  torso.position.set(0, HIP_Y, 0);
  model.add(torso);
  const body = new THREE.Group();
  body.position.y = -HIP_Y;
  torso.add(body);
  body.add(head);

  // 外套
  const coatProfile = [];
  for (let i = 0; i <= 40; i++) {
    const y = COAT_BOT + ((COAT_TOP - COAT_BOT) * i) / 40;
    coatProfile.push([coatRadius(y), y]);
  }
  const coatMat = toon({
    map: makeCoatTexture({ yTop: COAT_TOP, yBot: COAT_BOT, beltY: BELT_Y }),
    shade: [0.87, 0.73, 0.75],
    rim: 0.15,
  });
  body.add(part(lathe(coatProfile, 72, { zScale: COAT_Z }), coatMat, 0.024));
  // 下摆里的粉色里布
  body.add(
    part(
      lathe([[0.0001, -3.22], [1.0, -3.3], [1.54, COAT_BOT - 0.01]], 48, { zScale: COAT_Z }),
      pinkLight,
      0,
    ),
  );
  // 裙子
  body.add(
    part(
      lathe([[1.56, -3.74], [1.46, -3.45], [1.28, -3.0], [1.05, -2.7]], 64, { zScale: 0.7 }),
      tartanMat,
      0.02,
    ),
  );
  body.add(
    part(
      lathe([[0.0001, -3.42], [1.05, -3.66], [1.53, -3.74]], 48, { zScale: 0.7 }),
      toon({ color: '#7a5240', shade: [0.8, 0.7, 0.72] }),
      0,
    ),
  );

  // 脖子 + 颈圈
  const neck = part(new THREE.CylinderGeometry(0.3, 0.34, 0.4, 24), skin, 0);
  neck.position.y = -1.1;
  body.add(neck);
  const choker = part(new THREE.TorusGeometry(0.315, 0.05, 8, 36), dark, 0);
  choker.rotation.x = Math.PI / 2;
  choker.position.y = -1.1;
  body.add(choker);
  const pendant = part(new THREE.SphereGeometry(0.06, 12, 10), gold, 0);
  pendant.position.set(0, -1.16, 0.35);
  body.add(pendant);

  // 挂绳 + 工牌
  const ribbonOut = (p, t, out) => out.set(p.x, 0, p.z).normalize();
  for (const s of [-1, 1]) {
    const c = curve([
      [0.3 * s, -1.14, 0.3],
      [0.24 * s, -1.5, 0.66],
      [0.05 * s, -1.98, coatFrontZ(-1.98) + 0.07],
    ]);
    const strap = new Strand({ point: (t, out) => c.getPoint(t, out), width: () => 0.085, thick: () => 0.03, out: ribbonOut, segs: 10, radial: 6 });
    body.add(part(strap.geometry, pink, 0.012));
  }
  const badge = part(new RoundedBoxGeometry(0.52, 0.44, 0.04, 3, 0.04), toon({ map: makeBadgeTexture(), shade: [0.9, 0.78, 0.82] }), 0.014);
  badge.position.set(0, -2.22, coatFrontZ(-2.22) + 0.08);
  badge.rotation.x = -0.1;
  body.add(badge);
  const clip = part(new THREE.SphereGeometry(0.045, 10, 8), gold, 0);
  clip.position.set(0, -1.99, coatFrontZ(-1.99) + 0.08);
  body.add(clip);

  // 腰带扣（橙色声波 logo）
  {
    const buckle = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.7),
      toon({ map: makeBuckleTexture(), transparent: true, depthWrite: false, polygonOffset: true }),
    );
    buckle.position.set(0, BELT_Y, coatFrontZ(BELT_Y) + 0.03);
    buckle.rotation.x = -0.2;
    buckle.renderOrder = 2;
    body.add(buckle);
  }

  // 斜挎包（角色右胯）
  {
    const bag = new THREE.Group();
    bag.position.set(-1.3, -2.98, 0.52);
    bag.rotation.set(0, -0.45, 0.2);
    bag.add(part(new RoundedBoxGeometry(1.0, 0.72, 0.36, 4, 0.1), toon({ map: makeBagTexture(), shade: [0.88, 0.78, 0.82] }), 0.02));
    // 场记板
    const clapper = part(new RoundedBoxGeometry(0.78, 0.15, 0.08, 2, 0.03), dark, 0.014);
    clapper.position.set(0.06, 0.46, -0.02);
    clapper.rotation.z = 0.16;
    bag.add(clapper);
    for (let i = 0; i < 4; i++) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.152, 0.084), white);
      stripe.position.set(-0.2 + i * 0.19, 0.46 + (0.06 + i * 0.19 - 0.06) * 0.16, -0.02);
      stripe.rotation.z = 0.16;
      bag.add(stripe);
    }
    // 侧袋 + 彩笔
    const pocket = part(new RoundedBoxGeometry(0.3, 0.4, 0.22, 3, 0.06), cream, 0.016);
    pocket.position.set(0.58, -0.12, 0.06);
    bag.add(pocket);
    ['#f0668a', '#49b6e6', '#58c98a'].forEach((col, i) => {
      const pen = part(new THREE.CylinderGeometry(0.04, 0.04, 0.4, 10), toon({ color: col }), 0.01);
      pen.position.set(0.5 + i * 0.085, 0.1, 0.08);
      pen.rotation.z = -0.12 + i * 0.1;
      bag.add(pen);
    });
    body.add(bag);

    const strapCurve = curve([
      [-1.02, -2.62, 0.74],
      [-0.45, -2.1, 0.8],
      [0.15, -1.62, 0.7],
      [0.6, -1.3, 0.44],
      [0.72, -1.2, 0.0],
      [0.55, -1.36, -0.46],
      [0.0, -1.95, -0.74],
      [-0.7, -2.55, -0.8],
      [-1.1, -2.75, -0.42],
    ]);
    const strap = new Strand({ point: (t, out) => strapCurve.getPoint(t, out), width: () => 0.13, thick: () => 0.045, out: ribbonOut, segs: 40, radial: 6 });
    body.add(part(strap.geometry, tan, 0.014));
  }

  // 录音笔（角色左胯）
  {
    const dev = new THREE.Group();
    dev.position.set(1.02, -2.92, 0.62);
    dev.rotation.set(0, 0.42, -0.2);
    dev.add(part(new RoundedBoxGeometry(0.52, 0.76, 0.16, 3, 0.06), toon({ map: makeDeviceTexture(), shade: [0.8, 0.76, 0.84] }), 0.018));
    const pom = part(pomGeometry(0.27, 2), gray, 0.018);
    pom.position.set(0, 0.58, 0);
    dev.add(pom);
    const charm = part(new RoundedBoxGeometry(0.2, 0.26, 0.05, 2, 0.04), toon({ map: makeTrimTexture(1, 1) }), 0.012);
    charm.position.set(-0.42, -0.1, 0.02);
    charm.rotation.z = 0.25;
    dev.add(charm);
    body.add(dev);
  }

  // ---------- 手臂 ----------
  const sleeveTop = [
    [0.0001, -0.74],
    [0.37, -0.74],
    [0.35, -0.36],
    [0.31, 0.0],
    [0.2, 0.1],
    [0.0001, 0.14],
  ];
  const sleeveFore = [
    [0.0001, -0.56],
    [0.44, -0.56],
    [0.41, -0.48],
    [0.38, -0.28],
    [0.36, 0.02],
    [0.0001, 0.06],
  ];
  const cuffProfile = [
    [0.445, -0.54],
    [0.468, -0.58],
    [0.468, -0.76],
    [0.445, -0.79],
  ];
  const buildArm = (side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.9 * side, -1.52, 0.02);
    shoulder.add(part(lathe(sleeveTop, 20), cream, 0.02));
    const elbow = new THREE.Group();
    elbow.position.set(0, -0.72, 0);
    shoulder.add(elbow);
    elbow.add(part(lathe(sleeveFore, 20), cream, 0.02));
    elbow.add(part(lathe(cuffProfile, 24), trimMat, 0.018));
    // 袖口里是暗的，手从里面伸出来
    elbow.add(new THREE.Mesh(new THREE.CircleGeometry(0.42, 24).rotateX(Math.PI / 2).translate(0, -0.565, 0), sleeveDark));
    const hand = new THREE.Group();
    hand.position.set(0, -0.86, 0);
    const palm = part(new THREE.SphereGeometry(0.27, 18, 14), skin, 0.018);
    palm.scale.set(1, 1.05, 0.9);
    const thumb = part(new THREE.SphereGeometry(0.085, 12, 10), skin, 0.014);
    thumb.position.set(-0.2 * side, 0.05, 0.12);
    hand.add(palm, thumb);
    elbow.add(hand);
    body.add(shoulder);
    return { shoulder, elbow, hand, side };
  };
  const armL = buildArm(1);
  const armR = buildArm(-1);

  // 左手托着的海螺
  const conch = part(shellGeometry({ length: 0.78, radius: 0.3, whorls: 4, tipUp: true }), shellMat, 0.02);
  conch.position.set(0.02, -0.02, 0.2);
  conch.rotation.set(1.9, 0, -0.5);
  armL.hand.add(conch);

  // ---------- 腿 ----------
  const buildLeg = (side) => {
    const hip = new THREE.Group();
    hip.position.set(0.5 * side, -3.2, 0.05);
    hip.add(part(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 16).translate(0, -0.3, 0), skin, 0));
    hip.add(part(new THREE.CylinderGeometry(0.225, 0.225, 0.26, 16).translate(0, -0.56, 0), white, 0.016));
    const shoe = new THREE.Group();
    shoe.position.set(0, -0.68, 0);
    const sole = part(new RoundedBoxGeometry(0.82, 0.2, 1.08, 4, 0.1).translate(0, -0.37, 0.13), pink, 0.018);
    const upper = part(new RoundedBoxGeometry(0.74, 0.44, 0.98, 6, 0.2).translate(0, -0.17, 0.12), white, 0.02);
    const toe = part(new THREE.SphereGeometry(1, 18, 12).scale(0.34, 0.2, 0.3).translate(0, -0.23, 0.42), pink, 0);
    const heel = part(new RoundedBoxGeometry(0.5, 0.26, 0.2, 3, 0.08).translate(0, -0.14, -0.3), pink, 0);
    shoe.add(sole, upper, toe, heel);
    // 鞋带蝴蝶结
    for (const s of [-1, 1]) {
      const loop = part(new THREE.SphereGeometry(1, 12, 8).scale(0.13, 0.05, 0.08), pink, 0.012);
      loop.position.set(0.11 * s, 0.07, 0.3);
      loop.rotation.z = 0.35 * s;
      shoe.add(loop);
    }
    const knot = part(new THREE.SphereGeometry(0.05, 10, 8), pink, 0.01);
    knot.position.set(0, 0.07, 0.3);
    shoe.add(knot);
    hip.add(shoe);
    model.add(hip);
    return hip;
  };
  const legL = buildLeg(1);
  const legR = buildLeg(-1);

  // ---------- 动画 ----------
  const cur = {};
  for (const k in POSES.stand) cur[k] = Array.isArray(POSES.stand[k]) ? [...POSES.stand[k]] : POSES.stand[k];
  let target = POSES.stand;
  let expr = 'smile';
  let blinkTimer = 1.6;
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
    head,
    torso,
    /** 当前姿态名（stand / ride / dash） */
    pose: 'stand',
    setPose(name) {
      if (POSES[name]) {
        target = POSES[name];
        api.pose = name;
      }
    },
    /** 立即切到某个姿态（不做过渡），用于截图和初始化 */
    snapPose(name) {
      if (!POSES[name]) return;
      target = POSES[name];
      api.pose = name;
      for (const k in target) cur[k] = Array.isArray(target[k]) ? [...target[k]] : target[k];
    },
    get expression() {
      return expr;
    },
    setExpression(name) {
      if (EXPR_LIST.includes(name)) {
        expr = name;
        applyFace(0);
      }
    },
    cycleExpression() {
      api.setExpression(EXPR_LIST[(EXPR_LIST.indexOf(expr) + 1) % EXPR_LIST.length]);
      return expr;
    },
    /**
     * @param {number} t  秒
     * @param {number} dt 帧间隔
     * @param {number} speed 0..1 冲刺程度，影响耳坠后摆
     */
    update(t, dt, speed = 0) {
      const k = 1 - Math.exp(-dt * 7);
      for (const key in target) {
        const v = target[key];
        if (Array.isArray(v)) for (let i = 0; i < v.length; i++) cur[key][i] += (v[i] - cur[key][i]) * k;
        else cur[key] += (v - cur[key]) * k;
      }
      const breath = Math.sin(t * 1.7);
      torso.rotation.x = cur.lean;
      torso.position.y = HIP_Y + 0.012 * breath;
      head.rotation.set(cur.head[0] + 0.02 * Math.sin(t * 1.3 + 0.6), cur.head[1], cur.head[2] + 0.018 * Math.sin(t * 0.9));
      legL.rotation.set(...cur.legL);
      legR.rotation.set(...cur.legR);
      armL.shoulder.rotation.set(cur.armL[0], cur.armL[1], cur.armL[2] + 0.03 * breath);
      armL.elbow.rotation.set(...cur.elbowL);
      // 挥手：肘部左右摆
      const wave = Math.sin(t * 7.5) * 0.32 * cur.wave;
      armR.shoulder.rotation.set(cur.armR[0], cur.armR[1], cur.armR[2] + 0.06 * wave);
      armR.elbow.rotation.set(cur.elbowR[0], cur.elbowR[1], cur.elbowR[2] + wave);
      for (const e of earrings) {
        e.swing.rotation.z = e.side * (0.07 * Math.sin(t * 2.3 + e.side) + 0.22 * speed);
        e.swing.rotation.x = 0.05 * Math.sin(t * 1.9 + e.side * 2) - 0.45 * speed;
      }

      // 眨眼
      blinkTimer -= dt;
      if (blinkTimer <= 0 && blinkClock < 0) {
        blinkClock = 0;
        blinkTimer = 2.2 + Math.random() * 3.2;
      }
      let blink = 0;
      if (blinkClock >= 0) {
        blinkClock += dt;
        const b = blinkClock / 0.17;
        if (b >= 1) blinkClock = -1;
        else blink = b < 0.25 || b > 0.75 ? 0.5 : 1;
      }
      applyFace(blink);
    },
  };
  return api;
}
