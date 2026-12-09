// 程序化几何工具：锥形管（发束 / 触手 / 飘带）、车削体、头部曲面。
import * as THREE from 'three';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _p = new THREE.Vector3();
const _t = new THREE.Vector3();
const _o = new THREE.Vector3();
const _s = new THREE.Vector3();
const _n = new THREE.Vector3();
const _c = new THREE.Color();
const _prev = new THREE.Vector3();
const EPS = 1e-3;

/**
 * 沿中心线生成锥形管，截面可以是圆或扁椭圆。
 * 顶点每帧可重算（update），用于触手；也可以只算一次，用于发束。
 *
 * @param {object} o
 * @param {(t:number, out:THREE.Vector3)=>THREE.Vector3} o.point   中心线，t∈[0,1]
 * @param {(t:number)=>number} [o.radius]   圆截面半径
 * @param {(t:number)=>number} [o.width]    扁截面：宽
 * @param {(t:number)=>number} [o.thick]    扁截面：厚
 * @param {(p:THREE.Vector3, t:number, out:THREE.Vector3)=>THREE.Vector3} [o.out]  截面「外侧」参考方向，默认从原点指向该点
 * @param {boolean} [o.transport]  true：沿曲线平行输运截面朝向（发束卷翘时不会翻转）；false：每环都按 out 重算
 * @param {(t:number, out:THREE.Color)=>THREE.Color} [o.color]  顶点色（沿长度渐变）
 * @param {(t:number, angle:number, out:THREE.Color)=>THREE.Color} [o.colorAt]  顶点色（按长度 + 截面角度，angle=0 指向外侧、π/2 指向内侧面）
 * @param {number} [o.segs]    沿长度分段
 * @param {number} [o.radial]  截面分段
 */
export class Strand {
  constructor(o) {
    this.o = { segs: 16, radial: 8, ...o };
    const { segs, radial } = this.o;
    const count = (segs + 1) * (radial + 1);
    this.pos = new Float32Array(count * 3);
    this.nor = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sway = new Float32Array(count);
    const owidth = new Float32Array(count);
    const uv = new Float32Array(count * 2);
    const index = [];
    const half = (t) => (this.o.width ? this.o.width(t) : this.o.radius(t)) * 0.5;
    const flat = (t) => (this.o.thick ? this.o.thick(t) : this.o.radius(t)) * 0.5;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const hasColor = !!this.o.color || !!this.o.colorAt;
      if (this.o.color) this.o.color(t, _c);
      // 细到比描边还薄的地方把描边收薄
      const ow = smoothstep(0.01, 0.12, (half(t) + flat(t)) * 0.5);
      for (let j = 0; j <= radial; j++) {
        const k = i * (radial + 1) + j;
        if (this.o.colorAt) this.o.colorAt(t, (j / radial) * Math.PI * 2, _c);
        if (hasColor) {
          col[k * 3] = _c.r;
          col[k * 3 + 1] = _c.g;
          col[k * 3 + 2] = _c.b;
        }
        sway[k] = t;
        owidth[k] = ow;
        uv[k * 2] = j / radial;
        uv[k * 2 + 1] = t;
        if (i < segs && j < radial) {
          const a = k;
          const b = k + radial + 1;
          index.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
    g.setAttribute('owidth', new THREE.BufferAttribute(owidth, 1));
    if (this.o.color || this.o.colorAt) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(index);
    this.geometry = g;
    // 每一环的中心 / 外侧 / 侧向（供吸盘等附件定位）
    this.frames = new Float32Array((segs + 1) * 9);
    this.update();
  }

  update() {
    const { segs, radial, point, transport } = this.o;
    const half = (t) => (this.o.width ? this.o.width(t) : this.o.radius(t)) * 0.5;
    const flat = (t) => (this.o.thick ? this.o.thick(t) : this.o.radius(t)) * 0.5;
    const out = this.o.out ?? ((p, t, target) => target.copy(p).normalize());
    const pos = this.pos;
    const nor = this.nor;
    const prev = _prev;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const t0 = Math.max(0, t - EPS);
      const t1 = Math.min(1, t + EPS);
      point(t, _p);
      point(t0, _a);
      point(t1, _b);
      _t.subVectors(_b, _a);
      const speed = _t.length() / (t1 - t0);
      _t.normalize();
      if (transport && i > 0) {
        // 平行输运：把上一环的外侧方向投影到当前切线的垂面上
        _o.copy(prev);
      } else {
        out(_p, t, _o);
      }
      _o.addScaledVector(_t, -_o.dot(_t));
      if (_o.lengthSq() < 1e-8) {
        out(_p, t, _o);
        _o.addScaledVector(_t, -_o.dot(_t));
      }
      _o.normalize();
      prev.copy(_o);
      _s.crossVectors(_t, _o);
      if (_s.lengthSq() < 1e-8) _s.set(1, 0, 0);
      _s.normalize();
      _n.crossVectors(_s, _t).normalize();
      const f = i * 9;
      this.frames[f] = _p.x;
      this.frames[f + 1] = _p.y;
      this.frames[f + 2] = _p.z;
      this.frames[f + 3] = _n.x;
      this.frames[f + 4] = _n.y;
      this.frames[f + 5] = _n.z;
      this.frames[f + 6] = _s.x;
      this.frames[f + 7] = _s.y;
      this.frames[f + 8] = _s.z;
      const wa = half(t);
      const wb = flat(t);
      // 半径沿长度的变化率 → 法线向切线方向倾斜，尖端更自然
      const slope = Math.max(-0.7, Math.min(0.7, ((half(t1) + flat(t1) - half(t0) - flat(t0)) * 0.5) / Math.max(1e-6, speed * (t1 - t0))));
      for (let j = 0; j <= radial; j++) {
        const ang = (j / radial) * Math.PI * 2;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        const k = (i * (radial + 1) + j) * 3;
        pos[k] = _p.x + _s.x * wa * c + _n.x * wb * s;
        pos[k + 1] = _p.y + _s.y * wa * c + _n.y * wb * s;
        pos[k + 2] = _p.z + _s.z * wa * c + _n.z * wb * s;
        // 椭圆外法线 ∝ (cos/a, sin/b)
        let rx = _s.x * c * wb + _n.x * s * wa;
        let ry = _s.y * c * wb + _n.y * s * wa;
        let rz = _s.z * c * wb + _n.z * s * wa;
        const rl = Math.hypot(rx, ry, rz);
        if (rl > 1e-8) {
          rx /= rl;
          ry /= rl;
          rz /= rl;
        } else {
          rx = _s.x * c + _n.x * s;
          ry = _s.y * c + _n.y * s;
          rz = _s.z * c + _n.z * s;
        }
        rx -= _t.x * slope;
        ry -= _t.y * slope;
        rz -= _t.z * slope;
        const l = Math.hypot(rx, ry, rz) || 1;
        nor[k] = rx / l;
        nor[k + 1] = ry / l;
        nor[k + 2] = rz / l;
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.normal.needsUpdate = true;
  }
}

/** 关键帧插值：keys = [[t, v], ...]，t 递增；smooth=true 时用 smoothstep 过渡 */
export function keys(list, smooth = true) {
  return (t) => {
    if (t <= list[0][0]) return list[0][1];
    for (let i = 1; i < list.length; i++) {
      if (t <= list[i][0]) {
        const [t0, v0] = list[i - 1];
        const [t1, v1] = list[i];
        let u = (t - t0) / (t1 - t0 || 1);
        if (smooth) u = u * u * (3 - 2 * u);
        return v0 + (v1 - v0) * u;
      }
    }
    return list[list.length - 1][1];
  };
}

export function smoothstep(e0, e1, x) {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** 球面方向：lon=0 朝 +z（正面），lon 增大朝 +x（角色左侧）；lat=90° 朝上 */
export function dir(lonDeg, latDeg, r = 1, target = new THREE.Vector3()) {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (latDeg * Math.PI) / 180;
  return target.set(Math.cos(lat) * Math.sin(lon) * r, Math.sin(lat) * r, Math.cos(lat) * Math.cos(lon) * r);
}

/** 把控制点数组 [[x,y,z],...] 变成 CatmullRom 曲线 */
export function curve(points, closed = false) {
  return new THREE.CatmullRomCurve3(
    points.map((p) => (p.isVector3 ? p : new THREE.Vector3(p[0], p[1], p[2]))),
    closed,
    'centripetal',
  );
}

/** 车削体：profile = [[r, y], ...]；正面（+z）对应 u=0.5，方便在贴图正中间画前襟 */
export function lathe(profile, segments = 48, { zScale = 1, xScale = 1 } = {}) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, segments, -Math.PI, Math.PI * 2);
  if (zScale !== 1 || xScale !== 1) g.scale(xScale, 1, zScale);
  return g;
}

/**
 * 给绕 y 轴的车削体加「描边收薄」属性：半径越接近 0 描边越细。
 * 螺尖、发夹这类细尖如果用统一描边厚度，反向外壳会从正面透出来。
 */
export function taperOutline(geo, minRadius = 0.07) {
  const p = geo.attributes.position;
  const w = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) w[i] = smoothstep(0, minRadius, Math.hypot(p.getX(i), p.getZ(i)));
  geo.setAttribute('owidth', new THREE.BufferAttribute(w, 1));
  return geo;
}
