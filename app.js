import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';

const ROLES = [
  { id: 'cycle', label: 'Cycle', short: '↻', color: '#94a3b8' },
  { id: 'start', label: 'Start', short: 'S', color: '#22c55e' },
  { id: 'hand',  label: 'Hand',  short: 'H', color: '#38bdf8' },
  { id: 'foot',  label: 'Foot',  short: 'F', color: '#facc15' },
  { id: 'zone',  label: 'Zone',  short: 'Z', color: '#e879f9' },
  { id: 'top',   label: 'Top',   short: 'T', color: '#f43f5e' },
  { id: 'erase', label: 'Erase', short: '×', color: '#cbd5e1' },
  { id: 'hide',  label: 'Hide FP', short: '⊘', color: '#fb923c' },
];
const CYCLE_ORDER = ['start', 'hand', 'foot', 'zone', 'top', null];
const ROLE_MAP = Object.fromEntries(ROLES.map((r) => [r.id, r]));

// Compact codes for serverless URL hash route sharing (#r=...)
const PANEL_CODES = {
  wall_A: 'A', wall_B: 'B', wall_C_left: 'Cl', wall_C: 'C',
  wall_D_left: 'Dl', wall_D_upper: 'Du', wall_D_lower: 'Dd',
  wall_D_right: 'Dr', wall_E: 'E', wall_F: 'F',
};
const CODE_TO_PANEL = Object.fromEntries(Object.entries(PANEL_CODES).map(([k, v]) => [v, k]));
const ROLE_CODES = { start: 's', hand: 'h', foot: 'f', zone: 'z', top: 't' };
const CODE_TO_ROLE = Object.fromEntries(Object.entries(ROLE_CODES).map(([k, v]) => [v, k]));

// Calibrated 3D vanishing-point + T-nut metric blueprint (meters):
//   A (0°, X=0) ⟂ B (30°, X=0..3.45) ⟂ C-Left (90° cheek, X=3.45)
//   ⟂ C (41.5°, X=3.45..7.10) ⟂ D-Left (90° cheek, X=7.10)
//   ⟂ D (54° lower prow / 20° upper headwall, X=7.10..10.75) ⟂ D-Right (90° wing, X=10.75)
//   ⟂ E (22°, X=10.75..14.30) ⟂ F (0°, X=14.30), Room depth Z = 5.20m
const CAM_PRESETS = {
  overview:     { label: 'Overview', pos: [7.15, 4.55, 16.2], target: [7.15, 1.95, 2.2] },
  profile_af:   { label: 'Side Profile (A→F)', pos: [1.1, 1.75, 4.15], target: [9.2, 2.25, 2.1] },
  wall_A:       { label: 'Wall A · 0° Vert', pos: [6.0, 2.0, 2.6], target: [0.0, 1.95, 2.6] },
  wall_B:       { label: 'Wall B · 30° OH', pos: [1.72, 1.9, 6.0], target: [1.72, 1.95, 0.9] },
  wall_C_left:  { label: 'B→C · 90° Cheek', pos: [0.8, 2.25, 4.6], target: [3.45, 2.35, 1.65] },
  wall_C:       { label: 'Wall C · 41.5° OH', pos: [5.28, 2.05, 7.0], target: [5.28, 2.15, 1.45] },
  wall_D_left:  { label: 'D-Left · 90° Cheek', pos: [4.0, 2.35, 4.9], target: [7.1, 2.45, 2.15] },
  wall_D:       { label: 'Wall D · 54° / 20° Prow', pos: [8.92, 2.1, 8.2], target: [8.92, 2.15, 2.1] },
  wall_D_right: { label: 'D-Right · 90° Wing', pos: [13.9, 2.35, 4.8], target: [10.75, 2.35, 1.85] },
  wall_E:       { label: 'Wall E · 22° OH', pos: [12.52, 1.95, 5.8], target: [12.52, 1.95, 0.65] },
  wall_F:       { label: 'Wall F · 0° Vert', pos: [8.3, 1.95, 2.6], target: [14.3, 1.95, 2.6] },
};

const STORAGE_KEY = 'open_climb_gym3d_routes_v5';
const HIDDEN_KEY = 'open_climb_gym3d_hidden_v5';
const ASSET_VER = 'v5';

const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
const isDesktopLayout = () => window.matchMedia('(min-width: 960px)').matches;

const state = {
  data: null,
  viewMode: '3d', // '3d' | 'flat'
  settingMode: false,
  lockCamera: false,
  minimapVisibleMobile: false,
  flatZoom: 1.0,
  brush: 'cycle',
  gradeFilter: 'all',
  showOutlines: false,
  spotlight: true,
  showSeams: true,
  showShell: true,
  selected: {},    // { holdId: role }
  undoStack: [],
  hiddenHolds: new Set(),
  activeRouteId: null,
  routes: [],
  focusedKey: 'overview',
};

let renderer, scene, camera, controls;
const panelRuntime = {}; // panelId -> { img, canvas, ctx, tex, mesh, holds, meta }
let seamGroup = null;
let shellGroup = null;
let camTween = null;
let toastTimer = null;

// ============================================================================
// STATUS & HAPTIC HELPERS
// ============================================================================
function announce(msg) {
  const el = document.getElementById('live-status');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

function showToast(msg, duration = 1800) {
  const el = document.getElementById('toast-pill');
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.classList.add('is-visible');
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), duration);
}

function haptic(ms = 12) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch (_) {}
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ============================================================================
// 3D GEOMETRY & SCENE CONSTRUCTION
// ============================================================================
function uvFromNorm(nx, ny) {
  return [nx, 1.0 - ny];
}

function buildPolygonGeometry(verts3D, uvsNorm) {
  const positions = [];
  const uvs = [];
  for (let i = 1; i < verts3D.length - 1; i++) {
    for (const idx of [0, i, i + 1]) {
      positions.push(...verts3D[idx]);
      uvs.push(...uvFromNorm(uvsNorm[idx][0], uvsNorm[idx][1]));
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

function buildBentQuadGeometry(topL, topR, midL, midR, botL, botR, yMidNorm) {
  const positions = [];
  const uvs = [];
  function pushTri(a, b, c, ua, ub, uc) {
    positions.push(...a, ...b, ...c);
    uvs.push(...uvFromNorm(ua[0], ua[1]), ...uvFromNorm(ub[0], ub[1]), ...uvFromNorm(uc[0], uc[1]));
  }
  pushTri(topL, midL, midR, [0, 0], [0, yMidNorm], [1, yMidNorm]);
  pushTri(topL, midR, topR, [0, 0], [1, yMidNorm], [1, 0]);
  pushTri(midL, botL, botR, [0, yMidNorm], [0, 1], [1, 1]);
  pushTri(midL, botR, midR, [0, yMidNorm], [1, 1], [1, yMidNorm]);

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

function buildAllPanelGeometries(panelsData) {
  const geoms = {};
  const Z_FRONT = 5.20;
  const XB0 = 0.00, XB1 = 3.45, XC1 = 7.10, XD1 = 10.75, XE1 = 14.30;
  const zTopB = 1.928, zTopC = 3.097, zLipD = 2.918, zTopD = 3.482, zTopE = 1.321;

  geoms.wall_A = buildPolygonGeometry(
    [
      [XB0, 3.92, Z_FRONT],
      [XB0, 3.92, zTopB],
      [XB0, 0.58, 0.00],
      [XB0, 0.00, 0.00],
      [XB0, 0.00, Z_FRONT],
    ],
    panelsData.wall_A.valid_poly_norm
  );

  geoms.campus = buildPolygonGeometry(
    [
      [1.55, 3.92, Z_FRONT],
      [XB0,  3.92, Z_FRONT],
      [XB0,  0.00, Z_FRONT],
      [1.55, 0.00, Z_FRONT],
    ],
    [[0, 0], [1, 0], [1, 1], [0, 1]]
  );

  geoms.wall_B = buildBentQuadGeometry(
    [XB0, 3.92, zTopB], [XB1, 3.92, zTopB],
    [XB0, 0.58, 0.00],  [XB1, 0.58, 0.00],
    [XB0, 0.00, 0.00],  [XB1, 0.00, 0.00],
    0.83
  );

  if (panelsData.wall_C_left) {
    geoms.wall_C_left = buildPolygonGeometry(
      [
        [XB1, 0.58, 0.00],
        [XB1, 3.92, zTopB],
        [XB1, 4.05, zTopC],
        [XB1, 0.55, 0.00],
      ],
      panelsData.wall_C_left.valid_poly_norm
    );
  }

  geoms.wall_C = buildBentQuadGeometry(
    [XB1, 4.05, zTopC], [XC1, 4.05, zTopC],
    [XB1, 0.55, 0.00],  [XC1, 0.55, 0.00],
    [XB1, 0.00, 0.00],  [XC1, 0.00, 0.00],
    0.86
  );

  geoms.wall_D_left = buildPolygonGeometry(
    [
      [XC1, 0.55, 0.00],
      [XC1, 4.05, zTopC],
      [XC1, 4.15, zTopD],
      [XC1, 2.60, zLipD],
      [XC1, 0.48, 0.00],
    ],
    panelsData.wall_D_left.valid_poly_norm
  );

  geoms.wall_D_upper = buildPolygonGeometry(
    [
      [XC1, 4.15, zTopD],
      [XD1, 4.15, zTopD],
      [XD1, 2.60, zLipD],
      [XC1, 2.60, zLipD],
    ],
    [[0, 0], [1, 0], [1, 1], [0, 1]]
  );

  const dCrease = panelsData.wall_D_lower.kick_crease_y_norm || 0.8065;
  geoms.wall_D_lower = buildBentQuadGeometry(
    [XC1, 2.60, zLipD], [XD1, 2.60, zLipD],
    [XC1, 0.48, 0.00],  [XD1, 0.48, 0.00],
    [XC1, 0.00, 0.00],  [XD1, 0.00, 0.00],
    dCrease
  );

  geoms.wall_D_right = buildPolygonGeometry(
    [
      [XD1, 4.15, zTopD],
      [XD1, 3.85, zTopE],
      [XD1, 0.58, 0.00],
      [XD1, 0.48, 0.00],
      [XD1, 2.60, zLipD],
    ],
    panelsData.wall_D_right.valid_poly_norm
  );

  geoms.wall_E = buildBentQuadGeometry(
    [XD1, 3.85, zTopE], [XE1, 3.85, zTopE],
    [XD1, 0.58, 0.00],  [XE1, 0.58, 0.00],
    [XD1, 0.00, 0.00],  [XE1, 0.00, 0.00],
    0.84
  );

  geoms.wall_F = buildPolygonGeometry(
    [
      [XE1, 3.85, zTopE],
      [XE1, 3.85, Z_FRONT],
      [XE1, 0.00, Z_FRONT],
      [XE1, 0.00, 0.00],
      [XE1, 0.58, 0.00],
    ],
    panelsData.wall_F.valid_poly_norm
  );

  return geoms;
}

function buildArchitecturalShell() {
  const group = new THREE.Group();
  const backMat = new THREE.MeshBasicMaterial({ color: 0x131822, side: THREE.DoubleSide });
  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 4.6), backMat);
  backPlane.position.set(7.15, 2.3, -0.06);
  group.add(backPlane);

  const capMat = new THREE.MeshBasicMaterial({ color: 0x171d28, side: THREE.DoubleSide });
  function addQuad(a, b, c, d, mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    group.add(new THREE.Mesh(g, mat));
  }
  addQuad([0.00, 3.92, 0], [3.45, 3.92, 0], [3.45, 3.92, 1.928], [0.00, 3.92, 1.928], capMat);
  addQuad([3.45, 4.05, 0], [7.10, 4.05, 0], [7.10, 4.05, 3.097], [3.45, 4.05, 3.097], capMat);
  addQuad([7.10, 4.15, 0], [10.75, 4.15, 0], [10.75, 4.15, 3.482], [7.10, 4.15, 3.482], capMat);
  addQuad([10.75, 3.85, 0], [14.30, 3.85, 0], [14.30, 3.85, 1.321], [10.75, 3.85, 1.321], capMat);

  const beamMat = new THREE.MeshBasicMaterial({ color: 0x222938 });
  for (let x = 0.0; x <= 14.31; x += 2.86) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 5.8), beamMat);
    beam.position.set(x, 4.82, 2.65);
    group.add(beam);
  }
  for (const z of [0.25, 2.65, 5.15]) {
    const purlin = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.07, 0.08), beamMat);
    purlin.position.set(7.15, 4.90, z);
    group.add(purlin);
  }
  return group;
}

function buildSeamLines() {
  const edges = [
    [[0.00, 0, 0], [0.00, 0.58, 0], [0.00, 3.92, 1.928]],
    [[3.45, 0, 0], [3.45, 0.58, 0], [3.45, 3.92, 1.928], [3.45, 4.05, 3.097], [3.45, 0.55, 0]],
    [[7.10, 0, 0], [7.10, 0.55, 0], [7.10, 4.05, 3.097], [7.10, 4.15, 3.482], [7.10, 2.60, 2.918], [7.10, 0.48, 0]],
    [[7.10, 2.60, 2.918], [10.75, 2.60, 2.918]],
    [[10.75, 4.15, 3.482], [10.75, 2.60, 2.918], [10.75, 0.48, 0]],
    [[10.75, 0, 0], [10.75, 0.58, 0], [10.75, 3.85, 1.321], [10.75, 4.15, 3.482]],
    [[14.30, 0, 0], [14.30, 0.58, 0], [14.30, 3.85, 1.321]],
  ];
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x9bd1ff, transparent: true, opacity: 0.34 });
  for (const chain of edges) {
    const geom = new THREE.BufferGeometry().setFromPoints(chain.map((p) => new THREE.Vector3(...p)));
    group.add(new THREE.Line(geom, mat));
  }
  return group;
}

function buildFloorMat() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#2a4f43';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(195, 212, 224, 0.14)';
  ctx.fillRect(0, H * 0.78, W, H * 0.22);

  ctx.strokeStyle = 'rgba(15, 32, 26, 0.55)';
  ctx.lineWidth = 2;
  for (let x = 128; x < W; x += 128) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, H * 0.50); ctx.lineTo(W, H * 0.50); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, H * 0.78); ctx.lineTo(W, H * 0.78); ctx.stroke();

  const mapX = (mx) => (mx / 14.7) * W;
  const mapZ = (mz) => (mz / 6.0) * H;

  const backGrad = ctx.createLinearGradient(0, 0, 0, mapZ(2.2));
  backGrad.addColorStop(0, 'rgba(5, 10, 9, 0.65)');
  backGrad.addColorStop(0.35, 'rgba(5, 10, 9, 0.26)');
  backGrad.addColorStop(1, 'rgba(5, 10, 9, 0)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, 0, W, mapZ(2.2));

  const prowGrad = ctx.createRadialGradient(mapX(7.8), mapZ(1.4), 22, mapX(7.8), mapZ(1.7), mapX(3.9));
  prowGrad.addColorStop(0, 'rgba(4, 9, 8, 0.48)');
  prowGrad.addColorStop(1, 'rgba(4, 9, 8, 0)');
  ctx.fillStyle = prowGrad;
  ctx.fillRect(mapX(3.3), 0, mapX(8.0), mapZ(3.8));

  const leftGrad = ctx.createLinearGradient(0, 0, 48, 0);
  leftGrad.addColorStop(0, 'rgba(5, 10, 9, 0.55)');
  leftGrad.addColorStop(1, 'rgba(5, 10, 9, 0)');
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, 48, H);

  const rightGrad = ctx.createLinearGradient(W, 0, W - 48, 0);
  rightGrad.addColorStop(0, 'rgba(5, 10, 9, 0.55)');
  rightGrad.addColorStop(1, 'rgba(5, 10, 9, 0)');
  ctx.fillStyle = rightGrad;
  ctx.fillRect(W - 48, 0, 48, H);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14.7, 6.0),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(7.15, -0.004, 3.00);
  return mesh;
}

// ============================================================================
// TEXTURE PAINTING & HOLD HIT TESTING
// ============================================================================
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = src;
  });
}

function redrawPanelCanvas(pid) {
  const rt = panelRuntime[pid];
  if (!rt || !rt.img) return;
  const { canvas, ctx, img, holds, tex } = rt;
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(img, 0, 0, W, H);

  const selectedIds = Object.keys(state.selected);
  const useSpot = state.spotlight && selectedIds.length > 0;

  if (useSpot) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 10, 16, 0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  if (state.showOutlines && holds.length > 0) {
    ctx.save();
    for (const h of holds) {
      if (state.hiddenHolds.has(h.id) || state.selected[h.id]) continue;
      const pts = h.polygon_norm;
      if (!pts || pts.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
      ctx.closePath();
      ctx.strokeStyle = h.kind === 'volume' ? 'rgba(251,191,36,0.78)' : 'rgba(74,222,128,0.68)';
      ctx.lineWidth = h.kind === 'volume' ? Math.max(3, W * 0.0025) : Math.max(2, W * 0.0014);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const h of holds) {
    if (state.hiddenHolds.has(h.id)) continue;
    const role = state.selected[h.id];
    if (!role) continue;
    const pts = h.polygon_norm;
    if (!pts || pts.length < 3) continue;
    const roleInfo = ROLE_MAP[role];

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
    ctx.closePath();

    if (useSpot) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(img, 0, 0, W, H);
      ctx.restore();
    }

    ctx.fillStyle = roleInfo.color + '29';
    ctx.fill();
    ctx.strokeStyle = roleInfo.color;
    ctx.lineWidth = Math.max(4, W * 0.0046);
    ctx.lineJoin = 'round';
    ctx.stroke();

    const cx = h.centroid[0] * W;
    const cy = h.centroid[1] * H;
    const fs = Math.max(22, Math.round(W * 0.025));
    ctx.font = `900 ${fs}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, fs * 0.22);
    ctx.strokeStyle = '#000000';
    ctx.strokeText(roleInfo.short, cx, cy);
    ctx.fillStyle = roleInfo.color;
    ctx.fillText(roleInfo.short, cx, cy);
    ctx.restore();
  }

  tex.needsUpdate = true;
}

function redrawAllPanels() {
  for (const pid of Object.keys(panelRuntime)) redrawPanelCanvas(pid);
  if (state.viewMode === 'flat') renderFlatStrip();
  updateMinimapHighlight();
  renderActiveRouteSummary();
}

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function findHoldAtNorm(pid, nx, ny, pointerType = 'mouse') {
  const rt = panelRuntime[pid];
  if (!rt || !rt.holds.length) return null;
  for (let i = rt.holds.length - 1; i >= 0; i--) {
    const h = rt.holds[i];
    if (state.hiddenHolds.has(h.id)) continue;
    if (pointInPoly(nx, ny, h.polygon_norm)) return h;
  }
  let best = null;
  let bestD = pointerType === 'touch' ? 0.025 : 0.016;
  for (let i = rt.holds.length - 1; i >= 0; i--) {
    const h = rt.holds[i];
    if (state.hiddenHolds.has(h.id)) continue;
    const d = Math.hypot(h.centroid[0] - nx, h.centroid[1] - ny);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
}

// ============================================================================
// HOLD PAINTING, UNDO STACK & PERSISTENCE
// ============================================================================
function saveHidden() {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...state.hiddenHolds])); } catch (_) {}
}

function loadHidden() {
  try {
    const raw = localStorage.getItem(HIDDEN_KEY);
    if (raw) state.hiddenHolds = new Set(JSON.parse(raw));
  } catch (_) {}
}

function pushUndo() {
  state.undoStack.push({ ...state.selected });
  if (state.undoStack.length > 40) state.undoStack.shift();
  syncUndoBtn();
}

function undoLastEdit() {
  if (!state.undoStack.length) return;
  state.selected = state.undoStack.pop();
  haptic(10);
  syncUndoBtn();
  redrawAllPanels();
  showToast('Undid last hold');
  announce('Undid last hold change');
}

function syncUndoBtn() {
  const btn = document.getElementById('undo-btn');
  if (!btn) return;
  btn.disabled = state.undoStack.length === 0;
  btn.style.opacity = state.undoStack.length === 0 ? '0.42' : '1';
}

function applyHoldTap(hold) {
  if (!hold) return;
  if (!state.settingMode) {
    showToast('Tap "Set Route" below to edit holds');
    return;
  }

  haptic(14);
  if (state.brush === 'hide') {
    state.hiddenHolds.add(hold.id);
    delete state.selected[hold.id];
    saveHidden();
    redrawAllPanels();
    showToast('Hidden false positive');
    announce(`Hidden false positive ${hold.id}`);
    return;
  }

  pushUndo();
  if (state.brush === 'erase') {
    delete state.selected[hold.id];
  } else if (state.brush === 'cycle') {
    const cur = state.selected[hold.id] || null;
    const next = CYCLE_ORDER[(CYCLE_ORDER.indexOf(cur) + 1) % CYCLE_ORDER.length];
    if (next) state.selected[hold.id] = next;
    else delete state.selected[hold.id];
  } else {
    if (state.selected[hold.id] === state.brush) delete state.selected[hold.id];
    else state.selected[hold.id] = state.brush;
  }

  redrawAllPanels();
  const r = state.selected[hold.id];
  const label = r ? `${ROLE_MAP[r].label} hold` : 'Cleared hold';
  showToast(label, 950);
  announce(`Hold ${hold.id} ${r ? 'set to ' + r : 'cleared'}`);
}

// ============================================================================
// CAMERA FLIGHT, BOUNDS CLAMPING & MOBILE TOUCH CONTROLS
// ============================================================================
function clampCameraToGym() {
  if (!controls || !camera) return;
  controls.target.x = Math.max(0.2, Math.min(14.1, controls.target.x));
  controls.target.y = Math.max(0.45, Math.min(3.85, controls.target.y));
  controls.target.z = Math.max(0.15, Math.min(4.75, controls.target.z));
  if (camera.position.y < 0.45) camera.position.y = 0.45;
  if (camera.position.z < 0.35 && camera.position.x > 0.2 && camera.position.x < 14.1) {
    camera.position.z = 0.35;
  }
}

function flyCameraTo(presetKey) {
  if (presetKey === 'profile_af' && state.viewMode === 'flat') setViewMode('3d');
  const p = CAM_PRESETS[presetKey] || CAM_PRESETS.overview;
  state.focusedKey = presetKey;
  const tag = document.getElementById('focused-wall-tag');
  if (tag) tag.textContent = p.label;

  // On narrow portrait phones pull camera slightly back so full wall fits comfortably
  const aspect = camera ? camera.aspect : 1.5;
  const portraitScale = aspect < 0.78 ? 1.24 : 1.0;
  const targetVec = new THREE.Vector3(...p.target);
  const posVec = new THREE.Vector3(...p.pos);
  if (portraitScale > 1 && presetKey !== 'profile_af') {
    posVec.sub(targetVec).multiplyScalar(portraitScale).add(targetVec);
  }

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    camera.position.copy(posVec);
    controls.target.copy(targetVec);
    controls.update();
    camTween = null;
  } else {
    camTween = {
      startTime: performance.now(),
      duration: 580,
      startPos: camera.position.clone(),
      endPos: posVec,
      startTgt: controls.target.clone(),
      endTgt: targetVec,
    };
  }
  updateWallJumpHighlight();
  updateMinimapHighlight();
  if (state.viewMode === 'flat') scrollToFlatWall(presetKey);
}

function flyToPoint(hit) {
  if (!hit || !hit.face) return;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
  // Ensure normal faces toward current camera
  const toCam = camera.position.clone().sub(hit.point);
  if (normal.dot(toCam) < 0) normal.negate();

  const endTgt = hit.point.clone();
  const dist = isCoarsePointer() ? 3.2 : 2.8;
  const endPos = hit.point.clone().addScaledVector(normal, dist);
  endPos.y = Math.max(0.9, endPos.y);

  camTween = {
    startTime: performance.now(),
    duration: 460,
    startPos: camera.position.clone(),
    endPos,
    startTgt: controls.target.clone(),
    endTgt,
  };
}

function scrollToFlatWall(presetKey) {
  const targetId = presetKey === 'wall_D' ? 'col_wall_D' : `col_${presetKey}`;
  const el = document.getElementById(targetId);
  if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

function initThree() {
  const host = document.getElementById('gl-host');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e14);
  scene.fog = new THREE.Fog(0x0b0e14, 22, 46);

  camera = new THREE.PerspectiveCamera(48, Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight), 0.1, 85);
  camera.position.set(...CAM_PRESETS.overview.pos);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = isCoarsePointer() ? 0.65 : 0.85;
  controls.panSpeed = 0.85;
  controls.zoomSpeed = 1.15;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.target.set(...CAM_PRESETS.overview.target);
  controls.maxPolarAngle = Math.PI * 0.51;
  controls.minPolarAngle = Math.PI * 0.14;
  controls.minDistance = 1.5;
  controls.maxDistance = 26;
  controls.update();

  scene.add(buildFloorMat());
  shellGroup = buildArchitecturalShell();
  scene.add(shellGroup);
  seamGroup = buildSeamLines();
  scene.add(seamGroup);

  // Multi-touch safe pointer disambiguation (Tap to paint, Double-tap to zoom, Drag/Pinch to orbit)
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const activePointers = new Map();
  let gestureWasMulti = false;
  let downInfo = null;
  let lastTap = { time: 0, x: 0, y: 0 };

  function raycastAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const clickableMeshes = Object.values(panelRuntime)
      .filter((rt) => rt.holds.length > 0 && rt.mesh)
      .map((rt) => rt.mesh);
    return raycaster.intersectObjects(clickableMeshes, false);
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    camTween = null;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size > 1) {
      gestureWasMulti = true;
      downInfo = null;
      return;
    }
    gestureWasMulti = false;
    downInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType };
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    activePointers.delete(e.pointerId);
    if (gestureWasMulti) {
      if (activePointers.size === 0) gestureWasMulti = false;
      return;
    }
    if (!downInfo || downInfo.id !== e.pointerId) return;

    const dt = performance.now() - downInfo.t;
    const dist = Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y);
    const maxMove = downInfo.type === 'touch' ? 11 : 6;
    const pType = downInfo.type;
    downInfo = null;

    if (dist > maxMove || dt > 380) return;

    const hits = raycastAt(e.clientX, e.clientY);
    if (!hits.length || !hits[0].uv) return;

    // Double-tap in Browse mode smoothly zooms straight onto that wall point!
    const now = performance.now();
    if (!state.settingMode && now - lastTap.time < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 32) {
      lastTap = { time: 0, x: 0, y: 0 };
      flyToPoint(hits[0]);
      haptic(10);
      return;
    }
    lastTap = { time: now, x: e.clientX, y: e.clientY };

    const pid = hits[0].object.userData.panelId;
    const hold = findHoldAtNorm(pid, hits[0].uv.x, 1.0 - hits[0].uv.y, pType);
    if (hold) applyHoldTap(hold);
  });

  renderer.domElement.addEventListener('pointercancel', (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) gestureWasMulti = false;
    downInfo = null;
  });

  const ro = new ResizeObserver(() => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  ro.observe(host);

  function tick(now) {
    requestAnimationFrame(tick);
    if (camTween) {
      const t = Math.min(1, (now - camTween.startTime) / camTween.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
      controls.target.lerpVectors(camTween.startTgt, camTween.endTgt, ease);
      if (t >= 1) camTween = null;
    }
    controls.update();
    clampCameraToGym();
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);
}

async function loadGymInto3D(data) {
  const geoms = buildAllPanelGeometries(data.panels);
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const entries = Object.entries(data.panels).filter(([pid]) => Boolean(geoms[pid]));
  let loaded = 0;

  const statusEl = document.getElementById('loader-status');
  const fillEl = document.getElementById('loader-fill');

  await Promise.all(
    entries.map(async ([pid, pmeta]) => {
      const img = await loadImage('./' + pmeta.texture + '?' + ASSET_VER);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);

      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = maxAniso;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.generateMipmaps = true;

      const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geoms[pid], mat);
      mesh.userData.panelId = pid;
      scene.add(mesh);

      panelRuntime[pid] = { img, canvas, ctx, tex, mesh, holds: pmeta.holds || [], meta: pmeta };
      loaded++;
      if (statusEl) statusEl.textContent = `Loading 3D wall textures… ${loaded}/${entries.length}`;
      if (fillEl) fillEl.style.width = `${Math.round((loaded / entries.length) * 100)}%`;
    })
  );

  const overlay = document.getElementById('loader-overlay');
  if (overlay) {
    overlay.classList.add('is-done');
    setTimeout(() => { overlay.hidden = true; }, 320);
  }
}

// ============================================================================
// UNFOLDED 2D STRIP + MOBILE PINCH-TO-ZOOM
// ============================================================================
function createFlatSvgCard(pid, targetHeightPx) {
  const rt = panelRuntime[pid];
  const pmeta = rt.meta;
  const W = pmeta.width;
  const H = pmeta.height;
  const displayW = Math.round((W / H) * targetHeightPx);
  const ns = 'http://www.w3.org/2000/svg';

  const card = document.createElement('div');
  card.className = 'flat-panel-card';

  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'flat-svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.width = `${displayW}px`;
  svg.style.height = `${targetHeightPx}px`;

  const selectedIds = Object.keys(state.selected);
  const useSpot = state.spotlight && selectedIds.length > 0;
  const maskId = `spot_${pid}`;
  const filtId = `dim_${pid}`;

  const defs = document.createElementNS(ns, 'defs');
  defs.innerHTML = `
    <filter id="${filtId}">
      <feColorMatrix type="saturate" values="0.35"/>
      <feComponentTransfer>
        <feFuncR type="linear" slope="0.38"/>
        <feFuncG type="linear" slope="0.38"/>
        <feFuncB type="linear" slope="0.38"/>
      </feComponentTransfer>
    </filter>
    <mask id="${maskId}">
      <rect x="0" y="0" width="${W}" height="${H}" fill="${useSpot ? 'black' : 'white'}"/>
    </mask>
  `;
  svg.appendChild(defs);
  const maskEl = defs.querySelector(`#${maskId}`);

  const imDim = document.createElementNS(ns, 'image');
  imDim.setAttribute('href', './' + pmeta.texture + '?' + ASSET_VER);
  imDim.setAttribute('width', W);
  imDim.setAttribute('height', H);
  imDim.setAttribute('filter', `url(#${filtId})`);
  svg.appendChild(imDim);

  const imBright = document.createElementNS(ns, 'image');
  imBright.setAttribute('href', './' + pmeta.texture + '?' + ASSET_VER);
  imBright.setAttribute('width', W);
  imBright.setAttribute('height', H);
  imBright.setAttribute('mask', `url(#${maskId})`);
  svg.appendChild(imBright);

  const holdsG = document.createElementNS(ns, 'g');
  const tagsG = document.createElementNS(ns, 'g');

  for (const h of rt.holds) {
    if (state.hiddenHolds.has(h.id)) continue;
    const role = state.selected[h.id];
    const ptsStr = h.polygon_norm.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(' ');
    if (role && useSpot) {
      const mp = document.createElementNS(ns, 'polygon');
      mp.setAttribute('points', ptsStr);
      mp.setAttribute('fill', 'white');
      maskEl.appendChild(mp);
    }

    const poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', ptsStr);
    poly.setAttribute('class', 'flat-poly');
    if (role) {
      const col = ROLE_MAP[role].color;
      poly.setAttribute('fill', col);
      poly.setAttribute('fill-opacity', '0.18');
      poly.setAttribute('stroke', col);
      poly.setAttribute('stroke-width', '4');
    } else if (state.showOutlines) {
      const isV = h.kind === 'volume';
      poly.setAttribute('fill', isV ? '#fbbf24' : '#4ade80');
      poly.setAttribute('fill-opacity', '0.07');
      poly.setAttribute('stroke', isV ? '#fbbf24' : '#4ade80');
      poly.setAttribute('stroke-width', isV ? '2.2' : '1.3');
    } else {
      poly.setAttribute('fill', '#ffffff');
      poly.setAttribute('fill-opacity', '0.001');
      poly.setAttribute('stroke', 'none');
    }
    poly.addEventListener('click', (e) => {
      e.stopPropagation();
      applyHoldTap(h);
    });
    holdsG.appendChild(poly);

    if (role) {
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', (h.centroid[0] * W).toFixed(1));
      txt.setAttribute('y', (h.centroid[1] * H).toFixed(1));
      txt.setAttribute('fill', ROLE_MAP[role].color);
      txt.setAttribute('font-size', Math.max(22, Math.round(W * 0.026)));
      txt.setAttribute('class', 'flat-tag');
      txt.textContent = ROLE_MAP[role].short;
      tagsG.appendChild(txt);
    }
  }

  svg.appendChild(holdsG);
  svg.appendChild(tagsG);
  card.appendChild(svg);
  return card;
}

function renderFlatStrip() {
  const host = document.getElementById('flat-host');
  const prevScrollX = host.scrollLeft;
  const prevScrollY = host.scrollTop;
  host.innerHTML = '';
  const baseH = Math.max(380, host.clientHeight - 230);
  const wallH = Math.round(baseH * state.flatZoom);
  document.getElementById('flat-zoom-reset').textContent = `${Math.round(state.flatZoom * 100)}%`;

  const columns = [
    { id: 'col_wall_A',       label: 'Wall A · 0° Vert',         panels: [['wall_A', wallH]] },
    { id: 'col_wall_B',       label: 'Wall B · 30° OH',          panels: [['wall_B', wallH]] },
    { id: 'col_wall_C_left',  label: 'B→C · 90° Cheek',          panels: [['wall_C_left', wallH]] },
    { id: 'col_wall_C',       label: 'Wall C · 41.5° OH',        panels: [['wall_C', wallH]] },
    { id: 'col_wall_D_left',  label: 'D-Left · 90° Cheek',       panels: [['wall_D_left', wallH]] },
    {
      id: 'col_wall_D',
      label: 'Wall D · 20° / 54° Prow',
      panels: [
        ['wall_D_upper', Math.round(wallH * 0.37)],
        ['wall_D_lower', Math.round(wallH * 0.61)],
      ],
    },
    { id: 'col_wall_D_right', label: 'D-Right · 90° Wing',       panels: [['wall_D_right', wallH]] },
    { id: 'col_wall_E',       label: 'Wall E · 22° OH',          panels: [['wall_E', wallH]] },
    { id: 'col_wall_F',       label: 'Wall F · 0° Vert',         panels: [['wall_F', wallH]] },
  ];

  for (const col of columns) {
    const colEl = document.createElement('div');
    colEl.className = 'flat-col';
    colEl.id = col.id;
    const lbl = document.createElement('span');
    lbl.className = 'flat-panel-label';
    lbl.textContent = col.label;
    colEl.appendChild(lbl);
    for (const [pid, hPx] of col.panels) {
      if (panelRuntime[pid]) colEl.appendChild(createFlatSvgCard(pid, hPx));
    }
    host.appendChild(colEl);
  }
  host.scrollLeft = prevScrollX;
  host.scrollTop = prevScrollY;
}

function initFlatPinchZoom() {
  const host = document.getElementById('flat-host');
  let pinchStartDist = 0;
  let pinchStartZoom = 1.0;

  host.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      pinchStartDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      pinchStartZoom = state.flatZoom;
    }
  }, { passive: true });

  host.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinchStartDist > 10) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      const nextZoom = Math.max(0.65, Math.min(2.6, pinchStartZoom * (dist / pinchStartDist)));
      if (Math.abs(nextZoom - state.flatZoom) > 0.06) {
        state.flatZoom = nextZoom;
        renderFlatStrip();
      }
    }
  }, { passive: true });
}

// ============================================================================
// MINIMAP & WALL JUMP STRIP
// ============================================================================
const MINI_SEGS = [
  { key: 'wall_A',       label: 'A',  pts: [[22, 98], [22, 48]],   color: '#6ea8c9', lblPos: [11, 74] },
  { key: 'wall_B',       label: 'B',  pts: [[22, 48], [74, 48]],   color: '#c4835a', lblPos: [48, 36] },
  { key: 'wall_C_left',  label: 'Cl', pts: [[74, 48], [74, 66]],   color: '#f59e0b', lblPos: [64, 59] },
  { key: 'wall_C',       label: 'C',  pts: [[74, 66], [129, 66]],  color: '#d4a65e', lblPos: [101, 56] },
  { key: 'wall_D_left',  label: 'Dl', pts: [[129, 66], [129, 72]], color: '#e89b62', lblPos: [120, 77] },
  { key: 'wall_D',       label: 'D',  pts: [[129, 72], [184, 72]], color: '#e06b65', lblPos: [156, 86] },
  { key: 'wall_D_right', label: 'Dw', pts: [[184, 72], [184, 38]], color: '#e89b62', lblPos: [196, 58] },
  { key: 'wall_E',       label: 'E',  pts: [[184, 38], [238, 38]], color: '#9c78b8', lblPos: [211, 28] },
  { key: 'wall_F',       label: 'F',  pts: [[238, 38], [238, 98]], color: '#58b38c', lblPos: [249, 70] },
];
const miniEls = {};
const wallJumpBtns = {};

function buildMinimap() {
  const svg = document.getElementById('gym-minimap');
  svg.innerHTML = '';
  const ns = 'http://www.w3.org/2000/svg';

  const kickBase = document.createElementNS(ns, 'polygon');
  kickBase.setAttribute('points', '22,98 22,18 238,18 238,98');
  kickBase.setAttribute('fill', 'rgba(26, 48, 42, 0.42)');
  kickBase.setAttribute('stroke', 'rgba(255,255,255,0.14)');
  kickBase.setAttribute('stroke-dasharray', '3 3');
  kickBase.setAttribute('stroke-width', '1');
  svg.appendChild(kickBase);

  const floor = document.createElementNS(ns, 'polygon');
  floor.setAttribute('points', '22,98 22,48 74,48 74,66 129,66 129,72 184,72 184,38 238,38 238,98');
  floor.setAttribute('fill', 'rgba(45, 92, 74, 0.50)');
  floor.setAttribute('stroke', 'rgba(255,255,255,0.10)');
  floor.setAttribute('stroke-width', '1');
  svg.appendChild(floor);

  for (const s of MINI_SEGS) {
    const g = document.createElementNS(ns, 'g');
    g.setAttribute('class', 'mini-wall');
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', `Focus ${CAM_PRESETS[s.key]?.label || s.label}`);

    const ptsStr = s.pts.map((p) => p.join(',')).join(' ');
    const hit = document.createElementNS(ns, 'polyline');
    hit.setAttribute('points', ptsStr);
    hit.setAttribute('fill', 'none');
    hit.setAttribute('stroke', 'transparent');
    hit.setAttribute('stroke-width', '20');
    g.appendChild(hit);

    const line = document.createElementNS(ns, 'polyline');
    line.setAttribute('points', ptsStr);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', s.color);
    line.setAttribute('stroke-width', '5');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-linejoin', 'round');
    g.appendChild(line);

    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', s.lblPos[0]);
    txt.setAttribute('y', s.lblPos[1]);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('font-size', '10');
    txt.setAttribute('font-weight', '800');
    txt.setAttribute('fill', '#eef4fc');
    txt.textContent = s.label;
    g.appendChild(txt);

    const go = () => {
      flyCameraTo(s.key);
      if (!isDesktopLayout() && state.minimapVisibleMobile) {
        state.minimapVisibleMobile = false;
        syncMinimapVisibility();
      }
    };
    g.addEventListener('click', go);
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') go();
      if (e.key === ' ') e.preventDefault();
    });
    g.addEventListener('keyup', (e) => { if (e.key === ' ') go(); });

    svg.appendChild(g);
    miniEls[s.key] = { g, line, baseColor: s.color };
  }
}

function updateMinimapHighlight() {
  const selIds = Object.keys(state.selected);
  for (const s of MINI_SEGS) {
    const item = miniEls[s.key];
    if (!item) continue;
    const isFocused = state.focusedKey === s.key || state.focusedKey === 'overview';
    const hasRoute = selIds.some((id) =>
      s.key === 'wall_D'
        ? id.startsWith('wall_D_lower_') || id.startsWith('wall_D_upper_')
        : id.startsWith(s.key + '_')
    );
    item.line.setAttribute('stroke-width', state.focusedKey === s.key ? '8' : hasRoute ? '7' : '5');
    item.line.setAttribute('stroke', hasRoute ? '#38bdf8' : item.baseColor);
    item.g.style.opacity = isFocused || hasRoute ? '1' : '0.52';
  }
}

function syncMinimapVisibility() {
  const card = document.getElementById('minimap-card');
  const btn = document.getElementById('toggle-map-btn');
  const show = state.viewMode === '3d' && (isDesktopLayout() || state.minimapVisibleMobile);
  card.hidden = !show;
  if (btn) btn.setAttribute('aria-pressed', String(state.minimapVisibleMobile));
}

function buildWallJumpBar() {
  const bar = document.getElementById('wall-jump-bar');
  bar.innerHTML = '';
  const keys = [
    ['overview', 'All'],
    ['profile_af', 'Profile A→F'],
    ['wall_A', 'A'],
    ['wall_B', 'B · 30°'],
    ['wall_C_left', 'B→C'],
    ['wall_C', 'C · 41.5°'],
    ['wall_D_left', 'D-Left'],
    ['wall_D', 'D · 54°/20°'],
    ['wall_D_right', 'D-Right'],
    ['wall_E', 'E · 22°'],
    ['wall_F', 'F'],
  ];
  for (const [k, lbl] of keys) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wall-chip';
    btn.textContent = lbl;
    btn.setAttribute('aria-pressed', String(state.focusedKey === k));
    btn.addEventListener('click', () => flyCameraTo(k));
    bar.appendChild(btn);
    wallJumpBtns[k] = btn;
  }
}

function updateWallJumpHighlight() {
  for (const [k, btn] of Object.entries(wallJumpBtns)) {
    btn.setAttribute('aria-pressed', String(state.focusedKey === k));
  }
}

function buildBrushes() {
  const bar = document.getElementById('brush-dock');
  bar.innerHTML = '';
  for (const r of ROLES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'brush-btn';
    btn.style.setProperty('--role-col', r.color);
    btn.setAttribute('aria-pressed', String(state.brush === r.id));
    btn.innerHTML = `<span class="role-dot" style="background:${r.color}" aria-hidden="true"></span><span>${r.label}</span>`;
    btn.addEventListener('click', () => {
      state.brush = r.id;
      haptic(8);
      buildBrushes();
    });
    bar.appendChild(btn);
  }
}

// ============================================================================
// SETTING MODE & CAMERA LOCK
// ============================================================================
function setSettingMode(enabled) {
  state.settingMode = enabled;
  if (!enabled && state.lockCamera) {
    state.lockCamera = false;
    if (controls) controls.enabled = true;
  }
  const modeBtn = document.getElementById('mode-toggle-btn');
  const modeLbl = document.getElementById('mode-toggle-label');
  const brushDock = document.getElementById('brush-dock');
  const lockBtn = document.getElementById('lock-cam-btn');
  const undoBtn = document.getElementById('undo-btn');
  const saveBtn = document.getElementById('dock-save-btn');

  modeBtn.setAttribute('aria-pressed', String(enabled));
  modeBtn.classList.toggle('is-setting', enabled);
  modeLbl.textContent = enabled ? 'Done' : 'Set Route';
  brushDock.hidden = !enabled;
  lockBtn.hidden = !enabled || state.viewMode !== '3d';
  lockBtn.setAttribute('aria-pressed', String(state.lockCamera));
  undoBtn.hidden = !enabled;
  saveBtn.hidden = !enabled;
  syncUndoBtn();

  if (enabled) {
    showToast('Tap any hold to paint · Drag to orbit');
    announce('Route setting mode enabled');
  } else {
    announce('Browse mode enabled');
  }
}

function toggleCameraLock() {
  state.lockCamera = !state.lockCamera;
  if (controls) controls.enabled = !state.lockCamera;
  const btn = document.getElementById('lock-cam-btn');
  btn.setAttribute('aria-pressed', String(state.lockCamera));
  document.getElementById('lock-cam-label').textContent = state.lockCamera ? 'Cam Locked' : 'Lock Cam';
  haptic(10);
  showToast(state.lockCamera ? 'Camera locked for precision tapping' : 'Camera unlocked');
}

function setViewMode(mode) {
  state.viewMode = mode;
  const isFlat = mode === 'flat';
  document.getElementById('view-3d-btn').setAttribute('aria-pressed', String(!isFlat));
  document.getElementById('view-flat-btn').setAttribute('aria-pressed', String(isFlat));
  document.getElementById('gl-host').hidden = isFlat;
  document.getElementById('flat-host').hidden = !isFlat;
  document.getElementById('flat-zoom-bar').hidden = !isFlat;
  document.getElementById('lock-cam-btn').hidden = !state.settingMode || isFlat;
  document.getElementById('reset-cam-btn').hidden = isFlat;
  syncMinimapVisibility();

  if (isFlat) {
    renderFlatStrip();
    if (state.focusedKey !== 'overview' && state.focusedKey !== 'profile_af') {
      scrollToFlatWall(state.focusedKey);
    }
  }
}

// ============================================================================
// SERVERLESS URL HASH ROUTE ENCODING / DECODING (#r=...)
// ============================================================================
function encodeRouteToUrl(routeObj) {
  const holdsArr = [];
  for (const [hid, role] of Object.entries(routeObj.holds || {})) {
    const m = hid.match(/^(.*)_(\d+)$/);
    if (!m) continue;
    const pc = PANEL_CODES[m[1]];
    const rc = ROLE_CODES[role];
    if (pc && rc) holdsArr.push(`${pc}.${parseInt(m[2], 10)}.${rc}`);
  }
  const payload = {
    n: (routeObj.name || 'Shared Boulder').slice(0, 48),
    g: routeObj.grade || 'V4',
    d: (routeObj.notes || '').slice(0, 140),
    f: routeObj.focus || 'wall_D',
    h: holdsArr,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = new URL(window.location.href);
  url.hash = 'r=' + b64;
  return url.toString();
}

function decodeRouteFromHash() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#r=')) return null;
  try {
    let b64 = hash.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    const holds = {};
    for (const item of parsed.h || []) {
      const [pc, idxStr, rc] = String(item).split('.');
      const pid = CODE_TO_PANEL[pc];
      const role = CODE_TO_ROLE[rc];
      const num = parseInt(idxStr, 10);
      if (pid && role && Number.isFinite(num)) {
        holds[`${pid}_${String(num).padStart(3, '0')}`] = role;
      }
    }
    if (Object.keys(holds).length === 0) return null;
    return {
      id: 'shared_' + Date.now(),
      name: String(parsed.n || 'Shared Boulder'),
      grade: String(parsed.g || 'V4'),
      notes: String(parsed.d || ''),
      focus: CAM_PRESETS[parsed.f] ? parsed.f : 'wall_D',
      holds,
      sends: 0,
      isShared: true,
    };
  } catch (_) {
    return null;
  }
}

// ============================================================================
// ROUTES LIBRARY, FILTERING & DEMO SEEDS
// ============================================================================
function pickNearestHold(pid, tx, ty, minArea = 0.001, maxArea = 0.04) {
  const holds = (state.data.panels[pid]?.holds || []).filter((h) => h.area_norm >= minArea && h.area_norm <= maxArea);
  let best = null, bestD = 999;
  for (const h of holds) {
    const d = Math.hypot(h.centroid[0] - tx, h.centroid[1] - ty);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
}

function seedDemoRoutes() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        state.routes = parsed;
        return;
      }
    }
  } catch (_) {}

  const r1 = {};
  for (const [p, x, y, role, mn, mx] of [
    ['wall_D_lower', 0.35, 0.88, 'foot', 0.0002, 0.004],
    ['wall_D_lower', 0.45, 0.72, 'start', 0.001, 0.03],
    ['wall_D_lower', 0.52, 0.48, 'hand', 0.0015, 0.04],
    ['wall_D_lower', 0.66, 0.24, 'zone', 0.002, 0.06],
    ['wall_D_upper', 0.65, 0.78, 'hand', 0.0015, 0.04],
    ['wall_D_upper', 0.76, 0.50, 'top', 0.0015, 0.04],
  ]) {
    const h = pickNearestHold(p, x, y, mn, mx);
    if (h) r1[h.id] = role;
  }

  const r2 = {};
  for (const [p, x, y, role, mn, mx] of [
    ['wall_B', 0.66, 0.74, 'start', 0.0015, 0.04],
    ['wall_B', 0.78, 0.56, 'hand', 0.0015, 0.04],
    ['wall_C_left', 0.55, 0.42, 'zone', 0.0005, 0.08],
    ['wall_C', 0.16, 0.46, 'hand', 0.0015, 0.04],
    ['wall_C', 0.28, 0.30, 'hand', 0.0015, 0.04],
    ['wall_C', 0.42, 0.16, 'top', 0.0015, 0.05],
  ]) {
    const h = pickNearestHold(p, x, y, mn, mx);
    if (h) r2[h.id] = role;
  }

  const r3 = {};
  for (const [p, x, y, role, mn, mx] of [
    ['wall_E', 0.62, 0.72, 'start', 0.002, 0.05],
    ['wall_E', 0.72, 0.54, 'hand', 0.002, 0.05],
    ['wall_E', 0.82, 0.36, 'zone', 0.0015, 0.04],
    ['wall_F', 0.26, 0.54, 'hand', 0.0015, 0.04],
    ['wall_F', 0.40, 0.38, 'top', 0.0015, 0.04],
  ]) {
    const h = pickNearestHold(p, x, y, mn, mx);
    if (h) r3[h.id] = role;
  }

  state.routes = [
    { id: 'demo_d_prow', name: 'D-Prow Lip Break', grade: 'V6', focus: 'wall_D', notes: '54° overhang pulling over the lip onto the 20° overhanging headwall D.', holds: r1, sends: 0 },
    { id: 'demo_bc_step', name: 'B → C Overhang Step', grade: 'V5', focus: 'wall_C_left', notes: 'Bridges from 30° Wall B across the 90° B→C cheek onto 41.5° Wall C.', holds: r2, sends: 0 },
    { id: 'demo_ef_corner', name: 'E → F Dihedral Link', grade: 'V3', focus: 'wall_E', notes: 'Crosses from 22° Wall E into vertical Wall F.', holds: r3, sends: 0 },
  ];
}

function saveRoutes() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.routes)); } catch (_) {}
}

function getActiveRoute() {
  return state.routes.find((r) => r.id === state.activeRouteId) || null;
}

function parseGradeNum(g) {
  const m = String(g || '').match(/\d+/);
  return m ? parseInt(m[0], 10) : 0;
}

function renderActiveRouteSummary() {
  const active = getActiveRoute();
  const selCnt = Object.keys(state.selected).length;
  const panelsTouched = new Set(Object.keys(state.selected).map((id) => id.replace(/_\d+$/, ''))).size;
  const title = active ? active.name : (selCnt > 0 ? 'Unsaved Boulder' : 'Tap Holds to Set');
  const grade = active ? active.grade : (document.getElementById('route-grade')?.value || 'V4');
  const notes = active?.notes || (selCnt > 0 ? 'Tap Save to keep this problem or Share Link to text it to a friend.' : 'Switch to Set Route to paint holds across any wall.');

  document.getElementById('top-route-name').textContent = title;
  document.getElementById('top-route-grade').textContent = grade;
  document.getElementById('active-route-title').textContent = title;
  document.getElementById('active-route-grade').textContent = grade;
  document.getElementById('active-route-notes').textContent = notes;
  document.getElementById('stat-route-holds').textContent = String(selCnt);
  document.getElementById('stat-route-panels').textContent = String(panelsTouched);
  document.getElementById('stat-route-sends').textContent = String(active?.sends || 0);
}

function renderRoutesList() {
  const ul = document.getElementById('route-list');
  ul.innerHTML = '';

  const filtered = state.routes.filter((r) => {
    const v = parseGradeNum(r.grade);
    if (state.gradeFilter === 'easy') return v <= 3;
    if (state.gradeFilter === 'mid') return v >= 4 && v <= 6;
    if (state.gradeFilter === 'hard') return v >= 7;
    return true;
  });

  document.getElementById('route-count-lbl').textContent = `${filtered.length} route${filtered.length === 1 ? '' : 's'}`;

  if (filtered.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'brand-sub';
    empty.style.padding = '0.5rem 0.25rem';
    empty.textContent = 'No routes in this grade bracket yet.';
    ul.appendChild(empty);
    return;
  }

  for (const r of filtered) {
    const li = document.createElement('li');
    li.className = 'route-item' + (state.activeRouteId === r.id ? ' active' : '');

    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'route-pick';
    const cnt = Object.keys(r.holds || {}).length;
    pick.innerHTML = `
      <span class="route-pick-top">
        <span class="route-pick-name">${escapeHtml(r.name)}</span>
        <span class="grade-chip">${escapeHtml(r.grade)}</span>
      </span>
      <span class="route-pick-meta">${cnt} holds · ${r.sends || 0} sends</span>
    `;
    pick.addEventListener('click', () => {
      loadRoute(r);
      closeDrawerIfOpen();
    });

    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'send-btn';
    sendBtn.textContent = '+Send';
    sendBtn.setAttribute('aria-label', `Log send for ${r.name}`);
    sendBtn.addEventListener('click', () => {
      r.sends = (r.sends || 0) + 1;
      saveRoutes();
      haptic(16);
      renderRoutesList();
      renderActiveRouteSummary();
      showToast(`Logged send on ${r.name}! (${r.sends})`);
    });

    li.appendChild(pick);
    li.appendChild(sendBtn);
    ul.appendChild(li);
  }
}

function loadRoute(r) {
  state.activeRouteId = r.id;
  state.selected = { ...(r.holds || {}) };
  state.undoStack = [];
  syncUndoBtn();
  document.getElementById('route-name').value = r.name;
  document.getElementById('route-grade').value = r.grade;
  document.getElementById('route-notes').value = r.notes || '';
  redrawAllPanels();
  renderRoutesList();
  if (r.focus) flyCameraTo(r.focus);
}

// ============================================================================
// NATIVE SWIPE-TO-DISMISS MOBILE DRAWER (`navigation-drawer` guide)
// ============================================================================
let openDrawer = () => {};
let closeDrawerIfOpen = () => {};

function initDrawerAndResponsiveRail() {
  const drawer = document.getElementById('mobile-drawer');
  const openBtn = document.getElementById('drawer-open');
  const closeBtn = document.getElementById('drawer-close');
  const scroller = document.getElementById('drawer-scroller');
  const sheet = document.getElementById('drawer-sheet');
  const panelStack = document.getElementById('panel-stack');
  const desktopSlot = document.getElementById('desktop-rail-slot');
  const mobileSlot = document.getElementById('mobile-drawer-slot');
  const desktopBrandRow = document.getElementById('desktop-brand-row');

  const mq = window.matchMedia('(min-width: 960px)');
  function mountPanelStack() {
    if (mq.matches) {
      if (drawer.open) drawer.close();
      desktopSlot.appendChild(panelStack);
      desktopBrandRow.hidden = false;
    } else {
      mobileSlot.appendChild(panelStack);
      desktopBrandRow.hidden = true;
    }
    syncMinimapVisibility();
  }
  mountPanelStack();
  mq.addEventListener('change', mountPanelStack);

  // Fallback for backdrop fade when scroll-driven animations are not supported
  if (!CSS.supports('animation-timeline: scroll()')) {
    scroller.addEventListener('scroll', () => {
      const w = sheet.offsetWidth || 1;
      const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / w));
      drawer.style.setProperty('--drawer-backdrop', String(ratio));
    }, { passive: true });
  }

  openDrawer = async function () {
    if (drawer.open) return;
    drawer.showModal();
    if (!CSS.supports('scroll-initial-target', 'nearest')) {
      scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'instant' });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
    scroller.scrollTo({ left: 0, behavior: 'auto' });
  };

  function closeDrawer() {
    if (!drawer.open) return;
    scroller.scrollTo({ left: scroller.offsetWidth, behavior: 'auto' });
  }
  closeDrawerIfOpen = closeDrawer;

  const visibleThreshold = 1 / Math.max(320, window.innerWidth);
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.at(-1);
      if (!entry) return;
      if (entry.intersectionRatio < visibleThreshold && drawer.open) {
        drawer.close();
        openBtn.setAttribute('aria-expanded', 'false');
      }
      if (entry.intersectionRatio === 1) {
        openBtn.setAttribute('aria-expanded', 'true');
      }
    },
    { root: drawer, threshold: [visibleThreshold, 1] }
  );
  observer.observe(sheet);

  openBtn.addEventListener('click', openDrawer);
  closeBtn.addEventListener('click', closeDrawer);
  drawer.addEventListener('click', (e) => {
    if (!sheet.contains(e.target)) closeDrawer();
  });
  drawer.addEventListener('cancel', (e) => {
    if (e.cancelable) {
      e.preventDefault();
      closeDrawer();
    }
  });
}

// ============================================================================
// LIGHT-DISMISS MODALS (`light-dismiss-a-dialog`) & COPY BUTTON (`copy-button`)
// ============================================================================
function attachLightDismissFallback(dialog) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) dialog.close();
  });
}

function initCopyButtons() {
  const timers = new WeakMap();
  let lastMessage = '';

  function legacyCopy(text) {
    const previousFocus = document.activeElement;
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.setAttribute('readonly', '');
    field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(field);
    field.select();
    try {
      return document.execCommand('copy');
    } finally {
      field.remove();
      previousFocus?.focus({ preventScroll: true });
    }
  }

  function report(button, ok) {
    const tip = button.nextElementSibling;
    clearTimeout(timers.get(button));
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');
    let message = ok ? 'Copied' : 'Copy failed';
    if (message === lastMessage) message += '\u00A0';
    lastMessage = message;
    if (tip) tip.textContent = '';
    void button.offsetWidth;
    button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    requestAnimationFrame(() => { if (tip) tip.textContent = message; });
    timers.set(button, setTimeout(() => {
      button.removeAttribute('data-copied');
      button.removeAttribute('data-failed');
      if (tip) tip.textContent = '';
    }, 2000));
  }

  async function copy(button, target) {
    const text = target.matches('input, textarea') ? target.value : target.innerText.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      haptic(14);
      report(button, true);
    } catch {
      if (legacyCopy(text)) {
        haptic(14);
        report(button, true);
      } else {
        report(button, false);
      }
    }
  }

  if ('CommandEvent' in window) {
    document.addEventListener('command', (event) => {
      if (event.command === '--copy') copy(event.source, event.target);
    }, true);
  } else {
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented) return;
      const button = event.target.closest('button[command="--copy"]');
      if (!button) return;
      const target = document.getElementById(button.getAttribute('commandfor'));
      if (target) copy(button, target);
    });
  }
}

function openRouteModal() {
  const modal = document.getElementById('route-modal');
  const active = getActiveRoute();
  const nameIn = document.getElementById('route-name');
  const gradeIn = document.getElementById('route-grade');
  const notesIn = document.getElementById('route-notes');
  const delBtn = document.getElementById('delete-route-btn');

  if (active) {
    nameIn.value = active.name;
    gradeIn.value = active.grade;
    notesIn.value = active.notes || '';
    delBtn.hidden = false;
  } else {
    if (!nameIn.value.trim()) nameIn.value = '';
    delBtn.hidden = true;
  }

  refreshShareInput();
  const nativeBtn = document.getElementById('native-share-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
  modal.showModal();
}

function refreshShareInput() {
  const routeDraft = {
    name: document.getElementById('route-name').value.trim() || getActiveRoute()?.name || 'Open Climb Boulder',
    grade: document.getElementById('route-grade').value || 'V4',
    notes: document.getElementById('route-notes').value.trim(),
    focus: state.focusedKey === 'overview' || state.focusedKey === 'profile_af' ? 'wall_D' : state.focusedKey,
    holds: state.selected,
  };
  document.getElementById('share-url-input').value = encodeRouteToUrl(routeDraft);
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
async function boot() {
  loadHidden();
  buildBrushes();
  buildWallJumpBar();
  buildMinimap();
  initDrawerAndResponsiveRail();
  initCopyButtons();
  initFlatPinchZoom();
  initThree();

  const routeModal = document.getElementById('route-modal');
  const helpModal = document.getElementById('help-modal');
  attachLightDismissFallback(routeModal);
  attachLightDismissFallback(helpModal);

  const resp = await fetch(`./gym_data.json?${ASSET_VER}`);
  state.data = await resp.json();
  const totalTxt = `10 Panels · ${state.data.total_holds} Holds + ${state.data.total_volumes} Vols`;
  document.getElementById('gym-totals-pill').textContent = totalTxt;
  document.getElementById('drawer-totals-sub').textContent = totalTxt;

  await loadGymInto3D(state.data);
  seedDemoRoutes();

  // Check if friend opened a shared route URL (#r=...)!
  const shared = decodeRouteFromHash();
  if (shared) {
    state.routes.unshift(shared);
    loadRoute(shared);
    showToast(`Loaded shared route: ${shared.name} (${shared.grade})`, 3200);
  } else {
    loadRoute(state.routes[0]);
    flyCameraTo('overview');
  }

  // Top bar & bottom dock wiring
  document.getElementById('view-3d-btn').addEventListener('click', () => setViewMode('3d'));
  document.getElementById('view-flat-btn').addEventListener('click', () => setViewMode('flat'));
  document.getElementById('reset-cam-btn').addEventListener('click', () => {
    setViewMode('3d');
    flyCameraTo('overview');
  });
  document.getElementById('mode-toggle-btn').addEventListener('click', () => setSettingMode(!state.settingMode));
  document.getElementById('lock-cam-btn').addEventListener('click', toggleCameraLock);
  document.getElementById('undo-btn').addEventListener('click', undoLastEdit);
  document.getElementById('dock-save-btn').addEventListener('click', openRouteModal);
  document.getElementById('route-banner-btn').addEventListener('click', openRouteModal);
  document.getElementById('top-share-btn').addEventListener('click', openRouteModal);

  document.getElementById('toggle-map-btn').addEventListener('click', () => {
    state.minimapVisibleMobile = !state.minimapVisibleMobile;
    syncMinimapVisibility();
  });

  // Help modal
  document.getElementById('help-open-btn').addEventListener('click', () => helpModal.showModal());
  document.getElementById('help-modal-close').addEventListener('click', () => helpModal.close());
  document.getElementById('help-done-btn').addEventListener('click', () => helpModal.close());

  // 2D Zoom buttons
  document.getElementById('flat-zoom-in').addEventListener('click', () => {
    state.flatZoom = Math.min(2.6, state.flatZoom * 1.25);
    renderFlatStrip();
  });
  document.getElementById('flat-zoom-out').addEventListener('click', () => {
    state.flatZoom = Math.max(0.65, state.flatZoom / 1.25);
    renderFlatStrip();
  });
  document.getElementById('flat-zoom-reset').addEventListener('click', () => {
    state.flatZoom = 1.0;
    renderFlatStrip();
  });

  // Active Route Card buttons
  document.getElementById('new-route-btn').addEventListener('click', () => {
    state.activeRouteId = null;
    state.selected = {};
    state.undoStack = [];
    syncUndoBtn();
    document.getElementById('route-name').value = '';
    document.getElementById('route-notes').value = '';
    redrawAllPanels();
    renderRoutesList();
    setSettingMode(true);
    closeDrawerIfOpen();
    showToast('New boulder started — tap holds to paint!');
  });

  document.getElementById('card-send-btn').addEventListener('click', () => {
    const active = getActiveRoute();
    if (!active) {
      openRouteModal();
      return;
    }
    active.sends = (active.sends || 0) + 1;
    saveRoutes();
    haptic(16);
    renderRoutesList();
    renderActiveRouteSummary();
    showToast(`Logged send on ${active.name}! (${active.sends})`);
  });

  document.getElementById('card-edit-btn').addEventListener('click', () => {
    closeDrawerIfOpen();
    openRouteModal();
  });
  document.getElementById('card-share-btn').addEventListener('click', () => {
    closeDrawerIfOpen();
    openRouteModal();
  });

  // Grade filter chips
  document.getElementById('grade-filter-bar').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn) return;
    state.gradeFilter = btn.dataset.filter;
    for (const b of document.querySelectorAll('#grade-filter-bar button')) {
      b.setAttribute('aria-pressed', String(b === btn));
    }
    renderRoutesList();
  });

  // Display toggles
  document.getElementById('toggle-outlines').addEventListener('change', (e) => {
    state.showOutlines = e.target.checked;
    redrawAllPanels();
  });
  document.getElementById('toggle-spotlight').addEventListener('change', (e) => {
    state.spotlight = e.target.checked;
    redrawAllPanels();
  });
  document.getElementById('toggle-seams').addEventListener('change', (e) => {
    state.showSeams = e.target.checked;
    if (seamGroup) seamGroup.visible = state.showSeams;
  });
  document.getElementById('toggle-shell').addEventListener('change', (e) => {
    state.showShell = e.target.checked;
    if (shellGroup) shellGroup.visible = state.showShell;
  });
  document.getElementById('restore-fp-btn').addEventListener('click', () => {
    state.hiddenHolds.clear();
    saveHidden();
    redrawAllPanels();
    showToast('Restored all hidden holds');
  });

  // Save / Share Route Modal actions
  document.getElementById('route-modal-close').addEventListener('click', () => routeModal.close());
  for (const id of ['route-name', 'route-grade', 'route-notes']) {
    document.getElementById(id).addEventListener('input', refreshShareInput);
    document.getElementById(id).addEventListener('change', refreshShareInput);
  }

  document.getElementById('native-share-btn').addEventListener('click', async () => {
    const url = document.getElementById('share-url-input').value;
    const title = document.getElementById('route-name').value.trim() || 'Open Climb Boulder';
    const grade = document.getElementById('route-grade').value;
    try {
      await navigator.share({ title: `${title} (${grade})`, text: `Try this ${grade} boulder on Open Climb 3D!`, url });
    } catch (_) {}
  });

  document.getElementById('save-route-btn').addEventListener('click', () => {
    const name = document.getElementById('route-name').value.trim() || `Boulder ${state.routes.length + 1}`;
    const grade = document.getElementById('route-grade').value;
    const notes = document.getElementById('route-notes').value.trim();
    const existing = getActiveRoute();
    const focus = state.focusedKey === 'overview' || state.focusedKey === 'profile_af'
      ? (existing?.focus || 'wall_D')
      : state.focusedKey;

    if (existing) {
      existing.name = name;
      existing.grade = grade;
      existing.notes = notes;
      existing.focus = focus;
      existing.holds = { ...state.selected };
      delete existing.isShared;
    } else {
      const nr = {
        id: 'r_' + Date.now(),
        name, grade, notes, focus,
        holds: { ...state.selected },
        sends: 0,
      };
      state.routes.unshift(nr);
      state.activeRouteId = nr.id;
    }
    saveRoutes();
    renderRoutesList();
    renderActiveRouteSummary();
    refreshShareInput();
    routeModal.close();
    setSettingMode(false);
    haptic(18);
    showToast(`Saved ${name} (${grade})`);
    announce(`Saved ${name} (${grade})`);
  });

  document.getElementById('clear-route-btn').addEventListener('click', () => {
    pushUndo();
    state.selected = {};
    redrawAllPanels();
    refreshShareInput();
    showToast('Cleared holds');
  });

  document.getElementById('delete-route-btn').addEventListener('click', () => {
    const idx = state.routes.findIndex((r) => r.id === state.activeRouteId);
    if (idx !== -1) {
      const removed = state.routes.splice(idx, 1)[0];
      saveRoutes();
      if (state.routes.length > 0) loadRoute(state.routes[0]);
      else {
        state.activeRouteId = null;
        state.selected = {};
        redrawAllPanels();
      }
      renderRoutesList();
      routeModal.close();
      showToast(`Deleted ${removed.name}`);
    }
  });

  document.getElementById('export-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), routes: state.routes }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'open-climb-3d-routes.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Exported routes JSON');
  });

  // Keyboard Undo shortcut (Cmd/Ctrl+Z)
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && state.settingMode) {
      e.preventDefault();
      undoLastEdit();
    }
  });
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('loader-status');
  if (el) el.textContent = 'Load error: ' + err.message;
});
