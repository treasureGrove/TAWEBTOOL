// 卡通渲染基础：二值色阶着色 + 反向外壳描边。
// 角色和章鱼全部走这套材质，描边色取自人设图的深棕红。
import * as THREE from 'three';

/** 描边色（人设图线稿的深棕红） */
export const INK = 0x4b1f26;

/** 所有卡通材质共享的视图空间主光方向，由 main.js 每帧按相机更新 */
export const shared = {
  uLightDir: { value: new THREE.Vector3(0.35, 0.8, 0.5).normalize() },
  uTime: { value: 0 },
  // 头发 / 衣摆的摆动：xyz = 摆动方向（模型空间），w = 幅度
  uWind: { value: new THREE.Vector4(0, 0, 0, 0) },
};

const WHITE_TEX = (() => {
  const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

function fogUniforms() {
  return THREE.UniformsUtils.clone(THREE.UniformsLib.fog);
}

const TOON_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uTime;
uniform vec4 uWind;
uniform vec2 uMapRepeat;
uniform float uSwayAmp;
attribute float sway;
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;
#ifdef USE_COLOR
varying vec3 vColor;
#endif
void main() {
  vUv = uv * uMapRepeat;
  #ifdef USE_COLOR
  vColor = color;
  #endif
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  #ifdef USE_SWAY
    // 发束摆动：越靠近发梢（sway 越大）位移越大，相位随位置错开
    float ph = position.x * 1.7 + position.z * 1.1;
    float k = sway * sway * uWind.w * uSwayAmp;
    p.x += sin(uTime * 1.9 + ph) * 0.6 * k * uWind.x + sin(uTime * 2.7 + ph * 1.7) * 0.4 * k * uWind.x;
    p.z += sin(uTime * 1.6 + ph * 1.3) * 0.6 * k * uWind.z + sin(uTime * 2.3 + ph * 0.7) * 0.4 * k * uWind.z;
    p.y += sin(uTime * 2.1 + ph * 0.9) * 0.25 * k * uWind.w;
  #endif
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 mvPosition = modelViewMatrix * p;
  vNormal = normalize(normalMatrix * n);
  vViewDir = -mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const TOON_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uColor;
uniform vec3 uShadeTint;
uniform float uThreshold;
uniform float uSoft;
uniform float uRim;
uniform vec3 uRimColor;
uniform vec3 uLightDir;
uniform float uOpacity;
uniform sampler2D map;
varying vec3 vNormal;
varying vec3 vViewDir;
varying vec2 vUv;
#ifdef USE_COLOR
varying vec3 vColor;
#endif
void main() {
  vec3 n = normalize(vNormal);
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) n = -n;
  #endif
  vec3 base = uColor;
  #ifdef USE_COLOR
  base *= vColor;
  #endif
  float alpha = uOpacity;
  #ifdef USE_MAP
  vec4 tex = texture2D(map, vUv);
  base *= tex.rgb;
  alpha *= tex.a;
  #endif
  float ndl = dot(n, uLightDir);
  float lit = smoothstep(uThreshold - uSoft, uThreshold + uSoft, ndl);
  vec3 col = mix(base * uShadeTint, base, lit);
  // 边缘光：只打在受光侧，模拟水下环境光勾边
  float fres = 1.0 - clamp(dot(n, normalize(vViewDir)), 0.0, 1.0);
  float rim = smoothstep(0.62, 0.74, fres) * smoothstep(-0.1, 0.5, ndl);
  col = mix(col, uRimColor, rim * uRim);
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * 卡通材质。
 * @param {object} [o]
 * @param {number|THREE.Color} [o.color]    固有色
 * @param {number[]} [o.shade]              阴影乘色（线性空间 RGB），默认偏粉的暗部
 * @param {number} [o.threshold]            明暗交界（法线·光）
 * @param {THREE.Texture} [o.map]           贴图
 * @param {boolean} [o.vertexColors]        使用顶点色（头发渐变）
 * @param {boolean} [o.sway]                启用发束摆动（需要几何体带 sway 属性）
 * @param {number} [o.rim]                  边缘光强度
 */
export function toon(o = {}) {
  const defines = {};
  if (o.map) defines.USE_MAP = '';
  if (o.sway) defines.USE_SWAY = '';
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...fogUniforms(),
      uColor: { value: new THREE.Color(o.color ?? 0xffffff) },
      uShadeTint: { value: new THREE.Color().setRGB(...(o.shade ?? [0.84, 0.7, 0.74])) },
      uThreshold: { value: o.threshold ?? 0.06 },
      uSoft: { value: o.soft ?? 0.025 },
      uRim: { value: o.rim ?? 0 },
      uRimColor: { value: new THREE.Color(o.rimColor ?? 0xffffff) },
      uOpacity: { value: o.opacity ?? 1 },
      map: { value: o.map ?? WHITE_TEX },
      uMapRepeat: { value: o.map ? o.map.repeat : new THREE.Vector2(1, 1) },
      uSwayAmp: { value: o.swayAmp ?? 1 },
      uLightDir: shared.uLightDir,
      uTime: shared.uTime,
      uWind: shared.uWind,
    },
    defines,
    vertexShader: TOON_VERT,
    fragmentShader: TOON_FRAG,
    vertexColors: !!o.vertexColors,
    side: o.side ?? THREE.FrontSide,
    transparent: !!o.transparent,
    depthWrite: o.depthWrite ?? true,
    fog: o.fog ?? true,
  });
  if (o.polygonOffset) {
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -2;
  }
  return mat;
}

const OUTLINE_VERT = /* glsl */ `
#include <common>
#include <fog_pars_vertex>
uniform float uThickness;
uniform float uTime;
uniform vec4 uWind;
attribute float sway;
#ifdef USE_OWIDTH
attribute float owidth;
#endif
#ifdef USE_ONORMAL
attribute vec3 onormal;
#endif
void main() {
  vec4 p = vec4(position, 1.0);
  #ifdef USE_ONORMAL
  vec3 n = onormal;
  #else
  vec3 n = normal;
  #endif
  #ifdef USE_SWAY
    float ph = position.x * 1.7 + position.z * 1.1;
    float k = sway * sway * uWind.w;
    p.x += sin(uTime * 1.9 + ph) * 0.6 * k * uWind.x + sin(uTime * 2.7 + ph * 1.7) * 0.4 * k * uWind.x;
    p.z += sin(uTime * 1.6 + ph * 1.3) * 0.6 * k * uWind.z + sin(uTime * 2.3 + ph * 0.7) * 0.4 * k * uWind.z;
    p.y += sin(uTime * 2.1 + ph * 0.9) * 0.25 * k * uWind.w;
  #endif
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
    n = mat3(instanceMatrix) * n;
  #endif
  vec4 mvPosition = modelViewMatrix * p;
  vec3 vn = normalize(normalMatrix * n);
  // 尖端 / 细处按 owidth 收薄描边，避免外壳比模型本身还粗、从正面透出来
  #ifdef USE_OWIDTH
  mvPosition.xyz += vn * uThickness * owidth;
  #else
  mvPosition.xyz += vn * uThickness;
  #endif
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const OUTLINE_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const outlineCache = new Map();

/** 描边材质（按 厚度+颜色+开关 缓存复用） */
export function outlineMaterial(thickness = 0.022, { color = INK, sway = false, smooth = false, taper = false } = {}) {
  const key = `${thickness}|${color}|${sway}|${smooth}|${taper}`;
  let mat = outlineCache.get(key);
  if (!mat) {
    const defines = {};
    if (sway) defines.USE_SWAY = '';
    if (smooth) defines.USE_ONORMAL = '';
    if (taper) defines.USE_OWIDTH = '';
    mat = new THREE.ShaderMaterial({
      uniforms: {
        ...fogUniforms(),
        uThickness: { value: thickness },
        uColor: { value: new THREE.Color(color) },
        uTime: shared.uTime,
        uWind: shared.uWind,
      },
      defines,
      vertexShader: OUTLINE_VERT,
      fragmentShader: OUTLINE_FRAG,
      side: THREE.BackSide,
      fog: true,
    });
    outlineCache.set(key, mat);
  }
  return mat;
}

/**
 * 给网格加描边：共享同一份几何体，反向外壳沿法线外扩。
 * 硬边模型（盒体、车削体折边）先调用 smoothOutlineNormals 合并法线，避免描边裂开。
 */
export function addOutline(mesh, thickness = 0.022, opts = {}) {
  const geo = mesh.geometry;
  if (opts.smooth) smoothOutlineNormals(geo);
  const outline = new THREE.Mesh(
    geo,
    outlineMaterial(thickness, {
      ...opts,
      smooth: !!geo.attributes.onormal,
      taper: !!geo.attributes.owidth,
    }),
  );
  outline.name = 'outline';
  outline.matrixAutoUpdate = false;
  outline.frustumCulled = mesh.frustumCulled;
  mesh.add(outline);
  return outline;
}

/**
 * 把位置重合的顶点法线求平均，写入 onormal 属性。
 * 同时解决两类问题：UV 接缝处的法线断裂、硬边处描边外壳的裂缝。
 */
export function smoothOutlineNormals(geo, tolerance = 1e-3) {
  if (geo.attributes.onormal) return geo;
  geo.setAttribute('onormal', new THREE.BufferAttribute(averagedNormals(geo, tolerance), 3));
  return geo;
}

/** 把位置重合的顶点的着色法线也求平均（用于球体接缝、车削体接缝） */
export function weldNormals(geo, tolerance = 1e-3) {
  geo.setAttribute('normal', new THREE.BufferAttribute(averagedNormals(geo, tolerance), 3));
  return geo;
}

function averagedNormals(geo, tolerance) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const sum = new Map();
  const keyOf = (i) =>
    `${Math.round(pos.getX(i) / tolerance)}_${Math.round(pos.getY(i) / tolerance)}_${Math.round(pos.getZ(i) / tolerance)}`;
  for (let i = 0; i < pos.count; i++) {
    const k = keyOf(i);
    let s = sum.get(k);
    if (!s) sum.set(k, (s = [0, 0, 0]));
    s[0] += nor.getX(i);
    s[1] += nor.getY(i);
    s[2] += nor.getZ(i);
  }
  const out = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const s = sum.get(keyOf(i));
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    out[i * 3] = s[0] / l;
    out[i * 3 + 1] = s[1] / l;
    out[i * 3 + 2] = s[2] / l;
  }
  return out;
}
