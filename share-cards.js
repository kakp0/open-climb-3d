/**
 * B-River 3D — Luxury Machined Slab Share Card & Transparent Video Sticker Engine (v1)
 *
 * 4 High-Craft Industrial & Editorial Styles (default: 'titanium' / Chrono Titanium):
 *  1. 'titanium'  — Chrono Titanium (Porsche Design Chronograph 1 × Apple Watch Ultra)
 *  2. 'aluminum'  — Dieter Aluminum (Dieter Rams / Braun × Rimowa Silver × Leica Chrome)
 *  3. 'ceramic'   — Veilance Ceramic (Arc'teryx Veilance × Leica M11 Monochrom × Monocle)
 *  4. 'carbon'    — Pro Telemetry Carbon (Porsche Motorsport Plaque × Rapha Pro Team)
 *
 * Plus 1-tap Broadcast Transparent Video Sticker Mode (alpha = 0, Safari-safe PNG).
 * Powered by B-River 3D's real pre-baked wall photographs, exact polygon_norm holds,
 * canonical 12-grade Kyū/Dan spectrum, and real ISO/IEC 18004 QR codes from qr.js.
 */

import { generateQrMatrix } from './qr.js?v=30';

export const SHARE_CARD_STYLES = [
  { id: 'titanium', labelEn: 'Chrono Titanium', labelJa: 'クロノチタン' },
  { id: 'aluminum', labelEn: 'Dieter Aluminum', labelJa: 'アルミシルバー' },
  { id: 'ceramic',  labelEn: 'Veilance Ceramic', labelJa: 'セラミック黒' },
  { id: 'carbon',   labelEn: 'Pro Carbon',       labelJa: 'カーボン計測' },
];

const CANONICAL_GRADES = [
  { ja: '8級', en: '8 Kyū', color: '#F472B6', dan: false },
  { ja: '7級', en: '7 Kyū', color: '#FBBF24', dan: false },
  { ja: '6級', en: '6 Kyū', color: '#4ADE80', dan: false },
  { ja: '5級', en: '5 Kyū', color: '#60A5FA', dan: false },
  { ja: '4級', en: '4 Kyū', color: '#FB923C', dan: false },
  { ja: '3級', en: '3 Kyū', color: '#F87171', dan: false },
  { ja: '2級', en: '2 Kyū', color: '#A78BFA', dan: false },
  { ja: '1級', en: '1 Kyū', color: '#E2E8F0', dan: false },
  { ja: '初段', en: '1 Dan', color: '#FACC15', dan: true  },
  { ja: '二段', en: '2 Dan', color: '#E879F9', dan: true  },
  { ja: '三段', en: '3 Dan', color: '#FB7185', dan: true  },
  { ja: '四段', en: '4 Dan', color: '#22D3EE', dan: true  },
];

const WALL_INFO = {
  A: { en: 'Wall A', ja: 'A壁', deg: '0°',  angle: 0  },
  B: { en: 'Wall B', ja: 'B壁', deg: '30°', angle: 30 },
  C: { en: 'Wall C', ja: 'C壁', deg: '40°', angle: 40 },
  D: { en: 'Wall D', ja: 'D壁', deg: '57°', angle: 57 },
  E: { en: 'Wall E', ja: 'E壁', deg: '20°', angle: 20 },
  F: { en: 'Wall F', ja: 'F壁', deg: '0°',  angle: 0  },
};

const FONT_SANS  = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "Hiragino Sans", "Noto Sans JP", sans-serif';
const FONT_MONO  = '"SF Mono", ui-monospace, "Menlo", "Hiragino Sans", monospace';
const FONT_SERIF = '"New York", "Iowan Old Style", "Baskerville", "Hiragino Mincho ProN", "YuMincho", Georgia, serif';

// Verbatim B-River split-B emblem paths from icon.svg
let _P_BLUE = null;
let _P_CHALK = null;
function getBrandPaths() {
  if (!_P_BLUE && typeof Path2D === 'function') {
    _P_BLUE  = new Path2D('M15.2 15.2C15.2 13.0 17.0 11.2 19.2 11.2H35.4C42.2 11.2 47.4 14.8 48.8 20.5C40.9 22.0 36.2 26.2 32.2 32.8C28.4 39.2 23.6 42.5 15.2 43.0V15.2Z');
    _P_CHALK = new Path2D('M49.0 24.4C48.4 28.0 46.2 30.6 42.2 32.0C47.3 33.6 50.4 37.6 50.4 42.8C50.4 49.2 44.8 52.8 36.4 52.8H19.2C17.0 52.8 15.2 51.0 15.2 48.8V46.6C24.4 46.0 30.2 42.0 34.4 35.0C38.2 28.6 42.4 25.4 49.0 24.4Z');
  }
  return { blue: _P_BLUE, chalk: _P_CHALK };
}

const LUCIDE_SHAPES = {
  crown: ['M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z', 'M5 21h14'],
  bolt:  ['M13 2 3 14h9l-1 8 10-12h-9l1-8z'],
  check: ['M20 6 9 17l-5-5'],
  medal: ['M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15', 'M12 12a5 5 0 1 0 0 10 5 5 0 1 0 0-10z'],
  diamond: ['M12 3 21 12 12 21 3 12 12 3Z'],
};

const snap05 = (v) => Math.floor(v) + 0.5;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rgba(hex, a) {
  const h = String(hex || '#FFFFFF').replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) || 255;
  const g = parseInt(h.slice(2, 4), 16) || 255;
  const b = parseInt(h.slice(4, 6), 16) || 255;
  return `rgba(${r},${g},${b},${a})`;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fillTrackedText(ctx, text, x, y, trackingPx = 0, align = 'left') {
  const str = String(text ?? '');
  if (!trackingPx || str.length <= 1) {
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
    return;
  }
  const chars = Array.from(str);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + trackingPx * (chars.length - 1);
  let cx = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + trackingPx;
  }
  ctx.restore();
}

function fitSingleLine(ctx, text, maxW, maxSize, minSize, weight, family) {
  const raw = String(text || '');
  for (let s = maxSize; s >= minSize; s -= 2) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(raw).width <= maxW) return { size: s, text: raw };
  }
  ctx.font = `${weight} ${minSize}px ${family}`;
  let out = raw;
  while (out.length > 3 && ctx.measureText(out + '…').width > maxW) out = out.slice(0, -1);
  return { size: minSize, text: out === raw ? raw : `${out}…` };
}

function drawBRiverMark(ctx, x, y, size, style = 'silver') {
  const { blue, chalk } = getBrandPaths();
  if (!blue || !chalk) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 64, size / 64);
  if (style === 'ink') {
    ctx.fillStyle = '#141517';
    ctx.fill(blue);
    ctx.fillStyle = '#575B62';
    ctx.fill(chalk);
  } else if (style === 'ivory') {
    ctx.fillStyle = '#F2EFE9';
    ctx.fill(blue);
    ctx.fillStyle = 'rgba(242,239,233,0.58)';
    ctx.fill(chalk);
  } else if (style === 'white') {
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    ctx.fill(blue);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fill(chalk);
  } else {
    const g1 = ctx.createLinearGradient(16, 11, 45, 42);
    g1.addColorStop(0, '#E8EEF6');
    g1.addColorStop(1, '#9BA6B8');
    ctx.fillStyle = g1;
    ctx.fill(blue);
    ctx.fillStyle = 'rgba(232,238,246,0.52)';
    ctx.fill(chalk);
  }
  ctx.restore();
}

function drawLucide(ctx, name, cx, cy, size, color = '#FFFFFF', lw = 2.0) {
  const paths = LUCIDE_SHAPES[name] || LUCIDE_SHAPES.check;
  if (typeof Path2D !== 'function') return;
  ctx.save();
  ctx.translate(cx - size / 2, cy - size / 2);
  ctx.scale(size / 24, size / 24);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const d of paths) ctx.stroke(new Path2D(d));
  ctx.restore();
}

function drawWallGlyph(ctx, wallLetter, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 14, size / 14);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.globalAlpha = 0.32;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(1.5, 12.5);
  ctx.lineTo(12.5, 12.5);
  ctx.stroke();
  ctx.restore();

  const pts = {
    A: [[4, 12.5], [4, 2.2]],
    F: [[4, 12.5], [4, 2.6]],
    E: [[3.2, 12.5], [3.2, 11.1], [6.1, 3.2]],
    B: [[2.8, 12.5], [2.8, 11.1], [7.4, 3.2]],
    C: [[2.3, 12.5], [2.3, 11.1], [8.9, 3.2]],
    D: [[2.0, 12.5], [2.0, 11.1], [9.5, 6.2], [10.8, 2.1]],
  }[wallLetter] || [[4, 12.5], [4, 2.5]];

  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.beginPath();
  ctx.moveTo(1.5, 12.5);
  for (const [px, py] of pts) ctx.lineTo(px, py);
  ctx.lineTo(1.5, pts[pts.length - 1][1]);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 1.75;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
  ctx.stroke();
  ctx.restore();
}

function drawVernierInclinometer(ctx, cx, cy, r, angleDeg, accentCol, inkCol = '#F2F4F7') {
  ctx.save();
  const baseInk = inkCol === '#141517' ? '#141517' : '#FFFFFF';
  ctx.strokeStyle = rgba(baseInk, 0.28);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy);
  ctx.lineTo(cx + r + 8, cy);
  ctx.stroke();

  const a0 = -Math.PI / 2;
  const aMax = a0 + (62 * Math.PI) / 180;
  ctx.strokeStyle = rgba(baseInk, 0.22);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, aMax);
  ctx.stroke();

  for (const d of [0, 20, 30, 40, 57]) {
    const th = a0 + (d * Math.PI) / 180;
    const isAct = d === angleDeg;
    ctx.strokeStyle = isAct ? accentCol : rgba(baseInk, 0.42);
    ctx.lineWidth = isAct ? 2.2 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(th) * (r - 4), cy + Math.sin(th) * (r - 4));
    ctx.lineTo(cx + Math.cos(th) * (r + 4), cy + Math.sin(th) * (r + 4));
    ctx.stroke();
  }

  const thA = a0 + (angleDeg * Math.PI) / 180;
  ctx.strokeStyle = inkCol;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(thA) * (r - 2), cy + Math.sin(thA) * (r - 2));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + Math.cos(thA) * (r - 2), cy + Math.sin(thA) * (r - 2), 3, 0, Math.PI * 2);
  ctx.fillStyle = accentCol;
  ctx.fill();
  ctx.restore();
}

function drawBraunGrille(ctx, x, y, cols = 10, rows = 2, pitch = 7.2, r = 1.25) {
  ctx.save();
  for (let rr = 0; rr < rows; rr++) {
    for (let cc = 0; cc < cols; cc++) {
      const dx = x + cc * pitch;
      const dy = y + rr * pitch;
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.beginPath();
      ctx.arc(dx, dy + 0.9, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(26,28,32,0.44)';
      ctx.beginPath();
      ctx.arc(dx, dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Real ISO/IEC 18004 EC-Level-L QR Renderer (Zero center logo cutout, generous quiet zone!) */
function drawRealQR(ctx, urlText, x, y, size, opts = {}) {
  const fg = opts.fg || '#0E1014';
  const bg = opts.bg || '#EBECE8';
  const borderless = !!opts.borderless;
  const radius = opts.radius ?? size * 0.10;
  const mat = generateQrMatrix(urlText || 'https://open-climb.app');
  if (!mat) return;

  const N = mat.length;
  const qz = Math.max(2.6, Math.round(N * 0.1));
  const cell = size / (N + qz * 2);
  const ox = x + qz * cell;
  const oy = y + qz * cell;

  ctx.save();
  if (!borderless) {
    roundRectPath(ctx, x, y, size, size, radius);
    ctx.fillStyle = bg;
    ctx.fill();
  }
  ctx.fillStyle = fg;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (mat[r][c] === 1) {
        const rx0 = Math.floor(ox + c * cell);
        const ry0 = Math.floor(oy + r * cell);
        const rx1 = Math.ceil(ox + (c + 1) * cell);
        const ry1 = Math.ceil(oy + (r + 1) * cell);
        ctx.fillRect(rx0, ry0, Math.max(1, rx1 - rx0), Math.max(1, ry1 - ry0));
      }
    }
  }
  ctx.restore();
}

// =========================================================================
// PROCEDURAL LUXURY MATERIAL TILES (Cached once, zero ctx.filter!)
// =========================================================================
const TILES = {};

function getBrushedTitaniumTile() {
  if (TILES.ti) return TILES.ti;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  const rng = mulberry32(91021);
  for (let y = 0; y < 64; y++) {
    const a = 0.008 + rng() * 0.018;
    ctx.fillStyle = rng() > 0.5 ? `rgba(225,232,242,${a})` : `rgba(0,0,0,${a * 1.35})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 180; i++) {
    const x = rng() * 256;
    const y = Math.floor(rng() * 64);
    const len = 32 + rng() * 114;
    const a = 0.015 + rng() * 0.036;
    ctx.fillStyle = rng() > 0.48 ? `rgba(238,244,252,${a})` : `rgba(0,0,0,${a * 1.4})`;
    ctx.fillRect(x, y, len, 1);
    if (x + len > 256) ctx.fillRect(0, y, (x + len) - 256, 1);
  }
  return (TILES.ti = c);
}

function getBeadBlastedAluTile() {
  if (TILES.alu) return TILES.alu;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  const rng = mulberry32(66031);
  for (let i = 0; i < img.data.length; i += 4) {
    if (rng() > 0.986) {
      img.data[i] = 255;
      img.data[i + 1] = 255;
      img.data[i + 2] = 255;
      img.data[i + 3] = 48;
    } else {
      const n = (rng() + rng()) - 1;
      const pos = n >= 0;
      img.data[i] = pos ? 255 : 22;
      img.data[i + 1] = pos ? 255 : 23;
      img.data[i + 2] = pos ? 255 : 25;
      img.data[i + 3] = Math.round(Math.abs(n) * 24);
    }
  }
  ctx.putImageData(img, 0, 0);
  return (TILES.alu = c);
}

function getCeramicToothTile() {
  if (TILES.cer) return TILES.cer;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  const rng = mulberry32(55109);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng() + rng()) - 1;
    const pos = n >= 0;
    img.data[i] = pos ? 255 : 10;
    img.data[i + 1] = pos ? 252 : 10;
    img.data[i + 2] = pos ? 245 : 12;
    img.data[i + 3] = Math.round(Math.abs(n) * 16);
  }
  ctx.putImageData(img, 0, 0);
  return (TILES.cer = c);
}

function getDryCarbonTwillTile() {
  if (TILES.carb) return TILES.carb;
  const T = 6;
  const N = 4;
  const S = T * N;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0C0E12';
  ctx.fillRect(0, 0, S, S);
  for (let r = 0; r < N; r++) {
    for (let col = 0; col < N; col++) {
      const x0 = col * T;
      const y0 = r * T;
      const isWarp = (((col - r) % 4) + 4) % 4 < 2;
      if (isWarp) {
        const g = ctx.createLinearGradient(x0, y0, x0 + T, y0);
        g.addColorStop(0, '#101318');
        g.addColorStop(0.5, '#1C2028');
        g.addColorStop(1, '#111419');
        ctx.fillStyle = g;
        ctx.fillRect(x0, y0, T, T - 1);
      } else {
        const g = ctx.createLinearGradient(x0, y0, x0, y0 + T);
        g.addColorStop(0, '#0E1015');
        g.addColorStop(0.5, '#161A21');
        g.addColorStop(1, '#0D0F13');
        ctx.fillStyle = g;
        ctx.fillRect(x0, y0, T - 1, T);
      }
    }
  }
  return (TILES.carb = c);
}

function getMicroDotSlateTile() {
  if (TILES.dots) return TILES.dots;
  const c = document.createElement('canvas');
  c.width = 10;
  c.height = 10;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#111317';
  ctx.fillRect(0, 0, 10, 10);
  const d = (x, y) => {
    ctx.fillStyle = 'rgba(255,255,255,0.036)';
    ctx.fillRect(x, y + 1, 1.5, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.44)';
    ctx.fillRect(x, y, 1.5, 1.5);
  };
  d(2, 2);
  d(7, 7);
  return (TILES.dots = c);
}

function drawRecessInnerShadow(ctx, x, y, w, h, r, opts = {}) {
  const td = opts.topDepth ?? 16;
  const sd = opts.sideDepth ?? 10;
  const ta = opts.topAlpha ?? 0.62;
  const sa = opts.sideAlpha ?? 0.34;
  const ba = opts.botAlpha ?? 0.16;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  const gT = ctx.createLinearGradient(x, y, x, y + td);
  gT.addColorStop(0, `rgba(0,0,0,${ta})`);
  gT.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gT;
  ctx.fillRect(x, y, w, td);
  const gL = ctx.createLinearGradient(x, y, x + sd, y);
  gL.addColorStop(0, `rgba(0,0,0,${sa})`);
  gL.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gL;
  ctx.fillRect(x, y, sd, h);
  const gR = ctx.createLinearGradient(x + w, y, x + w - sd * 0.7, y);
  gR.addColorStop(0, `rgba(0,0,0,${(sa * 0.55).toFixed(3)})`);
  gR.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gR;
  ctx.fillRect(x + w - sd, y, sd, h);
  const gB = ctx.createLinearGradient(x, y + h, x, y + h - 8);
  gB.addColorStop(0, `rgba(0,0,0,${ba})`);
  gB.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = gB;
  ctx.fillRect(x, y + h - 8, w, 8);
  ctx.restore();
}

function drawEngravedDivider(ctx, x1, y1, x2, y2, theme = 'dark') {
  const isH = Math.abs(y2 - y1) < 0.5;
  const dk = theme === 'aluminum' ? 'rgba(20,22,26,0.20)' : 'rgba(0,0,0,0.72)';
  const lt = theme === 'aluminum' ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.085)';
  ctx.save();
  ctx.lineWidth = 1;
  if (isH) {
    const yy = snap05(y1);
    ctx.strokeStyle = dk;
    ctx.beginPath();
    ctx.moveTo(x1, yy);
    ctx.lineTo(x2, yy);
    ctx.stroke();
    ctx.strokeStyle = lt;
    ctx.beginPath();
    ctx.moveTo(x1, yy + 1);
    ctx.lineTo(x2, yy + 1);
    ctx.stroke();
  } else {
    const xx = snap05(x1);
    ctx.strokeStyle = dk;
    ctx.beginPath();
    ctx.moveTo(xx, y1);
    ctx.lineTo(xx, y2);
    ctx.stroke();
    ctx.strokeStyle = lt;
    ctx.beginPath();
    ctx.moveTo(xx + 1, y1);
    ctx.lineTo(xx + 1, y2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSapphireGlint(ctx, x, y, w, h, r, peakAlpha = 0.056) {
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();
  const g = ctx.createLinearGradient(x, y, x + w * 0.92, y + h * 0.56);
  g.addColorStop(0.000, 'rgba(232,241,255,0)');
  g.addColorStop(0.268, 'rgba(232,241,255,0)');
  g.addColorStop(0.272, `rgba(236,244,255,${(peakAlpha * 0.48).toFixed(4)})`);
  g.addColorStop(0.295, 'rgba(232,241,255,0)');
  g.addColorStop(0.348, 'rgba(232,241,255,0)');
  g.addColorStop(0.352, `rgba(240,247,255,${peakAlpha.toFixed(4)})`);
  g.addColorStop(0.410, `rgba(232,241,255,${(peakAlpha * 0.55).toFixed(4)})`);
  g.addColorStop(0.510, `rgba(226,237,252,${(peakAlpha * 0.14).toFixed(4)})`);
  g.addColorStop(0.590, 'rgba(226,237,252,0)');
  g.addColorStop(1.000, 'rgba(226,237,252,0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  const lip = ctx.createLinearGradient(x, y, x, y + 32);
  lip.addColorStop(0, 'rgba(240,247,255,0.042)');
  lip.addColorStop(1, 'rgba(240,247,255,0)');
  ctx.fillStyle = lip;
  ctx.fillRect(x, y, w, 32);
  ctx.restore();
}

// =========================================================================
// CENTRIPETAL CATMULL-ROM SIGHTLINE + REAL GYM PHOTO WALL APERTURE
// =========================================================================
function buildCentripetalBeziers(pts) {
  if (pts.length < 2) return [];
  const ext = [
    { px: 2 * pts[0].px - pts[1].px, py: 2 * pts[0].py - pts[1].py },
    ...pts,
    { px: 2 * pts[pts.length - 1].px - pts[pts.length - 2].px, py: 2 * pts[pts.length - 1].py - pts[pts.length - 2].py },
  ];
  const dA = (a, b) => Math.pow(Math.max(1e-3, Math.hypot(b.px - a.px, b.py - a.py)), 0.5);
  const segs = [];
  for (let i = 1; i < ext.length - 2; i++) {
    const p0 = ext[i - 1], p1 = ext[i], p2 = ext[i + 1], p3 = ext[i + 2];
    const d1 = dA(p0, p1), d2 = dA(p1, p2), d3 = dA(p2, p3);
    const d1sq = d1 * d1, d2sq = d2 * d2, d3sq = d3 * d3;
    const dn1 = 3 * d1 * (d1 + d2), dn2 = 3 * d3 * (d3 + d2);
    segs.push({
      p1,
      p2,
      b1: {
        px: (d1sq * p2.px - d2sq * p0.px + (2 * d1sq + 3 * d1 * d2 + d2sq) * p1.px) / dn1,
        py: (d1sq * p2.py - d2sq * p0.py + (2 * d1sq + 3 * d1 * d2 + d2sq) * p1.py) / dn1,
      },
      b2: {
        px: (d3sq * p1.px - d2sq * p3.px + (2 * d3sq + 3 * d3 * d2 + d2sq) * p2.px) / dn2,
        py: (d3sq * p1.py - d2sq * p3.py + (2 * d3sq + 3 * d3 * d2 + d2sq) * p2.py) / dn2,
      },
    });
  }
  return segs;
}

function evalCubic(s, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * s.p1.px + 3 * mt2 * t * s.b1.px + 3 * mt * t2 * s.b2.px + t2 * t * s.p2.px,
    y: mt2 * mt * s.p1.py + 3 * mt2 * t * s.b1.py + 3 * mt * t2 * s.b2.py + t2 * t * s.p2.py,
  };
}

function drawArchitecturalSightline(ctx, W, H, holds, opts = {}) {
  const color = opts.color || '#DCE4F0';
  const minW = opts.minW ?? 1.0;
  const maxW = opts.maxW ?? 1.65;
  const baseAlpha = opts.alpha ?? 0.68;
  const taper = opts.taper !== false;
  const spine = holds.filter((h) => h.role !== 'foot').sort((a, b) => b.py - a.py);
  const segs = buildCentripetalBeziers(spine);
  if (!segs.length) return;

  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const lctx = layer.getContext('2d');
  lctx.lineCap = 'round';
  lctx.lineJoin = 'round';

  lctx.strokeStyle = 'rgba(0,0,0,0.44)';
  lctx.lineWidth = maxW + 1.9;
  lctx.beginPath();
  segs.forEach((s, i) => {
    if (i === 0) lctx.moveTo(s.p1.px, s.p1.py);
    lctx.bezierCurveTo(s.b1.px, s.b1.py, s.b2.px, s.b2.py, s.p2.px, s.p2.py);
  });
  lctx.stroke();

  if (!taper) {
    lctx.strokeStyle = rgba(color, baseAlpha);
    lctx.lineWidth = maxW;
    lctx.stroke();
  } else {
    const STEPS = 14;
    const total = segs.length * STEPS;
    let idx = 0;
    for (const s of segs) {
      let prev = evalCubic(s, 0);
      for (let k = 1; k <= STEPS; k++) {
        const cur = evalCubic(s, k / STEPS);
        const env = Math.pow(Math.sin(Math.PI * ((idx + 0.5) / total)), 0.7);
        lctx.strokeStyle = rgba(color, baseAlpha * (0.56 + 0.44 * env));
        lctx.lineWidth = minW + (maxW - minW) * env;
        lctx.beginPath();
        lctx.moveTo(prev.x, prev.y);
        lctx.lineTo(cur.x, cur.y);
        lctx.stroke();
        prev = cur;
        idx++;
      }
    }
  }

  lctx.globalCompositeOperation = 'destination-out';
  lctx.fillStyle = '#000';
  for (const h of holds) {
    lctx.beginPath();
    lctx.arc(h.px, h.py, h.ringR + 6, 0, Math.PI * 2);
    lctx.fill();
  }
  ctx.drawImage(layer, 0, 0);
}

/** Extract primary panel + projected real holds from live B-River panelRuntime */
function extractRealPanelCrop(route, panelRuntime, W, H, padFrac = 0.12) {
  const counts = new Map();
  for (const hid of Object.keys(route.holds || {})) {
    const pid = hid.replace(/_\d+$/, '');
    counts.set(pid, (counts.get(pid) || 0) + 1);
  }
  let primaryPid = '';
  let best = 0;
  for (const [pid, cnt] of counts.entries()) {
    if (panelRuntime[pid] && cnt > best) {
      best = cnt;
      primaryPid = pid;
    }
  }
  const rt = primaryPid ? panelRuntime[primaryPid] : null;
  if (!rt || !rt.holds?.length) {
    return { rt: null, primaryPid, holds: [], crop: { cy: 0.5, viewH: 0.9, padFrac }, sx: 0, sy: 0, cw: 1, ch: 1, srcW: 1, srcH: 1 };
  }

  const srcW = rt.brightCanvas?.width || 1024;
  const srcH = rt.brightCanvas?.height || 1024;
  let minX = 1, minY = 1, maxX = 0, maxY = 0, found = 0;
  const matched = [];

  for (const h of rt.holds) {
    const roleRaw = route.holds?.[h.id];
    if (!roleRaw || !h.polygon_norm?.length) continue;
    found++;
    let hMinX = 1, hMinY = 1, hMaxX = 0, hMaxY = 0;
    for (const [px, py] of h.polygon_norm) {
      if (px < minX) minX = px;
      if (py < minY) minY = py;
      if (px > maxX) maxX = px;
      if (py > maxY) maxY = py;
      if (px < hMinX) hMinX = px;
      if (py < hMinY) hMinY = py;
      if (px > hMaxX) hMaxX = px;
      if (py > hMaxY) hMaxY = py;
    }
    const role = typeof roleRaw === 'string' ? roleRaw : 'hold';
    matched.push({
      h,
      role,
      kind: h.kind === 'volume' ? 'volume' : 'hold',
      cx: (hMinX + hMaxX) / 2,
      cy: (hMinY + hMaxY) / 2,
      radNorm: Math.max(hMaxX - hMinX, hMaxY - hMinY) * 0.5,
    });
  }
  if (!found) {
    minX = 0.08;
    minY = 0.08;
    maxX = 0.92;
    maxY = 0.92;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const padMul = 1.48 + padFrac;
  const spanX = Math.max(0.40, (maxX - minX) * padMul);
  const spanY = Math.max(0.44, (maxY - minY) * padMul);
  const targetAspect = W / H;

  let cw = spanX * srcW;
  let ch = spanY * srcH;
  if (cw / ch > targetAspect) ch = cw / targetAspect;
  else cw = ch * targetAspect;
  cw = Math.min(srcW, cw);
  ch = Math.min(srcH, ch);
  if (cw / ch > targetAspect) cw = ch * targetAspect;
  else ch = cw / targetAspect;

  const sx = Math.max(0, Math.min(srcW - cw, cx * srcW - cw / 2));
  const sy = Math.max(0, Math.min(srcH - ch, cy * srcH - ch / 2));

  const mapX = (nx) => ((nx * srcW - sx) / cw) * W;
  const mapY = (ny) => ((ny * srcH - sy) / ch) * H;

  const projected = matched.map((m) => {
    const px = mapX(m.cx);
    const py = mapY(m.cy);
    const r = Math.max(11, Math.min(48, (m.radNorm * srcW / cw) * W));
    const ringR = Math.max(15, r * (m.kind === 'volume' ? 1.18 : 1.24));
    return { ...m, px, py, r, ringR };
  });

  return {
    rt,
    primaryPid,
    holds: projected,
    sx,
    sy,
    cw,
    ch,
    srcW,
    srcH,
    mapX,
    mapY,
    crop: { syNorm: sy / srcH, chNorm: ch / srcH },
  };
}

function drawElevationRuler(ctx, wx, wy, ww, wh, holds, crop, gradeColor) {
  const railX = snap05(wx + ww - 54);
  const meterToY = (m) => {
    const ny = 1.0 - m / 4.0;
    return wy + ((ny - crop.syNorm) / Math.max(0.1, crop.chNorm)) * wh;
  };
  ctx.save();
  const scrim = ctx.createLinearGradient(wx + ww - 74, 0, wx + ww, 0);
  scrim.addColorStop(0, 'rgba(9,11,15,0)');
  scrim.addColorStop(0.5, 'rgba(9,11,15,0.62)');
  scrim.addColorStop(1, 'rgba(9,11,15,0.84)');
  ctx.fillStyle = scrim;
  ctx.fillRect(wx + ww - 74, wy, 74, wh);

  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(railX, wy + 18);
  ctx.lineTo(railX, wy + wh - 18);
  ctx.stroke();

  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (let s = 0; s <= 16; s++) {
    const m = s * 0.25;
    const y = snap05(meterToY(m));
    if (y < wy + 22 || y > wy + wh - 22) continue;
    const maj = s % 4 === 0;
    const half = s % 2 === 0 && !maj;
    const len = maj ? 13 : half ? 8 : 4;
    ctx.strokeStyle = maj ? 'rgba(255,255,255,0.60)' : half ? 'rgba(255,255,255,0.32)' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = maj ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(railX - len, y);
    ctx.lineTo(railX, y);
    ctx.stroke();
    if (maj) {
      ctx.fillStyle = 'rgba(241,245,249,0.72)';
      ctx.fillText(`${m.toFixed(0)}M`, railX + 7, y + 0.5);
    }
  }

  const startH = holds.find((h) => h.role === 'start' || h.role === 'start_l' || h.role === 'start_r') || holds[0];
  const topH = holds.find((h) => h.role === 'top') || holds[holds.length - 1];
  if (startH && topH) {
    const y1 = Math.max(wy + 20, Math.min(wy + wh - 20, topH.py));
    const y2 = Math.max(wy + 20, Math.min(wy + wh - 20, startH.py));
    ctx.strokeStyle = gradeColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(railX, y1);
    ctx.lineTo(railX, y2);
    ctx.stroke();
    for (const py of [y1, y2]) {
      ctx.fillStyle = gradeColor;
      ctx.beginPath();
      ctx.moveTo(railX - 2, py);
      ctx.lineTo(railX - 8, py - 3.5);
      ctx.lineTo(railX - 8, py + 3.5);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Paint Real B-River Wall Photo + Spotlighted Polygon Holds + Architectural Sightline */
function paintRealWallAperture(ctx, x, y, w, h, route, panelRuntime, styleKey, grade, isElevated, wallInfo) {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.round(w));
  off.height = Math.max(1, Math.round(h));
  const octx = off.getContext('2d');
  const W = off.width;
  const H = off.height;

  // Fallback matte slate background
  const bg = octx.createLinearGradient(0, 0, W * 0.2, H);
  bg.addColorStop(0, '#22262F');
  bg.addColorStop(0.55, '#15181F');
  bg.addColorStop(1, '#0C0E13');
  octx.fillStyle = bg;
  octx.fillRect(0, 0, W, H);

  const cropData = extractRealPanelCrop(route, panelRuntime, W, H, styleKey === 'carbon' ? 0.14 : 0.10);
  const { rt, holds, sx, sy, cw, ch, mapX, mapY, crop } = cropData;

  if (rt && rt.brightCanvas) {
    // 1. Real dimmed climbing wall photograph
    octx.drawImage(rt.dimCanvas || rt.brightCanvas, sx, sy, cw, ch, 0, 0, W, H);

    // Subtle cinema darkening veil so active holds & hairline sightline read with architectural contrast
    octx.fillStyle = styleKey === 'ceramic' ? 'rgba(9, 10, 13, 0.40)' : 'rgba(10, 12, 16, 0.34)';
    octx.fillRect(0, 0, W, H);

    // Soft peripheral vignette
    const vig = octx.createRadialGradient(W * 0.5, H * 0.48, Math.min(W, H) * 0.28, W * 0.5, H * 0.48, Math.max(W, H) * 0.72);
    vig.addColorStop(0, 'rgba(6,8,11,0)');
    vig.addColorStop(1, 'rgba(6,8,11,0.44)');
    octx.fillStyle = vig;
    octx.fillRect(0, 0, W, H);

    // 2. Centripetal Catmull-Rom architectural hairline sightline (drawn BEFORE bright polygon holds + knocked out around rings!)
    const sightSpec = {
      titanium: { color: '#DCE4F0', minW: 1.05, maxW: 1.70, alpha: 0.74, taper: true },
      aluminum: { color: '#E6E9ED', minW: 1.20, maxW: 1.55, alpha: 0.68, taper: false },
      ceramic:  { color: isElevated ? '#D5BF97' : '#EAE4D9', minW: 0.85, maxW: 1.50, alpha: 0.72, taper: true },
      carbon:   { color: '#F1F5F9', minW: 1.15, maxW: 1.80, alpha: 0.78, taper: true },
    }[styleKey] || { color: '#DCE4F0', minW: 1.05, maxW: 1.70, alpha: 0.74, taper: true };
    drawArchitecturalSightline(octx, W, H, holds, sightSpec);

    // 3. Real bright clipped polygon holds + crisp architectural precision halos
    const ivory = styleKey === 'ceramic' ? '#F2EFE9' : '#F2F4F7';
    const accent = isElevated && styleKey === 'ceramic' ? '#D5BF97' : grade.color;

    for (const item of holds) {
      const poly = item.h.polygon_norm;
      if (!poly?.length) continue;

      octx.save();
      octx.beginPath();
      octx.moveTo(mapX(poly[0][0]), mapY(poly[0][1]));
      for (let i = 1; i < poly.length; i++) octx.lineTo(mapX(poly[i][0]), mapY(poly[i][1]));
      octx.closePath();

      // Blit real lit hold photo inside polygon contour
      octx.save();
      octx.clip();
      octx.drawImage(rt.brightCanvas, sx, sy, cw, ch, 0, 0, W, H);
      octx.restore();

      // Clean dark optical keyline + refined contour stroke
      octx.lineJoin = 'round';
      octx.strokeStyle = 'rgba(8, 10, 14, 0.88)';
      octx.lineWidth = 4.6;
      octx.stroke();

      const isStart = item.role === 'start' || item.role === 'start_l' || item.role === 'start_r';
      const isTop = item.role === 'top';
      const isZone = item.role === 'zone';
      const isFoot = item.role === 'foot';

      if (isFoot) {
        octx.strokeStyle = 'rgba(226, 232, 240, 0.62)';
        octx.lineWidth = 1.6;
        octx.setLineDash([5, 5]);
        octx.stroke();
        octx.setLineDash([]);
      } else {
        octx.strokeStyle = isTop ? (styleKey === 'aluminum' ? '#FFFFFF' : accent) : isStart ? ivory : rgba(ivory, 0.80);
        octx.lineWidth = isTop || isStart ? 2.4 : 1.85;
        octx.stroke();
      }
      octx.restore();

      // Precision role signifiers (Japanese // start tape, concentric TOP double ring, ZONE ticks)
      octx.save();
      if (isStart) {
        const tx = item.px - item.ringR * 0.74;
        const ty = item.py + item.ringR * 0.74;
        octx.strokeStyle = 'rgba(8,10,14,0.82)';
        octx.lineWidth = 4.6;
        octx.lineCap = 'round';
        for (const offX of [-4, 4]) {
          octx.beginPath();
          octx.moveTo(tx + offX - 5, ty + 6);
          octx.lineTo(tx + offX + 5, ty - 6);
          octx.stroke();
        }
        octx.strokeStyle = styleKey === 'carbon' ? grade.color : ivory;
        octx.lineWidth = 2.3;
        for (const offX of [-4, 4]) {
          octx.beginPath();
          octx.moveTo(tx + offX - 5, ty + 6);
          octx.lineTo(tx + offX + 5, ty - 6);
          octx.stroke();
        }
      } else if (isTop) {
        const rr = item.ringR + 5;
        octx.beginPath();
        octx.arc(item.px, item.py, rr, 0, Math.PI * 2);
        octx.strokeStyle = rgba(styleKey === 'aluminum' ? '#FFFFFF' : accent, 0.72);
        octx.lineWidth = 1.4;
        octx.stroke();
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI / 2);
          octx.beginPath();
          octx.moveTo(item.px + Math.cos(a) * rr, item.py + Math.sin(a) * rr);
          octx.lineTo(item.px + Math.cos(a) * (rr + 6), item.py + Math.sin(a) * (rr + 6));
          octx.stroke();
        }
        if (styleKey === 'aluminum') {
          octx.beginPath();
          octx.arc(item.px + rr + 9, item.py - rr * 0.65, 5.5, 0, Math.PI * 2);
          octx.fillStyle = grade.color;
          octx.fill();
        }
      } else if (isZone) {
        octx.strokeStyle = ivory;
        octx.lineWidth = 2.0;
        for (const dir of [-1, 1]) {
          octx.beginPath();
          octx.moveTo(item.px + dir * (item.ringR + 2), item.py);
          octx.lineTo(item.px + dir * (item.ringR + 9), item.py);
          octx.stroke();
        }
      }
      octx.restore();
    }

    // Minimal TOP / START tracked micro-labels
    for (const rName of ['top', 'start']) {
      const t = holds.find((hd) => hd.role === rName || (rName === 'start' && (hd.role === 'start_l' || hd.role === 'start_r')));
      if (!t) continue;
      const side = t.px > W * 0.66 ? -1 : 1;
      const rx = t.px + side * (t.ringR + 14);
      octx.save();
      octx.font = `600 13px ${FONT_MONO}`;
      octx.textBaseline = 'middle';
      octx.shadowColor = 'rgba(0,0,0,0.85)';
      octx.shadowBlur = 4;
      octx.fillStyle = 'rgba(242,244,247,0.88)';
      fillTrackedText(octx, rName.toUpperCase(), rx, t.py, 1.8, side > 0 ? 'left' : 'right');
      octx.restore();
    }
  }

  // Pro Telemetry Carbon: 0M–4M Elevation Ruler + Overhang Vernier Inclinometer
  if (styleKey === 'carbon') {
    drawElevationRuler(octx, 0, 0, W, H, holds, crop, grade.color);
    octx.save();
    roundRectPath(octx, 20, H - 84, 178, 64, 10);
    octx.fillStyle = 'rgba(10, 12, 16, 0.78)';
    octx.fill();
    octx.strokeStyle = 'rgba(255,255,255,0.12)';
    octx.lineWidth = 1;
    octx.stroke();
    drawVernierInclinometer(octx, 42, H - 34, 28, wallInfo.angle, grade.color, '#F1F5F9');
    octx.fillStyle = 'rgba(148,163,184,0.80)';
    octx.font = `600 11px ${FONT_MONO}`;
    octx.textBaseline = 'top';
    fillTrackedText(octx, 'INCLINE', 90, H - 72, 1.4, 'left');
    octx.fillStyle = '#F8FAFC';
    octx.font = `700 22px ${FONT_MONO}`;
    octx.fillText(wallInfo.deg, 90, H - 55);
    octx.restore();
  }

  // Leica rangefinder corner ticks on Titanium & Ceramic
  if (styleKey === 'titanium' || styleKey === 'ceramic') {
    octx.save();
    octx.strokeStyle = 'rgba(255,255,255,0.20)';
    octx.lineWidth = 1;
    const m = 18, L = 12;
    const corners = [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]];
    for (const [cx, cy, dx, dy] of corners) {
      octx.beginPath();
      octx.moveTo(cx, cy + dy * L);
      octx.lineTo(cx, cy);
      octx.lineTo(cx + dx * L, cy);
      octx.stroke();
    }
    octx.restore();
  }

  ctx.drawImage(off, x, y, w, h);
  off.width = 0;
  off.height = 0;
}

// =========================================================================
// SESSION / LOGBOOK BAY RENDERER (12-Grade Pyramid + 5 Wall Inclines)
// =========================================================================
function drawSessionBay(ctx, x, y, w, h, session, styleKey, lang) {
  const ja = lang === 'ja';
  const isAlu = styleKey === 'aluminum';
  const isCer = styleKey === 'ceramic';
  ctx.save();
  ctx.fillStyle = isCer ? '#0D0E11' : '#0B0D11';
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 1;
  for (let gx = x + 64; gx < x + w; gx += 64) {
    ctx.beginPath();
    ctx.moveTo(snap05(gx), y);
    ctx.lineTo(snap05(gx), y + h);
    ctx.stroke();
  }
  for (let gy = y + 64; gy < y + h; gy += 64) {
    ctx.beginPath();
    ctx.moveTo(x, snap05(gy));
    ctx.lineTo(x + w, snap05(gy));
    ctx.stroke();
  }

  const padX = 40;
  ctx.fillStyle = 'rgba(242,244,247,0.54)';
  ctx.font = `600 14px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  fillTrackedText(ctx, ja ? 'グレード別 完登スペクトラム · 12 GRADES' : '12-GRADE SEND SPECTRUM · B-RIVER HITA', x + padX, y + 32, 1.8, 'left');

  const kpiY = y + 68;
  const kpiH = 88;
  const kpis = [
    { v: String(session.tops || 0),         l: ja ? '完登 / TOPS' : 'TOPS',          c: '#F2F4F7' },
    { v: String(session.flashes || 0),      l: ja ? '一撃 / FLASH' : 'FLASHES',      c: isAlu ? '#E64825' : '#93C5FD' },
    { v: String(session.firstAscents || 0), l: ja ? '初登 / FA' : 'FIRST ASCENTS',   c: '#C8B08A' },
  ];
  const kw = (w - padX * 2) / 3;
  kpis.forEach((k, i) => {
    const kx = x + padX + i * kw;
    if (i > 0) drawEngravedDivider(ctx, kx - 12, kpiY + 8, kx - 12, kpiY + kpiH - 8, 'dark');
    ctx.fillStyle = k.c;
    ctx.font = `700 44px ${isCer ? FONT_SERIF : FONT_SANS}`;
    ctx.textBaseline = 'top';
    ctx.fillText(k.v, kx, kpiY + 4);
    ctx.fillStyle = 'rgba(148,163,184,0.72)';
    ctx.font = `600 12px ${FONT_MONO}`;
    fillTrackedText(ctx, k.l, kx, kpiY + 58, 1.4, 'left');
  });

  const barTop = kpiY + kpiH + 42;
  const angleStripH = h > 520 ? 116 : 0;
  const barBot = y + h - angleStripH - 58;
  const barMaxH = Math.max(80, barBot - barTop);
  const colW = (w - padX * 2) / 12;
  const pyr = Array.isArray(session.pyramid) && session.pyramid.length === 12 ? session.pyramid : new Array(12).fill(0);
  const maxC = Math.max(...pyr, 1);

  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + padX, snap05(barBot));
  ctx.lineTo(x + w - padX, snap05(barBot));
  ctx.stroke();

  CANONICAL_GRADES.forEach((g, idx) => {
    const cnt = pyr[idx] || 0;
    const bx = x + padX + idx * colW + 8;
    const bw = colW - 16;
    const bh = cnt > 0 ? Math.max(20, (cnt / maxC) * barMaxH) : 6;
    const by = barBot - bh;

    if (cnt > 0) {
      roundRectPath(ctx, bx, by, bw, bh, isCer ? 2 : 4);
      ctx.fillStyle = isAlu ? 'rgba(242,244,247,0.88)' : g.color;
      ctx.fill();
      if (isAlu) {
        ctx.fillStyle = g.color;
        ctx.fillRect(bx, by, bw, 6);
      }
      ctx.fillStyle = '#F2F4F7';
      ctx.font = `700 17px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(cnt), bx + bw / 2, by - 8);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.fillStyle = cnt > 0 ? '#E2E8F0' : 'rgba(255,255,255,0.32)';
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(g.ja, bx + bw / 2, barBot + 12);
  });
  ctx.textAlign = 'left';

  if (angleStripH > 0) {
    const ay = y + h - angleStripH + 8;
    drawEngravedDivider(ctx, x + padX, ay, x + w - padX, ay, 'dark');
    ctx.fillStyle = 'rgba(148,163,184,0.68)';
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    fillTrackedText(ctx, ja ? '傾斜別完登 · WALL INCLINE PROFILE' : 'WALL INCLINE PROFILE', x + padX, ay + 16, 1.6, 'left');
    const angles = session.angles || [
      { deg: '0°', n: 0 }, { deg: '20°', n: 0 }, { deg: '30°', n: 0 }, { deg: '40°', n: 0 }, { deg: '57°', n: 0 },
    ];
    const aw = (w - padX * 2) / 5;
    angles.forEach((an, i) => {
      const ax = x + padX + i * aw;
      ctx.fillStyle = '#F2F4F7';
      ctx.font = `700 22px ${FONT_MONO}`;
      ctx.fillText(an.deg, ax, ay + 44);
      ctx.fillStyle = '#C8B08A';
      ctx.font = `600 15px ${FONT_MONO}`;
      ctx.fillText(`${String(an.n).padStart(2, '0')} ${ja ? '完登' : 'sends'}`, ax, ay + 74);
    });
  }
  ctx.restore();
}

// =========================================================================
// BROADCAST TRANSPARENT VIDEO-OVERLAY STICKER (alpha = 0, Safari-safe!)
// =========================================================================
function renderTransparentSticker(ctx, W, H, data) {
  const { styleKey, ratio, cardMode, route, grade, wallInfo, ascentSpec, session, panelRuntime, lang, dateStr } = data;
  ctx.clearRect(0, 0, W, H);
  const isStory = ratio === 'story';
  const isSq = ratio === 'square';
  const ja = lang === 'ja';
  const safeTop = isStory ? 264 : 48;
  const safeBot = isStory ? H - 324 : H - 48;
  const pad = 56;

  const strokeOptical = (drawPath, lw, col = 'rgba(255,255,255,0.94)') => {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8,10,14,0.46)';
    ctx.lineWidth = lw + 2.4;
    drawPath();
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    drawPath();
    ctx.stroke();
    ctx.restore();
  };

  if (cardMode === 'session') {
    const yB = isSq ? H - 332 : safeBot - 318;
    ctx.save();
    ctx.shadowColor = 'rgba(6,8,12,0.58)';
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    drawBRiverMark(ctx, pad, yB, 34, 'white');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 18px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    fillTrackedText(ctx, `B-RIVER HITA  ·  ${ja ? 'セッション記録' : 'SESSION LOG'}  ·  ${dateStr}`, pad + 48, yB + 17, 1.6, 'left');

    const sy = yB + 58;
    const maxG = session.bestGradeIdx >= 0 ? CANONICAL_GRADES[session.bestGradeIdx] : null;
    const cols = [
      { v: String(session.tops || 0),                         l: ja ? '完登' : 'TOPS' },
      { v: String(session.flashes || 0).padStart(2, '0'),     l: ja ? '一撃' : 'FLASH' },
      { v: maxG ? maxG.ja : '—',                              l: ja ? '最高' : 'MAX', bar: maxG ? maxG.color : '#60A5FA' },
    ];
    cols.forEach((c, i) => {
      const cx = pad + i * 310;
      if (i > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.fillRect(cx - 28, sy + 6, 1.5, 62);
      }
      if (c.bar) {
        ctx.fillStyle = c.bar;
        ctx.fillRect(cx, sy + 6, 5, 58);
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `700 56px ${styleKey === 'ceramic' ? FONT_SERIF : FONT_SANS}`;
      ctx.textBaseline = 'top';
      ctx.fillText(c.v, cx + (c.bar ? 18 : 0), sy);
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.font = `600 14px ${FONT_MONO}`;
      fillTrackedText(ctx, c.l, cx + (c.bar ? 18 : 2), sy + 64, 1.8, 'left');
    });

    const bY = sy + 118;
    const bH = 74;
    const bw = (W - pad * 2 - 11 * 12) / 12;
    const pyr = session.pyramid || new Array(12).fill(0);
    const maxC = Math.max(...pyr, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.40)';
    ctx.fillRect(pad, bY + bH, W - pad * 2, 1.5);
    CANONICAL_GRADES.forEach((g, idx) => {
      const cnt = pyr[idx] || 0;
      const hh = cnt > 0 ? Math.max(16, (cnt / maxC) * (bH - 6)) : 5;
      const bx = pad + idx * (bw + 12);
      ctx.fillStyle = cnt > 0 ? g.color : 'rgba(255,255,255,0.24)';
      ctx.fillRect(bx, bY + bH - hh, bw, hh);
      ctx.fillStyle = 'rgba(255,255,255,0.76)';
      ctx.font = `600 13px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(g.ja, bx + bw / 2, bY + bH + 10);
    });
    ctx.restore();
    return;
  }

  // Upper-right Leica Viewfinder Micro-Topo Constellation built from REAL hold coordinates
  const topoW = isSq ? 248 : 292;
  const topoH = isSq ? 290 : 374;
  const tx0 = W - pad - topoW;
  const ty0 = safeTop + 8;

  const arm = 16;
  strokeOptical(() => {
    ctx.beginPath();
    ctx.moveTo(tx0, ty0 + arm); ctx.lineTo(tx0, ty0); ctx.lineTo(tx0 + arm, ty0);
    ctx.moveTo(tx0 + topoW - arm, ty0); ctx.lineTo(tx0 + topoW, ty0); ctx.lineTo(tx0 + topoW, ty0 + arm);
    ctx.moveTo(tx0, ty0 + topoH - arm); ctx.lineTo(tx0, ty0 + topoH); ctx.lineTo(tx0 + arm, ty0 + topoH);
    ctx.moveTo(tx0 + topoW - arm, ty0 + topoH); ctx.lineTo(tx0 + topoW, ty0 + topoH); ctx.lineTo(tx0 + topoW, ty0 + topoH - arm);
  }, 1.6, 'rgba(255,255,255,0.82)');

  if (styleKey === 'carbon' || styleKey === 'titanium') {
    strokeOptical(() => {
      ctx.beginPath();
      for (let k = 0; k <= 4; k++) {
        const yy = ty0 + 28 + (k / 4) * (topoH - 56);
        ctx.moveTo(tx0 + topoW - 9, yy);
        ctx.lineTo(tx0 + topoW - 2, yy);
      }
    }, 1.2, 'rgba(255,255,255,0.52)');
  }

  const cropData = extractRealPanelCrop(route, panelRuntime, topoW - 44, topoH - 44, 0.14);
  const topoHolds = cropData.holds.map((h) => ({ ...h, px: tx0 + 22 + h.px, py: ty0 + 22 + h.py }));
  const spine = topoHolds.filter((h) => h.role !== 'foot').sort((a, b) => b.py - a.py);
  const segs = buildCentripetalBeziers(spine);
  if (segs.length) {
    strokeOptical(() => {
      ctx.beginPath();
      segs.forEach((s, i) => {
        if (i === 0) ctx.moveTo(s.p1.px, s.p1.py);
        ctx.bezierCurveTo(s.b1.px, s.b1.py, s.b2.px, s.b2.py, s.p2.px, s.p2.py);
      });
    }, 1.9, styleKey === 'ceramic' ? '#F2EFE9' : '#FFFFFF');
  }

  for (const h of topoHolds) {
    const isStart = h.role === 'start' || h.role === 'start_l' || h.role === 'start_r';
    if (h.kind === 'volume') {
      const d = 8.5;
      strokeOptical(() => {
        ctx.beginPath();
        ctx.moveTo(h.px, h.py - d); ctx.lineTo(h.px + d, h.py);
        ctx.lineTo(h.px, h.py + d); ctx.lineTo(h.px - d, h.py);
        ctx.closePath();
      }, 1.8, '#FFFFFF');
    } else if (h.role === 'top') {
      strokeOptical(() => { ctx.beginPath(); ctx.arc(h.px, h.py, 11.5, 0, Math.PI * 2); }, 1.3, 'rgba(255,255,255,0.75)');
      strokeOptical(() => { ctx.beginPath(); ctx.arc(h.px, h.py, 6.5, 0, Math.PI * 2); }, 1.8, '#FFFFFF');
      ctx.beginPath();
      ctx.arc(h.px, h.py, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = grade.color;
      ctx.fill();
    } else if (isStart) {
      strokeOptical(() => { ctx.beginPath(); ctx.arc(h.px, h.py, 7, 0, Math.PI * 2); }, 1.8, '#FFFFFF');
      strokeOptical(() => {
        ctx.beginPath();
        ctx.moveTo(h.px - 12, h.py + 10); ctx.lineTo(h.px - 6, h.py + 2);
        ctx.moveTo(h.px - 7, h.py + 12);  ctx.lineTo(h.px - 1, h.py + 4);
      }, 1.8, grade.color);
    } else {
      strokeOptical(() => { ctx.beginPath(); ctx.arc(h.px, h.py, h.role === 'foot' ? 4 : 5.5, 0, Math.PI * 2); }, 1.6, '#FFFFFF');
    }
  }

  // Lower-left Broadcast Telemetry Rail
  const ay = safeBot - (isSq ? 186 : 210);
  ctx.save();
  ctx.shadowColor = 'rgba(6,8,12,0.58)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 2;

  if (cardMode === 'ascent' && ascentSpec) {
    const tagCol = styleKey === 'aluminum' ? '#B8332A' : ascentSpec.col;
    roundRectPath(ctx, pad, ay - 48, 300, 34, 6);
    ctx.fillStyle = 'rgba(12,14,18,0.78)';
    ctx.fill();
    ctx.strokeStyle = tagCol;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    drawLucide(ctx, ascentSpec.icon, pad + 20, ay - 31, 16, tagCol, 2.2);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 13.5px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    fillTrackedText(ctx, `${ascentSpec.en} · ${dateStr}`, pad + 38, ay - 30.5, 1.3, 'left');
  }

  // 5px Vertical Kyū Accent Bar
  ctx.fillStyle = 'rgba(0,0,0,0.44)';
  roundRectPath(ctx, pad - 1, ay - 1, 7, 102, 3);
  ctx.fill();
  ctx.fillStyle = grade.color;
  roundRectPath(ctx, pad, ay, 5, 100, 2.5);
  ctx.fill();

  const rx = pad + 22;
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 22px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  fillTrackedText(ctx, `${grade.ja}  ·  ${grade.en.toUpperCase()}  /  ${wallInfo.en.toUpperCase()} ${wallInfo.deg}`, rx, ay + 2, 1.4, 'left');

  const fam = styleKey === 'ceramic' ? FONT_SERIF : FONT_SANS;
  const wt = styleKey === 'ceramic' ? 500 : 750;
  const fit = fitSingleLine(ctx, route.name || 'B-River Problem', W - rx - pad, 52, 30, wt, fam);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `${wt} ${fit.size}px ${fam}`;
  ctx.fillText(fit.text, rx, ay + 38);

  const ruleY = ay + 118;
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.fillRect(pad, ruleY + 1, 460, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.fillRect(pad, ruleY, 460, 1);

  drawBRiverMark(ctx, pad, ruleY + 15, 26, 'white');
  drawWallGlyph(ctx, data.wallLetter, pad + 38, ruleY + 18, 20, '#FFFFFF');
  ctx.fillStyle = 'rgba(255,255,255,0.90)';
  ctx.font = `600 16px ${FONT_MONO}`;
  ctx.textBaseline = 'middle';
  fillTrackedText(ctx, `B-RIVER HITA  |  ${data.holdCount} HOLDS  |  SET ${data.setterName.toUpperCase()}`, pad + 70, ruleY + 28, 1.5, 'left');
  ctx.restore();
}

// =========================================================================
// MAIN 4 MACHINED SLAB RENDERERS (Full 1080px Virtual Coordinate System)
// =========================================================================
function renderChronoTitanium(ctx, W, H, data) {
  const { ratio, cardMode, route, grade, wallInfo, wallLetter, ascentSpec, session, panelRuntime, lang, shareUrl, dateStr, climberName, setterName, holdCount, faName, problemCode } = data;
  const isStory = ratio === 'story', isSq = ratio === 'square', ja = lang === 'ja';
  const isAscent = cardMode === 'ascent';
  const isFA = isAscent && ascentSpec?.id === 'fa';
  const safeTop = isStory ? 260 : 48, safeBot = isStory ? H - 322 : H - 48;

  ctx.fillStyle = '#07080B';
  ctx.fillRect(0, 0, W, H);
  const sp = ctx.createRadialGradient(W * 0.5, H * 0.28, 30, W * 0.5, H * 0.45, W * 0.78);
  sp.addColorStop(0, 'rgba(24, 28, 36, 0.58)');
  sp.addColorStop(1, 'rgba(7, 8, 11, 0)');
  ctx.fillStyle = sp;
  ctx.fillRect(0, 0, W, H);

  const m = isSq ? 42 : 52;
  const sx = m, sy = safeTop, sw = W - m * 2, sh = safeBot - safeTop, rSlab = 32;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.78)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 18;
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  const tiG = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  tiG.addColorStop(0.00, '#282C33');
  tiG.addColorStop(0.24, '#1D2026');
  tiG.addColorStop(0.60, '#15181D');
  tiG.addColorStop(1.00, '#121418');
  ctx.fillStyle = tiG;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  ctx.clip();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = ctx.createPattern(getBrushedTitaniumTile(), 'repeat');
  ctx.fillRect(sx, sy, sw, sh);
  ctx.restore();

  roundRectPath(ctx, sx + 0.75, sy + 0.75, sw - 1.5, sh - 1.5, rSlab);
  const rim = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  if (isFA || (cardMode !== 'session' && grade.dan)) {
    rim.addColorStop(0.00, '#DFCBB0');
    rim.addColorStop(0.28, '#B8A283');
    rim.addColorStop(0.60, '#6B5D4A');
    rim.addColorStop(1.00, '#C7B398');
    ctx.lineWidth = 1.75;
  } else {
    rim.addColorStop(0.00, 'rgba(235,242,255,0.30)');
    rim.addColorStop(0.25, 'rgba(235,242,255,0.10)');
    rim.addColorStop(0.65, 'rgba(255,255,255,0.03)');
    rim.addColorStop(1.00, 'rgba(200,212,230,0.12)');
    ctx.lineWidth = 1.25;
  }
  ctx.strokeStyle = rim;
  ctx.stroke();

  roundRectPath(ctx, sx + 2.5, sy + 2.5, sw - 5, sh - 5, rSlab - 2);
  const ch = ctx.createLinearGradient(sx, sy, sx + sw * 0.65, sy + sh * 0.55);
  ch.addColorStop(0, 'rgba(255,255,255,0.28)');
  ch.addColorStop(0.20, 'rgba(235,244,255,0.10)');
  ch.addColorStop(0.45, 'rgba(255,255,255,0)');
  ch.addColorStop(1, 'rgba(0,0,0,0.40)');
  ctx.strokeStyle = ch;
  ctx.lineWidth = 1;
  ctx.stroke();

  const p = 20, ix = sx + p, iy = sy + p, iw = sw - p * 2, ih = sh - p * 2;
  const headH = isSq ? 132 : 156, plateH = isSq ? 134 : 158;

  roundRectPath(ctx, ix, iy, iw, headH, 16);
  const hg = ctx.createLinearGradient(ix, iy, ix, iy + headH);
  hg.addColorStop(0, '#0C0E12');
  hg.addColorStop(1, '#12151B');
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const c1W = iw * 0.57, c2W = iw * 0.21, c3W = iw - c1W - c2W;
  drawBRiverMark(ctx, ix + 20, iy + 22, 36, 'silver');
  ctx.fillStyle = isFA ? '#C7B398' : '#8A93A2';
  ctx.font = `600 13.5px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  const eyebrow = cardMode === 'session'
    ? (ja ? 'セッション記録 · B-RIVER 日田' : 'SESSION LOG · B-RIVER HITA')
    : isAscent
      ? (ja ? `登攀記録 · 課題 № ${problemCode}` : `ASCENT LOG · PROBLEM № ${problemCode}`)
      : (ja ? `課題 № ${problemCode} · B-RIVER 日田` : `PROBLEM № ${problemCode} · B-RIVER HITA`);
  fillTrackedText(ctx, eyebrow, ix + 68, iy + 28, 1.4, 'left');

  const titleStr = cardMode === 'session' ? `${climberName} · LOGBOOK` : (route?.name || 'B-River');
  const tf = fitSingleLine(ctx, titleStr, c1W - 36, isSq ? 34 : 40, 22, 700, FONT_SANS);
  ctx.fillStyle = '#F2F4F7';
  ctx.font = `700 ${tf.size}px ${FONT_SANS}`;
  ctx.fillText(tf.text, ix + 22, iy + (isSq ? 74 : 86));

  drawEngravedDivider(ctx, ix + c1W, iy + 14, ix + c1W, iy + headH - 14, 'dark');

  const c2X = ix + c1W;
  ctx.fillStyle = '#6C7380';
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  if (isAscent && ascentSpec) {
    fillTrackedText(ctx, ja ? 'スタイル' : 'STYLE', c2X + c2W / 2, iy + 20, 1.5, 'center');
    drawLucide(ctx, ascentSpec.icon, c2X + c2W / 2, iy + headH * 0.50, 28, ascentSpec.col, 2.0);
    ctx.fillStyle = ascentSpec.col;
    ctx.font = `700 14px ${FONT_MONO}`;
    fillTrackedText(ctx, ascentSpec.short, c2X + c2W / 2, iy + headH - 34, 1.5, 'center');
  } else if (cardMode === 'session') {
    fillTrackedText(ctx, ja ? '完登数' : 'TOPS', c2X + c2W / 2, iy + 20, 1.5, 'center');
    ctx.fillStyle = '#F2F4F7';
    ctx.font = `700 40px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(session.tops || 0), c2X + c2W / 2, iy + 50);
    ctx.fillStyle = '#8A93A2';
    ctx.font = `600 12px ${FONT_MONO}`;
    fillTrackedText(ctx, `${session.flashes || 0} FLASH`, c2X + c2W / 2, iy + headH - 30, 1.2, 'center');
  } else {
    fillTrackedText(ctx, ja ? '傾斜' : 'INCLINE', c2X + c2W / 2, iy + 20, 1.5, 'center');
    drawWallGlyph(ctx, wallLetter, c2X + c2W / 2 - 15, iy + 46, 30, '#D4DBE6');
    ctx.fillStyle = '#F2F4F7';
    ctx.font = `700 16px ${FONT_MONO}`;
    fillTrackedText(ctx, `${wallLetter} · ${wallInfo.deg}`, c2X + c2W / 2, iy + headH - 32, 1.0, 'center');
  }

  drawEngravedDivider(ctx, ix + c1W + c2W, iy + 14, ix + c1W + c2W, iy + headH - 14, 'dark');

  const c3X = ix + c1W + c2W;
  const actG = cardMode === 'session' ? (CANONICAL_GRADES[session.bestGradeIdx] || CANONICAL_GRADES[2]) : grade;
  const gx = c3X + 12, gy = iy + 12, gw = c3W - 24, gh = headH - 24;
  roundRectPath(ctx, gx, gy, gw, gh, 10);
  ctx.fillStyle = '#090B0F';
  ctx.fill();
  ctx.strokeStyle = actG.dan ? 'rgba(223,203,176,0.45)' : 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.save();
  roundRectPath(ctx, gx, gy, gw, gh, 10);
  ctx.clip();
  ctx.fillStyle = actG.color;
  ctx.fillRect(gx, gy, gw, 5);
  ctx.restore();

  ctx.fillStyle = '#F2F4F7';
  ctx.font = `700 ${actG.dan ? 42 : 50}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardMode === 'session' && session.bestGradeIdx < 0 ? '—' : actG.ja, gx + gw / 2, gy + gh * 0.48);
  ctx.fillStyle = '#8A93A2';
  ctx.font = `600 12.5px ${FONT_MONO}`;
  fillTrackedText(ctx, cardMode === 'session' && session.bestGradeIdx < 0 ? 'MAX' : actG.en.toUpperCase(), gx + gw / 2, gy + gh * 0.80, 1.4, 'center');
  ctx.textAlign = 'left';

  const winY = iy + headH + 16, winH = ih - headH - plateH - 32;
  ctx.save();
  roundRectPath(ctx, ix, winY, iw, winH, 16);
  ctx.clip();
  if (cardMode === 'session') {
    drawSessionBay(ctx, ix, winY, iw, winH, session, 'titanium', lang);
  } else {
    paintRealWallAperture(ctx, ix, winY, iw, winH, route, panelRuntime, 'titanium', grade, isFA || grade.dan, wallInfo);
    if (isAscent && ascentSpec) {
      const bh = 60, by = winY + winH - bh;
      ctx.fillStyle = 'rgba(10,12,16,0.86)';
      ctx.fillRect(ix, by, iw, bh);
      ctx.fillStyle = ascentSpec.col;
      ctx.fillRect(ix, by, iw, 2);
      drawLucide(ctx, ascentSpec.icon, ix + 34, by + bh / 2, 22, ascentSpec.col, 2.0);
      ctx.fillStyle = ascentSpec.col;
      ctx.font = `700 17px ${FONT_MONO}`;
      ctx.textBaseline = 'middle';
      fillTrackedText(ctx, ascentSpec.label, ix + 60, by + bh / 2, 1.8, 'left');
      ctx.fillStyle = '#D4DBE6';
      ctx.font = `600 15px ${FONT_MONO}`;
      fillTrackedText(ctx, `${climberName.toUpperCase()}  ·  ${dateStr}`, ix + iw - 24, by + bh / 2, 1.2, 'right');
    }
  }
  ctx.restore();
  drawRecessInnerShadow(ctx, ix, winY, iw, winH, 16);
  drawSapphireGlint(ctx, ix, winY, iw, winH, 16, (isFA || grade.dan) ? 0.064 : 0.050);
  roundRectPath(ctx, ix, winY, iw, winH, 16);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const py = winY + winH + 16;
  roundRectPath(ctx, ix, py, iw, plateH, 16);
  ctx.fillStyle = '#0D0F13';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const qrS = plateH - 26, qrX = ix + iw - qrS - 16;
  drawRealQR(ctx, shareUrl, qrX, py + 13, qrS, { fg: '#0E1014', bg: '#EBECE8', radius: 10 });

  const dataW = qrX - ix - 22;
  const cols = cardMode === 'session'
    ? [
        { k: ja ? 'クライマー' : 'CLIMBER', v: climberName },
        { k: ja ? '得意壁' : 'FAV WALL',    v: session.favWall || 'All Walls' },
        { k: ja ? '記録日' : 'LOGGED',      v: dateStr },
      ]
    : [
        { k: ja ? 'セッター' : 'SETTER',  v: setterName },
        { k: ja ? 'ホールド' : 'HOLDS',   v: String(holdCount).padStart(2, '0') },
        { k: ja ? '初登' : 'FIRST ASCENT', v: faName || 'OPEN' },
      ];
  const cw3 = dataW / 3;
  cols.forEach((c, i) => {
    const cx = ix + 24 + i * cw3;
    if (i > 0) drawEngravedDivider(ctx, cx - 14, py + 24, cx - 14, py + plateH - 44, 'dark');
    ctx.fillStyle = '#6C7380';
    ctx.font = `600 12px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    fillTrackedText(ctx, c.k, cx, py + (isSq ? 24 : 30), 1.4, 'left');
    const vf = fitSingleLine(ctx, c.v, cw3 - 22, isSq ? 22 : 25, 16, 700, FONT_SANS);
    ctx.fillStyle = '#F2F4F7';
    ctx.font = `700 ${vf.size}px ${FONT_SANS}`;
    ctx.fillText(vf.text, cx, py + (isSq ? 46 : 54));
  });
  ctx.fillStyle = '#5E6572';
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.textBaseline = 'bottom';
  fillTrackedText(ctx, 'HITA, OITA  ·  33.32°N 130.94°E  ·  B-RIVER 3D', ix + 24, py + plateH - 18, 1.5, 'left');
}

function renderDieterAluminum(ctx, W, H, data) {
  const { ratio, cardMode, route, grade, wallInfo, wallLetter, ascentSpec, session, panelRuntime, lang, shareUrl, dateStr, climberName, setterName, holdCount, faName, problemCode } = data;
  const isStory = ratio === 'story', isSq = ratio === 'square', ja = lang === 'ja';
  const isAscent = cardMode === 'ascent';
  const safeTop = isStory ? 260 : 48, safeBot = isStory ? H - 322 : H - 48;

  const bg = ctx.createRadialGradient(W * 0.5, H * 0.45, 40, W * 0.5, H * 0.45, W * 0.86);
  bg.addColorStop(0, '#1A1C20');
  bg.addColorStop(1, '#0C0D10');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const m = isSq ? 42 : 52;
  const sx = m, sy = safeTop, sw = W - m * 2, sh = safeBot - safeTop, rSlab = 24;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.56)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 20;
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  const aluG = ctx.createLinearGradient(sx, sy, sx + sw * 0.85, sy + sh);
  aluG.addColorStop(0.00, '#ECECE9');
  aluG.addColorStop(0.24, '#E8E8E5');
  aluG.addColorStop(0.58, '#DFDFDB');
  aluG.addColorStop(0.86, '#D6D6D2');
  aluG.addColorStop(1.00, '#CECECA');
  ctx.fillStyle = aluG;
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  ctx.clip();
  const shn = ctx.createLinearGradient(sx, sy, sx, sy + sh * 0.28);
  shn.addColorStop(0, 'rgba(255,255,255,0.24)');
  shn.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = shn;
  ctx.fillRect(sx, sy, sw, sh * 0.30);
  ctx.globalAlpha = 0.65;
  ctx.fillStyle = ctx.createPattern(getBeadBlastedAluTile(), 'repeat');
  ctx.fillRect(sx, sy, sw, sh);
  ctx.restore();

  roundRectPath(ctx, sx + 0.5, sy + 0.5, sw - 1, sh - 1, rSlab);
  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.lineWidth = 1;
  ctx.stroke();
  roundRectPath(ctx, sx + 1.5, sy + 1.5, sw - 3, sh - 3, rSlab - 1.5);
  const ch = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  ch.addColorStop(0.00, 'rgba(255,255,255,0.92)');
  ch.addColorStop(0.35, 'rgba(255,255,255,0.34)');
  ch.addColorStop(0.74, 'rgba(105,108,104,0.24)');
  ch.addColorStop(1.00, 'rgba(70,72,68,0.34)');
  ctx.strokeStyle = ch;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const INK = '#141517', SUB = '#4E5156', MUTE = '#74787E';
  const p = 26, ix = sx + p, iy = sy + p, iw = sw - p * 2, ih = sh - p * 2;
  const headH = isSq ? 128 : 150, plateH = isSq ? 132 : 154;

  const c1W = iw * 0.58, c2W = iw * 0.20, c3W = iw - c1W - c2W;
  drawBRiverMark(ctx, ix, iy + 8, 34, 'ink');
  ctx.fillStyle = MUTE;
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  const eyebrow = cardMode === 'session'
    ? (ja ? '登攀記録 · B-RIVER 日田' : 'LOGBOOK · B-RIVER HITA')
    : isAscent
      ? (ja ? `完登記録 · LINE ${problemCode}` : `ASCENT LOG · LINE ${problemCode}`)
      : (ja ? `課題 ${problemCode} · B-RIVER 日田` : `LINE ${problemCode} · B-RIVER HITA`);
  fillTrackedText(ctx, eyebrow, ix + 44, iy + 16, 1.5, 'left');

  const titleStr = cardMode === 'session' ? `${climberName} · Archive` : (route?.name || 'B-River');
  const tf = fitSingleLine(ctx, titleStr, c1W - 22, isSq ? 35 : 42, 22, 700, FONT_SANS);
  ctx.fillStyle = INK;
  ctx.font = `700 ${tf.size}px ${FONT_SANS}`;
  ctx.fillText(tf.text, ix, iy + (isSq ? 62 : 74));

  drawEngravedDivider(ctx, ix + c1W, iy + 6, ix + c1W, iy + headH - 12, 'aluminum');

  const c2X = ix + c1W;
  ctx.fillStyle = MUTE;
  ctx.font = `600 11.5px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  if (cardMode === 'session') {
    fillTrackedText(ctx, ja ? '完登数' : 'TOPS', c2X + c2W / 2, iy + 12, 1.5, 'center');
    ctx.fillStyle = INK;
    ctx.font = `700 42px ${FONT_MONO}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(session.tops || 0), c2X + c2W / 2, iy + 40);
    drawBraunGrille(ctx, c2X + (c2W - 68) / 2, iy + headH - 36, 10, 2, 7.2, 1.25);
  } else {
    fillTrackedText(ctx, ja ? '傾斜' : 'WALL', c2X + c2W / 2, iy + 12, 1.5, 'center');
    drawWallGlyph(ctx, wallLetter, c2X + c2W / 2 - 14, iy + 36, 28, INK);
    ctx.fillStyle = INK;
    ctx.font = `700 16px ${FONT_MONO}`;
    fillTrackedText(ctx, `${wallLetter} · ${wallInfo.deg}`, c2X + c2W / 2, iy + 74, 1.0, 'center');
    drawBraunGrille(ctx, c2X + (c2W - 68) / 2, iy + headH - 32, 10, 2, 7.2, 1.25);
  }

  drawEngravedDivider(ctx, ix + c1W + c2W, iy + 6, ix + c1W + c2W, iy + headH - 12, 'aluminum');

  const c3X = ix + c1W + c2W;
  const actG = cardMode === 'session' ? (CANONICAL_GRADES[session.bestGradeIdx] || CANONICAL_GRADES[2]) : grade;
  const cx3 = c3X + c3W / 2;
  const dotY = iy + 24;
  ctx.beginPath();
  ctx.arc(cx3, dotY + 1.2, 10.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx3, dotY, 10.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,22,26,0.84)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx3, dotY, 8.2, 0, Math.PI * 2);
  ctx.fillStyle = actG.color;
  ctx.fill();
  const specD = ctx.createRadialGradient(cx3 - 2.5, dotY - 2.5, 0.5, cx3, dotY, 8.2);
  specD.addColorStop(0, 'rgba(255,255,255,0.44)');
  specD.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = specD;
  ctx.fill();

  ctx.fillStyle = INK;
  ctx.font = `800 ${actG.dan ? 44 : 52}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardMode === 'session' && session.bestGradeIdx < 0 ? '—' : actG.ja, cx3, iy + headH * 0.58);
  ctx.fillStyle = SUB;
  ctx.font = `600 12px ${FONT_MONO}`;
  fillTrackedText(ctx, cardMode === 'session' && session.bestGradeIdx < 0 ? 'MAX' : actG.en.toUpperCase(), cx3, iy + headH - 22, 1.5, 'center');
  ctx.textAlign = 'left';

  drawEngravedDivider(ctx, ix, iy + headH, ix + iw, iy + headH, 'aluminum');

  const winY = iy + headH + 18, winH = ih - headH - plateH - 36;
  roundRectPath(ctx, ix - 1, winY - 1, iw + 2, winH + 2, 14);
  const cutG = ctx.createLinearGradient(ix, winY, ix + iw * 0.6, winY + winH);
  cutG.addColorStop(0.00, 'rgba(30,32,36,0.44)');
  cutG.addColorStop(0.48, 'rgba(30,32,36,0.14)');
  cutG.addColorStop(0.52, 'rgba(255,255,255,0.58)');
  cutG.addColorStop(1.00, 'rgba(255,255,255,0.88)');
  ctx.strokeStyle = cutG;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  roundRectPath(ctx, ix, winY, iw, winH, 13);
  ctx.clip();
  if (cardMode === 'session') {
    drawSessionBay(ctx, ix, winY, iw, winH, session, 'aluminum', lang);
  } else {
    paintRealWallAperture(ctx, ix, winY, iw, winH, route, panelRuntime, 'aluminum', grade, false, wallInfo);
  }
  ctx.restore();
  drawRecessInnerShadow(ctx, ix, winY, iw, winH, 13, { topDepth: 18, sideDepth: 12, topAlpha: 0.68, sideAlpha: 0.40 });
  drawSapphireGlint(ctx, ix, winY, iw, winH, 13, 0.032);

  if (isAscent && ascentSpec) {
    const hS = 78, hx = ix + iw - hS - 22, hy = winY + winH - hS + 26;
    ctx.save();
    ctx.fillStyle = '#ECECE9';
    ctx.fillRect(hx - 4, hy - 4, hS + 8, hS + 8);
    ctx.fillStyle = '#B8332A';
    ctx.fillRect(hx, hy, hS, hS);
    ctx.strokeStyle = '#ECECE9';
    ctx.lineWidth = 2;
    ctx.strokeRect(hx + 5, hy + 5, hS - 10, hS - 10);
    ctx.fillStyle = '#F7F5F0';
    ctx.font = `700 28px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ascentSpec.hanko, hx + hS / 2, hy + hS * 0.42);
    ctx.font = `700 12px ${FONT_MONO}`;
    fillTrackedText(ctx, ascentSpec.short, hx + hS / 2, hy + hS * 0.77, 1.4, 'center');
    ctx.restore();
  }

  const py = winY + winH + 18;
  drawEngravedDivider(ctx, ix, py, ix + iw, py, 'aluminum');

  const qrS = plateH - 18, qrX = ix + iw - qrS;
  drawRealQR(ctx, shareUrl, qrX, py + 12, qrS, { fg: INK, borderless: true });

  const dataW = qrX - ix - 22;
  const cols = cardMode === 'session'
    ? [
        { k: ja ? 'クライマー' : 'CLIMBER', v: climberName },
        { k: ja ? '一撃数' : 'FLASHES',     v: String(session.flashes || 0).padStart(2, '0') },
        { k: ja ? '初登数' : 'FA COUNT',    v: String(session.firstAscents || 0).padStart(2, '0') },
      ]
    : isAscent && ascentSpec
      ? [
          { k: ja ? '登攀者' : 'ASCENT BY', v: climberName },
          { k: ja ? 'スタイル' : 'STYLE',   v: ascentSpec.short },
          { k: ja ? '日付' : 'DATE',        v: dateStr },
        ]
      : [
          { k: ja ? 'セッター' : 'SETTER',  v: setterName },
          { k: ja ? 'ホールド' : 'HOLDS',   v: String(holdCount).padStart(2, '0') },
          { k: ja ? '初登' : 'FA',          v: faName || 'OPEN' },
        ];
  const cw3 = dataW / 3;
  cols.forEach((c, i) => {
    const cx = ix + i * cw3;
    if (i > 0) drawEngravedDivider(ctx, cx - 12, py + 20, cx - 12, py + plateH - 36, 'aluminum');
    ctx.fillStyle = MUTE;
    ctx.font = `600 11.5px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    fillTrackedText(ctx, c.k, cx, py + (isSq ? 20 : 26), 1.4, 'left');
    const vf = fitSingleLine(ctx, c.v, cw3 - 20, isSq ? 21 : 24, 15, 700, FONT_SANS);
    ctx.fillStyle = INK;
    ctx.font = `700 ${vf.size}px ${FONT_SANS}`;
    ctx.fillText(vf.text, cx, py + (isSq ? 42 : 48));
  });
  ctx.fillStyle = MUTE;
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.textBaseline = 'bottom';
  fillTrackedText(ctx, 'B-RIVER BOULDERING  ·  HITA, OITA  ·  JAPAN', ix, py + plateH - 8, 1.5, 'left');
}

function renderVeilanceCeramic(ctx, W, H, data) {
  const { ratio, cardMode, route, grade, wallInfo, ascentSpec, session, panelRuntime, lang, shareUrl, dateStr, climberName, setterName, holdCount, faName, problemCode } = data;
  const isStory = ratio === 'story', isSq = ratio === 'square', ja = lang === 'ja';
  const isFA = cardMode === 'ascent' && ascentSpec?.id === 'fa';
  const isElevated = isFA || (cardMode !== 'session' && grade.dan);
  const safeTop = isStory ? 260 : 48, safeBot = isStory ? H - 322 : H - 48;

  ctx.fillStyle = '#08090B';
  ctx.fillRect(0, 0, W, H);

  const m = isSq ? 42 : 52;
  const sx = m, sy = safeTop, sw = W - m * 2, sh = safeBot - safeTop, rSlab = 18;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 16;
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  ctx.fillStyle = '#121316';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  ctx.clip();
  const dl = ctx.createRadialGradient(sx + sw * 0.24, sy + sh * 0.12, 20, sx + sw * 0.24, sy + sh * 0.12, Math.max(sw, sh) * 0.88);
  dl.addColorStop(0.00, 'rgba(36,39,46,0.80)');
  dl.addColorStop(0.45, 'rgba(20,21,25,0.38)');
  dl.addColorStop(1.00, 'rgba(11,12,15,0.55)');
  ctx.fillStyle = dl;
  ctx.fillRect(sx, sy, sw, sh);
  if (isElevated) {
    const wrm = ctx.createRadialGradient(sx + sw * 0.88, sy + sh * 0.90, 10, sx + sw * 0.88, sy + sh * 0.90, sw * 0.50);
    wrm.addColorStop(0, 'rgba(206,182,142,0.048)');
    wrm.addColorStop(1, 'rgba(206,182,142,0)');
    ctx.fillStyle = wrm;
    ctx.fillRect(sx, sy, sw, sh);
  }
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = ctx.createPattern(getCeramicToothTile(), 'repeat');
  ctx.fillRect(sx, sy, sw, sh);
  ctx.restore();

  roundRectPath(ctx, sx + 0.75, sy + 0.75, sw - 1.5, sh - 1.5, rSlab);
  const brd = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  if (isElevated) {
    brd.addColorStop(0.00, '#EADBC0');
    brd.addColorStop(0.22, '#C7AE84');
    brd.addColorStop(0.52, '#70614A');
    brd.addColorStop(0.82, '#AC946D');
    brd.addColorStop(1.00, '#DAC5A2');
    ctx.lineWidth = 1.6;
  } else {
    brd.addColorStop(0.00, 'rgba(226,230,238,0.22)');
    brd.addColorStop(0.50, 'rgba(226,230,238,0.06)');
    brd.addColorStop(1.00, 'rgba(226,230,238,0.14)');
    ctx.lineWidth = 1.25;
  }
  ctx.strokeStyle = brd;
  ctx.stroke();

  if (isElevated) {
    roundRectPath(ctx, sx + 9.5, sy + 9.5, sw - 19, sh - 19, 11);
    ctx.strokeStyle = 'rgba(218,197,162,0.16)';
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }

  const IVORY = '#F2EFE9', PEWTER = '#8C9099', BRASS = '#C9B28A';
  const RULE = isElevated ? 'rgba(201,178,138,0.22)' : 'rgba(242,239,233,0.10)';
  const p = 28, ix = sx + p, iy = sy + p, iw = sw - p * 2, ih = sh - p * 2;
  const headH = isSq ? 132 : 154, plateH = isSq ? 132 : 154;

  const c1W = iw * 0.62, c2W = iw * 0.16, c3W = iw - c1W - c2W;
  drawBRiverMark(ctx, ix, iy + 6, 32, 'ivory');
  ctx.fillStyle = isElevated ? BRASS : PEWTER;
  ctx.font = `600 12.5px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  const kicker = cardMode === 'session'
    ? 'B-RIVER ARCHIVE  ·  33.32°N 130.94°E'
    : cardMode === 'ascent' && ascentSpec
      ? `${ascentSpec.label}  ·  ${dateStr}`
      : `${ja ? '課題' : 'PROBLEM'} ${problemCode}  ·  33.32°N 130.94°E`;
  fillTrackedText(ctx, kicker, ix + 44, iy + 14, 2.0, 'left');

  const titleStr = cardMode === 'session' ? `${climberName}, Hita` : (route?.name || 'B-River');
  const tf = fitSingleLine(ctx, titleStr, c1W - 24, isSq ? 40 : 48, 24, 500, FONT_SERIF);
  ctx.fillStyle = IVORY;
  ctx.font = `500 ${tf.size}px ${FONT_SERIF}`;
  ctx.fillText(tf.text, ix, iy + (isSq ? 58 : 68));

  const c2X = ix + c1W;
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(snap05(c2X), iy + 10);
  ctx.lineTo(snap05(c2X), iy + headH - 16);
  ctx.stroke();

  ctx.fillStyle = PEWTER;
  ctx.font = `600 11px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  if (cardMode === 'session') {
    fillTrackedText(ctx, 'TOPS', c2X + c2W / 2, iy + 16, 2.0, 'center');
    ctx.fillStyle = IVORY;
    ctx.font = `500 44px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(session.tops || 0), c2X + c2W / 2, iy + 46);
  } else {
    fillTrackedText(ctx, ja ? '壁面' : 'WALL', c2X + c2W / 2, iy + 16, 2.0, 'center');
    ctx.fillStyle = IVORY;
    ctx.font = `500 34px ${FONT_SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(wallInfo.deg, c2X + c2W / 2, iy + 46);
    ctx.fillStyle = PEWTER;
    ctx.font = `600 12px ${FONT_MONO}`;
    fillTrackedText(ctx, wallInfo.en.toUpperCase(), c2X + c2W / 2, iy + 96, 1.0, 'center');
  }

  const c3X = ix + c1W + c2W + 10, c3WIn = c3W - 10;
  const actG = cardMode === 'session' ? (CANONICAL_GRADES[session.bestGradeIdx] || CANONICAL_GRADES[2]) : grade;
  roundRectPath(ctx, c3X, iy + 4, c3WIn, headH - 20, 8);
  ctx.fillStyle = '#17191E';
  ctx.fill();
  ctx.save();
  roundRectPath(ctx, c3X, iy + 4, c3WIn, headH - 20, 8);
  ctx.clip();
  ctx.fillStyle = rgba(actG.color, 0.12);
  ctx.fillRect(c3X, iy + 4, c3WIn, headH - 20);
  ctx.fillStyle = actG.color;
  ctx.fillRect(c3X + c3WIn - 5, iy + 4, 5, headH - 20);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  roundRectPath(ctx, c3X, iy + 4, c3WIn, headH - 20, 8);
  ctx.stroke();

  ctx.fillStyle = IVORY;
  ctx.font = `500 ${actG.dan ? 44 : 52}px ${FONT_SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cardMode === 'session' && session.bestGradeIdx < 0 ? '—' : actG.ja, c3X + (c3WIn - 5) / 2, iy + (headH - 20) * 0.44 + 4);
  ctx.fillStyle = PEWTER;
  ctx.font = `600 11.5px ${FONT_SANS}`;
  fillTrackedText(ctx, cardMode === 'session' && session.bestGradeIdx < 0 ? 'MAX' : actG.en.toUpperCase(), c3X + (c3WIn - 5) / 2, iy + (headH - 20) * 0.80 + 4, 1.8, 'center');
  ctx.textAlign = 'left';

  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ix, snap05(iy + headH));
  ctx.lineTo(ix + iw, snap05(iy + headH));
  ctx.stroke();

  const winY = iy + headH + 18, winH = ih - headH - plateH - 36;
  ctx.save();
  roundRectPath(ctx, ix, winY, iw, winH, 8);
  ctx.clip();
  if (cardMode === 'session') {
    drawSessionBay(ctx, ix, winY, iw, winH, session, 'ceramic', lang);
  } else {
    paintRealWallAperture(ctx, ix, winY, iw, winH, route, panelRuntime, 'ceramic', grade, isElevated, wallInfo);
    if (cardMode === 'ascent' && ascentSpec) {
      ctx.fillStyle = 'rgba(12,13,16,0.82)';
      ctx.fillRect(ix + 20, winY + 20, 340, 44);
      ctx.strokeStyle = isElevated ? BRASS : 'rgba(242,239,233,0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ix + 20, winY + 20, 340, 44);
      ctx.fillStyle = isElevated ? BRASS : IVORY;
      ctx.font = `600 13px ${FONT_SANS}`;
      ctx.textBaseline = 'middle';
      fillTrackedText(ctx, `${ascentSpec.label}  ·  ${climberName.toUpperCase()}`, ix + 36, winY + 42, 1.6, 'left');
    }
  }
  ctx.restore();
  drawRecessInnerShadow(ctx, ix, winY, iw, winH, 8, { topDepth: 12, sideDepth: 8, topAlpha: 0.46, sideAlpha: 0.22 });
  roundRectPath(ctx, ix, winY, iw, winH, 8);
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.stroke();

  const py = winY + winH + 18;
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ix, snap05(py));
  ctx.lineTo(ix + iw, snap05(py));
  ctx.stroke();

  const qrS = plateH - 18, qrX = ix + iw - qrS;
  drawRealQR(ctx, shareUrl, qrX, py + 12, qrS, { fg: '#121316', bg: '#E6E2DA', radius: 6 });

  ctx.fillStyle = isElevated ? BRASS : PEWTER;
  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  const subTop = cardMode === 'session'
    ? `HITA, OITA  ·  ${session.flashes || 0} FLASHES  ·  ${session.firstAscents || 0} FIRST ASCENTS`
    : `${ja ? 'セッター' : 'SET BY'} ${setterName.toUpperCase()}  ·  ${holdCount} ${ja ? 'ホールド' : 'HOLDS'}  ·  ${faName ? 'FA ' + faName.toUpperCase() : 'FA OPEN'}`;
  fillTrackedText(ctx, subTop, ix, py + (isSq ? 24 : 30), 1.6, 'left');

  ctx.fillStyle = IVORY;
  ctx.font = `500 ${isSq ? 24 : 28}px ${FONT_SERIF}`;
  ctx.fillText(cardMode === 'session' ? `B-River Bouldering — ${dateStr}` : 'B-River Bouldering, Hita', ix, py + (isSq ? 52 : 62));
  ctx.fillStyle = PEWTER;
  ctx.font = `600 11.5px ${FONT_MONO}`;
  ctx.textBaseline = 'bottom';
  fillTrackedText(ctx, `OITA PREFECTURE, JAPAN  ·  ${dateStr}`, ix, py + plateH - 10, 1.6, 'left');
}

function renderProTelemetryCarbon(ctx, W, H, data) {
  const { ratio, cardMode, route, grade, wallInfo, wallLetter, ascentSpec, session, panelRuntime, lang, shareUrl, dateStr, climberName, setterName, holdCount, faName, problemCode } = data;
  const isStory = ratio === 'story', isSq = ratio === 'square';
  const isAscent = cardMode === 'ascent';
  const safeTop = isStory ? 260 : 48, safeBot = isStory ? H - 322 : H - 48;

  ctx.fillStyle = '#06070A';
  ctx.fillRect(0, 0, W, H);

  const m = isSq ? 42 : 52;
  const sx = m, sy = safeTop, sw = W - m * 2, sh = safeBot - safeTop, rSlab = 20;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.80)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 18;
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  ctx.fillStyle = '#101216';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, rSlab);
  ctx.clip();
  ctx.globalAlpha = 0.86;
  ctx.fillStyle = ctx.createPattern(getDryCarbonTwillTile(), 'repeat');
  ctx.fillRect(sx, sy, sw, sh);
  ctx.globalAlpha = 1;
  const cc = ctx.createLinearGradient(sx, sy, sx, sy + sh);
  cc.addColorStop(0, 'rgba(255,255,255,0.045)');
  cc.addColorStop(0.5, 'rgba(0,0,0,0)');
  cc.addColorStop(1, 'rgba(0,0,0,0.30)');
  ctx.fillStyle = cc;
  ctx.fillRect(sx, sy, sw, sh);
  ctx.restore();

  roundRectPath(ctx, sx + 0.75, sy + 0.75, sw - 1.5, sh - 1.5, rSlab);
  const brd = ctx.createLinearGradient(sx, sy, sx, sy + sh);
  brd.addColorStop(0, 'rgba(255,255,255,0.18)');
  brd.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.strokeStyle = brd;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const p = 18, ix = sx + p, iy = sy + p, iw = sw - p * 2, ih = sh - p * 2;
  const headH = isSq ? 132 : 154, plateH = isSq ? 134 : 156;
  const actG = cardMode === 'session' ? (CANONICAL_GRADES[session.bestGradeIdx] || CANONICAL_GRADES[2]) : grade;

  ctx.save();
  roundRectPath(ctx, ix, iy, iw, headH, 12);
  ctx.clip();
  ctx.fillStyle = ctx.createPattern(getMicroDotSlateTile(), 'repeat');
  ctx.fillRect(ix, iy, iw, headH);
  ctx.restore();
  roundRectPath(ctx, ix, iy, iw, headH, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1;
  ctx.stroke();

  roundRectPath(ctx, ix + 14, iy + 14, 6, headH - 28, 2);
  ctx.fillStyle = actG.color;
  ctx.fill();

  const gBlockW = 148;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${actG.dan ? 44 : 52}px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(cardMode === 'session' && session.bestGradeIdx < 0 ? '—' : actG.ja, ix + 34, iy + headH * 0.44);
  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 13px ${FONT_MONO}`;
  fillTrackedText(ctx, cardMode === 'session' && session.bestGradeIdx < 0 ? 'MAX' : actG.en.toUpperCase(), ix + 36, iy + headH * 0.78, 1.5, 'left');

  drawEngravedDivider(ctx, ix + gBlockW + 24, iy + 16, ix + gBlockW + 24, iy + headH - 16, 'dark');

  const midX = ix + gBlockW + 44;
  const rightColW = 190;
  const midMaxW = iw - (gBlockW + 44) - rightColW - 18;
  ctx.fillStyle = isAscent && ascentSpec ? ascentSpec.col : '#94A3B8';
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  const topMeta = cardMode === 'session'
    ? `LOGBOOK  //  ${dateStr}`
    : isAscent && ascentSpec
      ? `${ascentSpec.label}  //  ROUTE BR-${problemCode}`
      : `ROUTE BR-${problemCode}  //  ${route?.category === 'gym' ? 'OFFICIAL' : 'CUSTOM'}`;
  fillTrackedText(ctx, topMeta, midX, iy + 24, 1.4, 'left');

  const titleStr = cardMode === 'session' ? `${climberName} · Telemetry` : (route?.name || 'B-River');
  const tf = fitSingleLine(ctx, titleStr, midMaxW, isSq ? 34 : 40, 22, 750, FONT_SANS);
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `750 ${tf.size}px ${FONT_SANS}`;
  ctx.fillText(tf.text, midX, iy + (isSq ? 66 : 78));

  const rxCol = ix + iw - rightColW;
  drawEngravedDivider(ctx, rxCol, iy + 16, rxCol, iy + headH - 16, 'dark');
  drawBRiverMark(ctx, rxCol + 22, iy + 22, 34, 'white');
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 16px ${FONT_MONO}`;
  ctx.textBaseline = 'top';
  ctx.fillText('B-RIVER', rxCol + 66, iy + 24);
  ctx.fillStyle = '#64748B';
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.fillText('HITA, OITA', rxCol + 66, iy + 44);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `700 17px ${FONT_MONO}`;
  ctx.fillText(cardMode === 'session' ? `${session.tops || 0} TOPS` : wallInfo.en.toUpperCase(), rxCol + 22, iy + headH - 42);

  const winY = iy + headH + 14, winH = ih - headH - plateH - 28;
  ctx.save();
  roundRectPath(ctx, ix, winY, iw, winH, 12);
  ctx.clip();
  if (cardMode === 'session') {
    drawSessionBay(ctx, ix, winY, iw, winH, session, 'carbon', lang);
  } else {
    paintRealWallAperture(ctx, ix, winY, iw, winH, route, panelRuntime, 'carbon', grade, false, wallInfo);
    if (isAscent && ascentSpec) {
      roundRectPath(ctx, ix + 20, winY + 20, 336, 46, 8);
      ctx.fillStyle = 'rgba(10,12,16,0.84)';
      ctx.fill();
      ctx.fillStyle = ascentSpec.col;
      ctx.fillRect(ix + 20, winY + 20, 5, 46);
      drawLucide(ctx, ascentSpec.icon, ix + 44, winY + 43, 18, ascentSpec.col, 2.2);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 14.5px ${FONT_MONO}`;
      ctx.textBaseline = 'middle';
      fillTrackedText(ctx, `${ascentSpec.en}  ·  ${climberName.toUpperCase()}`, ix + 64, winY + 43, 1.5, 'left');
    }
  }
  ctx.restore();
  drawRecessInnerShadow(ctx, ix, winY, iw, winH, 12);
  roundRectPath(ctx, ix, winY, iw, winH, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const py = winY + winH + 14;
  ctx.save();
  roundRectPath(ctx, ix, py, iw, plateH, 12);
  ctx.clip();
  ctx.fillStyle = ctx.createPattern(getMicroDotSlateTile(), 'repeat');
  ctx.fillRect(ix, py, iw, plateH);
  ctx.restore();
  roundRectPath(ctx, ix, py, iw, plateH, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const qrS = plateH - 24, qrX = ix + iw - qrS - 14;
  drawRealQR(ctx, shareUrl, qrX, py + 12, qrS, { fg: '#0B0D12', bg: '#F1F5F9', radius: 8 });

  const dataW = qrX - ix - 20;
  const flashPct = session.tops > 0 ? Math.round(((session.flashes || 0) / session.tops) * 100) : 0;
  const cols = cardMode === 'session'
    ? [
        { k: 'SENDS / TOPS', v: `${session.tops || 0} TOPS` },
        { k: 'FLASH RATE',   v: `${flashPct}%` },
        { k: 'FA COUNT',     v: `${String(session.firstAscents || 0).padStart(2, '0')} FA` },
      ]
    : [
        { k: 'WALL / ANGLE', v: `${wallLetter} · ${wallInfo.deg}` },
        { k: 'HOLD COUNT',   v: `${String(holdCount).padStart(2, '0')} HOLDS` },
        { k: 'VERIFIED FA',  v: faName ? faName.toUpperCase() : 'OPEN' },
      ];
  const cw3 = dataW / 3;
  cols.forEach((c, i) => {
    const cx = ix + 22 + i * cw3;
    if (i > 0) drawEngravedDivider(ctx, cx - 12, py + 20, cx - 12, py + plateH - 40, 'dark');
    ctx.fillStyle = 'rgba(148,163,184,0.72)';
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.textBaseline = 'top';
    fillTrackedText(ctx, c.k, cx, py + (isSq ? 24 : 30), 1.5, 'left');
    const vf = fitSingleLine(ctx, c.v, cw3 - 20, isSq ? 21 : 24, 15, 700, FONT_MONO);
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 ${vf.size}px ${FONT_MONO}`;
    ctx.fillText(vf.text, cx, py + (isSq ? 46 : 54));
  });
  ctx.fillStyle = '#64748B';
  ctx.font = `600 11.5px ${FONT_MONO}`;
  ctx.textBaseline = 'bottom';
  fillTrackedText(ctx, `SET BY ${setterName.toUpperCase()}  //  ${dateStr}  //  B-RIVER 3D`, ix + 22, py + plateH - 16, 1.4, 'left');
}

function buildAscentSpec(badge, lang) {
  const map = {
    fa:     { id: 'fa',     en: 'FIRST ASCENT', ja: '初登 · FIRST ASCENT', hanko: '初登', short: 'FA',   col: '#C8B08A', icon: 'crown' },
    flash:  { id: 'flash',  en: 'FLASH',        ja: '一撃 · FLASH',        hanko: '一撃', short: 'FL',   col: '#E64825', icon: 'bolt'  },
    top:    { id: 'top',    en: 'ASCENT LOG',   ja: '完登 · SENT',         hanko: '完登', short: 'SENT', col: '#4ADE80', icon: 'check' },
    podium: { id: 'podium', en: 'PODIUM',       ja: '表彰台 · PODIUM',     hanko: '入賞', short: 'TOP3', col: '#CBD5E1', icon: 'medal' },
    zone:   { id: 'zone',   en: 'ZONED',        ja: 'ゾーン · ZONED',      hanko: '到達', short: 'ZONE', col: '#A78BFA', icon: 'diamond' },
  };
  const it = map[badge] || map.top;
  return { ...it, label: lang === 'ja' ? it.ja : it.en };
}

function resolveWallLetter(route) {
  const f = String(route?.focus || '');
  const m = f.match(/wall_([A-F])/i);
  if (m) return m[1].toUpperCase();
  const hids = Object.keys(route?.holds || {});
  for (const id of hids) {
    const hm = id.match(/wall_([A-F])/i);
    if (hm) return hm[1].toUpperCase();
  }
  return 'F';
}

function deriveProblemCode(route) {
  const raw = String(route?.id || route?.name || '001');
  let h = 0;
  for (let i = 0; i < raw.length; i++) h = (h * 31 + raw.charCodeAt(i)) % 999;
  return String(Math.max(1, h)).padStart(3, '0');
}

/**
 * Primary entry point called by app.js.
 * Renders cleanly at virtual 1080px resolution scaled smoothly to either 540px preview or 1080px PNG export.
 */
export function renderMachinedShareCard(targetCanvas, opts = {}) {
  if (!targetCanvas) return null;
  const styleKey = ['titanium', 'aluminum', 'ceramic', 'carbon'].includes(opts.style) ? opts.style : 'titanium';
  const ratio = ['story', 'post', 'square'].includes(opts.ratio) ? opts.ratio : 'story';
  const sticker = Boolean(opts.sticker);
  const fullRes = Boolean(opts.fullRes);
  const lang = opts.lang === 'en' ? 'en' : 'ja';

  const W = 1080;
  const H = ratio === 'post' ? 1350 : ratio === 'square' ? 1080 : 1920;
  const outW = fullRes ? W : 540;
  const outH = fullRes ? H : Math.round(H / 2);

  // Render onto virtual 1080px canvas (or directly if fullRes) for razor-sharp typography & downsampling
  const work = fullRes ? targetCanvas : document.createElement('canvas');
  work.width = W;
  work.height = H;
  const ctx = work.getContext('2d');

  const route = opts.route || null;
  const gIdx = Math.max(0, Math.min(11, Number(route?.gradeIndex ?? 2)));
  const grade = CANONICAL_GRADES[gIdx];
  const wallLetter = resolveWallLetter(route);
  const wallInfo = WALL_INFO[wallLetter] || WALL_INFO.F;
  const now = new Date();
  const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;

  const data = {
    styleKey,
    ratio,
    cardMode: opts.cardMode || 'problem',
    route,
    grade,
    wallLetter,
    wallInfo,
    ascentSpec: opts.ascentBadge ? buildAscentSpec(opts.ascentBadge, lang) : null,
    session: opts.session || { tops: 0, flashes: 0, firstAscents: 0, bestGradeIdx: -1, pyramid: new Array(12).fill(0) },
    panelRuntime: opts.panelRuntime || {},
    lang,
    shareUrl: opts.shareUrl || window.location.href,
    dateStr,
    climberName: opts.climberName || (lang === 'ja' ? 'クライマー' : 'Climber'),
    setterName: opts.setterName || (lang === 'ja' ? 'B-River' : 'B-River'),
    holdCount: Object.keys(route?.holds || {}).length,
    faName: opts.faName || '',
    problemCode: deriveProblemCode(route),
  };

  if (sticker) {
    renderTransparentSticker(ctx, W, H, data);
  } else if (styleKey === 'aluminum') {
    renderDieterAluminum(ctx, W, H, data);
  } else if (styleKey === 'ceramic') {
    renderVeilanceCeramic(ctx, W, H, data);
  } else if (styleKey === 'carbon') {
    renderProTelemetryCarbon(ctx, W, H, data);
  } else {
    renderChronoTitanium(ctx, W, H, data);
  }

  if (!fullRes) {
    targetCanvas.width = outW;
    targetCanvas.height = outH;
    const tctx = targetCanvas.getContext('2d');
    tctx.clearRect(0, 0, outW, outH);
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(work, 0, 0, W, H, 0, 0, outW, outH);
    work.width = 0;
    work.height = 0;
  }

  return targetCanvas;
}
