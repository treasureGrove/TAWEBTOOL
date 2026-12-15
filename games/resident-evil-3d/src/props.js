import * as THREE from 'three';

const PI = Math.PI;

function addBox(parent, w, h, d, mat, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.recv ?? true;
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, mat, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, opts.seg || 16, 1, opts.open || false), mat);
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.recv ?? true;
  parent.add(m);
  return m;
}

function addSphere(parent, r, mat, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, opts.ws || 16, opts.hs || 12), mat);
  m.position.set(x, y, z);
  if (opts.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  m.castShadow = opts.cast ?? false;
  m.receiveShadow = opts.recv ?? true;
  parent.add(m);
  return m;
}

function addPlane(parent, w, h, mat, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  m.castShadow = opts.cast ?? false;
  m.receiveShadow = opts.recv ?? false;
  parent.add(m);
  return m;
}

function flatPlane(parent, w, d, mat, x, y, z, rotY = 0) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-PI / 2);
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function rngFrom(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGlow(glowTex, color, opacity = 0.55) {
  const mat = new THREE.SpriteMaterial({
    map: glowTex, color, blending: THREE.AdditiveBlending, transparent: true,
    depthWrite: false, opacity, fog: false,
  });
  const s = new THREE.Sprite(mat);
  return s;
}

/* ------------------------------------------------------------------ */
/* Materials                                                           */
/* ------------------------------------------------------------------ */
export function createMaterials(T) {
  const M = {};
  M.wood = new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.7, metalness: 0.04, color: 0xe6d2c0 });
  M.woodTrim = new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.58, metalness: 0.08, color: 0xffe4cc });
  M.woodDark = new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.74, metalness: 0.04, color: 0xb49c88 });
  M.plank = new THREE.MeshStandardMaterial({ map: T.wood, roughness: 0.86, metalness: 0.02, color: 0xe8c8a4 });
  M.stone = new THREE.MeshStandardMaterial({ color: 0x4c4a42, roughness: 0.94, metalness: 0.02 });
  M.stoneDark = new THREE.MeshStandardMaterial({ color: 0x262a27, roughness: 0.86, metalness: 0.08 });
  M.brass = new THREE.MeshStandardMaterial({ color: 0xac8746, roughness: 0.34, metalness: 0.72 });
  M.brassDark = new THREE.MeshStandardMaterial({ color: 0x6d5327, roughness: 0.44, metalness: 0.7 });
  M.goldFrame = new THREE.MeshStandardMaterial({ color: 0x735c33, roughness: 0.52, metalness: 0.55 });
  M.iron = new THREE.MeshStandardMaterial({ color: 0x171b1c, roughness: 0.52, metalness: 0.66 });
  M.steel = new THREE.MeshStandardMaterial({ color: 0x7b8685, roughness: 0.36, metalness: 0.78 });
  M.darkMetal = new THREE.MeshStandardMaterial({ color: 0x1d2524, roughness: 0.48, metalness: 0.62 });
  M.rubber = new THREE.MeshStandardMaterial({ color: 0x0d0e0f, roughness: 0.8, metalness: 0.02 });
  M.cream = new THREE.MeshStandardMaterial({ color: 0xd7c9aa, roughness: 0.5, metalness: 0.05 });
  M.keyDark = new THREE.MeshStandardMaterial({ color: 0x15140f, roughness: 0.45, metalness: 0.25 });
  M.paper = new THREE.MeshStandardMaterial({ color: 0xe1d6bf, roughness: 0.88 });
  M.folder = new THREE.MeshStandardMaterial({ color: 0xa8894f, roughness: 0.86 });
  M.terracotta = new THREE.MeshStandardMaterial({ color: 0x7b3d25, roughness: 0.86 });
  M.soil = new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.98 });
  M.herb = new THREE.MeshStandardMaterial({ color: 0x2f8a42, roughness: 0.56, metalness: 0.0, emissive: 0x0b3a17, emissiveIntensity: 0.32, side: THREE.DoubleSide });
  M.herbStem = new THREE.MeshStandardMaterial({ color: 0x427a37, roughness: 0.62, emissive: 0x0c2f12, emissiveIntensity: 0.35 });
  M.blood = new THREE.MeshBasicMaterial({ color: 0x2b0404 });
  M.plateBack = new THREE.MeshStandardMaterial({ color: 0x0c1010, roughness: 0.6, metalness: 0.4 });
  M.rubberRed = new THREE.MeshStandardMaterial({ color: 0x5a1512, roughness: 0.55, metalness: 0.1 });
  M.white = new THREE.MeshStandardMaterial({ color: 0xe6dece, roughness: 0.5 });
  M.plastic = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 0.32, metalness: 0.15 });
  M_cached = M;
  return M;
}

/* ------------------------------------------------------------------ */
/* Arch window                                                         */
/* ------------------------------------------------------------------ */
function archShape(w, h) {
  const s = new THREE.Shape();
  const spring = h * 0.66;
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, spring);
  s.quadraticCurveTo(w / 2, spring + (h - spring) * 0.64, 0, h);
  s.quadraticCurveTo(-w / 2, spring + (h - spring) * 0.64, -w / 2, spring);
  s.closePath();
  return s;
}

function archGeometry(w, h) {
  const g = new THREE.ShapeGeometry(archShape(w, h), 28);
  const pos = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h);
  }
  uv.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

export function createArchWindow(z, T, M, glowTex, variant = 0) {
  const g = new THREE.Group();
  const w = 1.86, h = 3.44;
  // stone surround (slightly larger arch behind)
  const outer = new THREE.Mesh(archGeometry(w * 1.16, h * 1.075), M.stone);
  outer.position.set(0, -0.04, 0.0);
  outer.receiveShadow = true;
  g.add(outer);
  const outer2 = new THREE.Mesh(archGeometry(w * 1.06, h * 1.03), M.stoneDark);
  outer2.position.set(0, -0.015, 0.008);
  g.add(outer2);
  // glowing glass
  const glassMat = new THREE.MeshBasicMaterial({
    map: T.windows[variant % T.windows.length],
    color: new THREE.Color().setRGB(1.0, 1.45, 1.9),
    fog: true,
  });
  const glass = new THREE.Mesh(archGeometry(w, h), glassMat);
  glass.position.z = 0.022;
  g.add(glass);
  // stone sill
  addBox(g, w + 0.5, 0.16, 0.34, M.stone, 0, -0.06, 0.14);
  addBox(g, w + 0.34, 0.08, 0.22, M.stoneDark, 0, 0.06, 0.1);
  // mullions
  addBox(g, 0.055, h * 0.98, 0.055, M.iron, 0, h * 0.5, 0.055, { cast: false });
  addBox(g, w * 0.99, 0.055, 0.055, M.iron, 0, h * 0.66, 0.055, { cast: false });
  addBox(g, 0.035, h * 0.34, 0.045, M.iron, -w * 0.25, h * 0.83, 0.05, { cast: false });
  addBox(g, 0.035, h * 0.34, 0.045, M.iron, w * 0.25, h * 0.83, 0.05, { cast: false });
  // keystone
  addBox(g, 0.24, 0.3, 0.16, M.stone, 0, h * 0.97, 0.06);

  return {
    group: g,
    glassMat,
    beamStart: new THREE.Vector3(-4.02, 3.15, z),
    beamEnd: new THREE.Vector3(0.85, 0.06, z + 1.35),
    lightPos: new THREE.Vector3(-2.9, 3.25, z + 0.05),
    targetPos: new THREE.Vector3(0.55, 0.55, z + 1.15),
  };
}

export function createBoardedWindow(z, T, M) {
  const g = new THREE.Group();
  const w = 1.86, h = 3.44;
  const outer = new THREE.Mesh(archGeometry(w * 1.16, h * 1.075), M.stone);
  outer.position.set(0, -0.04, 0);
  g.add(outer);
  const outer2 = new THREE.Mesh(archGeometry(w * 1.06, h * 1.03), M.stoneDark);
  outer2.position.set(0, -0.015, 0.008);
  g.add(outer2);
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x03070a, roughness: 0.22, metalness: 0.25 });
  const dark = new THREE.Mesh(archGeometry(w, h), darkMat);
  dark.position.z = 0.022;
  g.add(dark);
  addBox(g, w + 0.5, 0.16, 0.34, M.stone, 0, -0.06, 0.14);
  addBox(g, w + 0.34, 0.08, 0.22, M.stoneDark, 0, 0.06, 0.1);
  const rng = rngFrom(71);
  const ys = [0.72, 1.32, 1.9, 2.5, 3.02];
  const rots = [0.1, -0.12, 0.07, -0.09, 0.14];
  ys.forEach((yy, i) => {
    const b = addBox(g, w + 0.52 + rng() * 0.3, 0.17, 0.055, M.plank, (rng() - 0.5) * 0.2, yy, 0.085, { rot: [0, 0, rots[i]] });
    // nails
    for (const s of [-1, 1]) {
      addSphere(g, 0.02, M.iron, s * (w * 0.38), yy + s * rots[i] * 0.2, 0.12, { ws: 6, hs: 5 });
    }
  });
  return { group: g };
}

/* ------------------------------------------------------------------ */
/* Ceiling pendant                                                     */
/* ------------------------------------------------------------------ */
export function createPendant(z, opts) {
  const { glowTex, color = 0xffa452, dead = false, askew = false, glowScale = 2.3 } = opts;
  const g = new THREE.Group();
  g.position.set(0, 0, z);
  // ceiling rose, chain and rod
  addCyl(g, 0.12, 0.15, 0.05, M_cached.iron, 0, 4.875, 0, { seg: 16 });
  addCyl(g, 0.016, 0.016, 0.82, M_cached.iron, 0, 4.45, 0, { seg: 8, cast: false });
  addCyl(g, 0.045, 0.045, 0.05, M_cached.brassDark, 0, 4.06, 0, { seg: 12 });
  addCyl(g, 0.025, 0.025, 0.03, M_cached.brassDark, 0, 4.72, 0, { seg: 8 });

  const head = new THREE.Group();
  head.position.set(0, 3.7, 0);
  if (askew) {
    head.rotation.z = 0.34;
    head.position.y = 3.62;
  }
  g.add(head);

  const globeColor = new THREE.Color(color);
  const globeMat = new THREE.MeshPhysicalMaterial({
    color: dead ? 0x2c2823 : globeColor.clone().multiplyScalar(0.85),
    emissive: dead ? 0x000000 : globeColor,
    emissiveIntensity: dead ? 0.0 : 1.55,
    roughness: 0.16, metalness: 0.0, transparent: true, opacity: 0.95, clearcoat: 1.0, clearcoatRoughness: 0.08,
    fog: false,
  });
  addSphere(head, 0.205, globeMat, 0, 0, 0, { ws: 24, hs: 16 });
  // cage rings + cap + finial
  const ringGeo = new THREE.TorusGeometry(0.232, 0.017, 8, 28);
  const r1 = new THREE.Mesh(ringGeo, M_cached.iron); r1.rotation.x = PI / 2; head.add(r1);
  const r2 = new THREE.Mesh(ringGeo, M_cached.iron); r2.rotation.y = PI / 2; head.add(r2);
  addCyl(head, 0.165, 0.105, 0.11, M_cached.iron, 0, 0.255, 0, { seg: 16 });
  addCyl(head, 0.03, 0.05, 0.08, M_cached.iron, 0, -0.255, 0, { seg: 10, cast: false });
  addSphere(head, 0.036, M_cached.brassDark, 0, -0.315, 0, { ws: 10, hs: 8 });
  // vertical ribs
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.011, 6, 18, PI), M_cached.iron);
    rib.rotation.set(0, a, 0);
    rib.rotation.z = 0;
    head.add(rib);
  }

  let glow = null;
  if (!dead) {
    glow = makeGlow(glowTex, globeColor, 0.46);
    glow.scale.set(glowScale, glowScale, 1);
    glow.position.set(0, 0, 0);
    head.add(glow);
  }
  return { group: g, head, globeMat, glow, glowScale, glowColor: globeColor };
}

let M_cached = null;

/* ------------------------------------------------------------------ */
/* Wall sconce                                                         */
/* ------------------------------------------------------------------ */
export function createSconce(side, z, opts) {
  const { glowTex, color = 0xffa254, lit = true } = opts;
  const g = new THREE.Group();
  g.position.set(side * 4.13, 2.72, z);
  g.rotation.y = side === 1 ? -PI / 2 : PI / 2;

  // backplate
  addBox(g, 0.17, 0.46, 0.035, M_cached.brassDark, 0, 0, 0.022);
  addBox(g, 0.11, 0.34, 0.025, M_cached.brass, 0, 0, 0.05);
  addSphere(g, 0.045, M_cached.brass, 0, 0.2, 0.05, { ws: 10, hs: 8, scale: [1, 0.6, 0.8] });
  addSphere(g, 0.045, M_cached.brass, 0, -0.2, 0.05, { ws: 10, hs: 8, scale: [1, 0.6, 0.8] });
  // curved arm
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.14, 0.05),
    new THREE.Vector3(0, -0.08, 0.19),
    new THREE.Vector3(0, 0.05, 0.28),
    new THREE.Vector3(0, 0.16, 0.26),
  ]);
  const arm = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.021, 8, false), M_cached.brass);
  arm.castShadow = true;
  g.add(arm);
  // cup / socket
  addCyl(g, 0.075, 0.045, 0.075, M_cached.brass, 0, 0.185, 0.26, { seg: 14 });
  addCyl(g, 0.092, 0.07, 0.03, M_cached.brass, 0, 0.225, 0.26, { seg: 14 });
  addCyl(g, 0.03, 0.036, 0.09, M_cached.white, 0, 0.275, 0.26, { seg: 10 });
  // frosted glass hurricane shade
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: lit ? 0xffd7a0 : 0x4a443b,
    emissive: lit ? new THREE.Color(color) : 0x000000,
    emissiveIntensity: lit ? 1.25 : 0.0,
    roughness: 0.28, metalness: 0.0, transparent: true, opacity: 0.86, clearcoat: 0.6,
    fog: false, depthWrite: false,
  });
  const shade = addCyl(g, 0.062, 0.1, 0.23, glassMat, 0, 0.405, 0.26, { seg: 16, open: true, cast: false });
  const shade2 = addCyl(g, 0.062, 0.1, 0.23, glassMat, 0, 0.405, 0.26, { seg: 16, open: true, cast: false });
  shade2.material = glassMat;
  shade2.scale.set(0.93, 0.97, 0.93);
  addCyl(g, 0.068, 0.068, 0.012, M_cached.brassDark, 0, 0.52, 0.26, { seg: 14, cast: false });
  const bulbMat = new THREE.MeshBasicMaterial({ color: lit ? new THREE.Color().setRGB(1.9, 1.12, 0.48) : new THREE.Color(0x1a1814), fog: false });
  addSphere(g, 0.04, bulbMat, 0, 0.38, 0.26, { ws: 10, hs: 8 });
  let glow = null;
  if (lit) {
    glow = makeGlow(glowTex, new THREE.Color(color), 0.36);
    glow.scale.set(0.86, 0.86, 1);
    glow.position.set(0, 0.39, 0.275);
    g.add(glow);
  }
  return {
    group: g, glassMat, bulbMat, glow, glowScale: 0.86,
    lightPos: new THREE.Vector3(side * 3.86, 3.1, z),
  };
}

/* ------------------------------------------------------------------ */
/* Doors                                                               */
/* ------------------------------------------------------------------ */
export function createDoor(opts) {
  const {
    T, M, texture, width = 2.1, height = 3.05, doubleLeaf = true,
    signTex = null, signW = 1.15, signH = 0.34, signGlow = 0.3, signY = null,
    boards = 0, boardSeed = 1, frameMat = null, handleMat = null, leafTone = 0xffffff,
    roughness = 0.68, metalness = 0.05, windowGlow = false, noHandles = false,
  } = opts;
  const fMat = frameMat || M.woodDark;
  const hMat = handleMat || M.brass;
  const g = new THREE.Group();
  const frameDepth = 0.2;

  // dark recess
  const recessMat = new THREE.MeshBasicMaterial({ color: 0x020202 });
  addPlane(g, width + 0.06, height + 0.06, recessMat, 0, height / 2 + 0.02, 0.056);

  // frame posts, lintel, cornice
  addBox(g, 0.17, height + 0.3, frameDepth, fMat, -(width / 2 + 0.085), (height + 0.3) / 2, 0.025);
  addBox(g, 0.17, height + 0.3, frameDepth, fMat, (width / 2 + 0.085), (height + 0.3) / 2, 0.025);
  addBox(g, width + 0.45, 0.2, frameDepth + 0.03, fMat, 0, height + 0.1, 0.03);
  addBox(g, width + 0.62, 0.075, frameDepth + 0.09, fMat, 0, height + 0.245, 0.04);
  addBox(g, 0.24, 0.13, frameDepth + 0.05, fMat, -(width / 2 + 0.125), height + 0.25, 0.05);
  addBox(g, 0.24, 0.13, frameDepth + 0.05, fMat, (width / 2 + 0.125), height + 0.25, 0.05);

  const frontMat = new THREE.MeshStandardMaterial({
    map: texture, roughness, metalness, color: leafTone,
  });
  const leafW = doubleLeaf ? width / 2 - 0.012 : width - 0.01;
  const leafH = height - 0.03;
  const leaves = doubleLeaf ? [0, 1] : [0];
  leaves.forEach((idx) => {
    const cx = doubleLeaf ? (idx === 0 ? -(leafW / 2 + 0.004) : leafW / 2 + 0.004) : 0;
    addBox(g, leafW, leafH, 0.058, M.woodDark, cx, height / 2, 0.03, { cast: false });
    addPlane(g, leafW - 0.004, leafH, frontMat, cx, height / 2, 0.0615);
    if (!noHandles) {
      const hx = cx + (doubleLeaf ? (idx === 0 ? leafW * 0.33 : -leafW * 0.33) : leafW * 0.33);
      addBox(g, 0.055, 0.24, 0.02, hMat, hx, 1.07, 0.075, { cast: false });
      addBox(g, 0.14, 0.028, 0.04, hMat, hx + (doubleLeaf ? (idx === 0 ? 0.035 : -0.035) : -0.035), 1.11, 0.098, { cast: false, rot: [0, 0, doubleLeaf && idx === 0 ? -0.12 : 0.12] });
      addSphere(g, 0.024, hMat, hx, 0.99, 0.092, { ws: 8, hs: 6 });
    }
  });
  // center seam
  if (doubleLeaf) addBox(g, 0.022, leafH, 0.075, new THREE.MeshBasicMaterial({ color: 0x030202 }), 0, height / 2, 0.034, { cast: false });

  // boards (barricade)
  if (boards > 0) {
    const rng = rngFrom(boardSeed * 97 + 13);
    const ys = [0.3, 0.52, 0.73, 0.44, 0.62];
    for (let i = 0; i < boards; i++) {
      const yy = height * ys[i % ys.length];
      const len = width + 0.42 + rng() * 0.35;
      const xoff = (rng() - 0.5) * 0.32;
      const rz = (i % 2 === 0 ? 1 : -1) * (0.09 + rng() * 0.09);
      addBox(g, len, 0.17, 0.055, M.plank, xoff, yy, 0.115 + i * 0.012, { rot: [0, 0, rz] });
      for (const s of [-1, 1]) {
        addSphere(g, 0.02, M.iron, xoff + s * len * 0.4 + (rng() - 0.5) * 0.06, yy - s * rz * len * 0.4, 0.148, { ws: 6, hs: 5 });
      }
    }
  }

  // glowing window overlay for the morgue door
  if (windowGlow && T.morgueGlow) {
    const glowMat = new THREE.MeshBasicMaterial({
      map: T.morgueGlow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      opacity: 0.95, fog: false, color: new THREE.Color().setRGB(1.6, 1.2, 1.2),
    });
    addPlane(g, 0.59, 0.43, glowMat, doubleLeaf ? 0 : 0.0, height * 0.815, 0.085);
    // bar grille over the glass
    for (let i = -1; i <= 1; i++) addBox(g, 0.025, 0.48, 0.025, M.iron, i * 0.16, height * 0.815, 0.1, { cast: false });
  }

  // sign above
  let signMat = null;
  if (signTex) {
    const sy = signY ?? height + 0.4;
    addBox(g, signW + 0.065, signH + 0.06, 0.03, M.plateBack, 0, sy, 0.155, { cast: false });
    addBox(g, signW + 0.09, 0.018, 0.045, M.brassDark, 0, sy + signH / 2 + 0.04, 0.165, { cast: false });
    signMat = new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.46, metalness: 0.15,
      emissiveMap: signTex, emissive: 0xffffff, emissiveIntensity: signGlow,
    });
    addPlane(g, signW, signH, signMat, 0, sy, 0.174);
  }
  return { group: g, frontMat, signMat };
}

/* ------------------------------------------------------------------ */
/* Portrait                                                            */
/* ------------------------------------------------------------------ */
export function createPortrait(opts) {
  const { texture, M, w = 1.12, h = 1.42, tilt = 0, slashed = false, plaqueTex = null } = opts;
  const g = new THREE.Group();
  const artMat = new THREE.MeshStandardMaterial({
    map: texture, roughness: 0.7, metalness: 0.03,
    emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.12,
  });
  // dark backing
  addBox(g, w + 0.08, h + 0.08, 0.05, M.woodDark, 0, 0, 0.018, { cast: false });
  addPlane(g, w, h, artMat, 0, 0, 0.052);
  // gilded frame
  const fw = 0.125, fd = 0.1;
  addBox(g, w + fw * 2, fw, fd, M.goldFrame, 0, h / 2 + fw / 2, 0.055, { cast: false });
  addBox(g, w + fw * 2, fw, fd, M.goldFrame, 0, -h / 2 - fw / 2, 0.055, { cast: false });
  addBox(g, fw, h, fd, M.goldFrame, -w / 2 - fw / 2, 0, 0.055, { cast: false });
  addBox(g, fw, h, fd, M.goldFrame, w / 2 + fw / 2, 0, 0.055, { cast: false });
  // inner lip
  const lip = 0.03;
  addBox(g, w + lip * 2, lip, 0.125, M.brassDark, 0, h / 2 + lip / 2, 0.06, { cast: false });
  addBox(g, w + lip * 2, lip, 0.125, M.brassDark, 0, -h / 2 - lip / 2, 0.06, { cast: false });
  addBox(g, lip, h, 0.125, M.brassDark, -w / 2 - lip / 2, 0, 0.06, { cast: false });
  addBox(g, lip, h, 0.125, M.brassDark, w / 2 + lip / 2, 0, 0.06, { cast: false });
  // subtle corner bosses
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    addSphere(g, 0.048, M.goldFrame, sx * (w / 2 + fw / 2), sy * (h / 2 + fw / 2), 0.078, { ws: 10, hs: 7, scale: [1, 1, 0.5] });
  }
  if (slashed) {
    addBox(g, 0.026, h * 1.02, 0.012, M.blood, -w * 0.12, 0.0, 0.058, { rot: [0, 0, 0.44], cast: false });
    addBox(g, 0.018, h * 0.8, 0.012, M.blood, w * 0.1, -0.04, 0.06, { rot: [0, 0, -0.32], cast: false });
  }
  g.rotation.z = tilt;
  let plaque = null;
  if (plaqueTex) {
    const pm = new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.4, metalness: 0.5, emissiveMap: plaqueTex, emissive: 0xffffff, emissiveIntensity: 0.12 });
    plaque = addBox(g, 0.62, 0.16, 0.025, pm, 0, -h / 2 - fw - 0.14, 0.055, { cast: false });
    plaque.material = [M.brassDark, M.brassDark, M.brassDark, M.brassDark, pm, M.brassDark];
  }
  return g;
}

/* ------------------------------------------------------------------ */
/* Notice board                                                        */
/* ------------------------------------------------------------------ */
export function createNoticeBoard(T, M) {
  const g = new THREE.Group();
  const bw = 1.72, bh = 1.14;
  addBox(g, bw + 0.16, bh + 0.16, 0.06, M.woodDark, 0, 0, 0.02);
  const corkMat = new THREE.MeshStandardMaterial({ color: 0x6d5236, roughness: 0.96 });
  addPlane(g, bw, bh, corkMat, 0, 0, 0.055);
  // frame
  addBox(g, bw + 0.16, 0.085, 0.1, M.woodTrim, 0, bh / 2 + 0.045, 0.06);
  addBox(g, bw + 0.16, 0.085, 0.1, M.woodTrim, 0, -bh / 2 - 0.045, 0.06);
  addBox(g, 0.085, bh, 0.1, M.woodTrim, -bw / 2 - 0.04, 0, 0.06);
  addBox(g, 0.085, bh, 0.1, M.woodTrim, bw / 2 + 0.04, 0, 0.06);
  // header
  const headerMat = new THREE.MeshStandardMaterial({ map: T.signNotice, roughness: 0.5, metalness: 0.2, emissiveMap: T.signNotice, emissive: 0xffffff, emissiveIntensity: 0.2 });
  addPlane(g, 0.92, 0.2, headerMat, 0, bh / 2 + 0.19, 0.065);
  const specs = [
    { tex: T.posters.missing, x: -0.58, y: 0.03, w: 0.34, h: 0.46, rot: -0.045 },
    { tex: T.posters.curfew, x: -0.19, y: -0.05, w: 0.36, h: 0.48, rot: 0.035 },
    { tex: T.posters.cdc, x: 0.23, y: 0.04, w: 0.36, h: 0.46, rot: -0.025 },
    { tex: T.posters.map, x: 0.61, y: -0.04, w: 0.32, h: 0.43, rot: 0.06 },
  ];
  const pinMats = [new THREE.MeshStandardMaterial({ color: 0xb32624, roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: 0xc6a238, roughness: 0.4 }), new THREE.MeshStandardMaterial({ color: 0x31506e, roughness: 0.4 })];
  specs.forEach((sp, i) => {
    const mat = new THREE.MeshStandardMaterial({ map: sp.tex, roughness: 0.86, emissiveMap: sp.tex, emissive: 0xffffff, emissiveIntensity: 0.11 });
    const p = addPlane(g, sp.w, sp.h, mat, sp.x, sp.y, 0.062 + i * 0.002, { rot: [0, 0, sp.rot] });
    // slight curl shadow
    addPlane(g, sp.w + 0.02, sp.h + 0.02, new THREE.MeshBasicMaterial({ color: 0x070604, transparent: true, opacity: 0.35 }), sp.x + 0.012, sp.y - 0.014, 0.059, { rot: [0, 0, sp.rot] });
    p.renderOrder = 1;
    addSphere(g, 0.022, pinMats[i % 3], sp.x, sp.y + sp.h * 0.43, 0.075, { ws: 8, hs: 6, scale: [1, 1, 0.6] });
  });
  // small hanging key
  addSphere(g, 0.024, M.brass, 0.45, 0.25, 0.08, { ws: 8, hs: 6 });
  addBox(g, 0.018, 0.1, 0.012, M.brass, 0.45, 0.19, 0.08, { cast: false, rot: [0, 0, 0.15] });
  return g;
}

/* ------------------------------------------------------------------ */
/* Typewriter save desk                                                */
/* ------------------------------------------------------------------ */
export function createTypewriterDesk(T, M, glowTex) {
  const g = new THREE.Group();
  const DESK_Y = 0.88;

  // desk top, apron, drawers, legs
  addBox(g, 2.4, 0.06, 0.84, M.wood, 0, 0.85, 0);
  addBox(g, 2.28, 0.18, 0.74, M.woodDark, 0, 0.73, 0);
  addBox(g, 0.9, 0.145, 0.035, M.woodTrim, -0.53, 0.73, 0.385);
  addBox(g, 0.9, 0.145, 0.035, M.woodTrim, 0.53, 0.73, 0.385);
  addSphere(g, 0.034, M.brass, -0.53, 0.73, 0.415, { ws: 10, hs: 8 });
  addSphere(g, 0.034, M.brass, 0.53, 0.73, 0.415, { ws: 10, hs: 8 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    addBox(g, 0.085, 0.76, 0.085, M.woodDark, sx * 1.1, 0.38, sz * 0.34);
    addBox(g, 0.115, 0.055, 0.115, M.brassDark, sx * 1.1, 0.0275, sz * 0.34, { cast: false });
  }
  // back modesty panel
  addBox(g, 2.2, 0.5, 0.035, M.woodDark, 0, 0.56, -0.36);

  // ---- typewriter ----
  const tw = new THREE.Group();
  tw.position.set(-0.12, DESK_Y, 0.02);
  g.add(tw);
  addBox(tw, 0.58, 0.045, 0.42, M.plastic, 0, 0.0225, 0);
  addBox(tw, 0.52, 0.125, 0.25, M.plastic, 0, 0.1, -0.045);
  addBox(tw, 0.54, 0.03, 0.21, M.plastic, 0, 0.068, 0.155, { rot: [0.16, 0, 0] });
  // carriage rail & platen
  addBox(tw, 0.62, 0.035, 0.06, M.darkMetal, 0, 0.16, -0.155);
  addCyl(tw, 0.036, 0.036, 0.56, M.rubber, 0, 0.195, -0.16, { rot: [0, 0, PI / 2], seg: 16, cast: false });
  addCyl(tw, 0.052, 0.052, 0.045, M.plastic, -0.315, 0.195, -0.16, { rot: [0, 0, PI / 2], seg: 14, cast: false });
  addCyl(tw, 0.052, 0.052, 0.045, M.plastic, 0.315, 0.195, -0.16, { rot: [0, 0, PI / 2], seg: 14, cast: false });
  addCyl(tw, 0.014, 0.014, 0.06, M.steel, -0.36, 0.195, -0.16, { rot: [0, 0, PI / 2], seg: 8, cast: false });
  addCyl(tw, 0.014, 0.014, 0.06, M.steel, 0.36, 0.195, -0.16, { rot: [0, 0, PI / 2], seg: 8, cast: false });
  // paper bail & type guide
  addCyl(tw, 0.012, 0.012, 0.5, M.steel, 0, 0.172, -0.105, { rot: [0, 0, PI / 2], seg: 8, cast: false });
  addBox(tw, 0.46, 0.022, 0.028, M.steel, 0, 0.163, -0.015, { cast: false });
  // ribbon spools
  addCyl(tw, 0.062, 0.062, 0.035, M.rubber, -0.18, 0.157, -0.025, { seg: 18, cast: false });
  addCyl(tw, 0.062, 0.062, 0.035, M.rubberRed, 0.18, 0.157, -0.025, { seg: 18, cast: false });
  addCyl(tw, 0.022, 0.022, 0.045, M.steel, -0.18, 0.168, -0.025, { seg: 12, cast: false });
  addCyl(tw, 0.022, 0.022, 0.045, M.steel, 0.18, 0.168, -0.025, { seg: 12, cast: false });
  // keys
  const keyGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.018, 10);
  const keyMesh = new THREE.InstancedMesh(keyGeo, M.cream, 36);
  const keyStemGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6);
  const stemMesh = new THREE.InstancedMesh(keyStemGeo, M.keyDark, 36);
  const dummy = new THREE.Object3D();
  let ki = 0;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 9; c++) {
      const kx = (c - 4) * 0.051 + (r % 2 ? 0.008 : 0);
      const kz = 0.035 + r * 0.043;
      const ky = 0.104 - r * 0.008 + 0.022;
      dummy.position.set(kx, ky + 0.008, kz);
      dummy.rotation.set(0.16, 0, 0);
      dummy.updateMatrix();
      keyMesh.setMatrixAt(ki, dummy.matrix);
      dummy.position.set(kx, ky - 0.012, kz);
      dummy.updateMatrix();
      stemMesh.setMatrixAt(ki, dummy.matrix);
      ki++;
    }
  }
  keyMesh.castShadow = false; keyMesh.receiveShadow = true; stemMesh.castShadow = false;
  tw.add(keyMesh, stemMesh);
  // paper
  const paperMat = new THREE.MeshStandardMaterial({
    map: T.paperTyped, roughness: 0.86, metalness: 0.0, side: THREE.DoubleSide,
    emissiveMap: T.paperTyped, emissive: 0xffffff, emissiveIntensity: 0.035,
  });
  const paper = addPlane(tw, 0.365, 0.43, paperMat, 0, 0.39, -0.195, { rot: [-0.22, 0, 0] });
  paper.receiveShadow = true;
  // second sheet slightly offset
  const paper2Mat = paperMat.clone();
  addPlane(tw, 0.35, 0.4, paper2Mat, 0.012, 0.376, -0.205, { rot: [-0.25, 0.03, 0.02] });
  // little bell + lever
  addSphere(tw, 0.022, M.brass, 0.22, 0.2, -0.05, { ws: 8, hs: 6 });
  addBox(tw, 0.014, 0.08, 0.014, M.steel, 0.285, 0.19, -0.06, { rot: [0, 0, -0.5], cast: false });

  // ---- banker's lamp ----
  const lamp = new THREE.Group();
  lamp.position.set(0.55, DESK_Y, -0.02);
  g.add(lamp);
  addCyl(lamp, 0.125, 0.15, 0.03, M.brass, 0, 0.015, 0, { seg: 24 });
  addCyl(lamp, 0.075, 0.1, 0.025, M.brassDark, 0, 0.04, 0, { seg: 20 });
  addCyl(lamp, 0.016, 0.022, 0.36, M.brass, 0, 0.225, 0, { seg: 10 });
  const armCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0.4, 0),
    new THREE.Vector3(0, 0.575, 0),
    new THREE.Vector3(-0.255, 0.525, 0)
  );
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 18, 0.014, 8, false), M.brass);
  arm.castShadow = true;
  lamp.add(arm);
  addSphere(lamp, 0.03, M.brass, 0, 0.4, 0, { ws: 10, hs: 8 });
  addSphere(lamp, 0.026, M.brass, -0.255, 0.535, 0, { ws: 10, hs: 8 });
  const shadeGeo = new THREE.CylinderGeometry(0.108, 0.108, 0.36, 28, 1, true, 0, PI);
  shadeGeo.rotateZ(PI / 2);
  const shadeMat = new THREE.MeshPhysicalMaterial({
    color: 0x0d4a29, emissive: 0x2db866, emissiveIntensity: 0.5, roughness: 0.2, metalness: 0.0,
    transparent: true, opacity: 0.93, side: THREE.DoubleSide, clearcoat: 1.0, clearcoatRoughness: 0.1, fog: false,
  });
  const shade = new THREE.Mesh(shadeGeo, shadeMat);
  shade.position.set(-0.255, 0.51, 0);
  shade.castShadow = false;
  lamp.add(shade);
  // inner lining strip at the open bottom
  addBox(lamp, 0.34, 0.012, 0.022, M.brass, -0.255, 0.512, 0.107, { cast: false });
  addBox(lamp, 0.34, 0.012, 0.022, M.brass, -0.255, 0.512, -0.107, { cast: false });
  addSphere(lamp, 0.022, M.brass, -0.255, 0.64, 0, { ws: 10, hs: 8 });
  // bulb
  const bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(1.05, 1.75, 1.02), fog: false });
  addSphere(lamp, 0.03, bulbMat, -0.255, 0.495, 0, { ws: 12, hs: 8 });
  const glow = makeGlow(glowTex, new THREE.Color(0x4fdd85), 0.34);
  glow.scale.set(0.62, 0.5, 1);
  glow.position.set(-0.255, 0.485, 0.02);
  lamp.add(glow);

  // ---- green herb in terracotta pot ----
  const herb = new THREE.Group();
  herb.position.set(-0.84, DESK_Y, 0.06);
  g.add(herb);
  addCyl(herb, 0.115, 0.088, 0.17, M.terracotta, 0, 0.085, 0, { seg: 18 });
  addCyl(herb, 0.126, 0.126, 0.035, M.terracotta, 0, 0.165, 0, { seg: 18 });
  addCyl(herb, 0.105, 0.105, 0.012, M.soil, 0, 0.185, 0, { seg: 18, cast: false });
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.bezierCurveTo(0.55, 0.22, 0.5, 0.72, 0.08, 0.9);
  leafShape.quadraticCurveTo(0.0, 1.02, -0.06, 0.9);
  leafShape.bezierCurveTo(-0.52, 0.72, -0.56, 0.22, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 10);
  const hrng = rngFrom(4242);
  const stemSpecs = [
    { a: 0.2, r: 0.02, h: 0.36, lean: 0.05 }, { a: 1.4, r: 0.04, h: 0.42, lean: 0.08 },
    { a: 2.6, r: 0.035, h: 0.32, lean: 0.06 }, { a: 3.9, r: 0.042, h: 0.39, lean: -0.02 },
    { a: 5.1, r: 0.028, h: 0.3, lean: 0.09 }, { a: 5.9, r: 0.015, h: 0.46, lean: 0.03 },
  ];
  stemSpecs.forEach((st, si) => {
    const bx = Math.cos(st.a) * st.r;
    const bz = Math.sin(st.a) * st.r;
    const stem = addCyl(herb, 0.009, 0.013, st.h, M.herbStem, bx * 0.5, 0.18 + st.h / 2, bz * 0.5, { seg: 6, cast: false, rot: [st.lean, 0, -Math.cos(st.a) * 0.12] });
    const tipX = bx + st.lean * st.h * 0.4 + st.r;
    const tipZ = bz + st.r * 0.4;
    for (let li = 0; li < 3; li++) {
      const leaf = new THREE.Mesh(leafGeo, M.herb);
      const holder = new THREE.Group();
      holder.position.set(tipX, 0.18 + st.h - 0.035 - li * 0.055, tipZ);
      holder.rotation.y = st.a + li * 2.1 + hrng() * 0.4;
      holder.rotation.x = 0.42 + hrng() * 0.35;
      holder.rotation.z = (hrng() - 0.5) * 0.5;
      const sc = 0.15 + hrng() * 0.075;
      leaf.scale.set(sc, sc * (1.25 + li * 0.1), 1);
      leaf.castShadow = false;
      holder.add(leaf);
      herb.add(holder);
    }
  });
  // tiny plant label stake
  addBox(herb, 0.012, 0.15, 0.012, M.woodDark, -0.085, 0.2, 0.085, { cast: false, rot: [0.25, 0, 0.2] });
  const labelMat = new THREE.MeshStandardMaterial({ map: T.plantLabel, roughness: 0.8, emissiveMap: T.plantLabel, emissive: 0xffffff, emissiveIntensity: 0.14, side: THREE.DoubleSide });
  addPlane(herb, 0.14, 0.075, labelMat, -0.1, 0.275, 0.095, { rot: [-0.25, 0.18, 0.2] });

  // ---- papers, folder, ink box ----
  const flatPaperMat = new THREE.MeshStandardMaterial({ map: T.paperBlank, roughness: 0.88, side: THREE.DoubleSide });
  flatPlane(g, 0.25, 0.33, flatPaperMat, 0.37, DESK_Y + 0.004, 0.225, -0.18);
  flatPlane(g, 0.3, 0.24, M.folder, 0.37, DESK_Y + 0.002, 0.02, 0.12);
  flatPlane(g, 0.235, 0.28, flatPaperMat.clone(), 0.38, DESK_Y + 0.007, 0.015, -0.08);
  addBox(g, 0.135, 0.038, 0.09, M.rubber, 0.23, DESK_Y + 0.022, 0.305, { rot: [0, 0.24, 0] });
  addBox(g, 0.138, 0.012, 0.093, M.rubberRed, 0.23, DESK_Y + 0.044, 0.305, { rot: [0, 0.24, 0], cast: false });
  addBox(g, 0.09, 0.05, 0.09, M.plastic, -0.43, DESK_Y + 0.025, 0.26, { rot: [0, -0.2, 0] });
  addCyl(g, 0.022, 0.022, 0.018, M.steel, -0.43, DESK_Y + 0.06, 0.26, { seg: 12, cast: false });
  // tiny brass desk plate
  addBox(g, 0.3, 0.05, 0.025, M.brass, 0.93, DESK_Y + 0.025, 0.33, { rot: [-0.25, 0, 0], cast: false });

  return {
    group: g,
    lampGlow: glow,
    lampGlowScale: 0.62,
    shadeMat,
    lampLightPos: new THREE.Vector3(3.58, 1.39, -4.44),
    lampBulbPos: new THREE.Vector3(3.72, 1.375, -4.45),
  };
}

/* ------------------------------------------------------------------ */
/* Crates, barrel, chair, console table, phone                         */
/* ------------------------------------------------------------------ */
export function createCrate(T, M, w = 1.1, h = 0.8, d = 0.9, seed = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: T.crate, roughness: 0.84, metalness: 0.02 });
  addBox(g, w, h, d, mat, 0, h / 2, 0);
  // corner posts & rails
  const t = 0.065;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    addBox(g, t, h + 0.02, t, M.woodDark, sx * (w / 2 - t / 2 + 0.012), h / 2, sz * (d / 2 - t / 2 + 0.012));
  }
  for (const sy of [0.04, h - 0.04]) {
    for (const sz of [-1, 1]) addBox(g, w + 0.03, t, t * 0.8, M.woodDark, 0, sy, sz * (d / 2 + 0.012));
    for (const sx of [-1, 1]) addBox(g, t * 0.8, t, d + 0.03, M.woodDark, sx * (w / 2 + 0.012), sy, 0);
  }
  return g;
}

export function createBarrel(T, M, radius = 0.31, height = 0.92) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: T.barrel, roughness: 0.58, metalness: 0.38 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 28, 1, false), mat);
  body.position.y = height / 2;
  body.castShadow = true; body.receiveShadow = true;
  body.rotation.y = -0.7;
  g.add(body);
  // lid top / bottom
  const lidMat = new THREE.MeshStandardMaterial({ color: 0x7a6120, roughness: 0.52, metalness: 0.45 });
  addCyl(g, radius - 0.025, radius - 0.025, 0.025, lidMat, 0, height + 0.005, 0, { seg: 28 });
  addCyl(g, radius - 0.01, radius - 0.01, 0.04, M.darkMetal, 0, height - 0.015, 0, { seg: 28, cast: false });
  addCyl(g, 0.05, 0.05, 0.03, M.steel, radius * 0.45, height + 0.03, 0, { seg: 14 });
  // hoops
  for (const yy of [height * 0.2, height * 0.8]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.006, 0.017, 8, 30), M.steel);
    hoop.rotation.x = PI / 2;
    hoop.position.y = yy;
    hoop.castShadow = true;
    g.add(hoop);
  }
  return g;
}

export function createChair(M) {
  const g = new THREE.Group();
  addBox(g, 0.46, 0.055, 0.46, M.woodTrim, 0, 0.46, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox(g, 0.045, 0.46, 0.045, M.woodDark, sx * 0.19, 0.23, sz * 0.19);
  // back posts
  for (const sx of [-1, 1]) addBox(g, 0.05, 0.55, 0.05, M.woodDark, sx * 0.2, 0.73, -0.205);
  // slats
  addBox(g, 0.44, 0.11, 0.035, M.woodTrim, 0, 0.94, -0.205);
  addBox(g, 0.44, 0.07, 0.03, M.woodTrim, 0, 0.8, -0.205);
  addBox(g, 0.34, 0.06, 0.03, M.woodTrim, 0, 0.58, 0.21);
  return g;
}

export function createConsoleTable(T, M) {
  const g = new THREE.Group();
  // table against the right wall: local width along z, shallow depth along x (group kept axis aligned)
  addBox(g, 0.38, 0.055, 1.85, M.wood, 0, 0.855, 0);
  addBox(g, 0.3, 0.13, 1.65, M.woodDark, 0, 0.76, 0);
  for (const sz of [-1, 1]) {
    addBox(g, 0.07, 0.85, 0.07, M.woodDark, 0, 0.42, sz * 0.8);
    addBox(g, 0.07, 0.85, 0.07, M.woodDark, sz * 0.12 - 0.06, 0.42, sz * 0.8);
    addSphere(g, 0.042, M.brass, 0, 0.82, sz * 0.8, { ws: 8, hs: 6 });
  }
  // ornate mirror / dark frame above maybe omitted; rotary phone
  const phone = new THREE.Group();
  phone.position.set(0.0, 0.883, 0.35);
  phone.rotation.y = 0.35;
  g.add(phone);
  addBox(phone, 0.22, 0.085, 0.2, M.plastic, 0, 0.05, 0);
  // sloped top
  addBox(phone, 0.2, 0.05, 0.19, M.plastic, 0, 0.105, 0, { rot: [0.18, 0, 0] });
  // dial
  const dialMat = new THREE.MeshStandardMaterial({ color: 0xc9c0a8, roughness: 0.55 });
  addCyl(phone, 0.066, 0.066, 0.012, dialMat, 0, 0.128, 0.045, { seg: 20, rot: [PI / 2 - 0.32, 0, 0], cast: false });
  addCyl(phone, 0.022, 0.022, 0.016, M.plastic, 0, 0.132, 0.045, { seg: 12, rot: [PI / 2 - 0.32, 0, 0], cast: false });
  // handset
  addBox(phone, 0.28, 0.04, 0.045, M.plastic, 0, 0.185, -0.015);
  addCyl(phone, 0.05, 0.042, 0.055, M.plastic, -0.115, 0.16, -0.015, { seg: 14 });
  addCyl(phone, 0.05, 0.042, 0.055, M.plastic, 0.115, 0.16, -0.015, { seg: 14 });
  // cord curl
  const pts = [];
  for (let i = 0; i < 20; i++) {
    const t = i / 19;
    pts.push(new THREE.Vector3(0.14 + Math.cos(t * 16) * 0.035, 0.06 - t * 0.03, 0.03 + t * 0.26 + Math.sin(t * 16) * 0.02));
  }
  const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.009, 6, false), M.rubber);
  phone.add(cord);
  // framed photo leaning on wall
  const photo = new THREE.Group();
  photo.position.set(0.02, 0.883, -0.42);
  photo.rotation.set(-0.12, 0.1, 0.02);
  g.add(photo);
  addBox(photo, 0.035, 0.32, 0.25, M.brassDark, 0, 0.16, 0);
  const photoMat = new THREE.MeshStandardMaterial({ map: T.portraits[1], roughness: 0.6, emissiveMap: T.portraits[1], emissive: 0xffffff, emissiveIntensity: 0.12 });
  const pp = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.28), photoMat);
  pp.rotation.y = PI / 2;
  pp.position.set(0.02, 0.16, 0);
  photo.add(pp);
  // old book stack + small key tray
  addBox(g, 0.21, 0.045, 0.3, M.rubberRed, 0, 0.905, -0.05, { rot: [0, 0.12, 0] });
  addBox(g, 0.2, 0.04, 0.28, new THREE.MeshStandardMaterial({ color: 0x24322d, roughness: 0.8 }), 0.005, 0.945, -0.045, { rot: [0, -0.07, 0] });
  addBox(g, 0.1, 0.025, 0.15, M.brass, 0.02, 0.98, -0.04, { rot: [0, 0.1, 0], cast: false });
  return g;
}

/* ------------------------------------------------------------------ */
/* Quarantine gate                                                     */
/* ------------------------------------------------------------------ */
export function createQuarantineGate(T, M, glowTex) {
  const g = new THREE.Group();
  const H = 3.42;
  const leafW = 1.86;

  // portal columns & lintel
  for (const s of [-1, 1]) {
    addBox(g, 0.42, 3.72, 0.72, M.stoneDark, s * 2.2, 1.86, -0.06);
    addBox(g, 0.54, 0.26, 0.84, M.stone, s * 2.2, 0.13, -0.02);
    addBox(g, 0.52, 0.22, 0.82, M.stone, s * 2.2, 3.65, -0.02);
    // hazard plate on column
    const hz = new THREE.MeshStandardMaterial({ map: T.hazard.clone(), roughness: 0.55, metalness: 0.25, emissive: 0xffffff, emissiveMap: T.hazard, emissiveIntensity: 0.04 });
    hz.map.repeat.set(1, 2.6); hz.map.needsUpdate = true;
    addPlane(g, 0.3, 0.95, hz, s * 2.2, 1.6, 0.305);
  }
  addBox(g, 5.0, 0.36, 0.76, M.stoneDark, 0, 3.6, -0.05);
  addBox(g, 5.2, 0.1, 0.86, M.stone, 0, 3.84, -0.02);
  // inner steel door frame
  addBox(g, 0.14, H + 0.12, 0.26, M.darkMetal, -1.94, (H + 0.12) / 2, 0.12);
  addBox(g, 0.14, H + 0.12, 0.26, M.darkMetal, 1.94, (H + 0.12) / 2, 0.12);
  addBox(g, 4.02, 0.15, 0.26, M.darkMetal, 0, H + 0.075, 0.12);

  // leaves
  const leafMat = new THREE.MeshStandardMaterial({ map: T.doorQuarantine, roughness: 0.58, metalness: 0.52, color: 0xdfe6e0 });
  const leaves = [-1, 1].map((s) => {
    const cx = s * (leafW / 2 + 0.01);
    addBox(g, leafW - 0.01, H, 0.17, M.darkMetal, cx, H / 2, 0.0);
    addPlane(g, leafW - 0.02, H - 0.01, leafMat, cx, H / 2, 0.087);
    // push bar
    addCyl(g, 0.036, 0.036, 1.42, M.steel, cx, 1.08, 0.17, { rot: [0, 0, PI / 2], seg: 14 });
    addCyl(g, 0.02, 0.02, 0.12, M.darkMetal, cx - 0.62, 1.08, 0.125, { rot: [PI / 2, 0, 0], seg: 8, cast: false });
    addCyl(g, 0.02, 0.02, 0.12, M.darkMetal, cx + 0.62, 1.08, 0.125, { rot: [PI / 2, 0, 0], seg: 8, cast: false });
    return cx;
  });
  // seam
  addBox(g, 0.028, H, 0.21, new THREE.MeshBasicMaterial({ color: 0x010202 }), 0, H / 2, 0.01, { cast: false });

  // hazard stripe across the bottom
  const hzMat = new THREE.MeshStandardMaterial({ map: T.hazard.clone(), roughness: 0.6, metalness: 0.3, emissiveMap: T.hazard, emissive: 0xffffff, emissiveIntensity: 0.06 });
  hzMat.map.repeat.set(3.2, 1); hzMat.map.needsUpdate = true;
  addPlane(g, 3.72, 0.44, hzMat, 0, 0.25, 0.098);

  // rivets (instanced)
  const rivetGeo = new THREE.SphereGeometry(0.032, 8, 6);
  const rivets = new THREE.InstancedMesh(rivetGeo, M.steel, 42);
  const dm = new THREE.Object3D();
  let ri = 0;
  const rivetPos = [];
  for (const s of [-1, 1]) {
    for (let yy = 0.72; yy < H - 0.15; yy += 0.52) {
      rivetPos.push([s * 0.18, yy], [s * 1.72, yy]);
    }
    for (const xx of [0.48, 0.95, 1.4]) {
      rivetPos.push([s * xx, H - 0.07], [s * xx, 0.67]);
    }
  }
  for (const [x, y] of rivetPos) {
    if (ri >= 42) break;
    dm.position.set(x, y, 0.098);
    dm.scale.set(1, 1, 0.5);
    dm.updateMatrix();
    rivets.setMatrixAt(ri++, dm.matrix);
  }
  rivets.count = ri;
  g.add(rivets);

  // heavy chain across the gate
  const linkGeo = new THREE.TorusGeometry(0.08, 0.024, 6, 14);
  const chain = new THREE.Group();
  g.add(chain);
  const N = 25;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const x = -1.78 + t * 3.56;
    const sag = 0.5 * 4 * t * (1 - t);
    const y = 2.58 - t * 0.32 - sag * 0.78 + Math.sin(t * 17) * 0.012;
    const slope = Math.atan2(-0.32 - 0.78 * 0.5 * 4 * (1 - 2 * t), 3.56);
    const link = new THREE.Mesh(linkGeo, M.steel);
    link.position.set(x, y, 0.235 + (i % 2 ? 0.012 : 0));
    link.rotation.set(0, i % 2 ? PI / 2 : 0, slope + (i % 2 ? 0.22 : -0.22));
    link.scale.set(1.0, 1.32, 1.0);
    link.castShadow = false;
    chain.add(link);
  }
  // padlock
  const lock = new THREE.Group();
  lock.position.set(0.16, 2.02, 0.265);
  lock.rotation.z = -0.1;
  g.add(lock);
  addBox(lock, 0.23, 0.27, 0.095, M.brassDark, 0, 0, 0);
  addBox(lock, 0.17, 0.2, 0.102, M.brass, 0, 0, 0, { cast: false });
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.027, 8, 18, PI), M.steel);
  shackle.position.set(0, 0.13, 0);
  shackle.castShadow = false;
  lock.add(shackle);
  addCyl(lock, 0.022, 0.022, 0.012, M.rubber, 0, -0.025, 0.055, { rot: [PI / 2, 0, 0], seg: 10, cast: false });
  addBox(lock, 0.014, 0.055, 0.012, M.rubber, 0, -0.058, 0.055, { cast: false });

  // reinforced slit window on right leaf with watcher's eyes
  const winX = 1.0, winY = 2.42, winZ = 0.11;
  addPlane(g, 0.55, 0.38, new THREE.MeshBasicMaterial({ color: 0x05080c, fog: false }), winX, winY, winZ);
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(2.6, 2.85, 3.1), fog: false });
  const eyeGeo = new THREE.CircleGeometry(1, 18);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(winX - 0.085, winY + 0.006, winZ + 0.006); eyeL.scale.set(0.024, 0.017, 1);
  eyeR.position.set(winX + 0.078, winY + 0.006, winZ + 0.006); eyeR.scale.set(0.024, 0.017, 1);
  g.add(eyeL, eyeR);
  // tiny pupils
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x020305, fog: false });
  const pL = new THREE.Mesh(eyeGeo, pupilMat); pL.position.set(winX - 0.082, winY + 0.005, winZ + 0.009); pL.scale.set(0.008, 0.013, 1);
  const pR = new THREE.Mesh(eyeGeo, pupilMat); pR.position.set(winX + 0.074, winY + 0.005, winZ + 0.009); pR.scale.set(0.008, 0.013, 1);
  g.add(pL, pR);
  const eyeGlow = makeGlow(glowTex, new THREE.Color(0xbfe6ff), 0.2);
  eyeGlow.scale.set(0.55, 0.4, 1);
  eyeGlow.position.set(winX - 0.005, winY + 0.006, winZ + 0.015);
  g.add(eyeGlow);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2b2a, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.42,
    clearcoat: 1.0, clearcoatRoughness: 0.06, side: THREE.DoubleSide, depthWrite: false,
  });
  addPlane(g, 0.6, 0.43, glassMat, winX, winY, winZ + 0.024);
  // window frame & bars
  addBox(g, 0.68, 0.055, 0.08, M.darkMetal, winX, winY + 0.215, 0.13);
  addBox(g, 0.68, 0.055, 0.08, M.darkMetal, winX, winY - 0.215, 0.13);
  addBox(g, 0.055, 0.49, 0.08, M.darkMetal, winX - 0.315, winY, 0.13);
  addBox(g, 0.055, 0.49, 0.08, M.darkMetal, winX + 0.315, winY, 0.13);
  for (const bx of [-0.16, 0.0, 0.16]) addBox(g, 0.024, 0.43, 0.03, M.iron, winX + bx, winY, 0.146, { cast: false });
  addBox(g, 0.6, 0.022, 0.03, M.iron, winX, winY + 0.065, 0.148, { cast: false });

  // big warning sign above door
  const signMat = new THREE.MeshStandardMaterial({
    map: T.signQuarantine, roughness: 0.45, metalness: 0.25,
    emissiveMap: T.signQuarantine, emissive: 0xffffff, emissiveIntensity: 0.82,
  });
  addBox(g, 4.62, 0.86, 0.07, M.darkMetal, 0, 4.26, 0.1);
  addPlane(g, 4.5, 0.75, signMat, 0, 4.26, 0.14);
  // small side lamps flanking sign
  for (const s of [-1, 1]) {
    addBox(g, 0.09, 0.22, 0.1, M.iron, s * 2.38, 4.26, 0.14, { cast: false });
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.15, 0.05), new THREE.MeshBasicMaterial({ color: s === -1 ? new THREE.Color().setRGB(2.4, 0.3, 0.25) : new THREE.Color().setRGB(2.4, 0.3, 0.25), fog: false }));
    m.position.set(s * 2.38, 4.26, 0.195);
    g.add(m);
  }

  // rotating beacon on top
  const beacon = new THREE.Group();
  beacon.position.set(0, 4.76, 0.16);
  g.add(beacon);
  addCyl(beacon, 0.11, 0.15, 0.1, M.darkMetal, 0, -0.09, 0, { seg: 20 });
  const beaconMat = new THREE.MeshPhysicalMaterial({
    color: 0x6a060b, emissive: 0xff1424, emissiveIntensity: 2.4, roughness: 0.12, metalness: 0.05,
    transparent: true, opacity: 0.95, clearcoat: 1.0, fog: false, depthWrite: false,
  });
  const dome = addSphere(beacon, 0.145, beaconMat, 0, 0.0, 0, { ws: 20, hs: 14, scale: [1, 0.86, 1] });
  // cage
  for (const ry of [-0.1, 0.06]) {
    const tr = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.009, 6, 22), M.iron);
    tr.rotation.x = PI / 2;
    tr.position.y = ry;
    beacon.add(tr);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2 + PI / 4;
    addBox(beacon, 0.012, 0.25, 0.012, M.iron, Math.cos(a) * 0.168, -0.01, Math.sin(a) * 0.168, { cast: false });
  }
  const beaconGlow = makeGlow(glowTex, new THREE.Color(0xff1a2a), 0.6);
  beaconGlow.scale.set(1.9, 1.9, 1);
  beaconGlow.position.set(0, 0.02, 0.02);
  beacon.add(beaconGlow);

  return {
    group: g, signMat, beaconMat, beaconGlow, beaconGlowColor: new THREE.Color(0xff1a2a),
    beacon, eyeL, eyeR, pL, pR, eyeGlow, eyeMat, leaves,
    beaconWorld: new THREE.Vector3(0, 4.76, -24.55),
  };
}

export { addBox, addCyl, addSphere, addPlane, flatPlane, makeGlow };
