import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { generateQrSvg } from './qr.js';
import {
  initCloud,
  isCloudConfigured,
  isCloudReady,
  getAuthSession,
  linkOrSignInWithGoogle,
  signOutGoogle,
  fetchCloudRoutes,
  fetchUserAscents,
  saveCloudRoute,
  deleteCloudRoute,
  syncAscentToCloud,
  saveRuntimeFirebaseConfig,
  clearRuntimeFirebaseConfig,
} from './cloud.js?v=9';

// Conditional Popover polyfill only when native support is missing
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

// ============================================================================
// JAPANESE KYU / DAN GRADING SYSTEM (8級 -> 1級 -> 初段 -> 四段)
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
  { id: 'green',  name: 'Green',  hex: '#16A34A' },
  { id: 'blue',   name: 'Blue',   hex: '#2563EB' },
  { id: 'yellow', name: 'Yellow', hex: '#EAB308' },
  { id: 'orange', name: 'Orange', hex: '#EA580C' },
  { id: 'red',    name: 'Red',    hex: '#DC2626' },
  { id: 'pink',   name: 'Pink',   hex: '#DB2777' },
  { id: 'purple', name: 'Purple', hex: '#7C3AED' },
  { id: 'white',  name: 'White',  hex: '#E7E5E4' },
  { id: 'black',  name: 'Black',  hex: '#292524' },
];

// Clean, high-contrast hold role system (UI matches pin tags everywhere: TOP, not G!)
const HOLD_ROLES = {
  hold:    { label: 'Hold',        short: '',     pin: '',      pinCls: '',         color: '#0EA5E9', code: 'a' },
  start:   { label: 'Start',       short: 'S',    pin: 'START', pinCls: 'is-start', color: '#16A34A', code: 's' },
  start_l: { label: 'Left Start',  short: 'L',    pin: 'L',     pinCls: 'is-start', color: '#16A34A', code: 'l' },
  start_r: { label: 'Right Start', short: 'R',    pin: 'R',     pinCls: 'is-start', color: '#16A34A', code: 'r' },
  start_2: { label: 'Match Start', short: 'S2',   pin: 'MATCH', pinCls: 'is-start', color: '#16A34A', code: 'm' },
  top:     { label: 'Top',         short: 'TOP',  pin: 'TOP',   pinCls: 'is-top',   color: '#E11D48', code: 't' },
  zone:    { label: 'Zone',        short: 'Z',    pin: 'ZONE',  pinCls: 'is-zone',  color: '#7C3AED', code: 'z' },
  foot:    { label: 'Foot Only',   short: 'F',    pin: 'FOOT',  pinCls: 'is-foot',  color: '#D97706', code: 'f' },
  hand:    { label: 'Hand Only',   short: 'H',    pin: 'HAND',  pinCls: 'is-hand',  color: '#2563EB', code: 'h' },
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

// Map panels to clean top-level gym sectors A..F (cheek walls map naturally to adjacent wall sectors!)
const PANEL_TO_SECTORS = {
  wall_A: ['wall_A'],
  wall_B: ['wall_B'],
  wall_C_left: ['wall_B', 'wall_C'],
  wall_C: ['wall_C'],
  wall_D_left: ['wall_C', 'wall_D'],
  wall_D_upper: ['wall_D'],
  wall_D_lower: ['wall_D'],
  wall_D_right: ['wall_D', 'wall_E'],
  wall_E: ['wall_E'],
  wall_F: ['wall_F'],
};

const URL_WALL_MAP = {
  all: 'overview', a: 'wall_A', b: 'wall_B', c: 'wall_C', d: 'wall_D', e: 'wall_E', f: 'wall_F',
};

const CAM_PRESETS = {
  overview:     { label: 'All Walls',  pos: [7.15, 3.65, 13.8], target: [7.15, 1.95, 1.85] },
  wall_A:       { label: 'Wall A',     pos: [5.5, 2.0, 2.6],    target: [0.0, 1.95, 2.6] },
  wall_B:       { label: 'Wall B',     pos: [1.72, 1.95, 5.5],  target: [1.72, 1.95, 0.9] },
  wall_C_left:  { label: 'B–C Cheek',  pos: [0.95, 2.25, 4.45], target: [3.45, 2.35, 1.65] },
  wall_C:       { label: 'Wall C',     pos: [5.28, 2.05, 6.45], target: [5.28, 2.15, 1.45] },
  wall_D_left:  { label: 'D Left',     pos: [4.2, 2.35, 4.7],   target: [7.1, 2.45, 2.15] },
  wall_D:       { label: 'Wall D',     pos: [8.92, 2.15, 7.5],  target: [8.92, 2.15, 2.1] },
  wall_D_right: { label: 'D Right',    pos: [13.7, 2.35, 4.65], target: [10.75, 2.35, 1.85] },
  wall_E:       { label: 'Wall E',     pos: [12.52, 1.95, 5.4], target: [12.52, 1.95, 0.65] },
  wall_F:       { label: 'Wall F',     pos: [8.8, 1.95, 2.6],   target: [14.3, 1.95, 2.6] },
};

const ROUTES_KEY  = 'open_climb_routes_v6';
const ASCENTS_KEY = 'open_climb_ascents_v6';
const GUEST_KEY   = 'open_climb_guest_v6';
const THEME_KEY   = 'open_climb_theme_v7';
const ASSET_VER   = 'v6';

const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
const isDesktopLayout = () => window.matchMedia('(min-width: 960px)').matches;
const isAdminMode = () => new URLSearchParams(window.location.search).get('admin') === '1';

const state = {
  data: null,
  appMode: 'browse', // 'browse' | 'climb' | 'create'
  viewMode: '3d',    // '3d' | 'flat'
  activeTab: 'custom', // 'custom' | 'gym'
  gradeFilters: { custom: 'all', gym: 'all' }, // per-tab grade filters!
  wallFilter: 'overview', // 'overview' (All) | 'wall_A'..'wall_F'
  sheetDetent: 'browse',  // 'peek' | 'browse' | 'full'

  settingMode: false,
  editingRouteId: null,
  activeTool: 'start',
  startVariant: 'start',
  moreVariant: 'zone',
  openMoreBar: false,

  flatZoom: 1.0,
  spotlight: true,

  selected: {},         // { holdId: role }
  visibleMask: null,    // Set of holdIds during sequential ripple reveal (null = show all)
  savedSnapshot: null,
  undoStack: [],

  routes: [],
  activeRouteId: null,
  ascents: {},          // { routeId: { status, zonedAt, toppedAt } }

  guestProfile: { uid: '', name: '' },
  cloudUser: null,   // Linked permanent Google user (null for Guests & Anonymous Firebase users)
  authSession: null, // Active Firebase session (Google OR Anonymous)
  focusedKey: 'overview',
  userOrbited: false,

  // Save modal draft
  draftGradeIdx: 3, // default 5級
  draftCategory: 'custom',
  draftTapeColor: '#16A34A',
  qrPostPublish: false,
  gymQrWall: 'all',
  themePref: 'light', // 'light' | 'dark' | 'light dark'
};

let renderer, scene, camera, controls;
const panelRuntime = {};
let shellMaterials = {};
let camTween = null;
let toastTimer = null;
let toastActionCb = null;
let revealTimers = [];
let currentOffsetY = 0;
let targetOffsetY = 0;

// ============================================================================
// UTILITY, THEME & PERSISTENCE HELPERS
// ============================================================================
function announce(msg) {
  const el = document.getElementById('live-status');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

function showToast(msg, duration = 2200, { actionLabel = null, onAction = null } = {}) {
  const pill = document.getElementById('toast-pill');
  const txt = document.getElementById('toast-text');
  const btn = document.getElementById('toast-action-btn');
  if (!pill || !txt) return;
  clearTimeout(toastTimer);
  txt.textContent = msg;
  if (actionLabel && typeof onAction === 'function') {
    btn.textContent = actionLabel;
    btn.hidden = false;
    toastActionCb = onAction;
  } else {
    btn.hidden = true;
    toastActionCb = null;
  }
  pill.classList.add('is-visible');
  toastTimer = setTimeout(() => pill.classList.remove('is-visible'), duration);
}

function haptic(pattern = 12) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_) {}
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fnv1aHash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function getResolvedDark() {
  if (state.themePref === 'dark') return true;
  if (state.themePref === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemePreference(pref, persist = true) {
  const valid = ['light', 'dark', 'light dark'].includes(pref) ? pref : 'light';
  state.themePref = valid;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = valid;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, valid); } catch (_) {}
  }

  const dark = getResolvedDark();
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = dark ? '#191816' : '#F7F5F0';

  for (const b of document.querySelectorAll('#theme-seg-control button')) {
    b.setAttribute('aria-pressed', String(b.dataset.themeChoice === valid));
  }
  syncThreeTheme();
}

function getCurrentIdentity() {
  if (state.cloudUser) {
    return {
      uid: state.cloudUser.uid,
      name: state.cloudUser.displayName || 'Climber',
      photo: state.cloudUser.photoURL || '',
      isCloud: true,
      isAnonymous: false,
      hasCustomName: true,
    };
  }
  const rawName = (state.guestProfile.name || '').trim();
  const hasCustomName = Boolean(rawName && rawName.toLowerCase() !== 'guest');
  const anonUid = state.authSession?.isAnonymous ? state.authSession.uid : null;
  return {
    uid: anonUid || state.guestProfile.uid || 'guest_local',
    name: hasCustomName ? rawName : 'Climber',
    photo: '',
    isCloud: Boolean(anonUid),
    isAnonymous: Boolean(anonUid),
    hasCustomName,
  };
}

function getGradeInfo(gradeIndex) {
  return GRADE_BY_IDX[gradeIndex] || GRADES[2];
}

function loadLocalStore() {
  try {
    const savedTheme = localStorage.getItem(THEME_KEY);
    if (savedTheme && ['light', 'dark', 'light dark'].includes(savedTheme)) {
      state.themePref = savedTheme;
    }
  } catch (_) {}
  try {
    const g = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
    if (g && typeof g === 'object') {
      if (g.name && String(g.name).trim().toLowerCase() !== 'guest') {
        state.guestProfile.name = String(g.name).slice(0, 32);
      }
      if (g.uid) state.guestProfile.uid = String(g.uid);
    }
  } catch (_) {}
  if (!state.guestProfile.uid) {
    state.guestProfile.uid = 'guest_' + Math.random().toString(36).slice(2, 10);
    saveGuestProfile();
  }
  try {
    const a = JSON.parse(localStorage.getItem(ASCENTS_KEY) || 'null');
    if (a && typeof a === 'object') state.ascents = a;
  } catch (_) {}
}

function saveLocalRoutes() {
  try {
    const localOnly = state.routes.filter((r) => r.source === 'local');
    localStorage.setItem(ROUTES_KEY, JSON.stringify(localOnly));
  } catch (_) {}
}

function saveLocalAscents() {
  try { localStorage.setItem(ASCENTS_KEY, JSON.stringify(state.ascents)); } catch (_) {}
}

function saveGuestProfile() {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(state.guestProfile)); } catch (_) {}
}

// ============================================================================
// ACCESSIBLE DESTRUCTIVE CONFIRMATION MODAL (<dialog> with Safe Autofocus!)
// ============================================================================
function confirmAction({ title, desc, okLabel = 'Confirm', cancelLabel = 'Keep' }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm-modal');
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-desc').textContent = desc;
    const cancelBtn = document.getElementById('confirm-cancel-btn');
    const okBtn = document.getElementById('confirm-ok-btn');
    cancelBtn.textContent = cancelLabel;
    okBtn.textContent = okLabel;
    dlg.returnValue = '';
    const onClose = () => {
      const ok = dlg.returnValue === 'confirm';
      dlg.returnValue = '';
      resolve(ok);
    };
    dlg.addEventListener('close', onClose, { once: true });
    dlg.showModal();
    cancelBtn.focus();
  });
}

// ============================================================================
// 3D GEOMETRY, STUDIO MATERIALS & EXACT UV -> WORLD SAMPLING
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

/** Exact barycentric UV -> 3D world position + inward-gym surface normal on any panel mesh */
function samplePanelWorldPos(pid, nx, ny) {
  const rt = panelRuntime[pid];
  if (!rt || !rt.geom) return null;
  const posAttr = rt.geom.getAttribute('position');
  const uvAttr = rt.geom.getAttribute('uv');
  const u = nx;
  const v = 1.0 - ny;

  let bestPos = null;
  let bestNorm = null;
  let bestPenalty = Infinity;

  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ab = new THREE.Vector3(), ac = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i += 3) {
    const u0 = uvAttr.getX(i), v0 = uvAttr.getY(i);
    const u1 = uvAttr.getX(i + 1), v1 = uvAttr.getY(i + 1);
    const u2 = uvAttr.getX(i + 2), v2 = uvAttr.getY(i + 2);

    const det = (v1 - v2) * (u0 - u2) + (u2 - u1) * (v0 - v2);
    if (Math.abs(det) < 1e-8) continue;
    const w0 = ((v1 - v2) * (u - u2) + (u2 - u1) * (v - v2)) / det;
    const w1 = ((v2 - v0) * (u - u2) + (u0 - u2) * (v - v2)) / det;
    const w2 = 1 - w0 - w1;

    const penalty = Math.max(0, -w0) + Math.max(0, -w1) + Math.max(0, -w2);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      a.fromBufferAttribute(posAttr, i);
      b.fromBufferAttribute(posAttr, i + 1);
      c.fromBufferAttribute(posAttr, i + 2);

      // Clamp gently if slightly outside UV hull
      const cw0 = Math.max(0, w0), cw1 = Math.max(0, w1), cw2 = Math.max(0, w2);
      const sum = cw0 + cw1 + cw2 || 1;
      bestPos = new THREE.Vector3()
        .addScaledVector(a, cw0 / sum)
        .addScaledVector(b, cw1 / sum)
        .addScaledVector(c, cw2 / sum);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      bestNorm = new THREE.Vector3().crossVectors(ab, ac).normalize();
      // Ensure normal faces into the gym interior (toward [7.15, 1.5, 4.5])
      const toGym = new THREE.Vector3(7.15 - bestPos.x, 1.5 - bestPos.y, 4.5 - bestPos.z);
      if (bestNorm.dot(toGym) < 0) bestNorm.negate();
      if (penalty === 0) break;
    }
  }
  return bestPos ? { pos: bestPos, normal: bestNorm } : null;
}

function buildArchitecturalShell() {
  const group = new THREE.Group();
  const backMat = new THREE.MeshBasicMaterial({ color: 0xCEC8BC, side: THREE.DoubleSide });
  const capMat = new THREE.MeshBasicMaterial({ color: 0xD8D2C7, side: THREE.DoubleSide });
  const seamMat = new THREE.LineBasicMaterial({ color: 0x6B6256, transparent: true, opacity: 0.28 });
  shellMaterials = { backMat, capMat, seamMat };

  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 4.35), backMat);
  backPlane.position.set(7.15, 2.18, -0.06);
  group.add(backPlane);

  const addQuad = (a, b, c, d) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    group.add(new THREE.Mesh(g, capMat));
  };
  addQuad([0.00, 3.92, 0], [3.45, 3.92, 0], [3.45, 3.92, 1.928], [0.00, 3.92, 1.928]);
  addQuad([3.45, 4.05, 0], [7.10, 4.05, 0], [7.10, 4.05, 3.097], [3.45, 4.05, 3.097]);
  addQuad([7.10, 4.15, 0], [10.75, 4.15, 0], [10.75, 4.15, 3.482], [7.10, 4.15, 3.482]);
  addQuad([10.75, 3.85, 0], [14.30, 3.85, 0], [14.30, 3.85, 1.321], [10.75, 3.85, 1.321]);

  // Subtle architectural edge seams (no glowing neon lines)
  const edges = [
    [[0.00, 0, 0], [0.00, 0.58, 0], [0.00, 3.92, 1.928]],
    [[3.45, 0, 0], [3.45, 0.58, 0], [3.45, 3.92, 1.928], [3.45, 4.05, 3.097], [3.45, 0.55, 0]],
    [[7.10, 0, 0], [7.10, 0.55, 0], [7.10, 4.05, 3.097], [7.10, 4.15, 3.482], [7.10, 2.60, 2.918], [7.10, 0.48, 0]],
    [[7.10, 2.60, 2.918], [10.75, 2.60, 2.918]],
    [[10.75, 4.15, 3.482], [10.75, 2.60, 2.918], [10.75, 0.48, 0]],
    [[10.75, 0, 0], [10.75, 0.58, 0], [10.75, 3.85, 1.321], [10.75, 4.15, 3.482]],
    [[14.30, 0, 0], [14.30, 0.58, 0], [14.30, 3.85, 1.321]],
  ];
  for (const chain of edges) {
    const geom = new THREE.BufferGeometry().setFromPoints(chain.map((p) => new THREE.Vector3(...p)));
    group.add(new THREE.Line(geom, seamMat));
  }
  return group;
}

function syncThreeTheme() {
  const dark = getResolvedDark();
  if (shellMaterials.backMat) shellMaterials.backMat.color.setHex(dark ? 0x201E1B : 0xCEC8BC);
  if (shellMaterials.capMat)  shellMaterials.capMat.color.setHex(dark ? 0x282622 : 0xD8D2C7);
  if (shellMaterials.seamMat) {
    shellMaterials.seamMat.color.setHex(dark ? 0xEAE4DA : 0x574E44);
    shellMaterials.seamMat.opacity = dark ? 0.22 : 0.26;
  }
}

function buildFloorMat() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  // Warm sage-green gym crash mat
  ctx.fillStyle = '#386354';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(235, 240, 234, 0.14)';
  ctx.fillRect(0, H * 0.78, W, H * 0.22);

  ctx.strokeStyle = 'rgba(18, 38, 30, 0.40)';
  ctx.lineWidth = 2;
  for (let x = 128; x < W; x += 128) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, H * 0.50); ctx.lineTo(W, H * 0.50); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, H * 0.78); ctx.lineTo(W, H * 0.78); ctx.stroke();

  const mapX = (mx) => (mx / 14.7) * W;
  const mapZ = (mz) => (mz / 6.0) * H;
  const backGrad = ctx.createLinearGradient(0, 0, 0, mapZ(2.2));
  backGrad.addColorStop(0, 'rgba(12, 22, 18, 0.52)');
  backGrad.addColorStop(0.4, 'rgba(12, 22, 18, 0.18)');
  backGrad.addColorStop(1, 'rgba(12, 22, 18, 0)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, 0, W, mapZ(2.2));

  const prowGrad = ctx.createRadialGradient(mapX(7.8), mapZ(1.4), 22, mapX(7.8), mapZ(1.7), mapX(3.9));
  prowGrad.addColorStop(0, 'rgba(10, 18, 15, 0.36)');
  prowGrad.addColorStop(1, 'rgba(10, 18, 15, 0)');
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
// HOLD RENDERING: SOFT DESATURATED SPOTLIGHT + 2-PASS ANTI-CAMOUFLAGE HALOS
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

  // CRITICAL BUG FIX #1: NEVER dim unselected holds while in Setter Mode!
  const selectedIds = Object.keys(state.selected);
  const useSpot = state.spotlight && !state.settingMode && selectedIds.length > 0;

  ctx.save();
  if (useSpot) {
    // Soft desaturated dim (preserves volumes & wood landmarks instead of 64% power outage!)
    if ('filter' in ctx) ctx.filter = 'saturate(0.35) brightness(0.70)';
    ctx.drawImage(img, 0, 0, W, H);
    if (!('filter' in ctx)) {
      ctx.fillStyle = 'rgba(20, 18, 15, 0.36)';
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    // Warm, well-lit studio plywood exposure in Browse & Setter Mode!
    if ('filter' in ctx) ctx.filter = 'brightness(1.10) contrast(1.03)';
    ctx.drawImage(img, 0, 0, W, H);
  }
  ctx.restore();

  // Auto-show delicate chalk hold outlines ONLY inside Setter Mode so tappable holds are obvious!
  if (state.settingMode && holds.length > 0) {
    ctx.save();
    for (const h of holds) {
      if (state.selected[h.id]) continue;
      const pts = h.polygon_norm;
      if (!pts || pts.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
      ctx.closePath();
      ctx.strokeStyle = h.kind === 'volume' ? 'rgba(255, 224, 150, 0.55)' : 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = h.kind === 'volume' ? Math.max(2.6, W * 0.0022) : Math.max(1.6, W * 0.0012);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Draw selected holds with exposure lift + 2-pass anti-camouflage dark halo & bright stroke
  for (const h of holds) {
    const roleKey = state.selected[h.id];
    if (!roleKey) continue;
    if (state.visibleMask && !state.visibleMask.has(h.id)) continue;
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
      if ('filter' in ctx) ctx.filter = 'brightness(1.22) contrast(1.06) saturate(1.12)';
      ctx.drawImage(img, 0, 0, W, H);
      ctx.restore();
    }

    ctx.fillStyle = roleInfo.color + '20';
    ctx.fill();

    // Pass 1: Dark outer contrast halo (pops cleanly on matching blue/green/red plastic holds!)
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(15, 14, 12, 0.90)';
    ctx.lineWidth = Math.max(8.5, W * 0.0092);
    ctx.stroke();

    // Pass 2: Luminous inner role ring
    ctx.strokeStyle = roleInfo.color;
    ctx.lineWidth = Math.max(4.5, W * 0.0048);
    ctx.stroke();
    ctx.restore();
  }

  tex.needsUpdate = true;
}

function redrawAllPanels() {
  for (const pid of Object.keys(panelRuntime)) redrawPanelCanvas(pid);
  if (state.viewMode === 'flat') renderFlatStrip();
  rebuildSpatialPinElements();
  updateSetterCounts();
}

// ============================================================================
// SCREEN-SPACE PROJECTED CRISP SVG PINS & OFF-SCREEN EDGE INDICATORS
// ============================================================================
let activePinNodes = []; // { holdId, pid, role, worldPos, normal, el }

function rebuildSpatialPinElements() {
  const layer = document.getElementById('spatial-pins-layer');
  const edgeLayer = document.getElementById('edge-indicators-layer');
  if (!layer) return;
  layer.innerHTML = '';
  if (edgeLayer) edgeLayer.innerHTML = '';
  activePinNodes = [];

  if (state.viewMode !== '3d' || state.appMode === 'browse') return;

  for (const [hid, roleKey] of Object.entries(state.selected)) {
    if (state.visibleMask && !state.visibleMask.has(hid)) continue;
    const info = HOLD_ROLES[roleKey];
    if (!info) continue;
    const pid = hid.replace(/_\d+$/, '');
    const rt = panelRuntime[pid];
    if (!rt) continue;
    const hold = rt.holds.find((h) => h.id === hid);
    if (!hold) continue;
    const sampled = samplePanelWorldPos(pid, hold.centroid[0], hold.centroid[1]);
    if (!sampled) continue;

    // Only pin tagged roles (Start/L/R/S2, Top, Zone, Foot, Hand) — plain 'hold' stays super clean!
    if (!info.pin) {
      activePinNodes.push({ holdId: hid, pid, role: roleKey, worldPos: sampled.pos, normal: sampled.normal, el: null });
      continue;
    }

    const el = document.createElement('div');
    el.className = 'spatial-pin';
    const isStart = roleKey.startsWith('start');
    const vSvg = isStart
      ? `<svg class="start-tape-v" viewBox="0 0 28 13" fill="none" aria-hidden="true">
           <path d="M3 11L12.5 2.5M25 11L15.5 2.5" stroke="#16A34A" stroke-width="3.6" stroke-linecap="round"/>
         </svg>`
      : '';
    el.innerHTML = `${vSvg}<span class="pin-badge ${info.pinCls}">${info.pin}</span>`;
    layer.appendChild(el);
    activePinNodes.push({ holdId: hid, pid, role: roleKey, worldPos: sampled.pos, normal: sampled.normal, el });
  }
  updateSpatialPins();
}

const _projV = new THREE.Vector3();
const _camDir = new THREE.Vector3();

function updateSpatialPins() {
  if (!camera || !renderer || state.viewMode !== '3d' || !activePinNodes.length) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const W = rect.width;
  const H = rect.height;
  if (!W || !H) return;

  let offLeftWall = null;
  let offRightWall = null;
  const visiblePins = [];

  for (const p of activePinNodes) {
    _projV.copy(p.worldPos).project(camera);
    const sx = (_projV.x * 0.5 + 0.5) * W;
    const sy = (-_projV.y * 0.5 + 0.5) * H;
    const inFront = _projV.z < 1.0 && _projV.z > -1.0;

    // Track off-screen holds on cross-wall climbs (Climb View only)
    if (state.appMode === 'climb') {
      const focusWall = (p.pid === 'wall_D_lower' || p.pid === 'wall_D_upper') ? 'wall_D' : p.pid;
      if (!inFront || sx < 14) offLeftWall = focusWall;
      else if (sx > W - 14) offRightWall = focusWall;
    }

    if (!p.el) continue;

    // Fade pin if camera is behind wall plane
    _camDir.subVectors(camera.position, p.worldPos).normalize();
    const facing = p.normal.dot(_camDir);
    const visible = inFront && facing > -0.12 && sx >= -24 && sx <= W + 24 && sy >= 36 && sy <= H - 36;

    if (!visible) {
      p.el.style.opacity = '0';
      continue;
    }

    // Offset badge slightly below Start holds (V-tape points up!) and above Top holds
    const yNudge = p.role.startsWith('start') ? 22 : (p.role === 'top' ? -22 : p.role === 'foot' ? 18 : -18);
    visiblePins.push({
      p,
      x: sx,
      y: sy + yNudge,
      opacity: facing < 0.08 ? '0.45' : '1',
    });
  }

  // Lightweight 2D collision repulsion so adjacent pins (e.g. FOOT near START) never overlap!
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < visiblePins.length; i++) {
      for (let j = i + 1; j < visiblePins.length; j++) {
        const a = visiblePins[i];
        const b = visiblePins[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dx) < 52 && Math.abs(dy) < 28) {
          const pushY = (28 - Math.abs(dy)) * 0.55;
          if (dy >= 0) { a.y -= pushY; b.y += pushY; }
          else { a.y += pushY; b.y -= pushY; }
        }
      }
    }
  }

  for (const item of visiblePins) {
    item.p.el.style.opacity = item.opacity;
    item.p.el.style.transform = `translate3d(${item.x.toFixed(1)}px, ${item.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }

  // Update edge-clamped directional indicators if cross-wall holds sit off-screen
  const edgeLayer = document.getElementById('edge-indicators-layer');
  if (!edgeLayer) return;
  const key = `${offLeftWall || ''}|${offRightWall || ''}`;
  if (edgeLayer.dataset.edgeKey === key) return;
  edgeLayer.dataset.edgeKey = key;
  edgeLayer.innerHTML = '';

  if (state.appMode !== 'climb') return;
  if (offLeftWall) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'edge-pill is-left';
    b.textContent = `← ${WALL_LABELS[offLeftWall] || 'Wall'}`;
    b.addEventListener('click', () => flyCameraTo(offLeftWall));
    edgeLayer.appendChild(b);
  }
  if (offRightWall && offRightWall !== offLeftWall) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'edge-pill is-right';
    b.textContent = `${WALL_LABELS[offRightWall] || 'Wall'} →`;
    b.addEventListener('click', () => flyCameraTo(offRightWall));
    edgeLayer.appendChild(b);
  }
}

/** Fire a physical ring shockwave at a hold's 3D screen projection (tactile send / tap juice!) */
function fireHoldShockwave(holdId, colorHex) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!camera || !renderer || state.viewMode !== '3d') return;
  const pid = holdId.replace(/_\d+$/, '');
  const rt = panelRuntime[pid];
  const hold = rt?.holds?.find((h) => h.id === holdId);
  if (!hold) return;
  const sampled = samplePanelWorldPos(pid, hold.centroid[0], hold.centroid[1]);
  if (!sampled) return;
  const v = sampled.pos.clone().project(camera);
  if (v.z >= 1 || v.z <= -1) return;
  const rect = renderer.domElement.getBoundingClientRect();
  const sx = (v.x * 0.5 + 0.5) * rect.width;
  const sy = (-v.y * 0.5 + 0.5) * rect.height;

  const ring = document.createElement('div');
  ring.className = 'hold-pulse-ring';
  ring.style.left = `${sx}px`;
  ring.style.top = `${sy}px`;
  ring.style.setProperty('--pulse-col', colorHex);
  document.getElementById('spatial-pins-layer')?.appendChild(ring);
  setTimeout(() => ring.remove(), 560);
}

/** Subtle sequential light-up ripple from Start -> Middle -> Zone -> Top (instant sight-reading!) */
function startRouteReveal(holdsMap) {
  for (const t of revealTimers) clearTimeout(t);
  revealTimers = [];

  const entries = Object.entries(holdsMap || {});
  if (entries.length <= 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    state.visibleMask = null;
    redrawAllPanels();
    return;
  }

  const priority = (role) => {
    if (role.startsWith('start')) return 0;
    if (role === 'foot') return 1;
    if (role === 'hold' || role === 'hand') return 2;
    if (role === 'zone') return 3;
    if (role === 'top') return 4;
    return 2;
  };
  const ordered = entries
    .map(([hid, role]) => {
      const pid = hid.replace(/_\d+$/, '');
      const h = panelRuntime[pid]?.holds?.find((x) => x.id === hid);
      const y = h ? h.centroid[1] : 0.5;
      return { hid, p: priority(role), y };
    })
    .sort((a, b) => (a.p - b.p) || (b.y - a.y)); // bottom-to-top inside same tier

  state.visibleMask = new Set();
  const touchedPanels = new Set(ordered.map((o) => o.hid.replace(/_\d+$/, '')));

  ordered.forEach((item, idx) => {
    const t = setTimeout(() => {
      state.visibleMask.add(item.hid);
      for (const pid of touchedPanels) redrawPanelCanvas(pid);
      if (idx === ordered.length - 1) {
        state.visibleMask = null;
        rebuildSpatialPinElements();
      }
    }, idx * 42);
    revealTimers.push(t);
  });
}

// ============================================================================
// DYNAMIC CAMERA VIEWPORT OFFSET + ADAPTIVE FOV + ROUTE BBOX FRAMING
// ============================================================================
function getBrowseSheetTargetHeightPx() {
  const vh = window.innerHeight || 844;
  const sheetFullH = vh * 0.88;
  if (state.sheetDetent === 'full') return sheetFullH;
  if (state.sheetDetent === 'peek') return 76;
  return sheetFullH * (1 - 0.34); // 'browse' detent -> exact 58.08dvh
}

function getUnobstructedWindow() {
  const host = document.getElementById('gl-host');
  const W = host?.clientWidth || window.innerWidth;
  const H = host?.clientHeight || window.innerHeight;
  const topPad = state.appMode === 'create' ? 104 : 58;

  let bottomPad = 24;
  if (isDesktopLayout()) {
    bottomPad = state.appMode === 'create' ? 150 : state.appMode === 'browse' ? 62 : 24;
  } else {
    if (state.appMode === 'browse') {
      const sheet = document.getElementById('panel-shell');
      const visSheetH = sheet && sheet.classList.contains('is-dragging')
        ? Math.max(76, H - sheet.getBoundingClientRect().top)
        : getBrowseSheetTargetHeightPx();
      bottomPad = Math.max(80, visSheetH + 48);
    } else if (state.appMode === 'climb') {
      const dock = document.getElementById('mobile-climb-dock');
      const dockH = dock && !dock.hidden ? dock.offsetHeight : 148;
      bottomPad = Math.max(138, dockH + 8);
    } else if (state.appMode === 'create') {
      const dock = document.getElementById('setter-dock-wrap');
      const dockH = dock && !dock.hidden ? dock.offsetHeight : 145;
      bottomPad = Math.max(135, dockH + 8);
    }
  }

  const visTop = Math.min(H * 0.35, topPad);
  const visBot = Math.max(visTop + 120, H - bottomPad);
  return { W, H, visTop, visBot, visH: visBot - visTop, centerY: (visTop + visBot) / 2 };
}

function updateCameraTargetOffset(immediate = false) {
  if (!camera) return;
  const { W, H, centerY } = getUnobstructedWindow();
  const nextOff = (H / 2) - centerY;
  targetOffsetY = nextOff;
  if (immediate) {
    currentOffsetY = nextOff;
    applyCameraOffsetNow(W, H, currentOffsetY);
  }
}

function applyCameraOffsetNow(W, H, offsetY) {
  if (!camera || !W || !H) return;
  const aspect = W / H;
  const targetFov = aspect < 0.78 ? 55 : 44;
  if (Math.abs(camera.fov - targetFov) > 0.1) camera.fov = targetFov;
  camera.aspect = aspect;
  if (Math.abs(offsetY) < 0.5) {
    camera.clearViewOffset();
  } else {
    camera.setViewOffset(W, H, 0, offsetY, W, H);
  }
  camera.updateProjectionMatrix();
}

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

function startCameraArc(endPos, endTgt, duration = 560) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced || !camera || !controls) {
    if (camera && controls) {
      camera.position.copy(endPos);
      controls.target.copy(endTgt);
      controls.update();
    }
    camTween = null;
    return;
  }
  camTween = {
    startTime: performance.now(),
    duration,
    startPos: camera.position.clone(),
    endPos: endPos.clone(),
    startTgt: controls.target.clone(),
    endTgt: endTgt.clone(),
  };
}

function flyCameraTo(presetKey, { duration = 560 } = {}) {
  const p = CAM_PRESETS[presetKey] || CAM_PRESETS.overview;
  state.focusedKey = presetKey;
  state.userOrbited = false;
  syncFitButton();

  const { W, H, visH } = getUnobstructedWindow();
  const aspect = W / Math.max(1, H);
  const visFrac = Math.max(0.32, visH / Math.max(1, H));

  const targetVec = new THREE.Vector3(...p.target);
  const posVec = new THREE.Vector3(...p.pos);

  // Tighten camera gracefully so walls fill the visible unobstructed window (never tiny postage stamp!)
  if (presetKey === 'overview') {
    if (aspect < 0.78) {
      // Elevated warm 3/4 center framing for portrait phones — fills the top ~40% cleanly!
      posVec.set(7.15, 3.15, 11.4);
      targetVec.set(7.15, 2.05, 1.85);
    }
  } else if (visFrac < 0.55) {
    // Pull back just enough for the ~40% Browse strip so full wall height fits top-to-bottom!
    const distScale = Math.min(1.48, 0.74 / visFrac);
    posVec.sub(targetVec).multiplyScalar(distScale).add(targetVec);
  }

  startCameraArc(posVec, targetVec, duration);
  if (state.viewMode === 'flat') scrollToFlatWall(presetKey);
}

/** Exact 3D bounding-box framing for an active boulder so holds fill ~78-82% of Climb View! */
function flyCameraToRoute(route) {
  if (!route || !route.holds) {
    flyCameraTo(route?.focus || 'wall_D');
    return;
  }

  const pts = [];
  const normSum = new THREE.Vector3();
  for (const hid of Object.keys(route.holds)) {
    const pid = hid.replace(/_\d+$/, '');
    const rt = panelRuntime[pid];
    const h = rt?.holds?.find((x) => x.id === hid);
    if (!h) continue;
    const sampled = samplePanelWorldPos(pid, h.centroid[0], h.centroid[1]);
    if (sampled) {
      pts.push(sampled.pos);
      normSum.add(sampled.normal);
    }
  }

  if (pts.length < 2 || normSum.lengthSq() < 1e-4) {
    flyCameraTo(route.focus || 'wall_D');
    return;
  }

  const box = new THREE.Box3().setFromPoints(pts);
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);

  const normal = normSum.normalize();
  // Lift normal slightly downward/level on steep overhang walls so climber looks comfortably into the holds
  normal.y = Math.max(-0.08, Math.min(0.28, normal.y));
  normal.normalize();

  const { W, H, visH } = getUnobstructedWindow();
  const fovRad = THREE.MathUtils.degToRad(camera ? camera.fov : 52);
  const visFrac = Math.max(0.45, visH / Math.max(1, H));
  const effVFov = 2 * Math.atan(Math.tan(fovRad / 2) * visFrac);
  const effHFov = 2 * Math.atan(Math.tan(fovRad / 2) * (W / Math.max(1, H)));

  // Pad bounding box by ~45% so nearby volumes & wall landmarks stay in frame
  const spanH = Math.max(1.5, size.y * 1.48);
  const spanW = Math.max(1.4, Math.hypot(size.x, size.z) * 1.48);

  const distV = (spanH / 2) / Math.tan(effVFov / 2);
  const distH = (spanW / 2) / Math.tan(effHFov / 2);
  const dist = Math.max(2.9, Math.min(9.2, Math.max(distV, distH)));

  const endPos = center.clone().addScaledVector(normal, dist);
  endPos.y = Math.max(1.05, Math.min(3.8, endPos.y));
  endPos.z = Math.max(0.95, endPos.z);

  state.focusedKey = route.focus || 'wall_D';
  state.userOrbited = false;
  syncFitButton();
  startCameraArc(endPos, center, 580);
  if (state.viewMode === 'flat') scrollToFlatWall(route.focus || 'wall_D');
}

function flyToPoint(hit) {
  if (!hit || !hit.face) return;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
  if (normal.dot(camera.position.clone().sub(hit.point)) < 0) normal.negate();
  const endTgt = hit.point.clone();
  const endPos = hit.point.clone().addScaledVector(normal, isCoarsePointer() ? 3.1 : 2.7);
  endPos.y = Math.max(0.9, endPos.y);
  startCameraArc(endPos, endTgt, 440);
}

function syncFitButton() {
  const btn = document.getElementById('fit-cam-btn');
  if (btn) btn.hidden = !(state.appMode === 'browse' && (state.userOrbited || state.focusedKey !== 'overview'));
}

// ============================================================================
// THREE.JS INITIALIZATION & RAYCASTING
// ============================================================================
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
    if (pointInPoly(nx, ny, h.polygon_norm)) return h;
  }
  let best = null;
  let bestD = pointerType === 'touch' ? 0.028 : 0.017;
  for (let i = rt.holds.length - 1; i >= 0; i--) {
    const h = rt.holds[i];
    const d = Math.hypot(h.centroid[0] - nx, h.centroid[1] - ny);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
}

function initThree() {
  const host = document.getElementById('gl-host');
  scene = new THREE.Scene();

  // Transparent WebGL canvas so our warm studio cyclorama gradient shines cleanly behind the gym!
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const aspect = Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight);
  camera = new THREE.PerspectiveCamera(aspect < 0.78 ? 55 : 44, aspect, 0.1, 85);
  camera.position.set(...CAM_PRESETS.overview.pos);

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
  controls.maxDistance = 24;
  controls.update();

  scene.add(buildFloorMat());
  scene.add(buildArchitecturalShell());
  syncThreeTheme();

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
    state.userOrbited = true;
    syncFitButton();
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
    const maxMove = downInfo.type === 'touch' ? 12 : 6;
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
    renderer.setSize(w, h);
    updateCameraTargetOffset(true);
    updateSpatialPins();
  });
  ro.observe(host);

  function tick(now) {
    requestAnimationFrame(tick);

    // Smoothly track dynamic view offset (keeps wall optically centered above sheets/docks!)
    if (Math.abs(targetOffsetY - currentOffsetY) > 0.4) {
      currentOffsetY += (targetOffsetY - currentOffsetY) * 0.18;
      applyCameraOffsetNow(host.clientWidth, host.clientHeight, currentOffsetY);
    }

    if (camTween) {
      const t = Math.min(1, (now - camTween.startTime) / camTween.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
      // Gentle physical corridor arc when gliding across the gym
      const travel = camTween.startPos.distanceTo(camTween.endPos);
      if (travel > 3.5) {
        camera.position.z += Math.sin(t * Math.PI) * Math.min(1.6, travel * 0.14);
      }
      controls.target.lerpVectors(camTween.startTgt, camTween.endTgt, ease);
      if (t >= 1) camTween = null;
    }
    controls.update();
    clampCameraToGym();
    renderer.render(scene, camera);
    updateSpatialPins();
  }
  requestAnimationFrame(tick);
}

/** Progressive non-blocking wall loader — renders placeholder walls immediately, streams target wall first! */
function loadGymInto3DProgressive(data, priorityWall = 'overview') {
  const geoms = buildAllPanelGeometries(data.panels);
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const entries = Object.entries(data.panels).filter(([pid]) => Boolean(geoms[pid]));

  // Prioritize the target wall (e.g., ?wall=C or shared route wall) first!
  entries.sort(([a], [b]) => {
    const aMatch = priorityWall !== 'overview' && (a === priorityWall || a.startsWith(priorityWall + '_'));
    const bMatch = priorityWall !== 'overview' && (b === priorityWall || b.startsWith(priorityWall + '_'));
    return (bMatch ? 1 : 0) - (aMatch ? 1 : 0);
  });

  // Immediately mount warm birch placeholders so 3D geometry is interactive in <100ms!
  for (const [pid, pmeta] of entries) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xB89B7A, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geoms[pid], mat);
    mesh.userData.panelId = pid;
    scene.add(mesh);
    panelRuntime[pid] = {
      img: null, canvas: null, ctx: null, tex: null,
      mesh, geom: geoms[pid], holds: pmeta.holds || [], meta: pmeta,
    };
  }

  const pill = document.getElementById('stream-pill');
  const statusEl = document.getElementById('stream-status');
  if (pill) pill.hidden = false;
  let loaded = 0;

  return Promise.all(
    entries.map(async ([pid, pmeta]) => {
      try {
        const img = await loadImage('./' + pmeta.texture + '?' + ASSET_VER);
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;

        const rt = panelRuntime[pid];
        rt.img = img;
        rt.canvas = canvas;
        rt.ctx = ctx;
        rt.tex = tex;
        rt.mesh.material.dispose();
        rt.mesh.material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
        redrawPanelCanvas(pid);
      } catch (err) {
        console.warn('Panel texture load warning:', pid, err);
      } finally {
        loaded++;
        if (statusEl) statusEl.textContent = `Loading walls ${loaded}/${entries.length}`;
        if (loaded >= entries.length && pill) pill.hidden = true;
      }
    })
  );
}

// ============================================================================
// UNFOLDED 2D WALL STRIP (Climb View & Setter Mode)
// ============================================================================
function scrollToFlatWall(presetKey) {
  const targetId = presetKey === 'wall_D' ? 'col_wall_D' : `col_${presetKey}`;
  const el = document.getElementById(targetId);
  if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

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
  const useSpot = state.spotlight && !state.settingMode && selectedIds.length > 0;
  const maskId = `spot_${pid}`;
  const filtId = `dim_${pid}`;

  const defs = document.createElementNS(ns, 'defs');
  defs.innerHTML = `
    <filter id="${filtId}">
      <feColorMatrix type="saturate" values="0.38"/>
      <feComponentTransfer>
        <feFuncR type="linear" slope="0.64"/>
        <feFuncG type="linear" slope="0.64"/>
        <feFuncB type="linear" slope="0.64"/>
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
    const roleKey = state.selected[h.id];
    const roleInfo = roleKey ? (HOLD_ROLES[roleKey] || HOLD_ROLES.hold) : null;
    const ptsStr = h.polygon_norm.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(' ');
    if (roleInfo && useSpot) {
      const mp = document.createElementNS(ns, 'polygon');
      mp.setAttribute('points', ptsStr);
      mp.setAttribute('fill', 'white');
      maskEl.appendChild(mp);
    }

    if (roleInfo) {
      // 2-pass halo in 2D SVG too!
      const halo = document.createElementNS(ns, 'polygon');
      halo.setAttribute('points', ptsStr);
      halo.setAttribute('fill', 'none');
      halo.setAttribute('stroke', 'rgba(15,14,12,0.9)');
      halo.setAttribute('stroke-width', '8.2');
      halo.setAttribute('stroke-linejoin', 'round');
      halo.setAttribute('pointer-events', 'none');
      holdsG.appendChild(halo);
    }

    const poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', ptsStr);
    poly.setAttribute('class', 'flat-poly');
    if (roleInfo) {
      poly.setAttribute('fill', roleInfo.color);
      poly.setAttribute('fill-opacity', '0.16');
      poly.setAttribute('stroke', roleInfo.color);
      poly.setAttribute('stroke-width', '4.2');
    } else if (state.settingMode) {
      const isV = h.kind === 'volume';
      poly.setAttribute('fill', isV ? '#f59e0b' : '#ffffff');
      poly.setAttribute('fill-opacity', '0.04');
      poly.setAttribute('stroke', isV ? 'rgba(255,224,150,0.55)' : 'rgba(255,255,255,0.34)');
      poly.setAttribute('stroke-width', isV ? '2.2' : '1.4');
    } else {
      poly.setAttribute('fill', '#ffffff');
      poly.setAttribute('fill-opacity', '0.001');
      poly.setAttribute('stroke', 'none');
    }
    poly.addEventListener('click', (e) => {
      e.stopPropagation();
      if (state.settingMode) applyHoldTap(h);
    });
    holdsG.appendChild(poly);

    if (roleInfo && roleInfo.short) {
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', (h.centroid[0] * W).toFixed(1));
      txt.setAttribute('y', (h.centroid[1] * H).toFixed(1));
      txt.setAttribute('fill', '#FFFFFF');
      txt.setAttribute('font-size', Math.max(20, Math.round(W * 0.024)));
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
  const baseH = Math.max(360, host.clientHeight - 250);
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
      if (Math.abs(next - state.flatZoom) > 0.08) {
        state.flatZoom = next;
        renderFlatStrip();
      }
    }
  }, { passive: true });
}

// ============================================================================
// STRICT 3-MODE STATE MACHINE: BROWSE | CLIMB | CREATE
// ============================================================================
function setAppMode(mode) {
  state.appMode = mode;
  state.settingMode = mode === 'create';
  document.body.dataset.mode = mode;

  // Toggle mode-specific top bars
  document.getElementById('top-bar-browse').hidden = mode !== 'browse';
  document.getElementById('top-bar-climb').hidden = mode !== 'climb';
  document.getElementById('top-bar-create').hidden = mode !== 'create';
  document.getElementById('setter-wall-wrap').hidden = mode !== 'create';
  document.getElementById('browse-wall-dock').hidden = mode !== 'browse';

  // Toggle mobile climb dock & setter dock
  document.getElementById('mobile-climb-dock').hidden = mode !== 'climb' || isDesktopLayout();
  document.getElementById('setter-dock-wrap').hidden = mode !== 'create';

  // Toggle desktop side rail content (Browse Catalog vs Dedicated Climb Inspector)
  const showDeskInspector = mode === 'climb' && isDesktopLayout();
  document.getElementById('panel-browse').hidden = showDeskInspector;
  document.getElementById('panel-inspector').hidden = !showDeskInspector;

  // Always force 3D in Browse mode (2D strip belongs cleanly in Climb & Create!)
  if (mode === 'browse' && state.viewMode === 'flat') {
    setViewMode('3d');
  }

  syncFitButton();
  syncBrowseWallDockPos();
  requestAnimationFrame(() => {
    updateCameraTargetOffset(false);
    updateSpatialPins();
  });
}

function enterBrowseMode({ flyToCurrentWall = true } = {}) {
  state.activeRouteId = null;
  state.selected = {};
  state.visibleMask = null;
  setAppMode('browse');
  if (!isDesktopLayout()) setSheetDetent('browse');
  redrawAllPanels();
  renderRouteLists();
  if (flyToCurrentWall) {
    requestAnimationFrame(() => flyCameraTo(state.wallFilter || 'overview'));
  }
}

function enterClimbMode(route, { fly = true } = {}) {
  if (!route) return;
  state.activeRouteId = route.id;
  state.selected = { ...(route.holds || {}) };
  setAppMode('climb');
  renderClimbView();
  startRouteReveal(route.holds);
  if (fly) {
    requestAnimationFrame(() => {
      updateCameraTargetOffset(false);
      flyCameraToRoute(route);
    });
  }
}

function setViewMode(mode) {
  state.viewMode = mode;
  const isFlat = mode === 'flat';
  for (const id of ['view-3d-btn', 'setter-3d-btn']) {
    document.getElementById(id)?.setAttribute('aria-pressed', String(!isFlat));
  }
  for (const id of ['view-flat-btn', 'setter-2d-btn']) {
    document.getElementById(id)?.setAttribute('aria-pressed', String(isFlat));
  }
  document.getElementById('gl-host').hidden = isFlat;
  document.getElementById('spatial-pins-layer').hidden = isFlat;
  document.getElementById('edge-indicators-layer').hidden = isFlat;
  document.getElementById('flat-host').hidden = !isFlat;
  document.getElementById('flat-zoom-bar').hidden = !isFlat;

  if (isFlat) {
    renderFlatStrip();
    const targetWall = getActiveRoute()?.focus || state.focusedKey;
    if (targetWall && targetWall !== 'overview') scrollToFlatWall(targetWall);
  } else {
    rebuildSpatialPinElements();
  }
}

// ============================================================================
// MOBILE BROWSE BOTTOM SHEET GESTURES
// ============================================================================
function syncBrowseWallDockPos(fromLiveRect = false) {
  if (isDesktopLayout()) return;
  const sheet = document.getElementById('panel-shell');
  const stage = document.getElementById('stage-wrap');
  if (!sheet || !stage) return;
  // Use deterministic target detent height unless actively dragging — prevents transition race!
  const visH = fromLiveRect
    ? Math.max(76, window.innerHeight - sheet.getBoundingClientRect().top)
    : getBrowseSheetTargetHeightPx();
  stage.style.setProperty('--sheet-visible-h', `${Math.round(visH)}px`);
}

function setSheetDetent(detent) {
  state.sheetDetent = detent;
  const sheet = document.getElementById('panel-shell');
  sheet.dataset.detent = detent;
  sheet.style.removeProperty('--sheet-y');
  syncBrowseWallDockPos(false);
  updateCameraTargetOffset(false);
}

function initBottomSheetGestures() {
  const sheet = document.getElementById('panel-shell');
  const grab = document.getElementById('sheet-grab-area');
  let dragging = false;
  let startY = 0, startOff = 0, lastY = 0, lastT = 0, velocity = 0;

  function detentOffsetPx(detent, sheetH) {
    if (detent === 'full') return 0;
    if (detent === 'browse') return sheetH * 0.34;
    return Math.max(0, sheetH - 76);
  }

  grab.addEventListener('pointerdown', (e) => {
    if (isDesktopLayout() || state.appMode !== 'browse') return;
    dragging = true;
    grab.setPointerCapture(e.pointerId);
    sheet.classList.add('is-dragging');
    startY = e.clientY;
    lastY = e.clientY;
    lastT = performance.now();
    velocity = 0;
    startOff = detentOffsetPx(state.sheetDetent, sheet.offsetHeight);
  });

  grab.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const sheetH = sheet.offsetHeight;
    const maxOff = Math.max(0, sheetH - 76);
    const nextOff = Math.max(0, Math.min(maxOff, startOff + (e.clientY - startY)));
    sheet.style.setProperty('--sheet-y', `${nextOff}px`);
    syncBrowseWallDockPos(true);
    const now = performance.now();
    velocity = (e.clientY - lastY) / Math.max(8, now - lastT);
    lastY = e.clientY;
    lastT = now;
  });

  function finishDrag(e) {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('is-dragging');
    const dy = e.clientY - startY;
    if (Math.abs(dy) < 8) {
      setSheetDetent(state.sheetDetent === 'browse' ? 'full' : 'browse');
      return;
    }
    const sheetH = sheet.offsetHeight;
    const curOff = startOff + dy + velocity * 140;
    const stops = [
      { id: 'full', px: detentOffsetPx('full', sheetH) },
      { id: 'browse', px: detentOffsetPx('browse', sheetH) },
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
      setSheetDetent(state.sheetDetent === 'browse' ? 'full' : 'browse');
    }
  });
}

// ============================================================================
// UNIFIED WALL CAPSULE (Filters BOTH 3D Camera AND Route Catalog!)
// ============================================================================
const browseWallBtns = {};
const setterWallBtns = {};

function routeMatchesWall(route, wallKey) {
  if (!wallKey || wallKey === 'overview') return true;
  // Check primary focus AND every hold's panel sector (so cheek & traverse climbs show up intuitively!)
  if (route.focus === wallKey) return true;
  if (PANEL_TO_SECTORS[route.focus]?.includes(wallKey)) return true;
  for (const hid of Object.keys(route.holds || {})) {
    const pid = hid.replace(/_\d+$/, '');
    if (PANEL_TO_SECTORS[pid]?.includes(wallKey)) return true;
  }
  return false;
}

function setWallFilter(wallKey, { fly = true } = {}) {
  state.wallFilter = wallKey || 'overview';
  for (const [k, btn] of Object.entries(browseWallBtns)) {
    btn.setAttribute('aria-pressed', String(state.wallFilter === k));
  }
  const banner = document.getElementById('wall-filter-banner');
  if (state.wallFilter === 'overview') {
    banner.hidden = true;
  } else {
    banner.hidden = false;
    document.getElementById('wall-filter-text').textContent = `Filtered to ${WALL_LABELS[state.wallFilter] || state.wallFilter}`;
  }
  renderRouteLists();
  if (fly) flyCameraTo(state.wallFilter);
}

function buildWallCapsules() {
  // 1. Clean 7-wall Browse Capsule (Zero obscure cheek jargon on Screen 1!)
  const browseBar = document.getElementById('wall-jump-bar');
  browseBar.innerHTML = '';
  const mainWalls = [
    ['overview', 'All'], ['wall_A', 'A'], ['wall_B', 'B'],
    ['wall_C', 'C'], ['wall_D', 'D'], ['wall_E', 'E'], ['wall_F', 'F'],
  ];
  for (const [k, lbl] of mainWalls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wall-seg';
    b.textContent = lbl;
    b.setAttribute('aria-pressed', String(state.wallFilter === k));
    b.addEventListener('click', () => {
      haptic(8);
      setWallFilter(k, { fly: true });
    });
    browseBar.appendChild(b);
    browseWallBtns[k] = b;
  }

  // 2. Complete Setter Wall Bar (includes Cheek angles ONLY while setting holds!)
  const setterBar = document.getElementById('setter-wall-bar');
  setterBar.innerHTML = '';
  const setterWalls = [
    ['wall_A', 'A'], ['wall_B', 'B'], ['wall_C_left', 'B–C'],
    ['wall_C', 'C'], ['wall_D_left', 'D-L'], ['wall_D', 'D'],
    ['wall_D_right', 'D-R'], ['wall_E', 'E'], ['wall_F', 'F'],
  ];
  for (const [k, lbl] of setterWalls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wall-seg';
    b.textContent = lbl;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      haptic(8);
      document.getElementById('setter-hint-pill').hidden = true;
      flyCameraTo(k);
      for (const [sk, sb] of Object.entries(setterWallBtns)) {
        sb.setAttribute('aria-pressed', String(sk === k));
      }
    });
    setterBar.appendChild(b);
    setterWallBtns[k] = b;
  }
}

// ============================================================================
// SIMPLIFIED ROUTE BUILDER (Bright Wall, Persistent Start Bar, No Hide Ghost!)
// ============================================================================
function pushUndo() {
  state.undoStack.push({ ...state.selected });
  if (state.undoStack.length > 40) state.undoStack.shift();
  updateSetterCounts();
}

function undoLastEdit() {
  if (!state.undoStack.length) return;
  state.selected = state.undoStack.pop();
  haptic(10);
  redrawAllPanels();
}

function updateSetterCounts() {
  const n = Object.keys(state.selected).length;
  const countEl = document.getElementById('setter-hold-count');
  if (countEl) countEl.textContent = `${n} hold${n === 1 ? '' : 's'}`;
  const undoBtn = document.getElementById('undo-btn');
  if (undoBtn) undoBtn.disabled = state.undoStack.length === 0;
  const clearBtn = document.getElementById('clear-holds-btn');
  if (clearBtn) clearBtn.disabled = n === 0;
}

function applyHoldTap(hold) {
  if (!hold || !state.settingMode) return;
  haptic(14);
  document.getElementById('setter-hint-pill').hidden = true;
  pushUndo();

  if (state.activeTool === 'erase' || state.selected[hold.id] === state.activeTool) {
    delete state.selected[hold.id];
  } else {
    state.selected[hold.id] = state.activeTool;
    const roleInfo = HOLD_ROLES[state.activeTool];
    if (roleInfo) fireHoldShockwave(hold.id, roleInfo.color);
  }
  redrawAllPanels();
}

function renderSetterTools() {
  const isStart = ['start', 'start_l', 'start_r', 'start_2'].includes(state.activeTool);
  const isMore = ['zone', 'foot', 'hand', 'erase'].includes(state.activeTool);

  document.getElementById('tool-start').setAttribute('aria-pressed', String(isStart));
  document.getElementById('tool-hold').setAttribute('aria-pressed', String(state.activeTool === 'hold'));
  document.getElementById('tool-top').setAttribute('aria-pressed', String(state.activeTool === 'top'));
  document.getElementById('tool-more').setAttribute('aria-pressed', String(isMore || state.openMoreBar));

  // Keep Start label crisp & show persistent Start variant strip whenever Start is active!
  const startShort = { start: 'Start', start_l: 'Start L', start_r: 'Start R', start_2: 'Match' };
  document.getElementById('tool-start-label').textContent = startShort[state.startVariant] || 'Start';
  document.getElementById('setter-start-bar').hidden = !isStart;
  for (const btn of document.querySelectorAll('#setter-start-bar [data-start-variant]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.startVariant === state.activeTool));
  }

  // Reflect active More tool name & dot color cleanly (fixes blind More button bug!)
  const moreMeta = {
    zone:  { label: 'Zone',  color: 'var(--pin-zone)' },
    foot:  { label: 'Foot',  color: 'var(--pin-foot)' },
    hand:  { label: 'Hand',  color: 'var(--pin-hand)' },
    erase: { label: 'Erase', color: 'var(--text-tertiary)' },
  };
  const mInfo = isMore ? moreMeta[state.activeTool] : { label: 'More', color: 'var(--pin-zone)' };
  document.getElementById('tool-more-label').textContent = mInfo.label;
  document.getElementById('tool-more-dot').style.background = mInfo.color;
  document.getElementById('setter-more-bar').hidden = !state.openMoreBar;
  for (const btn of document.querySelectorAll('#setter-more-bar [data-more-role]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.moreRole === state.activeTool));
  }
}

function enterSetterMode(routeToEdit = null) {
  state.savedSnapshot = {
    prevMode: state.appMode,
    activeRouteId: state.activeRouteId,
    selected: { ...state.selected },
  };
  state.editingRouteId = routeToEdit ? routeToEdit.id : null;
  state.activeTool = 'start';
  state.startVariant = 'start';
  state.openMoreBar = false;
  state.undoStack = [];
  state.visibleMask = null;

  document.getElementById('setter-top-title').textContent = routeToEdit ? 'Edit Boulder' : 'New Boulder';

  if (routeToEdit) {
    state.selected = { ...(routeToEdit.holds || {}) };
    state.draftCategory = routeToEdit.category || 'custom';
    state.draftGradeIdx = routeToEdit.gradeIndex ?? 3;
    state.draftTapeColor = routeToEdit.tapeColor || '#16A34A';
    document.getElementById('route-name').value = routeToEdit.name || '';
    document.getElementById('route-notes').value = routeToEdit.notes || '';
    document.getElementById('route-tape-label').value = routeToEdit.tapeLabel || '';
  } else {
    state.selected = {};
    state.draftCategory = 'custom'; // Default cleanly to Custom!
    state.draftGradeIdx = 3;        // 5級
    state.draftTapeColor = '#16A34A';
    document.getElementById('route-name').value = '';
    document.getElementById('route-notes').value = '';
    document.getElementById('route-tape-label').value = '';
  }

  setAppMode('create');
  renderSetterTools();
  redrawAllPanels();

  // Smart camera entry: if zoomed all the way out on overview, guide climber to pick a wall (or fly to filtered wall!)
  const startWall = routeToEdit?.focus || (state.wallFilter !== 'overview' ? state.wallFilter : null);
  for (const [sk, sb] of Object.entries(setterWallBtns)) {
    sb.setAttribute('aria-pressed', String(sk === startWall));
  }
  if (startWall) {
    document.getElementById('setter-hint-pill').hidden = true;
    flyCameraTo(startWall);
  } else {
    document.getElementById('setter-hint-pill').hidden = false;
  }
}

function exitSetterMode(restorePrevious = true) {
  state.openMoreBar = false;
  document.getElementById('setter-hint-pill').hidden = true;

  const snap = state.savedSnapshot;
  state.savedSnapshot = null;

  if (restorePrevious && snap) {
    if (snap.prevMode === 'climb' && snap.activeRouteId) {
      const r = state.routes.find((x) => x.id === snap.activeRouteId);
      if (r) {
        enterClimbMode(r, { fly: false });
        return;
      }
    }
    enterBrowseMode({ flyToCurrentWall: true });
  }
}

// ============================================================================
// SERVERLESS URL HASH ROUTE SHARING (DETERMINISTIC HASH ID!) & QR MODALS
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
  holdsArr.sort();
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
  if (routeObj.setterName && routeObj.setterName !== 'Climber') payload.s = routeObj.setterName.slice(0, 20);
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = 'r=' + b64;
  return url.toString();
}

function decodeRouteFromHash() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#r=')) return null;
  try {
    const rawHash = hash.slice(3);
    let b64 = rawHash.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const jsonStr = new TextDecoder().decode(bytes);
    const p = JSON.parse(jsonStr);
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
    // Deterministic hash ID so re-scanning the same QR preserves Top/Zone ascents!
    const detId = 'shared_' + fnv1aHash(jsonStr);
    return {
      id: detId,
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

function openRouteShareModal(route, { postPublish = false } = {}) {
  if (!route) return;
  state.qrPostPublish = postPublish;
  const gInfo = getGradeInfo(route.gradeIndex);
  const url = encodeRouteToUrl(route);

  document.getElementById('qr-modal-title').textContent = postPublish ? 'Boulder Published' : 'Share Boulder';
  document.getElementById('qr-caption').textContent = postPublish
    ? `"${route.name}" (${gInfo.short}) is live! Have your friend scan this QR or send the link.`
    : `Scan to open "${route.name}" (${gInfo.short}) directly on any phone.`;
  document.getElementById('share-url-input').value = url;
  document.getElementById('qr-svg-host').innerHTML = generateQrSvg(url, { size: 204 });

  const nativeBtn = document.getElementById('native-share-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
  document.getElementById('qr-done-btn').hidden = !postPublish;

  document.getElementById('qr-modal').showModal();
}

function renderGymQrModal() {
  const picks = [
    ['all', 'All Walls'], ['a', 'Wall A'], ['b', 'Wall B'],
    ['c', 'Wall C'], ['d', 'Wall D'], ['e', 'Wall E'], ['f', 'Wall F'],
  ];
  const host = document.getElementById('gym-qr-wall-picks');
  host.innerHTML = '';
  for (const [id, lbl] of picks) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'filter-chip';
    b.textContent = lbl;
    b.setAttribute('aria-pressed', String(state.gymQrWall === id));
    b.addEventListener('click', () => {
      state.gymQrWall = id;
      renderGymQrModal();
    });
    host.appendChild(b);
  }
  const u = new URL(window.location.href);
  u.hash = '';
  u.search = state.gymQrWall === 'all' ? '' : `?wall=${state.gymQrWall.toUpperCase()}`;
  const url = u.toString();
  document.getElementById('gym-qr-url-input').value = url;
  document.getElementById('gym-qr-svg-host').innerHTML = generateQrSvg(url, { size: 204 });
}

// ============================================================================
// ROUTES CATALOG, SEED DATA & ASCENT INTEGRITY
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
    {
      id: 'seed_g_6q',
      name: 'Green #6 · D-Left Circuit',
      gradeIndex: 2, grade: '6級', category: 'gym',
      tapeColor: '#16A34A', tapeLabel: 'Green #6',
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
      tapeColor: '#2563EB', tapeLabel: 'Blue #5',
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
      tapeColor: '#DC2626', tapeLabel: 'Red #3',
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
    if (Array.isArray(raw)) {
      // Ignore legacy stale seed overrides from v6 so official seed routes stay clean!
      savedLocal = raw.filter((r) => r && r.source === 'local' && !String(r.id).startsWith('seed_'));
    }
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
  if (state.appMode === 'climb') renderClimbView();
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

function routeHasZoneHold(route) {
  return Boolean(route && Object.values(route.holds || {}).includes('zone'));
}

function canEditRoute(route) {
  if (!route) return false;
  // Guests cannot edit or zombie-delete official built-in seed routes!
  if (route.source === 'seed') return false;
  if (route.source === 'local') return true;
  const me = getCurrentIdentity();
  return Boolean(me.isCloud && route.setterUid && route.setterUid === me.uid);
}

function getFilteredRoutesForTab(category) {
  const gf = state.gradeFilters[category] || 'all';
  return state.routes.filter((r) => {
    if (r.category !== category) return false;
    if (!routeMatchesWall(r, state.wallFilter)) return false;
    const g = getGradeInfo(r.gradeIndex);
    if (gf === 'todo') return getAscentStatus(r.id) !== 'top';
    if (gf !== 'all') return g.band === gf;
    return true;
  });
}

async function toggleAscent(kind) {
  const route = getActiveRoute();
  if (!route) return;

  const prev = getAscentStatus(route.id);
  let next = prev;

  if (kind === 'zone') {
    // Prevent accidental chalky-hand Top -> Zone downgrade!
    if (prev === 'top') {
      showToast('Already topped — tap Topped to clear', 1800);
      return;
    }
    next = prev === 'zone' ? 'none' : 'zone';
  } else if (kind === 'top') {
    next = prev === 'top' ? 'none' : 'top';
  }

  haptic(next === 'top' ? [14, 36, 20] : 12);
  state.ascents[route.id] = {
    status: next,
    zonedAt: next === 'zone' || next === 'top' ? (state.ascents[route.id]?.zonedAt || Date.now()) : null,
    toppedAt: next === 'top' ? Date.now() : null,
  };
  saveLocalAscents();

  // Tactile 3D shockwave directly off the Top or Zone hold!
  if (next === 'top') {
    const topHoldId = Object.entries(route.holds || {}).find(([, r]) => r === 'top')?.[0];
    if (topHoldId) fireHoldShockwave(topHoldId, '#1F7A4C');
  } else if (next === 'zone') {
    const zoneHoldId = Object.entries(route.holds || {}).find(([, r]) => r === 'zone')?.[0];
    if (zoneHoldId) fireHoldShockwave(zoneHoldId, '#7C3AED');
  }

  // First Ascent Integrity: NEVER stamp "FA Guest" on anonymous offline visitors!
  const me = getCurrentIdentity();
  let fas = Array.isArray(route.firstAscents) ? [...route.firstAscents] : [];
  let claimedRank = 0;

  if (prev !== 'top' && next === 'top') {
    route.topCount = (route.topCount || 0) + 1;
    // Award FA credit on cloud routes OR named local custom routes (never anonymous "Guest"!)
    if ((me.isCloud || (me.hasCustomName && route.source !== 'seed')) && fas.length < 3 && !fas.some((e) => e.uid === me.uid)) {
      fas.push({ uid: me.uid, name: me.name, photo: me.photo, at: Date.now() });
      route.firstAscents = fas;
      claimedRank = fas.length;
    }
  } else if (prev === 'top' && next !== 'top') {
    route.topCount = Math.max(0, (route.topCount || 0) - 1);
    // Cleanly revoke caller's FA slot on un-top!
    route.firstAscents = fas.filter((e) => e.uid !== me.uid);
  }

  if (prev === 'none' && (next === 'zone' || next === 'top')) {
    route.zoneCount = (route.zoneCount || 0) + 1;
  } else if (prev !== 'none' && next === 'none') {
    route.zoneCount = Math.max(0, (route.zoneCount || 0) - 1);
  }

  saveLocalRoutes();
  renderClimbView();
  renderRouteLists();
  renderAccountModalStats();

  if (next === 'top') {
    if (!me.isCloud && !me.hasCustomName) {
      showToast(`Topped ${route.name}!`, 3200, {
        actionLabel: 'Add name',
        onAction: () => {
          renderAccountUI();
          document.getElementById('account-modal').showModal();
          document.getElementById('guest-name-input').focus();
        },
      });
    } else {
      const badge = claimedRank === 1 ? ' · First Ascent!' : claimedRank > 1 ? ` · #${claimedRank} Ascent!` : '';
      showToast(`Topped ${route.name}${badge}`, 2200);
    }
  } else if (next === 'zone') {
    showToast(`Zoned ${route.name}`, 1500);
  } else {
    showToast('Cleared ascent mark', 1200);
  }

  if (state.authSession && isCloudReady()) {
    const res = await syncAscentToCloud(route, prev, next, {
      climberName: me.hasCustomName ? me.name : '',
      allowFaClaim: !me.isAnonymous || me.hasCustomName,
    });
    if (res) {
      route.topCount = res.topCount;
      route.zoneCount = res.zoneCount;
      route.firstAscents = res.firstAscents;
      renderClimbView();
      renderRouteLists();
      renderAccountModalStats();
    }
  }
}

// ============================================================================
// UI RENDERING: BROWSE CATALOG & DEDICATED CLIMB VIEW (MOBILE + DESKTOP)
// ============================================================================
function renderFilterChipsForTab(category, containerId) {
  const el = document.getElementById(containerId);
  const activeFilter = state.gradeFilters[category] || 'all';
  const filters = [
    { id: 'all',  label: 'Any' },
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
    b.setAttribute('aria-pressed', String(activeFilter === f.id));
    b.addEventListener('click', () => {
      state.gradeFilters[category] = f.id;
      renderRouteLists();
    });
    el.appendChild(b);
  }
}

function renderSingleRouteList(category, listElId, filterElId) {
  renderFilterChipsForTab(category, filterElId);
  const ul = document.getElementById(listElId);
  ul.innerHTML = '';

  const filtered = getFilteredRoutesForTab(category);

  // Update tab counts scoped to the current wall filter
  const wallScopedCount = state.routes.filter((r) => r.category === category && routeMatchesWall(r, state.wallFilter)).length;
  const countEl = document.getElementById(category === 'custom' ? 'count-custom' : 'count-gym');
  if (countEl) countEl.textContent = String(wallScopedCount);

  if (!filtered.length) {
    const li = document.createElement('li');
    li.className = 'empty-list-box';
    const hasWall = state.wallFilter !== 'overview';
    const hasGrade = (state.gradeFilters[category] || 'all') !== 'all';
    const msg = hasWall
      ? `No ${category === 'gym' ? 'gym tape' : 'custom'} climbs match on ${WALL_LABELS[state.wallFilter]}.`
      : `No ${category === 'gym' ? 'gym tape' : 'custom'} climbs match this filter.`;
    li.innerHTML = `<span>${escapeHtml(msg)}</span>`;
    if (hasWall || hasGrade) {
      const reset = document.createElement('button');
      reset.type = 'button';
      reset.className = 'btn-tonal';
      reset.textContent = hasWall ? 'Show all walls' : 'Show all grades';
      reset.addEventListener('click', () => {
        state.gradeFilters[category] = 'all';
        if (hasWall) setWallFilter('overview', { fly: true });
        else renderRouteLists();
      });
      li.appendChild(reset);
    }
    ul.appendChild(li);
    return;
  }

  for (const r of filtered) {
    const g = getGradeInfo(r.gradeIndex);
    const st = getAscentStatus(r.id);
    const wallTxt = WALL_LABELS[r.focus] || 'Gym';
    const holdN = Object.keys(r.holds || {}).length;
    const sendsTxt = r.topCount > 0 ? `${r.topCount} send${r.topCount === 1 ? '' : 's'}` : `${holdN} holds`;

    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'route-row-btn';

    const tapeDot = r.category === 'gym' && r.tapeColor
      ? `<span class="tape-dot" style="background:${escapeHtml(r.tapeColor)}" aria-hidden="true"></span>`
      : '';

    const statusHtml = st === 'top'
      ? `<span class="row-status-tag is-top">Topped</span>`
      : st === 'zone'
        ? `<span class="row-status-tag is-zone">Zoned</span>`
        : '';

    const setterPart = (r.setterName && r.setterName !== 'Home Gym' && r.setterName !== 'Wall Tape')
      ? ` · ${escapeHtml(r.setterName)}`
      : '';
    const tapePart = r.category === 'gym' && r.tapeLabel ? ` · ${escapeHtml(r.tapeLabel)}` : '';

    btn.innerHTML = `
      <span class="route-row-main">
        <span class="grade-swatch ${g.cls}">${escapeHtml(g.short)}</span>
        <span class="route-row-text">
          <span class="route-row-name">${escapeHtml(r.name)}</span>
          <span class="route-row-sub">${tapeDot}${escapeHtml(wallTxt)}${tapePart}${setterPart} · ${escapeHtml(sendsTxt)}</span>
        </span>
      </span>
      <span class="route-row-trail">
        ${statusHtml}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
      </span>
    `;
    btn.addEventListener('click', () => {
      haptic(8);
      enterClimbMode(r, { fly: true });
    });
    li.appendChild(btn);
    ul.appendChild(li);
  }
}

function renderRouteLists() {
  renderSingleRouteList('custom', 'route-list-custom', 'filter-custom');
  renderSingleRouteList('gym', 'route-list-gym', 'filter-gym');
}

function buildRoleLegendItems(holdsMap) {
  const present = new Set(Object.values(holdsMap || {}));
  const items = [];
  if (present.has('start_l') || present.has('start_r')) {
    items.push({ color: 'var(--pin-start)', label: 'L / R Start' });
  } else if (present.has('start_2')) {
    items.push({ color: 'var(--pin-start)', label: 'Match Start' });
  } else if (present.has('start')) {
    items.push({ color: 'var(--pin-start)', label: 'Start' });
  }
  if (present.has('hold')) items.push({ color: 'var(--pin-hold)', label: 'Hold (Any)' });
  if (present.has('zone')) items.push({ color: 'var(--pin-zone)', label: 'Zone' });
  if (present.has('foot')) items.push({ color: 'var(--pin-foot)', label: 'Foot Only' });
  if (present.has('hand')) items.push({ color: 'var(--pin-hand)', label: 'Hand Only' });
  if (present.has('top'))  items.push({ color: 'var(--pin-top)', label: 'Top' });
  return items;
}

function renderClimbView() {
  const r = getActiveRoute();
  if (!r) return;

  const g = getGradeInfo(r.gradeIndex);
  const st = getAscentStatus(r.id);
  const hasZone = routeHasZoneHold(r);
  const editable = canEditRoute(r);
  const wallTxt = WALL_LABELS[r.focus] || 'Gym';
  const holdN = Object.keys(r.holds || {}).length;
  const sendsText = r.topCount > 0 ? `${r.topCount} send${r.topCount === 1 ? '' : 's'}` : `${holdN} holds`;
  const notesText = r.notes || 'All marked holds are hand & foot OK unless tagged otherwise.';

  // Prev / Next climb neighbors inside the current filtered list
  const list = getFilteredRoutesForTab(r.category);
  const idx = list.findIndex((x) => x.id === r.id);
  const hasPrev = idx > 0;
  const hasNext = idx !== -1 && idx < list.length - 1;

  for (const id of ['mobile-prev-btn', 'desktop-prev-btn']) {
    const b = document.getElementById(id);
    if (b) b.disabled = !hasPrev;
  }
  for (const id of ['mobile-next-btn', 'desktop-next-btn']) {
    const b = document.getElementById(id);
    if (b) b.disabled = !hasNext;
  }

  // ---- Mobile Climb Dock ----
  const mGrade = document.getElementById('mobile-climb-grade');
  mGrade.className = `grade-swatch ${g.cls}`;
  mGrade.textContent = g.short;
  document.getElementById('mobile-climb-name').textContent = r.name;
  document.getElementById('mobile-climb-meta').textContent = `${wallTxt} · ${r.setterName || 'Gym'} · ${sendsText}`;
  document.getElementById('mobile-beta-notes').textContent = notesText;

  // ---- Desktop Inspector ----
  const dGrade = document.getElementById('desk-climb-grade');
  dGrade.className = `grade-swatch is-lg ${g.cls}`;
  dGrade.textContent = g.short;
  document.getElementById('desk-wall-tag').textContent = wallTxt;
  const dTape = document.getElementById('desk-tape-pill');
  if (r.category === 'gym' && r.tapeLabel) {
    dTape.hidden = false;
    dTape.innerHTML = `<span class="tape-dot" style="background:${escapeHtml(r.tapeColor || '#16A34A')}"></span><span>${escapeHtml(r.tapeLabel)}</span>`;
  } else {
    dTape.hidden = true;
  }
  document.getElementById('desk-climb-name').textContent = r.name;
  document.getElementById('desk-climb-meta').textContent = `Set by ${r.setterName || 'Gym'} · ${holdN} holds`;
  document.getElementById('desk-climb-notes').textContent = notesText;
  document.getElementById('desk-sends-count').textContent = r.topCount > 0 ? `${r.topCount} send${r.topCount === 1 ? '' : 's'}` : '';

  // Role Legend (only show special roles on mobile micro-pill; full key on desktop)
  const legendItems = buildRoleLegendItems(r.holds);
  const legendHtml = legendItems.map((it) =>
    `<span class="legend-item"><span class="role-dot" style="background:${it.color}"></span><span>${it.label}</span></span>`
  ).join('');
  document.getElementById('desk-role-legend').innerHTML = legendHtml;
  const mLegend = document.getElementById('mobile-role-legend');
  const hasSpecial = Object.values(r.holds || {}).some((role) => ['start_l', 'start_r', 'start_2', 'zone', 'foot', 'hand'].includes(role));
  mLegend.hidden = !hasSpecial;
  if (hasSpecial) mLegend.innerHTML = legendHtml;

  // Verified First Ascent Podium (never shows anonymous "FA Guest"!)
  const fas = (Array.isArray(r.firstAscents) ? r.firstAscents : []).filter((f) => f && f.name && f.name.toLowerCase() !== 'guest');
  const medals = ['FA', '#2', '#3'];
  const faHtml = fas.length
    ? fas.slice(0, 3).map((f, i) => `<span class="fa-badge"><span>${medals[i]}</span><span>${escapeHtml(f.name)}</span></span>`).join('')
    : `<span class="fa-empty">${r.source === 'cloud' ? 'First Ascent open' : 'Log your send to track progress'}</span>`;
  document.getElementById('mobile-fa-row').innerHTML = faHtml;
  document.getElementById('desk-fa-row').innerHTML = faHtml;

  // Ascent Buttons (Hide Zone completely when boulder has NO Zone hold!)
  const isTopped = st === 'top';
  const isZonedOnly = st === 'zone';
  for (const prefix of ['mobile', 'desk']) {
    const zBtn = document.getElementById(`${prefix}-btn-zone`);
    const tBtn = document.getElementById(`${prefix}-btn-top`);
    zBtn.hidden = !hasZone;
    zBtn.setAttribute('aria-pressed', String(isZonedOnly));
    zBtn.classList.toggle('is-implied-by-top', isTopped);
    document.getElementById(`${prefix}-zone-label`).textContent = (isZonedOnly || isTopped) ? 'Zoned' : 'Zone';

    tBtn.setAttribute('aria-pressed', String(isTopped));
    document.getElementById(`${prefix}-top-label`).textContent = isTopped ? 'Topped' : (hasZone ? 'Top' : 'Mark Topped');
  }

  // Edit / Delete visibility (Restricted cleanly on official seed routes!)
  document.getElementById('pop-edit-btn').hidden = !editable;
  document.getElementById('pop-delete-btn').hidden = !editable;
  document.getElementById('desk-edit-btn').hidden = !editable;
  document.getElementById('desk-delete-btn').hidden = !editable;

  // Popover spotlight toggle label
  document.getElementById('pop-spotlight-label').textContent = state.spotlight ? 'Brighten full wall' : 'Dim surrounding wall';
}

function stepClimb(delta) {
  const cur = getActiveRoute();
  if (!cur) return;
  const list = getFilteredRoutesForTab(cur.category);
  const idx = list.findIndex((x) => x.id === cur.id);
  const next = list[idx + delta];
  if (next) {
    haptic(8);
    enterClimbMode(next, { fly: true });
  }
}

async function handleDeleteActiveRoute() {
  const r = getActiveRoute();
  if (!r || !canEditRoute(r)) return;
  const ok = await confirmAction({
    title: 'Delete boulder?',
    desc: `"${r.name}" will be permanently removed.`,
    okLabel: 'Delete',
    cancelLabel: 'Keep',
  });
  if (!ok) return;

  const idx = state.routes.findIndex((x) => x.id === r.id);
  if (idx !== -1) state.routes.splice(idx, 1);
  if (r.source === 'cloud' && state.authSession) {
    try { await deleteCloudRoute(r.id); } catch (_) {}
  }
  saveLocalRoutes();
  showToast(`Deleted "${r.name}"`);
  enterBrowseMode({ flyToCurrentWall: true });
}

// ============================================================================
// ACCESSIBLE CATEGORY TABS
// ============================================================================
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
      if (selected) item.panel.removeAttribute('hidden');
      else item.panel.setAttribute('hidden', 'until-found');
    }
  }

  for (const item of tabs) {
    item.tab.addEventListener('click', () => activateTab(item.id));
    item.panel.addEventListener('beforematch', () => activateTab(item.id));
  }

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
// PROFILE, INTERACTIVE LOGBOOK & CLEAN OPTIONAL GOOGLE SYNC
// ============================================================================
function openLinkGoogleModal() {
  let tops = 0, zones = 0;
  for (const v of Object.values(state.ascents)) {
    if (v.status === 'top') { tops++; zones++; }
    else if (v.status === 'zone') zones++;
  }
  const me = getCurrentIdentity();
  const customOwned = state.routes.filter((r) =>
    (r.source === 'local' && !String(r.id).startsWith('shared_')) ||
    (r.source === 'cloud' && r.setterUid && r.setterUid === me.uid)
  ).length;

  const parts = [];
  if (tops) parts.push(`${tops} Top${tops === 1 ? '' : 's'}`);
  if (zones) parts.push(`${zones} Zone${zones === 1 ? '' : 's'}`);
  if (customOwned) parts.push(`${customOwned} Custom Climb${customOwned === 1 ? '' : 's'}`);
  document.getElementById('link-progress-summary').textContent = parts.length
    ? `Carries over: ${parts.join(' · ')}`
    : 'Syncs all future sends, climbs & First Ascents';

  document.getElementById('link-google-modal').showModal();
}

async function triggerGoogleLinkFlow(closeModalEl = null) {
  try {
    const res = await linkOrSignInWithGoogle();
    if (closeModalEl && closeModalEl.open) closeModalEl.close();
    if (res?.user) {
      await handleAuthSessionChange(res.user);
      const msg = res.mode === 'linked'
        ? `Linked Google (${res.user.displayName}) — guest progress kept!`
        : res.mode === 'merged'
          ? `Signed in as ${res.user.displayName} — guest sends merged!`
          : `Signed in as ${res.user.displayName}`;
      showToast(msg, 2800);
    }
  } catch (err) {
    if (err.code === 'auth/popup-closed-by-user') return;
    if (err.code === 'auth/unauthorized-domain') {
      showToast('Add this domain in Firebase Auth → Authorized domains', 3800);
      return;
    }
    showToast(err.message || 'Could not link Google account', 2800);
  }
}

function renderAccountUI() {
  const user = state.cloudUser; // Linked permanent Google user
  const isAnonCloud = Boolean(state.authSession?.isAnonymous);
  const configured = isCloudConfigured() && isCloudReady();

  const topAvatar = document.getElementById('top-avatar');
  const topLabel = document.getElementById('top-account-label');
  const topGoogleBtn = document.getElementById('top-google-link-btn');
  const quickLinkBtn = document.getElementById('profile-quick-link-btn');
  const badge = document.getElementById('cloud-status-badge');
  const guestRefresh = document.getElementById('guest-refresh-btn');
  const guestBlock = document.getElementById('guest-name-block');
  const signedInBlock = document.getElementById('google-signed-in-block');
  const signInBlock = document.getElementById('google-signin-block');

  // Admin JSON setup ONLY visible when ?admin=1 is explicitly in URL!
  document.getElementById('firebase-connect-fold').hidden = !isAdminMode();

  if (user) {
    topLabel.textContent = (user.displayName || 'Climber').split(' ')[0];
    topAvatar.innerHTML = user.photoURL
      ? `<img src="${escapeHtml(user.photoURL)}" alt="" referrerpolicy="no-referrer">`
      : escapeHtml((user.displayName || 'C').charAt(0).toUpperCase());
    if (topGoogleBtn) topGoogleBtn.hidden = true;
    if (quickLinkBtn) quickLinkBtn.hidden = true;
    badge.textContent = 'Google Linked';
    badge.classList.add('is-live');
    guestRefresh.hidden = true;
    guestBlock.hidden = true;
    signedInBlock.hidden = false;
    signInBlock.hidden = true;
    document.getElementById('modal-user-name').textContent = user.displayName || 'Climber';
    document.getElementById('modal-avatar').innerHTML = topAvatar.innerHTML;
  } else {
    const me = getCurrentIdentity();
    topLabel.textContent = me.hasCustomName ? me.name : 'Profile';
    topAvatar.textContent = me.name.charAt(0).toUpperCase();
    document.getElementById('guest-name-input').value = me.hasCustomName ? me.name : '';

    // Show subtle Google "G" icon pill in Top Bar & Profile header for Guests when cloud is ready!
    if (topGoogleBtn) topGoogleBtn.hidden = !configured;
    if (quickLinkBtn) quickLinkBtn.hidden = !configured;

    badge.textContent = isAnonCloud
      ? 'Guest · Synced'
      : configured
        ? 'Guest · Cloud Ready'
        : 'Saved on device';
    badge.classList.toggle('is-live', configured || isAnonCloud);
    guestRefresh.hidden = !configured;
    guestBlock.hidden = false;
    signedInBlock.hidden = true;
    signInBlock.hidden = !configured;
  }
  renderAccountModalStats();
}

function renderAccountModalStats() {
  let tops = 0, zones = 0, fas = 0;
  const sentEntries = [];

  for (const [rid, v] of Object.entries(state.ascents)) {
    if (v.status === 'top') { tops++; zones++; sentEntries.push({ rid, status: 'top', at: v.toppedAt || 0 }); }
    else if (v.status === 'zone') { zones++; sentEntries.push({ rid, status: 'zone', at: v.zonedAt || 0 }); }
  }

  const me = getCurrentIdentity();
  for (const r of state.routes) {
    // Count genuine #1 First Ascents only!
    if (r.firstAscents?.[0]?.uid === me.uid) fas++;
  }

  document.getElementById('prof-tops').textContent = String(tops);
  document.getElementById('prof-zones').textContent = String(zones);
  document.getElementById('prof-fas').textContent = String(fas);

  // Interactive Logbook list (tap any climbed route to jump right to it!)
  const logSection = document.getElementById('logbook-section');
  const logList = document.getElementById('logbook-list');
  sentEntries.sort((a, b) => b.at - a.at);
  logList.innerHTML = '';

  let shown = 0;
  for (const item of sentEntries) {
    const route = state.routes.find((r) => r.id === item.rid);
    if (!route) continue;
    shown++;
    const g = getGradeInfo(route.gradeIndex);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'route-row-btn';
    b.innerHTML = `
      <span class="route-row-main">
        <span class="grade-swatch ${g.cls}">${escapeHtml(g.short)}</span>
        <span class="route-row-text">
          <span class="route-row-name">${escapeHtml(route.name)}</span>
          <span class="route-row-sub">${escapeHtml(WALL_LABELS[route.focus] || 'Gym')}</span>
        </span>
      </span>
      <span class="row-status-tag ${item.status === 'top' ? 'is-top' : 'is-zone'}">${item.status === 'top' ? 'Topped' : 'Zoned'}</span>
    `;
    b.addEventListener('click', () => {
      document.getElementById('account-modal').close();
      enterClimbMode(route, { fly: true });
    });
    li.appendChild(b);
    logList.appendChild(li);
  }
  logSection.hidden = shown === 0;
}

async function handleAuthSessionChange(session) {
  state.authSession = session || null;
  state.cloudUser = session && !session.isAnonymous ? session : null;
  renderAccountUI();
  if (!isCloudReady()) return;

  try {
    // Migrate locally-saved custom boulders when signed into Google (or anonymous cloud session)
    if (session) {
      const me = getCurrentIdentity();
      const localDrafts = state.routes.filter((r) => r.source === 'local' && !String(r.id).startsWith('shared_'));
      for (const lr of localDrafts) {
        try {
          const oldId = lr.id;
          const newCloudId = await saveCloudRoute(lr, me.name);
          if (newCloudId) {
            lr.id = newCloudId;
            lr.source = 'cloud';
            lr.setterUid = session.uid;
            if (!session.isAnonymous && session.displayName) lr.setterName = session.displayName;
            if (state.ascents[oldId]) {
              state.ascents[newCloudId] = state.ascents[oldId];
              delete state.ascents[oldId];
            }
          }
        } catch (_) {}
      }
      saveLocalRoutes();
    }

    const cloudRoutes = await fetchCloudRoutes();
    mergeCloudRoutes(cloudRoutes);

    if (session) {
      const me = getCurrentIdentity();
      const cloudAscents = await fetchUserAscents(session.uid);
      for (const [rid, localVal] of Object.entries(state.ascents)) {
        if (!cloudAscents[rid] && localVal.status !== 'none') {
          const route = state.routes.find((r) => r.id === rid);
          if (route) {
            await syncAscentToCloud(route, 'none', localVal.status, {
              climberName: me.hasCustomName ? me.name : '',
              allowFaClaim: !me.isAnonymous || me.hasCustomName,
            });
          }
        }
      }
      state.ascents = { ...state.ascents, ...cloudAscents };
      saveLocalAscents();
      renderRouteLists();
      if (state.appMode === 'climb') renderClimbView();
      renderAccountModalStats();
    }
  } catch (err) {
    console.warn('Cloud sync warning:', err);
  }
}

// ============================================================================
// PUBLISH BOULDER MODAL (1-Tap Grade Pills + Inline Name + Post-Publish Share!)
// ============================================================================
function populateSaveModalControls() {
  const grid = document.getElementById('grade-pill-grid');
  grid.innerHTML = '';
  for (const g of GRADES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'grade-pick-btn';
    b.textContent = g.short;
    b.dataset.gradeIdx = String(g.idx);
    b.setAttribute('aria-pressed', String(state.draftGradeIdx === g.idx));
    b.addEventListener('click', () => {
      state.draftGradeIdx = g.idx;
      for (const el of grid.querySelectorAll('button')) {
        el.setAttribute('aria-pressed', String(el === b));
      }
    });
    grid.appendChild(b);
  }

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

function openSaveModal() {
  const roles = Object.values(state.selected);
  if (roles.length === 0) {
    showToast('Tap at least one hold on the wall first', 1800);
    return;
  }

  const wall = detectPrimaryWallFromHolds(state.selected);
  const startCount = roles.filter((r) => r.startsWith('start')).length;
  const topCount = roles.filter((r) => r === 'top').length;

  document.getElementById('save-summary-pill').textContent =
    `${WALL_LABELS[wall] || 'Wall'} · ${roles.length} hold${roles.length === 1 ? '' : 's'}${startCount ? ` · ${startCount} Start` : ''}${topCount ? ` · ${topCount} Top` : ''}`;

  const warn = document.getElementById('save-warn-note');
  if (!startCount || !topCount) {
    const missing = [!startCount ? 'Start' : '', !topCount ? 'Top' : ''].filter(Boolean).join(' & ');
    warn.textContent = `Tip: You haven't tagged a ${missing} hold yet — you can still publish or go back to add one.`;
    warn.hidden = false;
  } else {
    warn.hidden = true;
  }

  for (const b of document.querySelectorAll('#grade-pill-grid button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.gradeIdx) === state.draftGradeIdx));
  }

  const isGymCb = document.getElementById('save-is-gym-tape');
  isGymCb.checked = state.draftCategory === 'gym';
  document.getElementById('tape-fields-wrap').hidden = !isGymCb.checked;

  const me = getCurrentIdentity();
  const nameWrap = document.getElementById('save-setter-name-wrap');
  nameWrap.hidden = !me.isAnonymous && me.isCloud || me.hasCustomName;
  if (!nameWrap.hidden) document.getElementById('save-setter-name').value = '';

  document.getElementById('setter-credit-preview').textContent = (me.isCloud && !me.isAnonymous)
    ? `Publishing to cloud as ${me.name}`
    : me.isAnonymous
      ? `Publishing as Guest (${me.name}) · Link Google anytime to keep ownership`
      : me.hasCustomName
        ? `Saving as ${me.name}`
        : 'Saved on this device · Shareable via QR immediately';

  const isEdit = Boolean(state.editingRouteId);
  document.getElementById('save-modal-title').textContent = isEdit ? 'Update Boulder' : 'Publish Boulder';
  document.getElementById('save-confirm-btn').textContent = isEdit ? 'Save Changes' : 'Publish Boulder';
  document.getElementById('save-modal').showModal();
}

async function confirmSaveRoute() {
  const gInfo = getGradeInfo(state.draftGradeIdx);
  const name = document.getElementById('route-name').value.trim() || `${gInfo.short} Boulder`;
  const notes = document.getElementById('route-notes').value.trim();
  const isGym = document.getElementById('save-is-gym-tape').checked;
  state.draftCategory = isGym ? 'gym' : 'custom';
  const tapeLabel = document.getElementById('route-tape-label').value.trim();
  const focus = detectPrimaryWallFromHolds(state.selected);

  // Capture inline climber name if provided right inside Publish modal!
  const inlineName = document.getElementById('save-setter-name')?.value?.trim();
  if (inlineName && !state.cloudUser) {
    state.guestProfile.name = inlineName.slice(0, 32);
    saveGuestProfile();
    renderAccountUI();
  }

  const me = getCurrentIdentity();
  const isNew = !state.editingRouteId;
  const existing = state.editingRouteId ? state.routes.find((r) => r.id === state.editingRouteId) : null;
  let savedRoute;

  if (existing) {
    existing.name = name;
    existing.gradeIndex = gInfo.idx;
    existing.grade = gInfo.short;
    existing.category = state.draftCategory;
    existing.tapeColor = isGym ? state.draftTapeColor : '';
    existing.tapeLabel = isGym ? tapeLabel : '';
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
      tapeColor: isGym ? state.draftTapeColor : '',
      tapeLabel: isGym ? tapeLabel : '',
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

  if (state.authSession && isCloudReady()) {
    try {
      const cloudId = await saveCloudRoute(savedRoute, me.name);
      if (cloudId) {
        savedRoute.id = cloudId;
        savedRoute.source = 'cloud';
        savedRoute.setterUid = state.authSession.uid;
      }
    } catch (err) {
      console.warn('Cloud publish failed, saved locally:', err);
    }
  }

  state.routes = sortRoutes(state.routes);
  saveLocalRoutes();
  document.getElementById('save-modal').close();
  exitSetterMode(false);

  // Switch active tab to match category and enter Climb View!
  document.getElementById(savedRoute.category === 'gym' ? 'tab-gym' : 'tab-custom').click();
  renderRouteLists();
  enterClimbMode(savedRoute, { fly: true });
  haptic([14, 30, 18]);

  // Eliminate Post-Publish Share Dead End: immediately open Share / QR sheet for new boulders!
  if (isNew) {
    openRouteShareModal(savedRoute, { postPublish: true });
  } else {
    showToast(`Updated "${savedRoute.name}"`, 2000);
  }
}

// ============================================================================
// DIALOG LIGHT-DISMISS, POPOVER FALLBACK & COPY BUTTONS
// ============================================================================
function initDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, dialog); });
    dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, dialog)) dialog.close(); });
  }
}

function initPopoverAnchorFallback() {
  if (CSS.supports('position-area: block-end')) return;
  const trigger = document.getElementById('climb-more-btn');
  const pop = document.getElementById('climb-more-popover');
  if (!trigger || !pop) return;
  pop.addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'open') return;
    const tr = trigger.getBoundingClientRect();
    pop.style.top = `${Math.min(window.innerHeight - 190, tr.bottom + 8)}px`;
    pop.style.right = `${Math.max(12, window.innerWidth - tr.right)}px`;
    pop.style.left = 'auto';
  });
}

function initCopyButtons() {
  const timers = new WeakMap();
  function legacyCopy(text) {
    const prev = document.activeElement;
    const f = Object.assign(document.createElement('textarea'), { value: text });
    f.setAttribute('readonly', '');
    f.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(f);
    f.select();
    try { return document.execCommand('copy'); } finally { f.remove(); prev?.focus({ preventScroll: true }); }
  }
  function report(button, ok) {
    const tip = button.nextElementSibling;
    clearTimeout(timers.get(button));
    button.toggleAttribute('data-copied', ok);
    if (tip) tip.textContent = ok ? 'Copied' : 'Copy failed';
    timers.set(button, setTimeout(() => {
      button.removeAttribute('data-copied');
      if (tip) tip.textContent = '';
    }, 1800));
  }
  async function copy(button, target) {
    const text = target.matches('input, textarea') ? target.value : target.innerText.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      haptic(12);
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
      const btn = e.target.closest('button[command="--copy"]');
      if (!btn) return;
      const target = document.getElementById(btn.getAttribute('commandfor'));
      if (target) copy(btn, target);
    });
  }
}

function initClimbDockSwipe() {
  const dock = document.querySelector('.climb-dock-head');
  if (!dock) return;
  let sx = 0, sy = 0;
  dock.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
  }, { passive: true });
  dock.addEventListener('touchend', (e) => {
    if (!e.changedTouches.length) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      stepClimb(dx < 0 ? 1 : -1);
    }
  }, { passive: true });
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
async function boot() {
  loadLocalStore();
  applyThemePreference(state.themePref, false);
  buildWallCapsules();
  populateSaveModalControls();
  initCategoryTabs();
  initBottomSheetGestures();
  initDialogLightDismissFallback();
  initPopoverAnchorFallback();
  initCopyButtons();
  initFlatPinchZoom();
  initClimbDockSwipe();
  initThree();

  // Check URL ?wall=C deep-link for QR Echo Effect!
  const urlWallParam = (new URLSearchParams(window.location.search).get('wall') || '').toLowerCase();
  const initialWall = URL_WALL_MAP[urlWallParam] || 'overview';

  const resp = await fetch(`./gym_data.json?${ASSET_VER}`);
  state.data = await resp.json();

  // Mount 3D meshes immediately & stream textures progressively without blocking the Browse UI!
  const shared = decodeRouteFromHash();
  const priorityWall = shared?.focus || initialWall;
  loadGymInto3DProgressive(state.data, priorityWall);

  loadInitialRoutes();
  renderAccountUI();

  if (shared) {
    // Save shared route locally (deterministic ID!) so re-scanning retains ascents
    const existing = state.routes.find((r) => r.id === shared.id);
    const targetRoute = existing || shared;
    if (!existing) {
      state.routes = sortRoutes([shared, ...state.routes]);
      saveLocalRoutes();
    }
    document.getElementById(targetRoute.category === 'gym' ? 'tab-gym' : 'tab-custom').click();
    renderRouteLists();
    enterClimbMode(targetRoute, { fly: true });
    showToast(`Opened "${targetRoute.name}" (${targetRoute.grade})`, 2400);
  } else {
    // Clean Browse-First landing: bright 3D wall + zero pre-selected blackout + 4–5 cards visible!
    setWallFilter(initialWall, { fly: false });
    enterBrowseMode({ flyToCurrentWall: true });
    requestAnimationFrame(() => {
      syncBrowseWallDockPos();
      updateCameraTargetOffset(true);
      flyCameraTo(initialWall, { duration: 1 });
    });
  }

  // Optional Google Cloud + Anonymous Guest sync in background (zero blocking!)
  initCloud({ onAuthChange: handleAuthSessionChange }).then(() => renderAccountUI());

  // ---- Wire Events ----
  document.getElementById('toast-action-btn').addEventListener('click', () => {
    document.getElementById('toast-pill').classList.remove('is-visible');
    if (toastActionCb) toastActionCb();
  });

  document.getElementById('fit-cam-btn').addEventListener('click', () => flyCameraTo(state.wallFilter || 'overview'));
  document.getElementById('wall-filter-clear').addEventListener('click', () => setWallFilter('overview', { fly: true }));

  // Climb View Navigation & Top Bar
  document.getElementById('climb-back-btn').addEventListener('click', () => enterBrowseMode({ flyToCurrentWall: true }));
  document.getElementById('desktop-back-btn').addEventListener('click', () => enterBrowseMode({ flyToCurrentWall: true }));
  document.getElementById('view-3d-btn').addEventListener('click', () => setViewMode('3d'));
  document.getElementById('view-flat-btn').addEventListener('click', () => setViewMode('flat'));
  document.getElementById('setter-3d-btn').addEventListener('click', () => setViewMode('3d'));
  document.getElementById('setter-2d-btn').addEventListener('click', () => setViewMode('flat'));

  document.getElementById('climb-share-btn').addEventListener('click', () => openRouteShareModal(getActiveRoute()));
  document.getElementById('desk-share-btn').addEventListener('click', () => openRouteShareModal(getActiveRoute()));

  // Overflow Popover items
  const closeMorePopover = () => { try { document.getElementById('climb-more-popover').hidePopover(); } catch (_) {} };
  document.getElementById('pop-recenter-btn').addEventListener('click', () => {
    closeMorePopover();
    flyCameraToRoute(getActiveRoute());
  });
  document.getElementById('pop-spotlight-btn').addEventListener('click', () => {
    closeMorePopover();
    state.spotlight = !state.spotlight;
    redrawAllPanels();
    renderClimbView();
  });
  document.getElementById('pop-edit-btn').addEventListener('click', () => {
    closeMorePopover();
    const r = getActiveRoute();
    if (r && canEditRoute(r)) enterSetterMode(r);
  });
  document.getElementById('pop-delete-btn').addEventListener('click', () => {
    closeMorePopover();
    handleDeleteActiveRoute();
  });
  document.getElementById('desk-edit-btn').addEventListener('click', () => {
    const r = getActiveRoute();
    if (r && canEditRoute(r)) enterSetterMode(r);
  });
  document.getElementById('desk-delete-btn').addEventListener('click', handleDeleteActiveRoute);

  // Mobile Beta Drawer toggle + Prev/Next climb stepping
  document.getElementById('mobile-beta-toggle').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const drawer = document.getElementById('mobile-beta-drawer');
    const nextOpen = drawer.hidden;
    drawer.hidden = !nextOpen;
    btn.setAttribute('aria-expanded', String(nextOpen));
    requestAnimationFrame(() => updateCameraTargetOffset(false));
  });
  document.getElementById('mobile-prev-btn').addEventListener('click', () => stepClimb(-1));
  document.getElementById('mobile-next-btn').addEventListener('click', () => stepClimb(1));
  document.getElementById('desktop-prev-btn').addEventListener('click', () => stepClimb(-1));
  document.getElementById('desktop-next-btn').addEventListener('click', () => stepClimb(1));

  // Ascent Logging (Mobile + Desktop)
  document.getElementById('mobile-btn-zone').addEventListener('click', () => toggleAscent('zone'));
  document.getElementById('mobile-btn-top').addEventListener('click', () => toggleAscent('top'));
  document.getElementById('desk-btn-zone').addEventListener('click', () => toggleAscent('zone'));
  document.getElementById('desk-btn-top').addEventListener('click', () => toggleAscent('top'));

  // Create Mode Entry & Setter Tools
  document.getElementById('create-route-btn').addEventListener('click', () => enterSetterMode(null));

  document.getElementById('tool-start').addEventListener('click', () => {
    state.activeTool = state.startVariant;
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools();
  });
  document.getElementById('tool-hold').addEventListener('click', () => {
    state.activeTool = 'hold';
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools();
  });
  document.getElementById('tool-top').addEventListener('click', () => {
    state.activeTool = 'top';
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools();
  });
  document.getElementById('tool-more').addEventListener('click', () => {
    state.openMoreBar = !state.openMoreBar;
    if (state.openMoreBar && !['zone', 'foot', 'hand', 'erase'].includes(state.activeTool)) {
      state.activeTool = state.moreVariant;
    }
    haptic(8);
    renderSetterTools();
  });

  for (const btn of document.querySelectorAll('#setter-start-bar [data-start-variant]')) {
    btn.addEventListener('click', () => {
      state.startVariant = btn.dataset.startVariant;
      state.activeTool = state.startVariant;
      haptic(8);
      renderSetterTools();
    });
  }
  for (const btn of document.querySelectorAll('#setter-more-bar [data-more-role]')) {
    btn.addEventListener('click', () => {
      state.moreVariant = btn.dataset.moreRole;
      state.activeTool = state.moreVariant;
      state.openMoreBar = false;
      haptic(8);
      renderSetterTools();
    });
  }

  document.getElementById('undo-btn').addEventListener('click', undoLastEdit);
  document.getElementById('clear-holds-btn').addEventListener('click', async () => {
    if (!Object.keys(state.selected).length) return;
    const ok = await confirmAction({
      title: 'Clear all holds?',
      desc: `Remove all ${Object.keys(state.selected).length} selected holds from this draft?`,
      okLabel: 'Clear',
      cancelLabel: 'Keep',
    });
    if (!ok) return;
    pushUndo();
    state.selected = {};
    redrawAllPanels();
  });
  document.getElementById('setter-cancel-btn').addEventListener('click', async () => {
    const n = Object.keys(state.selected).length;
    if (n > 0) {
      const ok = await confirmAction({
        title: 'Discard draft?',
        desc: `You have ${n} hold${n === 1 ? '' : 's'} placed. Discard your changes?`,
        okLabel: 'Discard',
        cancelLabel: 'Keep editing',
      });
      if (!ok) return;
    }
    exitSetterMode(true);
  });
  document.getElementById('setter-save-btn').addEventListener('click', openSaveModal);

  // Publish Modal
  document.getElementById('save-modal-close').addEventListener('click', () => document.getElementById('save-modal').close());
  document.getElementById('save-is-gym-tape').addEventListener('change', (e) => {
    document.getElementById('tape-fields-wrap').hidden = !e.target.checked;
  });
  document.getElementById('save-confirm-btn').addEventListener('click', confirmSaveRoute);

  // Share / QR Modal
  document.getElementById('qr-modal-close').addEventListener('click', () => document.getElementById('qr-modal').close());
  document.getElementById('qr-done-btn').addEventListener('click', () => document.getElementById('qr-modal').close());
  document.getElementById('native-share-btn').addEventListener('click', async () => {
    const url = document.getElementById('share-url-input').value;
    const active = getActiveRoute();
    const title = active ? `${active.name} (${active.grade})` : 'Open Climb Boulder';
    try { await navigator.share({ title, url }); } catch (_) {}
  });

  // Profile, Logbook, Appearance & Gym QR Modals
  const accountModal = document.getElementById('account-modal');
  document.getElementById('account-open-btn').addEventListener('click', () => {
    renderAccountUI();
    accountModal.showModal();
  });
  document.getElementById('account-modal-close').addEventListener('click', () => accountModal.close());

  document.getElementById('guest-name-save').addEventListener('click', () => {
    const val = document.getElementById('guest-name-input').value.trim();
    state.guestProfile.name = val.slice(0, 32);
    saveGuestProfile();
    renderAccountUI();
    showToast(val ? `Name saved as ${val}` : 'Cleared climber name', 1600);
  });

  // Top Bar subtle Google "G" Link Pill + Dedicated Link Google Modal
  const linkModal = document.getElementById('link-google-modal');
  document.getElementById('top-google-link-btn').addEventListener('click', openLinkGoogleModal);
  document.getElementById('profile-quick-link-btn').addEventListener('click', () => {
    accountModal.close();
    openLinkGoogleModal();
  });
  document.getElementById('link-google-close').addEventListener('click', () => linkModal.close());
  document.getElementById('link-google-stay-btn').addEventListener('click', () => linkModal.close());
  document.getElementById('link-google-confirm-btn').addEventListener('click', () => triggerGoogleLinkFlow(linkModal));

  document.getElementById('google-signin-btn').addEventListener('click', () => triggerGoogleLinkFlow(accountModal));
  document.getElementById('google-signout-btn').addEventListener('click', async () => {
    await signOutGoogle();
    showToast('Signed out — continuing as Guest');
  });
  const refreshCloud = async () => {
    const list = await fetchCloudRoutes();
    mergeCloudRoutes(list);
    showToast('Routes refreshed');
  };
  document.getElementById('cloud-refresh-btn').addEventListener('click', refreshCloud);
  document.getElementById('guest-refresh-btn').addEventListener('click', refreshCloud);

  // Appearance 3-State Switcher + Cross-Tab & System Sync
  for (const b of document.querySelectorAll('#theme-seg-control button')) {
    b.addEventListener('click', () => applyThemePreference(b.dataset.themeChoice, true));
  }
  window.addEventListener('storage', (e) => {
    if (e.key === THEME_KEY) applyThemePreference(e.newValue || 'light', false);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.themePref === 'light dark') applyThemePreference('light dark', false);
  });

  // Gym Entrance & Wall QR Placards
  document.getElementById('open-gym-qr-btn').addEventListener('click', () => {
    accountModal.close();
    renderGymQrModal();
    document.getElementById('gym-qr-modal').showModal();
  });
  document.getElementById('gym-qr-close').addEventListener('click', () => document.getElementById('gym-qr-modal').close());
  document.getElementById('gym-qr-download-btn').addEventListener('click', () => {
    const svgHtml = document.getElementById('gym-qr-svg-host').innerHTML;
    const blob = new Blob([svgHtml], { type: 'image/svg+xml' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `open-climb-qr-${state.gymQrWall}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  // Admin Firebase Config (only reachable with ?admin=1)
  document.getElementById('firebase-cfg-save').addEventListener('click', async () => {
    try {
      const parsed = JSON.parse(document.getElementById('firebase-cfg-input').value.trim());
      saveRuntimeFirebaseConfig(parsed);
      const res = await initCloud({ onAuthChange: handleAuthSessionChange });
      renderAccountUI();
      showToast(res.connected ? 'Cloud connected' : 'Config saved (check keys)', 2400);
    } catch (err) {
      showToast('Invalid JSON: ' + err.message, 2600);
    }
  });
  document.getElementById('firebase-cfg-clear').addEventListener('click', async () => {
    await clearRuntimeFirebaseConfig();
    state.cloudUser = null;
    state.authSession = null;
    renderAccountUI();
    showToast('Disconnected cloud config');
  });

  // 2D Zoom controls
  document.getElementById('flat-zoom-in').addEventListener('click', () => { state.flatZoom = Math.min(2.6, state.flatZoom * 1.25); renderFlatStrip(); });
  document.getElementById('flat-zoom-out').addEventListener('click', () => { state.flatZoom = Math.max(0.65, state.flatZoom / 1.25); renderFlatStrip(); });
  document.getElementById('flat-zoom-reset').addEventListener('click', () => { state.flatZoom = 1.0; renderFlatStrip(); });

  // Responsive breakpoint transition
  window.matchMedia('(min-width: 960px)').addEventListener('change', () => {
    setAppMode(state.appMode);
    if (state.appMode === 'climb') renderClimbView();
  });

  // Keyboard shortcuts (Undo in Create, Left/Right arrows in Climb View)
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.matches('input, textarea, select')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && state.settingMode) {
      e.preventDefault();
      undoLastEdit();
    } else if (state.appMode === 'climb' && !document.querySelector('dialog[open]')) {
      if (e.key === 'ArrowLeft') stepClimb(-1);
      else if (e.key === 'ArrowRight') stepClimb(1);
      else if (e.key === 'Escape') enterBrowseMode({ flyToCurrentWall: true });
    }
  });
}

boot().catch((err) => {
  console.error(err);
  showToast('Load error: ' + err.message, 5000);
});
