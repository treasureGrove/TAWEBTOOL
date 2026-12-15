/* ============================================================
   game.js — 小笨狗 · 铁履玫瑰
   ============================================================ */
(function () {
  'use strict';

  const T = THREE;
  const SD = window.SD;
  const $ = (id) => document.getElementById(id);

  // three r149 ships with legacy colour management: hex values would be read as
  // linear and every surface comes out a pastel wash. Opt into proper sRGB.
  if (T && T.ColorManagement) {
    if ('legacyMode' in T.ColorManagement) T.ColorManagement.legacyMode = false;
    else T.ColorManagement.enabled = true;
  }

  if (!T || !SD) {
    document.body.innerHTML =
      '<p style="padding:40px;font:16px/1.7 Georgia,serif;color:#f6e9d8;background:#1b0d12">' +
      'three.js 没有加载成功，检查 vendor/three.min.js 是否还在。</p>';
    return;
  }

  /* ------------------------------------------------------------
     renderer / scene
     ------------------------------------------------------------ */
  const canvas = $('stage');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    document.body.innerHTML =
      '<p style="padding:40px;font:16px/1.7 Georgia,serif;color:#f6e9d8;background:#1b0d12">' +
      '这个浏览器没有可用的 WebGL。试试 Chrome / Edge 的最新版本。</p>';
    return;
  }

  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  if ('outputColorSpace' in renderer && T.SRGBColorSpace) renderer.outputColorSpace = T.SRGBColorSpace;
  else if ('outputEncoding' in renderer && T.sRGBEncoding) renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 700);
  camera.position.set(0, 7, -12);

  const world = SD.buildWorld(scene, renderer);
  const ARENA = SD.WORLD.arena;

  // title-screen hero light: a warm key from the camera side, faded out on start
  const heroLight = new T.PointLight('#ffd0a0', 0, 34, 2);
  heroLight.position.set(4.5, 7.5, 9);
  scene.add(heroLight);

  /* ------------------------------------------------------------
     helpers
     ------------------------------------------------------------ */
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
  const rand = (a, b) => a + Math.random() * (b - a);
  const angleLerp = (a, b, k) => {
    let d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * k;
  };

  const V3 = () => new T.Vector3();
  const tmpV = V3();
  const tmpV2 = V3();
  const tmpQ = new T.Quaternion();
  const UP = new T.Vector3(0, 1, 0);

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PARAMS = new URLSearchParams(location.search);
  const DEBUG_VIEW = PARAMS.get('view');
  const GOD_MODE = PARAMS.get('god') === '1';
  const AUTOPILOT = PARAMS.get('demo') === '1';
  const isTouch = (window.matchMedia('(hover:none) and (pointer:coarse)').matches || PARAMS.get('touch') === '1') && !AUTOPILOT;
  if (isTouch) document.body.classList.add('is-touch');

  /* ------------------------------------------------------------
     player tank
     ------------------------------------------------------------ */
  const tank = SD.buildTank();
  tank.position.set(0, 0, 6);
  scene.add(tank);

  const girl = SD.buildGirl();
  girl.scale.setScalar(1.05);
  girl.position.y = 0.02;
  tank.userData.hatch.add(girl);

  // a soft lantern over the commander so she reads against the dark turret
  const charLight = new T.PointLight('#ffd2ac', 1.8, 6.5, 2);
  charLight.position.set(0, 2.5, 0.9);
  tank.add(charLight);

  const player = {
    pos: tank.position,
    yaw: 0,
    speed: 0,
    throttle: 0,
    steer: 0,
    hp: 100,
    maxHp: 100,
    reload: 0,
    reloadTime: 0.62,
    alive: true,
    wheelSpin: 0
  };

  /* ------------------------------------------------------------
     audio (procedural, no files)
     ------------------------------------------------------------ */
  const Sound = {
    ctx: null,
    master: null,
    engineGain: null,
    engineOsc: [],
    engineFilter: null,
    engineT: 0,
    enabled: localStorage.getItem('sillydog.sound') !== 'off',
    ready: false,

    init() {
      if (this.ready) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.enabled ? 0.55 : 0;
        this.master.connect(this.ctx.destination);
        this.ready = true;
      } catch (err) {
        this.ready = false;
      }
    },
    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
    setEnabled(on) {
      this.enabled = on;
      localStorage.setItem('sillydog.sound', on ? 'on' : 'off');
      if (this.master) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
    },
    noiseBuffer(dur) {
      const n = Math.floor(this.ctx.sampleRate * dur);
      const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      return buf;
    },
    startEngine() {
      if (!this.ready || this.engineOsc.length) return;
      const ctx = this.ctx;
      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 240;
      this.engineFilter.Q.value = 6;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);

      const a = ctx.createOscillator();
      a.type = 'sawtooth';
      a.frequency.value = 42;
      const b = ctx.createOscillator();
      b.type = 'square';
      b.frequency.value = 21;
      const bg = ctx.createGain();
      bg.gain.value = 0.35;
      a.connect(this.engineFilter);
      b.connect(bg);
      bg.connect(this.engineFilter);
      a.start();
      b.start();
      this.engineOsc = [a, b];
      this.engineGain.gain.setTargetAtTime(0.055, ctx.currentTime, 0.4);
    },
    engine(speed) {
      if (!this.ready || !this.engineOsc.length) return;
      const t = this.ctx.currentTime;
      const s = Math.min(1, Math.abs(speed) / 9);
      this.engineOsc[0].frequency.setTargetAtTime(38 + s * 46, t, 0.15);
      this.engineOsc[1].frequency.setTargetAtTime(19 + s * 23, t, 0.15);
      this.engineFilter.frequency.setTargetAtTime(200 + s * 520, t, 0.2);
    },
    stopEngine() {
      if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    },
    blip(freq, dur, type, gain, slideTo) {
      if (!this.ready || !this.enabled) return;
      const ctx = this.ctx;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(gain || 0.2, ctx.currentTime + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      o.connect(g);
      g.connect(this.master);
      o.start();
      o.stop(ctx.currentTime + dur + 0.02);
    },
    noise(dur, gain, filterFrom, filterTo, type) {
      if (!this.ready || !this.enabled) return;
      const ctx = this.ctx;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer(dur);
      const f = ctx.createBiquadFilter();
      f.type = type || 'lowpass';
      f.frequency.setValueAtTime(filterFrom, ctx.currentTime);
      f.frequency.exponentialRampToValueAtTime(filterTo, ctx.currentTime + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start();
    },
    cannon() {
      this.noise(0.34, 0.5, 1800, 180);
      this.blip(120, 0.24, 'sine', 0.28, 42);
    },
    enemyGun() {
      this.noise(0.18, 0.16, 1200, 300);
      this.blip(220, 0.14, 'triangle', 0.08, 120);
    },
    hit() {
      this.blip(880, 0.07, 'square', 0.06, 1320);
    },
    hurt() {
      this.noise(0.25, 0.34, 500, 90);
      this.blip(96, 0.3, 'sawtooth', 0.12, 60);
    },
    boom() {
      this.noise(0.85, 0.55, 900, 60);
      this.blip(70, 0.5, 'sine', 0.3, 32);
    },
    pick() {
      this.blip(660, 0.1, 'sine', 0.1);
      setTimeout(() => this.blip(990, 0.14, 'sine', 0.09), 90);
    },
    ui() {
      this.blip(420, 0.06, 'triangle', 0.05, 620);
    }
  };

  /* ------------------------------------------------------------
     particles / fx pools
     ------------------------------------------------------------ */
  const FX = {
    sparks: null,
    sparkPos: null,
    sparkCol: null,
    sparkData: [],
    sparkCursor: 0,
    puffs: [],
    rings: [],
    flashLight: null,
    muzzleSprite: null,
    maxSparks: 460
  };

  function initFX() {
    const N = FX.maxSparks;
    const geo = new T.BufferGeometry();
    FX.sparkPos = new Float32Array(N * 3);
    FX.sparkCol = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      FX.sparkPos[i * 3 + 1] = -999;
      FX.sparkData.push({ vx: 0, vy: 0, vz: 0, life: 0, max: 1, drag: 2, gravity: -6, r: 1, g: 1, b: 1 });
    }
    geo.setAttribute('position', new T.BufferAttribute(FX.sparkPos, 3));
    geo.setAttribute('color', new T.BufferAttribute(FX.sparkCol, 3));
    const mat = new T.PointsMaterial({
      size: 0.15,
      map: SD.tex.glow(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      sizeAttenuation: true
    });
    FX.sparks = new T.Points(geo, mat);
    FX.sparks.frustumCulled = false;
    scene.add(FX.sparks);

    for (let i = 0; i < 28; i++) {
      const s = new T.Sprite(
        new T.SpriteMaterial({
          map: SD.tex.smoke(),
          transparent: true,
          depthWrite: false,
          opacity: 0,
          color: '#e3c3a9'
        })
      );
      s.visible = false;
      scene.add(s);
      FX.puffs.push({ sprite: s, life: 0, max: 1, grow: 1, rise: 0.7, spin: 0 });
    }

    for (let i = 0; i < 6; i++) {
      const m = new T.Mesh(
        new T.RingGeometry(0.86, 1, 40),
        new T.MeshBasicMaterial({
          color: '#ffcf9e',
          transparent: true,
          opacity: 0,
          side: T.DoubleSide,
          depthWrite: false,
          blending: T.AdditiveBlending
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      FX.rings.push({ mesh: m, life: 0, max: 0.55, from: 0.6, to: 7 });
    }

    FX.flashLight = new T.PointLight('#ffb070', 0, 24, 2);
    scene.add(FX.flashLight);

    FX.muzzleSprite = new T.Sprite(
      new T.SpriteMaterial({
        map: SD.tex.glow(),
        color: '#ffd2a0',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: T.AdditiveBlending
      })
    );
    FX.muzzleSprite.visible = false;
    scene.add(FX.muzzleSprite);
  }

  function spark(pos, count, opts) {
    const o = opts || {};
    const color = new T.Color(o.color || '#ffcf9e');
    for (let i = 0; i < count; i++) {
      const idx = FX.sparkCursor;
      FX.sparkCursor = (FX.sparkCursor + 1) % FX.maxSparks;
      const d = FX.sparkData[idx];
      const sp = (o.speed || 6) * (0.35 + Math.random() * 0.9);
      const a = Math.random() * TAU;
      const b = Math.acos(rand(-0.35, 1));
      d.vx = Math.sin(b) * Math.cos(a) * sp;
      d.vy = Math.cos(b) * sp * (o.up === false ? 0.4 : 1);
      d.vz = Math.sin(b) * Math.sin(a) * sp;
      d.max = d.life = (o.life || 0.5) * (0.6 + Math.random() * 0.8);
      d.drag = o.drag === undefined ? 2.4 : o.drag;
      d.gravity = o.gravity === undefined ? -9 : o.gravity;
      d.r = color.r;
      d.g = color.g;
      d.b = color.b;
      const i3 = idx * 3;
      FX.sparkPos[i3] = pos.x + rand(-0.08, 0.08);
      FX.sparkPos[i3 + 1] = pos.y + rand(-0.08, 0.08);
      FX.sparkPos[i3 + 2] = pos.z + rand(-0.08, 0.08);
      FX.sparkCol[i3] = color.r;
      FX.sparkCol[i3 + 1] = color.g;
      FX.sparkCol[i3 + 2] = color.b;
    }
  }

  function puff(pos, opts) {
    const o = opts || {};
    const slot = FX.puffs.find((p) => p.life <= 0);
    if (!slot) return;
    slot.sprite.visible = true;
    slot.sprite.position.copy(pos);
    slot.sprite.material.color.set(o.color || '#e3c3a9');
    slot.sprite.material.opacity = o.opacity === undefined ? 0.5 : o.opacity;
    slot.sprite.scale.setScalar(o.size || 0.8);
    slot.max = slot.life = o.life || 1.1;
    slot.grow = o.grow === undefined ? 3.2 : o.grow;
    slot.rise = o.rise === undefined ? 0.9 : o.rise;
    slot.size0 = o.size || 0.8;
    slot.rot = Math.random() * TAU;
  }

  function ring(pos, opts) {
    const o = opts || {};
    const slot = FX.rings.find((r) => r.life <= 0);
    if (!slot) return;
    slot.mesh.visible = true;
    slot.mesh.position.copy(pos);
    slot.mesh.position.y = Math.max(0.05, pos.y);
    slot.mesh.material.color.set(o.color || '#ffcf9e');
    slot.mesh.material.opacity = 0.85;
    slot.max = slot.life = o.life || 0.55;
    slot.from = o.from === undefined ? 0.6 : o.from;
    slot.to = o.to === undefined ? 7 : o.to;
    slot.mesh.scale.setScalar(slot.from);
  }

  function flash(pos, intensity, color) {
    FX.flashLight.position.copy(pos);
    FX.flashLight.color.set(color || '#ffb070');
    FX.flashLight.intensity = intensity;
  }

  function updateFX(dt) {
    for (let i = 0; i < FX.maxSparks; i++) {
      const d = FX.sparkData[i];
      if (d.life <= 0) continue;
      d.life -= dt;
      const i3 = i * 3;
      if (d.life <= 0) {
        FX.sparkPos[i3 + 1] = -999;
        continue;
      }
      const dragF = Math.exp(-d.drag * dt);
      d.vx *= dragF;
      d.vz *= dragF;
      d.vy = d.vy * dragF + d.gravity * dt;
      FX.sparkPos[i3] += d.vx * dt;
      FX.sparkPos[i3 + 1] += d.vy * dt;
      FX.sparkPos[i3 + 2] += d.vz * dt;
      const k = d.life / d.max;
      FX.sparkCol[i3] = d.r * k;
      FX.sparkCol[i3 + 1] = d.g * k;
      FX.sparkCol[i3 + 2] = d.b * k;
    }
    FX.sparks.geometry.attributes.position.needsUpdate = true;
    FX.sparks.geometry.attributes.color.needsUpdate = true;

    for (const p of FX.puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.sprite.visible = false;
        p.sprite.material.opacity = 0;
        continue;
      }
      const k = 1 - p.life / p.max;
      p.sprite.position.y += p.rise * dt;
      p.sprite.scale.setScalar(p.size0 + p.grow * k);
      p.sprite.material.opacity = (1 - k) * (1 - k) * 0.55;
      p.sprite.material.rotation = p.rot + k * 0.6;
    }

    for (const r of FX.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      if (r.life <= 0) {
        r.mesh.visible = false;
        continue;
      }
      const k = 1 - r.life / r.max;
      r.mesh.scale.setScalar(r.from + (r.to - r.from) * k);
      r.mesh.material.opacity = (1 - k) * 0.8;
    }

    FX.flashLight.intensity *= Math.exp(-14 * dt);
    if (FX.muzzleSprite.visible) {
      FX.muzzleSprite.material.opacity *= Math.exp(-16 * dt);
      if (FX.muzzleSprite.material.opacity < 0.02) FX.muzzleSprite.visible = false;
    }
  }

  function explosion(pos, scale) {
    const s = scale || 1;
    spark(pos, Math.round(26 * s), { color: '#ffd9a3', speed: 13 * s, life: 0.8, gravity: -10, drag: 1.6 });
    spark(pos, Math.round(12 * s), { color: '#ff9b7a', speed: 8 * s, life: 1.1, gravity: -4, drag: 1.2 });
    for (let i = 0; i < 4; i++) {
      puff(
        tmpV.copy(pos).add(tmpV2.set(rand(-0.5, 0.5), rand(0, 0.8), rand(-0.5, 0.5))),
        { size: 1.1 * s, grow: 4 * s, life: 1.4, opacity: 0.5, color: '#5b3b38' }
      );
    }
    puff(pos, { size: 0.9 * s, grow: 3, life: 0.9, opacity: 0.35, color: '#e0b391' });
    ring(pos, { from: 0.5 * s, to: 8 * s, life: 0.6, color: '#ffc48d' });
    flash(pos, 26 * s, '#ff9a5c');
  }

  /* ------------------------------------------------------------
     shells
     ------------------------------------------------------------ */
  const shells = [];
  const shellGeo = new T.SphereGeometry(0.09, 8, 6);

  function spawnShell(origin, dir, owner, dmg, speed, color) {
    const mat = new T.MeshStandardMaterial({
      color: color,
      emissive: new T.Color(color),
      emissiveIntensity: 2.4,
      roughness: 0.4,
      metalness: 0.2
    });
    const m = new T.Mesh(shellGeo, mat);
    m.position.copy(origin);
    scene.add(m);

    const glow = new T.Sprite(
      new T.SpriteMaterial({
        map: SD.tex.glow(),
        color: color,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: T.AdditiveBlending
      })
    );
    glow.scale.setScalar(0.9);
    m.add(glow);

    shells.push({
      mesh: m,
      vel: dir.clone().multiplyScalar(speed),
      owner,
      dmg,
      life: 3.2,
      radius: owner === 'player' ? 0.18 : 0.26,
      trailT: 0
    });
  }

  function updateShells(dt) {
    for (let i = shells.length - 1; i >= 0; i--) {
      const s = shells[i];
      s.life -= dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.rotation.x += dt * 8;

      // trail
      s.trailT -= dt;
      if (s.trailT <= 0) {
        s.trailT = 0.028;
        spark(s.mesh.position, 1, {
          color: s.owner === 'player' ? '#ffd0a0' : '#ffa6b6',
          speed: 0.8,
          life: 0.28,
          gravity: 0,
          up: false
        });
      }

      let dead = s.life <= 0 || s.mesh.position.length() > 130;

      // arena floor / wall
      if (!dead && s.mesh.position.length() > ARENA + 1.2) {
        spark(s.mesh.position, 6, { color: '#ffd0a0', speed: 6, life: 0.4 });
        dead = true;
      }

      // cover props
      if (!dead) {
        for (const o of world.obstacles) {
          if (o.r < 0.6) continue;
          const dx = s.mesh.position.x - o.x;
          const dz = s.mesh.position.z - o.z;
          if (dx * dx + dz * dz < o.r * o.r * 0.9) {
            spark(s.mesh.position, 8, { color: '#e9c4a4', speed: 5, life: 0.4 });
            dead = true;
            break;
          }
        }
      }

      // targets
      if (!dead && s.owner === 'player') {
        for (const e of enemies) {
          if (!e.alive) continue;
          const dx = s.mesh.position.x - e.pos.x;
          const dz = s.mesh.position.z - e.pos.z;
          const dy = s.mesh.position.y - (e.pos.y + 0.95);
          if (dx * dx + dz * dz + dy * dy < (e.radius + 0.35) * (e.radius + 0.35)) {
            hitEnemy(e, s.dmg, s.mesh.position);
            dead = true;
            break;
          }
        }
      } else if (!dead) {
        const dx = s.mesh.position.x - player.pos.x;
        const dz = s.mesh.position.z - player.pos.z;
        const dy = s.mesh.position.y - 1.1;
        if (dx * dx + dz * dz + dy * dy < 2.6) {
          damagePlayer(s.dmg, s.mesh.position);
          spark(s.mesh.position, 12, { color: '#ffb4a0', speed: 7, life: 0.45 });
          dead = true;
        }
      }

      if (dead) {
        scene.remove(s.mesh);
        s.mesh.material.dispose();
        if (s.mesh.children[0] && s.mesh.children[0].material) s.mesh.children[0].material.dispose();
        shells.splice(i, 1);
      }
    }
  }

  /* ------------------------------------------------------------
     player actions
     ------------------------------------------------------------ */
  let camShake = 0;

  function muzzleWorld(out) {
    tank.userData.muzzle.getWorldPosition(out);
    return out;
  }

  function fire() {
    if (!player.alive || player.reload > 0) return;
    player.reload = player.reloadTime;
    run.shots++;

    tank.userData.turret.getWorldQuaternion(tmpQ);
    const dir = tmpV.set(0, 0, 1).applyQuaternion(tmpQ).normalize();
    dir.x += rand(-0.012, 0.012);
    dir.y += rand(-0.008, 0.004);
    dir.z += rand(-0.012, 0.012);
    dir.normalize();

    const origin = muzzleWorld(tmpV2);

    spawnShell(origin, dir, 'player', 36, 82, '#ffd3a2');

    // recoil
    tank.userData.barrel.position.z = -0.22;

    // muzzle flash
    FX.muzzleSprite.visible = true;
    FX.muzzleSprite.material.opacity = 0.95;
    FX.muzzleSprite.position.copy(origin).addScaledVector(dir, 0.35);
    FX.muzzleSprite.scale.setScalar(rand(1.6, 2.3));
    flash(origin, 9, '#ffb570');
    spark(origin, 9, { color: '#ffd8a8', speed: 7, life: 0.3, gravity: -4 });

    camShake = Math.min(0.5, camShake + 0.16);
    Sound.cannon();
    reticle.classList.add('is-fired');
    setTimeout(() => reticle.classList.remove('is-fired'), 130);
  }

  function damagePlayer(amount, from) {
    if (!player.alive) return;
    if (GOD_MODE) {
      if (from) spark(from, 6, { color: '#ffd0a0', speed: 5, life: 0.3 });
      return;
    }
    player.hp = Math.max(0, player.hp - amount);
    camShake = Math.min(0.9, camShake + 0.45);
    document.getElementById('vignette').classList.add('is-hit');
    setTimeout(() => document.getElementById('vignette').classList.remove('is-hit'), 380);
    Sound.hurt();
    if (from) {
      spark(from, 8, { color: '#ff8a7a', speed: 6, life: 0.4 });
    }
    setMood(pickMood('hurt'), 2600);
    if (player.hp <= 0) die();
  }

  /* ------------------------------------------------------------
     enemies
     ------------------------------------------------------------ */
  const enemyDefs = {
    grunt: { hp: 46, speed: 3.1, range: 13, fireCd: 2.8, dmg: 9, radius: 1.1, score: 100, variant: 'grunt', name: '锡兵' },
    scout: { hp: 26, speed: 6.4, range: 6, fireCd: 3.4, dmg: 6, radius: 0.85, score: 150, variant: 'scout', name: '发条兵' },
    boss: { hp: 360, speed: 2.3, range: 16, fireCd: 2.1, dmg: 13, radius: 1.85, score: 900, variant: 'boss', name: '锡兵上校' }
  };

  const enemies = [];
  const spawnFxT = { t: 0 };

  function spawnEnemy(kind) {
    const def = enemyDefs[kind];
    const mesh = SD.buildEnemy(def.variant);

    // each tin soldier needs its own materials, otherwise a hit flash on one
    // of them lights up every other model that shares the cached material
    const clones = new Map();
    mesh.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      if (!clones.has(o.material)) clones.set(o.material, o.material.clone());
      o.material = clones.get(o.material);
    });
    const a = Math.random() * TAU;
    const r = ARENA - rand(2, 7);
    let x = Math.cos(a) * r;
    let z = Math.sin(a) * r;
    // keep spawn a bit away from the player
    const dx = x - player.pos.x;
    const dz = z - player.pos.z;
    if (dx * dx + dz * dz < 220) {
      x = -x;
      z = -z;
    }
    mesh.position.set(x, 0, z);
    mesh.rotation.y = Math.atan2(player.pos.x - x, player.pos.z - z);
    scene.add(mesh);

    const e = {
      def,
      kind,
      mesh,
      pos: mesh.position,
      hp: def.hp * (1 + Math.max(0, run.wave - 5) * 0.08),
      maxHp: def.hp,
      radius: def.radius,
      fireT: rand(1.2, 2.4),
      telegraph: 0,
      alive: true,
      yaw: mesh.rotation.y,
      seed: Math.random() * TAU,
      flashT: 0,
      eyeMat: mesh.userData.eye ? mesh.userData.eye.material : mesh.userData.eyeMat,
      key: mesh.userData.key,
      turret: mesh.userData.turret
    };
    enemies.push(e);

    // spawn dust
    for (let i = 0; i < 3; i++) {
      puff(tmpV.set(x, 0.2, z), { size: 0.6, grow: 2, life: 0.9, opacity: 0.35, color: '#d7b294' });
    }
    ring(tmpV.set(x, 0.05, z), { from: 0.4, to: 3.4, life: 0.5, color: '#ffb98d' });
    return e;
  }

  function enemyFire(e) {
    const target = tmpV.set(player.pos.x, 1.1, player.pos.z);
    const origin = tmpV2.copy(e.pos);
    origin.y = 1.05;
    const dir = target.clone().sub(origin).normalize();
    dir.x += rand(-0.03, 0.03);
    dir.z += rand(-0.03, 0.03);
    dir.normalize();
    origin.addScaledVector(dir, e.radius + 0.4);

    spawnShell(origin, dir, 'enemy', e.def.dmg, 27, '#ff9bb0');
    spark(origin, 5, { color: '#ffc0a8', speed: 5, life: 0.25 });
    e.eyeMat.emissiveIntensity = 3.6;
    Sound.enemyGun();
  }

  function hitEnemy(e, dmg, at) {
    if (!e.alive) return;
    e.hp -= dmg;
    run.hits++;
    run.combo = Math.min(9, run.combo + 1);
    run.comboT = 4.2;
    spark(at, 10, { color: '#ffd6a8', speed: 8, life: 0.4 });
    spark(at, 4, { color: '#ffffff', speed: 4, life: 0.2 });
    puff(at, { size: 0.35, grow: 1.6, life: 0.5, opacity: 0.3, color: '#f0cbb0' });
    hitmarker.classList.remove('is-on');
    void hitmarker.offsetWidth;
    hitmarker.classList.add('is-on');
    Sound.hit();
    setMood(pickMood('hit'), 1600);

    if (e.hp <= 0) killEnemy(e);
    else {
      e.flashT = 0.09;
      e.mesh.traverse((o) => {
        if (o.isMesh && o.material && o.material.emissive) o.material.emissiveIntensity = 2.2;
      });
    }
  }

  function killEnemy(e) {
    if (!e.alive) return;
    e.alive = false;
    const gain = Math.round(e.def.score * run.combo);
    run.score += gain;
    run.kills++;
    explosion(e.pos.clone().setY(0.9), e.kind === 'boss' ? 2.2 : 1);
    Sound.boom();
    camShake = Math.min(1.1, camShake + (e.kind === 'boss' ? 0.7 : 0.22));
    scene.remove(e.mesh);
    const idx = enemies.indexOf(e);
    if (idx >= 0) enemies.splice(idx, 1);

    const dropChance = e.kind === 'boss' ? 1 : 0.24;
    if (Math.random() < dropChance) spawnPickup(e.pos.clone());
    if (e.kind === 'boss') {
      spawnPickup(e.pos.clone().add(new T.Vector3(2, 0, 1)));
      setMood('上校倒了…发条还在响。', 3200);
    } else {
      setMood(pickMood('kill'), 1800);
    }
  }

  /* ------------------------------------------------------------
     pickups
     ------------------------------------------------------------ */
  const pickups = [];

  function spawnPickup(pos) {
    const g = new T.Group();
    const gold = SD.mat(SD.C.gold, { rough: 0.3, metal: 0.8 });
    const rose = SD.mat(SD.C.rose, { rough: 0.5, emissive: '#4a1020', emissiveIntensity: 0.6 });
    const ringMesh = new T.Mesh(new T.TorusGeometry(0.34, 0.05, 8, 20), gold);
    ringMesh.rotation.x = Math.PI / 2;
    g.add(ringMesh);
    for (let i = 0; i < 3; i++) {
      const p = new T.Mesh(new T.SphereGeometry(0.19, 12, 10), rose);
      p.position.set(Math.cos(i * 2.1) * 0.1, 0, Math.sin(i * 2.1) * 0.1);
      p.scale.set(1, 0.6, 1);
      g.add(p);
    }
    g.add(new T.Mesh(new T.SphereGeometry(0.07, 8, 6), SD.mat('#fff2e0', { emissive: '#ffd0a0', emissiveIntensity: 1.6 })));
    const halo = new T.Sprite(
      new T.SpriteMaterial({ map: SD.tex.glow(), color: '#ffc890', transparent: true, opacity: 0.7, depthWrite: false, blending: T.AdditiveBlending })
    );
    halo.scale.setScalar(1.9);
    g.add(halo);
    g.position.copy(pos);
    g.position.y = 1.1;
    scene.add(g);
    pickups.push({ mesh: g, t: 0, alive: true });
  }

  function updatePickups(dt) {
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.t += dt;
      p.mesh.rotation.y += dt * 1.6;
      p.mesh.position.y = 1.05 + Math.sin(p.t * 2.2) * 0.16;
      const dx = p.mesh.position.x - player.pos.x;
      const dz = p.mesh.position.z - player.pos.z;
      if (player.alive && dx * dx + dz * dz < 7.5) {
        player.hp = Math.min(player.maxHp, player.hp + 22);
        spark(p.mesh.position, 14, { color: '#ffe0b0', speed: 5, life: 0.6 });
        ring(p.mesh.position, { from: 0.3, to: 2.6, life: 0.5, color: '#ffd0a0' });
        Sound.pick();
        setMood('捡到一颗金玫瑰…装甲补好了。', 2600);
        scene.remove(p.mesh);
        pickups.splice(i, 1);
        continue;
      }
      if (p.t > 26) {
        scene.remove(p.mesh);
        pickups.splice(i, 1);
      }
    }
  }

  /* ------------------------------------------------------------
     waves
     ------------------------------------------------------------ */
  const waveTable = [
    { name: '锡兵线列', sub: '它们排着队，从玫瑰丛里开出来。', list: [['grunt', 3]] },
    { name: '发条巡逻', sub: '上满发条的那几个，跑得比炮弹还急。', list: [['grunt', 4], ['scout', 1]] },
    { name: '茶杯夹击', sub: '躲到茶杯后面去，别硬接。', list: [['grunt', 5], ['scout', 2]] },
    { name: '锡兵上校', sub: '戴羽毛帽的那位，亲自来了。', list: [['boss', 1], ['grunt', 2]] },
    { name: '玫瑰园之夜', sub: '锡兵没有尽头，玫瑰园只有你。', list: [['grunt', 6], ['scout', 3]] }
  ];

  const run = {
    wave: 0,
    queue: [],
    spawnT: 0,
    phase: 'idle',
    interT: 0,
    kills: 0,
    shots: 0,
    hits: 0,
    score: 0,
    combo: 1,
    comboT: 0,
    started: false
  };

  function wavePlan(n) {
    if (n <= waveTable.length) return waveTable[n - 1];
    const extra = n - waveTable.length;
    const list = [['grunt', 4 + extra], ['scout', 2 + Math.floor(extra * 0.7)]];
    if (n % 4 === 0) list.push(['boss', 1]);
    return { name: n % 4 === 0 ? '上校再临' : '锡兵不绝', sub: '它们从玫瑰的另一头又来了。', list };
  }

  function startWave(n) {
    run.wave = n;
    run.phase = 'spawning';
    run.spawnT = 0;
    run.queue = [];
    const plan = wavePlan(n);
    for (const [kind, count] of plan.list) {
      for (let i = 0; i < count; i++) run.queue.push(kind);
    }
    // shuffle grunts/scouts a bit so bosses do not always arrive first
    if (!run.queue.includes('boss')) {
      for (let i = run.queue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const t = run.queue[i];
        run.queue[i] = run.queue[j];
        run.queue[j] = t;
      }
    }
    waveNumEl.textContent = String(n).padStart(2, '0');
    waveNameEl.textContent = plan.name;
    showBanner(n, plan.name, plan.sub);
    setMood(n === 4 ? '那个…是上校吗？' : pickMood('wave'), 3400);
  }

  function updateWaves(dt) {
    if (run.phase === 'spawning') {
      run.spawnT -= dt;
      if (run.spawnT <= 0 && run.queue.length) {
        const kind = run.queue.shift();
        spawnEnemy(kind);
        run.spawnT = kind === 'boss' ? 1.4 : 0.75;
      }
      if (!run.queue.length) run.phase = 'fighting';
    } else if (run.phase === 'fighting') {
      if (!enemies.length) {
        run.phase = 'intermission';
        run.interT = 4.2;
        if (run.wave > 0) {
          setMood(run.wave >= 5 ? '还站着呢…汪呜。' : pickMood('clear'), 3200);
        }
      }
    } else if (run.phase === 'intermission') {
      run.interT -= dt;
      if (run.interT <= 0) startWave(run.wave + 1);
    }
  }

  /* ------------------------------------------------------------
     enemy update
     ------------------------------------------------------------ */
  function updateEnemies(dt, time) {
    for (const e of enemies) {
      if (!e.alive) continue;
      const def = e.def;
      const dx = player.pos.x - e.pos.x;
      const dz = player.pos.z - e.pos.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const toPlayer = Math.atan2(dx, dz);

      e.yaw = angleLerp(e.yaw, toPlayer, 1 - Math.exp(-2.4 * dt));
      e.mesh.rotation.y = e.yaw;

      // drive toward preferred range
      let move = 0;
      if (dist > def.range) move = 1;
      else if (dist < def.range * 0.55) move = -0.6;
      const strafe = Math.sin(time * 0.9 + e.seed) * 0.5;
      const speed = def.speed * (e.kind === 'scout' && dist < 9 ? 1.25 : 1);

      const fx = Math.sin(e.yaw);
      const fz = Math.cos(e.yaw);
      e.pos.x += (fx * move + fz * strafe * 0.45) * speed * dt;
      e.pos.z += (fz * move - fx * strafe * 0.45) * speed * dt;

      // turret tracks the player even while the hull turns
      if (e.turret) {
        const local = ((toPlayer - e.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
        e.turret.rotation.y = angleLerp(e.turret.rotation.y, local, 1 - Math.exp(-5 * dt));
      }

      // keep out of props and each other
      resolveCircle(e.pos, e.radius, 0.9);
      for (const o of enemies) {
        if (o === e) continue;
        const ox = e.pos.x - o.pos.x;
        const oz = e.pos.z - o.pos.z;
        const d2 = ox * ox + oz * oz;
        const min = e.radius + o.radius;
        if (d2 < min * min && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          const push = (min - d) * 0.5;
          e.pos.x += (ox / d) * push;
          e.pos.z += (oz / d) * push;
        }
      }

      // hull bob + track/key animation
      if (e.key) e.key.rotation.z += dt * (2 + Math.abs(move) * 3);
      e.mesh.position.y = Math.abs(Math.sin(time * 7 + e.seed)) * 0.03 * Math.max(0.2, Math.abs(move));

      // hit flash decay
      if (e.flashT > 0) {
        e.flashT -= dt;
        if (e.flashT <= 0) {
          e.mesh.traverse((o) => {
            if (o.isMesh && o.material && o.material.emissive) o.material.emissiveIntensity = 1;
          });
          if (e.eyeMat) e.eyeMat.emissiveIntensity = 2.2;
        }
      }

      // contact damage
      if (dist < e.radius + 1.5 && player.alive) {
        if (e.kind === 'scout' && e.ramT === undefined) e.ramT = 0;
        e.ramT = (e.ramT || 0) - dt;
        if (e.ramT <= 0) {
          damagePlayer(e.kind === 'scout' ? 7 : 5, e.pos);
          e.ramT = 1.15;
          spark(e.pos, 8, { color: '#ffc0a0', speed: 5, life: 0.4 });
        }
      }

      // shooting
      e.fireT -= dt;
      if (e.telegraph > 0) {
        e.telegraph -= dt;
        const k = 1 - Math.max(0, e.telegraph) / 0.45;
        if (e.eyeMat) e.eyeMat.emissiveIntensity = 2 + k * 6;
        if (e.telegraph <= 0 && dist < def.range + 12 && player.alive) enemyFire(e);
        continue;
      }
      if (e.fireT <= 0 && dist < def.range + 12 && player.alive) {
        e.telegraph = 0.45;
        e.fireT = def.fireCd * rand(0.85, 1.2);
        if (e.kind === 'boss') e.fireT *= 0.6;
      }
    }
  }

  /* ------------------------------------------------------------
     collision
     ------------------------------------------------------------ */
  function resolveCircle(pos, radius, scale) {
    for (const o of world.obstacles) {
      const dx = pos.x - o.x;
      const dz = pos.z - o.z;
      const min = o.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min && d2 > 0.0001) {
        const d = Math.sqrt(d2);
        const push = (min - d) * (scale || 1);
        pos.x += (dx / d) * push;
        pos.z += (dz / d) * push;
      }
    }
    const r = Math.hypot(pos.x, pos.z);
    const lim = ARENA - radius * 0.4;
    if (r > lim) {
      pos.x = (pos.x / r) * lim;
      pos.z = (pos.z / r) * lim;
    }
  }

  /* ------------------------------------------------------------
     input
     ------------------------------------------------------------ */
  const keys = Object.create(null);
  const input = { firing: false, aim: new T.Vector2(0, 0), hasAim: false, autoAim: isTouch };

  function bindInput() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      keys[e.code] = true;
      if (e.code === 'Escape' && run.started) togglePause();
      if (e.code === 'Space' && state === 'play') fire();
      if (e.code === 'KeyM') toggleSound();
    });
    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });
    window.addEventListener('blur', () => {
      input.firing = false;
      for (const k in keys) keys[k] = false;
      if (state === 'play') togglePause(true);
    });

    canvas.addEventListener('pointermove', (e) => {
      input.aim.x = (e.clientX / window.innerWidth) * 2 - 1;
      input.aim.y = -(e.clientY / window.innerHeight) * 2 + 1;
      input.hasAim = true;
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      Sound.init();
      Sound.resume();
      if (state === 'play') {
        input.firing = true;
        fire();
      }
    });
    window.addEventListener('pointerup', () => {
      input.firing = false;
    });

    // title / pause / over buttons
    $('startBtn').addEventListener('click', () => {
      Sound.init();
      Sound.resume();
      Sound.ui();
      startGame();
    });
    $('resumeBtn').addEventListener('click', () => {
      Sound.ui();
      togglePause();
    });
    $('quitBtn').addEventListener('click', () => {
      Sound.ui();
      toTitle();
    });
    $('againBtn').addEventListener('click', () => {
      Sound.ui();
      startGame();
    });
    $('homeBtn').addEventListener('click', () => {
      Sound.ui();
      toTitle();
    });
    $('soundBtn').addEventListener('click', toggleSound);

    // touch stick
    const stick = $('stick');
    const knob = $('stickKnob');
    let stickId = null;
    let stickCenter = { x: 0, y: 0 };

    function stickMove(e) {
      if (stickId !== e.pointerId) return;
      const dx = e.clientX - stickCenter.x;
      const dy = e.clientY - stickCenter.y;
      const max = 42;
      const len = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, len / max);
      const nx = (dx / len) * k;
      const ny = (dy / len) * k;
      knob.style.transform = `translate(${nx * max}px, ${ny * max}px)`;
      input.steerAxis = nx;
      input.throttleAxis = -ny;
    }

    stick.addEventListener('pointerdown', (e) => {
      stickId = e.pointerId;
      const r = stick.getBoundingClientRect();
      stickCenter = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      stick.setPointerCapture(e.pointerId);
      stickMove(e);
      Sound.init();
      Sound.resume();
    });
    stick.addEventListener('pointermove', stickMove);
    const stickEnd = (e) => {
      if (stickId !== e.pointerId) return;
      stickId = null;
      input.steerAxis = 0;
      input.throttleAxis = 0;
      knob.style.transform = 'translate(0,0)';
    };
    stick.addEventListener('pointerup', stickEnd);
    stick.addEventListener('pointercancel', stickEnd);

    const fireBtn = $('fireBtn');
    fireBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.firing = true;
      fire();
    });
    fireBtn.addEventListener('pointerup', () => {
      input.firing = false;
    });
    fireBtn.addEventListener('pointerleave', () => {
      input.firing = false;
    });
  }

  function toggleSound() {
    Sound.init();
    Sound.setEnabled(!Sound.enabled);
    $('soundBtn').textContent = Sound.enabled ? 'SOUND ON' : 'SOUND OFF';
  }

  /* ------------------------------------------------------------
     player update
     ------------------------------------------------------------ */
  function updatePlayer(dt, time) {
    if (!player.alive) return;

    let throttle = 0;
    let steer = 0;
    if (keys.KeyW || keys.ArrowUp) throttle += 1;
    if (keys.KeyS || keys.ArrowDown) throttle -= 0.7;
    if (keys.KeyA || keys.ArrowLeft) steer += 1;
    if (keys.KeyD || keys.ArrowRight) steer -= 1;
    if (isTouch) {
      throttle += input.throttleAxis || 0;
      steer += -(input.steerAxis || 0);
    }
    if (AUTOPILOT) {
      input.firing = true;
      input.autoAim = true;
      throttle = 0.75;
      steer = Math.sin(time * 0.37) * 0.55;
    }
    throttle = clamp(throttle, -1, 1);
    steer = clamp(steer, -1, 1);

    player.throttle = throttle;
    player.steer = steer;

    const targetSpeed = throttle * 9.2;
    const accel = throttle === 0 ? 4.2 : 3.4;
    player.speed = damp(player.speed, targetSpeed, accel, dt);

    const dirSign = player.speed >= -0.05 ? 1 : -1;
    player.yaw += steer * (1.35 + Math.min(1, Math.abs(player.speed) / 7) * 0.6) * dt * dirSign;

    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    player.pos.x += fx * player.speed * dt;
    player.pos.z += fz * player.speed * dt;

    resolveCircle(player.pos, 1.5, 1);

    tank.rotation.y = player.yaw;
    tank.position.y = 0;

    /* suspension, wheels, flag */
    const susp = tank.userData.chassis;
    const roll = -steer * 0.045 * Math.min(1, Math.abs(player.speed) / 6);
    const pitch = clamp((player.speed - tank.userData.lastSpeed || 0) * 0.01, -0.04, 0.04);
    susp.rotation.z = damp(susp.rotation.z, roll + Math.sin(time * 9) * 0.004 * Math.min(1, Math.abs(player.speed) / 3), 6, dt);
    susp.rotation.x = damp(susp.rotation.x, pitch, 4, dt);
    susp.position.y = Math.sin(time * 11) * 0.012 * Math.min(1, Math.abs(player.speed) / 4);

    player.wheelSpin -= (player.speed * dt) / 0.27;
    for (const w of tank.userData.wheels) w.rotation.x = player.wheelSpin;

    if (tank.userData.flag) {
      tank.userData.flag.rotation.y = 0.2 + Math.sin(time * 4.2) * 0.16 * (0.4 + Math.abs(player.speed) / 9);
      tank.userData.flag.rotation.x = Math.sin(time * 3.1) * 0.08;
    }

    tank.userData.barrel.position.z = damp(tank.userData.barrel.position.z, 0, 9, dt);

    /* turret aiming */
    let aimPoint;
    if (input.autoAim) {
      let nearest = null;
      let best = 1e9;
      for (const e of enemies) {
        const d = e.pos.distanceToSquared(player.pos);
        if (d < best) {
          best = d;
          nearest = e;
        }
      }
      aimPoint = nearest ? nearest.pos : tmpV.set(player.pos.x + fx * 20, 1, player.pos.z + fz * 20);
    } else if (input.hasAim) {
      raycaster.setFromCamera(input.aim, camera);
      const t = (1.15 - raycaster.ray.origin.y) / rayDirY(raycaster.ray.direction.y);
      aimPoint = tmpV.copy(raycaster.ray.origin).addScaledVector(raycaster.ray.direction, t);
    } else {
      aimPoint = tmpV.set(player.pos.x + fx * 20, 1, player.pos.z + fz * 20);
    }

    const wantYaw = Math.atan2(aimPoint.x - player.pos.x, aimPoint.z - player.pos.z) - player.yaw;
    const turret = tank.userData.turret;
    turret.rotation.y = angleLerp(turret.rotation.y, wantYaw, 1 - Math.exp(-11 * dt));

    player.reload = Math.max(0, player.reload - dt);
    if (input.firing && player.reload <= 0) fire();

    /* girl animation */
    animateGirl(dt, time);

    Sound.engineT -= dt;
    if (Sound.engineT <= 0) {
      Sound.engineT = 0.1;
      Sound.engine(player.speed);
    }
    tank.userData.lastSpeed = player.speed;

    // dust from tracks
    if (Math.abs(player.speed) > 3.5) {
      spawnFxT.t -= dt;
      if (spawnFxT.t <= 0) {
        spawnFxT.t = 0.085;
        const side = Math.random() > 0.5 ? 1 : -1;
        tmpV2.set(fx * -1.6 + fz * side * 1.05, 0.2, fz * -1.6 - fx * side * 1.05).add(player.pos);
        puff(tmpV2, { size: 0.35, grow: 2.6, life: 0.9, opacity: 0.24, color: '#d9b699' });
      }
    }
  }

  function rayDirY(y) {
    return Math.abs(y) < 0.02 ? (y < 0 ? -0.02 : 0.02) : y;
  }

  const girlBase = {};
  function animateGirl(dt, time) {
    const u = girl.userData;
    if (!girlBase.head) {
      girlBase.head = u.head.rotation.clone();
      girlBase.earL = u.ears[0].rotation.clone();
      girlBase.earR = u.ears[1].rotation.clone();
      girlBase.tailL = u.tails[0].rotation.clone();
      girlBase.tailR = u.tails[1].rotation.clone();
      girlBase.tail = u.tail.rotation.clone();
    }
    const spd = Math.abs(player.speed) / 9;
    const bob = Math.sin(time * 2.1) * 0.008 + Math.sin(time * 9) * 0.004 * spd;

    u.body.position.y = 0.02 + bob;
    u.body.rotation.z = damp(u.body.rotation.z, -player.steer * 0.06 * spd, 5, dt);
    u.head.rotation.z = girlBase.head.z + Math.sin(time * 1.3) * 0.02 + player.steer * 0.05;
    u.head.rotation.x = girlBase.head.x + Math.cos(time * 1.1) * 0.02 - spd * 0.03;
    u.head.rotation.y = girlBase.head.y + Math.sin(time * 0.7) * 0.035;

    // ears flop opposite the drive direction
    const flop = clamp(player.speed * 0.012, -0.16, 0.14);
    u.ears[0].rotation.z = girlBase.earL.z + Math.sin(time * 3.1) * 0.05 - flop * 0.3;
    u.ears[1].rotation.z = girlBase.earR.z - Math.sin(time * 3.4 + 0.6) * 0.05 + flop * 0.3;

    // twin tails sway
    u.tails[0].rotation.x = girlBase.tailL.x + Math.sin(time * 1.6 + 0.3) * 0.08 + flop * 0.8;
    u.tails[1].rotation.x = girlBase.tailR.x + Math.sin(time * 1.6) * 0.08 + flop * 0.8;
    u.tails[0].rotation.z = Math.sin(time * 1.2) * 0.04;
    u.tails[1].rotation.z = Math.sin(time * 1.2 + 1.2) * 0.04;

    // fluffy tail wag
    u.tail.rotation.y = Math.sin(time * 3.4) * 0.22 * (0.6 + spd);
    u.tail.rotation.x = girlBase.tail.x + Math.sin(time * 2.2) * 0.06;
  }

  /* ------------------------------------------------------------
     camera
     ------------------------------------------------------------ */
  const camState = {
    pos: new T.Vector3(0, 7, -6),
    look: new T.Vector3(0, 1.4, 0),
    fov: 55,
    orbit: 0
  };
  const raycaster = new T.Raycaster();

  function fitFov(base) {
    const a = camera.aspect || 1.6;
    if (a >= 1.5) return base;
    // narrow portrait screens get a wider vertical lens so the tank is not cropped
    return Math.min(86, base * Math.pow(1.5 / a, 0.42));
  }

  function updateCamera(dt, time) {
    const fwd = tmpV.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    let wantPos = tmpV2;
    let wantLook;
    let fov = 55;
    let stiffness = 3.2;

    if (state === 'title') {
      camState.orbit += dt * 0.11;
      const a = camState.orbit + 2.2;
      wantPos.set(Math.sin(a) * 9.3, 3.4 + Math.sin(time * 0.4) * 0.18, Math.cos(a) * 9.3);
      const right = new T.Vector3(Math.cos(a), 0, -Math.sin(a));
      wantLook = new T.Vector3(0, 1.55, 0).addScaledVector(right, -1.55);
      fov = 44;
      stiffness = 2;
    } else if (state === 'dead') {
      camState.orbit += dt * 0.16;
      const a = camState.orbit;
      wantPos.set(player.pos.x + Math.sin(a) * 9.5, 5.2, player.pos.z + Math.cos(a) * 9.5);
      wantLook = new T.Vector3(player.pos.x, 1.1, player.pos.z);
      fov = 50;
      stiffness = 1.6;
    } else {
      const back = 7.9 + Math.min(2.2, Math.abs(player.speed) * 0.18);
      wantPos.copy(player.pos).addScaledVector(fwd, -back);
      wantPos.y = 4.8 + Math.min(1.1, Math.abs(player.speed) * 0.06);
      // slight side offset so the girl is not dead centre
      wantPos.x += Math.cos(player.yaw) * 0.6;
      wantPos.z -= Math.sin(player.yaw) * 0.6;
      wantLook = new T.Vector3(
        player.pos.x + fwd.x * 3.3,
        1.45,
        player.pos.z + fwd.z * 3.3
      );
      fov = 55 - Math.min(5, Math.abs(player.speed) * 0.35);
    }

    const k = 1 - Math.exp(-stiffness * dt);
    camState.pos.lerp(wantPos, k);
    camState.look.lerp(wantLook, 1 - Math.exp(-(stiffness + 1.4) * dt));

    // shake
    camShake = Math.max(0, camShake - dt * 2.4);
    const shakeAmp = reduceMotion ? 0 : camShake * 0.34;

    camera.position.copy(camState.pos);
    if (shakeAmp > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeAmp;
      camera.position.y += (Math.random() - 0.5) * shakeAmp;
      camera.position.z += (Math.random() - 0.5) * shakeAmp;
    }
    camera.lookAt(camState.look);

    camState.fov = damp(camState.fov, fitFov(fov), 2.4, dt);
    if (Math.abs(camera.fov - camState.fov) > 0.01) {
      camera.fov = camState.fov;
      camera.updateProjectionMatrix();
    }
  }

  /* ------------------------------------------------------------
     HUD
     ------------------------------------------------------------ */
  const hud = $('hud');
  const reticle = $('reticle');
  const hitmarker = $('hitmarker');
  const comboEl = $('combo');
  const hpFill = $('hpFill');
  const hpGhost = $('hpGhost');
  const hpNum = $('hpNum');
  const bar = hpFill.parentElement;
  const hint = $('hint');
  const moodEl = $('mood');
  const waveNumEl = $('waveNum');
  const waveNameEl = $('waveName');
  const banner = $('banner');
  const bannerNum = $('bannerNum');
  const bannerTitle = $('bannerTitle');
  const bannerSub = $('bannerSub');
  const scoreEl = $('score');
  const killsEl = $('kills');
  const accEl = $('acc');
  const pulseEl = $('pulse');

  const hudCache = { hp: -1, score: -1, kills: -1, acc: '', wave: -1, combo: -1 };

  function updateHud(dt) {
    const hpPct = Math.round((player.hp / player.maxHp) * 100);
    if (hpPct !== hudCache.hp) {
      hudCache.hp = hpPct;
      hpFill.style.width = hpPct + '%';
      hpGhost.style.width = hpPct + '%';
      hpNum.textContent = String(hpPct);
      bar.classList.toggle('is-hurt', hpPct <= 35);
      pulseEl.classList.toggle('is-on', hpPct <= 30 && player.alive && state === 'play');
    }
    if (run.score !== hudCache.score) {
      hudCache.score = run.score;
      scoreEl.textContent = run.score.toLocaleString('en-US');
    }
    if (run.kills !== hudCache.kills) {
      hudCache.kills = run.kills;
      killsEl.textContent = String(run.kills);
      const acc = run.shots ? Math.round((run.hits / run.shots) * 100) + '%' : '—';
      if (acc !== hudCache.acc) {
        hudCache.acc = acc;
        accEl.textContent = acc;
      }
    }
    if (run.wave !== hudCache.wave) {
      hudCache.wave = run.wave;
    }
    if (run.combo !== hudCache.combo) {
      hudCache.combo = run.combo;
      comboEl.textContent = '×' + run.combo + ' 连击';
      comboEl.classList.toggle('is-on', run.combo > 1);
    }
    if (run.comboT > 0) {
      run.comboT -= dt;
      if (run.comboT <= 0) run.combo = 1;
    }

    // reticle
    const reloading = player.reload > 0;
    reticle.classList.toggle('is-reloading', reloading);
    if (reloading) {
      const progress = 1 - player.reload / player.reloadTime;
      const circ = 157;
      reticle.querySelector('circle').style.strokeDashoffset = String(circ * (1 - progress));
    }
    reticle.classList.toggle('is-live', state === 'play' && player.alive && !isTouch);
  }

  let bannerTimer = null;
  function showBanner(num, title, sub) {
    bannerNum.textContent = String(num).padStart(2, '0');
    bannerTitle.textContent = title;
    bannerSub.textContent = sub || '';
    banner.classList.remove('is-on');
    void banner.offsetWidth;
    banner.classList.add('is-on');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => banner.classList.remove('is-on'), 3400);
  }

  const moods = {
    idle: ['汪呜…炮口对准那边。', '玫瑰园今天也很安静。', '（在数炮弹）一、二…好多。', '履带要是有耳朵就好了。'],
    hit: ['打中了！', '呜哇，好硬。', '再来一发！'],
    kill: ['锡兵倒了，发条还在转。', '嘿嘿，一发入魂。', '别怕，我会修好的。'],
    hurt: ['装甲有点烫…还能开！', '呜…那里不行！', '汪！别打同一块地方！'],
    wave: ['它们又来了。', '把炮口压低一点…', '这次要从侧面打。'],
    clear: ['暂时安静了。', '花瓣都震下来了。', '还剩几颗炮弹…' ]
  };
  let moodTimer = 0;
  let lastMood = '';

  function pickMood(kind) {
    const arr = moods[kind] || moods.idle;
    let line = arr[Math.floor(Math.random() * arr.length)];
    if (arr.length > 1) {
      let guard = 0;
      while (line === lastMood && guard++ < 6) line = arr[Math.floor(Math.random() * arr.length)];
    }
    lastMood = line;
    return line;
  }

  function setMood(text, holdMs) {
    moodEl.textContent = text;
    moodTimer = (holdMs || 3000) / 1000;
  }

  /* ------------------------------------------------------------
     state machine
     ------------------------------------------------------------ */
  let state = 'title';
  let lastTime = performance.now();
  let clockT = 0;

  function setState(next) {
    state = next;
    document.body.dataset.state = next;
  }

  function startGame() {
    // reset player
    player.hp = player.maxHp;
    player.alive = true;
    player.speed = 0;
    player.yaw = 0;
    player.reload = 0;
    player.pos.set(0, 0, 10);
    tank.position.set(0, 0, 10);
    tank.rotation.y = 0;
    tank.userData.turret.rotation.y = 0;
    tank.userData.chassis.rotation.set(0, 0, 0);
    tank.userData.chassis.position.y = 0;
    tank.userData.hatch.add(girl);

    // clear actors
    for (const e of enemies.slice()) {
      scene.remove(e.mesh);
    }
    enemies.length = 0;
    for (const s of shells.slice()) {
      scene.remove(s.mesh);
    }
    shells.length = 0;
    for (const p of pickups.slice()) {
      scene.remove(p.mesh);
    }
    pickups.length = 0;

    run.kills = 0;
    run.shots = 0;
    run.hits = 0;
    run.score = 0;
    run.combo = 1;
    run.comboT = 0;
    run.wave = 0;
    run.queue = [];
    run.phase = 'idle';
    run.started = true;

    hudCache.hp = -1;
    hudCache.score = -1;
    hudCache.kills = -1;
    hudCache.combo = -1;
    hudCache.acc = '';

    $('title').classList.add('is-hidden');
    $('pause').classList.add('is-hidden');
    $('over').classList.add('is-hidden');
    hud.classList.remove('is-hidden');
    requestAnimationFrame(() => hud.classList.add('is-live'));
    if (isTouch) $('touch').classList.remove('is-hidden');
    hint.classList.remove('is-faded');
    setTimeout(() => hint.classList.add('is-faded'), 12000);

    setState('play');
    Sound.init();
    Sound.resume();
    Sound.startEngine();
    setMood('汪呜…炮口对准那边。', 4000);
    updateHud(0);
    startWave(1);
    camState.pos.set(player.pos.x - Math.sin(player.yaw) * 10, 6.5, player.pos.z - Math.cos(player.yaw) * 10);
    camState.look.set(player.pos.x, 1.7, player.pos.z);
  }

  function toTitle() {
    run.started = false;
    setState('title');
    Sound.stopEngine();
    for (const e of enemies.slice()) scene.remove(e.mesh);
    enemies.length = 0;
    for (const s of shells.slice()) scene.remove(s.mesh);
    shells.length = 0;
    for (const p of pickups.slice()) scene.remove(p.mesh);
    pickups.length = 0;

    player.pos.set(0, 0, 0);
    player.yaw = 0;
    player.speed = 0;
    player.alive = true;
    player.hp = player.maxHp;
    tank.position.set(0, 0, 0);
    tank.rotation.y = 0.2;
    tank.userData.turret.rotation.y = 0.4;
    tank.userData.chassis.rotation.set(0, 0, 0);

    hud.classList.add('is-hidden');
    hud.classList.remove('is-live');
    $('touch').classList.add('is-hidden');
    $('over').classList.add('is-hidden');
    $('pause').classList.add('is-hidden');
    $('title').classList.remove('is-hidden');
    pulseEl.classList.remove('is-on');
  }

  function togglePause(force) {
    if (!run.started) return;
    if (state === 'play' || force) {
      if (state !== 'play') return;
      setState('pause');
      $('pause').classList.remove('is-hidden');
      hud.classList.remove('is-live');
      Sound.stopEngine();
    } else if (state === 'pause') {
      setState('play');
      $('pause').classList.add('is-hidden');
      hud.classList.add('is-live');
      Sound.startEngine();
      lastTime = performance.now();
    }
  }

  let deathTimer = 0;

  function die() {
    if (!player.alive) return;
    player.alive = false;
    player.hp = 0;
    player.speed = 0;
    input.firing = false;
    explosion(player.pos.clone().setY(1.2), 2.6);
    camShake = 1.2;
    Sound.boom();
    Sound.stopEngine();
    deathTimer = 1.7;
    hud.classList.remove('is-live');
    reticle.classList.remove('is-live');
    pulseEl.classList.remove('is-on');
    setState('dead');
    if (isTouch) $('touch').classList.add('is-hidden');

    // tilt the hull
    tank.userData.chassis.rotation.z = 0.12;
    tank.userData.chassis.position.y = -0.12;

    setTimeout(showGameOver, 1900);
  }

  function showGameOver() {
    $('statWave').textContent = String(run.wave);
    $('statKills').textContent = String(run.kills);
    $('statScore').textContent = run.score.toLocaleString('en-US');
    $('overKicker').textContent = run.wave >= 5 ? 'THE GARDEN HOLDS' : 'HULL BREACHED';
    $('overTitle').textContent = run.wave >= 5 ? '她守住了玫瑰园' : '她撑不住了';
    $('overLine').textContent =
      run.wave >= 5
        ? '锡兵退回了玫瑰丛里。她坐在炮塔口，耳朵还在抖。'
        : '不过玫瑰园还在，下一次会更好。';
    $('over').classList.remove('is-hidden');
  }

  /* ------------------------------------------------------------
     loop
     ------------------------------------------------------------ */
  function tick(now) {
    requestAnimationFrame(tick);
    const dtRaw = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const dt = state === 'pause' ? 0 : dtRaw;
    clockT += dt;

    if (state === 'play' || state === 'dead' || state === 'title') {
      world.update(dt || dtRaw * 0.35);
    }

    if (state === 'play') {
      updatePlayer(dt, clockT);
      updateEnemies(dt, clockT);
      updateShells(dt);
      updateWaves(dt);
      updatePickups(dt);
      updateFX(dt);
    } else if (state === 'dead') {
      updateShells(dt);
      updateFX(dt);
      animateGirl(dt * 0.5, clockT);
    } else if (state === 'title') {
      animateGirl(dt, clockT);
      // idle turret sweep
      tank.userData.turret.rotation.y = Math.sin(clockT * 0.4) * 0.5 + 0.35;
      tank.userData.barrel.position.z = Math.sin(clockT * 0.6) * 0.02;
      updateFX(dt);
    }

    if (state === 'title') {
      heroLight.position.lerp(tmpV.copy(camera.position).add(tmpV2.set(0, 3.5, 0)), 1 - Math.exp(-2 * (dt || dtRaw)));
    }
    heroLight.intensity = damp(heroLight.intensity, state === 'title' ? 11 : 0, 3, dt || dtRaw);
    const wantExposure = state === 'title' ? 0.98 : 0.92;
    renderer.toneMappingExposure = damp(renderer.toneMappingExposure, wantExposure, 2.2, dt || dtRaw);

    updateCamera(dt || dtRaw, clockT);

    if (DEBUG_VIEW) {
      const hatchPos = new T.Vector3();
      tank.userData.hatch.getWorldPosition(hatchPos);
      if (DEBUG_VIEW === 'girl') {
        camera.position.set(tank.position.x + 0.9, hatchPos.y + 0.9, tank.position.z + 2.6);
        camera.lookAt(hatchPos.x, hatchPos.y + 0.5, hatchPos.z);
      } else if (DEBUG_VIEW === 'side') {
        camera.position.set(tank.position.x + 4.4, 2.3, tank.position.z + 4.2);
        camera.lookAt(tank.position.x, 1.15, tank.position.z);
      } else if (DEBUG_VIEW === 'high') {
        camera.position.set(tank.position.x - 12, 14, tank.position.z - 12);
        camera.lookAt(tank.position.x, 0, tank.position.z);
      }
    }

    if (state === 'play') updateHud(dt);
    renderer.render(scene, camera);
  }

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
  }

  /* ------------------------------------------------------------
     boot
     ------------------------------------------------------------ */
  initFX();
  bindInput();
  toTitle();
  if (DEBUG_VIEW) {
    $('title').classList.add('is-hidden');
    $('grain').style.display = 'none';
  }
  if (PARAMS.get('start') === '1') {
    startGame();
    const w = parseInt(PARAMS.get('wave') || '0', 10);
    if (w > 1) {
      for (const e of enemies.slice()) scene.remove(e.mesh);
      enemies.length = 0;
      startWave(w);
    }
    const kind = PARAMS.get('enemy');
    if (kind && enemyDefs[kind]) {
      const e = spawnEnemy(kind);
      e.pos.set(player.pos.x + Math.sin(player.yaw) * 10, 0, player.pos.z + Math.cos(player.yaw) * 10);
      e.mesh.rotation.y = player.yaw + Math.PI;
    }
  }
  window.addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'play') togglePause(true);
  });
  $('soundBtn').textContent = Sound.enabled ? 'SOUND ON' : 'SOUND OFF';
  requestAnimationFrame(tick);
})();
