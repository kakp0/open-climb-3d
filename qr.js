/**
 * Minimal, standards-compliant ISO/IEC 18004 QR Code SVG/Matrix generator (Versions 1–14, Byte Mode, EC Levels M & L).
 * Zero external dependencies — uses EC Level M (15% recovery) automatically for short deep-links (<=120 bytes)
 * and falls back to EC Level L (up to 458 UTF-8 bytes) for long offline #r= route share links.
 */

// Alignment pattern center coordinates per version (1..14)
const ALIGN_POS = [
  [], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
  [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
  [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66],
];

// EC Level tables per version (1..14): [totalCodewords, ecCodewordsPerBlock, group1Blocks, group1Data, group2Blocks, group2Data]
const EC_TABLES = {
  L: [
    null,
    [26,  7,  1, 19,  0,  0], // v1  (max 17 bytes)
    [44,  10, 1, 34,  0,  0], // v2  (max 32 bytes)
    [70,  15, 1, 55,  0,  0], // v3  (max 53 bytes)
    [100, 20, 1, 80,  0,  0], // v4  (max 78 bytes)
    [134, 26, 1, 108, 0,  0], // v5  (max 106 bytes)
    [172, 18, 2, 68,  0,  0], // v6  (max 134 bytes)
    [196, 20, 2, 78,  0,  0], // v7  (max 154 bytes)
    [242, 24, 2, 97,  0,  0], // v8  (max 192 bytes)
    [292, 30, 2, 116, 0,  0], // v9  (max 230 bytes)
    [346, 18, 2, 68,  2, 69], // v10 (max 271 bytes)
    [404, 20, 4, 81,  0,  0], // v11 (max 321 bytes)
    [466, 24, 2, 92,  2, 93], // v12 (max 367 bytes)
    [532, 26, 4, 107, 0,  0], // v13 (max 425 bytes)
    [581, 30, 3, 115, 1, 116],// v14 (max 458 bytes)
  ],
  M: [
    null,
    [26,  10, 1, 16,  0,  0], // v1  (max 14 bytes)
    [44,  16, 1, 28,  0,  0], // v2  (max 26 bytes)
    [70,  26, 1, 44,  0,  0], // v3  (max 42 bytes)
    [100, 18, 2, 32,  0,  0], // v4  (max 62 bytes)
    [134, 24, 2, 43,  0,  0], // v5  (max 84 bytes)
    [172, 16, 4, 27,  0,  0], // v6  (max 106 bytes)
    [196, 18, 4, 31,  0,  0], // v7  (max 122 bytes)
    [242, 22, 2, 38,  2, 39], // v8  (max 152 bytes)
    [292, 22, 3, 36,  2, 37], // v9  (max 180 bytes)
    [346, 26, 4, 43,  1, 44], // v10 (max 213 bytes)
    [404, 30, 1, 50,  4, 51], // v11 (max 251 bytes)
    [466, 22, 6, 36,  2, 37], // v12 (max 287 bytes)
    [532, 22, 8, 37,  1, 38], // v13 (max 331 bytes)
    [581, 24, 4, 40,  5, 41], // v14 (max 362 bytes)
  ],
};
const EC_FMT_BITS = { L: 0b01, M: 0b00 };

// GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a, b) {
  return (a === 0 || b === 0) ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGenerator(ecLen);
  const rem = new Uint8Array(ecLen);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let i = 0; i < ecLen; i++) {
        rem[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return rem;
}

function encodeDataCodewords(bytes, ecLevel = 'L') {
  const table = EC_TABLES[ecLevel] || EC_TABLES.L;
  let ver = 1;
  let totalData = 0;
  for (; ver <= 14; ver++) {
    const [, , g1b, g1d, g2b, g2d] = table[ver];
    const cap = g1b * g1d + g2b * g2d;
    const lenBits = ver <= 9 ? 8 : 16;
    const neededBits = 4 + lenBits + bytes.length * 8;
    if (neededBits <= cap * 8) {
      totalData = cap;
      break;
    }
  }
  if (ver > 14) return null;

  const bits = [];
  const pushBits = (val, count) => {
    for (let i = count - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, ver <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const capBits = totalData * 8;
  const term = Math.min(4, capBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (data.length < totalData) {
    data.push(padBytes[pi % 2]);
    pi++;
  }

  // Split into RS blocks & interleave
  const [, ecLen, g1b, g1d, g2b, g2d] = table[ver];
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let i = 0; i < g1b; i++) {
    const blk = data.slice(offset, offset + g1d);
    offset += g1d;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecLen));
  }
  for (let i = 0; i < g2b; i++) {
    const blk = data.slice(offset, offset + g2d);
    offset += g2d;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecLen));
  }

  const out = [];
  const maxD = Math.max(g1d, g2d);
  for (let i = 0; i < maxD; i++) {
    for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]);
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of ecBlocks) out.push(blk[i]);
  }
  return { ver, ecLevel, codewords: out };
}

function buildMatrix(ver, codewords, ecLevel = 'L') {
  const N = ver * 4 + 17;
  const mat = Array.from({ length: N }, () => new Int8Array(N).fill(-1)); // -1 unset, 0 light, 1 dark
  const isFunc = Array.from({ length: N }, () => new Uint8Array(N));

  const setFunc = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= N || c >= N) return;
    mat[r][c] = dark ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || c < 0 || r >= N || c >= N) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onOuterBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onOuterBorder || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = ALIGN_POS[ver];
  for (const r0 of centers) {
    for (const c0 of centers) {
      if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === N - 7) || (r0 === N - 7 && c0 === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r0 + dr, c0 + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, N - 1 - i, false);
    setFunc(N - 1 - i, 8, false);
  }
  setFunc(N - 8, 8, true); // dark module

  // Version info for v >= 7 (18 bits: 6 version bits + 12 BCH(18,6) bits)
  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vbits = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const bit = ((vbits >>> i) & 1) === 1;
      const r = Math.floor(i / 3);
      const c = N - 11 + (i % 3);
      setFunc(r, c, bit);
      setFunc(c, r, bit);
    }
  }

  // Place data bits in upward/downward zigzag columns
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < N; step++) {
      const r = upward ? (N - 1 - step) : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
        }
        mat[r][c] = bit;
        bitIdx++;
      }
    }
    upward = !upward;
  }

  // Evaluate mask patterns 0..7 and pick lowest penalty
  const maskPreds = [
    (r, c) => (r + c) % 2 === 0,
    (r, c) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  const writeFormat = (m, maskId) => {
    // EC Level bits (L = 01, M = 00) + 3-bit maskId
    const ecBits = EC_FMT_BITS[ecLevel] ?? 0b01;
    const data5 = (ecBits << 3) | maskId;
    let rem = data5;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const fmt = ((data5 << 10) | rem) ^ 0x5412;
    const coords1 = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    const coords2 = [
      [N - 1, 8], [N - 2, 8], [N - 3, 8], [N - 4, 8], [N - 5, 8], [N - 6, 8], [N - 7, 8],
      [8, N - 8], [8, N - 7], [8, N - 6], [8, N - 5], [8, N - 4], [8, N - 3], [8, N - 2], [8, N - 1],
    ];
    for (let i = 0; i < 15; i++) {
      const bit = (fmt >>> (14 - i)) & 1;
      const [r1, c1] = coords1[i];
      const [r2, c2] = coords2[i];
      m[r1][c1] = bit;
      m[r2][c2] = bit;
    }
  };

  let bestMat = null;
  let bestScore = Infinity;
  for (let mId = 0; mId < 8; mId++) {
    const cand = mat.map((row) => Int8Array.from(row));
    const pred = maskPreds[mId];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (!isFunc[r][c] && pred(r, c)) cand[r][c] ^= 1;
      }
    }
    writeFormat(cand, mId);

    // Penalty score: runs + 2x2 blocks + dark/light balance
    let score = 0;
    let darkCount = 0;
    for (let r = 0; r < N; r++) {
      let run = 1;
      for (let c = 0; c < N; c++) {
        darkCount += cand[r][c];
        if (c > 0 && cand[r][c] === cand[r][c - 1]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
        if (r < N - 1 && c < N - 1) {
          const v = cand[r][c];
          if (cand[r][c + 1] === v && cand[r + 1][c] === v && cand[r + 1][c + 1] === v) score += 3;
        }
      }
    }
    for (let c = 0; c < N; c++) {
      let run = 1;
      for (let r = 1; r < N; r++) {
        if (cand[r][c] === cand[r - 1][c]) {
          run++;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          run = 1;
        }
      }
    }
    const pct = (darkCount * 100) / (N * N);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    if (score < bestScore) {
      bestScore = score;
      bestMat = cand;
    }
  }
  return bestMat;
}

export function generateQrMatrix(text, { ec = 'auto' } = {}) {
  const bytes = new TextEncoder().encode(String(text));
  const preferredEc = ec === 'L' || ec === 'M' ? ec : (bytes.length <= 120 ? 'M' : 'L');
  const encoded = encodeDataCodewords(bytes, preferredEc) || (preferredEc === 'M' ? encodeDataCodewords(bytes, 'L') : null);
  if (!encoded) return null;
  return buildMatrix(encoded.ver, encoded.codewords, encoded.ecLevel);
}

// Verbatim B-River split-B emblem paths from icon.svg (64x64 viewBox)
const BRIVER_BLUE_D = 'M15.2 15.2C15.2 13.0 17.0 11.2 19.2 11.2H35.4C42.2 11.2 47.4 14.8 48.8 20.5C40.9 22.0 36.2 26.2 32.2 32.8C28.4 39.2 23.6 42.5 15.2 43.0V15.2Z';
const BRIVER_CHALK_D = 'M49.0 24.4C48.4 28.0 46.2 30.6 42.2 32.0C47.3 33.6 50.4 37.6 50.4 42.8C50.4 49.2 44.8 52.8 36.4 52.8H19.2C17.0 52.8 15.2 51.0 15.2 48.8V46.6C24.4 46.0 30.2 42.0 34.4 35.0C38.2 28.6 42.4 25.4 49.0 24.4Z';
const BRIVER_RIVER_D = 'M16.2 46.5C24.8 45.7 30.3 41.7 34.4 34.8C38.1 28.7 42.0 25.5 48.2 24.6';

/** Returns a subtle B-River emblem SVG group positioned at (x, y) with width/height = size */
export function buildSubtleBRiverLogoSvgGroup(x, y, size, { opacity = 0.72 } = {}) {
  const sc = size / 64;
  return `<g transform="translate(${x.toFixed(2)},${y.toFixed(2)}) scale(${sc.toFixed(5)})" opacity="${opacity}" aria-hidden="true">` +
    `<rect width="64" height="64" rx="15" fill="#18202B"/>` +
    `<rect x="1" y="1" width="62" height="62" rx="14" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="2"/>` +
    `<path d="${BRIVER_BLUE_D}" fill="#3B8CE2"/>` +
    `<path d="${BRIVER_CHALK_D}" fill="#EEF3F8"/>` +
    `<path d="${BRIVER_RIVER_D}" fill="none" stroke="#8AD8FA" stroke-opacity="0.65" stroke-width="1.35" stroke-linecap="round"/>` +
    `</g>`;
}

/** Draw the exact same subtle B-River emblem onto a 2D Canvas context */
export function drawSubtleBRiverLogoCanvas(ctx, x, y, size, { opacity = 0.72 } = {}) {
  if (!ctx || typeof Path2D !== 'function') return;
  const sc = size / 64;
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  // Rounded squircle tile (rx=15)
  ctx.beginPath();
  ctx.moveTo(15, 0);
  ctx.arcTo(64, 0, 64, 64, 15);
  ctx.arcTo(64, 64, 0, 64, 15);
  ctx.arcTo(0, 64, 0, 0, 15);
  ctx.arcTo(0, 0, 64, 0, 15);
  ctx.closePath();
  ctx.fillStyle = '#18202B';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const blueGrad = ctx.createLinearGradient(16, 11, 45, 42);
  blueGrad.addColorStop(0, '#56B1FF');
  blueGrad.addColorStop(1, '#1E74D8');
  ctx.fillStyle = blueGrad;
  ctx.fill(new Path2D(BRIVER_BLUE_D));

  const chalkGrad = ctx.createLinearGradient(20, 26, 48, 54);
  chalkGrad.addColorStop(0, '#F5F8FC');
  chalkGrad.addColorStop(1, '#DCE4EE');
  ctx.fillStyle = chalkGrad;
  ctx.fill(new Path2D(BRIVER_CHALK_D));

  ctx.strokeStyle = 'rgba(122, 214, 250, 0.65)';
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D(BRIVER_RIVER_D));
  ctx.restore();
}

export function generateQrSvg(text, {
  size = 210,
  quiet = 4,
  fg = '#0b0e14',
  bg = '#ffffff',
  ariaLabel = 'QR',
  fallbackLabel = 'Use Copy Link',
  brandCorner = false,
} = {}) {
  const mat = generateQrMatrix(text);
  const safeSize = Math.max(64, Math.min(1024, Math.round(Number(size) || 210)));
  const safeQuiet = Math.max(0, Math.min(16, Math.round(Number(quiet) || 4)));
  const hexRe = /^#[0-9A-Fa-f]{6}$/;
  const safeFg = hexRe.test(String(fg || '')) ? String(fg) : '#0b0e14';
  const safeBg = hexRe.test(String(bg || '')) ? String(bg) : '#ffffff';
  const esc = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  if (!mat) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="${safeSize}" height="${safeSize}" role="img" aria-label="${esc(fallbackLabel)}"><rect width="180" height="180" rx="12" fill="${safeBg}"/><text x="90" y="94" text-anchor="middle" font-size="13" fill="${safeFg}" font-family="-apple-system, BlinkMacSystemFont, 'Hiragino Sans', sans-serif">${esc(fallbackLabel)}</text></svg>`;
  }
  const N = mat.length;
  if (brandCorner) {
    // Crisp 1024x1024 layout keeping generous >=4.5-module quiet zone around the QR matrix
    // and tucking a small, subtle B-River emblem cleanly into the bottom-right corner outside the grid.
    const V = 1024;
    const cell = Math.floor(776 / N);
    const qrPx = cell * N;
    const ox = Math.floor((V - qrPx) / 2);
    const oy = Math.floor((V - qrPx) / 2) - 10;
    let d = '';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (mat[r][c] === 1) {
          d += `M${ox + c * cell},${oy + r * cell}h${cell}v${cell}h-${cell}z`;
        }
      }
    }
    const logoSize = 68;
    const logoPad = 34;
    const logoGroup = buildSubtleBRiverLogoSvgGroup(V - logoSize - logoPad, V - logoSize - logoPad, logoSize, { opacity: 0.72 });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${V} ${V}" width="${safeSize}" height="${safeSize}" role="img" aria-label="${esc(ariaLabel)}"><rect width="${V}" height="${V}" fill="${safeBg}"/><path d="${d}" fill="${safeFg}" shape-rendering="crispEdges"/>${logoGroup}</svg>`;
  }
  const full = N + safeQuiet * 2;
  let d = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (mat[r][c] === 1) {
        d += `M${c + safeQuiet},${r + safeQuiet}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" width="${safeSize}" height="${safeSize}" shape-rendering="crispEdges" role="img" aria-label="${esc(ariaLabel)}"><rect width="${full}" height="${full}" fill="${safeBg}"/><path d="${d}" fill="${safeFg}"/></svg>`;
}

/** Render a razor-sharp high-res QR Code PNG Blob directly on 2D Canvas with subtle bottom-right B-River emblem */
export async function renderQrPngBlob(text, {
  size = 1024,
  fg = '#0b0e14',
  bg = '#ffffff',
  brandCorner = true,
  fallbackLabel = 'Use Copy Link',
} = {}) {
  const S = Math.max(256, Math.min(2048, Math.round(Number(size) || 1024)));
  const hexRe = /^#[0-9A-Fa-f]{6}$/;
  const safeFg = hexRe.test(String(fg || '')) ? String(fg) : '#0b0e14';
  const safeBg = hexRe.test(String(bg || '')) ? String(bg) : '#ffffff';

  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = safeBg;
  ctx.fillRect(0, 0, S, S);

  const mat = generateQrMatrix(text);
  if (!mat) {
    ctx.fillStyle = safeFg;
    ctx.font = `600 ${Math.round(S * 0.045)}px -apple-system, BlinkMacSystemFont, "Hiragino Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(fallbackLabel || 'Use Copy Link'), S / 2, S / 2);
  } else {
    const N = mat.length;
    const targetSpan = Math.round(S * (brandCorner ? 0.758 : 0.80));
    const cell = Math.max(1, Math.floor(targetSpan / N));
    const qrPx = cell * N;
    const ox = Math.floor((S - qrPx) / 2);
    const oy = Math.floor((S - qrPx) / 2) - (brandCorner ? Math.round(S * 0.01) : 0);

    ctx.fillStyle = safeFg;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (mat[r][c] === 1) {
          ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
        }
      }
    }

    if (brandCorner) {
      const logoSize = Math.round(S * 0.0664); // 68px on 1024px canvas
      const logoPad = Math.round(S * 0.0332);  // 34px corner inset, strictly outside QR quiet zone
      drawSubtleBRiverLogoCanvas(ctx, S - logoSize - logoPad, S - logoSize - logoPad, logoSize, { opacity: 0.72 });
    }
  }

  return await new Promise((resolve) => {
    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      resolve(blob);
    }, 'image/png');
  });
}
