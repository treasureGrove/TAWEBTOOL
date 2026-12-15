/* ============================================================
   models.js — procedural models for 小笨狗 · 铁履玫瑰
   Everything is built from primitives so the scene stays a single
   self-contained folder with no external model files.
   ============================================================ */
(function () {
  'use strict';

  const T = THREE;
  const SD = (window.SD = window.SD || {});

  SD.C = {
    wine: '#47202a',
    wineDeep: '#2b141a',
    wineLight: '#5d2c35',
    cream: '#f4e3cd',
    paper: '#e8d6bd',
    gold: '#d9a85f',
    goldDeep: '#a5763a',
    rose: '#e68fa2',
    roseDeep: '#c2607a',
    teal: '#7cc6bf',
    tealDeep: '#3f7d79',
    skin: '#f6cfbd',
    skinShade: '#e7b6a2',
    hair: '#e2789a',
    hairDeep: '#bd5a78',
    iron: '#8d8a86',
    tin: '#e6d8c4',
    dark: '#1b1114'
  };

  /* ---------------- material + geometry caches ---------------- */
  const mats = new Map();
  SD.mat = function (color, opts) {
    const key = color + '|' + JSON.stringify(opts || {});
    if (mats.has(key)) return mats.get(key);
    const o = opts || {};
    const m = new T.MeshStandardMaterial({
      color: new T.Color(color),
      roughness: o.rough === undefined ? 0.72 : o.rough,
      metalness: o.metal === undefined ? 0.06 : o.metal,
      flatShading: !!o.flat,
      side: o.side || T.FrontSide,
      transparent: !!o.transparent,
      opacity: o.opacity === undefined ? 1 : o.opacity,
      emissive: new T.Color(o.emissive || '#000000'),
      emissiveIntensity: o.emissiveIntensity === undefined ? 1 : o.emissiveIntensity,
      depthWrite: o.depthWrite === undefined ? true : o.depthWrite
    });
    mats.set(key, m);
    return m;
  };

  const geos = new Map();
  SD.geo = function (key, make) {
    if (!geos.has(key)) geos.set(key, make());
    return geos.get(key);
  };

  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, seg) => new T.CylinderGeometry(rt, rb, h, seg || 14, 1);
  const sph = (r, w, h) => new T.SphereGeometry(r, w || 18, h || 14);

  SD.box = box;
  SD.cyl = cyl;
  SD.sph = sph;

  function mesh(geo, mat, x, y, z) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  SD.mesh = mesh;

  function group(x, y, z) {
    const g = new T.Group();
    g.position.set(x || 0, y || 0, z || 0);
    return g;
  }
  SD.group = group;

  /* ---------------- rounded slab (hull, plates, hedges) ---------------- */
  function roundedShape(w, d, r) {
    const s = new T.Shape();
    const x = -w / 2;
    const y = -d / 2;
    r = Math.min(r, w / 2 - 0.001, d / 2 - 0.001);
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + d - r);
    s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
    s.lineTo(x + r, y + d);
    s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  /**
   * Rounded, bevelled block extruded on Y. w = X, h = Y, d = Z.
   */
  SD.slab = function (w, h, d, r, bevel) {
    const b = bevel === undefined ? Math.min(w, h, d) * 0.12 : bevel;
    const geo = new T.ExtrudeGeometry(roundedShape(w, d, r === undefined ? Math.min(w, d) * 0.18 : r), {
      depth: Math.max(0.001, h - b * 2),
      bevelEnabled: b > 0,
      bevelSize: b,
      bevelThickness: b,
      bevelSegments: 2,
      curveSegments: 5,
      steps: 1
    });
    geo.rotateX(-Math.PI / 2);
    geo.center();
    geo.computeVertexNormals();
    return geo;
  };

  /* ---------------- sprite textures ---------------- */
  SD.tex = {};

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    if ('colorSpace' in t && T.SRGBColorSpace) t.colorSpace = T.SRGBColorSpace;
    else if ('encoding' in t && T.sRGBEncoding) t.encoding = T.sRGBEncoding;
    return t;
  }
  SD.canvasTex = canvasTex;

  SD.tex.glow = function () {
    return SD.geo('texGlow', () =>
      canvasTex(128, 128, (g, w) => {
        const grd = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        grd.addColorStop(0, 'rgba(255,255,255,1)');
        grd.addColorStop(0.25, 'rgba(255,226,196,.72)');
        grd.addColorStop(0.6, 'rgba(255,150,170,.18)');
        grd.addColorStop(1, 'rgba(255,120,150,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, w);
      })
    );
  };

  SD.tex.smoke = function () {
    return SD.geo('texSmoke', () =>
      canvasTex(128, 128, (g, w) => {
        const grd = g.createRadialGradient(w / 2, w / 2, 4, w / 2, w / 2, w / 2);
        grd.addColorStop(0, 'rgba(255,255,255,.9)');
        grd.addColorStop(0.45, 'rgba(255,240,230,.34)');
        grd.addColorStop(1, 'rgba(255,230,220,0)');
        g.fillStyle = grd;
        g.fillRect(0, 0, w, w);
      })
    );
  };

  SD.tex.petal = function () {
    return SD.geo('texPetal', () =>
      canvasTex(64, 64, (g, w) => {
        g.translate(w / 2, w / 2);
        g.rotate(-0.5);
        g.fillStyle = 'rgba(255,214,224,.95)';
        g.beginPath();
        g.ellipse(0, 0, w * 0.34, w * 0.19, 0, 0, Math.PI * 2);
        g.fill();
      })
    );
  };

  SD.tex.face = function () {
    return SD.geo('texFace', () =>
      canvasTex(256, 256, (g, w) => {
        g.clearRect(0, 0, w, w);
        function eye(cx, cy, scale) {
          g.save();
          g.translate(cx, cy);
          g.scale(scale, scale);
          // lash shape
          g.fillStyle = '#3b2228';
          g.beginPath();
          g.ellipse(0, 0, 30, 40, 0, 0, Math.PI * 2);
          g.fill();
          // iris
          const grd = g.createLinearGradient(0, -26, 0, 30);
          grd.addColorStop(0, '#2f6f74');
          grd.addColorStop(0.55, '#59a9a6');
          grd.addColorStop(1, '#8fd6cb');
          g.fillStyle = grd;
          g.beginPath();
          g.ellipse(0, 4, 24, 30, 0, 0, Math.PI * 2);
          g.fill();
          // pupil
          g.fillStyle = 'rgba(20,42,48,.92)';
          g.beginPath();
          g.ellipse(0, 6, 12, 17, 0, 0, Math.PI * 2);
          g.fill();
          // highlights
          g.fillStyle = 'rgba(255,255,255,.95)';
          g.beginPath();
          g.ellipse(-9, -10, 8, 10, -0.3, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,.6)';
          g.beginPath();
          g.ellipse(9, 16, 4.5, 5, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        eye(74, 132, 1);
        eye(182, 132, 1);
        // brows
        g.strokeStyle = 'rgba(150,70,84,.5)';
        g.lineWidth = 5;
        g.lineCap = 'round';
        g.beginPath();
        g.moveTo(52, 92);
        g.quadraticCurveTo(74, 82, 96, 92);
        g.moveTo(160, 92);
        g.quadraticCurveTo(182, 82, 204, 92);
        g.stroke();
        // mouth
        g.strokeStyle = '#8d4757';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(112, 196);
        g.quadraticCurveTo(128, 208, 144, 196);
        g.stroke();
        // blush
        const bl = g.createRadialGradient(0, 0, 0, 0, 0, 30);
        bl.addColorStop(0, 'rgba(240,140,160,.5)');
        bl.addColorStop(1, 'rgba(240,140,160,0)');
        g.fillStyle = bl;
        g.beginPath();
        g.ellipse(52, 178, 30, 18, 0, 0, Math.PI * 2);
        g.ellipse(204, 178, 30, 18, 0, 0, Math.PI * 2);
        g.fill();
      })
    );
  };

  /* ============================================================
     PLAYER TANK
     ============================================================ */
  SD.buildTank = function (tint) {
    const C = SD.C;
    const root = group();
    const chassis = group();
    root.add(chassis);

    const hullMat = SD.mat(tint || C.wine, { rough: 0.62, metal: 0.2 });
    const hullDeep = SD.mat(C.wineDeep, { rough: 0.62, metal: 0.2 });
    const gold = SD.mat(C.gold, { rough: 0.34, metal: 0.72 });
    const goldDeep = SD.mat(C.goldDeep, { rough: 0.45, metal: 0.6 });
    const cream = SD.mat(C.cream, { rough: 0.8, metal: 0.02 });
    const dark = SD.mat(C.dark, { rough: 0.92, metal: 0.05 });
    const rubber = SD.mat('#140d10', { rough: 0.95, metal: 0.02 });
    const rose = SD.mat(C.roseDeep, { rough: 0.55, metal: 0.1 });

    /* --- running gear --- */
    const wheelGeo = cyl(0.27, 0.27, 0.13, 16);
    wheelGeo.rotateZ(Math.PI / 2);
    const hubGeo = cyl(0.1, 0.1, 0.15, 10);
    hubGeo.rotateZ(Math.PI / 2);
    const wheels = [];

    for (const side of [-1, 1]) {
      const track = group(side * 1.02, 0.42, 0);
      chassis.add(track);

      const belt = mesh(SD.slab(0.36, 0.62, 2.86, 0.16, 0.05), hullDeep, 0, 0, 0);
      track.add(belt);

      // tread teeth
      const teeth = new T.InstancedMesh(box(0.4, 0.07, 0.12), dark, 16);
      const m = new T.Matrix4();
      for (let i = 0; i < 16; i++) {
        m.makeTranslation(0, (i % 2 ? 0.28 : -0.28), -1.34 + i * 0.179);
        teeth.setMatrixAt(i, m);
      }
      teeth.castShadow = true;
      teeth.receiveShadow = true;
      track.add(teeth);

      for (let i = 0; i < 5; i++) {
        const w = mesh(wheelGeo, rubber, side * 0.16, -0.06, -0.98 + i * 0.49);
        w.castShadow = true;
        w.userData.hubZ = -0.98 + i * 0.49;
        track.add(w);
        wheels.push(w);
        track.add(mesh(hubGeo, goldDeep, side * 0.2, -0.06, -0.98 + i * 0.49));
      }

      // fender + gold trim
      track.add(mesh(SD.slab(0.5, 0.09, 3.0, 0.12, 0.03), hullMat, side * -0.06, 0.34, 0));
      track.add(mesh(box(0.07, 0.04, 2.7), gold, side * 0.16, 0.39, 0));
      track.add(mesh(box(0.34, 0.1, 0.12), goldDeep, 0, 0.05, 1.5));
      track.add(mesh(box(0.34, 0.1, 0.12), goldDeep, 0, 0.05, -1.5));
    }

    /* --- hull --- */
    const hull = mesh(SD.slab(1.9, 0.62, 2.62, 0.34, 0.09), hullMat, 0, 0.66, 0);
    chassis.add(hull);

    const belly = mesh(SD.slab(1.68, 0.34, 2.4, 0.26, 0.06), hullDeep, 0, 0.36, 0);
    chassis.add(belly);

    // glacis plate
    const glacis = mesh(SD.slab(1.66, 0.62, 0.9, 0.2, 0.05), hullMat, 0, 0.62, 1.14);
    glacis.rotation.x = 0.42;
    chassis.add(glacis);

    // rear plate + exhausts
    chassis.add(mesh(SD.slab(1.6, 0.5, 0.28, 0.16, 0.05), hullDeep, 0, 0.64, -1.24));
    for (const side of [-1, 1]) {
      const pipe = mesh(cyl(0.07, 0.08, 0.34, 8), dark, side * 0.55, 0.92, -1.24);
      pipe.rotation.x = -0.5;
      chassis.add(pipe);
    }

    // tail lamps, stowage and spare links so the chase camera has something to read
    const tailLampMat = SD.mat('#8c2330', { emissive: '#ff4a58', emissiveIntensity: 1.6, rough: 0.45 });
    for (const side of [-1, 1]) {
      const lamp = mesh(cyl(0.07, 0.07, 0.06, 10), tailLampMat, side * 0.82, 0.74, -1.42);
      lamp.rotation.x = Math.PI / 2;
      chassis.add(lamp);
      chassis.add(mesh(cyl(0.1, 0.1, 0.045, 10), goldDeep, side * 0.82, 0.74, -1.445).rotateX(Math.PI / 2));
    }
    const boxGeo = SD.slab(0.62, 0.26, 0.3, 0.08, 0.04);
    chassis.add(mesh(boxGeo, hullDeep, -0.62, 0.98, -0.98));
    chassis.add(mesh(boxGeo, hullDeep, 0.6, 0.98, -0.98));
    const linkGeo = box(0.18, 0.06, 0.26);
    for (let i = 0; i < 3; i++) {
      chassis.add(mesh(linkGeo, dark, -0.2 + i * 0.2, 0.6, -1.4));
    }
    const cable = mesh(new T.TorusGeometry(0.32, 0.028, 6, 16, Math.PI * 1.1), goldDeep, 0.52, 0.72, -1.33);
    cable.rotation.z = 0.4;
    chassis.add(cable);

    // gold waistline + rivets
    chassis.add(mesh(box(1.72, 0.035, 2.4), goldDeep, 0, 0.965, 0));
    chassis.add(mesh(SD.slab(0.92, 0.05, 1.15, 0.18, 0.02), goldDeep, 0, 0.985, -0.24));

    const rivetGeo = sph(0.028, 6, 5);
    const rivets = new T.InstancedMesh(rivetGeo, gold, 34);
    const rm = new T.Matrix4();
    let ri = 0;
    for (let i = 0; i < 9; i++) {
      for (const side of [-1, 1]) {
        rm.makeTranslation(side * 0.93, 0.82, -1.12 + i * 0.28);
        rivets.setMatrixAt(ri++, rm);
      }
    }
    for (let i = 0; i < 8; i++) {
      rm.makeTranslation(-0.82 + i * 0.235, 0.82, 1.19);
      rivets.setMatrixAt(ri++, rm);
    }
    rivets.count = ri;
    rivets.castShadow = true;
    chassis.add(rivets);

    // headlights
    for (const side of [-1, 1]) {
      const lamp = mesh(cyl(0.09, 0.09, 0.09, 10), SD.mat('#ffe9c8', { emissive: '#ffca90', emissiveIntensity: 1.4, rough: 0.4 }), side * 0.62, 0.78, 1.5);
      lamp.rotation.x = Math.PI / 2;
      chassis.add(lamp);
      chassis.add(mesh(cyl(0.115, 0.115, 0.05, 10), goldDeep, side * 0.62, 0.78, 1.45).rotateX(Math.PI / 2));
    }

    // towing shackles
    for (const side of [-1, 1]) {
      chassis.add(mesh(new T.TorusGeometry(0.09, 0.026, 6, 10), gold, side * 0.72, 0.5, -1.38));
    }

    // rose emblem on both hull sides
    for (const side of [-1, 1]) {
      const emblem = group(side * 0.96, 0.72, 0.1);
      const ring = mesh(new T.TorusGeometry(0.2, 0.028, 8, 22), gold, 0, 0, 0);
      ring.rotation.y = Math.PI / 2;
      emblem.add(ring);
      const petalGeo = sph(0.11, 10, 8);
      for (let i = 0; i < 3; i++) {
        const p = mesh(petalGeo, rose, 0.01, Math.sin(i * 2.1) * 0.05, Math.cos(i * 2.1) * 0.06);
        p.scale.set(0.4, 1, 1);
        p.rotation.z = i;
        emblem.add(p);
      }
      emblem.add(mesh(sph(0.05, 8, 6), cream, 0.02, 0, 0));
      chassis.add(emblem);
    }

    /* --- turret --- */
    const turret = group(0, 0.98, -0.12);
    chassis.add(turret);

    const turretRing = mesh(cyl(0.86, 0.9, 0.1, 22), goldDeep, 0, 0.02, 0);
    turret.add(turretRing);

    const turretBody = mesh(cyl(0.72, 0.84, 0.4, 22), hullMat, 0, 0.26, 0);
    turret.add(turretBody);

    const turretDome = mesh(sph(0.73, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), hullMat, 0, 0.44, 0);
    turretDome.scale.set(1, 0.42, 1.02);
    turret.add(turretDome);

    // turret gold band
    turret.add(mesh(cyl(0.79, 0.79, 0.05, 24), gold, 0, 0.44, 0));

    // cheek plates
    for (const side of [-1, 1]) {
      const cheek = mesh(SD.slab(0.28, 0.3, 0.8, 0.1, 0.04), hullDeep, side * 0.62, 0.3, 0.16);
      cheek.rotation.z = side * 0.22;
      turret.add(cheek);
    }

    // mantlet
    const mantlet = mesh(SD.slab(0.62, 0.44, 0.4, 0.16, 0.06), hullDeep, 0, 0.28, 0.72);
    turret.add(mantlet);

    // barrel
    const barrel = group(0, 0.3, 0.78);
    turret.add(barrel);
    const tube = mesh(cyl(0.085, 0.105, 1.95, 14), hullMat, 0, 0, 0.98);
    tube.rotation.x = Math.PI / 2;
    tube.castShadow = true;
    barrel.add(tube);
    barrel.add(mesh(cyl(0.13, 0.13, 0.12, 14), gold, 0, 0, 0.18));
    const brake = mesh(cyl(0.14, 0.14, 0.3, 12), goldDeep, 0, 0, 1.98);
    brake.rotation.x = Math.PI / 2;
    barrel.add(brake);
    barrel.add(mesh(box(0.3, 0.06, 0.24), dark, 0, 0, 2.06));
    const muzzle = group(0, 0, 2.14);
    barrel.add(muzzle);

    // hatch where the girl sits
    const hatch = group(0, 0.8, -0.24);
    turret.add(hatch);
    hatch.add(mesh(new T.TorusGeometry(0.31, 0.045, 8, 20), gold, 0, 0, 0).rotateX(Math.PI / 2));
    hatch.add(mesh(cyl(0.3, 0.3, 0.12, 18), dark, 0, -0.08, 0));
    hatch.add(mesh(cyl(0.33, 0.34, 0.05, 18), hullDeep, 0, -0.15, 0));

    // antenna
    const antenna = mesh(cyl(0.012, 0.012, 1.05, 5), goldDeep, 0.68, 1.02, -0.42);
    antenna.rotation.z = 0.16;
    turret.add(antenna);
    const flag = mesh(new T.PlaneGeometry(0.26, 0.15, 6, 3), SD.mat(C.rose, { rough: 0.85, side: T.DoubleSide }), 0.86, 1.45, -0.42);
    flag.rotation.y = 0.2;
    turret.add(flag);

    // commander cupola + periscope
    turret.add(mesh(cyl(0.14, 0.16, 0.12, 12), hullDeep, -0.42, 0.52, 0.1));
    turret.add(mesh(cyl(0.05, 0.05, 0.16, 8), goldDeep, 0.34, 0.56, 0.34).rotateX(0.4));

    root.userData = {
      chassis,
      turret,
      barrel,
      muzzle,
      hatch,
      flag,
      wheels,
      suspension: chassis
    };
    return root;
  };

  /* ============================================================
     THE DOG GIRL (chibi, sits in the hatch)
     ============================================================ */
  SD.buildGirl = function () {
    const C = SD.C;
    const root = group();
    const body = group();
    root.add(body);

    const hair = SD.mat(C.hair, { rough: 0.62, metal: 0.04 });
    const hairDeep = SD.mat(C.hairDeep, { rough: 0.66, metal: 0.04 });
    const skin = SD.mat(C.skin, { rough: 0.72, metal: 0.0 });
    const dress = SD.mat(C.wine, { rough: 0.6, metal: 0.12 });
    const dressDeep = SD.mat(C.wineDeep, { rough: 0.7, metal: 0.1 });
    const cream = SD.mat(C.cream, { rough: 0.82, metal: 0.02 });
    const gold = SD.mat(C.gold, { rough: 0.4, metal: 0.6 });
    const brown = SD.mat('#8a6153', { rough: 0.75, metal: 0.02 });

    /* dress */
    const skirtMat = SD.mat(C.wine, { rough: 0.6, metal: 0.12, side: T.DoubleSide });
    const skirt = mesh(new T.ConeGeometry(0.42, 0.62, 18, 1, true), skirtMat, 0, -0.24, 0);
    body.add(skirt);

    const frill = mesh(new T.TorusGeometry(0.455, 0.075, 8, 26), cream, 0, -0.34, 0);
    frill.rotation.x = Math.PI / 2;
    body.add(frill);

    // layered red ruffles
    const ruffle = mesh(new T.TorusGeometry(0.4, 0.075, 6, 22), dressDeep, 0, -0.22, 0);
    ruffle.rotation.x = Math.PI / 2;
    body.add(ruffle);

    // apron
    const apron = mesh(SD.slab(0.26, 0.3, 0.03, 0.08, 0.01), cream, 0, -0.24, 0.31);
    apron.rotation.x = -0.16;
    body.add(apron);

    // bodice + collar
    body.add(mesh(cyl(0.17, 0.2, 0.24, 14), dress, 0, 0.02, 0));
    body.add(mesh(new T.TorusGeometry(0.15, 0.032, 6, 20), cream, 0, 0.12, 0).rotateX(Math.PI / 2));
    body.add(mesh(sph(0.035, 8, 6), gold, 0, 0.06, 0.19));

    /* arms resting on the hatch rim */
    const armGeo = new T.CapsuleGeometry(0.045, 0.24, 4, 8);
    const armL = group(-0.19, 0.02, 0.02);
    const armR = group(0.19, 0.02, 0.02);
    for (const [arm, side] of [[armL, -1], [armR, 1]]) {
      const a = mesh(armGeo, dress, 0, -0.12, 0.06);
      a.rotation.x = 0.55;
      a.rotation.z = side * -0.28;
      arm.add(a);
      arm.add(mesh(sph(0.055, 10, 8), skin, side * 0.035, -0.26, 0.16));
      arm.add(mesh(sph(0.075, 10, 8), cream, 0, -0.02, 0));
      body.add(arm);
    }

    /* head */
    const head = group(0, 0.42, 0);
    body.add(head);

    // hair shell
    const hairShell = mesh(sph(0.285, 22, 18), hair, 0, 0, -0.02);
    hairShell.scale.set(1.02, 1.0, 1.02);
    head.add(hairShell);

    // face
    const face = mesh(sph(0.268, 22, 18), skin, 0, -0.005, 0.045);
    face.scale.set(0.96, 1, 1);
    head.add(face);

    // face decal, wrapped onto the head surface so it never floats free
    const faceMat = new T.MeshBasicMaterial({
      map: SD.tex.face(),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2
    });
    const facePatch = new T.Mesh(
      new T.SphereGeometry(0.273, 20, 16, Math.PI / 2 - 0.72, 1.44, Math.PI / 2 - 0.66, 1.32),
      faceMat
    );
    facePatch.position.set(0, -0.005, 0.045);
    facePatch.renderOrder = 2;
    head.add(facePatch);

    // bangs — a scalloped fringe along the hairline instead of separate balls
    const bangGeo = sph(0.075, 10, 8);
    const bangs = [
      [-0.2, 0.075, 0.135, 0.85, 1.05],
      [-0.13, 0.13, 0.185, 0.5, 1.2],
      [-0.045, 0.155, 0.215, 0.18, 1.25],
      [0.045, 0.155, 0.215, -0.18, 1.25],
      [0.13, 0.13, 0.185, -0.5, 1.2],
      [0.2, 0.075, 0.135, -0.85, 1.05]
    ];
    for (const [x, y, z, rot, sc] of bangs) {
      const b = mesh(bangGeo, hair, x, y, z);
      b.scale.set(1.15 * sc, 1.5, 0.62);
      b.rotation.z = rot;
      head.add(b);
    }

    // ahoge
    const curl = new T.CatmullRomCurve3([
      new T.Vector3(0.01, 0.27, 0.02),
      new T.Vector3(0.03, 0.4, 0.0),
      new T.Vector3(0.11, 0.46, -0.02),
      new T.Vector3(0.1, 0.38, -0.04)
    ]);
    head.add(mesh(new T.TubeGeometry(curl, 16, 0.018, 6, false), hairDeep, 0, 0, 0));

    // dog ears — soft floppy ovals, wide at the head, tapering to a round tip
    const ears = [];
    const earInner = SD.mat('#c99a86', { rough: 0.82 });
    for (const side of [-1, 1]) {
      const ear = group(side * 0.285, 0.185, -0.02);
      ear.rotation.z = side * 0.52;
      ear.rotation.x = -0.14;
      const outer = mesh(sph(0.16, 14, 12), brown, 0, -0.13, 0);
      outer.scale.set(1, 1.55, 0.44);
      ear.add(outer);
      const inner = mesh(sph(0.095, 12, 10), earInner, 0, -0.155, 0.05);
      inner.scale.set(1, 1.34, 0.2);
      ear.add(inner);
      // little bow at the base
      const bow = group(0, 0.03, 0.02);
      bow.add(mesh(box(0.1, 0.05, 0.03), SD.mat(C.roseDeep, { rough: 0.7 }), 0.06, 0, 0));
      bow.add(mesh(box(0.1, 0.05, 0.03), SD.mat(C.roseDeep, { rough: 0.7 }), -0.06, 0, 0));
      bow.add(mesh(sph(0.026, 8, 6), gold, 0, 0, 0));
      ear.add(bow);
      head.add(ear);
      ears.push(ear);
    }

    // long hair down the back — kept short so the dress and waist bow read
    const backHair = group(0, 0.32, -0.16);
    for (let i = 0; i < 2; i++) {
      const s = mesh(sph(0.235 - i * 0.02, 14, 12), i % 2 ? hairDeep : hair, 0, -i * 0.17, -i * 0.02);
      s.scale.set(0.86, 0.95, 0.44);
      backHair.add(s);
    }
    body.add(backHair);

    // collar, apron ties and a bow at the small of the back
    const collar = mesh(new T.TorusGeometry(0.145, 0.03, 6, 20), cream, 0, 0.14, -0.01);
    collar.rotation.x = Math.PI / 2 + 0.18;
    body.add(collar);
    for (const side of [-1, 1]) {
      const strap = mesh(box(0.055, 0.19, 0.025), cream, side * 0.1, 0.03, -0.15);
      strap.rotation.z = side * 0.12;
      body.add(strap);
    }
    const bowMat = SD.mat(C.wineDeep, { rough: 0.72 });
    const backBow = group(0, -0.12, -0.235);
    const wing = new T.BoxGeometry(0.15, 0.08, 0.035);
    const wl = mesh(wing, bowMat, -0.085, 0, 0);
    wl.rotation.z = 0.38;
    const wr = mesh(wing, bowMat, 0.085, 0, 0);
    wr.rotation.z = -0.38;
    backBow.add(wl, wr);
    backBow.add(mesh(sph(0.032, 8, 6), gold, 0, 0, 0.012));
    backBow.add(mesh(box(0.045, 0.16, 0.02), cream, -0.03, -0.1, 0.005).rotateZ(0.18));
    backBow.add(mesh(box(0.045, 0.16, 0.02), cream, 0.03, -0.1, 0.005).rotateZ(-0.18));
    body.add(backBow);

    // a ribbon at the back of the head, readable from the chase camera
    const headBow = group(0, 0.08, -0.255);
    const ribbon = SD.mat(C.roseDeep, { rough: 0.7 });
    const rw = new T.BoxGeometry(0.2, 0.095, 0.035);
    const rl = mesh(rw, ribbon, -0.11, 0, 0);
    rl.rotation.z = 0.42;
    const rr = mesh(rw, ribbon, 0.11, 0, 0);
    rr.rotation.z = -0.42;
    headBow.add(rl, rr);
    headBow.add(mesh(sph(0.045, 8, 6), gold, 0, 0, 0.01));
    head.add(headBow);

    // twin tails
    const tails = [];
    for (const side of [-1, 1]) {
      const tail = group(side * 0.26, 0.04, -0.12);
      const segs = [0.115, 0.1, 0.085, 0.07];
      let y = 0;
      let z = 0;
      for (let i = 0; i < segs.length; i++) {
        const s = mesh(sph(segs[i], 12, 10), i % 2 ? hairDeep : hair, side * (0.03 + i * 0.035), y, z);
        s.scale.set(1, 1.45, 0.85);
        tail.add(s);
        y -= segs[i] * 1.5;
        z -= 0.028;
      }
      // ribbon
      tail.add(mesh(box(0.11, 0.09, 0.06), SD.mat(C.wineDeep, { rough: 0.7 }), 0, 0.06, 0));
      head.add(tail);
      tails.push(tail);
    }

    // fluffy tail behind
    const tail = group(0, -0.46, -0.34);
    const tailSegs = [0.12, 0.13, 0.1];
    for (let i = 0; i < tailSegs.length; i++) {
      const s = mesh(sph(tailSegs[i], 12, 10), i === 2 ? brown : cream, 0, -i * 0.05, -i * 0.16);
      s.scale.set(1, 0.9, 1.05);
      tail.add(s);
    }
    tail.rotation.x = -0.85;
    tail.scale.setScalar(0.92);
    body.add(tail);

    root.userData = { body, head, ears, tails, armL, armR, tail, skirt };
    return root;
  };

  /* ============================================================
     ENEMY TIN TANKS
     ============================================================ */
  SD.buildEnemy = function (variant) {
    const C = SD.C;
    const boss = variant === 'boss';
    const scout = variant === 'scout';
    const root = group();

    const tin = SD.mat(boss ? '#6c5a52' : C.tin, { rough: 0.68, metal: 0.32 });
    const stripe = SD.mat(boss ? C.wineDeep : scout ? C.roseDeep : C.teal, { rough: 0.55, metal: 0.25 });
    const gold = SD.mat(C.goldDeep, { rough: 0.42, metal: 0.66 });
    const dark = SD.mat('#1d1417', { rough: 0.95, metal: 0.04 });
    const cream = SD.mat(C.cream, { rough: 0.85 });

    const chassis = group();
    root.add(chassis);

    const w = boss ? 2.0 : scout ? 1.1 : 1.44;
    const h = boss ? 0.8 : 0.56;
    const d = boss ? 2.5 : scout ? 1.55 : 1.95;

    // hull
    chassis.add(mesh(SD.slab(w, h, d, w * 0.24, 0.06), tin, 0, h * 0.5 + 0.26, 0));
    chassis.add(mesh(SD.slab(w * 0.94, 0.3, d * 0.94, w * 0.2, 0.05), dark, 0, 0.26, 0));

    // tracks (single band each side)
    for (const side of [-1, 1]) {
      const track = mesh(SD.slab(w * 0.26, 0.44, d * 1.02, 0.1, 0.04), dark, side * w * 0.56, 0.26, 0);
      chassis.add(track);
      const wheelGeo = cyl(0.15, 0.15, 0.1, 10);
      wheelGeo.rotateZ(Math.PI / 2);
      for (let i = 0; i < (boss ? 5 : 3); i++) {
        chassis.add(mesh(wheelGeo, gold, side * w * 0.68, 0.22, -d * 0.32 + i * (d * 0.32)));
      }
    }

    // paint stripe
    chassis.add(mesh(box(w * 0.9, 0.09, d * 0.55), stripe, 0, h * 0.5 + 0.54, -0.06));
    chassis.add(mesh(box(w * 0.3, 0.1, d * 0.9), stripe, 0, h * 0.5 + 0.2, 0));

    // turret
    const turret = group(0, h + 0.2, -0.1);
    chassis.add(turret);
    const dome = mesh(sph(w * 0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), tin, 0, 0, 0);
    dome.scale.set(1, 0.8, 1);
    turret.add(dome);
    turret.add(mesh(cyl(w * 0.42, w * 0.44, 0.12, 16), gold, 0, 0.01, 0));

    // eye lens
    const eyeMat = new T.MeshStandardMaterial({
      color: '#2a1216',
      emissive: new T.Color(boss ? '#ff5a4e' : scout ? '#ff8fa6' : '#ff7b8f'),
      emissiveIntensity: 2.2,
      roughness: 0.3
    });
    const eye = mesh(sph(w * 0.13, 14, 10), eyeMat, 0, 0.06, w * 0.4);
    eye.scale.z = 0.57;
    turret.add(eye);

    // barrel(s)
    const gunL = boss ? 1.15 : scout ? 0.55 : 0.8;
    for (const off of boss ? [-0.16, 0, 0.16] : [0]) {
      const g = group(off, 0.02, w * 0.34);
      const tube = mesh(cyl(0.05, 0.06, gunL, 8), gold, 0, 0, gunL / 2);
      tube.rotation.x = Math.PI / 2;
      g.add(tube);
      turret.add(g);
    }

    // wind-up key at the back
    const key = group(0, h * 0.8, -d * 0.52);
    key.add(mesh(cyl(0.03, 0.03, 0.2, 6), gold, 0, 0, 0).rotateX(Math.PI / 2));
    const wingGeo = box(0.06, 0.28, 0.05);
    key.add(mesh(wingGeo, gold, 0, 0.13, -0.1));
    key.add(mesh(wingGeo, gold, 0, -0.13, -0.1));
    chassis.add(key);

    // plume and colonel's shako for the boss
    if (boss) {
      const hat = new T.Group();
      const felt = SD.mat('#2b1a20', { rough: 0.82, metal: 0.08 });
      const band = mesh(cyl(0.3, 0.34, 0.52, 14), felt, 0, 0.34, 0);
      hat.add(band);
      hat.add(mesh(cyl(0.35, 0.35, 0.055, 14), gold, 0, 0.09, 0));
      const brim = mesh(new T.TorusGeometry(0.34, 0.03, 6, 18), gold, 0, 0.09, 0);
      brim.rotation.x = Math.PI / 2;
      hat.add(brim);
      const plume = mesh(new T.ConeGeometry(0.11, 0.62, 8), SD.mat(C.rose, { rough: 0.85 }), 0.1, 0.72, 0);
      plume.rotation.z = -0.28;
      hat.add(plume);
      hat.add(mesh(sph(0.09, 8, 6), SD.mat(C.roseDeep, { rough: 0.8 }), 0.02, 0.78, 0));
      hat.position.set(0, 0.32, -0.12);
      turret.add(hat);

      // epaulettes and a banner
      for (const side of [-1, 1]) {
        const pad = mesh(SD.slab(0.34, 0.16, 0.62, 0.12, 0.04), gold, side * (w * 0.5), 0.4, 0.2);
        pad.rotation.z = side * 0.14;
        chassis.add(pad);
      }
      const pole = mesh(cyl(0.025, 0.025, 1.9, 6), gold, -w * 0.42, 0.95, -d * 0.34);
      chassis.add(pole);
      const banner = mesh(new T.PlaneGeometry(0.62, 0.42, 4, 2), SD.mat(C.roseDeep, { rough: 0.85, side: T.DoubleSide }), -w * 0.42 + 0.32, 1.62, -d * 0.34);
      chassis.add(banner);
    }

    // rivets
    const rivet = new T.InstancedMesh(sph(0.02, 5, 4), gold, 12);
    const mm = new T.Matrix4();
    for (let i = 0; i < 12; i++) {
      mm.makeTranslation(-w * 0.36 + (i % 6) * (w * 0.145), h * 0.5 + 0.28, i < 6 ? d * 0.4 : -d * 0.4);
      rivet.setMatrixAt(i, mm);
    }
    chassis.add(rivet);

    root.userData = { chassis, turret, eye, key, eyeMat, stripe };
    return root;
  };

  /* ============================================================
     GARDEN PROPS
     ============================================================ */
  SD.props = {};

  SD.props.hedge = function (len, mat) {
    const g = group();
    const m = mat || SD.mat('#4a3d33', { rough: 0.95 });
    const segs = Math.max(2, Math.round(len / 1.8));
    for (let i = 0; i < segs; i++) {
      const s = mesh(SD.slab(1.9, 1.35, 1.5, 0.5, 0.12), m, (i - (segs - 1) / 2) * 1.72, 0.68, 0);
      s.rotation.y = (Math.random() - 0.5) * 0.08;
      s.scale.set(1, 0.92 + Math.random() * 0.18, 1);
      g.add(s);
    }
    return g;
  };

  SD.props.roseBush = function () {
    const g = group();
    const leaf = SD.mat('#3f3a2c', { rough: 0.95 });
    const flower = SD.mat(SD.C.rose, { rough: 0.62, emissive: '#3a0d18', emissiveIntensity: 0.35 });
    for (let i = 0; i < 4; i++) {
      const s = mesh(sph(0.42 + Math.random() * 0.22, 9, 7), leaf, (Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.2, (Math.random() - 0.5) * 0.7);
      g.add(s);
    }
    const petals = new T.InstancedMesh(sph(0.075, 6, 5), flower, 14);
    const m = new T.Matrix4();
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.2 + Math.random() * 0.5;
      m.makeTranslation(Math.cos(a) * r, 0.45 + Math.random() * 0.4, Math.sin(a) * r);
      petals.setMatrixAt(i, m);
    }
    petals.castShadow = true;
    g.add(petals);
    return g;
  };

  SD.props.teacup = function (tint) {
    const g = group();
    const bodyMat = SD.mat(tint || SD.C.cream, { rough: 0.42, metal: 0.05, side: T.DoubleSide });
    const trim = SD.mat(SD.C.gold, { rough: 0.35, metal: 0.7 });
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const t = i / 10;
      pts.push(new T.Vector2(0.62 + t * 0.72, t * 1.05));
    }
    const cup = mesh(new T.LatheGeometry(pts, 26), bodyMat, 0, 0.02, 0);
    g.add(cup);
    g.add(mesh(new T.TorusGeometry(1.34, 0.06, 8, 30), trim, 0, 1.06, 0).rotateX(Math.PI / 2));
    // saucer
    g.add(mesh(cyl(1.55, 1.5, 0.08, 30), bodyMat, 0, 0, 0));
    g.add(mesh(new T.TorusGeometry(1.5, 0.045, 8, 30), trim, 0, 0.04, 0).rotateX(Math.PI / 2));
    // handle
    const handle = mesh(new T.TorusGeometry(0.42, 0.09, 8, 16, Math.PI), bodyMat, 1.3, 0.62, 0);
    handle.rotation.z = -Math.PI / 2;
    g.add(handle);
    return g;
  };

  SD.props.macaron = function () {
    const g = group();
    const shell = SD.mat('#f0b9c4', { rough: 0.78 });
    const cream = SD.mat('#fbeedd', { rough: 0.9 });
    for (const y of [0.3, 0.86]) {
      const s = mesh(cyl(0.78, 0.72, 0.34, 22), shell, 0, y, 0);
      s.scale.y = 1;
      g.add(s);
    }
    g.add(mesh(cyl(0.68, 0.68, 0.24, 22), cream, 0, 0.58, 0));
    return g;
  };

  SD.props.croquet = function () {
    const g = group();
    const mat = SD.mat('#d9a85f', { rough: 0.35, metal: 0.6 });
    const hoop = mesh(new T.TorusGeometry(0.85, 0.055, 8, 24, Math.PI), mat, 0, 0, 0);
    g.add(hoop);
    for (const side of [-1, 1]) {
      g.add(mesh(cyl(0.05, 0.05, 0.3, 6), mat, side * 0.85, -0.12, 0));
    }
    return g;
  };

  SD.props.lantern = function () {
    const g = group();
    const post = SD.mat('#332226', { rough: 0.8, metal: 0.3 });
    g.add(mesh(cyl(0.06, 0.09, 2.9, 8), post, 0, 1.45, 0));
    g.add(mesh(cyl(0.16, 0.16, 0.08, 10), SD.C ? SD.mat(SD.C.goldDeep, { metal: 0.6, rough: 0.4 }) : post, 0, 2.9, 0));
    const glass = new T.MeshStandardMaterial({
      color: '#ffd9a8',
      emissive: new T.Color('#ffb066'),
      emissiveIntensity: 2.6,
      roughness: 0.4,
      transparent: true,
      opacity: 0.95
    });
    const bulb = mesh(sph(0.19, 12, 10), glass, 0, 2.66, 0);
    g.add(bulb);
    const halo = new T.Sprite(
      new T.SpriteMaterial({ map: SD.tex.glow(), color: '#ffb877', transparent: true, opacity: 0.5, depthWrite: false, blending: T.AdditiveBlending })
    );
    halo.scale.set(1.9, 1.9, 1);
    halo.position.set(0, 2.66, 0);
    g.add(halo);
    g.userData.glow = halo;
    return g;
  };

  SD.props.urn = function () {
    const g = group();
    const stone = SD.mat('#c3ab98', { rough: 0.92 });
    g.add(mesh(cyl(0.5, 0.62, 0.9, 12), stone, 0, 0.45, 0));
    g.add(mesh(new T.TorusGeometry(0.62, 0.08, 8, 20), SD.mat('#d8c3ae', { rough: 0.9 }), 0, 0.9, 0).rotateX(Math.PI / 2));
    const bush = SD.props.roseBush();
    bush.scale.setScalar(0.72);
    bush.position.y = 0.86;
    g.add(bush);
    return g;
  };

  SD.props.arch = function () {
    const g = group();
    const stone = SD.mat('#b9a08d', { rough: 0.9 });
    g.add(mesh(SD.slab(0.42, 3.2, 0.42, 0.16, 0.06), stone, -2.2, 1.6, 0));
    g.add(mesh(SD.slab(0.42, 3.2, 0.42, 0.16, 0.06), stone, 2.2, 1.6, 0));
    const arc = mesh(new T.TorusGeometry(2.2, 0.21, 10, 30, Math.PI), stone, 0, 3.2, 0);
    g.add(arc);
    const rose = SD.mat(SD.C.rose, { rough: 0.7 });
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI;
      const p = mesh(sph(0.12, 8, 6), rose, Math.cos(a) * 2.2, 3.2 + Math.sin(a) * 2.2, 0.1);
      g.add(p);
    }
    return g;
  };

  SD.props.cakeStand = function () {
    const g = group();
    const plate = SD.mat('#efe2cf', { rough: 0.4, metal: 0.1 });
    const gold = SD.mat(SD.C.gold, { rough: 0.35, metal: 0.7 });
    g.add(mesh(cyl(0.75, 0.7, 0.05, 24), plate, 0, 1.1, 0));
    g.add(mesh(cyl(0.05, 0.07, 1.1, 8), gold, 0, 0.55, 0));
    g.add(mesh(cyl(0.4, 0.42, 0.05, 20), plate, 0, 0.05, 0));
    // tiny cake
    g.add(mesh(cyl(0.32, 0.34, 0.34, 18), SD.mat('#f3d3c0', { rough: 0.85 }), 0, 1.3, 0));
    g.add(mesh(sph(0.06, 8, 6), SD.mat(SD.C.rose, { rough: 0.7 }), 0, 1.5, 0));
    return g;
  };
})();
