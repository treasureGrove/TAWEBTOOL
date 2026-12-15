/* ============================================================
   world.js — the rose garden at dusk
   ============================================================ */
(function () {
  'use strict';

  const T = THREE;
  const SD = (window.SD = window.SD || {});

  const ARENA_R = 44;      // playable radius
  const WALL_R = 51;       // hedge wall

  SD.WORLD = { arena: ARENA_R, wall: WALL_R };

  /* ---------------- ground texture ---------------- */
  function groundTexture() {
    return SD.canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#8b7669';
      g.fillRect(0, 0, w, h);
      // soft dust blotches
      for (let i = 0; i < 240; i++) {
        const r = 8 + Math.random() * 60;
        const a = 0.03 + Math.random() * 0.06;
        const warm = Math.random() > 0.5;
        g.fillStyle = warm ? `rgba(226,190,160,${a})` : `rgba(122,84,74,${a})`;
        g.beginPath();
        g.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
        g.fill();
      }
      // scattered grit
      for (let i = 0; i < 1600; i++) {
        const a = 0.04 + Math.random() * 0.12;
        g.fillStyle = Math.random() > 0.4 ? `rgba(90,60,54,${a})` : `rgba(255,240,220,${a})`;
        g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
      // faint wheel ruts
      g.strokeStyle = 'rgba(110,74,68,.09)';
      g.lineWidth = 10;
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        const y = Math.random() * h;
        g.moveTo(0, y);
        g.bezierCurveTo(w * 0.3, y + 30, w * 0.7, y - 30, w, y + 8);
        g.stroke();
      }
    });
  }

  /* ---------------- sky ---------------- */
  function buildSky(scene, sunDir) {
    const uniforms = {
      topColor: { value: new T.Color('#221428') },
      midColor: { value: new T.Color('#6d3949') },
      horizonColor: { value: new T.Color('#f0a37f') },
      sunDir: { value: sunDir.clone().normalize() },
      sunColor: { value: new T.Color('#ffd3a0') },
      haze: { value: 0.55 }
    };

    const material = new T.ShaderMaterial({
      uniforms,
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main(){
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float haze;

        void main(){
          float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
          h = pow(h, 0.85);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.42, 0.62, h));
          col = mix(col, topColor, smoothstep(0.58, 1.0, h));

          float band = exp(-pow((h - 0.47) * 12.0, 2.0));
          col = mix(col, horizonColor * 1.12, band * haze * 0.45);

          float sd = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          col += sunColor * pow(sd, 420.0) * 1.5;
          col += sunColor * pow(sd, 14.0) * 0.16;
          col += sunColor * pow(sd, 3.0) * 0.03;

          // slight dither to keep the gradient from banding
          float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
          col += (d - 0.5) * 0.012;

          gl_FragColor = vec4(col, 1.0);
        }
      `
    });

    const sky = new T.Mesh(new T.SphereGeometry(420, 32, 20), material);
    sky.frustumCulled = false;
    scene.add(sky);

    // a visible low sun: broad halo plus a tighter core
    const halo = new T.Sprite(
      new T.SpriteMaterial({
        map: SD.tex.glow(),
        color: '#ffcf9e',
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        blending: T.AdditiveBlending,
        fog: false
      })
    );
    halo.position.copy(sunDir).normalize().multiplyScalar(330);
    halo.scale.setScalar(86);
    halo.renderOrder = -1;
    scene.add(halo);

    const core = new T.Sprite(
      new T.SpriteMaterial({
        map: SD.tex.glow(),
        color: '#fff0d4',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: T.AdditiveBlending,
        fog: false
      })
    );
    core.position.copy(halo.position);
    core.scale.setScalar(24);
    core.renderOrder = -1;
    scene.add(core);

    return { sky, uniforms };
  }

  /* ---------------- centre medallion ---------------- */
  function medallionTexture() {
    return SD.canvasTex(512, 512, (g, w) => {
      g.clearRect(0, 0, w, w);
      const c = w / 2;
      g.strokeStyle = 'rgba(246,233,216,.55)';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c, c, 232, 0, Math.PI * 2);
      g.stroke();
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(c, c, 214, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(c, c, 96, 0, Math.PI * 2);
      g.stroke();
      // eight compass petals
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        g.save();
        g.translate(c, c);
        g.rotate(a);
        g.beginPath();
        g.moveTo(0, -104);
        g.quadraticCurveTo(34, -168, 0, -206);
        g.quadraticCurveTo(-34, -168, 0, -104);
        g.stroke();
        g.restore();
      }
      // rose spiral
      g.lineWidth = 1.4;
      for (let i = 0; i < 34; i++) {
        const t = i / 34;
        const r = 12 + t * 70;
        const a = t * Math.PI * 5;
        g.beginPath();
        g.arc(c + Math.cos(a) * r, c + Math.sin(a) * r, 9 + t * 6, 0, Math.PI * 2);
        g.stroke();
      }
    });
  }

  function buildGardenBeds(scene) {
    const beds = 16;
    const rings = [];
    const mounds = [];
    const blooms = [];

    for (let i = 0; i < beds; i++) {
      const a = (i / beds) * Math.PI * 2 + 0.12;
      const r = 37 + Math.random() * 3.5;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const size = 2.4 + Math.random() * 1.6;

      const soil = new T.Mesh(
        new T.CircleGeometry(size, 18),
        new T.MeshBasicMaterial({ color: '#3a2a20', transparent: true, opacity: 0.42, depthWrite: false })
      );
      soil.rotation.x = -Math.PI / 2;
      soil.position.set(x, 0.015, z);
      scene.add(soil);

      const count = 7 + Math.floor(Math.random() * 4);
      for (let m = 0; m < count; m++) {
        const ma = Math.random() * Math.PI * 2;
        const mr = Math.random() * size * 0.62;
        mounds.push({
          x: x + Math.cos(ma) * mr,
          z: z + Math.sin(ma) * mr,
          s: 0.34 + Math.random() * 0.3
        });
        const bc = 2 + Math.floor(Math.random() * 3);
        for (let b = 0; b < bc; b++) {
          const ba = Math.random() * Math.PI * 2;
          const br = Math.random() * 0.42;
          blooms.push({
            x: x + Math.cos(ma) * mr + Math.cos(ba) * br,
            z: z + Math.sin(ma) * mr + Math.sin(ba) * br,
            y: 0.32 + Math.random() * 0.34,
            s: 0.8 + Math.random() * 0.8
          });
        }
      }
      rings.push({ x, z, size });
    }

    const moundMesh = new T.InstancedMesh(
      new T.SphereGeometry(1, 8, 6),
      SD.mat('#33402a', { rough: 0.98 }),
      mounds.length
    );
    const bloomMesh = new T.InstancedMesh(
      new T.SphereGeometry(0.11, 6, 5),
      SD.mat('#e6788f', { rough: 0.6, emissive: '#3a0a14', emissiveIntensity: 0.35 }),
      blooms.length
    );
    const m = new T.Matrix4();
    const q = new T.Quaternion();
    const p = new T.Vector3();
    const s = new T.Vector3();

    mounds.forEach((b, i) => {
      p.set(b.x, b.s * 0.5, b.z);
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.random() * 6);
      s.set(b.s * 1.3, b.s * 0.8, b.s * 1.3);
      m.compose(p, q, s);
      moundMesh.setMatrixAt(i, m);
    });
    blooms.forEach((b, i) => {
      p.set(b.x, b.y, b.z);
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.random() * 6);
      s.setScalar(b.s);
      m.compose(p, q, s);
      bloomMesh.setMatrixAt(i, m);
    });
    moundMesh.castShadow = true;
    bloomMesh.castShadow = false;
    scene.add(moundMesh, bloomMesh);

    // centre rose medallion
    const medal = new T.Mesh(
      new T.PlaneGeometry(13, 13),
      new T.MeshBasicMaterial({
        map: medallionTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.85
      })
    );
    medal.rotation.x = -Math.PI / 2;
    medal.position.y = 0.03;
    scene.add(medal);

    return rings;
  }

  /* ---------------- gravel, tufts, fallen petals ---------------- */
  function buildGroundDetail(scene) {
    const dummy = new T.Object3D();
    const count = 170;
    const rocks = new T.InstancedMesh(
      new T.IcosahedronGeometry(0.16, 0),
      SD.mat('#6a5849', { rough: 0.98, flat: true }),
      count
    );
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 4 + Math.random() * 42;
      dummy.position.set(Math.cos(a) * r, 0.03 + Math.random() * 0.03, Math.sin(a) * r);
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const s = 0.35 + Math.random() * 0.8;
      dummy.scale.set(s, s * 0.6, s);
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.castShadow = false;
    scene.add(rocks);

    const tuftCount = 300;
    const tufts = new T.InstancedMesh(
      new T.ConeGeometry(0.07, 0.3, 4),
      SD.mat('#3f4630', { rough: 1 }),
      tuftCount
    );
    for (let i = 0; i < tuftCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 28 + Math.random() * 20;
      dummy.position.set(Math.cos(a) * r, 0.14, Math.sin(a) * r);
      dummy.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5);
      dummy.scale.setScalar(0.7 + Math.random() * 1.2);
      dummy.updateMatrix();
      tufts.setMatrixAt(i, dummy.matrix);
    }
    scene.add(tufts);

    const petalCount = 160;
    const fallen = new T.InstancedMesh(
      new T.PlaneGeometry(0.07, 0.13),
      SD.mat('#d9899c', { rough: 0.9, side: T.DoubleSide }),
      petalCount
    );
    for (let i = 0; i < petalCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 26 + Math.random() * 22;
      dummy.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
      dummy.rotation.set(-Math.PI / 2, 0, Math.random() * 6);
      dummy.scale.setScalar(0.7 + Math.random());
      dummy.updateMatrix();
      fallen.setMatrixAt(i, dummy.matrix);
    }
    scene.add(fallen);
  }

  /* ---------------- arena markings ---------------- */
  function buildMarkings(scene) {
    const g = new SD.group();

    const ringMat = new T.MeshBasicMaterial({
      color: '#f4e3cf',
      transparent: true,
      opacity: 0.30,
      depthWrite: false
    });
    const goldLine = new T.MeshBasicMaterial({
      color: '#d9a85f',
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    });

    const ringGeo = new T.RingGeometry(ARENA_R - 0.5, ARENA_R + 0.1, 96);
    const ring = new T.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    g.add(ring);

    const mid = new T.Mesh(new T.RingGeometry(27.9, 28.12, 96), goldLine);
    mid.rotation.x = -Math.PI / 2;
    mid.position.y = 0.021;
    g.add(mid);

    // centre medallion: rose compass
    const disc = new T.Mesh(new T.CircleGeometry(5.4, 64), new T.MeshBasicMaterial({ color: '#f4e3cf', transparent: true, opacity: 0.10 }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.019;
    g.add(disc);
    const spokes = new T.Mesh(new T.RingGeometry(5.15, 5.35, 64), goldLine);
    spokes.rotation.x = -Math.PI / 2;
    spokes.position.y = 0.022;
    g.add(spokes);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new T.Mesh(new T.PlaneGeometry(0.06, 4.6), new T.MeshBasicMaterial({ color: '#6a3d42', transparent: true, opacity: 0.18 }));
      spoke.rotation.x = -Math.PI / 2;
      spoke.rotation.z = a;
      spoke.position.set(Math.cos(a) * 2.7, 0.02, Math.sin(a) * 2.7);
      g.add(spoke);
    }
    scene.add(g);
    return g;
  }

  /* ---------------- string lights ---------------- */
  function buildStringLights(scene, obstacles) {
    const poles = [
      [-26, 30], [0, 34], [26, 30],
      [30, -8], [-30, -8]
    ];
    const gold = SD.mat(SD.C.goldDeep, { rough: 0.4, metal: 0.6 });
    const dark = SD.mat('#2b1c1e', { rough: 0.8, metal: 0.3 });
    const bulbMat = new T.MeshStandardMaterial({
      color: '#ffe1b8',
      emissive: new T.Color('#ffb877'),
      emissiveIntensity: 2.8,
      roughness: 0.4
    });

    const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.085, 8, 6), bulbMat, 120);
    const m = new T.Matrix4();
    let bi = 0;
    const linePositions = [];

    for (let i = 0; i < poles.length; i++) {
      const [x, z] = poles[i];
      const pole = new T.Group();
      pole.position.set(x, 0, z);
      const mast = new T.Mesh(new T.CylinderGeometry(0.06, 0.09, 4.2, 8), dark);
      mast.position.y = 2.1;
      mast.castShadow = true;
      pole.add(mast);
      const cap = new T.Mesh(new T.TorusGeometry(0.16, 0.04, 6, 12), gold);
      cap.position.y = 4.2;
      pole.add(cap);
      scene.add(pole);
      obstacles.push({ x, z, r: 0.45 });

      const next = poles[(i + 1) % poles.length];
      if (i === poles.length - 1) break;
      const segments = 16;
      for (let s = 0; s <= segments; s++) {
        const t = s / segments;
        const px = x + (next[0] - x) * t;
        const pz = z + (next[1] - z) * t;
        const sag = Math.sin(t * Math.PI) * 1.15;
        const py = 4.1 - sag;
        linePositions.push(px, py, pz);
        if (s > 0 && s < segments && s % 2 === 0 && bi < 120) {
          m.makeTranslation(px, py - 0.12, pz);
          bulbs.setMatrixAt(bi++, m);
        }
      }
    }
    bulbs.count = bi;
    scene.add(bulbs);

    const lineGeo = new T.BufferGeometry();
    lineGeo.setAttribute('position', new T.Float32BufferAttribute(linePositions, 3));
    const line = new T.Line(lineGeo, new T.LineBasicMaterial({ color: '#3a2626', transparent: true, opacity: 0.55 }));
    scene.add(line);
    return bulbs;
  }

  /* ---------------- distant land ---------------- */
  function buildDistance(scene) {
    const far = new T.Group();
    const mat = new T.MeshBasicMaterial({ color: '#5a4048' });
    const matFar = new T.MeshBasicMaterial({ color: '#6d4c55' });

    // rolling ridge line
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.12;
      const dist = 118 + Math.random() * 34;
      const h = 6 + Math.random() * 8;
      const hill = new T.Mesh(new T.ConeGeometry(32 + Math.random() * 26, h, 5), i % 3 === 0 ? matFar : mat);
      hill.position.set(Math.cos(a) * dist, h * 0.34 - 3, Math.sin(a) * dist);
      hill.rotation.y = Math.random() * Math.PI;
      far.add(hill);
    }

    // a line of cypress silhouettes
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 74 + Math.random() * 30;
      const h = 5 + Math.random() * 7;
      const tree = new T.Mesh(new T.ConeGeometry(1.2 + Math.random() * 0.6, h, 6), mat);
      tree.position.set(Math.cos(a) * dist, h / 2, Math.sin(a) * dist);
      far.add(tree);
    }
    far.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = false;
        o.receiveShadow = false;
      }
    });
    scene.add(far);
    return far;
  }

  /* ---------------- petals + fireflies ---------------- */
  function buildAir(scene) {
    // petals
    const petalCount = 220;
    const pGeo = new T.BufferGeometry();
    const pPos = new Float32Array(petalCount * 3);
    const pSpeed = new Float32Array(petalCount * 3);
    for (let i = 0; i < petalCount; i++) {
      pPos[i * 3] = (Math.random() - 0.5) * 110;
      pPos[i * 3 + 1] = Math.random() * 16;
      pPos[i * 3 + 2] = (Math.random() - 0.5) * 110;
      pSpeed[i * 3] = 0.25 + Math.random() * 0.5;
      pSpeed[i * 3 + 1] = 0.18 + Math.random() * 0.4;
      pSpeed[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
    pGeo.setAttribute('position', new T.BufferAttribute(pPos, 3));
    const petalMat = new T.PointsMaterial({
      size: 0.13,
      map: SD.tex.petal(),
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
      color: '#f7c8d4',
      sizeAttenuation: true
    });
    const petals = new T.Points(pGeo, petalMat);
    petals.frustumCulled = false;
    scene.add(petals);

    // fireflies
    const flyCount = 90;
    const fGeo = new T.BufferGeometry();
    const fPos = new Float32Array(flyCount * 3);
    const fPhase = new Float32Array(flyCount);
    for (let i = 0; i < flyCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 40;
      fPos[i * 3] = Math.cos(a) * r;
      fPos[i * 3 + 1] = 0.6 + Math.random() * 4.5;
      fPos[i * 3 + 2] = Math.sin(a) * r;
      fPhase[i] = Math.random() * Math.PI * 2;
    }
    fGeo.setAttribute('position', new T.BufferAttribute(fPos, 3));
    const flyMat = new T.PointsMaterial({
      size: 0.34,
      map: SD.tex.glow(),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      color: '#ffc98a',
      opacity: 0.75
    });
    const flies = new T.Points(fGeo, flyMat);
    flies.frustumCulled = false;
    scene.add(flies);

    return { petals, pPos, pSpeed, flies, fPos, fPhase, petalCount, flyCount };
  }

  /* ============================================================
     build
     ============================================================ */
  SD.buildWorld = function (scene, renderer) {
    const obstacles = [];
    const sunDir = new T.Vector3(-0.52, 0.3, -0.8).normalize();

    scene.fog = new T.FogExp2('#825a60', 0.0105);

    const sky = buildSky(scene, sunDir);

    /* lights — one warm key, one cool rim, very little fill */
    const hemi = new T.HemisphereLight('#d8a79a', '#262436', 0.32);
    scene.add(hemi);

    const sun = new T.DirectionalLight('#ffc99a', 1.28);
    sun.position.copy(sunDir).multiplyScalar(60);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    cam.near = 1;
    cam.far = 170;
    cam.left = -38;
    cam.right = 38;
    cam.top = 38;
    cam.bottom = -38;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    scene.add(sun);
    scene.add(sun.target);

    const rim = new T.DirectionalLight('#9db6d8', 0.72);
    rim.position.set(34, 18, 40);
    scene.add(rim);

    /* a low, warm bounce so props keep a little shape in shadow */
    const bounce = new T.PointLight('#ff9d6e', 3.4, 18, 2);
    bounce.position.set(0, 6, 12);
    scene.add(bounce);

    /* ground */
    const tex = groundTexture();
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(26, 26);
    tex.anisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
    const groundMat = new T.MeshStandardMaterial({ map: tex, roughness: 0.97, metalness: 0.02, color: '#ffffff' });
    const ground = new T.Mesh(new T.CircleGeometry(150, 90), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    buildMarkings(scene);
    buildGardenBeds(scene);
    buildGroundDetail(scene);
    buildDistance(scene);
    buildStringLights(scene, obstacles);

    /* hedge wall: three stacked rows of topiary blobs, not boxes */
    const hedgeGeo = new T.SphereGeometry(1.15, 10, 8);
    const hedgeMat = SD.mat('#232419', { rough: 0.98, metal: 0 });
    const blockCount = 132;
    const slots = [];
    for (let i = 0; i < blockCount; i++) {
      const a = (i / blockCount) * Math.PI * 2;
      // leave four gates
      const gate = Math.min(
        Math.abs(a - 0.6), Math.abs(a - 2.2), Math.abs(a - 3.9), Math.abs(a - 5.4)
      );
      if (gate < 0.11) continue;
      slots.push(a);
    }
    const perSlot = 3;
    const hedges = new T.InstancedMesh(hedgeGeo, hedgeMat, slots.length * perSlot);
    const m = new T.Matrix4();
    const q = new T.Quaternion();
    const s = new T.Vector3();
    const p = new T.Vector3();
    let hi = 0;
    slots.forEach((a) => {
      for (let layer = 0; layer < perSlot; layer++) {
        const aa = a + (Math.random() - 0.5) * 0.1;
        const wobble = (Math.random() - 0.5) * 0.85;
        const y = 0.55 + layer * 0.66 + Math.random() * 0.12;
        const rr = 2.55 + wobble;
        p.set(Math.cos(aa) * (WALL_R + wobble), y, Math.sin(aa) * (WALL_R + wobble));
        q.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.random() * 6);
        const sc = (1.15 - layer * 0.14) * (0.9 + Math.random() * 0.3);
        s.set(sc * 1.25, sc * 0.95, sc * 1.05);
        m.compose(p, q, s);
        hedges.setMatrixAt(hi++, m);
      }
    });
    hedges.count = hi;
    hedges.castShadow = true;
    hedges.receiveShadow = true;
    scene.add(hedges);

    // rose hips dotted along the hedge wall
    const bushGeo = SD.geo('bushSphere', () => new T.SphereGeometry(0.5, 8, 6));
    const bushMat = SD.mat('#3b3326', { rough: 1 });
    const bushes = new T.InstancedMesh(bushGeo, bushMat, 130);
    const roseMat = SD.mat(SD.C.rose, { rough: 0.65, emissive: '#320b16', emissiveIntensity: 0.4 });
    const roses = new T.InstancedMesh(new T.SphereGeometry(0.1, 6, 5), roseMat, 420);
    let ri = 0;
    for (let i = 0; i < 130; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = WALL_R - 2.2 + Math.random() * 5;
      const sc = 0.6 + Math.random() * 0.9;
      p.set(Math.cos(a) * r, 0.3 * sc, Math.sin(a) * r);
      q.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.random() * 6);
      s.set(sc, sc * (0.7 + Math.random() * 0.4), sc);
      m.compose(p, q, s);
      bushes.setMatrixAt(i, m);
      const blooms = 2 + Math.floor(Math.random() * 3);
      for (let b = 0; b < blooms && ri < 420; b++) {
        const ba = Math.random() * Math.PI * 2;
        const br = Math.random() * 0.42 * sc;
        p.set(Math.cos(a) * r + Math.cos(ba) * br, 0.3 * sc + 0.12 + Math.random() * 0.4 * sc, Math.sin(a) * r + Math.sin(ba) * br);
        s.setScalar(0.8 + Math.random() * 0.8);
        m.compose(p, q, s);
        roses.setMatrixAt(ri++, m);
      }
    }
    roses.count = ri;
    bushes.castShadow = true;
    scene.add(bushes, roses);

    /* inner cover props */
    function place(obj, x, z, r, rot) {
      obj.position.set(x, 0, z);
      if (rot) obj.rotation.y = rot;
      scene.add(obj);
      obstacles.push({ x, z, r });
      return obj;
    }

    // four giant teacups
    place(SD.props.teacup('#efe0cb'), -17, 13, 1.75, 0.4);
    place(SD.props.teacup('#e9c9c4'), 18, 12, 1.75, -0.7);
    place(SD.props.teacup('#efe0cb'), -19, -15, 1.75, 1.1);
    place(SD.props.teacup('#e9c9c4'), 16, -17, 1.75, 2.3);

    // macarons
    place(SD.props.macaron(), 6, 22, 0.95, 0.2);
    place(SD.props.macaron(), -9, -24, 0.95, 0.9);
    place(SD.props.macaron(), 25, -2, 0.95, 0.5);

    // urns
    place(SD.props.urn(), -7, 26, 0.75, 0.3);
    place(SD.props.urn(), 26, 20, 0.75, 1.2);
    place(SD.props.urn(), -27, -2, 0.75, 2.1);

    // cake stands
    place(SD.props.cakeStand(), 0, -10, 0.62, 0);
    place(SD.props.cakeStand(), -24, 22, 0.62, 0.8);

    // croquet hoops
    for (const [x, z, rot] of [[11, -22, 0.6], [-13, -8, 1.9], [21, 26, -0.4], [-26, 10, 2.6]]) {
      const hoop = SD.props.croquet();
      hoop.position.set(x, 0, z);
      hoop.rotation.y = rot;
      scene.add(hoop);
      obstacles.push({ x, z, r: 0.25 });
    }

    // arch entrance
    const arch = place(SD.props.arch(), 0, -38, 1.2, 0);
    obstacles.push({ x: -2.2, z: -38, r: 0.5 }, { x: 2.2, z: -38, r: 0.5 });

    // lanterns
    for (const [x, z] of [[-34, 26], [34, 26], [-34, -24], [34, -24], [12, 34], [-12, 34], [0, 31]]) {
      place(SD.props.lantern(), x, z, 0.35, Math.random() * 3);
    }

    // inner rose clusters (low cover you can drive past)
    for (const [x, z] of [[-14, 22], [24, 9], [-4, -18], [26, -12], [-24, -26], [8, 36], [-30, 12]]) {
      const bush = SD.props.roseBush();
      bush.scale.setScalar(1.1 + Math.random() * 0.4);
      place(bush, x, z, 0.7, Math.random() * 6);
    }

    /* air */
    const air = buildAir(scene);

    /* ---- update ---- */
    const clock = { t: 0 };
    function update(dt) {
      clock.t += dt;

      // petals drift down and wrap
      const pos = air.petals.geometry.attributes.position.array;
      for (let i = 0; i < air.petalCount; i++) {
        const i3 = i * 3;
        pos[i3] += Math.sin(clock.t * 0.6 + i) * 0.006 + air.pSpeed[i3] * dt * 0.5;
        pos[i3 + 1] -= air.pSpeed[i3 + 1] * dt;
        pos[i3 + 2] += air.pSpeed[i3 + 2] * dt * 0.6;
        if (pos[i3 + 1] < 0.1) {
          pos[i3 + 1] = 14 + Math.random() * 6;
          pos[i3] = (Math.random() - 0.5) * 110;
          pos[i3 + 2] = (Math.random() - 0.5) * 110;
        }
      }
      air.petals.geometry.attributes.position.needsUpdate = true;

      // fireflies
      const fp = air.flies.geometry.attributes.position.array;
      for (let i = 0; i < air.flyCount; i++) {
        const i3 = i * 3;
        const ph = air.fPhase[i];
        fp[i3] += Math.sin(clock.t * 0.7 + ph) * dt * 0.5;
        fp[i3 + 1] += Math.sin(clock.t * 0.9 + ph * 1.7) * dt * 0.35;
        fp[i3 + 2] += Math.cos(clock.t * 0.6 + ph * 1.3) * dt * 0.5;
      }
      air.flies.geometry.attributes.position.needsUpdate = true;
      air.flies.material.opacity = 0.55 + Math.sin(clock.t * 1.7) * 0.12;

      // sun target stays near origin so shadows stay crisp
      sun.target.position.set(0, 0, 0);
    }

    return {
      obstacles,
      sun,
      sunDir,
      update,
      arch,
      sky: sky.sky,
      uniforms: sky.uniforms
    };
  };
})();
