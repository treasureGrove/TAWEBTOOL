import * as THREE from 'three';

const TAU = Math.PI * 2;
const FONT_SERIF = "'Bodoni MT', 'Baskerville', 'Times New Roman', 'Songti SC', 'SimSun', serif";
const FONT_SANS = "'Bahnschrift', 'Arial Narrow', 'Segoe UI', 'Microsoft YaHei', sans-serif";
const FONT_MONO = "'Cascadia Mono', 'Consolas', 'Courier New', monospace";
const FONT_CJK = "'Microsoft YaHei', 'SimHei', 'PingFang SC', 'Noto Sans SC', sans-serif";

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo = 0, hi = 255) {
  return v < lo ? lo : v > hi ? hi : v;
}

function grain(ctx, w, h, rng, amount = 12, mono = false) {
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (mono) {
      const n = (rng() - 0.5) * amount;
      d[i] = clamp(d[i] + n);
      d[i + 1] = clamp(d[i + 1] + n);
      d[i + 2] = clamp(d[i + 2] + n);
    } else {
      d[i] = clamp(d[i] + (rng() - 0.5) * amount);
      d[i + 1] = clamp(d[i + 1] + (rng() - 0.5) * amount);
      d[i + 2] = clamp(d[i + 2] + (rng() - 0.5) * amount);
    }
  }
  ctx.putImageData(id, 0, 0);
}

function toTexture(canvas, { srgb = true, aniso = 8, wrap = false } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (wrap) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.needsUpdate = true;
  return t;
}

function radialBlob(ctx, x, y, rx, ry, color, alpha, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, color.replace('ALPHA', alpha.toFixed(3)));
  g.addColorStop(0.55, color.replace('ALPHA', (alpha * 0.62).toFixed(3)));
  g.addColorStop(1, color.replace('ALPHA', '0'));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function wrapBlob(ctx, S, x, y, rx, ry, color, alpha) {
  for (let ox = -S; ox <= S; ox += S) {
    for (let oy = -S; oy <= S; oy += S) {
      radialBlob(ctx, x + ox, y + oy, rx, ry, color, alpha);
    }
  }
}

function drawSpaced(ctx, text, x, y, spacing, align = 'center') {
  const chars = [...text];
  let total = 0;
  const widths = chars.map((ch) => {
    const w = ctx.measureText(ch).width;
    total += w + spacing;
    return w;
  });
  total -= spacing;
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const prev = ctx.textAlign;
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + spacing;
  }
  ctx.textAlign = prev;
}

function fitFont(ctx, text, { maxWidth, size, weight = 'bold', family = FONT_SERIF, spacing = 0 }) {
  let s = size;
  for (let i = 0; i < 40; i++) {
    ctx.font = weight + ' ' + s + 'px ' + family;
    let w = 0;
    for (const ch of text) w += ctx.measureText(ch).width + spacing;
    w -= spacing;
    if (w <= maxWidth) break;
    s *= 0.94;
  }
  return s;
}

function cracks(ctx, rng, x0, y0, count, length, color, width = 1.3) {
  for (let k = 0; k < count; k++) {
    let x = x0 + (rng() - 0.5) * 40;
    let y = y0 + (rng() - 0.5) * 40;
    let a = rng() * TAU;
    ctx.strokeStyle = color;
    ctx.lineWidth = width * (0.6 + rng() * 0.8);
    ctx.beginPath();
    ctx.moveTo(x, y);
    const segs = 4 + Math.floor(rng() * 5);
    for (let i = 0; i < segs; i++) {
      a += (rng() - 0.5) * 1.2;
      x += Math.cos(a) * (length / segs) * (0.7 + rng() * 0.7);
      y += Math.sin(a) * (length / segs) * (0.7 + rng() * 0.7);
      ctx.lineTo(x, y);
      if (rng() > 0.55) {
        const bx = x + Math.cos(a + 1.5) * length * 0.18;
        const by = y + Math.sin(a + 1.5) * length * 0.18;
        ctx.lineTo(bx, by);
        ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }
}

/* ------------------------------------------------------------------ */
/* Floor                                                               */
/* ------------------------------------------------------------------ */
export function makeFloorTextures(aniso = 8) {
  const S = 1024;
  const rng = mulberry32(1337);
  const c = makeCanvas(S, S);
  const x = c.getContext('2d');
  x.fillStyle = '#0d0c0a';
  x.fillRect(0, 0, S, S);

  x.save();
  x.translate(S / 2, S / 2);
  x.rotate(Math.PI / 4);
  const tile = 512 / Math.SQRT2;
  const N = 7;
  for (let i = -N; i <= N; i++) {
    for (let j = -N; j <= N; j++) {
      const px = i * tile + tile / 2;
      const py = j * tile + tile / 2;
      const light = ((i + j) & 1) === 0;
      x.save();
      x.beginPath();
      x.rect(i * tile, j * tile, tile, tile);
      x.clip();
      if (light) {
        const g = x.createLinearGradient(i * tile, j * tile, (i + 1) * tile, (j + 1) * tile);
        g.addColorStop(0, '#8e836d');
        g.addColorStop(0.5, '#7d735f');
        g.addColorStop(1, '#6d6453');
        x.fillStyle = g;
      } else {
        const g = x.createLinearGradient(i * tile, j * tile, (i + 1) * tile, (j + 1) * tile);
        g.addColorStop(0, '#25221e');
        g.addColorStop(0.5, '#1c1a17');
        g.addColorStop(1, '#171513');
        x.fillStyle = g;
      }
      x.fillRect(i * tile, j * tile, tile, tile);

      // marble veining
      const veins = 2 + Math.floor(rng() * 3);
      for (let v = 0; v < veins; v++) {
        let vx = i * tile + rng() * tile;
        let vy = j * tile + rng() * tile * 0.4;
        x.strokeStyle = light
          ? 'rgba(225,214,190,' + (0.10 + rng() * 0.16) + ')'
          : 'rgba(150,142,126,' + (0.05 + rng() * 0.10) + ')';
        x.lineWidth = 0.6 + rng() * 1.8;
        x.beginPath();
        x.moveTo(vx, vy);
        for (let s = 0; s < 6; s++) {
          vx += (rng() - 0.5) * 46;
          vy += 14 + rng() * 26;
          x.lineTo(vx, vy);
        }
        x.stroke();
      }
      // soft clouding inside tile
      radialBlob(x, i * tile + rng() * tile, j * tile + rng() * tile, tile * 0.55, tile * 0.55, light ? 'rgba(40,32,22,ALPHA)' : 'rgba(72,64,52,ALPHA)', 0.16);
      x.restore();

      // thin dark joint + warm brass inlay
      x.strokeStyle = 'rgba(5,5,4,0.88)';
      x.lineWidth = 4;
      x.strokeRect(i * tile, j * tile, tile, tile);
      x.strokeStyle = 'rgba(176,142,82,0.22)';
      x.lineWidth = 1;
      x.strokeRect(i * tile + 5, j * tile + 5, tile - 10, tile - 10);
    }
  }
  x.restore();

  // Grime, dark stains and scuffs (seamless via wrapping)
  for (let i = 0; i < 26; i++) {
    const px = rng() * S;
    const py = rng() * S;
    const r = 40 + rng() * 130;
    wrapBlob(x, S, px, py, r, r * (0.4 + rng() * 0.5), 'rgba(8,7,6,ALPHA)', 0.18 + rng() * 0.2);
  }
  for (let i = 0; i < 30; i++) {
    x.save();
    x.translate(rng() * S, rng() * S);
    x.rotate((rng() - 0.5) * 3);
    x.fillStyle = 'rgba(15,12,10,' + (0.05 + rng() * 0.08) + ')';
    x.fillRect(-60 - rng() * 80, -1.5, 120 + rng() * 160, 1 + rng() * 3);
    x.restore();
  }
  cracks(x, rng, 280, 380, 5, 190, 'rgba(8,7,6,0.55)', 1.5);
  cracks(x, rng, 760, 820, 4, 150, 'rgba(8,7,6,0.45)', 1.2);
  grain(x, S, S, rng, 16);
  const map = toTexture(c, { aniso, wrap: true });

  // Roughness map: dark = glossy wet puddle, light = worn marble
  const R = 512;
  const rc = makeCanvas(R, R);
  const rx = rc.getContext('2d');
  rx.fillStyle = 'rgb(112,112,112)';
  rx.fillRect(0, 0, R, R);
  const rr = mulberry32(99);
  for (let i = 0; i < 46; i++) {
    const px = rr() * R;
    const py = rr() * R;
    const rdx = 22 + rr() * 86;
    const rdy = rdx * (0.3 + rr() * 0.45);
    const dark = rr() > 0.38;
    const alpha = dark ? 0.4 + rr() * 0.4 : 0.18 + rr() * 0.2;
    wrapBlob(rx, R, px, py, rdx, rdy, dark ? 'rgba(12,12,12,ALPHA)' : 'rgba(210,210,210,ALPHA)', alpha);
  }
  // glossy drag streaks along corridor direction (canvas y)
  for (let i = 0; i < 24; i++) {
    const px = rr() * R;
    const g = rx.createLinearGradient(0, 0, 0, R);
    const a = 0.14 + rr() * 0.18;
    g.addColorStop(0, 'rgba(25,25,25,0)');
    g.addColorStop(0.25, 'rgba(25,25,25,' + a + ')');
    g.addColorStop(0.7, 'rgba(25,25,25,' + (a * 0.8) + ')');
    g.addColorStop(1, 'rgba(25,25,25,0)');
    rx.fillStyle = g;
    rx.fillRect(px, 0, 5 + rr() * 22, R);
  }
  grain(rx, R, R, rr, 26, true);
  const roughnessMap = toTexture(rc, { srgb: false, aniso, wrap: true });

  return { map, roughnessMap };
}

/* ------------------------------------------------------------------ */
/* Wall (4 bays in one texture)                                        */
/* ------------------------------------------------------------------ */
export function makeWallTexture(aniso = 8) {
  const W = 2048;
  const H = 640;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(4242);

  function motif(cx, cy, s, alpha = 1) {
    x.save();
    x.translate(cx, cy);
    x.strokeStyle = 'rgba(18,16,10,' + 0.30 * alpha + ')';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(0, -s);
    x.bezierCurveTo(s * 0.7, -s * 0.42, s * 0.7, s * 0.42, 0, s);
    x.bezierCurveTo(-s * 0.7, s * 0.42, -s * 0.7, -s * 0.42, 0, -s);
    x.stroke();
    x.beginPath();
    x.moveTo(0, -s * 1.45);
    x.bezierCurveTo(s * 0.42, -s * 0.9, s * 0.42, -s * 0.5, 0, 0);
    x.bezierCurveTo(-s * 0.42, -s * 0.5, -s * 0.42, -s * 0.9, 0, -s * 1.45);
    x.stroke();
    x.fillStyle = 'rgba(190,166,112,' + 0.10 * alpha + ')';
    x.beginPath();
    x.arc(0, 0, s * 0.2, 0, TAU);
    x.fill();
    x.fillStyle = 'rgba(14,12,8,' + 0.28 * alpha + ')';
    x.beginPath();
    x.arc(0, 0, s * 0.08, 0, TAU);
    x.fill();
    x.restore();
  }

  for (let b = 0; b < 4; b++) {
    const x0 = b * 512;
    x.save();
    x.beginPath();
    x.rect(x0, 0, 512, H);
    x.clip();

    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#23231c');
    g.addColorStop(0.16, '#403e2e');
    g.addColorStop(0.48, '#534c36');
    g.addColorStop(0.78, '#48422f');
    g.addColorStop(1, '#2e2a1d');
    x.fillStyle = g;
    x.fillRect(x0, 0, 512, H);

    // vertical wall-paper panels
    const strips = 6;
    for (let k = 0; k < strips; k++) {
      x.fillStyle = k % 2 === 0 ? 'rgba(14,13,9,0.13)' : 'rgba(196,170,110,0.055)';
      x.fillRect(x0 + (k * 512) / strips, 0, 512 / strips, H);
    }
    // narrow damask column separators
    for (let k = 0; k <= strips; k++) {
      const sx = x0 + (k * 512) / strips;
      x.fillStyle = 'rgba(16,14,9,0.28)';
      x.fillRect(sx - 2, 0, 4, H);
      x.fillStyle = 'rgba(188,160,100,0.07)';
      x.fillRect(sx + 2, 0, 1.5, H);
    }
    // damask motifs
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < strips; col++) {
        const cx = x0 + (col + 0.5) * (512 / strips) + (row % 2 ? 0 : 0);
        const cy = 34 + row * 72;
        motif(cx, cy, 17, 0.95);
      }
    }

    // ---- bay specific damage ----
    if (b === 0) {
      radialBlob(x, x0 + 400, 40, 150, 190, 'rgba(8,8,6,ALPHA)', 0.55);
      for (let i = 0; i < 5; i++) {
        const sx = x0 + 300 + rng() * 180;
        const gg = x.createLinearGradient(0, 50, 0, 360);
        gg.addColorStop(0, 'rgba(9,8,6,0.34)');
        gg.addColorStop(1, 'rgba(9,8,6,0)');
        x.fillStyle = gg;
        x.fillRect(sx, 50, 3 + rng() * 9, 310);
      }
      cracks(x, rng, x0 + 120, 150, 2, 140, 'rgba(10,9,7,0.55)', 1.4);
    }
    if (b === 1) {
      // large exposed brick patch
      const px = x0 + 330;
      const py = 310;
      const poly = [
        [px - 108, py - 150], [px - 40, py - 188], [px + 72, py - 160], [px + 132, py - 86],
        [px + 112, py + 24], [px + 142, py + 108], [px + 58, py + 178], [px - 42, py + 162],
        [px - 126, py + 82], [px - 104, py - 24],
      ];
      x.save();
      x.beginPath();
      poly.forEach((p, i) => (i === 0 ? x.moveTo(p[0], p[1]) : x.lineTo(p[0], p[1])));
      x.closePath();
      x.clip();
      x.fillStyle = '#2a1c15';
      x.fillRect(px - 170, py - 210, 360, 420);
      // bricks
      const bh = 22;
      const bw = 58;
      for (let r = -10; r < 11; r++) {
        const by = py - 220 + r * bh;
        const off = (r & 1) ? bw / 2 : 0;
        for (let col = -4; col < 5; col++) {
          const bx = px - 170 + col * bw + off;
          const tone = 54 + Math.floor(rng() * 26);
          x.fillStyle = 'rgb(' + (tone + 22) + ',' + (tone - 4) + ',' + (tone - 16) + ')';
          x.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
          x.fillStyle = 'rgba(8,6,5,' + (0.08 + rng() * 0.2) + ')';
          x.fillRect(bx + 2, by + 2, bw - 4, 3);
        }
      }
      // dark hole inside brickwork
      radialBlob(x, px + 20, py + 10, 64, 74, 'rgba(4,4,4,ALPHA)', 0.8);
      x.restore();
      // torn plaster edge
      x.strokeStyle = 'rgba(12,10,8,0.85)';
      x.lineWidth = 7;
      x.beginPath();
      poly.forEach((p, i) => (i === 0 ? x.moveTo(p[0], p[1]) : x.lineTo(p[0], p[1])));
      x.closePath();
      x.stroke();
      x.strokeStyle = 'rgba(154,138,104,0.6)';
      x.lineWidth = 3;
      x.beginPath();
      poly.forEach((p, i) => {
        const ox = (p[0] - px) * 1.07 + px;
        const oy = (p[1] - py) * 1.07 + py;
        if (i === 0) x.moveTo(ox, oy); else x.lineTo(ox, oy);
      });
      x.closePath();
      x.stroke();
      cracks(x, rng, px - 40, py - 30, 4, 160, 'rgba(8,7,5,0.6)', 1.5);
    }
    if (b === 2) {
      radialBlob(x, x0 + 130, 560, 190, 160, 'rgba(10,13,8,ALPHA)', 0.55);
      radialBlob(x, x0 + 400, 590, 160, 130, 'rgba(12,14,9,ALPHA)', 0.5);
      for (let i = 0; i < 8; i++) {
        const sx = x0 + rng() * 512;
        const sy = 40 + rng() * 130;
        const r = 30 + rng() * 70;
        radialBlob(x, sx, sy, r, r * 0.6, 'rgba(8,9,7,ALPHA)', 0.28);
      }
      cracks(x, rng, x0 + 380, 190, 3, 180, 'rgba(8,7,5,0.55)', 1.4);
    }
    if (b === 3) {
      // long fissure
      let fx = x0 + 170;
      let fy = 0;
      x.strokeStyle = 'rgba(8,7,5,0.75)';
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(fx, fy);
      while (fy < H) {
        fx += (rng() - 0.5) * 36;
        fy += 20 + rng() * 22;
        x.lineTo(fx, fy);
      }
      x.stroke();
      x.strokeStyle = 'rgba(182,160,108,0.16)';
      x.lineWidth = 1;
      x.beginPath();
      x.moveTo(fx + 4, 0);
      x.lineTo(fx + 4, H);
      x.stroke();
      radialBlob(x, x0 + 430, 540, 170, 150, 'rgba(9,10,7,ALPHA)', 0.5);
      for (let i = 0; i < 6; i++) {
        const sx = x0 + 60 + rng() * 400;
        const gg = x.createLinearGradient(0, 0, 0, 280);
        gg.addColorStop(0, 'rgba(8,8,6,0.30)');
        gg.addColorStop(1, 'rgba(8,8,6,0)');
        x.fillStyle = gg;
        x.fillRect(sx, 0, 2 + rng() * 8, 270);
      }
      cracks(x, rng, x0 + 300, 380, 3, 120, 'rgba(8,7,5,0.5)', 1.3);
    }

    // universal grime and damp
    const top = x.createLinearGradient(0, 0, 0, 110);
    top.addColorStop(0, 'rgba(5,6,5,0.55)');
    top.addColorStop(1, 'rgba(5,6,5,0)');
    x.fillStyle = top;
    x.fillRect(x0, 0, 512, 110);
    const bot = x.createLinearGradient(0, H - 130, 0, H);
    bot.addColorStop(0, 'rgba(6,6,5,0)');
    bot.addColorStop(1, 'rgba(6,6,5,0.62)');
    x.fillStyle = bot;
    x.fillRect(x0, H - 130, 512, 130);
    // subtle vertical water stains
    for (let i = 0; i < 7; i++) {
      const sx = x0 + rng() * 512;
      const sh = 50 + rng() * 200;
      const sg = x.createLinearGradient(0, 20, 0, 20 + sh);
      sg.addColorStop(0, 'rgba(10,9,7,' + (0.16 + rng() * 0.18) + ')');
      sg.addColorStop(1, 'rgba(10,9,7,0)');
      x.fillStyle = sg;
      x.fillRect(sx, 20, 2 + rng() * 7, sh);
    }
    // bay borders (sit behind pilasters)
    x.fillStyle = 'rgba(7,6,5,0.55)';
    x.fillRect(x0, 0, 7, H);
    x.fillRect(x0 + 505, 0, 7, H);
    x.restore();
  }
  grain(x, W, H, rng, 14);
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Wainscot panel (one bay)                                            */
/* ------------------------------------------------------------------ */
export function makeWainscotTexture(aniso = 8) {
  const W = 512;
  const H = 256;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(505);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#321a11');
  g.addColorStop(0.5, '#3b2015');
  g.addColorStop(1, '#1d0f09');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  // wood grain
  for (let i = 0; i < 120; i++) {
    const gx = rng() * W;
    x.strokeStyle = rng() > 0.5 ? 'rgba(12,6,4,0.20)' : 'rgba(132,84,48,0.13)';
    x.lineWidth = 0.6 + rng() * 1.6;
    x.beginPath();
    x.moveTo(gx, 0);
    for (let y = 0; y <= H; y += 24) x.lineTo(gx + Math.sin(y * 0.03 + i) * 4 + (rng() - 0.5) * 5, y);
    x.stroke();
  }

  // 3 recessed panels
  const margin = 16;
  const gap = 14;
  const pw = (W - margin * 2 - gap * 2) / 3;
  for (let k = 0; k < 3; k++) {
    const px = margin + k * (pw + gap);
    const py = 26;
    const ph = H - 52;
    // recess shadow
    x.fillStyle = 'rgba(5,3,2,0.72)';
    x.fillRect(px, py, pw, ph);
    // panel face
    const pg = x.createLinearGradient(px, py, px + pw, py + ph);
    pg.addColorStop(0, '#45261a');
    pg.addColorStop(0.45, '#381d13');
    pg.addColorStop(1, '#25130c');
    x.fillStyle = pg;
    x.fillRect(px + 6, py + 6, pw - 12, ph - 12);
    // bevel highlight / shadow
    x.strokeStyle = 'rgba(160,104,62,0.45)';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(px + 6, py + ph - 6);
    x.lineTo(px + 6, py + 6);
    x.lineTo(px + pw - 6, py + 6);
    x.stroke();
    x.strokeStyle = 'rgba(4,2,1,0.8)';
    x.beginPath();
    x.moveTo(px + pw - 6, py + 6);
    x.lineTo(px + pw - 6, py + ph - 6);
    x.lineTo(px + 6, py + ph - 6);
    x.stroke();
    // inner grain
    for (let i = 0; i < 13; i++) {
      const gx = px + 10 + rng() * (pw - 20);
      x.strokeStyle = rng() > 0.5 ? 'rgba(8,4,2,0.22)' : 'rgba(140,90,52,0.12)';
      x.lineWidth = 1;
      x.beginPath();
      x.moveTo(gx, py + 10);
      x.bezierCurveTo(gx + 8, py + ph * 0.35, gx - 8, py + ph * 0.65, gx + 3, py + ph - 10);
      x.stroke();
    }
  }

  // universal grime & wear
  const bot = x.createLinearGradient(0, H - 70, 0, H);
  bot.addColorStop(0, 'rgba(4,3,2,0)');
  bot.addColorStop(1, 'rgba(4,3,2,0.6)');
  x.fillStyle = bot;
  x.fillRect(0, H - 70, W, 70);
  for (let i = 0; i < 16; i++) {
    x.strokeStyle = 'rgba(190,150,110,' + (0.05 + rng() * 0.08) + ')';
    x.lineWidth = 1;
    x.beginPath();
    const sx = rng() * W, sy = rng() * H;
    x.moveTo(sx, sy);
    x.lineTo(sx + (rng() - 0.5) * 50, sy + (rng() - 0.5) * 16);
    x.stroke();
  }
  grain(x, W, H, rng, 10);
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Generic wood tile                                                   */
/* ------------------------------------------------------------------ */
export function makeWoodTexture(aniso = 8, seed = 77, base = '#33190f') {
  const S = 256;
  const c = makeCanvas(S, S);
  const x = c.getContext('2d');
  const rng = mulberry32(seed);
  const g = x.createLinearGradient(0, 0, 0, S);
  g.addColorStop(0, base);
  g.addColorStop(0.5, '#26120b');
  g.addColorStop(1, '#1c0d08');
  x.fillStyle = base;
  x.fillRect(0, 0, S, S);
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {
    const gx = rng() * S;
    x.strokeStyle = rng() > 0.45 ? 'rgba(8,4,2,0.24)' : 'rgba(148,98,56,0.15)';
    x.lineWidth = 0.6 + rng() * 1.8;
    x.beginPath();
    x.moveTo(gx, 0);
    for (let y = 0; y <= S; y += 16) x.lineTo(gx + Math.sin(y * 0.045 + i * 1.7) * 3 + (rng() - 0.5) * 2, y);
    x.stroke();
  }
  for (let k = 0; k < 3; k++) {
    const kx = 30 + rng() * 196;
    const ky = 30 + rng() * 196;
    for (let r = 12; r > 1; r -= 3) {
      x.strokeStyle = 'rgba(9,4,2,0.35)';
      x.lineWidth = 1.2;
      x.beginPath();
      x.ellipse(kx, ky, r, r * 1.7, 0.1, 0, TAU);
      x.stroke();
    }
    x.fillStyle = 'rgba(8,4,2,0.55)';
    x.beginPath();
    x.ellipse(kx, ky, 3, 5, 0.1, 0, TAU);
    x.fill();
  }
  grain(x, S, S, rng, 12);
  return toTexture(c, { aniso, wrap: true });
}

export function makeCrateTexture(aniso = 8, seed = 5) {
  const W = 512, H = 512;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(seed);
  x.fillStyle = '#3b2a1c';
  x.fillRect(0, 0, W, H);
  // horizontal planks
  const planks = 5;
  for (let p = 0; p < planks; p++) {
    const py = (p * H) / planks;
    const ph = H / planks;
    const tone = 48 + Math.floor(rng() * 22);
    x.fillStyle = 'rgb(' + (tone + 22) + ',' + (tone + 2) + ',' + (tone - 14) + ')';
    x.fillRect(0, py + 2, W, ph - 4);
    for (let i = 0; i < 26; i++) {
      const gy = py + rng() * ph;
      x.strokeStyle = rng() > 0.5 ? 'rgba(10,7,4,0.25)' : 'rgba(160,124,80,0.13)';
      x.lineWidth = 0.7 + rng() * 1.6;
      x.beginPath();
      x.moveTo(0, gy);
      for (let xx = 0; xx <= W; xx += 48) x.lineTo(xx, gy + Math.sin(xx * 0.025 + p) * 3 + (rng() - 0.5) * 4);
      x.stroke();
    }
    x.fillStyle = 'rgba(4,3,2,0.75)';
    x.fillRect(0, py, W, 3);
    x.fillStyle = 'rgba(190,154,104,0.12)';
    x.fillRect(0, py + 3, W, 1.5);
    // nails
    for (let nx = 42; nx < W; nx += 140) {
      x.fillStyle = 'rgba(14,13,12,0.85)';
      x.beginPath();
      x.arc(nx, py + ph * 0.28, 4, 0, TAU);
      x.arc(nx + 60, py + ph * 0.72, 4, 0, TAU);
      x.fill();
    }
  }
  // stencil
  x.save();
  x.translate(W / 2, H / 2);
  x.rotate(-0.035);
  x.globalAlpha = 0.74;
  x.fillStyle = '#d2b886';
  x.strokeStyle = '#d2b886';
  x.lineWidth = 8;
  x.strokeRect(-148, -94, 296, 150);
  x.font = '900 96px ' + FONT_SANS;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('R.P.D.', 0, -12);
  x.font = 'bold 25px ' + FONT_SANS;
  drawSpaced(x, 'EVIDENCE · EAST WING', 0, 86, 3);
  x.restore();
  // distress on stencil
  for (let i = 0; i < 60; i++) {
    x.fillStyle = 'rgba(46,33,22,' + (0.15 + rng() * 0.3) + ')';
    x.fillRect(rng() * W, rng() * H, 4 + rng() * 22, 2 + rng() * 8);
  }
  grain(x, W, H, rng, 14);
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Door leaves                                                         */
/* ------------------------------------------------------------------ */
function drawWoodGrainRegion(x, rng, px, py, pw, ph, horizontal = false) {
  const n = Math.floor((horizontal ? ph : pw) / 3) + 10;
  for (let i = 0; i < n; i++) {
    x.strokeStyle = rng() > 0.5 ? 'rgba(8,4,2,0.20)' : 'rgba(142,92,52,0.13)';
    x.lineWidth = 0.6 + rng() * 1.6;
    x.beginPath();
    if (horizontal) {
      const gy = py + rng() * ph;
      x.moveTo(px, gy);
      for (let xx = 0; xx <= pw; xx += 24) x.lineTo(px + xx, gy + Math.sin(xx * 0.04 + i) * 2 + (rng() - 0.5) * 2);
    } else {
      const gx = px + rng() * pw;
      x.moveTo(gx, py);
      for (let yy = 0; yy <= ph; yy += 24) x.lineTo(gx + Math.sin(yy * 0.04 + i) * 2 + (rng() - 0.5) * 2, py + yy);
    }
    x.stroke();
  }
}

function rustDrip(x, rng, px, py, len, strength = 0.45) {
  const g = x.createLinearGradient(0, py, 0, py + len);
  g.addColorStop(0, 'rgba(112,52,20,' + strength + ')');
  g.addColorStop(0.4, 'rgba(86,36,14,' + strength * 0.7 + ')');
  g.addColorStop(1, 'rgba(60,24,10,0)');
  x.fillStyle = g;
  x.fillRect(px, py, 3 + rng() * 8, len);
}

export function makeDoorTexture(kind = 'wood', seed = 1, aniso = 8) {
  const W = 512, H = 1024;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(seed * 131 + (kind === 'steel' ? 9 : kind === 'quarantine' ? 21 : 3));

  if (kind === 'wood') {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1c0e08');
    g.addColorStop(0.22, '#3a1e12');
    g.addColorStop(0.62, '#341a10');
    g.addColorStop(1, '#190c07');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    drawWoodGrainRegion(x, rng, 0, 0, W, H, false);
    // outer stiles & rails frame
    x.strokeStyle = 'rgba(5,3,2,0.85)';
    x.lineWidth = 12;
    x.strokeRect(18, 18, W - 36, H - 36);
    x.strokeStyle = 'rgba(160,108,66,0.20)';
    x.lineWidth = 2;
    x.strokeRect(30, 30, W - 60, H - 60);

    const panels = [
      [76, 70, W - 152, 210],
      [76, 326, W - 152, 388],
      [76, 764, W - 152, 184],
    ];
    for (const [px, py, pw, ph] of panels) {
      // recess
      x.fillStyle = 'rgba(4,2,2,0.85)';
      x.fillRect(px - 8, py - 8, pw + 16, ph + 16);
      const pg = x.createLinearGradient(px, py, px + pw, py + ph);
      pg.addColorStop(0, '#422316');
      pg.addColorStop(0.4, '#34190f');
      pg.addColorStop(1, '#22100a');
      x.fillStyle = pg;
      x.fillRect(px, py, pw, ph);
      x.save();
      x.beginPath();
      x.rect(px, py, pw, ph);
      x.clip();
      drawWoodGrainRegion(x, rng, px, py, pw, ph, false);
      radialBlob(x, px + pw * 0.3, py + ph * 0.2, pw * 0.6, ph * 0.45, 'rgba(120,70,36,ALPHA)', 0.22);
      x.restore();
      // bevels
      x.strokeStyle = 'rgba(0,0,0,0.8)';
      x.lineWidth = 6;
      x.beginPath();
      x.moveTo(px, py + ph);
      x.lineTo(px, py);
      x.lineTo(px + pw, py);
      x.stroke();
      x.strokeStyle = 'rgba(176,122,76,0.55)';
      x.lineWidth = 4;
      x.beginPath();
      x.moveTo(px + 4, py + ph);
      x.lineTo(px + pw, py + ph);
      x.lineTo(px + pw, py + 4);
      x.stroke();
      x.strokeStyle = 'rgba(8,4,3,0.7)';
      x.lineWidth = 2;
      x.strokeRect(px + 12, py + 12, pw - 24, ph - 24);
    }
    // slits / scratches
    for (let i = 0; i < 26; i++) {
      x.strokeStyle = 'rgba(190,150,110,' + (0.04 + rng() * 0.10) + ')';
      x.lineWidth = 1;
      const sx = 40 + rng() * (W - 80), sy = 60 + rng() * (H - 120);
      x.beginPath();
      x.moveTo(sx, sy);
      x.lineTo(sx + (rng() - 0.5) * 90, sy + (rng() - 0.5) * 36);
      x.stroke();
    }
    // bottom grime
    const bg = x.createLinearGradient(0, H - 200, 0, H);
    bg.addColorStop(0, 'rgba(4,3,2,0)');
    bg.addColorStop(1, 'rgba(4,3,2,0.7)');
    x.fillStyle = bg;
    x.fillRect(0, H - 200, W, 200);
    // edge shadow
    const vg = x.createLinearGradient(0, 0, W, 0);
    vg.addColorStop(0, 'rgba(0,0,0,0.55)');
    vg.addColorStop(0.16, 'rgba(0,0,0,0)');
    vg.addColorStop(0.84, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    x.fillStyle = vg;
    x.fillRect(0, 0, W, H);
  } else {
    // painted steel door
    const quarantine = kind === 'quarantine';
    const base = quarantine ? ['#222e2a', '#1a2421', '#101816'] : ['#2a3433', '#222b2b', '#131a1a'];
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, base[0]);
    g.addColorStop(0.5, base[1]);
    g.addColorStop(1, base[2]);
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    // brushed streaks / chipped paint
    for (let i = 0; i < 220; i++) {
      x.fillStyle = rng() > 0.5 ? 'rgba(8,12,12,' + (0.05 + rng() * 0.16) + ')' : 'rgba(140,160,152,' + (0.03 + rng() * 0.08) + ')';
      x.fillRect(rng() * W, rng() * H, 1 + rng() * 4, 20 + rng() * 140);
    }
    // plate seams
    const seams = [0.045, 0.34, 0.66, 0.925];
    for (const sy of seams) {
      const y = sy * H;
      x.fillStyle = 'rgba(3,5,5,0.85)';
      x.fillRect(12, y, W - 24, 7);
      x.fillStyle = 'rgba(160,178,168,0.16)';
      x.fillRect(12, y + 7, W - 24, 2);
    }
    // side frame
    x.strokeStyle = 'rgba(5,8,8,0.9)';
    x.lineWidth = 12;
    x.strokeRect(14, 14, W - 28, H - 28);
    // rivets
    const rivet = (rx, ry, r = 6) => {
      const rg = x.createRadialGradient(rx - 2, ry - 2, 1, rx, ry, r);
      rg.addColorStop(0, 'rgba(190,200,190,0.8)');
      rg.addColorStop(0.5, 'rgba(88,98,94,0.9)');
      rg.addColorStop(1, 'rgba(9,12,12,0.95)');
      x.fillStyle = rg;
      x.beginPath();
      x.arc(rx, ry, r, 0, TAU);
      x.fill();
    };
    for (let y = 56; y < H - 30; y += 92) {
      rivet(36, y, 6);
      rivet(W - 36, y, 6);
    }
    for (let xx = 110; xx < W - 60; xx += 148) rivet(xx, 30, 5);
    // reinforcement ribs
    for (const ry of [0.36, 0.69, 0.945]) {
      const y = ry * H;
      x.fillStyle = 'rgba(7,10,10,0.7)';
      x.fillRect(46, y - 10, W - 92, 24);
      x.fillStyle = 'rgba(130,146,138,0.16)';
      x.fillRect(46, y - 10, W - 92, 3);
      x.fillStyle = 'rgba(0,0,0,0.55)';
      x.fillRect(46, y + 11, W - 92, 4);
    }
    // rust
    for (let i = 0; i < 16; i++) {
      const rx = 20 + rng() * (W - 40);
      const ry = rng() * H * 0.9;
      rustDrip(x, rng, rx, ry, 50 + rng() * 160, 0.25 + rng() * 0.35);
    }
    if (quarantine) {
      // hazard chevrons across the bottom
      const hy = H - 176;
      x.save();
      x.beginPath();
      x.rect(24, hy, W - 48, 150);
      x.clip();
      x.fillStyle = '#c7a028';
      x.fillRect(24, hy, W - 48, 150);
      x.fillStyle = '#101110';
      for (let i = -3; i < 12; i++) {
        x.beginPath();
        x.moveTo(i * 86, hy + 150);
        x.lineTo(i * 86 + 84, hy);
        x.lineTo(i * 86 + 132, hy);
        x.lineTo(i * 86 + 48, hy + 150);
        x.closePath();
        x.fill();
      }
      // wear on hazard band
      for (let i = 0; i < 50; i++) {
        x.fillStyle = rng() > 0.5 ? 'rgba(14,20,18,' + (0.25 + rng() * 0.5) + ')' : 'rgba(70,48,20,' + (0.15 + rng() * 0.3) + ')';
        x.fillRect(24 + rng() * (W - 48), hy + rng() * 150, 6 + rng() * 40, 3 + rng() * 10);
      }
      x.restore();
      x.strokeStyle = 'rgba(4,6,6,0.9)';
      x.lineWidth = 8;
      x.strokeRect(24, hy, W - 48, 150);
      // stencil B-4
      x.save();
      x.globalAlpha = 0.5;
      x.fillStyle = '#d9d2bb';
      x.font = '900 78px ' + FONT_SANS;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('B-4', W / 2, 468);
      x.font = 'bold 22px ' + FONT_SANS;
      drawSpaced(x, 'AUTHORIZED ONLY', W / 2, 522, 3);
      x.restore();
    } else {
      // morgue window seen in texture (dark wired glass)
      const wx = 146, wy = 104, ww = 220, wh = 168;
      x.fillStyle = 'rgba(5,8,8,0.9)';
      x.fillRect(wx - 12, wy - 12, ww + 24, wh + 24);
      const wg = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
      wg.addColorStop(0, '#0c1618');
      wg.addColorStop(0.5, '#1a2b2d');
      wg.addColorStop(1, '#060b0d');
      x.fillStyle = wg;
      x.fillRect(wx, wy, ww, wh);
      x.strokeStyle = 'rgba(5,8,8,0.85)';
      x.lineWidth = 4;
      for (let i = 1; i < 5; i++) {
        x.beginPath();
        x.moveTo(wx + (i * ww) / 5, wy);
        x.lineTo(wx + (i * ww) / 5, wy + wh);
        x.stroke();
      }
      for (let i = 1; i < 4; i++) {
        x.beginPath();
        x.moveTo(wx, wy + (i * wh) / 4);
        x.lineTo(wx + ww, wy + (i * wh) / 4);
        x.stroke();
      }
      x.strokeStyle = 'rgba(130,150,146,0.24)';
      x.lineWidth = 2;
      x.strokeRect(wx - 2, wy - 2, ww + 4, wh + 4);
      // cracks in glass
      x.strokeStyle = 'rgba(190,210,206,0.35)';
      x.lineWidth = 1;
      x.beginPath();
      x.moveTo(wx + 150, wy + 20);
      x.lineTo(wx + 112, wy + 62);
      x.lineTo(wx + 128, wy + 108);
      x.lineTo(wx + 92, wy + 142);
      x.stroke();
    }
    // scratches
    for (let i = 0; i < 40; i++) {
      x.strokeStyle = 'rgba(200,205,190,' + (0.03 + rng() * 0.08) + ')';
      x.lineWidth = 0.7 + rng();
      const sx = rng() * W, sy = rng() * H;
      x.beginPath();
      x.moveTo(sx, sy);
      x.lineTo(sx + (rng() - 0.5) * 70, sy + (rng() - 0.5) * 70);
      x.stroke();
    }
    const bg = x.createLinearGradient(0, H - 200, 0, H);
    bg.addColorStop(0, 'rgba(3,5,5,0)');
    bg.addColorStop(1, 'rgba(3,5,5,0.6)');
    x.fillStyle = bg;
    x.fillRect(0, H - 200, W, 200);
  }
  grain(x, W, H, rng, 12);
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Hazard stripes / caution tape                                       */
/* ------------------------------------------------------------------ */
export function makeHazardTexture(aniso = 8) {
  const W = 512, H = 128;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(31);
  x.fillStyle = '#c7a028';
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#0f100f';
  for (let i = -2; i < 10; i++) {
    x.beginPath();
    x.moveTo(i * 64, H);
    x.lineTo(i * 64 + 64, 0);
    x.lineTo(i * 64 + 96, 0);
    x.lineTo(i * 64 + 32, H);
    x.closePath();
    x.fill();
  }
  for (let i = 0; i < 60; i++) {
    x.fillStyle = rng() > 0.5 ? 'rgba(18,18,14,' + (0.1 + rng() * 0.25) + ')' : 'rgba(196,160,60,' + (0.08 + rng() * 0.15) + ')';
    x.fillRect(rng() * W, rng() * H, 4 + rng() * 34, 2 + rng() * 8);
  }
  grain(x, W, H, rng, 14);
  const t = toTexture(c, { aniso, wrap: true });
  return t;
}

export function makeCautionTapeTexture(aniso = 8) {
  const W = 1024, H = 128;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(818);
  x.fillStyle = '#d9ae2e';
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#121211';
  x.fillRect(0, 0, W, 9);
  x.fillRect(0, H - 9, W, 9);
  x.font = '900 62px ' + FONT_SANS;
  x.textBaseline = 'middle';
  drawSpaced(x, 'KEEP OUT  ·  禁 止 通 行  ·  KEEP OUT  ·  禁 止 通 行', W / 2, H / 2 + 4, 1.5);
  // creases and grime
  for (let i = 0; i < 20; i++) {
    const sx = rng() * W;
    const g = x.createLinearGradient(sx, 0, sx + 14, 0);
    g.addColorStop(0, 'rgba(20,18,14,0)');
    g.addColorStop(0.5, 'rgba(20,18,14,' + (0.12 + rng() * 0.18) + ')');
    g.addColorStop(1, 'rgba(20,18,14,0)');
    x.fillStyle = g;
    x.fillRect(sx, 0, 16, H);
  }
  radialBlob(x, 140, 100, 120, 50, 'rgba(40,30,16,ALPHA)', 0.35);
  radialBlob(x, 820, 30, 150, 60, 'rgba(40,30,16,ALPHA)', 0.32);
  grain(x, W, H, rng, 16);
  return toTexture(c, { aniso, wrap: true });
}

/* ------------------------------------------------------------------ */
/* Signs                                                               */
/* ------------------------------------------------------------------ */
export function makeSignTexture(opts = {}) {
  const {
    title = 'EAST WING', sub = '', w = 768, h = 256,
    bgTop = '#0b1d15', bgBottom = '#07130e', fg = '#e8e1cf', subFg = '#b9b199',
    accent = '#b9975c', border = '#8c7a58', titleFamily = FONT_SERIF, subFamily = FONT_SANS,
    titleWeight = '700', showBorder = true, grunge = 0.55, seed = 11, smallTop = '',
  } = opts;
  const aniso = opts.aniso ?? 8;
  const c = makeCanvas(w, h);
  const x = c.getContext('2d');
  const rng = mulberry32(seed * 97 + 5);
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, bgTop);
  g.addColorStop(0.55, bgBottom);
  g.addColorStop(1, bgTop);
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  // enamel plate vignette
  radialBlob(x, w * 0.25, h * 0.18, w * 0.5, h * 0.55, 'rgba(255,255,255,ALPHA)', 0.06);

  if (showBorder) {
    x.strokeStyle = border;
    x.lineWidth = Math.max(4, h * 0.03);
    x.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h - h * 0.12);
    x.strokeStyle = 'rgba(0,0,0,0.65)';
    x.lineWidth = 2;
    x.strokeRect(h * 0.06 + 6, h * 0.06 + 6, w - h * 0.12 - 12, h - h * 0.12 - 12);
  }
  x.textAlign = 'center';
  x.textBaseline = 'middle';

  let titleY = h * 0.47;
  if (sub) titleY = h * 0.43;
  if (smallTop) {
    x.font = '600 ' + Math.round(h * 0.085) + 'px ' + subFamily;
    x.fillStyle = accent;
    drawSpaced(x, smallTop, w / 2, h * 0.2, h * 0.035);
    titleY = h * 0.52;
  }
  const spacing = title.length <= 8 ? h * 0.03 : h * 0.015;
  const size = fitFont(x, title, { maxWidth: w * 0.86, size: h * (sub ? 0.42 : 0.48), weight: titleWeight, family: titleFamily, spacing });
  x.font = titleWeight + ' ' + size + 'px ' + titleFamily;
  x.fillStyle = fg;
  drawSpaced(x, title, w / 2, titleY, spacing);
  if (sub) {
    x.font = '600 ' + Math.round(h * 0.115) + 'px ' + subFamily;
    x.fillStyle = subFg;
    drawSpaced(x, sub, w / 2, h * 0.76, h * 0.028);
    x.fillStyle = accent;
    x.fillRect(w / 2 - w * 0.09, h * 0.665, w * 0.18, Math.max(2, h * 0.012));
  }

  // weathered enamel: speckles, rust creeping from edges
  if (grunge > 0) {
    for (let i = 0; i < 90 * grunge; i++) {
      x.fillStyle = 'rgba(12,10,8,' + (0.08 + rng() * 0.22) + ')';
      const sx = rng() * w, sy = rng() * h;
      x.beginPath();
      x.ellipse(sx, sy, 1 + rng() * 5, 1 + rng() * 2.5, rng() * 3, 0, TAU);
      x.fill();
    }
    for (let i = 0; i < 6 * grunge; i++) {
      const corner = rng() > 0.5 ? 0 : w;
      radialBlob(x, corner + (rng() - 0.5) * 60, rng() > 0.5 ? 0 : h, 40 + rng() * 60, 26 + rng() * 50, 'rgba(70,38,18,ALPHA)', 0.4);
    }
    const vg = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.2, w / 2, h / 2, Math.max(w, h) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    x.fillStyle = vg;
    x.fillRect(0, 0, w, h);
    grain(x, w, h, rng, 10);
  }
  return toTexture(c, { aniso });
}

export function makeQuarantineSign(aniso = 8) {
  const W = 1536, H = 256;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(1717);
  x.fillStyle = '#0c0d0d';
  x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#161415');
  g.addColorStop(0.5, '#0a0b0c');
  g.addColorStop(1, '#141011');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);

  // hazard strips top & bottom
  for (const yy of [0, H - 26]) {
    x.save();
    x.beginPath();
    x.rect(0, yy, W, 26);
    x.clip();
    x.fillStyle = '#c7a028';
    x.fillRect(0, yy, W, 26);
    x.fillStyle = '#101110';
    for (let i = -2; i < 30; i++) {
      x.beginPath();
      x.moveTo(i * 56, yy + 26);
      x.lineTo(i * 56 + 34, yy);
      x.lineTo(i * 56 + 58, yy);
      x.lineTo(i * 56 + 24, yy + 26);
      x.closePath();
      x.fill();
    }
    x.restore();
  }

  // warning triangle icon left
  x.save();
  x.translate(120, H / 2 + 2);
  x.strokeStyle = '#ff3038';
  x.lineWidth = 9;
  x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(0, -64);
  x.lineTo(70, 58);
  x.lineTo(-70, 58);
  x.closePath();
  x.stroke();
  x.fillStyle = '#ff3038';
  x.font = '900 78px ' + FONT_SANS;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('!', 0, 16);
  x.restore();

  // main title
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = '#f2ead9';
  x.shadowColor = 'rgba(255,40,50,0.55)';
  x.shadowBlur = 18;
  const size = fitFont(x, 'QUARANTINE', { maxWidth: 840, size: 132, weight: '900', family: FONT_SANS, spacing: 10 });
  x.font = '900 ' + size + 'px ' + FONT_SANS;
  drawSpaced(x, 'QUARANTINE', 700, 102, 10);
  x.shadowBlur = 0;
  x.fillStyle = '#ff3a42';
  x.font = '700 46px ' + FONT_CJK;
  drawSpaced(x, '隔 离 区  ·  禁 止 通 行', 700, 186, 8);

  // right block: sector & status
  x.strokeStyle = 'rgba(255,58,66,0.8)';
  x.lineWidth = 4;
  x.strokeRect(1190, 62, 280, 132);
  x.fillStyle = '#c7a028';
  x.font = '700 30px ' + FONT_MONO;
  drawSpaced(x, 'SECTOR B-4 / EAST', 1330, 96, 2);
  x.fillStyle = '#f0e8d8';
  x.font = '900 44px ' + FONT_SANS;
  drawSpaced(x, 'LOCKDOWN', 1330, 150, 5);
  x.fillStyle = '#ff3a42';
  x.font = '600 21px ' + FONT_MONO;
  drawSpaced(x, 'NO ENTRY · USE OF FORCE AUTHORIZED', 1330, 214, 1);

  // grime
  for (let i = 0; i < 70; i++) {
    x.fillStyle = rng() > 0.5 ? 'rgba(8,8,8,' + (0.08 + rng() * 0.2) + ')' : 'rgba(120,92,52,' + (0.04 + rng() * 0.1) + ')';
    x.fillRect(rng() * W, 26 + rng() * (H - 52), 3 + rng() * 28, 1 + rng() * 6);
  }
  for (let i = 0; i < 8; i++) rustDrip(x, rng, 40 + rng() * (W - 80), 26, 40 + rng() * 90, 0.25 + rng() * 0.25);
  const vg = x.createLinearGradient(0, 0, W, 0);
  vg.addColorStop(0, 'rgba(0,0,0,0.55)');
  vg.addColorStop(0.08, 'rgba(0,0,0,0)');
  vg.addColorStop(0.92, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  x.fillStyle = vg;
  x.fillRect(0, 0, W, H);
  grain(x, W, H, rng, 11);
  return toTexture(c, { aniso });
}

export function makePlaqueTexture(aniso = 8) {
  const W = 1024, H = 384;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(808);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#5c5748');
  g.addColorStop(0.45, '#7a715b');
  g.addColorStop(1, '#474234');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  radialBlob(x, 250, 100, 360, 180, 'rgba(210,196,160,ALPHA)', 0.18);
  // stone speckle / veins
  for (let i = 0; i < 28; i++) {
    x.strokeStyle = rng() > 0.5 ? 'rgba(220,208,178,0.15)' : 'rgba(26,23,18,0.22)';
    x.lineWidth = 1 + rng() * 2;
    x.beginPath();
    let sx = rng() * W, sy = rng() * H;
    x.moveTo(sx, sy);
    for (let k = 0; k < 5; k++) {
      sx += (rng() - 0.5) * 120;
      sy += (rng() - 0.5) * 40;
      x.lineTo(sx, sy);
    }
    x.stroke();
  }
  // carved border
  x.strokeStyle = 'rgba(20,18,14,0.85)';
  x.lineWidth = 10;
  x.strokeRect(26, 26, W - 52, H - 52);
  x.strokeStyle = 'rgba(222,208,174,0.35)';
  x.lineWidth = 2;
  x.strokeRect(36, 36, W - 72, H - 72);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  // engraved text (dark with light lower offset)
  function engraved(text, y, size, weight, spacing, family) {
    x.font = weight + ' ' + size + 'px ' + family;
    x.fillStyle = 'rgba(226,214,182,0.32)';
    drawSpaced(x, text, W / 2 + 2, y + 3, spacing);
    x.fillStyle = 'rgba(24,21,16,0.92)';
    drawSpaced(x, text, W / 2, y, spacing);
  }
  engraved('RACCOON CITY POLICE DEPARTMENT', 128, 46, '800', 3, FONT_SERIF);
  engraved('EAST WING  ·  EST. 1969', 208, 40, '700', 8, FONT_SERIF);
  engraved('浣 熊 市 警 察 局  ·  东 翼', 286, 34, '700', 6, FONT_CJK);
  // grime
  radialBlob(x, 900, 330, 200, 110, 'rgba(20,20,14,ALPHA)', 0.45);
  radialBlob(x, 120, 40, 200, 100, 'rgba(14,14,10,ALPHA)', 0.35);
  grain(x, W, H, rng, 18);
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Window glass                                                        */
/* ------------------------------------------------------------------ */
export function makeWindowTexture(variant = 0, aniso = 8) {
  const W = 512, H = 1024;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(600 + variant * 71);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#020710');
  g.addColorStop(0.35, '#0a2034');
  g.addColorStop(0.7, '#1b4a68');
  g.addColorStop(1, '#071621');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // moon glow
  const mx = variant === 1 ? 340 : 190;
  const my = 290 + variant * 26;
  radialBlob(x, mx, my, 210, 210, 'rgba(196,232,250,ALPHA)', 0.85);
  radialBlob(x, mx, my, 70, 70, 'rgba(240,250,255,ALPHA)', 0.95);
  // clouds
  for (let i = 0; i < 22; i++) {
    radialBlob(x, rng() * W, 180 + rng() * 600, 90 + rng() * 160, 18 + rng() * 34, 'rgba(3,10,18,ALPHA)', 0.28 + rng() * 0.2);
  }
  // distant roofline
  x.fillStyle = 'rgba(2,7,11,0.8)';
  x.beginPath();
  x.moveTo(0, 690);
  x.lineTo(80, 640);
  x.lineTo(140, 660);
  x.lineTo(190, 590);
  x.lineTo(230, 610);
  x.lineTo(310, 560);
  x.lineTo(370, 630);
  x.lineTo(450, 580);
  x.lineTo(512, 630);
  x.lineTo(512, 1024);
  x.lineTo(0, 1024);
  x.closePath();
  x.fill();

  // dead branches reaching across the glass
  function branch(bx, by, ang, len, width, depth) {
    if (depth <= 0 || len < 8) return;
    const ex = bx + Math.cos(ang) * len;
    const ey = by + Math.sin(ang) * len;
    x.strokeStyle = 'rgba(2,6,9,0.92)';
    x.lineWidth = width;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(bx, by);
    x.quadraticCurveTo(bx + Math.cos(ang + 0.3) * len * 0.5, by + Math.sin(ang + 0.3) * len * 0.5, ex, ey);
    x.stroke();
    const n = 2 + (rng() > 0.6 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      branch(ex, ey, ang + (rng() - 0.5) * 1.2, len * (0.58 + rng() * 0.2), Math.max(0.8, width * 0.62), depth - 1);
    }
  }
  branch(20, H, -1.15 + variant * 0.1, 260, 14, 6);
  branch(W - 10, H * 0.98, -1.95 + variant * 0.08, 230, 11, 6);
  branch(W * 0.5, H, -1.55, 200, 9, 5);

  // gothic leading / mullions
  x.strokeStyle = 'rgba(2,5,8,0.97)';
  x.lineCap = 'butt';
  // outer
  x.lineWidth = 18;
  x.strokeRect(9, 9, W - 18, H - 18);
  // center mullion
  x.lineWidth = 16;
  x.beginPath();
  x.moveTo(W / 2, 0);
  x.lineTo(W / 2, H);
  x.stroke();
  // horizontal transoms
  x.lineWidth = 12;
  for (const fy of [0.565, 0.8]) {
    x.beginPath();
    x.moveTo(0, H * fy);
    x.lineTo(W, H * fy);
    x.stroke();
  }
  x.lineWidth = 7;
  for (const fx of [0.25, 0.75]) {
    x.beginPath();
    x.moveTo(W * fx, H * 0.565);
    x.lineTo(W * fx, H);
    x.stroke();
  }
  // pointed arch tracery
  x.lineWidth = 12;
  x.beginPath();
  x.moveTo(0, H * 0.565);
  x.quadraticCurveTo(W * 0.16, H * 0.28, W * 0.5, H * 0.06);
  x.quadraticCurveTo(W * 0.84, H * 0.28, W, H * 0.565);
  x.stroke();
  x.lineWidth = 8;
  x.beginPath();
  x.moveTo(W * 0.5, H * 0.06);
  x.lineTo(W * 0.5, H * 0.565);
  x.stroke();
  x.beginPath();
  x.arc(W * 0.5, H * 0.33, 78, 0, TAU);
  x.stroke();
  // little trefoils
  for (const fx of [0.25, 0.75]) {
    x.beginPath();
    x.arc(W * fx, H * 0.22, 40, 0, TAU);
    x.stroke();
  }
  // rain streak frosting at edges
  const eg = x.createRadialGradient(W / 2, H * 0.45, W * 0.2, W / 2, H * 0.45, H * 0.64);
  eg.addColorStop(0, 'rgba(3,9,14,0)');
  eg.addColorStop(1, 'rgba(3,9,14,0.72)');
  x.fillStyle = eg;
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) {
    const sx = rng() * W, sy = rng() * H * 0.7;
    const sg = x.createLinearGradient(0, sy, 0, sy + 120);
    sg.addColorStop(0, 'rgba(165,206,230,0.0)');
    sg.addColorStop(0.4, 'rgba(165,206,230,' + (0.05 + rng() * 0.12) + ')');
    sg.addColorStop(1, 'rgba(165,206,230,0)');
    x.fillStyle = sg;
    x.fillRect(sx, sy, 1 + rng() * 2, 120);
  }
  grain(x, W, H, rng, 8);
  return toTexture(c, { aniso });
}

export function makeReflectionTexture(aniso = 4) {
  // mirrored night sky for wet-floor reflection streaks
  const W = 256, H = 512;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(11);
  x.fillStyle = '#071622';
  x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(38,96,132,0.55)');
  g.addColorStop(0.45, 'rgba(14,42,64,0.4)');
  g.addColorStop(1, 'rgba(3,9,15,0.95)');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  radialBlob(x, W * 0.4, H * 0.26, 90, 120, 'rgba(195,230,248,ALPHA)', 0.8);
  x.strokeStyle = 'rgba(2,6,10,0.85)';
  x.lineWidth = 6;
  x.strokeRect(6, 6, W - 12, H - 12);
  x.lineWidth = 5;
  x.beginPath();
  x.moveTo(W / 2, 0);
  x.lineTo(W / 2, H);
  x.moveTo(0, H * 0.56);
  x.lineTo(W, H * 0.56);
  x.moveTo(0, H * 0.8);
  x.lineTo(W, H * 0.8);
  x.stroke();
  // vertical smear blur
  x.globalAlpha = 0.16;
  for (let i = 0; i < 16; i++) x.drawImage(c, 0, rng() * H, W, H, 0, 0, W, H);
  x.globalAlpha = 1;
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Portraits                                                           */
/* ------------------------------------------------------------------ */
export function makePortraitTexture(variant = 0, aniso = 8) {
  const W = 512, H = 640;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(900 + variant * 53);
  // background
  const bg = x.createRadialGradient(W * 0.52, H * 0.34, 30, W * 0.5, H * 0.45, W * 0.86);
  bg.addColorStop(0, variant === 2 ? '#55452c' : '#403822');
  bg.addColorStop(0.55, '#1e1c14');
  bg.addColorStop(1, '#070806');
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  // drapery hint
  radialBlob(x, 90, 110, 150, 240, 'rgba(96,28,20,ALPHA)', 0.40);
  radialBlob(x, 450, 500, 180, 220, 'rgba(10,10,8,ALPHA)', 0.6);

  const cx = W * 0.5;
  // torso / coat
  x.fillStyle = variant === 1 ? '#131313' : '#14110d';
  x.beginPath();
  x.moveTo(30, H);
  x.bezierCurveTo(50, 470, 150, 410, 208, 388);
  x.lineTo(cx - 42, 352);
  x.lineTo(cx + 42, 352);
  x.lineTo(304, 388);
  x.bezierCurveTo(372, 410, 470, 470, 490, H);
  x.closePath();
  x.fill();
  // coat highlight
  const cg = x.createLinearGradient(100, 420, 420, 560);
  cg.addColorStop(0, 'rgba(110,92,60,0.35)');
  cg.addColorStop(0.45, 'rgba(40,34,24,0.05)');
  cg.addColorStop(1, 'rgba(0,0,0,0.3)');
  x.fillStyle = cg;
  x.beginPath();
  x.moveTo(90, 470);
  x.bezierCurveTo(170, 420, 300, 420, 400, 470);
  x.lineTo(450, 600);
  x.lineTo(60, 600);
  x.closePath();
  x.fill();

  if (variant === 1) {
    // dress neckline
    x.fillStyle = '#3a2c22';
    x.beginPath();
    x.moveTo(cx - 66, 380);
    x.quadraticCurveTo(cx, 470, cx + 66, 380);
    x.lineTo(cx + 44, 352);
    x.lineTo(cx - 44, 352);
    x.closePath();
    x.fill();
    x.strokeStyle = 'rgba(180,150,100,0.55)';
    x.lineWidth = 4;
    x.beginPath();
    x.arc(cx, 402, 34, 0.15, Math.PI - 0.15);
    x.stroke();
  } else {
    // collar & cravat
    x.fillStyle = '#b9ad92';
    x.beginPath();
    x.moveTo(cx - 48, 356);
    x.lineTo(cx - 82, 420);
    x.lineTo(cx, 448);
    x.lineTo(cx + 82, 420);
    x.lineTo(cx + 48, 356);
    x.closePath();
    x.fill();
    x.fillStyle = '#0c0a08';
    x.beginPath();
    x.moveTo(cx - 22, 372);
    x.lineTo(cx, 432);
    x.lineTo(cx + 22, 372);
    x.lineTo(cx + 12, 350);
    x.lineTo(cx - 12, 350);
    x.closePath();
    x.fill();
  }
  // neck
  x.fillStyle = '#8e795d';
  x.fillRect(cx - 30, 316, 60, 66);
  x.fillStyle = 'rgba(10,8,6,0.35)';
  x.fillRect(cx - 30, 344, 60, 20);

  // hair / headwear behind face
  x.fillStyle = variant === 1 ? '#2a1c12' : variant === 2 ? '#141210' : '#3e3529';
  x.beginPath();
  if (variant === 1) x.ellipse(cx, 226, 96, 122, 0, 0, TAU);
  else x.ellipse(cx, 212, 86, 104, 0, 0, TAU);
  x.fill();

  // face
  const fg = x.createRadialGradient(cx - 22, 220, 10, cx, 240, 100);
  fg.addColorStop(0, variant === 2 ? '#caa98a' : '#c8ac88');
  fg.addColorStop(0.6, '#9e8264');
  fg.addColorStop(1, '#5a4432');
  x.fillStyle = fg;
  x.beginPath();
  x.ellipse(cx, 242, 64, 84, 0, 0, TAU);
  x.fill();
  // jaw shading
  radialBlob(x, cx + 34, 268, 58, 82, 'rgba(20,12,8,ALPHA)', 0.5);
  radialBlob(x, cx - 28, 196, 42, 58, 'rgba(244,222,186,ALPHA)', 0.22);

  if (variant !== 1) {
    // sideburns / hair over forehead
    x.fillStyle = variant === 2 ? '#1c1814' : '#463c2e';
    x.beginPath();
    x.ellipse(cx - 50, 190, 26, 66, 0.2, 0, TAU);
    x.ellipse(cx + 50, 190, 26, 66, -0.2, 0, TAU);
    x.fill();
    x.beginPath();
    x.ellipse(cx, 162, 70, 32, 0, 0, TAU);
    x.fill();
  } else {
    // hair parted center
    x.fillStyle = '#2a1c12';
    x.beginPath();
    x.ellipse(cx, 162, 74, 36, 0, 0, TAU);
    x.fill();
    x.beginPath();
    x.moveTo(cx, 150);
    x.quadraticCurveTo(cx - 80, 180, cx - 58, 280);
    x.quadraticCurveTo(cx - 54, 210, cx, 166);
    x.quadraticCurveTo(cx + 54, 210, cx + 58, 280);
    x.quadraticCurveTo(cx + 80, 180, cx, 150);
    x.fill();
    // pendant
    x.fillStyle = 'rgba(196,160,95,0.9)';
    x.beginPath();
    x.arc(cx, 414, 7, 0, TAU);
    x.fill();
  }

  // brows & eye sockets (chiaroscuro)
  x.strokeStyle = 'rgba(18,12,9,0.9)';
  x.lineWidth = 7;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(cx - 46, 232);
  x.quadraticCurveTo(cx - 27, 222, cx - 10, 230);
  x.moveTo(cx + 10, 230);
  x.quadraticCurveTo(cx + 27, 222, cx + 46, 232);
  x.stroke();
  // eyes
  for (const s of [-1, 1]) {
    radialBlob(x, cx + s * 26, 248, 22, 14, 'rgba(10,7,6,ALPHA)', 0.72);
    x.fillStyle = 'rgba(216,200,168,0.85)';
    x.beginPath();
    x.ellipse(cx + s * 26, 248, 11, 4.5, 0, 0, TAU);
    x.fill();
    x.fillStyle = '#0a0705';
    x.beginPath();
    x.arc(cx + s * 26, 248, 4.5, 0, TAU);
    x.fill();
    x.fillStyle = 'rgba(255,240,210,0.8)';
    x.beginPath();
    x.arc(cx + s * 26 - 2, 246.5, 1.3, 0, TAU);
    x.fill();
  }
  // nose
  x.strokeStyle = 'rgba(40,26,18,0.65)';
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(cx + 2, 252);
  x.quadraticCurveTo(cx + 8, 282, cx - 2, 292);
  x.quadraticCurveTo(cx - 12, 296, cx - 18, 288);
  x.stroke();
  // mouth
  x.strokeStyle = 'rgba(52,24,20,0.9)';
  x.lineWidth = 6;
  x.beginPath();
  x.moveTo(cx - 28, 316);
  x.quadraticCurveTo(cx, 306, cx + 28, 316);
  x.quadraticCurveTo(cx, 322, cx - 28, 316);
  x.stroke();
  if (variant === 0) {
    // moustache
    x.strokeStyle = 'rgba(38,30,24,0.9)';
    x.lineWidth = 10;
    x.beginPath();
    x.moveTo(cx - 36, 304);
    x.quadraticCurveTo(cx - 12, 294, cx, 300);
    x.quadraticCurveTo(cx + 12, 294, cx + 36, 304);
    x.stroke();
  }
  if (variant === 2) {
    // long beard
    x.fillStyle = 'rgba(36,30,24,0.75)';
    x.beginPath();
    x.moveTo(cx - 48, 292);
    x.quadraticCurveTo(cx, 460, cx + 48, 292);
    x.quadraticCurveTo(cx + 30, 356, cx, 344);
    x.quadraticCurveTo(cx - 30, 356, cx - 48, 292);
    x.fill();
  }

  // varnish yellowing + vignette
  const vg = x.createRadialGradient(cx, H * 0.45, 120, cx, H * 0.45, 430);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(4,4,3,0.82)');
  x.fillStyle = vg;
  x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(102,74,28,0.12)';
  x.fillRect(0, 0, W, H);
  // craquelure
  for (let i = 0; i < 70; i++) {
    x.strokeStyle = 'rgba(10,8,6,' + (0.12 + rng() * 0.18) + ')';
    x.lineWidth = 0.7 + rng() * 0.7;
    x.beginPath();
    let sx = rng() * W, sy = rng() * H;
    x.moveTo(sx, sy);
    for (let k = 0; k < 3; k++) {
      sx += (rng() - 0.5) * 44;
      sy += (rng() - 0.5) * 44;
      x.lineTo(sx, sy);
    }
    x.stroke();
  }
  // scratches
  for (let i = 0; i < 3; i++) {
    x.strokeStyle = 'rgba(230,214,180,0.25)';
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(rng() * W, rng() * H);
    x.lineTo(rng() * W, rng() * H);
    x.stroke();
  }
  grain(x, W, H, rng, 14);
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Blood decals                                                        */
/* ------------------------------------------------------------------ */
export function makeBloodWritingTexture(aniso = 8) {
  const W = 1024, H = 512;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(666);

  function bloodyText(text, cx, cy, fontSpec, strokeW = 3, spacing = 0, angle = 0) {
    x.save();
    x.translate(cx, cy);
    x.rotate(angle);
    x.font = fontSpec;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    // repeated smeared passes
    for (let pass = 0; pass < 5; pass++) {
      x.save();
      x.translate((rng() - 0.5) * 6, (rng() - 0.5) * 5);
      const alpha = pass === 0 ? 0.86 : 0.28;
      x.fillStyle = pass < 2 ? 'rgba(92,9,8,' + alpha + ')' : 'rgba(124,15,12,' + (alpha * 0.7) + ')';
      x.shadowColor = 'rgba(30,2,2,0.8)';
      x.shadowBlur = 6;
      if (spacing > 0) drawSpaced(x, text, 0, 0, spacing);
      else x.fillText(text, 0, 0);
      x.restore();
    }
    x.restore();
  }

  // top line
  bloodyText("DON'T OPEN", W * 0.5, 150, '900 148px ' + FONT_SANS, 2, 10, -0.028);
  // Chinese line
  bloodyText('别 开 门', W * 0.5, 330, '900 168px ' + FONT_CJK, 2, 22, 0.018);

  // drips from the letters
  for (let i = 0; i < 46; i++) {
    const dx = 90 + rng() * (W - 180);
    const dy = 180 + rng() * 170;
    const len = 16 + rng() * 100;
    const wd = 2 + rng() * 7;
    const g = x.createLinearGradient(0, dy, 0, dy + len);
    g.addColorStop(0, 'rgba(94,10,8,0.9)');
    g.addColorStop(0.7, 'rgba(75,8,7,0.75)');
    g.addColorStop(1, 'rgba(58,6,5,0.95)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(dx - wd * 0.5, dy);
    x.lineTo(dx + wd * 0.5, dy);
    x.quadraticCurveTo(dx + wd * 0.7, dy + len * 0.8, dx, dy + len);
    x.quadraticCurveTo(dx - wd * 0.7, dy + len * 0.8, dx - wd * 0.5, dy);
    x.fill();
  }
  // splatter
  for (let i = 0; i < 90; i++) {
    const sx = 30 + rng() * (W - 60), sy = 40 + rng() * (H - 80);
    x.fillStyle = 'rgba(86,9,8,' + (0.35 + rng() * 0.5) + ')';
    x.beginPath();
    x.ellipse(sx, sy, 1 + rng() * 5, 1 + rng() * 10, rng() * 3, 0, TAU);
    x.fill();
  }
  // palm drag smears
  for (let k = 0; k < 4; k++) {
    const sx = 430 + rng() * 180, sy = 372;
    x.strokeStyle = 'rgba(88,10,8,0.32)';
    x.lineWidth = 12 + rng() * 12;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(sx, sy);
    x.quadraticCurveTo(sx + (rng() - 0.5) * 30, sy + 60, sx + (rng() - 0.5) * 40, sy + 100 + rng() * 26);
    x.stroke();
  }
  return toTexture(c, { aniso });
}

export function makeHandprintTexture(aniso = 8, seed = 1) {
  const W = 256, H = 320;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(seed * 37 + 5);
  x.fillStyle = 'rgba(84,9,8,0.86)';
  // palm
  x.beginPath();
  x.ellipse(128, 205, 54, 66, 0.05, 0, TAU);
  x.fill();
  // heel of palm
  x.beginPath();
  x.ellipse(100, 248, 34, 40, -0.2, 0, TAU);
  x.fill();
  // fingers
  const fingers = [
    [64, 146, -0.28, 64, 17], [94, 112, -0.12, 78, 18], [132, 102, 0.03, 86, 19], [169, 116, 0.17, 76, 18], [200, 154, 0.42, 58, 16],
  ];
  for (const [fx, fy, ang, len, rad] of fingers) {
    x.save();
    x.translate(fx, fy);
    x.rotate(ang + (rng() - 0.5) * 0.15);
    x.beginPath();
    x.ellipse(0, -len * 0.42, rad, len * 0.5, 0, 0, TAU);
    x.fill();
    x.restore();
  }
  // drag smear downward
  const g = x.createLinearGradient(0, 250, 0, H);
  g.addColorStop(0, 'rgba(84,9,8,0.55)');
  g.addColorStop(1, 'rgba(84,9,8,0)');
  x.fillStyle = g;
  for (let i = 0; i < 5; i++) {
    const sx = 78 + i * 24 + (rng() - 0.5) * 12;
    x.beginPath();
    x.moveTo(sx - 8, 258);
    x.lineTo(sx + 8, 258);
    x.quadraticCurveTo(sx + 12 + (rng() - 0.5) * 20, 292, sx + (rng() - 0.5) * 30, 310);
    x.quadraticCurveTo(sx - 10, 290, sx - 8, 258);
    x.fill();
  }
  // texture loss
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 55; i++) {
    x.fillStyle = 'rgba(0,0,0,' + (0.12 + rng() * 0.25) + ')';
    x.beginPath();
    x.ellipse(rng() * W, rng() * H, 2 + rng() * 9, 1 + rng() * 4, rng() * 3, 0, TAU);
    x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  return toTexture(c, { aniso });
}

export function makeBloodPoolTexture(aniso = 8) {
  const S = 512;
  const c = makeCanvas(S, S);
  const x = c.getContext('2d');
  const rng = mulberry32(909);
  x.clearRect(0, 0, S, S);
  // irregular merged lobes
  for (let i = 0; i < 28; i++) {
    const ang = rng() * TAU;
    const dist = rng() * 130;
    const px = S / 2 + Math.cos(ang) * dist;
    const py = S / 2 + Math.sin(ang) * dist * 0.8;
    const rx = 45 + rng() * 95;
    const g = x.createRadialGradient(px, py, rx * 0.2, px, py, rx);
    g.addColorStop(0, 'rgba(62,4,5,0.95)');
    g.addColorStop(0.7, 'rgba(52,3,4,0.85)');
    g.addColorStop(0.9, 'rgba(34,2,3,0.6)');
    g.addColorStop(1, 'rgba(24,2,3,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(px, py, rx, 0, TAU);
    x.fill();
  }
  // specular sheen streaks
  x.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 10; i++) {
    radialBlob(x, 140 + rng() * 230, 150 + rng() * 200, 40 + rng() * 60, 14 + rng() * 22, 'rgba(156,42,36,ALPHA)', 0.3, rng() * 2);
  }
  x.globalCompositeOperation = 'source-over';
  // droplets
  for (let i = 0; i < 30; i++) {
    const ang = rng() * TAU;
    const dist = 190 + rng() * 50;
    x.fillStyle = 'rgba(64,5,5,' + (0.6 + rng() * 0.3) + ')';
    x.beginPath();
    x.ellipse(S / 2 + Math.cos(ang) * dist, S / 2 + Math.sin(ang) * dist * 0.8, 2 + rng() * 9, 2 + rng() * 6, ang, 0, TAU);
    x.fill();
  }
  return toTexture(c, { aniso });
}

export function makeDragMarkTexture(aniso = 8) {
  const W = 256, H = 1024;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(321);
  x.clearRect(0, 0, W, H);
  // two dragged leg/body streaks
  for (let s = 0; s < 3; s++) {
    const cx = 82 + s * 46 + (rng() - 0.5) * 12;
    for (let y = 30; y < H - 40; y += 26) {
      const w = 22 + rng() * 30;
      const off = Math.sin(y * 0.012 + s) * 14 + (rng() - 0.5) * 10;
      const g = x.createRadialGradient(cx + off, y, 4, cx + off, y, w);
      g.addColorStop(0, 'rgba(70,6,6,' + (0.28 + rng() * 0.25) + ')');
      g.addColorStop(0.65, 'rgba(50,5,5,' + (0.16 + rng() * 0.16) + ')');
      g.addColorStop(1, 'rgba(40,4,4,0)');
      x.fillStyle = g;
      x.beginPath();
      x.ellipse(cx + off, y, w * 0.7, w * 1.3, 0, 0, TAU);
      x.fill();
    }
  }
  // broken swirls / drag marks
  x.strokeStyle = 'rgba(78,8,7,0.22)';
  x.lineWidth = 14;
  x.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const sx = 50 + rng() * 160, sy = 60 + rng() * (H - 120);
    x.beginPath();
    x.moveTo(sx, sy);
    x.quadraticCurveTo(sx + (rng() - 0.5) * 80, sy + 40, sx + (rng() - 0.5) * 40, sy + 100);
    x.stroke();
  }
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Papers & posters                                                    */
/* ------------------------------------------------------------------ */
export function makePaperTexture(kind = 'blank', aniso = 8) {
  const W = 256, H = 320;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(400 + kind.length * 7);
  if (kind === 'typed') {
    x.fillStyle = '#dfd5bd';
    x.fillRect(0, 0, W, H);
    radialBlob(x, 200, 60, 110, 120, 'rgba(92,66,32,ALPHA)', 0.22);
    radialBlob(x, 40, 280, 100, 90, 'rgba(92,66,32,ALPHA)', 0.18);
    x.fillStyle = '#1b1a18';
    x.font = '700 17px ' + FONT_MONO;
    x.textBaseline = 'top';
    const lines = [
      'R.P.D. // EAST WING', '', 'INCIDENT REPORT 09-29', 'OFFICER: [REDACTED]', '', '03:17 — THE LIGHTS ARE', 'STILL ON. THE DOORS', 'ARE CHAINED FROM', 'THE INSIDE.', '', 'IT ANSWERS WHEN YOU', 'KNOCK. DO NOT KNOCK.', '', 'DO NOT LET IT FINISH', 'THE SENTENCE.',
    ];
    lines.forEach((ln, i) => x.fillText(ln, 24, 28 + i * 18));
    // red stamp
    x.save();
    x.translate(180, 250);
    x.rotate(-0.18);
    x.strokeStyle = 'rgba(140,26,22,0.7)';
    x.lineWidth = 4;
    x.strokeRect(-58, -20, 116, 38);
    x.fillStyle = 'rgba(140,26,22,0.75)';
    x.font = '900 17px ' + FONT_SANS;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('QUARANTINED', 0, 0);
    x.restore();
    radialBlob(x, 88, 200, 34, 26, 'rgba(92,10,8,ALPHA)', 0.55);
  } else {
    x.fillStyle = '#d9d0ba';
    x.fillRect(0, 0, W, H);
    radialBlob(x, 180, 70, 120, 130, 'rgba(104,78,40,ALPHA)', 0.25);
    x.strokeStyle = 'rgba(60,54,40,0.45)';
    x.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      x.beginPath();
      x.moveTo(26, 70 + i * 26);
      x.lineTo(230 - rng() * 60, 70 + i * 26);
      x.stroke();
    }
    x.fillStyle = 'rgba(32,28,22,0.8)';
    x.font = '700 20px ' + FONT_SERIF;
    x.fillText('EAST WING', 26, 44);
  }
  // folds & wear
  x.strokeStyle = 'rgba(70,58,38,0.22)';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(0, H / 2);
  x.lineTo(W, H / 2);
  x.moveTo(W / 2, 0);
  x.lineTo(W / 2, H);
  x.stroke();
  grain(x, W, H, rng, 12);
  return toTexture(c, { aniso });
}

export function makePosterTexture(kind = 'missing', aniso = 8) {
  const W = 384, H = 512;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(kind.length * 113 + 7);
  x.fillStyle = '#d6ccb4';
  x.fillRect(0, 0, W, H);
  radialBlob(x, 330, 60, 130, 140, 'rgba(108,82,44,ALPHA)', 0.3);
  radialBlob(x, 40, 470, 140, 110, 'rgba(108,82,44,ALPHA)', 0.28);
  x.textAlign = 'center';
  x.textBaseline = 'middle';

  if (kind === 'missing') {
    x.fillStyle = '#16130f';
    x.font = '700 15px ' + FONT_SANS;
    drawSpaced(x, 'RACCOON CITY POLICE DEPARTMENT', W / 2, 32, 2);
    x.fillStyle = '#8d1715';
    x.font = '900 82px ' + FONT_SERIF;
    x.fillText('MISSING', W / 2, 102);
    x.fillStyle = '#17140f';
    x.fillRect(44, 152, W - 88, 250);
    // silhouette
    x.fillStyle = '#59544a';
    x.beginPath();
    x.ellipse(W / 2, 240, 52, 64, 0, 0, TAU);
    x.fill();
    x.beginPath();
    x.moveTo(84, 402);
    x.quadraticCurveTo(110, 316, W / 2, 306);
    x.quadraticCurveTo(W - 110, 316, W - 84, 402);
    x.fill();
    // face hint
    x.fillStyle = '#3b372f';
    x.beginPath();
    x.ellipse(W / 2 - 18, 236, 6, 4, 0, 0, TAU);
    x.ellipse(W / 2 + 18, 236, 6, 4, 0, 0, TAU);
    x.fill();
    x.fillStyle = '#16130f';
    x.font = '800 27px ' + FONT_SANS;
    drawSpaced(x, 'ELENA MARSH', W / 2, 428, 3);
    x.font = '600 14px ' + FONT_SANS;
    x.fillStyle = '#3a3328';
    drawSpaced(x, 'LAST SEEN · EAST WING · 09.27', W / 2, 456, 1.5);
    drawSpaced(x, 'IF SEEN, DO NOT APPROACH. CALL R.P.D.', W / 2, 478, 0.5);
    // tear tabs
    x.strokeStyle = 'rgba(20,18,14,0.55)';
    x.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      x.strokeRect(24 + i * 42, 490, 42, 22);
      x.fillStyle = 'rgba(20,18,14,0.55)';
      x.font = '600 9px ' + FONT_MONO;
      x.fillText('R.P.D.', 45 + i * 42, 502);
    }
  } else if (kind === 'curfew') {
    x.fillStyle = '#1a1713';
    x.fillRect(0, 0, W, 78);
    x.fillStyle = '#e4dbc4';
    x.font = '800 19px ' + FONT_SERIF;
    drawSpaced(x, 'CITY OF RACCOON', W / 2, 30, 4);
    x.font = '600 12px ' + FONT_SANS;
    drawSpaced(x, 'OFFICE OF CIVIL DEFENSE', W / 2, 56, 3);
    x.fillStyle = '#181511';
    x.font = '900 60px ' + FONT_SERIF;
    x.fillText('CURFEW', W / 2, 132);
    x.fillText('ORDER', W / 2, 190);
    x.fillRect(46, 226, W - 92, 3);
    x.textAlign = 'left';
    x.font = '500 15px ' + FONT_SERIF;
    const body = [
      'All residents within the East Ward are',
      'ordered to remain indoors after 20:00.',
      'Do not open doors to persons who do not',
      'answer when spoken to.',
      '',
      'Report any family member exhibiting',
      'pallor, confusion, or unusual hunger to',
      'the nearest quarantine checkpoint.',
      '',
      'By order of the Emergency Committee.',
    ];
    body.forEach((ln, i) => x.fillText(ln, 44, 256 + i * 21));
    // red stamp
    x.save();
    x.translate(250, 430);
    x.rotate(-0.16);
    x.strokeStyle = 'rgba(150,24,20,0.74)';
    x.lineWidth = 5;
    x.strokeRect(-118, -40, 236, 80);
    x.fillStyle = 'rgba(150,24,20,0.8)';
    x.textAlign = 'center';
    x.font = '900 42px ' + FONT_SANS;
    x.fillText('QUARANTINE', 0, -2);
    x.font = '700 18px ' + FONT_CJK;
    x.fillText('封 锁 令 · 禁 止 外 出', 0, 26);
    x.restore();
  } else if (kind === 'cdc') {
    x.fillStyle = '#8f1a17';
    x.fillRect(0, 0, W, 88);
    x.fillStyle = '#efe6d2';
    x.font = '900 26px ' + FONT_SANS;
    drawSpaced(x, 'EMERGENCY NOTICE', W / 2, 32, 2);
    x.font = '600 13px ' + FONT_SANS;
    drawSpaced(x, 'SPENCER COUNTY HEALTH AUTHORITY', W / 2, 62, 2);
    x.fillStyle = '#181511';
    x.font = '900 34px ' + FONT_SANS;
    x.fillText('IF YOU HAVE BEEN', W / 2, 128);
    x.fillStyle = '#8f1a17';
    x.font = '900 46px ' + FONT_SANS;
    x.fillText('BITTEN', W / 2, 178);
    x.fillStyle = '#181511';
    x.font = '900 30px ' + FONT_SANS;
    x.fillText('OR EXPOSED:', W / 2, 222);
    x.font = '600 17px ' + FONT_SANS;
    x.textAlign = 'left';
    const lines = [
      '1. Isolate yourself immediately.',
      '2. Do not contact family members.',
      '3. Remain calm. Symptoms may include',
      '    fever, seizures, and tissue necrosis.',
      '4. Do not approach anyone displaying',
      '    aggressive or unresponsive behavior.',
      '5. Await containment teams. There is',
      '    no confirmed treatment.',
    ];
    lines.forEach((ln, i) => x.fillText(ln, 34, 262 + i * 24));
    x.fillStyle = '#8f1a17';
    x.textAlign = 'center';
    x.font = '900 24px ' + FONT_SANS;
    x.fillText('THEY ARE NOT YOUR FAMILY ANYMORE.', W / 2, 482);
  } else {
    // hand-drawn floor plan
    x.fillStyle = '#16130f';
    x.font = '700 18px ' + FONT_MONO;
    x.fillText('EAST WING — LEVEL B', W / 2, 34);
    x.strokeStyle = '#28231b';
    x.lineWidth = 3;
    x.strokeRect(48, 80, W - 96, 330);
    // corridor
    x.strokeRect(110, 110, 164, 270);
    // rooms
    x.strokeRect(54, 110, 56, 80);
    x.strokeRect(54, 200, 56, 70);
    x.strokeRect(54, 282, 56, 94);
    x.strokeRect(274, 110, 56, 80);
    x.strokeRect(274, 200, 56, 82);
    x.strokeRect(274, 292, 56, 88);
    x.fillStyle = '#28231b';
    x.font = '700 11px ' + FONT_MONO;
    x.fillText('SAVE', 72, 154);
    x.fillText('MORGUE', 282, 244);
    x.fillText('QUAR.', 282, 340);
    x.fillText('N', 330, 46);
    // red marks
    x.strokeStyle = 'rgba(150,24,20,0.8)';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(302, 320);
    x.lineTo(322, 340);
    x.moveTo(322, 320);
    x.lineTo(302, 340);
    x.stroke();
    x.fillStyle = 'rgba(150,24,20,0.85)';
    x.font = '700 16px ' + FONT_MONO;
    x.fillText('DO NOT GO HERE', W / 2, 386);
    x.beginPath();
    x.moveTo(192, 380);
    x.lineTo(300, 330);
    x.stroke();
  }
  // wear / folds
  x.strokeStyle = 'rgba(70,58,38,0.18)';
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(0, H / 2);
  x.lineTo(W, H / 2);
  x.stroke();
  for (let i = 0; i < 14; i++) {
    x.fillStyle = 'rgba(92,72,42,' + (0.05 + rng() * 0.12) + ')';
    x.fillRect(rng() * W, rng() * H, 4 + rng() * 20, 3 + rng() * 10);
  }
  grain(x, W, H, rng, 12);
  return toTexture(c, { aniso });
}

/* ------------------------------------------------------------------ */
/* Small textures                                                      */
/* ------------------------------------------------------------------ */
export function makeGlowTexture() {
  const S = 128;
  const c = makeCanvas(S, S);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.32)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.08)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  return toTexture(c, { srgb: false });
}

export function makeDustTexture() {
  const S = 64;
  const c = makeCanvas(S, S);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,248,232,1)');
  g.addColorStop(0.25, 'rgba(255,244,220,0.62)');
  g.addColorStop(0.6, 'rgba(255,240,210,0.14)');
  g.addColorStop(1, 'rgba(255,235,200,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  return toTexture(c, { srgb: false });
}

export function makeFarWallTexture(aniso = 8) {
  const W = 1024, H = 640;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(2468);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#131b18');
  g.addColorStop(0.4, '#222d28');
  g.addColorStop(1, '#101714');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // concrete panels
  for (let i = 0; i < 4; i++) {
    const px = 40 + i * 246;
    x.strokeStyle = 'rgba(5,8,7,0.75)';
    x.lineWidth = 8;
    x.strokeRect(px, 40, 226, H - 80);
    x.strokeStyle = 'rgba(122,142,132,0.12)';
    x.lineWidth = 2;
    x.strokeRect(px + 10, 50, 206, H - 100);
  }
  // rivets
  for (let i = 0; i < 4; i++) {
    for (let yy = 70; yy < H; yy += 100) {
      for (const dx of [18, 208]) {
        x.fillStyle = 'rgba(8,10,10,0.8)';
        x.beginPath();
        x.arc(40 + i * 246 + dx, yy, 5, 0, TAU);
        x.fill();
        x.fillStyle = 'rgba(140,152,142,0.24)';
        x.beginPath();
        x.arc(40 + i * 246 + dx - 1.5, yy - 1.5, 2, 0, TAU);
        x.fill();
      }
    }
  }
  for (let i = 0; i < 24; i++) rustDrip(x, rng, rng() * W, 40 + rng() * 300, 60 + rng() * 200, 0.2 + rng() * 0.3);
  for (let i = 0; i < 20; i++) radialBlob(x, rng() * W, rng() * H, 60 + rng() * 100, 40 + rng() * 100, 'rgba(6,9,8,ALPHA)', 0.32);
  // giant stenciled B4
  x.save();
  x.globalAlpha = 0.16;
  x.fillStyle = '#d8cfb8';
  x.font = '900 190px ' + FONT_SANS;
  x.textAlign = 'center';
  x.fillText('B-4', 150, 220);
  x.restore();
  grain(x, W, H, rng, 14);
  return toTexture(c, { aniso });
}

export function makeBarrelTexture(aniso = 8) {
  const W = 512, H = 512;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const rng = mulberry32(147);
  x.fillStyle = '#b08c22';
  x.fillRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#8f7120');
  g.addColorStop(0.22, '#c7a233');
  g.addColorStop(0.5, '#b38f26');
  g.addColorStop(0.8, '#8f7020');
  g.addColorStop(1, '#6b5218');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  // label panel centered (appears on one side only; cylinder wraps)
  x.fillStyle = '#e3dcc6';
  x.fillRect(170, 120, 172, 250);
  x.strokeStyle = '#151512';
  x.lineWidth = 6;
  x.strokeRect(176, 126, 160, 238);
  x.fillStyle = '#151512';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = '900 34px ' + FONT_SANS;
  x.fillText('BIOHAZARD', 256, 162);
  // biohazard-ish trefoil
  x.save();
  x.translate(256, 248);
  x.strokeStyle = '#151512';
  x.lineWidth = 9;
  for (let i = 0; i < 3; i++) {
    x.save();
    x.rotate((i * TAU) / 3);
    x.beginPath();
    x.arc(0, -30, 30, 0.25, Math.PI - 0.25);
    x.stroke();
    x.restore();
  }
  x.beginPath();
  x.arc(0, 0, 16, 0, TAU);
  x.fillStyle = '#151512';
  x.fill();
  x.restore();
  x.fillStyle = '#151512';
  x.font = '700 17px ' + FONT_SANS;
  x.fillText('BIOHAZARD', 256, 330);
  x.font = '600 14px ' + FONT_SANS;
  x.fillText('R.P.D. EVIDENCE', 256, 350);
  // rust, scratches, drips
  for (let i = 0; i < 24; i++) rustDrip(x, rng, rng() * W, rng() * H * 0.8, 40 + rng() * 100, 0.25 + rng() * 0.3);
  for (let i = 0; i < 40; i++) {
    x.fillStyle = rng() > 0.5 ? 'rgba(30,22,10,' + (0.1 + rng() * 0.25) + ')' : 'rgba(220,190,90,' + (0.05 + rng() * 0.1) + ')';
    x.fillRect(rng() * W, rng() * H, 2 + rng() * 30, 1 + rng() * 5);
  }
  grain(x, W, H, rng, 16);
  return toTexture(c, { aniso });
}

export function makeMorgueGlowTexture(aniso = 8) {
  const W = 256, H = 256;
  const c = makeCanvas(W, H);
  const x = c.getContext('2d');
  const g = x.createRadialGradient(W / 2, H * 0.55, 10, W / 2, H * 0.55, W * 0.55);
  g.addColorStop(0, 'rgba(255,90,64,0.95)');
  g.addColorStop(0.35, 'rgba(255,42,36,0.65)');
  g.addColorStop(0.75, 'rgba(150,16,16,0.22)');
  g.addColorStop(1, 'rgba(90,8,8,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  return toTexture(c, { aniso });
}

export { makeCanvas, toTexture, mulberry32, drawSpaced, fitFont, radialBlob, grain, FONT_SERIF, FONT_SANS, FONT_MONO, FONT_CJK };
