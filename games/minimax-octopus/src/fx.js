// 特效：喷墨、冲刺速度线、三视图模式下的脚下阴影。
import * as THREE from 'three';
import { makeSoftDotTexture } from './textures.js';

const INK_VERT = /* glsl */ `
attribute float aSize;
attribute float aAlpha;
uniform float uScale;
varying float vAlpha;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uScale / -mv.z;
  vAlpha = aAlpha;
}`;
const INK_FRAG = /* glsl */ `
uniform sampler2D map;
uniform vec3 uColor;
varying float vAlpha;
void main() {
  float a = texture2D(map, gl_PointCoord).a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
  #include <colorspace_fragment>
}`;

export function createFx(scene) {
  // ---------- 墨汁 ----------
  const INK = 110;
  const pos = new Float32Array(INK * 3);
  const size = new Float32Array(INK);
  const alpha = new Float32Array(INK);
  const inkGeo = new THREE.BufferGeometry();
  inkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  inkGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  inkGeo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
  const inkMat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: makeSoftDotTexture(128, 0.35) },
      uColor: { value: new THREE.Color('#2b1b3d') },
      uScale: { value: 800 },
    },
    vertexShader: INK_VERT,
    fragmentShader: INK_FRAG,
    transparent: true,
    depthWrite: false,
  });
  const ink = new THREE.Points(inkGeo, inkMat);
  ink.frustumCulled = false;
  ink.renderOrder = 8;
  scene.add(ink);
  const drops = [];
  for (let i = 0; i < INK; i++) drops.push({ p: new THREE.Vector3(0, -999, 0), v: new THREE.Vector3(), life: 0, max: 1, size: 1 });

  // ---------- 速度线 ----------
  const LINES = 26;
  const lineMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  // 细长面片：长边沿 x，转 90° 后沿 z（行进方向），宽面朝两侧
  const lines = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.07), lineMat, LINES);
  lines.frustumCulled = false;
  lines.renderOrder = 7;
  scene.add(lines);
  const streaks = [];
  for (let i = 0; i < LINES; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 5.5 + Math.random() * 7;
    streaks.push({ x: Math.sin(a) * r, y: 2.5 + Math.cos(a) * r * 0.75, z: (Math.random() - 0.5) * 50, len: 2.5 + Math.random() * 4 });
  }

  // ---------- 三视图模式的脚下阴影 ----------
  const studioShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 3.4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: makeSoftDotTexture(128), color: 0x8a6a66, transparent: true, opacity: 0.5, depthWrite: false }),
  );
  studioShadow.position.y = -0.85;
  studioShadow.visible = false;
  scene.add(studioShadow);

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const Y_AXIS = new THREE.Vector3(0, 1, 0);

  return {
    /** 从 origin 朝 dir 喷一团墨 */
    squirt(origin, dir) {
      for (const d of drops) {
        d.p.copy(origin);
        const spread = 0.75;
        d.v
          .copy(dir)
          .multiplyScalar(5 + Math.random() * 7)
          .add(new THREE.Vector3((Math.random() - 0.5) * 7 * spread, (Math.random() - 0.3) * 5 * spread, (Math.random() - 0.5) * 7 * spread));
        d.max = 1.5 + Math.random() * 1.6;
        d.life = d.max;
        d.size = 1.2 + Math.random() * 2.2;
      }
    },
    /**
     * @param {number} t 秒
     * @param {number} dt 帧间隔
     * @param {number} speed 0..1 冲刺程度
     * @param {THREE.Vector3} center 角色中心（速度线绕着它飞）
     * @param {number} pxScale 透视点大小换算：画布高度 / (2·tan(fov/2))
     */
    update(t, dt, speed, center, pxScale) {
      inkMat.uniforms.uScale.value = pxScale;
      let any = false;
      for (let i = 0; i < INK; i++) {
        const d = drops[i];
        if (d.life > 0) {
          any = true;
          d.life -= dt;
          // 水里阻力大：迅速减速后慢慢扩散上浮
          d.v.multiplyScalar(Math.exp(-dt * 2.6));
          d.v.y += dt * 0.5;
          d.p.addScaledVector(d.v, dt);
          const k = Math.max(0, d.life / d.max);
          pos[i * 3] = d.p.x;
          pos[i * 3 + 1] = d.p.y;
          pos[i * 3 + 2] = d.p.z;
          size[i] = d.size * (1.8 - 0.8 * k);
          alpha[i] = Math.min(1, k * 2.2) * 0.85;
        } else {
          alpha[i] = 0;
        }
      }
      ink.visible = any;
      if (any) {
        inkGeo.attributes.position.needsUpdate = true;
        inkGeo.attributes.aSize.needsUpdate = true;
        inkGeo.attributes.aAlpha.needsUpdate = true;
      }

      lineMat.opacity = 0.42 * speed;
      lines.visible = speed > 0.02;
      if (lines.visible) {
        for (let i = 0; i < LINES; i++) {
          const s = streaks[i];
          s.z -= dt * 70 * speed;
          if (s.z < -26) s.z += 52;
          _p.set(center.x + s.x, center.y + s.y - 2.5, s.z);
          // 细长面片绕 y 轴转 90°，让宽面朝向两侧，侧面相机也看得到
          _q.setFromAxisAngle(Y_AXIS, Math.PI / 2);
          _s.set(s.len * (0.5 + speed), 1, 1);
          _m.compose(_p, _q, _s);
          lines.setMatrixAt(i, _m);
        }
        lines.instanceMatrix.needsUpdate = true;
      }
    },
    studioShadow,
  };
}
