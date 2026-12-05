import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { generateQrSvg } from './qr.js';
import {
  initCloud,
  isCloudConfigured,
  isCloudReady,
  getSignedInUser,
  signInWithGoogle,
  signOutGoogle,
  fetchCloudRoutes,
  fetchUserAscents,
  saveCloudRoute,
  deleteCloudRoute,
  syncAscentToCloud,
  saveRuntimeFirebaseConfig,
  clearRuntimeFirebaseConfig,
} from './cloud.js';

// ============================================================================
// JAPANESE KYU / DAN GRADING SYSTEM (8級 -> 1級 -> 初段 -> 二段 -> 三段 -> 四段)
// ============================================================================
const GRADES = [
  { idx: 0,  short: '8級',  label: '8級 · 8-Kyu',  cls: 'grade-8q',     band: 'beg' },
  { idx: 1,  short: '7級',  label: '7級 · 7-Kyu',  cls: 'grade-7q',     band: 'beg' },
  { idx: 2,  short: '6級',  label: '6級 · 6-Kyu',  cls: 'grade-6q',     band: 'beg' },
  { idx: 3,  short: '5級',  label: '5級 · 5-Kyu',  cls: 'grade-5q',     band: 'mid' },
  { idx: 4,  short: '4級',  label: '4級 · 4-Kyu',  cls: 'grade-4q',     band: 'mid' },
  { idx: 5,  short: '3級',  label: '3級 · 3-Kyu',  cls: 'grade-3q',     band: 'mid' },
  { idx: 6,  short: '2級',  label: '2級 · 2-Kyu',  cls: 'grade-2q',     band: 'adv' },
  { idx: 7,  short: '1級',  label: '1級 · 1-Kyu',  cls: 'grade-1q',     band: 'adv' },
  { idx: 8,  short: '初段', label: '初段 · Shodan', cls: 'grade-shodan', band: 'dan' },
  { idx: 9,  short: '二段', label: '二段 · 2-Dan',  cls: 'grade-dan',    band: 'dan' },
  { idx: 10, short: '三段', label: '三段 · 3-Dan',  cls: 'grade-dan',    band: 'dan' },
  { idx: 11, short: '四段', label: '四段 · 4-Dan',  cls: 'grade-dan',    band: 'dan' },
];
const GRADE_BY_IDX = Object.fromEntries(GRADES.map((g) => [g.idx, g]));

const TAPE_COLORS = [
  { id: 'green',  name: 'Green',  hex: '#22c55e' },
  { id: 'blue',   name: 'Blue',   hex: '#3b82f6' },
  { id: 'yellow', name: 'Yellow', hex: '#facc15' },
  { id: 'orange', name: 'Orange', hex: '#f97316' },
  { id: 'red',    name: 'Red',    hex: '#ef4444' },
  { id: 'pink',   name: 'Pink',   hex: '#ec4899' },
  { id: 'purple', name: 'Purple', hex: '#a855f7' },
  { id: 'white',  name: 'White',  hex: '#e2e8f0' },
  { id: 'black',  name: 'Black',  hex: '#1e293b' },
];

// Simplified, unified hold role system:
// Primary default = 'hold' (Hand & Foot both OK — clean bright cyan ring, no cluttered text!)
// Start variants = 'start' (S), 'start_l' (L), 'start_r' (R), 'start_2' (S2)
// Finish = 'top' (G)
// Progressive disclosure (More): 'zone' (Z), 'foot' (F), 'hand' (H)
const HOLD_ROLES = {
  hold:    { label: 'Hold (Any)',  short: '',   color: '#38bdf8', code: 'a' },
  start:   { label: 'Start',       short: 'S',  color: '#22c55e', code: 's' },
  start_l: { label: 'Left Start',  short: 'L',  color: '#22c55e', code: 'l' },
  start_r: { label: 'Right Start', short: 'R',  color: '#22c55e', code: 'r' },
  start_2: { label: 'Match Start', short: 'S2', color: '#22c55e', code: 'm' },
  top:     { label: 'Top',         short: 'G',  color: '#f43f5e', code: 't' },
  zone:    { label: 'Zone',        short: 'Z',  color: '#c084fc', code: 'z' },
  foot:    { label: 'Foot Only',   short: 'F',  color: '#fbbf24', code: 'f' },
  hand:    { label: 'Hand Only',   short: 'H',  color: '#60a5fa', code: 'h' },
};
const CODE_TO_ROLE = Object.fromEntries(Object.entries(HOLD_ROLES).map(([k, v]) => [v.code, k]));

const PANEL_CODES = {
  wall_A: 'A', wall_B: 'B', wall_C_left: 'Cl', wall_C: 'C',
  wall_D_left: 'Dl', wall_D_upper: 'Du', wall_D_lower: 'Dd',
  wall_D_right: 'Dr', wall_E: 'E', wall_F: 'F',
};
const CODE_TO_PANEL = Object.fromEntries(Object.entries(PANEL_CODES).map(([k, v]) => [v, k]));

const WALL_LABELS = {
  overview: 'All Walls',
  wall_A: 'Wall A',
  wall_B: 'Wall B',
  wall_C_left: 'B–C Cheek',
  wall_C: 'Wall C',
  wall_D_left: 'D Left',
  wall_D: 'Wall D',
  wall_D_right: 'D Right',
  wall_E: 'Wall E',
  wall_F: 'Wall F',
};

const CAM_PRESETS = {
  overview:     { label: 'All Walls',  pos: [7.15, 4.55, 16.4], target: [7.15, 1.95, 2.2] },
  wall_A:       { label: 'Wall A',     pos: [6.0, 2.0, 2.6],    target: [0.0, 1.95, 2.6] },
  wall_B:       { label: 'Wall B',     pos: [1.72, 1.9, 6.0],   target: [1.72, 1.95, 0.9] },
  wall_C_left:  { label: 'B–C Cheek',  pos: [0.8, 2.25, 4.6],   target: [3.45, 2.35, 1.65] },
  wall_C:       { label: 'Wall C',     pos: [5.28, 2.05, 7.0],  target: [5.28, 2.15, 1.45] },
  wall_D_left:  { label: 'D Left',     pos: [4.0, 2.35, 4.9],   target: [7.1, 2.45, 2.15] },
  wall_D:       { label: 'Wall D',     pos: [8.92, 2.1, 8.2],   target: [8.92, 2.15, 2.1] },
  wall_D_right: { label: 'D Right',    pos: [13.9, 2.35, 4.8],  target: [10.75, 2.35, 1.85] },
  wall_E:       { label: 'Wall E',     pos: [12.52, 1.95, 5.8], target: [12.52, 1.95, 0.65] },
  wall_F:       { label: 'Wall F',     pos: [8.3, 1.95, 2.6],   target: [14.3, 1.95, 2.6] },
};

const ROUTES_KEY  = 'open_climb_routes_v6';
const ASCENTS_KEY = 'open_climb_ascents_v6';
const GUEST_KEY   = 'open_climb_guest_v6';
const HIDDEN_KEY  = 'open_climb_hidden_v6';
const ASSET_VER   = 'v6';

const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
const isDesktopLayout = () => window.matchMedia('(min-width: 960px)').matches;

const state = {
  data: null,
  viewMode: '3d', // '3d' | 'flat'
  activeTab: 'custom', // 'custom' | 'gym'
  gradeFilter: 'all', // 'all' | 'beg' | 'mid' | 'adv' | 'dan' | 'todo'
  sheetDetent: 'half', // 'peek' | 'half' | 'full'

  settingMode: false,
  editingRouteId: null, // null when creating new, or routeId when editing
  activeTool: 'hold', // 'hold' | 'start' | 'start_l' | 'start_r' | 'start_2' | 'top' | 'zone' | 'foot' | 'hand' | 'erase' | 'hide'
  startVariant: 'start',
  openSubTray: null, // null | 'start' | 'more'
  lockCamera: false,

  flatZoom: 1.0,
  showOutlines: false,
  spotlight: true,
  showSeams: true,
  showShell: true,
  showMinimap: isDesktopLayout(),

  selected: {}, // { holdId: role }
  savedSnapshot: null,
  undoStack: [],
  hiddenHolds: new Set(),

  routes: [],
  activeRouteId: null,
  ascents: {}, // { routeId: { status: 'none'|'zone'|'top', zonedAt, toppedAt } }

  guestProfile: { name: 'Guest' },
  cloudUser: null,
  focusedKey: 'overview',

  // Save modal transient draft
  draftCategory: 'custom',
  draftTapeColor: '#22c55e',
  qrMode: 'route', // 'route' | 'gym'
};

let renderer, scene, camera, controls;
const panelRuntime = {};
let seamGroup = null;
let shellGroup = null;
let camTween = null;
let toastTimer = null;

// ============================================================================
// UTILITY & PERSISTENCE HELPERS
// ============================================================================
function announce(msg) {
  const el = document.getElementById('live-status');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

function showToast(msg, duration = 2000) {
  const el = document.getElementById('toast-pill');
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = msg;
  el.classList.add('is-visible');
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), duration);
}

function haptic(ms = 12) {
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) {}
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getCurrentIdentity() {
  if (state.cloudUser) {
    return { uid: state.cloudUser.uid, name: state.cloudUser.displayName, photo: state.cloudUser.photoURL || '', isCloud: true };
  }
  return { uid: 'guest_local', name: state.guestProfile.name || 'Guest', photo: '', isCloud: false };
}

function getGradeInfo(gradeIndex) {
  return GRADE_BY_IDX[gradeIndex] || GRADES[2];
}

function loadLocalStore() {
  try {
    const g = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
    if (g && g.name) state.guestProfile.name = String(g.name).slice(0, 32);
  } catch (_) {}
  try {
    const a = JSON.parse(localStorage.getItem(ASCENTS_KEY) || 'null');
    if (a && typeof a === 'object') state.ascents = a;
  } catch (_) {}
  try {
    const h = JSON.parse(localStorage.getItem(HIDDEN_KEY) || 'null');
    if (Array.isArray(h)) state.hiddenHolds = new Set(h);
  } catch (_) {}
}

function saveLocalRoutes() {
  try {
    const localOnly = state.routes.filter((r) => r.source !== 'cloud');
    localStorage.setItem(ROUTES_KEY, JSON.stringify(localOnly));
  } catch (_) {}
}

function saveLocalAscents() {
  try { localStorage.setItem(ASCENTS_KEY, JSON.stringify(state.ascents)); } catch (_) {}
}

function saveGuestProfile() {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(state.guestProfile)); } catch (_) {}
}

function saveHiddenHolds() {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify([...state.hiddenHolds])); } catch (_) {}
}

// ============================================================================
// 3D GEOMETRY & SCENE (Calibrated v4 Metric Blueprint)
// ============================================================================
function uvFromNorm(nx, ny) { return [nx, 1.0 - ny]; }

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
    [[XB0, 3.92, Z_FRONT], [XB0, 3.92, zTopB], [XB0, 0.58, 0], [XB0, 0, 0], [XB0, 0, Z_FRONT]],
    panelsData.wall_A.valid_poly_norm
  );
  geoms.campus = buildPolygonGeometry(
    [[1.55, 3.92, Z_FRONT], [XB0, 3.92, Z_FRONT], [XB0, 0, Z_FRONT], [1.55, 0, Z_FRONT]],
    [[0, 0], [1, 0], [1, 1], [0, 1]]
  );
  geoms.wall_B = buildBentQuadGeometry(
    [XB0, 3.92, zTopB], [XB1, 3.92, zTopB],
    [XB0, 0.58, 0], [XB1, 0.58, 0],
    [XB0, 0, 0], [XB1, 0, 0], 0.83
  );
  if (panelsData.wall_C_left) {
    geoms.wall_C_left = buildPolygonGeometry(
      [[XB1, 0.58, 0], [XB1, 3.92, zTopB], [XB1, 4.05, zTopC], [XB1, 0.55, 0]],
      panelsData.wall_C_left.valid_poly_norm
    );
  }
  geoms.wall_C = buildBentQuadGeometry(
    [XB1, 4.05, zTopC], [XC1, 4.05, zTopC],
    [XB1, 0.55, 0], [XC1, 0.55, 0],
    [XB1, 0, 0], [XC1, 0, 0], 0.86
  );
  geoms.wall_D_left = buildPolygonGeometry(
    [[XC1, 0.55, 0], [XC1, 4.05, zTopC], [XC1, 4.15, zTopD], [XC1, 2.60, zLipD], [XC1, 0.48, 0]],
    panelsData.wall_D_left.valid_poly_norm
  );
  geoms.wall_D_upper = buildPolygonGeometry(
    [[XC1, 4.15, zTopD], [XD1, 4.15, zTopD], [XD1, 2.60, zLipD], [XC1, 2.60, zLipD]],
    [[0, 0], [1, 0], [1, 1], [0, 1]]
  );
  const dCrease = panelsData.wall_D_lower.kick_crease_y_norm || 0.8065;
  geoms.wall_D_lower = buildBentQuadGeometry(
    [XC1, 2.60, zLipD], [XD1, 2.60, zLipD],
    [XC1, 0.48, 0], [XD1, 0.48, 0],
    [XC1, 0, 0], [XD1, 0, 0], dCrease
  );
  geoms.wall_D_right = buildPolygonGeometry(
    [[XD1, 4.15, zTopD], [XD1, 3.85, zTopE], [XD1, 0.58, 0], [XD1, 0.48, 0], [XD1, 2.60, zLipD]],
    panelsData.wall_D_right.valid_poly_norm
  );
  geoms.wall_E = buildBentQuadGeometry(
    [XD1, 3.85, zTopE], [XE1, 3.85, zTopE],
    [XD1, 0.58, 0], [XE1, 0.58, 0],
    [XD1, 0, 0], [XE1, 0, 0], 0.84
  );
  geoms.wall_F = buildPolygonGeometry(
    [[XE1, 3.85, zTopE], [XE1, 3.85, Z_FRONT], [XE1, 0, Z_FRONT], [XE1, 0, 0], [XE1, 0.58, 0]],
    panelsData.wall_F.valid_poly_norm
  );
  return geoms;
}

function buildArchitecturalShell() {
  const group = new THREE.Group();
  const backPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14.4, 4.6),
    new THREE.MeshBasicMaterial({ color: 0x11151e, side: THREE.DoubleSide })
  );
  backPlane.position.set(7.15, 2.3, -0.06);
  group.add(backPlane);

  const capMat = new THREE.MeshBasicMaterial({ color: 0x151a24, side: THREE.DoubleSide });
  const addQuad = (a, b, c, d) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    group.add(new THREE.Mesh(g, capMat));
  };
  addQuad([0.00, 3.92, 0], [3.45, 3.92, 0], [3.45, 3.92, 1.928], [0.00, 3.92, 1.928]);
  addQuad([3.45, 4.05, 0], [7.10, 4.05, 0], [7.10, 4.05, 3.097], [3.45, 4.05, 3.097]);
  addQuad([7.10, 4.15, 0], [10.75, 4.15, 0], [10.75, 4.15, 3.482], [7.10, 4.15, 3.482]);
  addQuad([10.75, 3.85, 0], [14.30, 3.85, 0], [14.30, 3.85, 1.321], [10.75, 3.85, 1.321]);

  const beamMat = new THREE.MeshBasicMaterial({ color: 0x1e2533 });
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
  const mat = new THREE.LineBasicMaterial({ color: 0x9bd1ff, transparent: true, opacity: 0.30 });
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
  ctx.fillStyle = '#284a3f';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(195, 212, 224, 0.13)';
  ctx.fillRect(0, H * 0.78, W, H * 0.22);

  ctx.strokeStyle = 'rgba(14, 30, 24, 0.55)';
  ctx.lineWidth = 2;
  for (let x = 128; x < W; x += 128) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, H * 0.50); ctx.lineTo(W, H * 0.50); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, H * 0.78); ctx.lineTo(W, H * 0.78); ctx.stroke();

  const mapX = (mx) => (mx / 14.7) * W;
  const mapZ = (mz) => (mz / 6.0) * H;
  const backGrad = ctx.createLinearGradient(0, 0, 0, mapZ(2.2));
  backGrad.addColorStop(0, 'rgba(5, 9, 8, 0.65)');
  backGrad.addColorStop(0.38, 'rgba(5, 9, 8, 0.24)');
  backGrad.addColorStop(1, 'rgba(5, 9, 8, 0)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, 0, W, mapZ(2.2));

  const prowGrad = ctx.createRadialGradient(mapX(7.8), mapZ(1.4), 22, mapX(7.8), mapZ(1.7), mapX(3.9));
  prowGrad.addColorStop(0, 'rgba(4, 8, 7, 0.48)');
  prowGrad.addColorStop(1, 'rgba(4, 8, 7, 0)');
  ctx.fillStyle = prowGrad;
  ctx.fillRect(mapX(3.3), 0, mapX(8.0), mapZ(3.8));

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
// HOLD RENDERING & RAYCASTING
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
    ctx.fillStyle = 'rgba(7, 10, 15, 0.64)';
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
      ctx.strokeStyle = h.kind === 'volume' ? 'rgba(251,191,36,0.72)' : 'rgba(148,163,184,0.52)';
      ctx.lineWidth = h.kind === 'volume' ? Math.max(3, W * 0.0024) : Math.max(1.8, W * 0.0013);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const h of holds) {
    if (state.hiddenHolds.has(h.id)) continue;
    const roleKey = state.selected[h.id];
    if (!roleKey) continue;
    const roleInfo = HOLD_ROLES[roleKey] || HOLD_ROLES.hold;
    const pts = h.polygon_norm;
    if (!pts || pts.length < 3) continue;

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

    ctx.fillStyle = roleInfo.color + '24';
    ctx.fill();
    ctx.strokeStyle = roleInfo.color;
    ctx.lineWidth = Math.max(4.5, W * 0.0048);
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Only draw role tag for Start/L/R/S2, Top (G), Zone (Z), Foot (F), Hand (H) — plain 'hold' stays super clean!
    if (roleInfo.short) {
      const cx = h.centroid[0] * W;
      const cy = h.centroid[1] * H;
      const fs = Math.max(22, Math.round(W * 0.025));
      ctx.font = `900 ${fs}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(4.5, fs * 0.24);
      ctx.strokeStyle = '#000000';
      ctx.strokeText(roleInfo.short, cx, cy);
      ctx.fillStyle = roleInfo.color;
      ctx.fillText(roleInfo.short, cx, cy);
    }
    ctx.restore();
  }

  tex.needsUpdate = true;
}

function redrawAllPanels() {
  for (const pid of Object.keys(panelRuntime)) redrawPanelCanvas(pid);
  if (state.viewMode === 'flat') renderFlatStrip();
  updateMinimapHighlight();
  updateSetterHoldCount();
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
  let bestD = pointerType === 'touch' ? 0.026 : 0.016;
  for (let i = rt.holds.length - 1; i >= 0; i--) {
    const h = rt.holds[i];
    if (state.hiddenHolds.has(h.id)) continue;
    const d = Math.hypot(h.centroid[0] - nx, h.centroid[1] - ny);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
}

// ============================================================================
// SIMPLIFIED ROUTE BUILDER (Hold · Start ▾ · Top · More ▾)
// ============================================================================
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
  showToast('Undid last hold', 1100);
}

function syncUndoBtn() {
  const btn = document.getElementById('undo-btn');
  if (btn) btn.disabled = state.undoStack.length === 0;
}

function updateSetterHoldCount() {
  const el = document.getElementById('setter-hold-count');
  if (!el) return;
  const n = Object.keys(state.selected).length;
  el.textContent = `${n} hold${n === 1 ? '' : 's'}`;
}

function applyHoldTap(hold) {
  if (!hold) return;
  if (!state.settingMode) {
    showToast('Tap "+ Create" or "Edit" to paint holds', 1600);
    return;
  }
  haptic(14);

  if (state.activeTool === 'hide') {
    state.hiddenHolds.add(hold.id);
    delete state.selected[hold.id];
    saveHiddenHolds();
    redrawAllPanels();
    showToast('Hidden ghost mask', 1200);
    return;
  }

  pushUndo();
  if (state.activeTool === 'erase') {
    delete state.selected[hold.id];
  } else if (state.selected[hold.id] === state.activeTool) {
    // Tapping an already-painted hold with the same tool toggles it off cleanly!
    delete state.selected[hold.id];
  } else {
    state.selected[hold.id] = state.activeTool;
  }
  redrawAllPanels();
  const r = state.selected[hold.id];
  showToast(r ? HOLD_ROLES[r].label : 'Removed hold', 850);
}

function renderSetterTools() {
  const isStartTool = ['start', 'start_l', 'start_r', 'start_2'].includes(state.activeTool);
  const isMoreTool = ['zone', 'foot', 'hand', 'erase', 'hide'].includes(state.activeTool);

  document.getElementById('tool-hold').setAttribute('aria-pressed', String(state.activeTool === 'hold'));
  document.getElementById('tool-start').setAttribute('aria-pressed', String(isStartTool));
  document.getElementById('tool-top').setAttribute('aria-pressed', String(state.activeTool === 'top'));
  document.getElementById('tool-more').setAttribute('aria-pressed', String(isMoreTool || state.openSubTray === 'more'));

  const startShortMap = { start: 'Start ▾', start_l: 'Left (L) ▾', start_r: 'Right (R) ▾', start_2: 'Match ▾' };
  document.getElementById('tool-start-label').textContent = startShortMap[state.startVariant] || 'Start ▾';

  const tray = document.getElementById('setter-sub-tray');
  if (!state.openSubTray) {
    tray.hidden = true;
    return;
  }
  tray.hidden = false;
  tray.innerHTML = '';

  const items = state.openSubTray === 'start'
    ? [
        { id: 'start',   label: 'Regular (S)', color: '#22c55e' },
        { id: 'start_l', label: 'Left (L)',    color: '#22c55e' },
        { id: 'start_r', label: 'Right (R)',   color: '#22c55e' },
        { id: 'start_2', label: 'Match (S2)',  color: '#22c55e' },
      ]
    : [
        { id: 'zone',  label: 'Zone (Z)',      color: '#c084fc' },
        { id: 'foot',  label: 'Foot Only (F)', color: '#fbbf24' },
        { id: 'hand',  label: 'Hand Only (H)', color: '#60a5fa' },
        { id: 'erase', label: 'Erase',         color: '#cbd5e1' },
        { id: 'hide',  label: 'Hide Ghost',    color: '#fb923c' },
      ];

  for (const it of items) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tool-btn';
    b.style.setProperty('--tool-col', it.color);
    b.setAttribute('aria-pressed', String(state.activeTool === it.id));
    b.innerHTML = `<span class="role-dot" style="background:${it.color}" aria-hidden="true"></span><span>${it.label}</span>`;
    b.addEventListener('click', () => {
      state.activeTool = it.id;
      if (state.openSubTray === 'start') state.startVariant = it.id;
      state.openSubTray = null;
      haptic(8);
      renderSetterTools();
    });
    tray.appendChild(b);
  }
}

function enterSetterMode(routeToEdit = null) {
  state.savedSnapshot = {
    activeRouteId: state.activeRouteId,
    selected: { ...state.selected },
  };
  state.settingMode = true;
  state.editingRouteId = routeToEdit ? routeToEdit.id : null;
  state.activeTool = 'hold';
  state.openSubTray = null;
  state.undoStack = [];
  syncUndoBtn();

  if (routeToEdit) {
    state.selected = { ...(routeToEdit.holds || {}) };
    state.draftCategory = routeToEdit.category || 'custom';
    state.draftTapeColor = routeToEdit.tapeColor || '#22c55e';
    document.getElementById('route-name').value = routeToEdit.name || '';
    document.getElementById('route-grade').value = String(routeToEdit.gradeIndex ?? 2);
    document.getElementById('route-notes').value = routeToEdit.notes || '';
    document.getElementById('route-tape-label').value = routeToEdit.tapeLabel || '';
  } else {
    state.selected = {};
    state.draftCategory = state.activeTab;
    state.draftTapeColor = '#22c55e';
    document.getElementById('route-name').value = '';
    document.getElementById('route-grade').value = '3'; // default 5級
    document.getElementById('route-notes').value = '';
    document.getElementById('route-tape-label').value = '';
  }

  document.getElementById('setter-dock-wrap').hidden = false;
  document.getElementById('routes-sheet').classList.add('is-hidden-for-setter');
  renderSetterTools();
  redrawAllPanels();
  showToast('Tap holds to add · Default is Hand & Foot', 2400);
}

function exitSetterMode(restorePrevious = true) {
  state.settingMode = false;
  state.openSubTray = null;
  if (state.lockCamera) {
    state.lockCamera = false;
    if (controls) controls.enabled = true;
    syncCameraLockUI();
  }
  document.getElementById('setter-dock-wrap').hidden = true;
  document.getElementById('routes-sheet').classList.remove('is-hidden-for-setter');

  if (restorePrevious && state.savedSnapshot) {
    state.activeRouteId = state.savedSnapshot.activeRouteId;
    state.selected = { ...state.savedSnapshot.selected };
    redrawAllPanels();
    renderActiveClimbHeader();
  }
  state.savedSnapshot = null;
}

function syncCameraLockUI() {
  const btn = document.getElementById('lock-cam-btn');
  btn.setAttribute('aria-pressed', String(state.lockCamera));
  document.getElementById('lock-cam-label').textContent = state.lockCamera ? 'Locked' : 'Lock';
}

// ============================================================================
// MOBILE 3-DETENT BOTTOM SHEET (Apple HIG / Material 3 Ergonomics)
// ============================================================================
function setSheetDetent(detent) {
  state.sheetDetent = detent;
  const sheet = document.getElementById('routes-sheet');
  sheet.dataset.detent = detent;
  sheet.style.removeProperty('--sheet-y');
  const btn = document.getElementById('sheet-toggle-btn');
  if (btn) btn.textContent = detent === 'peek' ? 'Routes ▴' : 'Map ▾';
}

function initBottomSheetGestures() {
  const sheet = document.getElementById('routes-sheet');
  const grab = document.getElementById('sheet-grab-area');
  let dragging = false;
  let startY = 0;
  let startOffsetPx = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;

  function detentOffsetPx(detent, sheetH) {
    if (detent === 'full') return 0;
    if (detent === 'half') return sheetH * 0.44;
    return Math.max(0, sheetH - 118);
  }

  grab.addEventListener('pointerdown', (e) => {
    if (isDesktopLayout()) return;
    dragging = true;
    grab.setPointerCapture(e.pointerId);
    sheet.classList.add('is-dragging');
    startY = e.clientY;
    lastY = e.clientY;
    lastT = performance.now();
    velocity = 0;
    startOffsetPx = detentOffsetPx(state.sheetDetent, sheet.offsetHeight);
  });

  grab.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const sheetH = sheet.offsetHeight;
    const maxOff = Math.max(0, sheetH - 118);
    const nextOff = Math.max(0, Math.min(maxOff, startOffsetPx + (e.clientY - startY)));
    sheet.style.setProperty('--sheet-y', `${nextOff}px`);
    const now = performance.now();
    const dt = Math.max(8, now - lastT);
    velocity = (e.clientY - lastY) / dt;
    lastY = e.clientY;
    lastT = now;
  });

  function finishDrag(e) {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('is-dragging');
    const dy = e.clientY - startY;
    if (Math.abs(dy) < 8) {
      // Tap on handle cycles half <-> peek
      setSheetDetent(state.sheetDetent === 'peek' ? 'half' : 'peek');
      return;
    }
    const sheetH = sheet.offsetHeight;
    const curOff = startOffsetPx + dy + velocity * 140;
    const stops = [
      { id: 'full', px: detentOffsetPx('full', sheetH) },
      { id: 'half', px: detentOffsetPx('half', sheetH) },
      { id: 'peek', px: detentOffsetPx('peek', sheetH) },
    ];
    stops.sort((a, b) => Math.abs(a.px - curOff) - Math.abs(b.px - curOff));
    setSheetDetent(stops[0].id);
  }

  grab.addEventListener('pointerup', finishDrag);
  grab.addEventListener('pointercancel', finishDrag);
  grab.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSheetDetent(state.sheetDetent === 'peek' ? 'half' : 'peek');
    }
  });

  document.getElementById('sheet-toggle-btn').addEventListener('click', () => {
    setSheetDetent(state.sheetDetent === 'peek' ? 'half' : 'peek');
  });
}

// ============================================================================
// CAMERA & THREE.JS STAGE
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
  const p = CAM_PRESETS[presetKey] || CAM_PRESETS.overview;
  state.focusedKey = presetKey;
  const tag = document.getElementById('focused-wall-tag');
  if (tag) tag.textContent = p.label;

  const aspect = camera ? camera.aspect : 1.5;
  const portraitScale = aspect < 0.78 ? 1.24 : 1.0;
  const targetVec = new THREE.Vector3(...p.target);
  const posVec = new THREE.Vector3(...p.pos);
  if (portraitScale > 1) {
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
      duration: 560,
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
  if (normal.dot(camera.position.clone().sub(hit.point)) < 0) normal.negate();
  const endTgt = hit.point.clone();
  const endPos = hit.point.clone().addScaledVector(normal, isCoarsePointer() ? 3.2 : 2.8);
  endPos.y = Math.max(0.9, endPos.y);
  camTween = {
    startTime: performance.now(),
    duration: 450,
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
  scene.background = new THREE.Color(0x090b10);
  scene.fog = new THREE.Fog(0x090b10, 22, 46);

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
    const meshes = Object.values(panelRuntime).filter((rt) => rt.holds.length > 0 && rt.mesh).map((rt) => rt.mesh);
    return raycaster.intersectObjects(meshes, false);
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    camTween = null;
    // Gently fold bottom sheet to Peek when user interacts with the 3D wall on mobile!
    if (!isDesktopLayout() && !state.settingMode && state.sheetDetent !== 'peek') {
      setSheetDetent('peek');
    }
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

    const now = performance.now();
    if (!state.settingMode && now - lastTap.time < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 32) {
      lastTap = { time: 0, x: 0, y: 0 };
      flyToPoint(hits[0]);
      haptic(10);
      return;
    }
    lastTap = { time: now, x: e.clientX, y: e.clientY };

    if (state.settingMode) {
      const pid = hits[0].object.userData.panelId;
      const hold = findHoldAtNorm(pid, hits[0].uv.x, 1.0 - hits[0].uv.y, pType);
      if (hold) applyHoldTap(hold);
    }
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
      if (statusEl) statusEl.textContent = `Loading climbing walls… ${loaded}/${entries.length}`;
      if (fillEl) fillEl.style.width = `${Math.round((loaded / entries.length) * 100)}%`;
    })
  );

  const overlay = document.getElementById('loader-overlay');
  if (overlay) {
    overlay.classList.add('is-done');
    setTimeout(() => { overlay.hidden = true; }, 300);
  }
}

// ============================================================================
// UNFOLDED 2D WALL STRIP + MOBILE PINCH-TO-ZOOM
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
        <feFuncR type="linear" slope="0.36"/>
        <feFuncG type="linear" slope="0.36"/>
        <feFuncB type="linear" slope="0.36"/>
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
  imDim.setAttribute('width', W); imDim.setAttribute('height', H);
  imDim.setAttribute('filter', `url(#${filtId})`);
  svg.appendChild(imDim);

  const imBright = document.createElementNS(ns, 'image');
  imBright.setAttribute('href', './' + pmeta.texture + '?' + ASSET_VER);
  imBright.setAttribute('width', W); imBright.setAttribute('height', H);
  imBright.setAttribute('mask', `url(#${maskId})`);
  svg.appendChild(imBright);

  const holdsG = document.createElementNS(ns, 'g');
  const tagsG = document.createElementNS(ns, 'g');

  for (const h of rt.holds) {
    if (state.hiddenHolds.has(h.id)) continue;
    const roleKey = state.selected[h.id];
    const roleInfo = roleKey ? (HOLD_ROLES[roleKey] || HOLD_ROLES.hold) : null;
    const ptsStr = h.polygon_norm.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(' ');
    if (roleInfo && useSpot) {
      const mp = document.createElementNS(ns, 'polygon');
      mp.setAttribute('points', ptsStr);
      mp.setAttribute('fill', 'white');
      maskEl.appendChild(mp);
    }

    const poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', ptsStr);
    poly.setAttribute('class', 'flat-poly');
    if (roleInfo) {
      poly.setAttribute('fill', roleInfo.color);
      poly.setAttribute('fill-opacity', '0.16');
      poly.setAttribute('stroke', roleInfo.color);
      poly.setAttribute('stroke-width', '4.2');
    } else if (state.showOutlines) {
      const isV = h.kind === 'volume';
      poly.setAttribute('fill', isV ? '#fbbf24' : '#94a3b8');
      poly.setAttribute('fill-opacity', '0.07');
      poly.setAttribute('stroke', isV ? '#fbbf24' : '#94a3b8');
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

    if (roleInfo && roleInfo.short) {
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', (h.centroid[0] * W).toFixed(1));
      txt.setAttribute('y', (h.centroid[1] * H).toFixed(1));
      txt.setAttribute('fill', roleInfo.color);
      txt.setAttribute('font-size', Math.max(22, Math.round(W * 0.026)));
      txt.setAttribute('class', 'flat-tag');
      txt.textContent = roleInfo.short;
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
  const prevX = host.scrollLeft;
  const prevY = host.scrollTop;
  host.innerHTML = '';
  const baseH = Math.max(360, host.clientHeight - 260);
  const wallH = Math.round(baseH * state.flatZoom);
  document.getElementById('flat-zoom-reset').textContent = `${Math.round(state.flatZoom * 100)}%`;

  const columns = [
    { id: 'col_wall_A',       label: 'Wall A',    panels: [['wall_A', wallH]] },
    { id: 'col_wall_B',       label: 'Wall B',    panels: [['wall_B', wallH]] },
    { id: 'col_wall_C_left',  label: 'B–C Cheek', panels: [['wall_C_left', wallH]] },
    { id: 'col_wall_C',       label: 'Wall C',    panels: [['wall_C', wallH]] },
    { id: 'col_wall_D_left',  label: 'D Left',    panels: [['wall_D_left', wallH]] },
    { id: 'col_wall_D',       label: 'Wall D',    panels: [['wall_D_upper', Math.round(wallH * 0.37)], ['wall_D_lower', Math.round(wallH * 0.61)]] },
    { id: 'col_wall_D_right', label: 'D Right',   panels: [['wall_D_right', wallH]] },
    { id: 'col_wall_E',       label: 'Wall E',    panels: [['wall_E', wallH]] },
    { id: 'col_wall_F',       label: 'Wall F',    panels: [['wall_F', wallH]] },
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
  host.scrollLeft = prevX;
  host.scrollTop = prevY;
}

function initFlatPinchZoom() {
  const host = document.getElementById('flat-host');
  let startDist = 0, startZoom = 1;
  host.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      startDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      startZoom = state.flatZoom;
    }
  }, { passive: true });
  host.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && startDist > 10) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const next = Math.max(0.65, Math.min(2.6, startZoom * (d / startDist)));
      if (Math.abs(next - state.flatZoom) > 0.06) {
        state.flatZoom = next;
        renderFlatStrip();
      }
    }
  }, { passive: true });
}

// ============================================================================
// WALL JUMP STRIP & MINIMAP
// ============================================================================
const wallJumpBtns = {};
const miniEls = {};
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

function buildWallJumpBar() {
  const bar = document.getElementById('wall-jump-bar');
  bar.innerHTML = '';
  const keys = [
    ['overview', 'All'], ['wall_A', 'A'], ['wall_B', 'B'], ['wall_C_left', 'B–C'],
    ['wall_C', 'C'], ['wall_D_left', 'D-L'], ['wall_D', 'D'], ['wall_D_right', 'D-R'],
    ['wall_E', 'E'], ['wall_F', 'F'],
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
    g.setAttribute('aria-label', `Focus ${WALL_LABELS[s.key] || s.label}`);
    const ptsStr = s.pts.map((p) => p.join(',')).join(' ');
    const hit = document.createElementNS(ns, 'polyline');
    hit.setAttribute('points', ptsStr); hit.setAttribute('fill', 'none');
    hit.setAttribute('stroke', 'transparent'); hit.setAttribute('stroke-width', '20');
    g.appendChild(hit);
    const line = document.createElementNS(ns, 'polyline');
    line.setAttribute('points', ptsStr); line.setAttribute('fill', 'none');
    line.setAttribute('stroke', s.color); line.setAttribute('stroke-width', '5');
    line.setAttribute('stroke-linecap', 'round'); line.setAttribute('stroke-linejoin', 'round');
    g.appendChild(line);
    const txt = document.createElementNS(ns, 'text');
    txt.setAttribute('x', s.lblPos[0]); txt.setAttribute('y', s.lblPos[1]);
    txt.setAttribute('text-anchor', 'middle'); txt.setAttribute('font-size', '10');
    txt.setAttribute('font-weight', '800'); txt.setAttribute('fill', '#eef4fc');
    txt.textContent = s.label;
    g.appendChild(txt);
    const go = () => flyCameraTo(s.key);
    g.addEventListener('click', go);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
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
  const cb = document.getElementById('toggle-minimap');
  if (cb) cb.checked = state.showMinimap;
  card.hidden = !(state.viewMode === '3d' && state.showMinimap && isDesktopLayout());
}

// ============================================================================
// SERVERLESS URL HASH ROUTE SHARING + QR CODE MODAL
// ============================================================================
function encodeRouteToUrl(routeObj) {
  const holdsArr = [];
  for (const [hid, role] of Object.entries(routeObj.holds || {})) {
    const m = hid.match(/^(.*)_(\d+)$/);
    if (!m) continue;
    const pc = PANEL_CODES[m[1]];
    const rc = (HOLD_ROLES[role] || HOLD_ROLES.hold).code;
    if (pc && rc) holdsArr.push(`${pc}.${parseInt(m[2], 10)}.${rc}`);
  }
  const payload = {
    n: (routeObj.name || 'Boulder').slice(0, 36),
    gi: Number(routeObj.gradeIndex ?? 2),
    f: routeObj.focus || 'wall_D',
    h: holdsArr,
  };
  if (routeObj.category === 'gym') payload.c = 'g';
  if (routeObj.tapeColor) payload.tc = routeObj.tapeColor;
  if (routeObj.tapeLabel) payload.tl = routeObj.tapeLabel;
  if (routeObj.notes) payload.d = routeObj.notes.slice(0, 64);
  if (routeObj.setterName && routeObj.setterName !== 'Guest') payload.s = routeObj.setterName.slice(0, 20);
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
    const p = JSON.parse(new TextDecoder().decode(bytes));
    const holds = {};
    for (const item of p.h || []) {
      const [pc, idxStr, rc] = String(item).split('.');
      const pid = CODE_TO_PANEL[pc];
      const role = CODE_TO_ROLE[rc] || 'hold';
      const num = parseInt(idxStr, 10);
      if (pid && Number.isFinite(num)) {
        holds[`${pid}_${String(num).padStart(3, '0')}`] = role;
      }
    }
    if (!Object.keys(holds).length) return null;
    const gInfo = getGradeInfo(Number(p.gi ?? 2));
    return {
      id: 'shared_' + Date.now(),
      name: String(p.n || 'Shared Boulder'),
      gradeIndex: gInfo.idx,
      grade: gInfo.short,
      category: p.c === 'g' ? 'gym' : 'custom',
      tapeColor: String(p.tc || ''),
      tapeLabel: String(p.tl || ''),
      notes: String(p.d || ''),
      focus: CAM_PRESETS[p.f] ? p.f : 'wall_D',
      setterName: String(p.s || 'Friend'),
      setterUid: null,
      holds,
      topCount: 0,
      zoneCount: 0,
      firstAscents: [],
      source: 'local',
    };
  } catch (_) {
    return null;
  }
}

function getGymRootUrl() {
  const u = new URL(window.location.href);
  u.hash = '';
  u.search = '';
  return u.toString();
}

function openQrModal(mode = 'route') {
  state.qrMode = mode;
  renderQrModal();
  document.getElementById('qr-modal').showModal();
}

function renderQrModal() {
  const isGym = state.qrMode === 'gym';
  document.getElementById('qr-mode-route').setAttribute('aria-pressed', String(!isGym));
  document.getElementById('qr-mode-gym').setAttribute('aria-pressed', String(isGym));

  const active = getActiveRoute();
  const url = isGym || !active ? getGymRootUrl() : encodeRouteToUrl(active);
  document.getElementById('share-url-input').value = url;
  document.getElementById('qr-svg-host').innerHTML = generateQrSvg(url, { size: 204 });
  document.getElementById('qr-caption').textContent = isGym
    ? 'Print or display at the gym entrance — climbers scan to open Custom & Gym Tape routes.'
    : `Scan to open "${active?.name || 'Boulder'}" (${getGradeInfo(active?.gradeIndex ?? 2).short}) directly on any phone.`;

  const nativeBtn = document.getElementById('native-share-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
}

// ============================================================================
// ROUTES DATA: CUSTOM (KYU->DAN) + GYM TAPE SETS + TOP/ZONE/FA TRACKING
// ============================================================================
function pickNearestHold(pid, tx, ty, minArea = 0.0008, maxArea = 0.05) {
  const holds = (state.data.panels[pid]?.holds || []).filter((h) => h.area_norm >= minArea && h.area_norm <= maxArea);
  let best = null, bestD = 999;
  for (const h of holds) {
    const d = Math.hypot(h.centroid[0] - tx, h.centroid[1] - ty);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
}

function buildHoldsMap(specs) {
  const out = {};
  for (const [p, x, y, role, mn = 0.0008, mx = 0.05] of specs) {
    const h = pickNearestHold(p, x, y, mn, mx);
    if (h) out[h.id] = role;
  }
  return out;
}

function buildSeedRoutes() {
  return [
    // --- CUSTOM TAB (Default! Sorted cleanly by Kyu -> Shodan -> Dan) ---
    {
      id: 'seed_c_7q',
      name: 'Wall A Slab Warmup',
      gradeIndex: 1, grade: '7級', category: 'custom',
      focus: 'wall_A', setterName: 'Home Gym', setterUid: null,
      notes: 'Clean jug ladder up vertical Wall A. Great warm-up — all marked holds are hand & foot OK.',
      holds: buildHoldsMap([
        ['wall_A', 0.30, 0.78, 'start'], ['wall_A', 0.36, 0.62, 'hold'],
        ['wall_A', 0.44, 0.48, 'hold'], ['wall_A', 0.42, 0.32, 'hold'],
        ['wall_A', 0.48, 0.18, 'top'],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },
    {
      id: 'seed_c_4q',
      name: 'E → F Corner Flow',
      gradeIndex: 4, grade: '4級', category: 'custom',
      focus: 'wall_E', setterName: 'Home Gym', setterUid: null,
      notes: 'Split start on Wall E, stem across the dihedral into vertical Wall F.',
      holds: buildHoldsMap([
        ['wall_E', 0.56, 0.74, 'start_l'], ['wall_E', 0.72, 0.72, 'start_r'],
        ['wall_E', 0.72, 0.54, 'hold'], ['wall_E', 0.82, 0.36, 'zone'],
        ['wall_F', 0.26, 0.54, 'hold'], ['wall_F', 0.40, 0.36, 'top'],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },
    {
      id: 'seed_c_2q',
      name: 'B → C Overhang Step',
      gradeIndex: 6, grade: '2級', category: 'custom',
      focus: 'wall_C_left', setterName: 'Home Gym', setterUid: null,
      notes: 'Climb out of Wall B, grab the green jug on the B–C cheek, and pull onto steeper Wall C.',
      holds: buildHoldsMap([
        ['wall_B', 0.66, 0.74, 'start'], ['wall_B', 0.78, 0.56, 'hold'],
        ['wall_C_left', 0.55, 0.42, 'zone', 0.0005, 0.08],
        ['wall_C', 0.16, 0.46, 'hold'], ['wall_C', 0.28, 0.30, 'hold'],
        ['wall_C', 0.42, 0.16, 'top'],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },
    {
      id: 'seed_c_1q',
      name: 'D-Prow Lip Break',
      gradeIndex: 7, grade: '1級', category: 'custom',
      focus: 'wall_D', setterName: 'Home Gym', setterUid: null,
      notes: 'Steep prow pull over the lip onto the overhanging headwall D. High heel hook helps!',
      holds: buildHoldsMap([
        ['wall_D_lower', 0.35, 0.88, 'foot', 0.0002, 0.004],
        ['wall_D_lower', 0.45, 0.72, 'start'], ['wall_D_lower', 0.52, 0.48, 'hold'],
        ['wall_D_lower', 0.66, 0.24, 'zone', 0.002, 0.06],
        ['wall_D_upper', 0.65, 0.78, 'hold'], ['wall_D_upper', 0.76, 0.50, 'top'],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },
    {
      id: 'seed_c_shodan',
      name: 'Prow Roof Direct',
      gradeIndex: 8, grade: '初段', category: 'custom',
      focus: 'wall_D', setterName: 'Home Gym', setterUid: null,
      notes: 'Compression start low on the prow straight through the center pinches to the high top.',
      holds: buildHoldsMap([
        ['wall_D_lower', 0.28, 0.76, 'start_l'], ['wall_D_lower', 0.58, 0.74, 'start_r'],
        ['wall_D_lower', 0.38, 0.52, 'hold'], ['wall_D_lower', 0.44, 0.26, 'zone'],
        ['wall_D_upper', 0.40, 0.64, 'hold'], ['wall_D_upper', 0.48, 0.28, 'top'],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },

    // --- GYM TAPE TAB (Physical taped sets currently marked on the wall!) ---
    {
      id: 'seed_g_6q',
      name: 'Green #6 · D-Left Circuit',
      gradeIndex: 2, grade: '6級', category: 'gym',
      tapeColor: '#22c55e', tapeLabel: 'Green #6',
      focus: 'wall_D_left', setterName: 'Wall Tape', setterUid: null,
      notes: 'Marked with green "6 / 6G" tape on the D-Left cheek. Hands & feet follow green tape.',
      holds: buildHoldsMap([
        ['wall_D_left', 0.56, 0.66, 'start', 0.0003, 0.03],
        ['wall_D_left', 0.74, 0.50, 'hold', 0.0003, 0.03],
        ['wall_D_left', 0.86, 0.34, 'hold', 0.0003, 0.03],
        ['wall_D_left', 0.78, 0.22, 'top', 0.0003, 0.03],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },
    {
      id: 'seed_g_5q',
      name: 'Blue #5 · Wall F Volumes',
      gradeIndex: 3, grade: '5級', category: 'gym',
      tapeColor: '#3b82f6', tapeLabel: 'Blue #5',
      focus: 'wall_F', setterName: 'Wall Tape', setterUid: null,
      notes: 'Marked with "5S" blue/green tape on Wall F lower volumes up to the purple sphere.',
      holds: buildHoldsMap([
        ['wall_F', 0.22, 0.76, 'start'], ['wall_F', 0.36, 0.64, 'hold'],
        ['wall_F', 0.30, 0.42, 'hold'], ['wall_F', 0.44, 0.24, 'top'],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },
    {
      id: 'seed_g_3q',
      name: 'Red #3 · D-Right Cube',
      gradeIndex: 5, grade: '3級', category: 'gym',
      tapeColor: '#ef4444', tapeLabel: 'Red #3',
      focus: 'wall_D_right', setterName: 'Wall Tape', setterUid: null,
      notes: 'Marked with red "3 / 3G" tape climbing across the blue spike & D-Right wing.',
      holds: buildHoldsMap([
        ['wall_D_right', 0.72, 0.68, 'start', 0.0003, 0.04],
        ['wall_D_right', 0.68, 0.46, 'hold', 0.0003, 0.04],
        ['wall_D_right', 0.48, 0.34, 'hold', 0.0003, 0.04],
        ['wall_D_right', 0.46, 0.22, 'top', 0.0003, 0.04],
      ]),
      topCount: 0, zoneCount: 0, firstAscents: [], source: 'seed',
    },
  ];
}

function loadInitialRoutes() {
  const seeds = buildSeedRoutes();
  let savedLocal = [];
  try {
    const raw = JSON.parse(localStorage.getItem(ROUTES_KEY) || 'null');
    if (Array.isArray(raw)) savedLocal = raw;
  } catch (_) {}

  const byId = new Map();
  for (const r of seeds) byId.set(r.id, r);
  for (const r of savedLocal) byId.set(r.id, r);
  state.routes = sortRoutes([...byId.values()]);
}

function mergeCloudRoutes(cloudList) {
  const byId = new Map();
  for (const r of state.routes) {
    if (r.source !== 'cloud') byId.set(r.id, r);
  }
  for (const cr of cloudList) byId.set(cr.id, cr);
  state.routes = sortRoutes([...byId.values()]);
  renderRouteLists();
  renderActiveClimbHeader();
}

function sortRoutes(list) {
  return [...list].sort((a, b) => (a.gradeIndex - b.gradeIndex) || String(a.name).localeCompare(String(b.name)));
}

function getActiveRoute() {
  return state.routes.find((r) => r.id === state.activeRouteId) || null;
}

function getAscentStatus(routeId) {
  return state.ascents[routeId]?.status || 'none';
}

async function toggleAscent(kind) {
  const route = getActiveRoute();
  if (!route) return;

  const prev = getAscentStatus(route.id);
  let next = prev;
  if (kind === 'zone') {
    next = prev === 'zone' ? 'none' : (prev === 'top' ? 'zone' : 'zone');
  } else if (kind === 'top') {
    next = prev === 'top' ? 'none' : 'top';
  }

  haptic(next === 'top' ? 22 : 14);
  state.ascents[route.id] = {
    status: next,
    zonedAt: next === 'zone' || next === 'top' ? (state.ascents[route.id]?.zonedAt || Date.now()) : null,
    toppedAt: next === 'top' ? Date.now() : null,
  };
  saveLocalAscents();

  // Local optimistic counts + First Ascent (top-3) credit even in Guest mode!
  const me = getCurrentIdentity();
  const fas = Array.isArray(route.firstAscents) ? [...route.firstAscents] : [];
  let claimedRank = 0;

  if (prev !== 'top' && next === 'top') {
    route.topCount = (route.topCount || 0) + 1;
    if (fas.length < 3 && !fas.some((e) => e.uid === me.uid && e.name === me.name)) {
      fas.push({ uid: me.uid, name: me.name, photo: me.photo, at: Date.now() });
      route.firstAscents = fas;
      claimedRank = fas.length;
    }
  } else if (prev === 'top' && next !== 'top') {
    route.topCount = Math.max(0, (route.topCount || 0) - 1);
  }

  if (prev === 'none' && (next === 'zone' || next === 'top')) {
    route.zoneCount = (route.zoneCount || 0) + 1;
  } else if (prev !== 'none' && next === 'none') {
    route.zoneCount = Math.max(0, (route.zoneCount || 0) - 1);
  }

  saveLocalRoutes();
  renderActiveClimbHeader();
  renderRouteLists();
  renderAccountModalStats();

  if (next === 'top') {
    const badge = claimedRank === 1 ? ' · 🏆 First Ascent!' : claimedRank > 1 ? ` · #${claimedRank} Top!` : '';
    showToast(`Topped ${route.name}${badge}`, 2400);
  } else if (next === 'zone') {
    showToast(`Zoned ${route.name}`, 1500);
  } else {
    showToast('Cleared ascent mark', 1200);
  }

  // Sync seamlessly to Firestore if signed into Google
  if (state.cloudUser && isCloudReady()) {
    const res = await syncAscentToCloud(route, prev, next);
    if (res) {
      route.topCount = res.topCount;
      route.zoneCount = res.zoneCount;
      route.firstAscents = res.firstAscents;
      renderActiveClimbHeader();
      renderRouteLists();
    }
  }
}

function selectRoute(route, { collapseSheetOnMobile = true, fly = true } = {}) {
  state.activeRouteId = route.id;
  state.selected = { ...(route.holds || {}) };
  redrawAllPanels();
  renderActiveClimbHeader();
  renderRouteLists();
  if (fly && route.focus) flyCameraTo(route.focus);
  if (collapseSheetOnMobile && !isDesktopLayout()) {
    setSheetDetent('peek');
  }
}

// ============================================================================
// UI RENDERING: ACTIVE CLIMB BAR, KYU/DAN TABS, ROUTE LISTS & ACCOUNT
// ============================================================================
function renderActiveClimbHeader() {
  const r = getActiveRoute();
  const badge = document.getElementById('active-grade-badge');
  const nameEl = document.getElementById('active-route-name');
  const subEl = document.getElementById('active-route-sub');
  const notesEl = document.getElementById('active-route-notes');
  const faEl = document.getElementById('active-fa-chips');
  const zoneBtn = document.getElementById('btn-log-zone');
  const topBtn = document.getElementById('btn-log-top');
  const editBtn = document.getElementById('detail-edit-btn');

  if (!r) {
    badge.className = 'grade-badge grade-6q';
    badge.textContent = '—';
    nameEl.textContent = 'Pick a boulder';
    subEl.textContent = 'Choose from Custom or Gym Tape below';
    notesEl.textContent = 'Tap any route in the list to light up its holds in 3D.';
    faEl.innerHTML = '';
    zoneBtn.setAttribute('aria-pressed', 'false');
    topBtn.setAttribute('aria-pressed', 'false');
    editBtn.hidden = true;
    return;
  }

  const g = getGradeInfo(r.gradeIndex);
  badge.className = `grade-badge ${g.cls}`;
  badge.textContent = g.short;
  nameEl.textContent = r.name;

  const wallTxt = WALL_LABELS[r.focus] || 'Gym';
  const tapeHtml = r.category === 'gym' && r.tapeLabel
    ? `<span class="tape-swatch"><span class="tape-dot" style="background:${escapeHtml(r.tapeColor || '#22c55e')}"></span>${escapeHtml(r.tapeLabel)}</span>`
    : '';
  subEl.innerHTML = `${tapeHtml}<span>${escapeHtml(wallTxt)}</span> · <span>by ${escapeHtml(r.setterName || 'Guest')}</span>`;

  notesEl.textContent = r.notes || 'All marked holds are hand & foot OK unless tagged otherwise.';

  // First Ascent (FA) podium chips
  const fas = Array.isArray(r.firstAscents) ? r.firstAscents : [];
  if (fas.length > 0) {
    const medals = ['FA', '#2', '#3'];
    faEl.innerHTML = fas.slice(0, 3).map((f, i) =>
      `<span class="fa-chip" title="First ascent credit"><span>${medals[i]}</span><span>${escapeHtml(f.name)}</span></span>`
    ).join('');
  } else {
    faEl.innerHTML = `<span class="active-climb-sub">First Ascent open — be first to top!</span>`;
  }

  const st = getAscentStatus(r.id);
  const isZoned = st === 'zone' || st === 'top';
  const isTopped = st === 'top';
  zoneBtn.setAttribute('aria-pressed', String(isZoned));
  topBtn.setAttribute('aria-pressed', String(isTopped));
  document.getElementById('btn-zone-label').textContent = isZoned ? 'Zoned' : 'Zone';
  document.getElementById('btn-top-label').textContent = isTopped ? 'Topped' : 'Top';

  // Owner or local route can be edited
  const me = getCurrentIdentity();
  const canEdit = r.source !== 'cloud' || (r.setterUid && r.setterUid === me.uid);
  editBtn.hidden = !canEdit;
}

function buildFilterChips(containerId) {
  const el = document.getElementById(containerId);
  const filters = [
    { id: 'all',  label: 'All' },
    { id: 'beg',  label: '8–6級' },
    { id: 'mid',  label: '5–3級' },
    { id: 'adv',  label: '2–1級' },
    { id: 'dan',  label: '初段+' },
    { id: 'todo', label: 'Unsent' },
  ];
  el.innerHTML = '';
  for (const f of filters) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'filter-chip';
    b.textContent = f.label;
    b.setAttribute('aria-pressed', String(state.gradeFilter === f.id));
    b.addEventListener('click', () => {
      state.gradeFilter = f.id;
      renderRouteLists();
    });
    el.appendChild(b);
  }
}

function renderSingleRouteList(category, listElId, filterElId) {
  buildFilterChips(filterElId);
  const ul = document.getElementById(listElId);
  ul.innerHTML = '';

  const filtered = state.routes.filter((r) => {
    if (r.category !== category) return false;
    const g = getGradeInfo(r.gradeIndex);
    if (state.gradeFilter === 'todo') return getAscentStatus(r.id) !== 'top';
    if (state.gradeFilter !== 'all') return g.band === state.gradeFilter;
    return true;
  });

  if (!filtered.length) {
    const li = document.createElement('li');
    li.className = 'active-climb-sub';
    li.style.padding = '0.75rem 0.25rem';
    li.textContent = category === 'gym'
      ? 'No gym tape routes match this filter. Tap "+ Create" to add one.'
      : 'No custom boulders match this filter yet.';
    ul.appendChild(li);
    return;
  }

  for (const r of filtered) {
    const g = getGradeInfo(r.gradeIndex);
    const st = getAscentStatus(r.id);
    const fa = r.firstAscents?.[0];
    const wallTxt = WALL_LABELS[r.focus] || 'Gym';

    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'route-card-btn' + (state.activeRouteId === r.id ? ' is-active' : '');

    const statusHtml = st === 'top'
      ? `<span class="status-pill is-top"><span aria-hidden="true">✓</span>Top</span>`
      : st === 'zone'
        ? `<span class="status-pill is-zone"><span aria-hidden="true">◈</span>Zone</span>`
        : `<span class="status-pill is-open">${Object.keys(r.holds || {}).length}h</span>`;

    const tapeDot = r.category === 'gym' && r.tapeColor
      ? `<span class="tape-dot" style="background:${escapeHtml(r.tapeColor)}" aria-hidden="true"></span>`
      : '';
    const faBit = fa ? ` · FA: ${escapeHtml(fa.name)}` : '';

    btn.innerHTML = `
      <span class="route-card-main">
        <span class="grade-badge ${g.cls}">${escapeHtml(g.short)}</span>
        <span class="route-card-text">
          <span class="route-card-name">${escapeHtml(r.name)}</span>
          <span class="route-card-sub">${tapeDot}<span>${escapeHtml(wallTxt)}</span><span>· ${escapeHtml(r.setterName || 'Guest')}${faBit}</span></span>
        </span>
      </span>
      ${statusHtml}
    `;
    btn.addEventListener('click', () => selectRoute(r));
    li.appendChild(btn);
    ul.appendChild(li);
  }
}

function renderRouteLists() {
  renderSingleRouteList('custom', 'route-list-custom', 'filter-custom');
  renderSingleRouteList('gym', 'route-list-gym', 'filter-gym');
}

// Accessible Tabs (`tabs` guide: aria-selected, focusgroupstart, hidden="until-found", beforematch, arrow keys)
function initCategoryTabs() {
  const tablist = document.getElementById('category-tablist');
  const tabs = [
    { id: 'custom', tab: document.getElementById('tab-custom'), panel: document.getElementById('panel-custom') },
    { id: 'gym',    tab: document.getElementById('tab-gym'),    panel: document.getElementById('panel-gym') },
  ];

  function activateTab(targetId) {
    state.activeTab = targetId;
    for (const item of tabs) {
      const selected = item.id === targetId;
      item.tab.setAttribute('aria-selected', String(selected));
      item.tab.toggleAttribute('focusgroupstart', selected);
      if (selected) item.panel.removeAttribute('hidden');
      else item.panel.setAttribute('hidden', 'until-found');
    }
  }

  for (const item of tabs) {
    item.tab.addEventListener('click', () => activateTab(item.id));
    item.panel.addEventListener('beforematch', () => activateTab(item.id));
  }

  // Keyboard arrow fallback for browsers without native focusgroup
  tablist.addEventListener('keydown', (e) => {
    const idx = tabs.findIndex((t) => t.tab === document.activeElement);
    if (idx === -1) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next !== -1) {
      e.preventDefault();
      tabs[next].tab.focus();
      activateTab(tabs[next].id);
    }
  });
}

// ============================================================================
// ACCOUNT, GUEST CACHE & OPTIONAL GOOGLE CLOUD SYNC UI
// ============================================================================
function renderAccountUI() {
  const user = state.cloudUser;
  const topAvatar = document.getElementById('top-avatar');
  const topLabel = document.getElementById('top-account-label');
  const badge = document.getElementById('cloud-status-badge');
  const hint = document.getElementById('account-sync-hint');
  const guestBlock = document.getElementById('guest-name-block');
  const signedInBlock = document.getElementById('google-signed-in-block');
  const signInBlock = document.getElementById('google-signin-block');
  const signInBtn = document.getElementById('google-signin-btn');

  if (user) {
    topLabel.textContent = user.displayName.split(' ')[0];
    topAvatar.innerHTML = user.photoURL
      ? `<img src="${escapeHtml(user.photoURL)}" alt="" referrerpolicy="no-referrer">`
      : escapeHtml(user.displayName.charAt(0).toUpperCase());
    badge.textContent = 'Google Cloud Synced';
    badge.classList.add('is-live');
    hint.textContent = 'Free Spark Tier';
    guestBlock.hidden = true;
    signedInBlock.hidden = false;
    signInBlock.hidden = true;
    document.getElementById('modal-user-name').textContent = user.displayName;
    document.getElementById('modal-avatar').innerHTML = topAvatar.innerHTML;
  } else {
    const gName = state.guestProfile.name || 'Guest';
    topLabel.textContent = gName;
    topAvatar.textContent = gName.charAt(0).toUpperCase();
    document.getElementById('guest-name-input').value = gName === 'Guest' ? '' : gName;

    const configured = isCloudConfigured() && isCloudReady();
    badge.textContent = configured ? 'Guest · Cloud Ready' : 'Guest Cache';
    badge.classList.toggle('is-live', configured);
    hint.textContent = configured ? 'Optional sign-in' : 'Saved on this device';
    guestBlock.hidden = false;
    signedInBlock.hidden = true;
    signInBlock.hidden = false;
    signInBtn.disabled = !configured;
    signInBtn.querySelector('span').textContent = configured
      ? 'Continue with Google (Optional)'
      : 'Connect Firebase Below to Enable Google Sign-In';
  }
  renderAccountModalStats();
}

function renderAccountModalStats() {
  let tops = 0, zones = 0, fas = 0;
  for (const v of Object.values(state.ascents)) {
    if (v.status === 'top') { tops++; zones++; }
    else if (v.status === 'zone') zones++;
  }
  const me = getCurrentIdentity();
  for (const r of state.routes) {
    if ((r.firstAscents || []).some((f) => f.uid === me.uid && f.name === me.name)) fas++;
  }
  document.getElementById('prof-tops').textContent = String(tops);
  document.getElementById('prof-zones').textContent = String(zones);
  document.getElementById('prof-fas').textContent = String(fas);
}

async function handleGoogleAuthChange(user) {
  state.cloudUser = user;
  renderAccountUI();
  if (isCloudReady()) {
    try {
      const cloudRoutes = await fetchCloudRoutes();
      mergeCloudRoutes(cloudRoutes);
      if (user) {
        const cloudAscents = await fetchUserAscents(user.uid);
        // Merge local guest ascents seamlessly with Google account ascents (never lose guest sends!)
        for (const [rid, localVal] of Object.entries(state.ascents)) {
          if (!cloudAscents[rid] && localVal.status !== 'none') {
            const route = state.routes.find((r) => r.id === rid);
            if (route) await syncAscentToCloud(route, 'none', localVal.status);
          }
        }
        state.ascents = { ...state.ascents, ...cloudAscents };
        saveLocalAscents();
        renderActiveClimbHeader();
        renderRouteLists();
        renderAccountModalStats();
        showToast(`Signed in as ${user.displayName}`, 2200);
      }
    } catch (err) {
      console.warn('Cloud sync warning:', err);
    }
  }
}

// ============================================================================
// MODALS, COPY BUTTON (`copy-button` guide) & LIGHT-DISMISS FALLBACK
// ============================================================================
function attachLightDismissFallback(dialog) {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside = rect.top <= event.clientY && event.clientY <= rect.top + rect.height &&
                   rect.left <= event.clientX && event.clientX <= rect.left + rect.width;
    if (!inside) dialog.close();
  });
}

function initCopyButtons() {
  const timers = new WeakMap();
  let lastMessage = '';

  function legacyCopy(text) {
    const prev = document.activeElement;
    const f = Object.assign(document.createElement('textarea'), { value: text });
    f.setAttribute('readonly', '');
    f.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
    document.body.append(f);
    f.select();
    try { return document.execCommand('copy'); } finally { f.remove(); prev?.focus({ preventScroll: true }); }
  }

  function report(button, ok) {
    const tip = button.nextElementSibling;
    clearTimeout(timers.get(button));
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');
    let msg = ok ? 'Copied' : 'Copy failed';
    if (msg === lastMessage) msg += '\u00A0';
    lastMessage = msg;
    if (tip) tip.textContent = '';
    void button.offsetWidth;
    button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    requestAnimationFrame(() => { if (tip) tip.textContent = msg; });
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
      report(button, legacyCopy(text));
    }
  }

  if ('CommandEvent' in window) {
    document.addEventListener('command', (e) => {
      if (e.command === '--copy') copy(e.source, e.target);
    }, true);
  } else {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented) return;
      const btn = e.target.closest('button[command="--copy"]');
      if (!btn) return;
      const target = document.getElementById(btn.getAttribute('commandfor'));
      if (target) copy(btn, target);
    });
  }
}

function populateSaveModalControls() {
  const gradeSel = document.getElementById('route-grade');
  gradeSel.innerHTML = GRADES.map((g) => `<option value="${g.idx}">${escapeHtml(g.label)}</option>`).join('');

  const picker = document.getElementById('tape-color-picker');
  picker.innerHTML = '';
  for (const tc of TAPE_COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tape-opt';
    b.style.background = tc.hex;
    b.setAttribute('aria-label', `${tc.name} tape`);
    b.setAttribute('aria-pressed', String(state.draftTapeColor === tc.hex));
    b.addEventListener('click', () => {
      state.draftTapeColor = tc.hex;
      for (const el of picker.querySelectorAll('button')) el.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-pressed', 'true');
    });
    picker.appendChild(b);
  }
}

function syncSaveModalCategoryUI() {
  const isGym = state.draftCategory === 'gym';
  document.getElementById('cat-pick-custom').setAttribute('aria-pressed', String(!isGym));
  document.getElementById('cat-pick-gym').setAttribute('aria-pressed', String(isGym));
  document.getElementById('tape-fields-wrap').hidden = !isGym;
}

function openSaveModal() {
  if (Object.keys(state.selected).length === 0) {
    showToast('Tap at least one hold on the wall first', 1800);
    return;
  }
  syncSaveModalCategoryUI();
  const me = getCurrentIdentity();
  document.getElementById('setter-credit-preview').textContent = me.isCloud
    ? `Publishing to Google Cloud as ${me.name}`
    : `Saving locally as ${me.name} (sign in anytime to sync)`;
  document.getElementById('save-modal-title').textContent = state.editingRouteId ? 'Update Boulder' : 'Publish Boulder';
  document.getElementById('save-delete-btn').hidden = !state.editingRouteId;
  document.getElementById('save-modal').showModal();
}

function detectPrimaryWallFromHolds(holdsMap) {
  const counts = {};
  for (const hid of Object.keys(holdsMap)) {
    const pid = hid.replace(/_\d+$/, '');
    const key = (pid === 'wall_D_lower' || pid === 'wall_D_upper') ? 'wall_D' : pid;
    counts[key] = (counts[key] || 0) + 1;
  }
  let best = 'wall_D', bestN = 0;
  for (const [k, n] of Object.entries(counts)) {
    if (n > bestN && CAM_PRESETS[k]) { best = k; bestN = n; }
  }
  return best;
}

async function confirmSaveRoute() {
  const gradeIndex = Number(document.getElementById('route-grade').value || 2);
  const gInfo = getGradeInfo(gradeIndex);
  const name = document.getElementById('route-name').value.trim() || `${gInfo.short} Boulder`;
  const notes = document.getElementById('route-notes').value.trim();
  const tapeLabel = document.getElementById('route-tape-label').value.trim();
  const focus = detectPrimaryWallFromHolds(state.selected);
  const me = getCurrentIdentity();

  const existing = state.editingRouteId ? state.routes.find((r) => r.id === state.editingRouteId) : null;
  let savedRoute;

  if (existing) {
    existing.name = name;
    existing.gradeIndex = gInfo.idx;
    existing.grade = gInfo.short;
    existing.category = state.draftCategory;
    existing.tapeColor = state.draftCategory === 'gym' ? state.draftTapeColor : '';
    existing.tapeLabel = state.draftCategory === 'gym' ? tapeLabel : '';
    existing.notes = notes;
    existing.focus = focus;
    existing.holds = { ...state.selected };
    savedRoute = existing;
  } else {
    savedRoute = {
      id: 'r_' + Date.now(),
      name,
      gradeIndex: gInfo.idx,
      grade: gInfo.short,
      category: state.draftCategory,
      tapeColor: state.draftCategory === 'gym' ? state.draftTapeColor : '',
      tapeLabel: state.draftCategory === 'gym' ? tapeLabel : '',
      notes,
      focus,
      holds: { ...state.selected },
      setterUid: me.isCloud ? me.uid : null,
      setterName: me.name,
      setterPhoto: me.photo,
      topCount: 0,
      zoneCount: 0,
      firstAscents: [],
      source: 'local',
    };
    state.routes.push(savedRoute);
  }

  // Publish directly to Firestore if signed into Google!
  if (me.isCloud && isCloudReady()) {
    try {
      const cloudId = await saveCloudRoute(savedRoute);
      if (cloudId) {
        savedRoute.id = cloudId;
        savedRoute.source = 'cloud';
        savedRoute.setterUid = me.uid;
      }
    } catch (err) {
      console.warn('Cloud publish failed, kept in local cache:', err);
      showToast('Saved locally (cloud offline)', 2200);
    }
  }

  state.routes = sortRoutes(state.routes);
  saveLocalRoutes();
  document.getElementById('save-modal').close();
  exitSetterMode(false);

  // Switch active tab to the published category & select the climb!
  document.getElementById(savedRoute.category === 'gym' ? 'tab-gym' : 'tab-custom').click();
  selectRoute(savedRoute, { collapseSheetOnMobile: true, fly: true });
  haptic(20);
  showToast(`Published "${savedRoute.name}" (${gInfo.short})`, 2200);
}

// ============================================================================
// VIEW MODE TOGGLE & BOOTSTRAP
// ============================================================================
function setViewMode(mode) {
  state.viewMode = mode;
  const isFlat = mode === 'flat';
  document.getElementById('view-3d-btn').setAttribute('aria-pressed', String(!isFlat));
  document.getElementById('view-flat-btn').setAttribute('aria-pressed', String(isFlat));
  document.getElementById('gl-host').hidden = isFlat;
  document.getElementById('flat-host').hidden = !isFlat;
  document.getElementById('flat-zoom-bar').hidden = !isFlat;
  document.getElementById('lock-cam-btn').hidden = isFlat;
  syncMinimapVisibility();
  if (isFlat) {
    renderFlatStrip();
    if (state.focusedKey !== 'overview') scrollToFlatWall(state.focusedKey);
  }
}

async function boot() {
  loadLocalStore();
  buildWallJumpBar();
  buildMinimap();
  populateSaveModalControls();
  initCategoryTabs();
  initBottomSheetGestures();
  initCopyButtons();
  initFlatPinchZoom();
  initThree();
  syncMinimapVisibility();

  const saveModal = document.getElementById('save-modal');
  const qrModal = document.getElementById('qr-modal');
  const accountModal = document.getElementById('account-modal');
  attachLightDismissFallback(saveModal);
  attachLightDismissFallback(qrModal);
  attachLightDismissFallback(accountModal);

  const resp = await fetch(`./gym_data.json?${ASSET_VER}`);
  state.data = await resp.json();
  await loadGymInto3D(state.data);

  loadInitialRoutes();
  renderAccountUI();

  // Check if climber scanned a route QR / opened a shared #r=... link!
  const shared = decodeRouteFromHash();
  if (shared) {
    state.routes = sortRoutes([shared, ...state.routes]);
    document.getElementById(shared.category === 'gym' ? 'tab-gym' : 'tab-custom').click();
    selectRoute(shared, { collapseSheetOnMobile: true, fly: true });
    showToast(`Opened "${shared.name}" (${shared.grade})`, 2600);
  } else {
    // QR-Scan-First default: Custom tab open in half-sheet on mobile, showing first route in 3D above!
    const defaultRoute = state.routes.find((r) => r.category === 'custom' && r.gradeIndex === 7) || state.routes[0];
    if (defaultRoute) {
      selectRoute(defaultRoute, { collapseSheetOnMobile: false, fly: false });
    }
    flyCameraTo('overview');
    if (!isDesktopLayout()) setSheetDetent('half');
  }

  // Initialize optional Google Cloud / Firebase Spark sync in background (zero blocking!)
  initCloud({ onAuthChange: handleGoogleAuthChange }).then(() => renderAccountUI());

  // Top HUD actions
  document.getElementById('view-3d-btn').addEventListener('click', () => setViewMode('3d'));
  document.getElementById('view-flat-btn').addEventListener('click', () => setViewMode('flat'));
  document.getElementById('reset-cam-btn').addEventListener('click', () => {
    setViewMode('3d');
    flyCameraTo('overview');
  });
  document.getElementById('top-qr-btn').addEventListener('click', () => openQrModal('route'));
  document.getElementById('detail-share-btn').addEventListener('click', () => openQrModal('route'));
  document.getElementById('account-open-btn').addEventListener('click', () => {
    renderAccountUI();
    accountModal.showModal();
  });

  // One-tap Zone & Top ascent tracking
  document.getElementById('btn-log-zone').addEventListener('click', () => toggleAscent('zone'));
  document.getElementById('btn-log-top').addEventListener('click', () => toggleAscent('top'));

  // Create & Edit route entry
  document.getElementById('create-route-btn').addEventListener('click', () => enterSetterMode(null));
  document.getElementById('detail-edit-btn').addEventListener('click', () => {
    const r = getActiveRoute();
    if (r) enterSetterMode(r);
  });

  // Simplified Setter Dock tool buttons (Hold · Start ▾ · Top · More ▾)
  document.getElementById('tool-hold').addEventListener('click', () => {
    state.activeTool = 'hold';
    state.openSubTray = null;
    haptic(8);
    renderSetterTools();
  });
  document.getElementById('tool-start').addEventListener('click', () => {
    const alreadyStart = ['start', 'start_l', 'start_r', 'start_2'].includes(state.activeTool);
    state.activeTool = state.startVariant;
    state.openSubTray = (state.openSubTray === 'start') ? null : (alreadyStart ? 'start' : 'start');
    haptic(8);
    renderSetterTools();
  });
  document.getElementById('tool-top').addEventListener('click', () => {
    state.activeTool = 'top';
    state.openSubTray = null;
    haptic(8);
    renderSetterTools();
  });
  document.getElementById('tool-more').addEventListener('click', () => {
    state.openSubTray = state.openSubTray === 'more' ? null : 'more';
    haptic(8);
    renderSetterTools();
  });

  document.getElementById('lock-cam-btn').addEventListener('click', () => {
    state.lockCamera = !state.lockCamera;
    if (controls) controls.enabled = !state.lockCamera;
    syncCameraLockUI();
    haptic(10);
    showToast(state.lockCamera ? 'Camera locked for tapping' : 'Camera unlocked', 1300);
  });
  document.getElementById('undo-btn').addEventListener('click', undoLastEdit);
  document.getElementById('setter-cancel-btn').addEventListener('click', () => exitSetterMode(true));
  document.getElementById('setter-save-btn').addEventListener('click', openSaveModal);

  // Save Modal controls
  document.getElementById('save-modal-close').addEventListener('click', () => saveModal.close());
  document.getElementById('cat-pick-custom').addEventListener('click', () => { state.draftCategory = 'custom'; syncSaveModalCategoryUI(); });
  document.getElementById('cat-pick-gym').addEventListener('click', () => { state.draftCategory = 'gym'; syncSaveModalCategoryUI(); });
  document.getElementById('save-confirm-btn').addEventListener('click', confirmSaveRoute);
  document.getElementById('save-delete-btn').addEventListener('click', async () => {
    const idx = state.routes.findIndex((r) => r.id === state.editingRouteId);
    if (idx !== -1) {
      const removed = state.routes.splice(idx, 1)[0];
      if (removed.source === 'cloud' && state.cloudUser) {
        try { await deleteCloudRoute(removed.id); } catch (_) {}
      }
      saveLocalRoutes();
      saveModal.close();
      exitSetterMode(false);
      if (state.routes[0]) selectRoute(state.routes[0], { collapseSheetOnMobile: false, fly: false });
      else { state.activeRouteId = null; state.selected = {}; redrawAllPanels(); renderActiveClimbHeader(); }
      renderRouteLists();
      showToast(`Deleted "${removed.name}"`);
    }
  });

  // QR Modal controls
  document.getElementById('qr-modal-close').addEventListener('click', () => qrModal.close());
  document.getElementById('qr-mode-route').addEventListener('click', () => { state.qrMode = 'route'; renderQrModal(); });
  document.getElementById('qr-mode-gym').addEventListener('click', () => { state.qrMode = 'gym'; renderQrModal(); });
  document.getElementById('native-share-btn').addEventListener('click', async () => {
    const url = document.getElementById('share-url-input').value;
    const active = getActiveRoute();
    const title = state.qrMode === 'gym' ? 'Open Climb 3D Gym' : `${active?.name || 'Boulder'} (${active?.grade || ''})`;
    try { await navigator.share({ title, url }); } catch (_) {}
  });

  // Account & Optional Google Sign-In controls
  document.getElementById('account-modal-close').addEventListener('click', () => accountModal.close());
  document.getElementById('guest-name-save').addEventListener('click', () => {
    const val = document.getElementById('guest-name-input').value.trim() || 'Guest';
    state.guestProfile.name = val.slice(0, 32);
    saveGuestProfile();
    renderAccountUI();
    showToast(`Display name set to ${state.guestProfile.name}`, 1600);
  });
  document.getElementById('google-signin-btn').addEventListener('click', async () => {
    try {
      await signInWithGoogle();
      accountModal.close();
    } catch (err) {
      showToast(err.message || 'Sign-in canceled', 2600);
    }
  });
  document.getElementById('google-signout-btn').addEventListener('click', async () => {
    await signOutGoogle();
    showToast('Switched back to Guest mode');
  });
  document.getElementById('cloud-refresh-btn').addEventListener('click', async () => {
    const list = await fetchCloudRoutes();
    mergeCloudRoutes(list);
    showToast('Synced with Google Cloud');
  });
  document.getElementById('firebase-cfg-save').addEventListener('click', async () => {
    try {
      const parsed = JSON.parse(document.getElementById('firebase-cfg-input').value.trim());
      saveRuntimeFirebaseConfig(parsed);
      const res = await initCloud({ onAuthChange: handleGoogleAuthChange });
      renderAccountUI();
      showToast(res.connected ? 'Connected to Firebase Spark!' : 'Config saved (check values)', 2600);
    } catch (err) {
      showToast('Invalid JSON config: ' + err.message, 2800);
    }
  });
  document.getElementById('firebase-cfg-clear').addEventListener('click', () => {
    clearRuntimeFirebaseConfig();
    state.cloudUser = null;
    renderAccountUI();
    showToast('Disconnected cloud config');
  });

  // 2D Zoom controls
  document.getElementById('flat-zoom-in').addEventListener('click', () => { state.flatZoom = Math.min(2.6, state.flatZoom * 1.25); renderFlatStrip(); });
  document.getElementById('flat-zoom-out').addEventListener('click', () => { state.flatZoom = Math.max(0.65, state.flatZoom / 1.25); renderFlatStrip(); });
  document.getElementById('flat-zoom-reset').addEventListener('click', () => { state.flatZoom = 1.0; renderFlatStrip(); });

  // Display Settings toggles
  document.getElementById('toggle-spotlight').addEventListener('change', (e) => { state.spotlight = e.target.checked; redrawAllPanels(); });
  document.getElementById('toggle-outlines').addEventListener('change', (e) => { state.showOutlines = e.target.checked; redrawAllPanels(); });
  document.getElementById('toggle-seams').addEventListener('change', (e) => { state.showSeams = e.target.checked; if (seamGroup) seamGroup.visible = state.showSeams; });
  document.getElementById('toggle-shell').addEventListener('change', (e) => { state.showShell = e.target.checked; if (shellGroup) shellGroup.visible = state.showShell; });
  document.getElementById('toggle-minimap').addEventListener('change', (e) => { state.showMinimap = e.target.checked; syncMinimapVisibility(); });
  document.getElementById('restore-fp-btn').addEventListener('click', () => {
    state.hiddenHolds.clear(); saveHiddenHolds(); redrawAllPanels(); showToast('Restored hidden holds');
  });
  document.getElementById('export-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), routes: state.routes, ascents: state.ascents }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'open-climb-backup.json';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Exported backup JSON');
  });

  window.matchMedia('(min-width: 960px)').addEventListener('change', () => {
    state.showMinimap = isDesktopLayout();
    syncMinimapVisibility();
  });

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
