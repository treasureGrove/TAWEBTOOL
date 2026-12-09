// 贴图：全部用 Canvas 2D 现场绘制，只有 MiniMax 声波 logo 的人设图蒙版来自原图。
import * as THREE from 'three';
import { LOGO_MASK, LOGO_MASK_SIZE } from './assets.js';

/** 取色自人设图的调色板 */
export const C = {
  ink: '#4b1f26',
  skin: '#ffe9de',
  hairTop: '#f9a56e',
  hairMid: '#f88f76',
  hairTip: '#f46e8e',
  hairLight: '#fdc79a',
  hairPink: '#f79ab4',
  cream: '#f8ebe1',
  creamDark: '#eccfc3',
  pink: '#f0668a',
  pinkDark: '#d94a72',
  pinkLight: '#f9c6cf',
  coral: '#f59a8a',
  plaidDark: '#5d4a4c',
  gold: '#f2b25c',
  white: '#fffaf6',
  shirt: '#fffaf5',
  belt: '#f0668a',
};

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, { repeat = null, wrapS = false, wrapT = false, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat || wrapS || wrapT) {
    t.wrapS = wrapS || repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.wrapT = wrapT || repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (repeat) t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- logo 蒙版

let logoImage = null;
const tintCache = new Map();

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('素材图片解码失败'));
    im.src = src;
  });
}

/** 载入内嵌素材（logo 蒙版），必须在创建贴图之前 await */
export async function loadTextures() {
  logoImage = await loadImage(LOGO_MASK);
}

/** 以 color 着色，把 logo 画到 (cx, cy) 中心，宽度 w */
export function drawLogo(ctx, cx, cy, w, color) {
  const key = `${color}|${Math.round(w)}`;
  let c = tintCache.get(key);
  if (!c) {
    const h = Math.round((w * LOGO_MASK_SIZE[1]) / LOGO_MASK_SIZE[0]);
    const [tc, tctx] = canvas(Math.round(w), h);
    tctx.drawImage(logoImage, 0, 0, tc.width, tc.height);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = color;
    tctx.fillRect(0, 0, tc.width, tc.height);
    c = tc;
    tintCache.set(key, c);
  }
  ctx.drawImage(c, cx - c.width / 2, cy - c.height / 2);
}

// ---------------------------------------------------------------- 五官

/** 脸部贴图覆盖的正面投影范围：[-R, R]² */
export const FACE_RANGE = 1.25;
export const FACE_SIZE = 1024;
const EYE_X = 0.58;
const EYE_Y = -0.3;

function eyeOpening(ctx) {
  // 局部坐标：原点为眼睛中心，+x 指向外眼角
  ctx.beginPath();
  ctx.moveTo(-0.33, -0.04);
  ctx.bezierCurveTo(-0.28, 0.25, -0.2, 0.34, 0.0, 0.34);
  ctx.bezierCurveTo(0.22, 0.34, 0.35, 0.2, 0.36, 0.0);
  ctx.bezierCurveTo(0.34, -0.2, 0.22, -0.33, 0.0, -0.33);
  ctx.bezierCurveTo(-0.2, -0.33, -0.31, -0.2, -0.33, -0.04);
  ctx.closePath();
}

function drawEyeOpen(ctx, side, wide) {
  ctx.save();
  ctx.translate(EYE_X * side, EYE_Y);
  ctx.scale(side, 1);
  if (wide) ctx.scale(1.04, 1.08);
  // 眼白
  eyeOpening(ctx);
  ctx.fillStyle = '#fffaf6';
  ctx.fill();
  ctx.save();
  eyeOpening(ctx);
  ctx.clip();
  // 虹膜：上深下浅的酒红→粉→蜜桃渐变
  const iris = wide ? 0.8 : 1;
  const g = ctx.createLinearGradient(0, 0.32 * iris, 0, -0.32 * iris);
  g.addColorStop(0, '#4a0f2c');
  g.addColorStop(0.32, '#9c1f4a');
  g.addColorStop(0.64, '#ec5a7c');
  g.addColorStop(0.94, '#ffab9f');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0.0, -0.015, 0.235 * iris, 0.31 * iris, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 0.022;
  ctx.strokeStyle = '#4a0f2c';
  ctx.stroke();
  // 瞳孔
  ctx.fillStyle = '#33081d';
  ctx.beginPath();
  ctx.ellipse(0.0, 0.02, 0.07 * iris, 0.125 * iris, 0, 0, Math.PI * 2);
  ctx.fill();
  // 上眼睑投在虹膜上的阴影
  ctx.fillStyle = 'rgba(58,8,30,0.38)';
  ctx.beginPath();
  ctx.ellipse(0, 0.36, 0.42, 0.17, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 高光：两只眼睛都在画面左上（不随眼睛镜像）
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-0.085 * side, 0.135, wide ? 0.085 : 0.072, wide ? 0.095 : 0.082, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0.1 * side, -0.15, 0.036, 0.036, 0, 0, Math.PI * 2);
  ctx.fill();
  // 上睫毛：内眼角细，外眼角粗并上翘
  ctx.fillStyle = '#3b0f1f';
  ctx.beginPath();
  ctx.moveTo(-0.36, -0.03);
  ctx.bezierCurveTo(-0.33, 0.27, -0.22, 0.42, 0.0, 0.43);
  ctx.bezierCurveTo(0.24, 0.43, 0.38, 0.31, 0.44, 0.13);
  ctx.lineTo(0.53, 0.2);
  ctx.bezierCurveTo(0.47, 0.07, 0.42, 0.0, 0.385, -0.05);
  ctx.bezierCurveTo(0.36, 0.14, 0.22, 0.3, 0.0, 0.31);
  ctx.bezierCurveTo(-0.18, 0.31, -0.3, 0.2, -0.36, -0.03);
  ctx.closePath();
  ctx.fill();
  // 外眼角小睫毛
  ctx.beginPath();
  ctx.moveTo(0.3, 0.36);
  ctx.lineTo(0.4, 0.47);
  ctx.lineTo(0.36, 0.29);
  ctx.closePath();
  ctx.fill();
  // 下眼线
  ctx.strokeStyle = '#6a2233';
  ctx.lineWidth = 0.022;
  ctx.beginPath();
  ctx.moveTo(0.1, -0.335);
  ctx.quadraticCurveTo(0.3, -0.3, 0.365, -0.08);
  ctx.stroke();
  ctx.restore();
}

function drawEyeClosed(ctx, side, happy) {
  ctx.save();
  ctx.translate(EYE_X * side, EYE_Y);
  ctx.scale(side, 1);
  ctx.strokeStyle = '#3b0f1f';
  ctx.lineCap = 'round';
  ctx.lineWidth = 0.07;
  ctx.beginPath();
  if (happy) {
    // 开心：∩ 形
    ctx.moveTo(-0.31, -0.14);
    ctx.quadraticCurveTo(0.0, 0.2, 0.33, -0.12);
  } else {
    // 眨眼：‿ 形
    ctx.moveTo(-0.31, -0.02);
    ctx.quadraticCurveTo(0.0, -0.3, 0.33, 0.0);
  }
  ctx.stroke();
  ctx.lineWidth = 0.045;
  ctx.beginPath();
  if (happy) {
    ctx.moveTo(0.31, -0.11);
    ctx.lineTo(0.45, -0.04);
  } else {
    ctx.moveTo(0.31, -0.01);
    ctx.lineTo(0.46, 0.08);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBrow(ctx, side) {
  ctx.save();
  ctx.translate(EYE_X * side, EYE_Y);
  ctx.scale(side, 1);
  ctx.strokeStyle = '#c9693f';
  ctx.lineWidth = 0.034;
  ctx.beginPath();
  ctx.moveTo(-0.15, 0.79);
  ctx.quadraticCurveTo(0.1, 0.9, 0.32, 0.8);
  ctx.stroke();
  ctx.restore();
}

function drawBlush(ctx, side) {
  const bx = 0.78 * side;
  const by = -0.74;
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(1, 0.62);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.25);
  g.addColorStop(0, 'rgba(255,120,124,0.6)');
  g.addColorStop(0.6, 'rgba(255,120,124,0.28)');
  g.addColorStop(1, 'rgba(255,120,124,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(236,104,110,0.9)';
  ctx.lineWidth = 0.02;
  for (let i = -1; i <= 1; i++) {
    const hx = bx + i * 0.062;
    ctx.beginPath();
    ctx.moveTo(hx - 0.022, by - 0.04);
    ctx.lineTo(hx + 0.022, by + 0.04);
    ctx.stroke();
  }
}

function drawMouth(ctx, expr) {
  ctx.lineCap = 'round';
  if (expr === 'wow') {
    ctx.fillStyle = '#a83a44';
    ctx.strokeStyle = '#6e2330';
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    ctx.ellipse(0, -0.86, 0.06, 0.078, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }
  if (expr === 'happy' || expr === 'wink') {
    const w = expr === 'happy' ? 0.17 : 0.14;
    ctx.beginPath();
    ctx.moveTo(-w, -0.8);
    ctx.lineTo(w, -0.8);
    ctx.bezierCurveTo(w * 0.95, -1.0, -w * 0.95, -1.0, -w, -0.8);
    ctx.closePath();
    ctx.fillStyle = '#a83a44';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#f58f8f';
    ctx.beginPath();
    ctx.ellipse(0, -0.955, 0.1, 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#6e2330';
    ctx.lineWidth = 0.022;
    ctx.stroke();
    return;
  }
  // 微笑
  ctx.strokeStyle = '#b5453f';
  ctx.lineWidth = 0.034;
  ctx.beginPath();
  ctx.moveTo(-0.12, -0.835);
  ctx.quadraticCurveTo(0, -0.925, 0.12, -0.835);
  ctx.stroke();
  ctx.strokeStyle = '#eaa595';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  ctx.moveTo(-0.035, -0.955);
  ctx.lineTo(0.035, -0.955);
  ctx.stroke();
}

/**
 * 在 ctx 上画整张脸（透明底）。坐标 = 头部正面投影坐标，y 向上。
 * @param {'smile'|'happy'|'wow'|'wink'} expr
 * @param {number} blink 0 睁眼 … 1 闭眼
 */
export function drawFace(ctx, expr = 'smile', blink = 0) {
  const S = FACE_SIZE;
  const k = S / (2 * FACE_RANGE);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  ctx.setTransform(k, 0, 0, -k, S / 2, S / 2);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  drawBlush(ctx, -1);
  drawBlush(ctx, 1);
  drawBrow(ctx, -1);
  drawBrow(ctx, 1);

  for (const side of [-1, 1]) {
    const happy = expr === 'happy' || (expr === 'wink' && side === 1);
    if (happy) {
      drawEyeClosed(ctx, side, true);
    } else if (blink >= 0.75) {
      drawEyeClosed(ctx, side, false);
    } else if (blink > 0.25) {
      // 半闭：整体向下眼睑压扁
      ctx.save();
      ctx.translate(0, -0.33);
      ctx.scale(1, 0.55);
      ctx.translate(0, 0.33);
      drawEyeOpen(ctx, side, false);
      ctx.restore();
    } else {
      drawEyeOpen(ctx, side, expr === 'wow');
    }
  }
  drawMouth(ctx, expr);
}

/** 创建一张可反复重画的脸部贴图 */
export function makeFaceTexture() {
  const [c, ctx] = canvas(FACE_SIZE, FACE_SIZE);
  drawFace(ctx, 'smile', 0);
  const tex = toTexture(c);
  return {
    texture: tex,
    redraw(expr, blink) {
      drawFace(ctx, expr, blink);
      tex.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- 格纹

/** 贝雷帽帽箍 / 下摆镶边用的拼色格纹（一小块，可平铺） */
function bandTile() {
  const [c, ctx] = canvas(128, 64);
  const blocks = [C.plaidDark, C.pink, C.white, C.coral];
  blocks.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(i * 32, 0, 32, 64);
  });
  ctx.fillStyle = C.pink;
  for (let i = 0; i <= 4; i++) ctx.fillRect(i * 32 - 1.5, 0, 3, 64);
  ctx.fillRect(0, 0, 128, 4);
  ctx.fillRect(0, 60, 128, 4);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    for (let x = 6; x < 28; x += 12) {
      ctx.fillRect(i * 32 + x, 11, 7, 3);
      ctx.fillRect(i * 32 + x, 50, 7, 3);
    }
  }
  return c;
}

/** 袖口 / 领口镶边：粉底白虚线 */
function trimTile() {
  const [c, ctx] = canvas(64, 64);
  ctx.fillStyle = C.pink;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = C.pinkDark;
  ctx.fillRect(0, 0, 64, 4);
  ctx.fillRect(0, 60, 64, 4);
  ctx.fillStyle = '#ffffff';
  for (let x = 4; x < 64; x += 16) ctx.fillRect(x, 29, 9, 6);
  return c;
}

/** 裙子：米棕苏格兰格 */
function tartanTile() {
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = '#c9a383';
  ctx.fillRect(0, 0, 128, 128);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = '#e7cfb6';
  ctx.fillRect(0, 0, 48, 128);
  ctx.fillRect(0, 0, 128, 48);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#a67a5c';
  ctx.fillRect(72, 0, 20, 128);
  ctx.fillRect(0, 72, 128, 20);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#8a5f45';
  for (const p of [62, 100]) {
    ctx.fillRect(p, 0, 3, 128);
    ctx.fillRect(0, p, 128, 3);
  }
  ctx.fillStyle = '#fbf0e3';
  for (const p of [20, 110]) {
    ctx.fillRect(p, 0, 2.5, 128);
    ctx.fillRect(0, p, 128, 2.5);
  }
  ctx.globalAlpha = 1;
  return c;
}

function patternOf(ctx, tile) {
  return ctx.createPattern(tile, 'repeat');
}

export function makeBandTexture(repeatU = 5) {
  return toTexture(bandTile(), { repeat: [repeatU, 1] });
}

export function makeTrimTexture(repeatU = 4, repeatV = 1) {
  return toTexture(trimTile(), { repeat: [repeatU, repeatV] });
}

export function makeTartanTexture(repeatU = 8, repeatV = 2) {
  return toTexture(tartanTile(), { repeat: [repeatU, repeatV] });
}

// ---------------------------------------------------------------- 外套

/**
 * 外套贴图：u 绕一圈（正面在 0.5），v 从下摆(0)到领口(1)。
 * 前襟敞开处画衬衫、腰带、裙子和粉色里布，镶边和纽扣也画在上面。
 */
export function makeCoatTexture({ yTop, yBot, beltY, hemTrim = 0.2 }) {
  const W = 1024;
  const H = 512;
  const [c, ctx] = canvas(W, H);
  const vOf = (y) => (y - yBot) / (yTop - yBot);
  const py = (y) => (1 - vOf(y)) * H;
  const cx = W / 2;
  const openHalf = (y) => (0.03 + 0.022 * (1 - vOf(y))) * W;

  ctx.fillStyle = C.cream;
  ctx.fillRect(0, 0, W, H);

  // 下摆格纹镶边
  const trimTop = py(yBot + hemTrim);
  ctx.fillStyle = patternOf(ctx, bandTile());
  ctx.fillRect(0, trimTop, W, H - trimTop);
  ctx.fillStyle = C.pink;
  ctx.fillRect(0, trimTop - 5, W, 5);

  // 前襟开口
  const openPath = () => {
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const y = yTop + ((yBot - yTop) * i) / 24;
      const x = cx - openHalf(y);
      if (i === 0) ctx.moveTo(x, py(y));
      else ctx.lineTo(x, py(y));
    }
    for (let i = 24; i >= 0; i--) {
      const y = yTop + ((yBot - yTop) * i) / 24;
      ctx.lineTo(cx + openHalf(y), py(y));
    }
    ctx.closePath();
  };
  ctx.save();
  openPath();
  ctx.clip();
  // 衬衫
  ctx.fillStyle = C.shirt;
  ctx.fillRect(0, 0, W, py(beltY));
  ctx.strokeStyle = '#f1d5cf';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, py(yTop));
  ctx.lineTo(cx, py(beltY));
  ctx.stroke();
  // 领口粉色格纹 V 领
  ctx.fillStyle = patternOf(ctx, trimTile());
  ctx.beginPath();
  ctx.moveTo(cx - 60, py(yTop) - 2);
  ctx.lineTo(cx, py(yTop - 0.42));
  ctx.lineTo(cx + 60, py(yTop) - 2);
  ctx.lineTo(cx + 60, py(yTop) + 26);
  ctx.lineTo(cx, py(yTop - 0.42) + 30);
  ctx.lineTo(cx - 60, py(yTop) + 26);
  ctx.closePath();
  ctx.fill();
  // 腰带以下：裙子格纹 + 两侧粉色里布
  ctx.fillStyle = patternOf(ctx, tartanTile());
  ctx.fillRect(0, py(beltY), W, H);
  const liningStart = beltY - 0.2;
  ctx.fillStyle = C.pink;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + s * openHalf(liningStart), py(liningStart));
    ctx.lineTo(cx + s * openHalf(yBot), py(yBot));
    ctx.lineTo(cx + s * openHalf(yBot) * 0.25, py(yBot));
    ctx.closePath();
    ctx.fill();
  }
  // 腰带
  ctx.fillStyle = C.belt;
  ctx.fillRect(0, py(beltY + 0.13), W, py(beltY - 0.13) - py(beltY + 0.13));
  ctx.fillStyle = C.pinkDark;
  ctx.fillRect(0, py(beltY + 0.13), W, 4);
  ctx.fillRect(0, py(beltY - 0.13) - 4, W, 4);
  ctx.restore();

  // 门襟描线 + 粉色镶边
  for (const s of [-1, 1]) {
    const edge = (off) => {
      ctx.beginPath();
      for (let i = 0; i <= 24; i++) {
        const y = yTop + ((yBot - yTop) * i) / 24;
        const x = cx + s * (openHalf(y) + off);
        if (i === 0) ctx.moveTo(x, py(y));
        else ctx.lineTo(x, py(y));
      }
    };
    edge(11);
    ctx.strokeStyle = C.pink;
    ctx.lineWidth = 16;
    ctx.stroke();
    edge(11);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 9]);
    ctx.stroke();
    ctx.setLineDash([]);
    edge(2);
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // 纽扣（角色左前片）
  for (const y of [beltY + 0.62, beltY + 0.3]) {
    const bx = cx + openHalf(y) + 44;
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.arc(bx, py(y), 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9843c';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // 后中开衩 + 露出的粉色里布（u=0 / 1 是正后方）
  const ventTop = py(beltY + 0.15);
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, ventTop, 2.5, H - ventTop);
  ctx.fillRect(W - 2.5, ventTop, 2.5, H - ventTop);
  ctx.fillStyle = C.pink;
  for (const x0 of [0, W]) {
    const s = x0 === 0 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(x0, py(yBot + 0.62));
    ctx.lineTo(x0 + s * 30, H);
    ctx.lineTo(x0, H);
    ctx.closePath();
    ctx.fill();
  }
  // 口袋盖
  ctx.strokeStyle = '#e3c2b8';
  ctx.lineWidth = 4;
  for (const s of [-1, 1]) {
    const px = cx + s * 190;
    ctx.beginPath();
    ctx.moveTo(px - 34, py(beltY - 0.2));
    ctx.lineTo(px + 34, py(beltY - 0.2));
    ctx.stroke();
  }
  return toTexture(c);
}

// ---------------------------------------------------------------- 配饰

/** 工牌：粉卡 + 白底 logo + MINIMAX */
export function makeBadgeTexture() {
  const [c, ctx] = canvas(256, 208);
  ctx.fillStyle = C.pink;
  ctx.fillRect(0, 0, 256, 208);
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 22, 22, 212, 138, 10);
  ctx.fill();
  drawLogo(ctx, 128, 76, 84, C.pink);
  ctx.fillStyle = C.ink;
  ctx.font = '900 32px "Arial Rounded MT Bold", "Nunito", "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MINIMAX', 128, 134);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) ctx.fillRect(54 + i * 40, 180, 22, 7);
  return toTexture(c);
}

/** 斜挎包：白底 logo + MINIMAX */
export function makeBagTexture() {
  const [c, ctx] = canvas(256, 256);
  ctx.fillStyle = C.white;
  ctx.fillRect(0, 0, 256, 256);
  drawLogo(ctx, 128, 100, 132, C.pink);
  ctx.fillStyle = '#3b2a2e';
  ctx.font = '900 38px "Arial Rounded MT Bold", "Nunito", "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MINIMAX', 128, 196);
  return toTexture(c);
}

/** 腰带扣：橙色声波 logo（透明底，带白边） */
export function makeBuckleTexture() {
  const [c, ctx] = canvas(256, 208);
  const w = 200;
  const h = (w * LOGO_MASK_SIZE[1]) / LOGO_MASK_SIZE[0];
  // 白边：把 logo 向四周偏移叠加
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    drawLogo(ctx, 128 + Math.cos(ang) * 9, 104 + Math.sin(ang) * 9, w, '#ffffff');
  }
  drawLogo(ctx, 128, 104, w, '#f08a3c');
  // 给 logo 加一点由粉到橙的渐变高光
  ctx.globalCompositeOperation = 'source-atop';
  const g = ctx.createLinearGradient(0, 104 - h / 2, 0, 104 + h / 2);
  g.addColorStop(0, 'rgba(240,80,120,0.75)');
  g.addColorStop(0.55, 'rgba(240,120,60,0.25)');
  g.addColorStop(1, 'rgba(255,190,90,0.5)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 208);
  ctx.globalCompositeOperation = 'source-over';
  return toTexture(c);
}

/** 录音笔：黑机身 + 粉色屏幕 + 红色按键 */
export function makeDeviceTexture() {
  const [c, ctx] = canvas(128, 192);
  ctx.fillStyle = '#3a3238';
  ctx.fillRect(0, 0, 128, 192);
  ctx.fillStyle = '#4a4148';
  roundRect(ctx, 10, 10, 108, 172, 12);
  ctx.fill();
  // 屏幕
  ctx.fillStyle = '#f47c9a';
  roundRect(ctx, 22, 24, 84, 44, 6);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const x = 30 + i * 3.4;
    const y = 46 + Math.sin(i * 1.3) * (i % 5 === 0 ? 12 : 5);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  // 按键
  ctx.fillStyle = '#e8434f';
  for (const [x, y] of [[36, 92], [64, 92], [92, 92], [36, 124], [64, 124]]) {
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#8a8088';
  ctx.beginPath();
  ctx.arc(92, 124, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8434f';
  roundRect(ctx, 74, 150, 26, 12, 5);
  ctx.fill();
  return toTexture(c);
}

// ---------------------------------------------------------------- 章鱼的脸

/** 章鱼脸部贴图覆盖的正面投影范围：边长 5 单位，中心在 (0, OCTO_CY) */
export const OCTO_RANGE = 2.5;
export const OCTO_CY = 0.2;
const OCTO_SIZE = 1024;

function octoEye(ctx, side, mode) {
  ctx.save();
  ctx.translate(1.06 * side, 0.36);
  ctx.lineCap = 'round';
  if (mode === 'closed' || mode === 'happy') {
    ctx.strokeStyle = '#3b1730';
    ctx.lineWidth = 0.1;
    ctx.beginPath();
    if (mode === 'happy') {
      ctx.moveTo(-0.46, -0.16);
      ctx.quadraticCurveTo(0, 0.4, 0.46, -0.14);
    } else {
      ctx.moveTo(-0.46, 0.02);
      ctx.quadraticCurveTo(0, -0.36, 0.46, 0.02);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (mode === 'half') {
    ctx.translate(0, -0.52);
    ctx.scale(1, 0.5);
    ctx.translate(0, 0.52);
  }
  if (mode === 'wide') ctx.scale(1.12, 1.14);
  // 乌黑的大眼睛，上深下浅
  const g = ctx.createLinearGradient(0, 0.52, 0, -0.52);
  g.addColorStop(0, '#1d0f24');
  g.addColorStop(1, '#5a2444');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.42, 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  // 底部反光
  ctx.fillStyle = 'rgba(255,150,170,0.4)';
  ctx.beginPath();
  ctx.ellipse(0.03, -0.32, 0.25, 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // 高光（两只眼睛都在画面左上）
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-0.14, 0.2, 0.15, 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0.17, -0.17, 0.07, 0, Math.PI * 2);
  ctx.fill();
  // 上眼睑
  ctx.strokeStyle = '#3b1730';
  ctx.lineWidth = 0.085;
  ctx.beginPath();
  ctx.moveTo(-0.5, 0.12);
  ctx.quadraticCurveTo(-0.12, 0.72, 0.53, 0.24);
  ctx.stroke();
  ctx.restore();
}

/** @param {'smile'|'happy'|'wow'} expr  @param {number} blink 0..1 */
export function drawOctoFace(ctx, expr = 'smile', blink = 0) {
  const S = OCTO_SIZE;
  const k = S / (2 * OCTO_RANGE);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, S, S);
  ctx.setTransform(k, 0, 0, -k, S / 2, S / 2 + OCTO_CY * k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 腮红
  for (const s of [-1, 1]) {
    ctx.save();
    ctx.translate(1.76 * s, -0.34);
    ctx.scale(1, 0.58);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 0.36);
    g.addColorStop(0, 'rgba(255,110,140,0.62)');
    g.addColorStop(1, 'rgba(255,110,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const s of [-1, 1]) {
    const mode = expr === 'happy' ? 'happy' : blink >= 0.75 ? 'closed' : blink > 0.25 ? 'half' : expr === 'wow' ? 'wide' : 'open';
    octoEye(ctx, s, mode);
  }
  // 嘴
  if (expr === 'wow') {
    ctx.fillStyle = '#8a2f45';
    ctx.beginPath();
    ctx.ellipse(0, -0.5, 0.15, 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'happy') {
    ctx.beginPath();
    ctx.moveTo(-0.32, -0.32);
    ctx.lineTo(0.32, -0.32);
    ctx.bezierCurveTo(0.3, -0.86, -0.3, -0.86, -0.32, -0.32);
    ctx.closePath();
    ctx.fillStyle = '#8a2f45';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#ff8f9a';
    ctx.beginPath();
    ctx.ellipse(0, -0.74, 0.2, 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.strokeStyle = '#3b1730';
    ctx.lineWidth = 0.075;
    ctx.beginPath();
    ctx.moveTo(-0.27, -0.4);
    ctx.quadraticCurveTo(0, -0.68, 0.27, -0.4);
    ctx.stroke();
  }
}

export function makeOctoFaceTexture() {
  const [c, ctx] = canvas(OCTO_SIZE, OCTO_SIZE);
  drawOctoFace(ctx, 'smile', 0);
  const tex = toTexture(c);
  return {
    texture: tex,
    redraw(expr, blink) {
      drawOctoFace(ctx, expr, blink);
      tex.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- 特效用贴图

/** 柔边圆点（光斑 / 墨汁 / 浮游颗粒） */
export function makeSoftDotTexture(size = 128, inner = 0.0) {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.5 * inner, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
