/**
 * B-River 3D — Story Card & Transparent Sticker Engine (v3)
 *
 * Flagship 3-Card Collection (exact cycle order):
 *  1. 'spine'     — Spine Lookbook (Default #1): Chalk book spine + official pillar obi + full-height vertical climb stage
 *  2. 'editorial' — Editorial Cover (#2): Full-bleed 3D climb + 10-stop clothoid scrims + solid pillar tape + clean empty top-right
 *  3. 'swiss'     — Swiss Poster (#3): Official refined pillar grade backdrop + tall 3:4 portrait window (792×1056)
 *
 * Every template supports:
 *  - Story Card (opaque 3D multi-wall capture) AND Transparent Sticker (alpha = 0, zero-halo evenodd cutouts, zero Toppo map)
 *  - Climber-first storytelling (WHO posted + real Lucide gradient avatar + WHAT they did + WHAT climb + B-RIVER HITA + toggleable QR)
 *  - 9:16 Story (1080×1920, strictly inside IG safe zones y: 224..1656), 4:5 Post (1080×1350), and 1:1 Square (1080×1080)
 *  - Unified Session / Logbook Summary Cards with the official 9-grade B-River pillar color pyramid (8級 → 初段)
 */

import { generateQrMatrix } from './qr.js?v=32';
import { BADGE_ICON_BY_ID } from './icons.js?v=30';

export const SHARE_CARD_STYLES = [
  { id: 'spine',     labelEn: 'Spine',     labelJa: 'スパイン' },
  { id: 'editorial', labelEn: 'Editorial', labelJa: 'エディトリアル' },
  { id: 'swiss',     labelEn: 'Swiss',     labelJa: 'スイス' },
];

export const OFFICIAL_GRADES = [
  { idx: 0,  ja: '8級',  en: '8 Kyū', color: '#D64C8A', posterBg: '#D44A88', posterBg2: '#C23D79', posterInk: '#FFF8FB', lightInk: true,  dan: false },
  { idx: 1,  ja: '7級',  en: '7 Kyū', color: '#F3C31E', posterBg: '#F4C520', posterBg2: '#E7B412', posterInk: '#17140C', lightInk: false, dan: false },
  { idx: 2,  ja: '6級',  en: '6 Kyū', color: '#EC6A1C', posterBg: '#EC681A', posterBg2: '#DB5810', posterInk: '#FFF9F4', lightInk: true,  dan: false },
  { idx: 3,  ja: '5級',  en: '5 Kyū', color: '#D42B34', posterBg: '#D22932', posterBg2: '#BD1E27', posterInk: '#FFF7F8', lightInk: true,  dan: false },
  { idx: 4,  ja: '4級',  en: '4 Kyū', color: '#3E9AE6', posterBg: '#3A96E4', posterBg2: '#2B83D2', posterInk: '#F6FBFF', lightInk: true,  dan: false },
  { idx: 5,  ja: '3級',  en: '3 Kyū', color: '#1B429B', posterBg: '#193E96', posterBg2: '#13317B', posterInk: '#F5F8FF', lightInk: true,  dan: false },
  { idx: 6,  ja: '2級',  en: '2 Kyū', color: '#196140', posterBg: '#175C3C', posterBg2: '#114A2F', posterInk: '#F3FAF6', lightInk: true,  dan: false },
  { idx: 7,  ja: '1級',  en: '1 Kyū', color: '#D5DBE3', posterBg: '#E3E7ED', posterBg2: '#C7CFD9', posterInk: '#141518', lightInk: false, dan: false },
  { idx: 8,  ja: '初段', en: '1 Dan', color: '#121317', posterBg: '#15171D', posterBg2: '#0B0C0F', posterInk: '#F7F8FA', lightInk: true,  dan: true  },
  { idx: 9,  ja: '二段', en: '2 Dan', color: '#E5C068', posterBg: '#181920', posterBg2: '#0E0F14', posterInk: '#F5D88B', lightInk: true,  dan: true  },
  { idx: 10, ja: '三段', en: '3 Dan', color: '#FB7185', posterBg: '#1B141A', posterBg2: '#100C10', posterInk: '#FDA4AF', lightInk: true,  dan: true  },
  { idx: 11, ja: '四段', en: '4 Dan', color: '#38BDF8', posterBg: '#111921', posterBg2: '#0B1016', posterInk: '#7DD3FC', lightInk: true,  dan: true  },
];

const NEUTRAL_GRADE = {
  idx: -1, ja: '—', en: 'Logbook', color: '#334155', posterBg: '#1C2230', posterBg2: '#11151E', posterInk: '#F1F5F9', lightInk: true, dan: false,
};

const WALL_ORDER = ['A', 'B', 'C', 'D', 'E', 'F'];
const WALL_INFO = {
  A: { en: 'Wall A', ja: 'A壁', deg: '0°'  },
  B: { en: 'Wall B', ja: 'B壁', deg: '30°' },
  C: { en: 'Wall C', ja: 'C壁', deg: '40°' },
  D: { en: 'Wall D', ja: 'D壁', deg: '57°' },
  E: { en: 'Wall E', ja: 'E壁', deg: '20°' },
  F: { en: 'Wall F', ja: 'F壁', deg: '0°'  },
};

const FONT_SANS = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", "Hiragino Sans", "Noto Sans JP", sans-serif';
const FONT_MONO = '"SF Mono", ui-monospace, Menlo, "Hiragino Sans", monospace';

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

const ACTION_ICONS = {
  crown:    ['M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z', 'M5 21h14'],
  bolt:     ['M13 2 3 14h9l-1 8 10-12h-9l1-8z'],
  medal:    ['M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15', 'M12 12a5 5 0 1 0 0 10 5 5 0 1 0 0-10z'],
  check:    ['M20 6 9 17l-5-5'],
  diamond:  ['M12 3 21 12 12 21 3 12 12 3Z'],
  sparkles: ['M12 3 13.8 8.2 19 10 13.8 11.8 12 17 10.2 11.8 5 10 10.2 8.2 12 3Z', 'M19 16v4', 'M21 18h-4'],
  target:   ['M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20z', 'M12 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12z', 'M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4z'],
  arrow:    ['M5 12h14', 'm12 5 7 7-7 7'],
};

// 10-stop Andreas Larsen eased clothoid gradient stops (zero hard banding)
const SCRIM_STOPS = [
  [0, 1], [0.19, 0.73], [0.34, 0.518], [0.47, 0.377], [0.57, 0.263],
  [0.66, 0.171], [0.75, 0.102], [0.84, 0.042], [0.92, 0.011], [1, 0],
];

const snap05 = (v) => Math.floor(v) + 0.5;

function hexToRgb(hex) {
  const s = String(hex || '#FFFFFF').replace('#', '').trim();
  const full = s.length === 3 ? s.split('').map((c) => c + c).join('') : s;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function relLum(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function traceRRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  traceRRect(ctx, x, y, w, h, r);
}

function fillTrackedText(ctx, text, x, y, track = 0, align = 'left') {
  const str = String(text ?? '');
  if (!track || str.length <= 1) {
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
    return;
  }
  const chars = Array.from(str);
  const ws = chars.map((ch) => ctx.measureText(ch).width);
  const totalW = ws.reduce((a, b) => a + b, 0) + track * (chars.length - 1);
  let cx = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
  ctx.save();
  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += ws[i] + track;
  }
  ctx.restore();
}

function fitLine(ctx, text, maxW, maxSize, minSize, weight, family) {
  const raw = String(text || '');
  for (let s = maxSize; s >= minSize; s -= 2) {
    ctx.font = `${weight} ${s}px ${family}`;
    if (ctx.measureText(raw).width <= maxW) return { size: s, text: raw };
  }
  ctx.font = `${weight} ${minSize}px ${family}`;
  let out = raw;
  while (out.length > 2 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
  return { size: minSize, text: out === raw ? raw : `${out}…` };
}

function drawBRiverMark(ctx, x, y, size, mode = 'white') {
  const { blue, chalk } = getBrandPaths();
  if (!blue || !chalk) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 64, size / 64);
  if (mode === 'ink') {
    ctx.fillStyle = '#141413';
    ctx.fill(blue);
    ctx.fillStyle = '#57544E';
    ctx.fill(chalk);
  } else if (mode === 'brand') {
    ctx.fillStyle = '#58B2FF';
    ctx.fill(blue);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(chalk);
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.fill(blue);
    ctx.fillStyle = 'rgba(255,255,255,0.74)';
    ctx.fill(chalk);
  }
  ctx.restore();
}

function drawActionIcon(ctx, name, cx, cy, size, color, lw = 2.5) {
  if (typeof Path2D !== 'function') return;
  const paths = ACTION_ICONS[name] || ACTION_ICONS.check;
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

function drawQR(ctx, url, x, y, size, { fg = '#111318', bg = '#FFFFFF', radius = 14, borderless = false, solidBackdrop = true } = {}) {
  const mat = generateQrMatrix(url);
  if (!mat) return false;
  const N = mat.length;
  // ISO/IEC 18004 clean quiet zone, guaranteed never to overflow the target `size × size` slot
  // even for long offline #r= encoded share URLs.
  const minQuiet = 4;
  const intCell = Math.floor(size / (N + minQuiet * 2));
  const useInt = intCell >= 2;
  const cell = useInt ? intCell : (size - Math.max(12, Math.round(size * 0.11))) / N;
  const qrPx = useInt ? cell * N : cell * N;
  const boxSize = size;
  const bx = Math.round(x);
  const by = Math.round(y);
  const ox = bx + (boxSize - qrPx) / 2;
  const oy = by + (boxSize - qrPx) / 2;

  ctx.save();
  if (!borderless || solidBackdrop) {
    rrect(ctx, bx, by, boxSize, boxSize, radius);
    ctx.fillStyle = bg;
    ctx.fill();
  }
  ctx.fillStyle = fg;
  if (useInt) {
    const iox = Math.round(ox);
    const ioy = Math.round(oy);
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (mat[r][c] === 1) {
          ctx.fillRect(iox + c * intCell, ioy + r * intCell, intCell, intCell);
        }
      }
    }
  } else {
    for (let r = 0; r < N; r++) {
      const y0 = Math.round(oy + r * cell);
      const y1 = Math.round(oy + (r + 1) * cell);
      for (let c = 0; c < N; c++) {
        if (mat[r][c] === 1) {
          const x0 = Math.round(ox + c * cell);
          const x1 = Math.round(ox + (c + 1) * cell);
          ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
        }
      }
    }
  }
  ctx.restore();
  return true;
}

// Parse any Lucide icon SVG from icons.js (paths, circles, rects, lines, polylines, polygons)
const _iconCache = new Map();
function parseBadgeIconSvg(id) {
  if (_iconCache.has(id)) return _iconCache.get(id);
  const def = BADGE_ICON_BY_ID?.[id];
  const parsed = { paths: [], circles: [], rects: [], lines: [], polys: [] };
  if (def?.svg && typeof Path2D === 'function') {
    const svg = def.svg;
    for (const m of svg.matchAll(/<path[^>]*\bd="([^"]+)"/g)) {
      try { parsed.paths.push(new Path2D(m[1])); } catch (_) {}
    }
    for (const m of svg.matchAll(/<circle[^>]*\bcx="([^"]+)"[^>]*\bcy="([^"]+)"[^>]*\br="([^"]+)"/g)) {
      parsed.circles.push({ cx: Number(m[1]), cy: Number(m[2]), r: Number(m[3]) });
    }
    for (const m of svg.matchAll(/<rect([^>]*)\/>/g)) {
      const attrs = m[1];
      const getN = (k) => {
        const mm = attrs.match(new RegExp(`\\b${k}="([^"]+)"`));
        return mm ? Number(mm[1]) : 0;
      };
      parsed.rects.push({ x: getN('x'), y: getN('y'), w: getN('width'), h: getN('height'), rx: getN('rx') || getN('ry') });
    }
    for (const m of svg.matchAll(/<line[^>]*\bx1="([^"]+)"[^>]*\by1="([^"]+)"[^>]*\bx2="([^"]+)"[^>]*\by2="([^"]+)"/g)) {
      parsed.lines.push({ x1: Number(m[1]), y1: Number(m[2]), x2: Number(m[3]), y2: Number(m[4]) });
    }
    for (const m of svg.matchAll(/<(polyline|polygon)[^>]*\bpoints="([^"]+)"/g)) {
      const nums = m[2].trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
      const pts = [];
      for (let i = 0; i + 1 < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
      if (pts.length >= 2) parsed.polys.push({ pts, close: m[1] === 'polygon' });
    }
  }
  _iconCache.set(id, parsed);
  return parsed;
}

function getClimberInitials(name) {
  const s = String(name || '').trim();
  if (!s) return 'B';
  const parts = s.split(/\s+/).filter(Boolean);
  if (parts.length >= 2 && /^[A-Za-z]/.test(parts[0]) && /^[A-Za-z]/.test(parts[1])) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return Array.from(s)[0].toUpperCase();
}

function drawAvatarBadge(ctx, cx, cy, r, avatar = {}, rim = 'dark') {
  if (avatar.useBrandEmblem) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = rim === 'light' ? '#14171F' : 'rgba(20, 25, 36, 0.92)';
    ctx.fill();
    ctx.strokeStyle = rim === 'light' ? 'rgba(20,20,19,0.22)' : 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawBRiverMark(ctx, cx - r * 0.62, cy - r * 0.62, r * 1.24, 'brand');
    ctx.restore();
    return;
  }

  const parts = String(avatar.color || '#1F7AE0:#38BDF8:135').split(':');
  const c1 = parts[0] && parts[0].startsWith('#') ? parts[0] : '#1F7AE0';
  const c2 = parts[1] && parts[1].startsWith('#') ? parts[1] : c1;
  const ang = (Number(parts[2]) || 135) * (Math.PI / 180);
  const dx = Math.sin(ang) * r;
  const dy = -Math.cos(ang) * r;

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  const sheen = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, 1, cx, cy, r * 1.15);
  sheen.addColorStop(0, 'rgba(255,255,255,0.26)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

  const avgLum = (relLum(c1) + relLum(c2)) * 0.5;
  const ink = avgLum > 0.45 ? '#16181D' : '#FFFFFF';
  const iconId = avatar.icon || 'initials';
  const parsed = iconId !== 'initials' ? parseBadgeIconSvg(iconId) : null;
  const hasShapes = parsed && (parsed.paths.length || parsed.circles.length || parsed.rects.length || parsed.lines.length || parsed.polys.length);

  if (hasShapes) {
    const px = r * 1.16;
    ctx.translate(cx - px / 2, cy - px / 2);
    ctx.scale(px / 24, px / 24);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of parsed.paths) ctx.stroke(p);
    for (const c of parsed.circles) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const rc of parsed.rects) {
      rrect(ctx, rc.x, rc.y, rc.w, rc.h, rc.rx);
      ctx.stroke();
    }
    for (const ln of parsed.lines) {
      ctx.beginPath();
      ctx.moveTo(ln.x1, ln.y1);
      ctx.lineTo(ln.x2, ln.y2);
      ctx.stroke();
    }
    for (const pl of parsed.polys) {
      ctx.beginPath();
      ctx.moveTo(pl.pts[0][0], pl.pts[0][1]);
      for (let i = 1; i < pl.pts.length; i++) ctx.lineTo(pl.pts[i][0], pl.pts[i][1]);
      if (pl.close) ctx.closePath();
      ctx.stroke();
    }
  } else {
    const initials = getClimberInitials(avatar.name);
    ctx.fillStyle = ink;
    ctx.font = `800 ${Math.round(r * (initials.length > 1 ? 0.78 : 0.94))}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 1);
  }
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = rim === 'light' ? 'rgba(20,20,19,0.22)' : 'rgba(255,255,255,0.38)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawEasedScrim(ctx, W, y0, y1, maxAlpha) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [pos, f] of SCRIM_STOPS) {
    g.addColorStop(pos, `rgba(8,10,14,${(f * maxAlpha).toFixed(4)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, Math.min(y0, y1), W, Math.abs(y1 - y0));
}

function drawShadowed(ctx, fn) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 4;
  fn();
  ctx.shadowColor = 'rgba(0,0,0,0.60)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;
  fn();
  ctx.restore();
}

function fillPosterBg(ctx, x, y, w, h, g) {
  const gr = ctx.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, g.posterBg);
  gr.addColorStop(1, g.posterBg2 || g.posterBg);
  ctx.fillStyle = gr;
  ctx.fillRect(x, y, w, h);
}

// ============================================================================
// RATIO GEOMETRY & 3D HERO CAPTURE SPEC
// ============================================================================
function getCanvasDims(ratio, fullRes) {
  const s = fullRes ? 1 : 0.5;
  if (ratio === 'post')   return { W: 1080, H: 1350, outW: Math.round(1080 * s), outH: Math.round(1350 * s), scale: s };
  if (ratio === 'square') return { W: 1080, H: 1080, outW: Math.round(1080 * s), outH: Math.round(1080 * s), scale: s };
  return { W: 1080, H: 1920, outW: Math.round(1080 * s), outH: Math.round(1920 * s), scale: s };
}

function getSwissWindowRect(ratio) {
  if (ratio === 'post')   return { x: 156, y: 296, w: 768, h: 808, r: 22 };
  if (ratio === 'square') return { x: 180, y: 274, w: 720, h: 564, r: 20 };
  // Locked Tall 3:4 Portrait Window (792 × 1056) cleanly inside IG Safe Zones!
  return { x: 144, y: 426, w: 792, h: 1056, r: 24 };
}

function getSpineWidth(ratio) {
  if (ratio === 'square') return 296;
  if (ratio === 'post')   return 304;
  return 320;
}

/** Exact 3D Hero Capture dimensions & safe-area insets for any (style, ratio, fullRes) */
export function getShareHeroSpec(style = 'spine', ratio = 'story', { fullRes = false } = {}) {
  const { W, H, scale } = getCanvasDims(ratio, fullRes);
  if (style === 'spine') {
    const sw = getSpineWidth(ratio);
    const hw = W - sw;
    const insetT = ratio === 'story' ? 250 : ratio === 'post' ? 88 : 66;
    const insetB = ratio === 'story' ? 270 : ratio === 'post' ? 88 : 66;
    return {
      width: Math.round(hw * scale),
      height: Math.round(H * scale),
      logicalW: hw,
      logicalH: H,
      insetT: Math.round(insetT * scale),
      insetB: Math.round(insetB * scale),
      insetL: Math.round(34 * scale),
      insetR: Math.round(34 * scale),
      fovDeg: 46,
      padM: 0.42,
      fillH: 0.84,
      fillV: 0.84,
      dimAlpha: 0.42,
    };
  }
  if (style === 'swiss') {
    const win = getSwissWindowRect(ratio);
    const pad = ratio === 'square' ? 28 : 38;
    return {
      width: Math.round(win.w * scale),
      height: Math.round(win.h * scale),
      logicalW: win.w,
      logicalH: win.h,
      insetT: Math.round(pad * scale),
      insetB: Math.round(pad * scale),
      insetL: Math.round(pad * scale),
      insetR: Math.round(pad * scale),
      fovDeg: 46,
      padM: 0.42,
      fillH: 0.84,
      fillV: 0.84,
      dimAlpha: 0.42,
    };
  }
  // 'editorial' full-bleed
  const insetT = ratio === 'story' ? 320 : ratio === 'post' ? 148 : 124;
  const insetB = ratio === 'story' ? 660 : ratio === 'post' ? 428 : 386;
  return {
    width: Math.round(W * scale),
    height: Math.round(H * scale),
    logicalW: W,
    logicalH: H,
    insetT: Math.round(insetT * scale),
    insetB: Math.round(insetB * scale),
    insetL: Math.round(52 * scale),
    insetR: Math.round(52 * scale),
    fovDeg: 48,
    padM: 0.44,
    fillH: 0.84,
    fillV: 0.84,
    dimAlpha: 0.42,
  };
}

// ============================================================================
// CLIMBER-FIRST COPY & MULTI-WALL SPAN HELPERS
// ============================================================================
function getGradeSpec(gradeIndex) {
  const gi = Math.round(Number(gradeIndex));
  if (!Number.isFinite(gi) || gi < 0) return NEUTRAL_GRADE;
  return OFFICIAL_GRADES[Math.min(OFFICIAL_GRADES.length - 1, gi)] || OFFICIAL_GRADES[2];
}

function panelToWallLetter(pid) {
  const m = String(pid || '').match(/wall_([A-F])/i);
  return m ? m[1].toUpperCase() : null;
}

export function formatWallSpan(route, lang = 'en') {
  const holds = route?.holds || {};
  const letters = new Set();
  let startLetter = null;
  let topLetter = null;

  for (const [hid, role] of Object.entries(holds)) {
    if (typeof role !== 'string') continue;
    const pid = hid.replace(/_\d+$/, '');
    const ltr = panelToWallLetter(pid);
    if (!ltr) continue;
    letters.add(ltr);
    if (role.startsWith('start') && !startLetter) startLetter = ltr;
    if (role === 'top' && !topLetter) topLetter = ltr;
  }

  if (letters.size === 0) {
    const fLtr = panelToWallLetter(route?.focus);
    if (fLtr) letters.add(fLtr);
  }
  if (letters.size === 0) {
    return lang === 'ja' ? 'B-River' : 'B-River';
  }

  if (letters.size === 1) {
    const ltr = [...letters][0];
    const info = WALL_INFO[ltr] || WALL_INFO.D;
    return lang === 'ja' ? `${info.ja} · ${info.deg}` : `${info.en} · ${info.deg}`;
  }

  const ordered = [...letters].sort((a, b) => WALL_ORDER.indexOf(a) - WALL_ORDER.indexOf(b));
  // If start wall is later in the room than top wall (right-to-left traverse), show true climbing direction!
  if (startLetter && topLetter && WALL_ORDER.indexOf(startLetter) > WALL_ORDER.indexOf(topLetter)) {
    ordered.reverse();
  }
  const chain = ordered.join(' → ');
  return lang === 'ja' ? `${chain}壁` : `Wall ${chain}`;
}

function resolveStoryIdentityAndCopy(opts) {
  const lang = opts.lang === 'ja' ? 'ja' : 'en';
  const ascent = opts.ascent || {};
  const isAscent = opts.cardMode === 'ascent';
  const hasName = opts.hasCustomName !== false && Boolean(String(opts.climberName || '').trim());
  const rawName = String(opts.climberName || '').trim();
  const displayName = hasName
    ? rawName
    : (!isAscent && !ascent.isSetter && opts.setterName
        ? opts.setterName
        : (lang === 'ja' ? 'B-River クライマー' : 'B-River Climber'));

  const avatar = {
    color: opts.avatarColor || '#1F7AE0:#38BDF8:135',
    icon: opts.avatarIcon || 'initials',
    name: displayName,
    useBrandEmblem: !hasName && !isAscent && !ascent.isSetter,
  };

  let actionTag = '';
  let actionVerb = '';
  let actionIcon = 'check';
  let actionCol = '#4ADE80';

  if (isAscent) {
    const rank = Number(ascent.podiumRank || 0);
    const flash = Boolean(ascent.flash);
    const st = ascent.status || opts.ascentBadge || 'top';

    if (rank === 1 || opts.ascentBadge === 'fa') {
      actionTag  = lang === 'ja' ? '初登 · FA' : 'FIRST ASCENT';
      actionVerb = lang === 'ja' ? (flash ? '初登 · 一撃完登' : '初登（FA）') : (flash ? 'First Ascent · Flashed' : 'First Ascent');
      actionIcon = 'crown';
      actionCol  = '#FBBF24';
    } else if (flash || opts.ascentBadge === 'flash') {
      actionTag  = lang === 'ja' ? '一撃 · FLASH' : 'FLASHED';
      actionVerb = lang === 'ja'
        ? (rank >= 2 && rank <= 3 ? `一撃完登 · ${rank}登目` : '一撃完登')
        : (rank >= 2 && rank <= 3 ? `Flashed · #${rank} Send` : 'Flashed');
      actionIcon = 'bolt';
      actionCol  = '#FBBF24';
    } else if (rank === 2) {
      actionTag  = lang === 'ja' ? '#2 完登' : '#2 SEND';
      actionVerb = lang === 'ja' ? '2番目の完登' : '2nd Ascent';
      actionIcon = 'medal';
      actionCol  = '#E2E8F0';
    } else if (rank === 3) {
      actionTag  = lang === 'ja' ? '#3 完登' : '#3 SEND';
      actionVerb = lang === 'ja' ? '3番目の完登' : '3rd Ascent';
      actionIcon = 'medal';
      actionCol  = '#FDBA74';
    } else if (st === 'zone') {
      actionTag  = lang === 'ja' ? 'ゾーン' : 'ZONED';
      actionVerb = lang === 'ja' ? 'ゾーン到達' : 'Reached Zone';
      actionIcon = 'diamond';
      actionCol  = '#C084FC';
    } else {
      actionTag  = lang === 'ja' ? '完登' : 'SENT';
      actionVerb = lang === 'ja' ? '完登しました' : 'Sent';
      actionIcon = 'check';
      actionCol  = '#4ADE80';
    }
  } else if (ascent.isSetter) {
    actionTag  = lang === 'ja' ? '新作課題' : 'NEW PROBLEM';
    actionVerb = lang === 'ja' ? 'この課題を作成' : 'Set this climb';
    actionIcon = 'sparkles';
    actionCol  = '#60A5FA';
  } else if (ascent.isProjecting) {
    actionTag  = lang === 'ja' ? '宿題課題' : 'PROJECT';
    actionVerb = lang === 'ja' ? 'トライ中' : 'Working on this';
    actionIcon = 'target';
    actionCol  = '#60A5FA';
  } else {
    actionTag  = lang === 'ja' ? 'おすすめ課題' : 'TRY THIS';
    actionVerb = lang === 'ja' ? 'この課題を登ろう' : 'Try this climb';
    actionIcon = 'arrow';
    actionCol  = '#60A5FA';
  }

  return {
    climberName: displayName,
    avatar,
    actionTag,
    actionVerb,
    actionIcon,
    actionCol,
  };
}

// ============================================================================
// 2-LAYER HYBRID HERO PAINTER (3D HERO + 2D FALLBACK)
// ============================================================================
function paintHero3D(ctx, x, y, w, h, hero, grade) {
  const topCol = grade.dan ? '#F8FAFC' : grade.color;
  ctx.save();
  ctx.drawImage(hero.bitmap, 0, 0, hero.bitmap.width, hero.bitmap.height, x, y, w, h);
  const sx = w / hero.bitmap.width;
  const sy = h / hero.bitmap.height;

  // 1. Climb progression spline clipped cleanly outside hold rings
  if (Array.isArray(hero.spine) && hero.spine.length >= 2) {
    const layer = document.createElement('canvas');
    layer.width = Math.max(1, Math.round(w));
    layer.height = Math.max(1, Math.round(h));
    const lctx = layer.getContext('2d');
    if (lctx) {
      lctx.lineCap = 'round';
      lctx.lineJoin = 'round';
      const pts = hero.spine.map((p) => [p.px * sx, p.py * sy]);
      const strokeSpline = (col, lw) => {
        lctx.strokeStyle = col;
        lctx.lineWidth = lw;
        lctx.beginPath();
        lctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < pts.length - 1; i++) {
          const p0 = pts[Math.max(0, i - 1)];
          const p1 = pts[i];
          const p2 = pts[i + 1];
          const p3 = pts[Math.min(pts.length - 1, i + 2)];
          lctx.bezierCurveTo(
            p1[0] + (p2[0] - p0[0]) / 6,
            p1[1] + (p2[1] - p0[1]) / 6,
            p2[0] - (p3[0] - p1[0]) / 6,
            p2[1] - (p3[1] - p1[1]) / 6,
            p2[0],
            p2[1]
          );
        }
        lctx.stroke();
      };
      strokeSpline('rgba(6,8,12,0.52)', 4.2);
      strokeSpline('rgba(244,247,252,0.74)', 1.8);
      lctx.globalCompositeOperation = 'destination-out';
      lctx.fillStyle = '#000';
      for (const hd of hero.holds) {
        lctx.beginPath();
        lctx.arc(hd.px * sx, hd.py * sy, hd.ringR * sx + 4, 0, Math.PI * 2);
        lctx.fill();
      }
      ctx.drawImage(layer, x, y);
      layer.width = 0;
      layer.height = 0;
    }
  }

  // 2. Crisp vector hold outlines + START / TOP tags
  for (const hd of hero.holds || []) {
    if (!hd.poly2?.length) continue;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + hd.poly2[0][0] * sx, y + hd.poly2[0][1] * sy);
    for (let i = 1; i < hd.poly2.length; i++) {
      ctx.lineTo(x + hd.poly2[i][0] * sx, y + hd.poly2[i][1] * sy);
    }
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6,8,12,0.88)';
    ctx.lineWidth = 4.8;
    ctx.stroke();

    const isStart = hd.role.startsWith('start');
    const isTop = hd.role === 'top';
    const isZone = hd.role === 'zone';
    const isFoot = hd.role === 'foot';
    const strokeCol = isTop ? topCol : isStart ? '#4ADE80' : isZone ? '#C084FC' : isFoot ? '#FBBF24' : 'rgba(255,255,255,0.92)';
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = (isTop || isStart) ? 2.9 : 2.1;
    ctx.stroke();

    if (isStart || isTop) {
      const cx = x + hd.px * sx;
      const cy = y + hd.py * sy;
      const r = hd.ringR * sx;
      const lbl = isTop ? 'TOP' : (hd.role === 'start_2' ? 'MATCH' : 'START');
      const pw = isTop ? 54 : (lbl === 'MATCH' ? 74 : 68);
      const ph = 25;
      const py = isTop ? Math.max(y + 18, cy - r - 18) : Math.min(y + h - 18, cy + r + 18);
      rrect(ctx, cx - pw / 2, py - ph / 2, pw, ph, 12.5);
      ctx.fillStyle = isTop ? topCol : '#22C55E';
      ctx.fill();
      ctx.fillStyle = (isTop && relLum(topCol) < 0.42) ? '#FFFFFF' : '#0B0D12';
      ctx.font = `800 12.5px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, cx, py + 0.5);
    }
    ctx.restore();
  }
  ctx.restore();
}

/** Graceful 2D photo fallback when WebGL is unavailable (supports start_2 & valid_poly_norm) */
function paintHero2DFallback(ctx, x, y, w, h, route, panelRuntime, grade) {
  ctx.save();
  ctx.fillStyle = '#0D1017';
  ctx.fillRect(x, y, w, h);

  const holdsMap = route?.holds || {};
  const counts = new Map();
  for (const hid of Object.keys(holdsMap)) {
    const pid = hid.replace(/_\d+$/, '');
    if (panelRuntime?.[pid]) counts.set(pid, (counts.get(pid) || 0) + 1);
  }
  let primaryPid = null;
  let bestC = 0;
  for (const [pid, c] of counts.entries()) {
    if (c > bestC) { bestC = c; primaryPid = pid; }
  }
  if (!primaryPid && route?.focus && panelRuntime?.[route.focus]) primaryPid = route.focus;
  if (!primaryPid && route?.focus === 'wall_D' && panelRuntime?.wall_D_lower) primaryPid = 'wall_D_lower';

  const rt = primaryPid ? panelRuntime?.[primaryPid] : null;
  const src = rt?.brightCanvas || rt?.img;
  if (!src || !rt) {
    const bg = ctx.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, '#1B212E');
    bg.addColorStop(1, '#0C0F16');
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    return;
  }

  const sw = src.naturalWidth || src.width || 1000;
  const sh = src.naturalHeight || src.height || 1000;
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const ox = x + (w - dw) / 2;
  const oy = y + (h - dh) / 2;

  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  if (Array.isArray(rt.meta?.valid_poly_norm) && rt.meta.valid_poly_norm.length >= 3) {
    ctx.save();
    ctx.beginPath();
    rt.meta.valid_poly_norm.forEach(([nx, ny], i) => {
      if (i === 0) ctx.moveTo(ox + nx * dw, oy + ny * dh);
      else ctx.lineTo(ox + nx * dw, oy + ny * dh);
    });
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(src, ox, oy, dw, dh);
    ctx.restore();
  } else {
    ctx.drawImage(src, ox, oy, dw, dh);
  }

  ctx.fillStyle = 'rgba(10,12,17,0.42)';
  ctx.fillRect(x, y, w, h);

  const topCol = grade.dan ? '#F8FAFC' : grade.color;
  for (const hd of rt.holds || []) {
    const role = holdsMap[hd.id];
    if (!role || !hd.polygon_norm?.length) continue;
    ctx.save();
    ctx.beginPath();
    hd.polygon_norm.forEach(([nx, ny], i) => {
      if (i === 0) ctx.moveTo(ox + nx * dw, oy + ny * dh);
      else ctx.lineTo(ox + nx * dw, oy + ny * dh);
    });
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.drawImage(src, ox, oy, dw, dh);
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(6,8,12,0.88)';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    const isStart = role.startsWith('start');
    const isTop = role === 'top';
    ctx.strokeStyle = isTop ? topCol : isStart ? '#4ADE80' : 'rgba(255,255,255,0.92)';
    ctx.lineWidth = (isTop || isStart) ? 2.8 : 2.0;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function paintHeroAuto(ctx, x, y, w, h, opts, grade) {
  if (opts.hero3d?.bitmap) {
    paintHero3D(ctx, x, y, w, h, opts.hero3d, grade);
  } else {
    paintHero2DFallback(ctx, x, y, w, h, opts.route, opts.panelRuntime, grade);
  }
}

// ============================================================================
// TEMPLATE 1 (DEFAULT): SPINE LOOKBOOK
// ============================================================================
function renderSpineClimb(ctx, W, H, ratio, p, opts) {
  const g = p.grade;
  const SPINE_W = getSpineWidth(ratio);
  const INK = '#111113';
  const SUB = '#4A4A52';
  const sticker = Boolean(opts.sticker);

  if (!sticker) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(SPINE_W, 0, W - SPINE_W, H);
    ctx.clip();
    paintHeroAuto(ctx, SPINE_W, 0, W - SPINE_W, H, opts, g);
    ctx.restore();
  }

  ctx.fillStyle = '#F8F7F4';
  ctx.fillRect(0, 0, SPINE_W, H);
  ctx.fillStyle = INK;
  ctx.fillRect(SPINE_W - 2.5, 0, 2.5, H);

  const pad = ratio === 'story' ? 28 : 24;
  const innerW = SPINE_W - pad * 2;
  const cx = SPINE_W / 2;

  if (ratio === 'story') {
    // 9:16 Flagship Spine Lookbook (strictly inside IG Safe Zones y: 214..1624)
    drawBRiverMark(ctx, 26, 218, 52, 'ink');
    ctx.fillStyle = INK;
    ctx.font = `900 34px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    fillTrackedText(ctx, 'B-RIVER', 88, 214, 1.6, 'left');
    ctx.fillStyle = SUB;
    ctx.font = `800 19px ${FONT_MONO}`;
    fillTrackedText(ctx, 'HITA · OITA', 90, 253, 2.0, 'left');

    // Official Pillar Grade Obi Block
    fillPosterBg(ctx, pad, 296, innerW, 198, g);
    if (g.idx === 7) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(pad, 296, innerW, 198); }
    ctx.fillStyle = g.posterInk;
    ctx.font = `900 ${g.ja.length >= 2 && g.dan ? 92 : 108}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(g.ja, cx, 381);
    ctx.fillStyle = rgba(g.posterInk, 0.90);
    ctx.font = `800 20px ${FONT_MONO}`;
    fillTrackedText(ctx, g.en.toUpperCase(), cx, 460, 2.0, 'center');

    // Monumental -90° Rotated Climb Title + Multi-Wall Span
    ctx.save();
    ctx.translate(cx, 1142);
    ctx.rotate(-Math.PI / 2);
    const tf = fitLine(ctx, p.title, 606, 74, 38, 900, FONT_SANS);
    ctx.fillStyle = INK;
    ctx.font = `900 ${tf.size}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(tf.text, 0, -6);
    ctx.fillStyle = SUB;
    ctx.font = `800 24px ${FONT_MONO}`;
    fillTrackedText(ctx, p.wallText.toUpperCase(), 0, 38, 1.8, 'left');
    ctx.restore();

    // Crisp Ink Rule + Action Bar
    ctx.fillStyle = INK;
    ctx.fillRect(pad, 1168, innerW, 3.5);
    ctx.fillStyle = INK;
    ctx.fillRect(pad, 1192, innerW, 52);
    ctx.fillStyle = '#F8F7F4';
    ctx.font = `900 22px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    fillTrackedText(ctx, p.actionTag, cx, 1219, 2.0, 'center');

    // WHO Posted + WHAT They Did
    const avY = p.showQr ? 1308 : 1388;
    drawAvatarBadge(ctx, 68, avY, 38, p.avatar, 'light');
    const nf = fitLine(ctx, p.climberName, innerW - 94, 44, 24, 900, FONT_SANS);
    ctx.fillStyle = INK;
    ctx.font = `900 ${nf.size}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(nf.text, 118, avY - 38);
    const vf = fitLine(ctx, p.actionVerb, innerW - 94, 22, 16, 700, FONT_SANS);
    ctx.fillStyle = SUB;
    ctx.font = `700 ${vf.size}px ${FONT_SANS}`;
    ctx.fillText(vf.text, 118, avY + 12);

    if (p.showQr) {
      drawQR(ctx, p.shareUrl, Math.round(cx - 94), 1384, 188, { fg: '#0B0D12', bg: '#FFFFFF', radius: 14 });
    }
    ctx.fillStyle = g.posterBg;
    ctx.fillRect(pad, 1612, innerW, 12);
    return;
  }

  // 4:5 Post (1350px) & 1:1 Square (1080px) clean proportional Spine adaptation
  const isSq = ratio === 'square';
  const topY = isSq ? 46 : 56;
  drawBRiverMark(ctx, pad, topY, 44, 'ink');
  ctx.fillStyle = INK;
  ctx.font = `900 28px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  fillTrackedText(ctx, 'B-RIVER', pad + 54, topY - 2, 1.4, 'left');
  ctx.fillStyle = SUB;
  ctx.font = `800 16px ${FONT_MONO}`;
  fillTrackedText(ctx, 'HITA · OITA', pad + 55, topY + 30, 1.6, 'left');

  const obiY = topY + 66;
  const obiH = isSq ? 140 : 162;
  fillPosterBg(ctx, pad, obiY, innerW, obiH, g);
  if (g.idx === 7) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(pad, obiY, innerW, obiH); }
  ctx.fillStyle = g.posterInk;
  ctx.font = `900 ${isSq ? 78 : 90}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(g.ja, cx, obiY + obiH * 0.43);
  ctx.fillStyle = rgba(g.posterInk, 0.90);
  ctx.font = `800 17px ${FONT_MONO}`;
  fillTrackedText(ctx, g.en.toUpperCase(), cx, obiY + obiH * 0.83, 1.8, 'center');

  const qrSize = p.showQr ? (isSq ? 148 : 164) : 0;
  const footBarY = H - (isSq ? 42 : 52);
  const qrY = footBarY - 18 - qrSize;
  const avY = (p.showQr ? qrY : footBarY - 20) - 56;
  const actY = avY - 94;
  const ruleY = actY - 18;
  const titleSpan = Math.max(140, ruleY - (obiY + obiH + 34));

  ctx.save();
  ctx.translate(cx, ruleY - 20);
  ctx.rotate(-Math.PI / 2);
  const tf = fitLine(ctx, p.title, titleSpan, isSq ? 52 : 62, 30, 900, FONT_SANS);
  ctx.fillStyle = INK;
  ctx.font = `900 ${tf.size}px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(tf.text, 0, -5);
  ctx.fillStyle = SUB;
  ctx.font = `800 20px ${FONT_MONO}`;
  fillTrackedText(ctx, p.wallText.toUpperCase(), 0, 30, 1.6, 'left');
  ctx.restore();

  ctx.fillStyle = INK;
  ctx.fillRect(pad, ruleY, innerW, 3);
  ctx.fillStyle = INK;
  ctx.fillRect(pad, actY, innerW, 44);
  ctx.fillStyle = '#F8F7F4';
  ctx.font = `900 19px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  fillTrackedText(ctx, p.actionTag, cx, actY + 22, 1.8, 'center');

  drawAvatarBadge(ctx, pad + 34, avY, 32, p.avatar, 'light');
  const nf = fitLine(ctx, p.climberName, innerW - 82, 36, 22, 900, FONT_SANS);
  ctx.fillStyle = INK;
  ctx.font = `900 ${nf.size}px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(nf.text, pad + 78, avY - 30);
  const vf = fitLine(ctx, p.actionVerb, innerW - 82, 19, 14, 700, FONT_SANS);
  ctx.fillStyle = SUB;
  ctx.font = `700 ${vf.size}px ${FONT_SANS}`;
  ctx.fillText(vf.text, pad + 78, avY + 10);

  if (p.showQr) {
    drawQR(ctx, p.shareUrl, Math.round(cx - qrSize / 2), qrY, qrSize, { fg: '#0B0D12', bg: '#FFFFFF', radius: 12 });
  }
  ctx.fillStyle = g.posterBg;
  ctx.fillRect(pad, footBarY, innerW, 10);
}

// ============================================================================
// TEMPLATE 2: EDITORIAL COVER (Empty Top-Right · Zero Toppo Map on Sticker!)
// ============================================================================
function renderEditorialClimb(ctx, W, H, ratio, p, opts) {
  const g = p.grade;
  const sticker = Boolean(opts.sticker);
  const isStory = ratio === 'story';
  const topMarkY = isStory ? 224 : 56;
  const botAnchor = isStory ? 1582 : H - 62;

  if (!sticker) {
    paintHeroAuto(ctx, 0, 0, W, H, opts, g);
    drawEasedScrim(ctx, W, 0, isStory ? 450 : 250, 0.72);
    drawEasedScrim(ctx, W, H, botAnchor - 562, 0.94);
  } else {
    // Pure transparent sticker center (NO Toppo map!)
    drawEasedScrim(ctx, W, 0, isStory ? 400 : 220, 0.50);
    drawEasedScrim(ctx, W, H, botAnchor - 362, 0.64);
  }

  // Prominent B-RIVER HITA Top-Left (Empty Top-Right!)
  drawShadowed(ctx, () => {
    drawBRiverMark(ctx, 68, topMarkY, 60, 'brand');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 40px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    fillTrackedText(ctx, 'B-RIVER HITA', 144, topMarkY + 31, 3.2, 'left');
  });

  // Bottom Lockup (Bottom of A: solid official tape block + high-contrast subline + title + WHO/WHAT + QR)
  const qrS = isStory ? 184 : 164;
  const qrY = botAnchor - qrS;
  const divY = qrY - 34;
  const tapeY = divY - 122;
  const contentW = p.showQr ? (1012 - qrS - 32 - 68) : 944;

  const onTapeInk = relLum(g.color) > 0.44 ? '#121316' : '#FFFFFF';
  rrect(ctx, 68, tapeY, 174, 88, 16);
  ctx.fillStyle = g.color;
  ctx.fill();
  if (g.dan) {
    ctx.strokeStyle = 'rgba(255,255,255,0.58)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = onTapeInk;
  ctx.font = `900 ${g.dan ? 52 : 58}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(g.ja, 68 + 87, tapeY + 44);

  drawShadowed(ctx, () => {
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = `700 24px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    fillTrackedText(ctx, `${g.en.toUpperCase()}  ·  ${p.wallText.toUpperCase()}`, 266, tapeY + 4, 1.8, 'left');
    const tf = fitLine(ctx, p.title, 746, 58, 32, 800, FONT_SANS);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${tf.size}px ${FONT_SANS}`;
    ctx.fillText(tf.text, 266, tapeY + 38);
  });

  ctx.strokeStyle = 'rgba(255,255,255,0.26)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(68, snap05(divY));
  ctx.lineTo(1012, snap05(divY));
  ctx.stroke();

  const avY = qrY + qrS * 0.5;
  drawAvatarBadge(ctx, 114, avY, 46, p.avatar, 'dark');
  drawShadowed(ctx, () => {
    const nf = fitLine(ctx, p.climberName, contentW - 114, 52, 32, 800, FONT_SANS);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 ${nf.size}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(nf.text, 182, avY - 52);
    drawActionIcon(ctx, p.actionIcon, 194, avY + 27, 25, p.actionCol, 2.7);
    const vf = fitLine(ctx, p.actionVerb, contentW - 150, 32, 22, 800, FONT_SANS);
    ctx.fillStyle = p.actionCol;
    ctx.font = `800 ${vf.size}px ${FONT_SANS}`;
    ctx.fillText(vf.text, 218, avY + 9);
  });

  if (p.showQr) {
    drawQR(ctx, p.shareUrl, 1012 - qrS, qrY, qrS, { fg: '#0B0D12', bg: '#FFFFFF', radius: 18 });
  }
}

// ============================================================================
// TEMPLATE 3: SWISS POSTER (Tall 3:4 Portrait Window 792×1056 · 20px Top Air!)
// ============================================================================
function renderSwissClimb(ctx, W, H, ratio, p, opts) {
  const g = p.grade;
  const ink = g.posterInk;
  const sticker = Boolean(opts.sticker);
  const win = getSwissWindowRect(ratio);

  // Poster backdrop with zero-halo evenodd die-cut cutout in Sticker mode
  ctx.save();
  if (sticker) {
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    traceRRect(ctx, win.x, win.y, win.w, win.h, win.r);
    ctx.clip('evenodd');
  }
  fillPosterBg(ctx, 0, 0, W, H, g);
  rrect(ctx, win.x + 10, win.y + 10, win.w, win.h, win.r);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fill();
  ctx.restore();

  if (!sticker) {
    ctx.save();
    rrect(ctx, win.x, win.y, win.w, win.h, win.r);
    ctx.clip();
    paintHeroAuto(ctx, win.x, win.y, win.w, win.h, opts, g);
    ctx.restore();
  }

  // Crisp Swiss border drawn AFTER restore (zero alpha-premultiplication halo!)
  rrect(ctx, win.x, win.y, win.w, win.h, win.r);
  ctx.strokeStyle = rgba(ink, 0.92);
  ctx.lineWidth = 3.5;
  ctx.stroke();

  const isStory = ratio === 'story';
  const markY = isStory ? 224 : (ratio === 'post' ? 54 : 44);
  const markS = isStory ? 46 : 42;
  const ruleY = markY + 58;
  const gradeY = ruleY + 20; // Clean 20px clear air — Kyū NEVER touches top rule!

  // Masthead: Bigger B-RIVER HITA + Wall Span
  drawBRiverMark(ctx, 64, markY, markS, g.lightInk ? 'white' : 'ink');
  ctx.fillStyle = ink;
  ctx.font = `900 ${isStory ? 35 : 32}px ${FONT_SANS}`;
  ctx.textBaseline = 'middle';
  fillTrackedText(ctx, 'B-RIVER HITA', 64 + markS + 14, markY + markS * 0.5, 2.6, 'left');
  ctx.font = `800 22px ${FONT_SANS}`;
  fillTrackedText(ctx, p.wallText.toUpperCase(), 1016, markY + markS * 0.5, 1.4, 'right');

  ctx.strokeStyle = rgba(ink, 0.28);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, snap05(ruleY));
  ctx.lineTo(1016, snap05(ruleY));
  ctx.stroke();

  // Giant Grade Left + Inverted Action Pill + Climb Title Right
  const gradePx = isStory ? (g.dan ? 96 : 112) : (g.dan ? 82 : 96);
  ctx.fillStyle = ink;
  ctx.font = `900 ${gradePx}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(g.ja, 58, gradeY);
  const gw = ctx.measureText(g.ja).width;

  ctx.font = `900 19px ${FONT_SANS}`;
  const aw = Math.max(126, ctx.measureText(p.actionTag).width + 44);
  const pillY = gradeY + 2;
  rrect(ctx, 1016 - aw, pillY, aw, 40, 20);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.fillStyle = g.posterBg;
  ctx.textBaseline = 'middle';
  fillTrackedText(ctx, p.actionTag, 1016 - aw / 2, pillY + 21, 1.5, 'center');

  const tf = fitLine(ctx, p.title, Math.max(240, 1016 - (64 + gw + 28)), isStory ? 46 : 42, 26, 800, FONT_SANS);
  ctx.fillStyle = ink;
  ctx.font = `800 ${tf.size}px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText(tf.text, 1016, pillY + 52);

  // Bottom Band: Big WHO + Action + QR
  const qrS = isStory ? 184 : (ratio === 'post' ? 156 : 148);
  const qrY = isStory ? 1480 : (win.y + win.h + Math.round((H - (win.y + win.h) - qrS) * 0.48));
  const avY = qrY + qrS * 0.5;
  const leftW = p.showQr ? (1016 - qrS - 30 - 64) : 952;

  drawAvatarBadge(ctx, 108, avY, 44, p.avatar, g.lightInk ? 'dark' : 'light');
  const nf = fitLine(ctx, p.climberName, leftW - 110, 50, 32, 900, FONT_SANS);
  ctx.fillStyle = ink;
  ctx.font = `900 ${nf.size}px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(nf.text, 172, avY - 50);
  const vf = fitLine(ctx, p.actionVerb, leftW - 110, 30, 20, 700, FONT_SANS);
  ctx.fillStyle = rgba(ink, 0.88);
  ctx.font = `700 ${vf.size}px ${FONT_SANS}`;
  ctx.fillText(vf.text, 172, avY + 10);

  if (p.showQr) {
    drawQR(ctx, p.shareUrl, 1016 - qrS, qrY, qrS, { fg: '#111215', bg: '#FFFFFF', radius: 15 });
    rrect(ctx, 1016 - qrS, qrY, qrS, qrS, 15);
    ctx.strokeStyle = rgba(ink, 0.88);
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
}

// ============================================================================
// COHESIVE SESSION / LOGBOOK SUMMARY CARDS (ALL 3 TEMPLATES + 9-GRADE PYRAMID!)
// ============================================================================
function drawPillarPyramid(ctx, x, y, w, h, pyramid, { darkBg = true, ink = '#FFFFFF', muted = 'rgba(255,255,255,0.56)' } = {}) {
  // Show the 9 real B-River pillar grades (8級 → 初段), expanding dynamically if any 2-4 Dan tops exist
  const counts = Array.isArray(pyramid) ? pyramid : new Array(12).fill(0);
  let lastIdx = 8;
  for (let i = 9; i < Math.min(12, counts.length); i++) {
    if (counts[i] > 0) lastIdx = i;
  }
  const grades = OFFICIAL_GRADES.slice(0, lastIdx + 1);
  const n = grades.length;
  const maxC = Math.max(1, ...grades.map((_, i) => counts[i] || 0));
  const gap = n > 9 ? 8 : 12;
  const bw = (w - gap * (n - 1)) / n;
  const barBot = y + h - 42;
  const barMaxH = Math.max(40, h - 88);

  ctx.strokeStyle = darkBg ? 'rgba(255,255,255,0.18)' : 'rgba(20,20,19,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, snap05(barBot));
  ctx.lineTo(x + w, snap05(barBot));
  ctx.stroke();

  grades.forEach((g, i) => {
    const cnt = counts[i] || 0;
    const bx = x + i * (bw + gap);
    const bh = cnt > 0 ? Math.max(24, (cnt / maxC) * barMaxH) : 8;
    const by = barBot - bh;
    rrect(ctx, bx, by, bw, bh, 8);
    if (cnt > 0) {
      ctx.fillStyle = g.color;
      ctx.fill();
      if (g.dan && darkBg) {
        ctx.strokeStyle = 'rgba(255,255,255,0.58)';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (!darkBg && (g.idx === 1 || g.idx === 7)) {
        ctx.strokeStyle = 'rgba(20,20,19,0.24)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.fillStyle = ink;
      ctx.font = `800 ${n > 9 ? 18 : 22}px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(cnt), bx + bw / 2, by - 8);
    } else {
      ctx.fillStyle = darkBg ? 'rgba(255,255,255,0.12)' : 'rgba(20,20,19,0.12)';
      ctx.fill();
    }
    ctx.fillStyle = cnt > 0 ? ink : muted;
    ctx.font = `700 ${n > 9 ? 15 : 18}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(g.ja, bx + bw / 2, barBot + 12);
  });
  ctx.textAlign = 'left';
}

function parseAvatarGradient(colorStr) {
  const parts = String(colorStr || '#1F7AE0:#38BDF8:135').split(':');
  const c1 = parts[0] && parts[0].startsWith('#') ? parts[0] : '#1F7AE0';
  const c2 = parts[1] && parts[1].startsWith('#') ? parts[1] : c1;
  const deg = Number(parts[2]);
  return { c1, c2, deg: Number.isFinite(deg) ? deg : 135 };
}

function fillCustomGradient(ctx, x, y, w, h, gradSpec, degOverride = null) {
  const ang = ((degOverride !== null ? degOverride : gradSpec.deg) * Math.PI) / 180;
  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const r = Math.hypot(w, h) * 0.5;
  const dx = Math.sin(ang) * r;
  const dy = -Math.cos(ang) * r;
  const g = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  g.addColorStop(0, gradSpec.c1);
  g.addColorStop(1, gradSpec.c2);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

function drawMonographEmblem(ctx, cx, cy, size, iconId, name, ink, lw = 1.95) {
  const parsed = iconId && iconId !== 'initials' ? parseBadgeIconSvg(iconId) : null;
  const hasShapes = parsed && (parsed.paths.length || parsed.circles.length || parsed.rects.length || parsed.lines.length || parsed.polys.length);
  ctx.save();
  if (hasShapes) {
    ctx.translate(cx - size / 2, cy - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = ink;
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const p of parsed.paths) ctx.stroke(p);
    for (const c of parsed.circles) {
      ctx.beginPath();
      ctx.arc(c.cx, c.cy, c.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const rc of parsed.rects) {
      rrect(ctx, rc.x, rc.y, rc.w, rc.h, rc.rx);
      ctx.stroke();
    }
    for (const ln of parsed.lines) {
      ctx.beginPath();
      ctx.moveTo(ln.x1, ln.y1);
      ctx.lineTo(ln.x2, ln.y2);
      ctx.stroke();
    }
    for (const pl of parsed.polys) {
      ctx.beginPath();
      ctx.moveTo(pl.pts[0][0], pl.pts[0][1]);
      for (let i = 1; i < pl.pts.length; i++) ctx.lineTo(pl.pts[i][0], pl.pts[i][1]);
      if (pl.close) ctx.closePath();
      ctx.stroke();
    }
  } else {
    const initials = getClimberInitials(name);
    ctx.fillStyle = ink;
    ctx.font = `900 ${Math.round(size * (initials.length > 1 ? 0.68 : 0.84))}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, cx, cy + 2);
  }
  ctx.restore();
}

function formatShortSessionDate(lang) {
  const d = new Date();
  const yr = String(d.getFullYear()).slice(-2);
  if (lang === 'ja') return `${d.getMonth() + 1}.${d.getDate()} · ’${yr}`;
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  return `${months[d.getMonth()]} ${d.getDate()} · ’${yr}`;
}

function resolveLogbookStatHighlight(sess, { lang = 'en', todayOnly = false, statStyle = 'auto' } = {}) {
  const tops = Number(sess.tops || 0);
  const flashes = Number(sess.flashes || 0);
  const firstAscents = Number(sess.firstAscents || 0);
  const activeDays = Number(sess.activeDays || 0);
  const wallsHit = Number(sess.wallsHit || 0);
  const avgAngle = Number(sess.avgAngle || 0);
  const gradeSpread = Number(sess.gradeSpread || 0);
  const climbsSet = Number(sess.climbsSet || 0);
  const flashRate = tops > 0 ? Math.round((flashes / tops) * 100) : null;

  if (tops === 0) {
    return {
      useFlash: false,
      midKpi: { v: '06', l: lang === 'ja' ? 'ウォール' : 'WALLS', col: '#60A5FA' },
      thirdKpi: { v: '09', l: lang === 'ja' ? 'グレード' : 'GRADES', col: '#E2E8F0' },
      swissHeadline: lang === 'ja' ? '登攀ログを開始' : 'READY TO CLIMB',
      swissHeadlineCol: '#93C5FD',
      editorialHeadline: lang === 'ja' ? '登攀ログを開始' : 'Ready to climb',
      summary: lang === 'ja' ? 'B-River ボルダリング · 大分・日田' : 'Ready to climb · Hita, Ōita',
    };
  }

  // Decide whether Flash Rate is genuinely flattering (auto >= 40% & >= 2 flashes) or forced
  const flatteringFlash = flashRate !== null && flashRate >= 40 && flashes >= 2;
  const useFlash = statStyle === 'flash' || (statStyle !== 'abstract' && flatteringFlash);

  if (useFlash) {
    const midKpi = todayOnly
      ? { v: String(flashes), l: lang === 'ja' ? '一撃' : 'FLASHES', col: '#FBBF24' }
      : { v: `${flashRate}%`, l: lang === 'ja' ? '一撃率' : 'FLASH RATE', col: '#FBBF24' };
    const thirdKpi = todayOnly
      ? { v: `${Math.max(1, wallsHit)}/6`, l: lang === 'ja' ? 'ウォール' : 'WALLS', col: '#60A5FA' }
      : { v: String(Math.max(1, activeDays)), l: lang === 'ja' ? '登攀日' : 'DAYS', col: '#60A5FA' };

    const parts = [];
    if (lang === 'ja') {
      parts.push(`${flashes}一撃`);
      if (firstAscents > 0) parts.push(`${firstAscents}初登`);
      if (sess.favWall) parts.push(sess.favWall);
    } else {
      parts.push(`${flashes} Flashed`);
      if (firstAscents > 0) parts.push(`${firstAscents} First Ascent${firstAscents === 1 ? '' : 's'}`);
      if (sess.favWall) parts.push(sess.favWall);
    }
    return {
      useFlash: true,
      midKpi,
      thirdKpi,
      swissHeadline: lang === 'ja' ? `一撃率 ${flashRate}%` : `${flashRate}% FLASHED`,
      swissHeadlineCol: '#FBBF24',
      editorialHeadline: lang === 'ja' ? `${tops}完登 · 一撃率 ${flashRate}%` : `${tops} Sends · ${flashRate}% Flash Rate`,
      summary: parts.join(' · '),
    };
  }

  // Smart Automatic Flattering / Abstract Climbing Identity & Highlight!
  let midKpi;
  if (firstAscents >= 1) {
    midKpi = { v: String(firstAscents), l: lang === 'ja' ? '初登' : 'FIRST ASCENTS', col: '#FBBF24' };
  } else if (wallsHit >= 2 && !todayOnly) {
    midKpi = { v: `${wallsHit}/6`, l: lang === 'ja' ? '踏破ウォール' : 'WALLS', col: '#FBBF24' };
  } else if (avgAngle >= 30) {
    midKpi = { v: `${avgAngle}°`, l: lang === 'ja' ? '平均傾斜' : 'AVG INCLINE', col: '#FBBF24' };
  } else if (climbsSet >= 1) {
    midKpi = { v: String(climbsSet), l: lang === 'ja' ? '作成課題' : 'ROUTES SET', col: '#FBBF24' };
  } else if (gradeSpread >= 2) {
    midKpi = { v: String(gradeSpread), l: lang === 'ja' ? 'グレード幅' : 'GRADES', col: '#FBBF24' };
  } else if (avgAngle <= 20) {
    midKpi = { v: lang === 'ja' ? '精緻' : 'FLOW', l: lang === 'ja' ? 'スタイル' : 'STYLE', col: '#FBBF24' };
  } else {
    midKpi = { v: lang === 'ja' ? '粘り' : 'GRIT', l: lang === 'ja' ? 'スタイル' : 'STYLE', col: '#FBBF24' };
  }

  const thirdKpi = todayOnly
    ? { v: `${Math.max(1, wallsHit)}/6`, l: lang === 'ja' ? 'ウォール' : 'WALLS', col: '#60A5FA' }
    : { v: String(Math.max(1, activeDays)), l: lang === 'ja' ? '登攀日' : 'DAYS', col: '#60A5FA' };

  let personaEn = 'PURE PERSISTENCE';
  let personaJa = '粘りの完登スタイル';
  if (firstAscents >= 1) {
    personaEn = 'FIRST ASCENT CLUB';
    personaJa = '初登コレクター';
  } else if (avgAngle >= 40) {
    personaEn = 'OVERHANG SPECIALIST';
    personaJa = '強傾斜スタイル';
  } else if (wallsHit >= 4) {
    personaEn = 'FULL GYM EXPLORER';
    personaJa = '全壁エクスプローラー';
  } else if (avgAngle <= 15) {
    personaEn = 'PRECISION FOOTWORK';
    personaJa = '精密フットワーク';
  } else if (climbsSet >= 1) {
    personaEn = 'ROUTE SETTER';
    personaJa = 'ルートセッター';
  } else if (flashes >= 1 && statStyle !== 'abstract') {
    personaEn = `${flashes} FLASHED`;
    personaJa = `${flashes} 一撃完登`;
  }

  const parts = [];
  if (lang === 'ja') {
    if (firstAscents > 0) parts.push(`${firstAscents}初登`);
    else if (wallsHit >= 2) parts.push(`${wallsHit}ウォール踏破`);
    if (sess.favWall) parts.push(sess.favWall);
    else parts.push('B-River Hita');
  } else {
    if (firstAscents > 0) parts.push(`${firstAscents} First Ascent${firstAscents === 1 ? '' : 's'}`);
    else if (wallsHit >= 2) parts.push(`${wallsHit} Walls Climbed`);
    if (sess.favWall) parts.push(sess.favWall);
    else parts.push('B-River Hita');
  }

  const personaTitle = lang === 'ja' ? personaJa : personaEn;
  const editorialSub = lang === 'ja'
    ? `${tops}完登 · ${personaJa}`
    : `${tops} Sends · ${personaEn.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())}`;

  return {
    useFlash: false,
    midKpi,
    thirdKpi,
    swissHeadline: personaTitle,
    swissHeadlineCol: '#FBBF24',
    editorialHeadline: editorialSub,
    summary: parts.join(' · '),
  };
}

function renderSessionCard(ctx, W, H, ratio, style, opts) {
  const lang = opts.lang === 'ja' ? 'ja' : 'en';
  const sess = opts.session || {};
  const tops = Number(sess.tops || 0);
  const activeDays = Number(sess.activeDays || 0);
  const showQr = opts.showQr !== false;
  const sticker = Boolean(opts.sticker);
  const todayOnly = Boolean(opts.todayOnly);
  const statStyle = ['auto', 'abstract', 'flash'].includes(opts.statStyle) ? opts.statStyle : 'auto';
  const hasName = opts.hasCustomName !== false && Boolean(String(opts.climberName || '').trim());
  const climberName = hasName
    ? String(opts.climberName).trim()
    : (lang === 'ja' ? 'B-River クライマー' : 'B-River Climber');

  // Hanko Monograph Identity System — Driven by Climber's OWN Custom 2-Stop Gradient (ZERO Kyū Slab!)
  const gradSpec = parseAvatarGradient(opts.avatarColor);
  const avgGradLum = (relLum(gradSpec.c1) + relLum(gradSpec.c2)) * 0.5;
  const gradLightInk = avgGradLum <= 0.45;
  const gradInk = gradLightInk ? '#F6FBFF' : '#141518';
  const iconId = opts.avatarIcon || 'initials';
  const avatar = { color: opts.avatarColor || '#1F7AE0:#38BDF8:135', icon: iconId, name: climberName };

  const yrShort = String(new Date().getFullYear()).slice(-2);
  const sealCaption = tops === 0
    ? (todayOnly ? formatShortSessionDate(lang) : `FIRST EDITION · ’${yrShort}`)
    : (todayOnly
        ? formatShortSessionDate(lang)
        : (lang === 'ja'
            ? `${Math.max(1, activeDays)}日 · ’${yrShort}`
            : `${Math.max(1, activeDays)} ${activeDays === 1 ? 'DAY' : 'DAYS'} · ’${yrShort}`));

  const kicker = tops === 0
    ? (todayOnly
        ? (lang === 'ja' ? '今日のセッション · B-RIVER HITA' : 'TODAY’S SESSION · B-RIVER HITA')
        : (lang === 'ja' ? 'DAY ONE · B-RIVER HITA' : 'DAY ONE · B-RIVER HITA'))
    : (todayOnly
        ? (lang === 'ja' ? '今日のセッション' : 'TODAY’S SESSION')
        : (lang === 'ja' ? 'クライミング・ログブック' : 'CLIMBING LOGBOOK'));

  const hl = resolveLogbookStatHighlight(sess, { lang, todayOnly, statStyle });
  const kpis = [
    { v: tops === 0 ? '00' : String(tops), l: lang === 'ja' ? '完登' : 'TOPS', col: '#FFFFFF' },
    hl.midKpi,
    hl.thirdKpi,
  ];
  const sendSummary = hl.summary;

  const isStory = ratio === 'story';
  const isSq = ratio === 'square';
  const topY = isStory ? 224 : (isSq ? 46 : 56);
  const botY = isStory ? 1630 : H - (isSq ? 44 : 56);

  // =========================================================================
  // 1. HANKO MONOGRAPH — SPINE LOOKBOOK (DEFAULT #1)
  // =========================================================================
  if (style === 'spine') {
    const SPINE_W = getSpineWidth(ratio);
    const INK = '#111113';
    const SUB = '#4A4A52';

    if (!sticker) {
      const bg = ctx.createLinearGradient(SPINE_W, 0, W, H);
      bg.addColorStop(0, '#131722');
      bg.addColorStop(1, '#090B10');
      ctx.fillStyle = bg;
      ctx.fillRect(SPINE_W, 0, W - SPINE_W, H);
      const wash = ctx.createRadialGradient(W - 120, topY + 90, 30, W - 120, topY + 140, 560);
      wash.addColorStop(0, rgba(gradSpec.c1, 0.20));
      wash.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = wash;
      ctx.fillRect(SPINE_W, 0, W - SPINE_W, H);
    } else {
      const bg = ctx.createLinearGradient(SPINE_W, 0, W, H);
      bg.addColorStop(0, 'rgba(11,14,20,0.72)');
      bg.addColorStop(1, 'rgba(11,14,20,0.44)');
      ctx.fillStyle = bg;
      ctx.fillRect(SPINE_W, 0, W - SPINE_W, H);
    }

    ctx.fillStyle = '#F8F7F4';
    ctx.fillRect(0, 0, SPINE_W, H);
    ctx.fillStyle = INK;
    ctx.fillRect(SPINE_W - 2.5, 0, 2.5, H);

    const pad = isStory ? 26 : 22;
    const innerW = SPINE_W - pad * 2;
    const cx = SPINE_W / 2;

    // Spine Masthead
    drawBRiverMark(ctx, pad, topY - 4, isStory ? 50 : 44, 'ink');
    ctx.fillStyle = INK;
    ctx.font = `900 ${isStory ? 33 : 28}px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    fillTrackedText(ctx, 'B-RIVER', pad + (isStory ? 60 : 52), topY - 6, 1.5, 'left');
    ctx.fillStyle = SUB;
    ctx.font = `800 ${isStory ? 18 : 16}px ${FONT_MONO}`;
    fillTrackedText(ctx, 'HITA · OITA', pad + (isStory ? 62 : 53), topY + (isStory ? 32 : 26), 1.8, 'left');

    // HANKO MONOGRAPH SEAL (Climber's Custom 2-Stop Gradient + Oversized Lucide Emblem!)
    const sealY = topY + (isStory ? 76 : 62);
    const sealH = isStory ? 268 : (isSq ? 194 : 224);
    ctx.save();
    rrect(ctx, pad, sealY, innerW, sealH, 14);
    ctx.clip();
    fillCustomGradient(ctx, pad, sealY, innerW, sealH, gradSpec);
    ctx.restore();
    // Subtle Japanese hanko inset hairline frame
    rrect(ctx, pad + 13, sealY + 13, innerW - 26, sealH - 26, 8);
    ctx.strokeStyle = rgba(gradInk, 0.34);
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const emblemSize = isStory ? 106 : (isSq ? 78 : 90);
    drawMonographEmblem(ctx, cx, sealY + sealH * 0.43, emblemSize, iconId, climberName, gradInk, 1.9);
    ctx.fillStyle = rgba(gradInk, 0.92);
    ctx.font = `800 ${isStory ? 17 : 14.5}px ${FONT_MONO}`;
    ctx.textBaseline = 'middle';
    fillTrackedText(ctx, sealCaption, cx, sealY + sealH - (isStory ? 36 : 30), 1.7, 'center');

    // Bottom Spine Identity + QR
    const qrS = showQr ? (isStory ? 184 : (isSq ? 148 : 160)) : 0;
    const qrY = botY - 24 - qrS;
    const avY = (showQr ? qrY : botY - 26) - (isStory ? 66 : 54);
    const ruleY = avY - (isStory ? 68 : 54);

    // Monumental Vertical Monograph Colophon in Open Middle Chalk Space
    const colophonSpan = Math.max(110, ruleY - (sealY + sealH + 34));
    if (colophonSpan >= 130) {
      ctx.save();
      ctx.translate(cx, ruleY - (isStory ? 34 : 20));
      ctx.rotate(-Math.PI / 2);
      const mainVert = tops > 0
        ? (lang === 'ja' ? `${tops}完登` : `${tops} ${tops === 1 ? 'SEND' : 'SENDS'}`)
        : (lang === 'ja' ? '初回ログ' : 'DAY ONE');
      const vf = fitLine(ctx, mainVert, colophonSpan, isStory ? 58 : 44, 28, 900, FONT_SANS);
      ctx.fillStyle = INK;
      ctx.font = `900 ${vf.size}px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(vf.text, 0, -5);
      ctx.fillStyle = SUB;
      ctx.font = `800 ${isStory ? 21 : 17}px ${FONT_MONO}`;
      fillTrackedText(ctx, lang === 'ja' ? '完登ログ · B-RIVER HITA' : 'CLIMBING LOG · B-RIVER HITA', 0, isStory ? 34 : 26, 1.8, 'left');
      ctx.restore();
    }

    ctx.fillStyle = INK;
    ctx.fillRect(pad, ruleY, innerW, 3);

    const avR = isStory ? 36 : 30;
    drawAvatarBadge(ctx, pad + avR, avY, avR, avatar, 'light');
    const nf = fitLine(ctx, climberName, innerW - avR * 2 - 14, isStory ? 40 : 32, 20, 900, FONT_SANS);
    ctx.fillStyle = INK;
    ctx.font = `900 ${nf.size}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(nf.text, pad + avR * 2 + 12, avY - avR + 2);
    ctx.fillStyle = SUB;
    ctx.font = `700 ${isStory ? 20 : 17}px ${FONT_SANS}`;
    const roleSub = tops === 0
      ? (lang === 'ja' ? `メンバー ’${yrShort}` : `Member ’${yrShort}`)
      : (todayOnly
          ? (lang === 'ja' ? '今日の記録' : 'Today’s Session')
          : (lang === 'ja' ? '通算ログ' : 'All-Time Log'));
    ctx.fillText(roleSub, pad + avR * 2 + 12, avY + 10);

    if (showQr) {
      drawQR(ctx, opts.shareUrl, Math.round(cx - qrS / 2), qrY, qrS, { fg: '#0B0D12', bg: '#FFFFFF', radius: 12 });
    }
    ctx.fillStyle = gradSpec.c1;
    ctx.fillRect(pad, botY - 12, innerW, 11);

    // Right Dark Logbook Tower
    const rx = SPINE_W + 46;
    const rw = W - SPINE_W - 92;
    ctx.fillStyle = '#93C5FD';
    ctx.font = `800 ${isStory ? 22 : 19}px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    fillTrackedText(ctx, kicker, rx, topY + 4, 2.1, 'left');

    const kpiY = topY + (isStory ? 56 : 44);
    const colW = Math.round(rw / 3);
    kpis.forEach((k, i) => {
      const kx = rx + i * colW;
      const kvFit = fitLine(ctx, k.v, colW - 14, isStory ? 84 : (isSq ? 66 : 74), 40, 900, FONT_SANS);
      ctx.fillStyle = k.col;
      ctx.font = `900 ${kvFit.size}px ${FONT_SANS}`;
      ctx.fillText(kvFit.text, kx, kpiY + (isStory ? (84 - kvFit.size) * 0.35 : 0));
      ctx.fillStyle = 'rgba(255,255,255,0.62)';
      ctx.font = `700 ${isStory ? 17 : 15}px ${FONT_MONO}`;
      fillTrackedText(ctx, k.l, kx + 2, kpiY + (isStory ? 96 : (isSq ? 74 : 84)), 1.5, 'left');
    });

    const pyrTop = kpiY + (isStory ? 186 : (isSq ? 132 : 154));
    const pyrH = Math.max(220, (botY - 104) - pyrTop);
    ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.font = `700 ${isStory ? 18 : 16}px ${FONT_MONO}`;
    fillTrackedText(ctx, lang === 'ja' ? 'グレード分布 · 8級 → 初段' : 'SEND SPECTRUM · 8 KYŪ → DAN', rx, pyrTop - 32, 1.9, 'left');
    drawPillarPyramid(ctx, rx, pyrTop, rw, pyrH, sess.pyramid, { darkBg: true });

    const sumFit = fitLine(ctx, sendSummary, rw, isStory ? 24 : 21, 16, 700, FONT_SANS);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = `700 ${sumFit.size}px ${FONT_SANS}`;
    ctx.fillText(sumFit.text, rx, botY - 56);
    return;
  }

  // =========================================================================
  // 2. HANKO SWISS POSTER (#3 — CLIMBER'S OWN 2-STOP CUSTOM GRADIENT BACKDROP!)
  // =========================================================================
  if (style === 'swiss') {
    const ink = gradInk;
    const winX = 64;
    const winW = 952;
    const markS = isStory ? 46 : 42;
    const ruleY = topY + 58;
    const statY = ruleY + 20; // Clean 20px clear air!
    const winY = statY + (isStory ? 174 : (isSq ? 132 : 148));
    const qrS = isStory ? 184 : (isSq ? 148 : 156);
    const footTop = botY - qrS;
    const winH = Math.max(260, footTop - 32 - winY);

    ctx.save();
    if (sticker) {
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      traceRRect(ctx, winX, winY, winW, winH, 24);
      ctx.clip('evenodd');
    }
    fillCustomGradient(ctx, 0, 0, W, H, gradSpec, 145);
    rrect(ctx, winX + 10, winY + 10, winW, winH, 24);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fill();
    ctx.restore();

    rrect(ctx, winX, winY, winW, winH, 24);
    ctx.fillStyle = sticker ? 'rgba(15,18,24,0.78)' : '#0F1218';
    ctx.fill();
    ctx.strokeStyle = rgba(ink, 0.90);
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Masthead
    drawBRiverMark(ctx, 64, topY, markS, gradLightInk ? 'white' : 'ink');
    ctx.fillStyle = ink;
    ctx.font = `900 ${isStory ? 35 : 32}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    fillTrackedText(ctx, 'B-RIVER HITA', 64 + markS + 14, topY + markS * 0.5, 2.6, 'left');
    ctx.font = `800 22px ${FONT_MONO}`;
    fillTrackedText(ctx, lang === 'ja' ? (todayOnly ? 'セッション' : 'ログブック') : (todayOnly ? 'SESSION' : 'LOGBOOK'), 1016, topY + markS * 0.5, 2.0, 'right');

    ctx.strokeStyle = rgba(ink, 0.28);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, snap05(ruleY));
    ctx.lineTo(1016, snap05(ruleY));
    ctx.stroke();

    // Left Hero Stat (ZERO Kyū Grade — Total Tops or DAY ONE!)
    ctx.fillStyle = ink;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    if (tops > 0) {
      ctx.font = `900 ${isStory ? 120 : (isSq ? 88 : 100)}px ${FONT_SANS}`;
      ctx.fillText(String(tops), 58, statY);
      const tw = ctx.measureText(String(tops)).width;
      ctx.font = `800 ${isStory ? 28 : 24}px ${FONT_SANS}`;
      ctx.fillText(
        todayOnly ? (lang === 'ja' ? '今日の完登' : 'TOPS TODAY') : (lang === 'ja' ? '通算完登' : 'TOTAL TOPS'),
        76 + tw,
        statY + (isStory ? 64 : (isSq ? 42 : 52))
      );
    } else {
      ctx.font = `900 ${isStory ? 96 : 74}px ${FONT_SANS}`;
      ctx.fillText('DAY ONE', 60, statY + 8);
      ctx.fillStyle = rgba(ink, 0.84);
      ctx.font = `800 22px ${FONT_MONO}`;
      fillTrackedText(ctx, sealCaption, 64, statY + (isStory ? 112 : 88), 2.0, 'left');
    }

    // Top-Right Boxed Hanko Emblem (Replaces MAX GRADE Badge!)
    const boxS = isStory ? 138 : (isSq ? 106 : 120);
    rrect(ctx, 1016 - boxS, statY + 4, boxS, boxS, 24);
    ctx.fillStyle = ink;
    ctx.fill();
    drawMonographEmblem(
      ctx,
      1016 - boxS * 0.5,
      statY + 4 + boxS * 0.5,
      boxS * 0.56,
      iconId,
      climberName,
      gradLightInk ? gradSpec.c1 : '#FFFFFF',
      2.15
    );

    // Inside Dark Window: 9-Grade Send Spectrum + Flash Rate / Climbing Days
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = `700 ${isStory ? 20 : 17}px ${FONT_MONO}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    fillTrackedText(ctx, lang === 'ja' ? 'グレード分布 · 8級 → 初段' : 'SEND SPECTRUM · 8 KYŪ → DAN', winX + 44, winY + 32, 2.0, 'left');
    const footLineH = isSq ? 86 : 112;
    drawPillarPyramid(ctx, winX + 44, winY + 78, winW - 88, Math.max(120, winH - footLineH - 86), sess.pyramid, { darkBg: true });

    const footLineY = winY + winH - footLineH;
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(winX + 44, footLineY);
    ctx.lineTo(winX + winW - 44, footLineY);
    ctx.stroke();

    if (tops > 0) {
      const hlFit = fitLine(ctx, hl.swissHeadline, winW - 430, isSq ? 34 : 40, 22, 900, FONT_SANS);
      ctx.fillStyle = hl.swissHeadlineCol;
      ctx.font = `900 ${hlFit.size}px ${FONT_SANS}`;
      ctx.fillText(hlFit.text, winX + 44, footLineY + (isSq ? 24 : 26));
      ctx.fillStyle = 'rgba(255,255,255,0.74)';
      ctx.font = `700 ${isSq ? 20 : 24}px ${FONT_SANS}`;
      ctx.textAlign = 'right';
      const dayCnt = Math.max(1, activeDays);
      const rightStat = todayOnly
        ? (sess.favWall || 'B-River Hita')
        : (lang === 'ja'
            ? `${dayCnt}日セッション${sess.favWall ? ` · ${sess.favWall}` : ''}`
            : `${dayCnt} Climbing ${dayCnt === 1 ? 'Day' : 'Days'}${sess.favWall ? ` · ${sess.favWall}` : ''}`);
      ctx.fillText(rightStat, winX + winW - 44, footLineY + (isSq ? 28 : 34));
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = '#93C5FD';
      ctx.font = `900 ${isSq ? 30 : 38}px ${FONT_SANS}`;
      ctx.fillText(lang === 'ja' ? '完登ログを開始' : 'READY TO CLIMB', winX + 44, footLineY + (isSq ? 24 : 26));
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.font = `700 ${isSq ? 20 : 24}px ${FONT_SANS}`;
      ctx.textAlign = 'right';
      ctx.fillText(lang === 'ja' ? '6ウォール · 9グレード' : '6 Walls · 9 Grades', winX + winW - 44, footLineY + (isSq ? 28 : 34));
      ctx.textAlign = 'left';
    }

    // Bottom Climber Lockup + QR
    const avY = footTop + qrS * 0.5;
    const leftW = showQr ? (1016 - qrS - 30 - 64) : 952;
    drawAvatarBadge(ctx, 108, avY, 44, avatar, gradLightInk ? 'dark' : 'light');
    const nf = fitLine(ctx, climberName, leftW - 110, 50, 32, 900, FONT_SANS);
    ctx.fillStyle = ink;
    ctx.font = `900 ${nf.size}px ${FONT_SANS}`;
    ctx.fillText(nf.text, 172, avY - 48);
    const sendsLabel = lang === 'ja' ? `${tops}完登` : `${tops} ${tops === 1 ? 'Send' : 'Sends'}`;
    const sf = fitLine(ctx, tops > 0 ? `${sendsLabel} · ${sendSummary}` : sendSummary, leftW - 110, 28, 20, 700, FONT_SANS);
    ctx.fillStyle = rgba(ink, 0.88);
    ctx.font = `700 ${sf.size}px ${FONT_SANS}`;
    ctx.fillText(sf.text, 172, avY + 10);

    if (showQr) {
      drawQR(ctx, opts.shareUrl, 1016 - qrS, footTop, qrS, { fg: '#111215', bg: '#FFFFFF', radius: 15 });
      rrect(ctx, 1016 - qrS, footTop, qrS, qrS, 15);
      ctx.strokeStyle = rgba(ink, 0.88);
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    return;
  }

  // =========================================================================
  // 3. HANKO EDITORIAL COVER (#2 — AMBIENT CLIMBER BLOOM + TOP-RIGHT SEAL!)
  // =========================================================================
  if (!sticker) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#141925');
    bg.addColorStop(1, '#090B11');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.80, topY + 120, 40, W * 0.80, topY + 120, W * 0.78);
    glow.addColorStop(0, rgba(gradSpec.c1, 0.28));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  } else {
    drawEasedScrim(ctx, W, 0, isStory ? 620 : 400, 0.60);
    drawEasedScrim(ctx, W, H, isStory ? 960 : H * 0.48, 0.70);
  }

  drawShadowed(ctx, () => {
    drawBRiverMark(ctx, 68, topY, 60, 'brand');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 40px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    fillTrackedText(ctx, 'B-RIVER HITA', 144, topY + 31, 3.2, 'left');
  });

  // Top-Right Hanko Seal (Climber's Custom 2-Stop Gradient + Oversized Lucide Emblem!)
  const sealS = isStory ? 120 : 96;
  ctx.save();
  rrect(ctx, 1012 - sealS, topY - 10, sealS, sealS, 24);
  ctx.clip();
  fillCustomGradient(ctx, 1012 - sealS, topY - 10, sealS, sealS, gradSpec);
  ctx.restore();
  rrect(ctx, 1012 - sealS + 9, topY - 1, sealS - 18, sealS - 18, 16);
  ctx.strokeStyle = rgba(gradInk, 0.34);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawMonographEmblem(ctx, 1012 - sealS * 0.5, topY - 10 + sealS * 0.5, sealS * 0.52, iconId, climberName, gradInk, 2.0);

  const headY = topY + (isStory ? 132 : (isSq ? 88 : 102));
  drawAvatarBadge(ctx, 114, headY + 44, 44, avatar, 'dark');
  drawShadowed(ctx, () => {
    const nf = fitLine(ctx, climberName, 640, 56, 34, 900, FONT_SANS);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${nf.size}px ${FONT_SANS}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(nf.text, 182, headY - 2);
    ctx.fillStyle = '#93C5FD';
    ctx.font = `700 22px ${FONT_MONO}`;
    fillTrackedText(ctx, `${kicker} · ${sealCaption}`, 184, headY + 62, 2.0, 'left');
  });

  const kpiY = headY + (isStory ? 156 : (isSq ? 108 : 122));
  kpis.forEach((k, i) => {
    const kx = 68 + i * 320;
    const kvFit = fitLine(ctx, k.v, 296, isSq ? 74 : 90, 44, 900, FONT_SANS);
    ctx.fillStyle = k.col;
    ctx.font = `900 ${kvFit.size}px ${FONT_SANS}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(kvFit.text, kx, kpiY + ((isSq ? 74 : 90) - kvFit.size) * 0.35);
    ctx.fillStyle = 'rgba(255,255,255,0.64)';
    ctx.font = `700 18px ${FONT_MONO}`;
    fillTrackedText(ctx, k.l, kx + 4, kpiY + (isSq ? 86 : 106), 1.8, 'left');
  });

  const qrS = isStory ? 184 : (isSq ? 152 : 160);
  const qrY = botY - qrS;
  const divY = qrY - 32;
  const pyrY = kpiY + (isSq ? 132 : 172);
  const pyrH = Math.max(170, divY - 32 - pyrY);
  drawPillarPyramid(ctx, 68, pyrY, 944, pyrH, sess.pyramid, { darkBg: true });

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(68, snap05(divY));
  ctx.lineTo(1012, snap05(divY));
  ctx.stroke();

  const leftW = showQr ? (1012 - qrS - 32 - 68) : 944;
  const heroBotLine = hl.editorialHeadline;
  const sf = fitLine(ctx, heroBotLine, leftW, 42, 26, 800, FONT_SANS);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${sf.size}px ${FONT_SANS}`;
  ctx.textBaseline = 'top';
  ctx.fillText(sf.text, 68, qrY + 18);
  const subFit = fitLine(ctx, sendSummary, leftW, 26, 18, 600, FONT_SANS);
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = `600 ${subFit.size}px ${FONT_SANS}`;
  ctx.fillText(subFit.text, 68, qrY + 76);
  if (showQr) {
    drawQR(ctx, opts.shareUrl, 1012 - qrS, qrY, qrS, { fg: '#0B0D12', bg: '#FFFFFF', radius: 18 });
  }
}

// ============================================================================
// MAIN PUBLIC ENTRY POINT
// ============================================================================
export function renderShareCard(canvas, opts = {}) {
  if (!canvas) return null;
  const style = ['spine', 'editorial', 'swiss'].includes(opts.style) ? opts.style : 'spine';
  const ratio = ['story', 'post', 'square'].includes(opts.ratio) ? opts.ratio : 'story';
  const fullRes = Boolean(opts.fullRes);
  const { W, H, outW, outH, scale } = getCanvasDims(ratio, fullRes);

  if (canvas.width !== outW || canvas.height !== outH) {
    canvas.width = outW;
    canvas.height = outH;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);

  if (opts.cardMode === 'session') {
    renderSessionCard(ctx, W, H, ratio, style, opts);
    ctx.restore();
    return canvas;
  }

  const route = opts.route || {};
  const lang = opts.lang === 'ja' ? 'ja' : 'en';
  const grade = getGradeSpec(route.gradeIndex ?? 2);
  const identity = resolveStoryIdentityAndCopy(opts);
  const payload = {
    grade,
    title: String(route.name || (lang === 'ja' ? '無題の課題' : 'Untitled Climb')),
    wallText: formatWallSpan(route, lang),
    shareUrl: String(opts.shareUrl || window.location.href),
    showQr: opts.showQr !== false,
    ...identity,
  };

  if (style === 'editorial') {
    renderEditorialClimb(ctx, W, H, ratio, payload, opts);
  } else if (style === 'swiss') {
    renderSwissClimb(ctx, W, H, ratio, payload, opts);
  } else {
    renderSpineClimb(ctx, W, H, ratio, payload, opts);
  }

  ctx.restore();
  return canvas;
}

// Backward-compatible named export alias
export const renderMachinedShareCard = renderShareCard;
