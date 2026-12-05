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
  saveUserDisplayName,
  fetchCloudRoutes,
  fetchUserAscents,
  saveCloudRoute,
  deleteCloudRoute,
  syncAscentToCloud,
  saveRuntimeFirebaseConfig,
  clearRuntimeFirebaseConfig,
} from './cloud.js?v=10';

// Conditional Popover polyfill only when native support is missing
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

// ============================================================================
// JAPANESE KYŪ / DAN GRADING SYSTEM (8級 -> 1級 -> 初段 -> 四段)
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

// Unified industrial high-contrast hold roles (identical labels across 3D AND 2D!)
const HOLD_ROLES = {
  hold:    { label: 'Hold',        pin: '',      pinCls: '',         color: '#0284C7', code: 'a' },
  start:   { label: 'Start',       pin: 'START', pinCls: 'is-start', color: '#15803D', code: 's' },
  start_l: { label: 'Left Start',  pin: 'L',     pinCls: 'is-start', color: '#15803D', code: 'l' },
  start_r: { label: 'Right Start', pin: 'R',     pinCls: 'is-start', color: '#15803D', code: 'r' },
  start_2: { label: 'Match Start', pin: 'MATCH', pinCls: 'is-start', color: '#15803D', code: 'm' },
  top:     { label: 'Top',         pin: 'TOP',   pinCls: 'is-top',   color: '#E11D48', code: 't' },
  zone:    { label: 'Zone',        pin: 'ZONE',  pinCls: 'is-zone',  color: '#6D28D9', code: 'z' },
  foot:    { label: 'Foot Only',   pin: 'FOOT',  pinCls: 'is-foot',  color: '#D97706', code: 'f' },
  hand:    { label: 'Hand Only',   pin: 'HAND',  pinCls: 'is-hand',  color: '#2563EB', code: 'h' },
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

// Map panels to clean top-level gym sectors A..F (cheek walls map naturally to adjacent wall sectors)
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

// ============================================================================
// EXACT GYM 3D GEOMETRY CONSTANTS & ZERO-OCCLUSION CAMERA VANTAGES
// ============================================================================
const GYM_DIMS = {
  Z_FRONT: 5.20,
  XB0: 0.00,
  XB1: 3.45,
  XC1: 7.10,
  XD1: 10.75,
  XE1: 14.30,
  zTopB: 1.928,
  zTopC: 3.097,
  zLipD: 2.918,
  zTopD: 3.482,
  zTopE: 1.321,
};

const { Z_FRONT, XB0, XB1, XC1, XD1, XE1, zTopB, zTopC, zLipD, zTopD, zTopE } = GYM_DIMS;

// Exact 3D polygon vertices per wall panel (shared by mesh builder AND closed-form frustum fitter!)
const WALL_POLY_VERTS = {
  wall_A: [
    [XB0, 3.92, Z_FRONT], [XB0, 3.92, zTopB], [XB0, 0.58, 0], [XB0, 0, 0], [XB0, 0, Z_FRONT],
  ],
  campus: [
    [1.55, 3.92, Z_FRONT], [XB0, 3.92, Z_FRONT], [XB0, 0, Z_FRONT], [1.55, 0, Z_FRONT],
  ],
  wall_B: [
    [XB0, 3.92, zTopB], [XB1, 3.92, zTopB], [XB0, 0.58, 0], [XB1, 0.58, 0], [XB0, 0, 0], [XB1, 0, 0],
  ],
  wall_C_left: [
    [XB1, 0.58, 0], [XB1, 3.92, zTopB], [XB1, 4.05, zTopC], [XB1, 0.55, 0],
  ],
  wall_C: [
    [XB1, 4.05, zTopC], [XC1, 4.05, zTopC], [XB1, 0.55, 0], [XC1, 0.55, 0], [XB1, 0, 0], [XC1, 0, 0],
  ],
  wall_D_left: [
    [XC1, 0.55, 0], [XC1, 4.05, zTopC], [XC1, 4.15, zTopD], [XC1, 2.60, zLipD], [XC1, 0.48, 0],
  ],
  wall_D_upper: [
    [XC1, 4.15, zTopD], [XD1, 4.15, zTopD], [XD1, 2.60, zLipD], [XC1, 2.60, zLipD],
  ],
  wall_D_lower: [
    [XC1, 2.60, zLipD], [XD1, 2.60, zLipD], [XC1, 0.48, 0], [XD1, 0.48, 0], [XC1, 0, 0], [XD1, 0, 0],
  ],
  wall_D_right: [
    [XD1, 4.15, zTopD], [XD1, 3.85, zTopE], [XD1, 0.58, 0], [XD1, 0.48, 0], [XD1, 2.60, zLipD],
  ],
  wall_E: [
    [XD1, 3.85, zTopE], [XE1, 3.85, zTopE], [XD1, 0.58, 0], [XE1, 0.58, 0], [XD1, 0, 0], [XE1, 0, 0],
  ],
  wall_F: [
    [XE1, 3.85, zTopE], [XE1, 3.85, Z_FRONT], [XE1, 0, Z_FRONT], [XE1, 0, 0], [XE1, 0.58, 0],
  ],
};

// Verified 0.00%-occlusion vantage azimuths & fills across 390x844 mobile & 1280x800 desktop
const WALL_VANTAGES = {
  wall_A:       { az:  81.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: XB0, panels: ['wall_A'] },
  wall_B:       { az:  12.5, el: 1.0, fillH: 0.86, fillV: 0.88, planeX: null, panels: ['wall_B'] },
  wall_C_left:  { az: -16.0, el: 1.5, fillH: 0.84, fillV: 0.84, planeX: XB1, panels: ['wall_C_left'] },
  wall_C:       { az:   0.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: null, panels: ['wall_C'] },
  wall_D_left:  { az: -32.0, el: 1.5, fillH: 0.84, fillV: 0.84, planeX: XC1, panels: ['wall_D_left'] },
  wall_D:       { az:   0.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: null, panels: ['wall_D_upper', 'wall_D_lower'] },
  wall_D_right: { az:  20.0, el: 1.5, fillH: 0.84, fillV: 0.84, planeX: XD1, panels: ['wall_D_right'] },
  wall_E:       { az:   0.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: null, panels: ['wall_E'] },
  wall_F:       { az: -61.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: XE1, panels: ['wall_F'] },
};

const VALID_FOCUS_KEYS = new Set(['overview', ...Object.keys(WALL_VANTAGES)]);

const ROUTES_KEY  = 'open_climb_routes_v6';
const ASCENTS_KEY = 'open_climb_ascents_v6';
const GUEST_KEY   = 'open_climb_guest_v6';
const THEME_KEY   = 'open_climb_theme_v7';
const ASSET_VER   = 'v6';

const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
const isDesktopLayout = () => window.matchMedia('(min-width: 960px)').matches;
const isAdminMode = () => new URLSearchParams(window.location.search).get('admin') === '1';
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad2 = (n) => String(Math.max(0, Number(n) || 0)).padStart(2, '0');

const state = {
  data: null,
  appMode: isDesktopLayout() ? 'browse' : 'spatial', // 'spatial' | 'browse' | 'climb' | 'create'
  viewMode: '3d',      // '3d' | 'flat'
  activeTab: 'custom', // 'custom' | 'gym'
  profileTab: 'logbook', // 'logbook' | 'settings'
  gradeFilters: { custom: 'all', gym: 'all' },
  wallFilter: 'overview',
  sheetDetent: 'browse', // 'browse' | 'full'

  settingMode: false,
  editingRouteId: null,
  activeTool: 'start',
  startVariant: 'start',
  moreVariant: 'zone',
  openMoreBar: false,

  flatZoom: 1.0,
  spotlight: true,

  selected: {},
  visibleMask: null,
  savedSnapshot: null,
  undoStack: [],

  routes: [],
  activeRouteId: null,
  ascents: {},

  guestProfile: { uid: '', name: '' },
  cloudUser: null,   // Linked permanent Google user (null for Guests & Anonymous Firebase users)
  authSession: null, // Active Firebase session (Google OR Anonymous)
  focusedKey: 'overview',
  userOrbited: false,

  draftGradeIdx: 3, // default 5級
  draftCategory: 'custom',
  draftTapeColor: '#16A34A',
  qrPostPublish: false,
  gymQrWall: 'all',
  themePref: 'light',
};

let renderer, scene, camera, controls;
const panelRuntime = {};
const backingMeshes = [];
let shellMaterials = {};
let camTween = null;
let toastTimer = null;
let toastActionCb = null;
let nameSavedTimer = null;
let revealTimers = [];
let currentOffsetY = 0;
let targetOffsetY = 0;

// ============================================================================
// UTILITY, THEME, TOP-LAYER TOAST & MERCURY LIQUID THUMB HELPERS
// ============================================================================
function announce(msg) {
  if (typeof document.ariaNotify === 'function') {
    try { document.ariaNotify(msg); return; } catch (_) {}
  }
  const el = document.getElementById('live-status');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

function hideToast() {
  clearTimeout(toastTimer);
  const pill = document.getElementById('toast-pill');
  if (!pill) return;
  try {
    if (pill.matches(':popover-open') || pill.classList.contains(':popover-open')) {
      pill.hidePopover();
    }
  } catch (_) {
    pill.removeAttribute('data-open');
  }
}

function showToast(msg, duration = 2400, { actionLabel = null, onAction = null, allowOverModal = false } = {}) {
  announce(msg);
  if (!allowOverModal && document.querySelector('dialog[open]')) return;

  const pill = document.getElementById('toast-pill');
  const txt = document.getElementById('toast-text');
  const btn = document.getElementById('toast-action-btn');
  if (!pill || !txt) return;

  clearTimeout(toastTimer);
  // Hide 3D setter hint while toast occupies top slot so zero overlap occurs
  const hint = document.getElementById('setter-hint-pill');
  if (hint && !hint.hidden) hint.hidden = true;

  txt.textContent = msg;
  if (actionLabel && typeof onAction === 'function') {
    btn.textContent = actionLabel;
    btn.hidden = false;
    toastActionCb = onAction;
  } else {
    btn.hidden = true;
    toastActionCb = null;
  }

  try {
    if (pill.matches(':popover-open')) pill.hidePopover();
    pill.showPopover();
  } catch (_) {}

  const scheduleHide = () => {
    clearTimeout(toastTimer);
    if (duration <= 0) return;
    toastTimer = setTimeout(() => {
      if (pill.matches(':hover, :focus-within')) {
        scheduleHide();
        return;
      }
      hideToast();
    }, duration);
  };
  scheduleHide();
}

function haptic(pattern = 10) {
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

/**
 * 60fps GPU Mercury Sliding Liquid Thumb with volume-conserving droplet stretch.
 * Sets explicit width (keeping crisp architectural border-radius!) + WAAPI GPU spring transform.
 */
function moveLiquidThumb(trackEl, thumbEl, targetBtn, { instant = false } = {}) {
  if (!trackEl || !thumbEl) return;
  if (!targetBtn || targetBtn.offsetWidth <= 0) {
    thumbEl.style.opacity = '0';
    return;
  }
  const x = targetBtn.offsetLeft;
  const w = targetBtn.offsetWidth;
  thumbEl.style.transformOrigin = 'center center';
  thumbEl.style.opacity = '1';

  const prevX = typeof thumbEl._curX === 'number' ? thumbEl._curX : x;
  const prevW = typeof thumbEl._curW === 'number' ? thumbEl._curW : w;
  thumbEl._curX = x;
  thumbEl._curW = w;

  if (thumbEl._anim) {
    try { thumbEl._anim.cancel(); } catch (_) {}
    thumbEl._anim = null;
  }

  thumbEl.style.width = `${w}px`;
  thumbEl.style.transform = `translate3d(${x}px, 0, 0)`;

  const dx = Math.abs(x - prevX);
  if (instant || prefersReducedMotion() || dx < 3 || typeof thumbEl.animate !== 'function') {
    return;
  }

  const midX = (prevX + x) * 0.5;
  const midW = (prevW + w) * 0.5;
  const sx = Math.min(1.24, 1 + dx / 220);
  const sy = 1 / Math.sqrt(sx);

  thumbEl._anim = thumbEl.animate(
    [
      { transform: `translate3d(${prevX}px, 0, 0) scale(1, 1)`, width: `${prevW}px` },
      {
        transform: `translate3d(${midX}px, 0, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`,
        width: `${midW.toFixed(1)}px`,
        offset: 0.40,
      },
      { transform: `translate3d(${x}px, 0, 0) scale(1, 1)`, width: `${w}px` },
    ],
    {
      duration: 330,
      easing: 'cubic-bezier(0.22, 1.18, 0.36, 1)',
    }
  );
  thumbEl._anim.onfinish = () => { thumbEl._anim = null; };
}

function syncAllLiquidThumbs(instant = true) {
  const pairs = [
    ['wall-jump-bar', 'browse-wall-thumb', browseWallBtns[state.wallFilter]],
    ['tray-wall-bar', 'tray-wall-thumb', trayWallBtns[state.wallFilter]],
    ['setter-wall-bar', 'setter-wall-thumb', setterWallBtns[state.focusedKey]],
    ['climb-seg-track', 'climb-seg-thumb', document.getElementById(state.viewMode === 'flat' ? 'view-flat-btn' : 'view-3d-btn')],
    ['setter-seg-track', 'setter-seg-thumb', document.getElementById(state.viewMode === 'flat' ? 'setter-2d-btn' : 'setter-3d-btn')],
    ['setter-tools-track', 'setter-tool-thumb', getActiveSetterToolBtn()],
    ['theme-seg-control', 'theme-seg-thumb', document.querySelector(`#theme-seg-control button[data-theme-choice="${state.themePref}"]`)],
  ];
  for (const [trackId, thumbId, btn] of pairs) {
    moveLiquidThumb(document.getElementById(trackId), document.getElementById(thumbId), btn, { instant });
  }
}

function getActiveSetterToolBtn() {
  if (['start', 'start_l', 'start_r', 'start_2'].includes(state.activeTool)) return document.getElementById('tool-start');
  if (state.activeTool === 'hold') return document.getElementById('tool-hold');
  if (state.activeTool === 'top') return document.getElementById('tool-top');
  return document.getElementById('tool-more');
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
  if (tc) tc.content = dark ? '#121312' : '#FFFFFF';

  let activeBtn = null;
  for (const b of document.querySelectorAll('#theme-seg-control button')) {
    const isAct = b.dataset.themeChoice === valid;
    b.setAttribute('aria-pressed', String(isAct));
    if (isAct) activeBtn = b;
  }
  moveLiquidThumb(
    document.getElementById('theme-seg-control'),
    document.getElementById('theme-seg-thumb'),
    activeBtn,
    { instant: !persist }
  );
  syncThreeTheme();
}

function getCurrentIdentity() {
  if (state.cloudUser) {
    const cleanName = (state.cloudUser.displayName || '').trim() || 'Climber';
    return {
      uid: state.cloudUser.uid,
      name: cleanName,
      googleName: state.cloudUser.googleName || cleanName,
      photo: state.cloudUser.photoURL || '',
      isLinked: true,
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
    googleName: '',
    photo: '',
    isLinked: false,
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
// ACCESSIBLE DESTRUCTIVE CONFIRMATION MODAL (<dialog> with HTML autofocus)
// ============================================================================
function confirmAction({ title, desc, okLabel = 'Confirm', cancelLabel = 'Keep' }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm-modal');
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-desc').textContent = desc;
    document.getElementById('confirm-cancel-btn').textContent = cancelLabel;
    document.getElementById('confirm-ok-btn').textContent = okLabel;
    dlg.returnValue = '';
    const onClose = () => {
      const ok = dlg.returnValue === 'confirm';
      dlg.returnValue = '';
      resolve(ok);
    };
    dlg.addEventListener('close', onClose, { once: true });
    dlg.showModal();
  });
}

// ============================================================================
// 3D GEOMETRY: VERIFIED INWARD WINDING + WATERTIGHT ARCHITECTURAL SHELL
// ============================================================================
function uvFromNorm(nx, ny) { return [nx, 1.0 - ny]; }

/**
 * Exact inward-CCW polygon triangulation: [0, i + 1, i] guarantees +1.0000 inward normal
 * across all 7 polygon panels (wall_A, campus, wall_C_left, wall_D_left, wall_D_upper,
 * wall_D_right, wall_F) with zero UV flip or hold drift!
 */
function buildPolygonGeometry(verts3D, uvsNorm) {
  const positions = [];
  const uvs = [];
  for (let i = 1; i < verts3D.length - 1; i++) {
    for (const idx of [0, i + 1, i]) {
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
  geoms.wall_A = buildPolygonGeometry(WALL_POLY_VERTS.wall_A, panelsData.wall_A.valid_poly_norm);
  geoms.campus = buildPolygonGeometry(WALL_POLY_VERTS.campus, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  geoms.wall_B = buildBentQuadGeometry(
    [XB0, 3.92, zTopB], [XB1, 3.92, zTopB],
    [XB0, 0.58, 0], [XB1, 0.58, 0],
    [XB0, 0, 0], [XB1, 0, 0], 0.83
  );
  if (panelsData.wall_C_left) {
    geoms.wall_C_left = buildPolygonGeometry(WALL_POLY_VERTS.wall_C_left, panelsData.wall_C_left.valid_poly_norm);
  }
  geoms.wall_C = buildBentQuadGeometry(
    [XB1, 4.05, zTopC], [XC1, 4.05, zTopC],
    [XB1, 0.55, 0], [XC1, 0.55, 0],
    [XB1, 0, 0], [XC1, 0, 0], 0.86
  );
  geoms.wall_D_left = buildPolygonGeometry(WALL_POLY_VERTS.wall_D_left, panelsData.wall_D_left.valid_poly_norm);
  geoms.wall_D_upper = buildPolygonGeometry(WALL_POLY_VERTS.wall_D_upper, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  const dCrease = panelsData.wall_D_lower.kick_crease_y_norm || 0.8065;
  geoms.wall_D_lower = buildBentQuadGeometry(
    [XC1, 2.60, zLipD], [XD1, 2.60, zLipD],
    [XC1, 0.48, 0], [XD1, 0.48, 0],
    [XC1, 0, 0], [XD1, 0, 0], dCrease
  );
  geoms.wall_D_right = buildPolygonGeometry(WALL_POLY_VERTS.wall_D_right, panelsData.wall_D_right.valid_poly_norm);
  geoms.wall_E = buildBentQuadGeometry(
    [XD1, 3.85, zTopE], [XE1, 3.85, zTopE],
    [XD1, 0.58, 0], [XE1, 0.58, 0],
    [XD1, 0, 0], [XE1, 0, 0], 0.84
  );
  geoms.wall_F = buildPolygonGeometry(WALL_POLY_VERTS.wall_F, panelsData.wall_F.valid_poly_norm);
  return geoms;
}

/** Exact barycentric UV -> 3D world position + verified inward normal (zero heuristic flip!) */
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

      const cw0 = Math.max(0, w0), cw1 = Math.max(0, w1), cw2 = Math.max(0, w2);
      const sum = cw0 + cw1 + cw2 || 1;
      bestPos = new THREE.Vector3()
        .addScaledVector(a, cw0 / sum)
        .addScaledVector(b, cw1 / sum)
        .addScaledVector(c, cw2 / sum);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      bestNorm = new THREE.Vector3().crossVectors(ab, ac).normalize();
      if (penalty === 0) break;
    }
  }
  return bestPos ? { pos: bestPos, normal: bestNorm } : null;
}

/**
 * Watertight Architectural Scale-Model Enclosure:
 * 15 outward-CCW FrontSide quads (4 roofline-matched rear walls, 4 top caps, 3 roof step risers,
 * 4 side overhang closures) + 10cm pedestal plinth + shared BackSide panel backing material!
 */
function buildArchitecturalShell() {
  const group = new THREE.Group();
  const backMat = new THREE.MeshBasicMaterial({ color: 0xC6C8C3, side: THREE.FrontSide });
  const capMat = new THREE.MeshBasicMaterial({ color: 0xDCDED9, side: THREE.FrontSide });
  const sideMat = new THREE.MeshBasicMaterial({ color: 0xCFD1CC, side: THREE.FrontSide });
  const panelBackMat = new THREE.MeshBasicMaterial({
    color: 0xCFD1CC,
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const plinthMat = new THREE.MeshBasicMaterial({ color: 0x2F302E, side: THREE.FrontSide });
  const seamMat = new THREE.LineBasicMaterial({ color: 0x52524E, transparent: true, opacity: 0.24 });
  shellMaterials = { backMat, capMat, sideMat, panelBackMat, plinthMat, seamMat };

  const addQuad = (a, b, c, d, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.userData.isBacking = true;
    group.add(m);
    backingMeshes.push(m);
  };

  const ZR = -0.02;

  // 1. Four roofline-matched rear enclosure quads at z = -0.02 (outward normal: -Z)
  addQuad([XB0, 0, ZR], [XB0, 3.92, ZR], [XB1, 3.92, ZR], [XB1, 0, ZR], backMat);
  addQuad([XB1, 0, ZR], [XB1, 4.05, ZR], [XC1, 4.05, ZR], [XC1, 0, ZR], backMat);
  addQuad([XC1, 0, ZR], [XC1, 4.15, ZR], [XD1, 4.15, ZR], [XD1, 0, ZR], backMat);
  addQuad([XD1, 0, ZR], [XD1, 3.85, ZR], [XE1, 3.85, ZR], [XE1, 0, ZR], backMat);

  // 2. Four top roof caps (outward normal: +Y)
  addQuad([XB0, 3.92, ZR], [XB0, 3.92, zTopB], [XB1, 3.92, zTopB], [XB1, 3.92, ZR], capMat);
  addQuad([XB1, 4.05, ZR], [XB1, 4.05, zTopC], [XC1, 4.05, zTopC], [XC1, 4.05, ZR], capMat);
  addQuad([XC1, 4.15, ZR], [XC1, 4.15, zTopD], [XD1, 4.15, zTopD], [XD1, 4.15, ZR], capMat);
  addQuad([XD1, 3.85, ZR], [XD1, 3.85, zTopE], [XE1, 3.85, zTopE], [XE1, 3.85, ZR], capMat);

  // 3. Three roof step risers closing bay height steps
  addQuad([XB1, 3.92, ZR], [XB1, 3.92, zTopB], [XB1, 4.05, zTopB], [XB1, 4.05, ZR], sideMat);
  addQuad([XC1, 4.05, ZR], [XC1, 4.05, zTopC], [XC1, 4.15, zTopC], [XC1, 4.15, ZR], sideMat);
  addQuad([XD1, 3.85, ZR], [XD1, 4.15, ZR], [XD1, 4.15, zTopE], [XD1, 3.85, zTopE], sideMat);

  // 4. Four side closures sealing the exterior cavities behind Wall B (x=0) & Wall E (x=14.30)
  addQuad([XB0, 0, ZR], [XB0, 0, 0], [XB0, 0.58, 0], [XB0, 0.58, ZR], sideMat);
  addQuad([XB0, 0.58, ZR], [XB0, 0.58, 0], [XB0, 3.92, zTopB], [XB0, 3.92, ZR], sideMat);
  addQuad([XE1, 0, ZR], [XE1, 0.58, ZR], [XE1, 0.58, 0], [XE1, 0, 0], sideMat);
  addQuad([XE1, 0.58, ZR], [XE1, 3.85, ZR], [XE1, 3.85, zTopE], [XE1, 0.58, 0], sideMat);

  // 5. Architectural 10cm studio plinth beneath the crash mat
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(14.7, 0.10, 6.0), plinthMat);
  plinth.position.set(7.15, -0.055, 3.00);
  plinth.userData.isBacking = true;
  group.add(plinth);
  backingMeshes.push(plinth);

  // Crisp architectural panel seam hairlines
  const edges = [
    [[XB0, 0, 0], [XB0, 0.58, 0], [XB0, 3.92, zTopB]],
    [[XB1, 0, 0], [XB1, 0.58, 0], [XB1, 3.92, zTopB], [XB1, 4.05, zTopC], [XB1, 0.55, 0]],
    [[XC1, 0, 0], [XC1, 0.55, 0], [XC1, 4.05, zTopC], [XC1, 4.15, zTopD], [XC1, 2.60, zLipD], [XC1, 0.48, 0]],
    [[XC1, 2.60, zLipD], [XD1, 2.60, zLipD]],
    [[XD1, 4.15, zTopD], [XD1, 2.60, zLipD], [XD1, 0.48, 0]],
    [[XD1, 0, 0], [XD1, 0.58, 0], [XD1, 3.85, zTopE], [XD1, 4.15, zTopD]],
    [[XE1, 0, 0], [XE1, 0.58, 0], [XE1, 3.85, zTopE]],
  ];
  for (const chain of edges) {
    const geom = new THREE.BufferGeometry().setFromPoints(chain.map((p) => new THREE.Vector3(...p)));
    group.add(new THREE.Line(geom, seamMat));
  }
  return group;
}

function syncThreeTheme() {
  const dark = getResolvedDark();
  if (shellMaterials.backMat)      shellMaterials.backMat.color.setHex(dark ? 0x1E1F1E : 0xC6C8C3);
  if (shellMaterials.capMat)       shellMaterials.capMat.color.setHex(dark ? 0x2A2B29 : 0xDCDED9);
  if (shellMaterials.sideMat)      shellMaterials.sideMat.color.setHex(dark ? 0x232422 : 0xCFD1CC);
  if (shellMaterials.panelBackMat) shellMaterials.panelBackMat.color.setHex(dark ? 0x242523 : 0xCFD1CC);
  if (shellMaterials.plinthMat)    shellMaterials.plinthMat.color.setHex(dark ? 0x121312 : 0x2F302E);
  if (shellMaterials.seamMat) {
    shellMaterials.seamMat.color.setHex(dark ? 0xEAEAE6 : 0x52524E);
    shellMaterials.seamMat.opacity = dark ? 0.20 : 0.24;
  }
}

function buildFloorMat() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  // Cool architectural gym mat (sage-slate)
  ctx.fillStyle = '#33594D';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(235, 240, 236, 0.12)';
  ctx.fillRect(0, H * 0.78, W, H * 0.22);

  ctx.strokeStyle = 'rgba(14, 30, 24, 0.42)';
  ctx.lineWidth = 2;
  for (let x = 128; x < W; x += 128) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(0, H * 0.50); ctx.lineTo(W, H * 0.50); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, H * 0.78); ctx.lineTo(W, H * 0.78); ctx.stroke();

  const mapX = (mx) => (mx / 14.7) * W;
  const mapZ = (mz) => (mz / 6.0) * H;
  const backGrad = ctx.createLinearGradient(0, 0, 0, mapZ(2.2));
  backGrad.addColorStop(0, 'rgba(10, 18, 15, 0.54)');
  backGrad.addColorStop(0.4, 'rgba(10, 18, 15, 0.18)');
  backGrad.addColorStop(1, 'rgba(10, 18, 15, 0)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, 0, W, mapZ(2.2));

  const prowGrad = ctx.createRadialGradient(mapX(7.8), mapZ(1.4), 22, mapX(7.8), mapZ(1.7), mapX(3.9));
  prowGrad.addColorStop(0, 'rgba(8, 16, 13, 0.36)');
  prowGrad.addColorStop(1, 'rgba(8, 16, 13, 0)');
  ctx.fillStyle = prowGrad;
  ctx.fillRect(mapX(3.3), 0, mapX(8.0), mapZ(3.8));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(14.7, 6.0),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide })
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

  // NEVER dim unselected holds while in Setter Mode!
  const selectedIds = Object.keys(state.selected);
  const useSpot = state.spotlight && !state.settingMode && selectedIds.length > 0;

  ctx.save();
  if (useSpot) {
    if ('filter' in ctx) ctx.filter = 'saturate(0.32) brightness(0.68)';
    ctx.drawImage(img, 0, 0, W, H);
    if (!('filter' in ctx)) {
      ctx.fillStyle = 'rgba(17, 17, 16, 0.38)';
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    if ('filter' in ctx) ctx.filter = 'brightness(1.09) contrast(1.03)';
    ctx.drawImage(img, 0, 0, W, H);
  }
  ctx.restore();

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
      ctx.strokeStyle = h.kind === 'volume' ? 'rgba(255, 224, 150, 0.55)' : 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = h.kind === 'volume' ? Math.max(2.6, W * 0.0022) : Math.max(1.6, W * 0.0012);
      ctx.stroke();
    }
    ctx.restore();
  }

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

    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(17, 17, 16, 0.92)';
    ctx.lineWidth = Math.max(8.5, W * 0.0092);
    ctx.stroke();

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
// SCREEN-SPACE PROJECTED INDUSTRIAL HOLD PINS & DOUBLE ECHO SHOCKWAVES
// ============================================================================
let activePinNodes = [];

function rebuildSpatialPinElements() {
  const layer = document.getElementById('spatial-pins-layer');
  const edgeLayer = document.getElementById('edge-indicators-layer');
  if (!layer) return;
  layer.innerHTML = '';
  if (edgeLayer) {
    edgeLayer.innerHTML = '';
    edgeLayer.dataset.edgeKey = '';
  }
  activePinNodes = [];

  if (state.viewMode !== '3d' || state.appMode === 'spatial' || state.appMode === 'browse') return;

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

    if (!info.pin) {
      activePinNodes.push({ holdId: hid, pid, role: roleKey, worldPos: sampled.pos, normal: sampled.normal, el: null });
      continue;
    }

    const el = document.createElement('div');
    el.className = 'spatial-pin';
    const isStart = roleKey.startsWith('start');
    const vSvg = isStart
      ? `<svg class="start-tape-v" viewBox="0 0 28 13" fill="none" aria-hidden="true">
           <path d="M3 11L12.5 2.5M25 11L15.5 2.5" stroke="#15803D" stroke-width="3.6" stroke-linecap="round"/>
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

    if (state.appMode === 'climb') {
      const focusWall = (p.pid === 'wall_D_lower' || p.pid === 'wall_D_upper') ? 'wall_D' : p.pid;
      if (!inFront || sx < 14) offLeftWall = focusWall;
      else if (sx > W - 14) offRightWall = focusWall;
    }

    if (!p.el) continue;

    _camDir.subVectors(camera.position, p.worldPos).normalize();
    const facing = p.normal.dot(_camDir);
    const visible = inFront && facing > -0.10 && sx >= -24 && sx <= W + 24 && sy >= 36 && sy <= H - 36;

    if (!visible) {
      p.el.style.opacity = '0';
      continue;
    }

    const yNudge = p.role.startsWith('start') ? 22 : (p.role === 'top' ? -22 : p.role === 'foot' ? 18 : -18);
    visiblePins.push({
      p,
      x: sx,
      y: sy + yNudge,
      opacity: facing < 0.08 ? '0.45' : '1',
    });
  }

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

/** Fire a physical concentric ring shockwave at a hold's 3D projection (double echo on send!) */
function fireHoldShockwave(holdId, colorHex, doubleEcho = false) {
  if (prefersReducedMotion() || !camera || !renderer || state.viewMode !== '3d') return;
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

  const spawn = () => {
    const ring = document.createElement('div');
    ring.className = 'hold-pulse-ring';
    ring.style.left = `${sx}px`;
    ring.style.top = `${sy}px`;
    ring.style.setProperty('--pulse-col', colorHex);
    document.getElementById('spatial-pins-layer')?.appendChild(ring);
    setTimeout(() => ring.remove(), 580);
  };
  spawn();
  if (doubleEcho) setTimeout(spawn, 115);
}

function startRouteReveal(holdsMap) {
  for (const t of revealTimers) clearTimeout(t);
  revealTimers = [];

  const entries = Object.entries(holdsMap || {});
  if (entries.length <= 2 || prefersReducedMotion()) {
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
    .sort((a, b) => (a.p - b.p) || (b.y - a.y));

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
    }, idx * 40);
    revealTimers.push(t);
  });
}

// ============================================================================
// ADAPTIVE PORTRAIT FOV + EXACT CLOSED-FORM VERTEX-PROJECTION WALL FRAMING
// ============================================================================
function getTargetFovForAspect(aspect) {
  if (aspect >= 0.85) return 44;
  const t = Math.max(0, Math.min(1, (0.85 - aspect) / (0.85 - 0.46)));
  return 44 + t * 22; // 44° desktop -> ~65.9° on 390x844 phones
}

function getBrowseSheetTargetHeightPx() {
  const vh = window.innerHeight || 844;
  const sheetMaxH = Math.max(260, vh - 68);
  if (state.sheetDetent === 'full') return sheetMaxH;
  return sheetMaxH * (1 - 0.26); // 'browse' detent -> 74% of sheetMaxH
}

function getUnobstructedWindow() {
  const host = document.getElementById('gl-host');
  const W = host?.clientWidth || window.innerWidth;
  const H = host?.clientHeight || window.innerHeight;
  const topPad = state.appMode === 'create' ? 106 : 56;

  let bottomPad = 24;
  if (isDesktopLayout()) {
    bottomPad = state.appMode === 'create' ? 150 : (state.appMode === 'browse' || state.appMode === 'spatial') ? 68 : 24;
  } else {
    if (state.appMode === 'spatial') {
      const dock = document.getElementById('spatial-dock-wrap');
      const dockH = dock ? dock.offsetHeight : 112;
      bottomPad = Math.max(112, dockH + 8);
    } else if (state.appMode === 'browse') {
      const sheet = document.getElementById('panel-shell');
      const visSheetH = sheet && sheet.classList.contains('is-dragging')
        ? Math.max(112, H - sheet.getBoundingClientRect().top)
        : getBrowseSheetTargetHeightPx();
      bottomPad = Math.max(120, Math.min(H - topPad - 130, visSheetH + 6));
    } else if (state.appMode === 'climb') {
      const dock = document.getElementById('mobile-climb-dock');
      const dockH = dock && !dock.hidden ? dock.offsetHeight : 136;
      bottomPad = Math.max(132, dockH + 8);
    } else if (state.appMode === 'create') {
      const dock = document.getElementById('setter-dock-wrap');
      const dockH = dock && !dock.hidden ? dock.offsetHeight : 156;
      bottomPad = Math.max(146, dockH + 8);
    }
  }

  const visTop = Math.min(H * 0.30, topPad);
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
  const targetFov = getTargetFovForAspect(aspect);
  if (Math.abs(camera.fov - targetFov) > 0.05) camera.fov = targetFov;
  camera.aspect = aspect;
  if (Math.abs(offsetY) < 0.5) {
    camera.clearViewOffset();
  } else {
    camera.setViewOffset(W, H, 0, offsetY, W, H);
  }
  camera.updateProjectionMatrix();
}

function vantageToDir(azDeg, elDeg) {
  const az = THREE.MathUtils.degToRad(azDeg);
  const el = THREE.MathUtils.degToRad(elDeg);
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    Math.cos(az) * Math.cos(el)
  ).normalize();
}

/**
 * Exact closed-form overhang-aware vertex frustum solver + optical centering.
 * Guarantees 0px cropping on left, right, top, and bottom across BOTH portrait & landscape!
 */
function solveExactFrustumForPoints(points, azDeg, elDeg, fillH, fillV, planeX = null) {
  const { W, H, visH } = getUnobstructedWindow();
  const aspect = W / Math.max(1, H);
  const fovRad = THREE.MathUtils.degToRad(getTargetFovForAspect(aspect));
  const visFrac = Math.max(0.24, visH / Math.max(1, H));

  const tanVAllowed = Math.tan(fovRad / 2) * visFrac * fillV;
  const tanHAllowed = Math.tan(fovRad / 2) * aspect * fillH;

  const dir = vantageToDir(azDeg, elDeg);
  const worldUp = new THREE.Vector3(0, 1, 0);
  const rightAxis = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
  const upAxis = new THREE.Vector3().crossVectors(dir, rightAxis).normalize();

  // Start pivot at average of points (pinned to planeX when wall lies on a vertical X plane)
  const pivot = new THREE.Vector3();
  for (const p of points) pivot.add(p);
  pivot.divideScalar(Math.max(1, points.length));
  if (planeX !== null) pivot.x = planeX;

  let solvedDist = 6.0;

  for (let outer = 0; outer < 5; outer++) {
    let maxW = -Infinity;
    const rels = points.map((p) => {
      const d = new THREE.Vector3().subVectors(p, pivot);
      const u = d.dot(rightAxis);
      const v = d.dot(upAxis);
      const w = d.dot(dir);
      if (w > maxW) maxW = w;
      return { u, v, w };
    });

    let lo = Math.max(1.2, maxW + 0.55);
    let hi = Math.max(lo + 1.0, 26.0);

    const fitsAt = (dist) => {
      let minRx = Infinity, maxRx = -Infinity;
      let minRy = Infinity, maxRy = -Infinity;
      for (const r of rels) {
        const depth = dist - r.w;
        if (depth <= 0.35) return false;
        const rx = r.u / depth;
        const ry = r.v / depth;
        if (rx < minRx) minRx = rx;
        if (rx > maxRx) maxRx = rx;
        if (ry < minRy) minRy = ry;
        if (ry > maxRy) maxRy = ry;
      }
      return (maxRx - minRx) <= 2 * tanHAllowed && (maxRy - minRy) <= 2 * tanVAllowed;
    };

    // Expand upper bound if exceptionally narrow strip requires more pullback
    while (!fitsAt(hi) && hi < 40) hi += 6;

    for (let it = 0; it < 24; it++) {
      const mid = (lo + hi) * 0.5;
      if (fitsAt(mid)) hi = mid;
      else lo = mid;
    }
    solvedDist = hi;

    // Measure projected bounds at solvedDist to optically center pivot
    let minRx = Infinity, maxRx = -Infinity;
    let minRy = Infinity, maxRy = -Infinity;
    let depthSum = 0;
    for (const r of rels) {
      const depth = solvedDist - r.w;
      depthSum += depth;
      const rx = r.u / depth;
      const ry = r.v / depth;
      if (rx < minRx) minRx = rx;
      if (rx > maxRx) maxRx = rx;
      if (ry < minRy) minRy = ry;
      if (ry > maxRy) maxRy = ry;
    }
    const avgDepth = depthSum / Math.max(1, rels.length);
    const midRx = (minRx + maxRx) * 0.5;
    const midRy = (minRy + maxRy) * 0.5;

    if (Math.abs(midRx) < 1e-4 && Math.abs(midRy) < 1e-4) break;

    if (planeX !== null) {
      // Slide pivot purely inside the wall's vertical X = planeX plane (never drifting off-wall!)
      if (Math.abs(rightAxis.z) > 0.15) {
        pivot.z += (midRx * avgDepth) / rightAxis.z;
      }
      if (Math.abs(upAxis.y) > 0.15) {
        pivot.y += (midRy * avgDepth) / upAxis.y;
      }
      pivot.x = planeX;
    } else {
      pivot.addScaledVector(rightAxis, midRx * avgDepth);
      pivot.addScaledVector(upAxis, midRy * avgDepth);
    }
    // Keep pivot cleanly inside gym bounds
    pivot.x = Math.max(XB0, Math.min(XE1, pivot.x));
    pivot.y = Math.max(0.35, Math.min(3.95, pivot.y));
    pivot.z = Math.max(0.0, Math.min(5.10, pivot.z));
  }

  const pos = pivot.clone().addScaledVector(dir, solvedDist);
  pos.y = Math.max(0.85, pos.y);
  return { pos, target: pivot };
}

function frameWallPreset(wallKey) {
  const { W, H } = getUnobstructedWindow();
  const aspect = W / Math.max(1, H);

  if (wallKey === 'overview' || !WALL_VANTAGES[wallKey]) {
    if (aspect < 0.78) {
      // Dramatic architectural 3/4 establishing view showcasing B–E across ~86% portrait stage
      return {
        pos: new THREE.Vector3(7.15, 3.15, 15.8),
        target: new THREE.Vector3(7.15, 1.95, 1.85),
      };
    }
    return {
      pos: new THREE.Vector3(7.15, 3.45, 15.4),
      target: new THREE.Vector3(7.15, 1.95, 1.85),
    };
  }

  const v = WALL_VANTAGES[wallKey];
  const pts = [];
  for (const pid of v.panels) {
    for (const coord of WALL_POLY_VERTS[pid] || []) {
      pts.push(new THREE.Vector3(...coord));
    }
  }

  let res = solveExactFrustumForPoints(pts, v.az, v.el, v.fillH, v.fillV, v.planeX);

  // Wall B fallback: if narrow Browse strip pushes z > 9.20, widen azimuth to +15.5° to keep campus clear
  if (wallKey === 'wall_B' && res.pos.z > 9.20) {
    res = solveExactFrustumForPoints(pts, 15.5, v.el, v.fillH, v.fillV, null);
  }
  return res;
}

function clampCameraToGym() {
  if (!controls || !camera) return;
  controls.target.x = Math.max(XB0, Math.min(XE1, controls.target.x));
  controls.target.y = Math.max(0.35, Math.min(3.95, controls.target.y));
  controls.target.z = Math.max(0.0, Math.min(5.10, controls.target.z));
  if (camera.position.y < 0.45) camera.position.y = 0.45;
}

function startCameraArc(endPos, endTgt, duration = 560) {
  if (prefersReducedMotion() || !camera || !controls) {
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
  const key = VALID_FOCUS_KEYS.has(presetKey) ? presetKey : 'overview';
  state.focusedKey = key;
  state.userOrbited = false;
  syncFitButton();

  const { pos, target } = frameWallPreset(key);
  startCameraArc(pos, target, duration);
  if (state.viewMode === 'flat') scrollToFlatWall(key);
}

/**
 * Zero-occlusion 3D route framing: adopts WALL_VANTAGES azimuth (so Wall D NEVER blocks
 * Wall F climbs!) and solves exact vertex projection with comfortable hold padding.
 */
function flyCameraToRoute(route) {
  if (!route || !route.holds) {
    flyCameraTo(route?.focus || 'wall_D');
    return;
  }

  const pts = [];
  for (const hid of Object.keys(route.holds)) {
    const pid = hid.replace(/_\d+$/, '');
    const rt = panelRuntime[pid];
    const h = rt?.holds?.find((x) => x.id === hid);
    if (!h) continue;
    const sampled = samplePanelWorldPos(pid, h.centroid[0], h.centroid[1]);
    if (sampled) pts.push(sampled.pos);
  }

  if (pts.length < 2) {
    flyCameraTo(route.focus || 'wall_D');
    return;
  }

  const focusKey = VALID_FOCUS_KEYS.has(route.focus) ? route.focus : detectPrimaryWallFromHolds(route.holds);
  const v = WALL_VANTAGES[focusKey] || WALL_VANTAGES.wall_D;

  // Pad the hold cluster gently by ~0.55m so surrounding volumes & landmarks stay legible
  const padded = [];
  const dir = vantageToDir(v.az, v.el);
  const rightAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  const upAxis = new THREE.Vector3().crossVectors(dir, rightAxis).normalize();
  for (const p of pts) {
    padded.push(p.clone().addScaledVector(rightAxis, 0.55).addScaledVector(upAxis, 0.55));
    padded.push(p.clone().addScaledVector(rightAxis, -0.55).addScaledVector(upAxis, -0.55));
  }

  const { pos, target } = solveExactFrustumForPoints(padded, v.az, v.el, 0.80, 0.80, v.planeX);
  state.focusedKey = focusKey;
  state.userOrbited = false;
  syncFitButton();
  startCameraArc(pos, target, 580);
  if (state.viewMode === 'flat') scrollToFlatWall(focusKey);
}

function flyToPoint(hit) {
  if (!hit || !hit.face) return;
  const normal = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).normalize();
  if (normal.dot(camera.position.clone().sub(hit.point)) < 0) normal.negate();
  const endTgt = hit.point.clone();
  const endPos = hit.point.clone().addScaledVector(normal, isCoarsePointer() ? 3.2 : 2.8);
  endPos.y = Math.max(0.9, endPos.y);
  startCameraArc(endPos, endTgt, 440);
}

function syncFitButton() {
  const btn = document.getElementById('fit-cam-btn');
  const inNavMode = state.appMode === 'spatial' || state.appMode === 'browse';
  if (btn) btn.hidden = !(inNavMode && (state.userOrbited || state.focusedKey !== 'overview'));
}

// ============================================================================
// THREE.JS INITIALIZATION, WYSIWYG RAYCAST OCCLUSION & ORBIT AUTO-RECEDE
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

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  const aspect = Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight);
  camera = new THREE.PerspectiveCamera(getTargetFovForAspect(aspect), aspect, 0.1, 95);
  camera.position.set(7.15, 3.2, 14.5);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = isCoarsePointer() ? 0.68 : 0.85;
  controls.panSpeed = 0.85;
  controls.zoomSpeed = 1.15;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.target.set(7.15, 1.95, 1.85);
  controls.maxPolarAngle = Math.PI * 0.51;
  controls.minPolarAngle = Math.PI * 0.12;
  controls.minDistance = 1.4;
  controls.maxDistance = 28;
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
  const spatialDock = document.getElementById('spatial-dock-wrap');

  /** WYSIWYG raycaster: intersects hold panels AND solid architectural backings so backfaces block clicks! */
  function raycastAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const holdMeshes = Object.values(panelRuntime).filter((rt) => rt.holds.length > 0 && rt.mesh).map((rt) => rt.mesh);
    const hits = raycaster.intersectObjects([...holdMeshes, ...backingMeshes], false);
    if (!hits.length || hits[0].object.userData.isBacking) return [];
    return hits;
  }

  renderer.domElement.addEventListener('pointerdown', (e) => {
    camTween = null;
    state.userOrbited = true;
    syncFitButton();
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size > 1) {
      gestureWasMulti = true;
      downInfo = null;
      spatialDock?.classList.add('is-orbiting');
      return;
    }
    gestureWasMulti = false;
    downInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType };
  });

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!downInfo || downInfo.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y) > 10) {
      spatialDock?.classList.add('is-orbiting');
    }
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    activePointers.delete(e.pointerId);
    if (activePointers.size === 0) spatialDock?.classList.remove('is-orbiting');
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

    // On Mobile Browse (expanded Route Tray), tapping the unobstructed 3D wall peek collapses cleanly back to Spatial!
    if (!isDesktopLayout() && state.appMode === 'browse') {
      enterSpatialMode({ flyToCurrentWall: false });
      return;
    }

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
    if (activePointers.size === 0) {
      gestureWasMulti = false;
      spatialDock?.classList.remove('is-orbiting');
    }
    downInfo = null;
  });

  const ro = new ResizeObserver(() => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    updateCameraTargetOffset(true);
    updateSpatialPins();
    syncAllLiquidThumbs(true);
  });
  ro.observe(host);

  function tick(now) {
    requestAnimationFrame(tick);

    if (Math.abs(targetOffsetY - currentOffsetY) > 0.4) {
      currentOffsetY += (targetOffsetY - currentOffsetY) * 0.20;
      applyCameraOffsetNow(host.clientWidth, host.clientHeight, currentOffsetY);
    }

    if (camTween) {
      const t = Math.min(1, (now - camTween.startTime) / camTween.duration);
      const ease = 1 - Math.pow(1 - t, 3);
      camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
      const travel = camTween.startPos.distanceTo(camTween.endPos);
      if (travel > 3.5) {
        camera.position.z += Math.sin(t * Math.PI) * Math.min(1.4, travel * 0.12);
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

/** Progressive non-blocking wall loader with FrontSide hold textures + BackSide solid matte wall backs! */
function loadGymInto3DProgressive(data, priorityWall = 'overview') {
  const geoms = buildAllPanelGeometries(data.panels);
  const maxAniso = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const entries = Object.entries(data.panels).filter(([pid]) => Boolean(geoms[pid]));

  entries.sort(([a], [b]) => {
    const aMatch = priorityWall !== 'overview' && (a === priorityWall || a.startsWith(priorityWall + '_'));
    const bMatch = priorityWall !== 'overview' && (b === priorityWall || b.startsWith(priorityWall + '_'));
    return (bMatch ? 1 : 0) - (aMatch ? 1 : 0);
  });

  for (const [pid, pmeta] of entries) {
    const frontMat = new THREE.MeshBasicMaterial({ color: 0xB89F82, side: THREE.FrontSide });
    const mesh = new THREE.Mesh(geoms[pid], frontMat);
    mesh.userData.panelId = pid;
    scene.add(mesh);

    // Companion BackSide architectural backing on all climbing walls (skip front cutaway 'campus'
    // so looking into the gym from the front entrance never shows a grey slab blocking Wall A/B!)
    let backMesh = null;
    if (pid !== 'campus') {
      backMesh = new THREE.Mesh(geoms[pid], shellMaterials.panelBackMat);
      backMesh.userData.isBacking = true;
      scene.add(backMesh);
      backingMeshes.push(backMesh);
    }

    panelRuntime[pid] = {
      img: null, canvas: null, ctx: null, tex: null,
      mesh, backMesh, geom: geoms[pid], holds: pmeta.holds || [], meta: pmeta,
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
        rt.mesh.material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
        redrawPanelCanvas(pid);
      } catch (err) {
        console.warn('Panel texture load warning:', pid, err);
      } finally {
        loaded++;
        if (statusEl) statusEl.textContent = `LOADING ${pad2(loaded)}/${pad2(entries.length)}`;
        if (loaded >= entries.length && pill) pill.hidden = true;
      }
    })
  );
}

// ============================================================================
// UNFOLDED 2D WALL STRIP (Unified Pin Labels + Safe Top Scroll!)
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
      <feColorMatrix type="saturate" values="0.34"/>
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
      const halo = document.createElementNS(ns, 'polygon');
      halo.setAttribute('points', ptsStr);
      halo.setAttribute('fill', 'none');
      halo.setAttribute('stroke', 'rgba(17,17,16,0.92)');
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

    // Unified pin labels across 3D AND 2D (START / L / R / MATCH / TOP / ZONE / FOOT / HAND)
    if (roleInfo && roleInfo.pin) {
      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', (h.centroid[0] * W).toFixed(1));
      txt.setAttribute('y', (h.centroid[1] * H).toFixed(1));
      txt.setAttribute('fill', '#FFFFFF');
      txt.setAttribute('font-size', Math.max(18, Math.round(W * 0.022)));
      txt.setAttribute('class', 'flat-tag');
      txt.textContent = roleInfo.pin;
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
  const baseH = Math.max(340, host.clientHeight - 280);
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
// 4-STATE CONSOLIDATED MODE MACHINE: SPATIAL | BROWSE | CLIMB | CREATE
// ============================================================================
function closeClimbMorePopover() {
  try { document.getElementById('climb-more-popover')?.hidePopover(); } catch (_) {}
}

function setAppMode(mode) {
  // Desktop always has the 380px rail open, so map 'spatial' -> 'browse' on desktop
  const resolved = (mode === 'spatial' && isDesktopLayout()) ? 'browse' : mode;
  state.appMode = resolved;
  state.settingMode = resolved === 'create';
  document.body.dataset.mode = resolved;

  closeClimbMorePopover();

  const isNavMode = resolved === 'spatial' || resolved === 'browse';
  document.getElementById('top-bar-browse').hidden = !isNavMode;
  document.getElementById('top-bar-climb').hidden = resolved !== 'climb';
  document.getElementById('top-bar-create').hidden = resolved !== 'create';
  document.getElementById('setter-wall-wrap').hidden = resolved !== 'create';

  document.getElementById('mobile-climb-dock').hidden = resolved !== 'climb' || isDesktopLayout();
  document.getElementById('setter-dock-wrap').hidden = resolved !== 'create';

  const showDeskInspector = resolved === 'climb' && isDesktopLayout();
  document.getElementById('panel-browse').hidden = showDeskInspector;
  document.getElementById('panel-inspector').hidden = !showDeskInspector;

  if (isNavMode && state.viewMode === 'flat') {
    setViewMode('3d');
  }
  if (resolved !== 'create') {
    document.getElementById('setter-hint-pill').hidden = true;
  }

  syncFitButton();
  requestAnimationFrame(() => {
    updateCameraTargetOffset(false);
    updateSpatialPins();
    syncAllLiquidThumbs(true);
  });
}

function enterSpatialMode({ flyToCurrentWall = false } = {}) {
  state.activeRouteId = null;
  state.selected = {};
  state.visibleMask = null;
  setAppMode(isDesktopLayout() ? 'browse' : 'spatial');
  redrawAllPanels();
  renderRouteLists();
  if (flyToCurrentWall) {
    requestAnimationFrame(() => flyCameraTo(state.wallFilter || 'overview'));
  }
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

  // Reset mobile Beta drawer cleanly on every climb entry so it never stays stuck open!
  const betaDrawer = document.getElementById('mobile-beta-drawer');
  const betaToggle = document.getElementById('mobile-beta-toggle');
  if (betaDrawer) betaDrawer.hidden = true;
  if (betaToggle) betaToggle.setAttribute('aria-expanded', 'false');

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

  // Hide 3D-only setter hint immediately when switching into 2D!
  if (isFlat) {
    document.getElementById('setter-hint-pill').hidden = true;
    renderFlatStrip();
    const targetWall = getActiveRoute()?.focus || state.focusedKey;
    if (targetWall && targetWall !== 'overview') scrollToFlatWall(targetWall);
  } else {
    rebuildSpatialPinElements();
  }

  moveLiquidThumb(
    document.getElementById('climb-seg-track'),
    document.getElementById('climb-seg-thumb'),
    document.getElementById(isFlat ? 'view-flat-btn' : 'view-3d-btn'),
    { instant: false }
  );
  moveLiquidThumb(
    document.getElementById('setter-seg-track'),
    document.getElementById('setter-seg-thumb'),
    document.getElementById(isFlat ? 'setter-2d-btn' : 'setter-3d-btn'),
    { instant: false }
  );
}

// ============================================================================
// MOBILE ROUTE TRAY GESTURES (Swipe Up From Dock, Rubber-Band Over-Drag, Swipe Down -> Spatial!)
// ============================================================================
function setSheetDetent(detent) {
  state.sheetDetent = detent === 'full' ? 'full' : 'browse';
  const sheet = document.getElementById('panel-shell');
  sheet.dataset.detent = state.sheetDetent;
  sheet.style.removeProperty('--sheet-y');
  updateCameraTargetOffset(false);
}

function initBottomSheetGestures() {
  const sheet = document.getElementById('panel-shell');
  const grab = document.getElementById('sheet-grab-area');
  let dragging = false;
  let startY = 0, startOff = 0, lastY = 0, lastT = 0, velocity = 0;

  function detentOffsetPx(detent, sheetH) {
    if (detent === 'full') return 0;
    return sheetH * 0.26;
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
    const sheetH = sheet.offsetHeight || 600;
    const rawOff = startOff + (e.clientY - startY);
    // Asymptotic iOS rubber-band resistance above full height!
    const nextOff = rawOff < 0 ? rawOff * 0.22 : Math.min(sheetH * 1.05, rawOff);
    sheet.style.setProperty('--sheet-y', `${nextOff}px`);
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
    const sheetH = sheet.offsetHeight || 600;
    const projected = startOff + dy + velocity * 150;
    if (projected > sheetH * 0.56 || (velocity > 0.55 && dy > 28)) {
      sheet.style.removeProperty('--sheet-y');
      haptic(8);
      enterSpatialMode({ flyToCurrentWall: false });
      return;
    }
    setSheetDetent(projected < sheetH * 0.13 ? 'full' : 'browse');
  }

  grab.addEventListener('pointerup', finishDrag);
  grab.addEventListener('pointercancel', finishDrag);
  grab.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSheetDetent(state.sheetDetent === 'browse' ? 'full' : 'browse');
    }
  });

  // Swipe-up directly on the collapsed Spatial Morph Pill to expand the Route Tray!
  const trayTrigger = document.getElementById('open-tray-btn');
  let tStartY = 0;
  trayTrigger?.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) tStartY = e.touches[0].clientY;
  }, { passive: true });
  trayTrigger?.addEventListener('touchend', (e) => {
    if (!e.changedTouches.length) return;
    const dy = e.changedTouches[0].clientY - tStartY;
    if (dy < -24 && state.appMode === 'spatial') {
      haptic(8);
      enterBrowseMode({ flyToCurrentWall: false });
    }
  }, { passive: true });
}

// ============================================================================
// MERCURY SLIDING WALL SCRUBBERS (Spatial Dock + Inline Tray + Setter Strip)
// ============================================================================
const browseWallBtns = {};
const trayWallBtns = {};
const setterWallBtns = {};

function routeMatchesWall(route, wallKey) {
  if (!wallKey || wallKey === 'overview') return true;
  if (route.focus === wallKey) return true;
  if (PANEL_TO_SECTORS[route.focus]?.includes(wallKey)) return true;
  for (const hid of Object.keys(route.holds || {})) {
    const pid = hid.replace(/_\d+$/, '');
    if (PANEL_TO_SECTORS[pid]?.includes(wallKey)) return true;
  }
  return false;
}

function updateSpatialDockMorphLabel() {
  const titleEl = document.getElementById('tray-trigger-title');
  const countEl = document.getElementById('tray-trigger-count');
  if (!titleEl || !countEl) return;

  const matchingAll = state.routes.filter((r) => routeMatchesWall(r, state.wallFilter)).length;
  titleEl.textContent = state.wallFilter === 'overview'
    ? 'All Climbs'
    : `${WALL_LABELS[state.wallFilter] || 'Wall'} Climbs`;
  countEl.textContent = pad2(matchingAll);
}

function setWallFilter(wallKey, { fly = true, instantThumb = false } = {}) {
  state.wallFilter = wallKey || 'overview';
  for (const [k, btn] of Object.entries(browseWallBtns)) {
    btn.setAttribute('aria-pressed', String(state.wallFilter === k));
  }
  for (const [k, btn] of Object.entries(trayWallBtns)) {
    btn.setAttribute('aria-pressed', String(state.wallFilter === k));
  }

  moveLiquidThumb(
    document.getElementById('wall-jump-bar'),
    document.getElementById('browse-wall-thumb'),
    browseWallBtns[state.wallFilter],
    { instant: instantThumb }
  );
  moveLiquidThumb(
    document.getElementById('tray-wall-bar'),
    document.getElementById('tray-wall-thumb'),
    trayWallBtns[state.wallFilter],
    { instant: instantThumb }
  );

  const banner = document.getElementById('wall-filter-banner');
  if (state.wallFilter === 'overview') {
    banner.hidden = true;
  } else {
    banner.hidden = false;
    document.getElementById('wall-filter-text').textContent = (WALL_LABELS[state.wallFilter] || state.wallFilter).toUpperCase();
  }

  renderRouteLists();
  updateSpatialDockMorphLabel();
  if (fly) flyCameraTo(state.wallFilter);
}

/** Enable live thumb-scrubbing across any segmented wall track WITHOUT swallowing stationary taps/clicks! */
function attachThumbScrub(trackEl, btnMap, onSelect) {
  if (!trackEl) return;
  let pointerDown = false;
  let didScrub = false;
  let downX = 0;
  let downPointerId = null;
  let activeKey = null;
  let cachedRects = [];
  let suppressClickUntil = 0;

  const hitAtX = (clientX) => {
    if (!cachedRects.length) return null;
    if (clientX <= cachedRects[0].left) return cachedRects[0].key;
    if (clientX >= cachedRects[cachedRects.length - 1].right) return cachedRects[cachedRects.length - 1].key;
    for (const item of cachedRects) {
      if (clientX >= item.left && clientX <= item.right) return item.key;
    }
    return null;
  };

  trackEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDown = true;
    didScrub = false;
    downX = e.clientX;
    downPointerId = e.pointerId;
    cachedRects = Object.entries(btnMap).map(([key, btn]) => {
      const r = btn.getBoundingClientRect();
      return { key, left: r.left, right: r.right };
    });
    activeKey = hitAtX(e.clientX);
  });

  trackEl.addEventListener('pointermove', (e) => {
    if (!pointerDown || e.pointerId !== downPointerId) return;
    if (!didScrub) {
      if (Math.abs(e.clientX - downX) < 7) return;
      didScrub = true;
      try { trackEl.setPointerCapture(e.pointerId); } catch (_) {}
    }
    const k = hitAtX(e.clientX);
    if (k && k !== activeKey) {
      activeKey = k;
      haptic(6);
      onSelect(k);
    }
  });

  const endScrub = (e) => {
    if (!pointerDown) return;
    if (didScrub) {
      suppressClickUntil = performance.now() + 220;
      try { if (trackEl.hasPointerCapture?.(e.pointerId)) trackEl.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    pointerDown = false;
    didScrub = false;
    downPointerId = null;
    cachedRects = [];
  };
  trackEl.addEventListener('pointerup', endScrub);
  trackEl.addEventListener('pointercancel', endScrub);
  trackEl.addEventListener('click', (e) => {
    if (performance.now() < suppressClickUntil) {
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);
}

function buildWallCapsules() {
  const mainWalls = [
    ['overview', 'All'], ['wall_A', 'A'], ['wall_B', 'B'],
    ['wall_C', 'C'], ['wall_D', 'D'], ['wall_E', 'E'], ['wall_F', 'F'],
  ];

  // 1. Spatial Launch Dock Wall Scrubber (also Desktop's sleek bottom-center scrubber)
  const browseBar = document.getElementById('wall-jump-bar');
  const browseThumb = document.getElementById('browse-wall-thumb');
  browseBar.innerHTML = '';
  browseBar.appendChild(browseThumb);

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
  attachThumbScrub(browseBar, browseWallBtns, (k) => setWallFilter(k, { fly: true }));

  // 2. Consolidated Inline Wall Scrubber inside Expanded Mobile Route Tray
  const trayBar = document.getElementById('tray-wall-bar');
  const trayThumb = document.getElementById('tray-wall-thumb');
  trayBar.innerHTML = '';
  trayBar.appendChild(trayThumb);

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
    trayBar.appendChild(b);
    trayWallBtns[k] = b;
  }
  attachThumbScrub(trayBar, trayWallBtns, (k) => setWallFilter(k, { fly: true }));

  // 3. Complete Setter Wall Bar (includes Cheek angles ONLY while setting!)
  const setterBar = document.getElementById('setter-wall-bar');
  const setterThumb = document.getElementById('setter-wall-thumb');
  setterBar.innerHTML = '';
  setterBar.appendChild(setterThumb);

  const setterWalls = [
    ['wall_A', 'A'], ['wall_B', 'B'], ['wall_C_left', 'B–C'],
    ['wall_C', 'C'], ['wall_D_left', 'D-L'], ['wall_D', 'D'],
    ['wall_D_right', 'D-R'], ['wall_E', 'E'], ['wall_F', 'F'],
  ];
  const selectSetterWall = (k) => {
    document.getElementById('setter-hint-pill').hidden = true;
    flyCameraTo(k);
    for (const [sk, sb] of Object.entries(setterWallBtns)) {
      sb.setAttribute('aria-pressed', String(sk === k));
    }
    moveLiquidThumb(setterBar, setterThumb, setterWallBtns[k], { instant: false });
  };
  for (const [k, lbl] of setterWalls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wall-seg';
    b.textContent = lbl;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      haptic(8);
      selectSetterWall(k);
    });
    setterBar.appendChild(b);
    setterWallBtns[k] = b;
  }
  attachThumbScrub(setterBar, setterWallBtns, selectSetterWall);
}

// ============================================================================
// FOCUSED ROUTE BUILDER (0% Dimming, 1-Row Sub-Bars, Mercury Tool Thumb)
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
  if (countEl) countEl.textContent = `${pad2(n)} HOLD${n === 1 ? '' : 'S'}`;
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
    if (roleInfo) fireHoldShockwave(hold.id, roleInfo.color, false);
  }
  redrawAllPanels();
}

function renderSetterTools(instantThumb = false) {
  const isStart = ['start', 'start_l', 'start_r', 'start_2'].includes(state.activeTool);
  const isMore = ['zone', 'foot', 'hand', 'erase'].includes(state.activeTool);

  document.getElementById('tool-start').setAttribute('aria-pressed', String(isStart));
  document.getElementById('tool-hold').setAttribute('aria-pressed', String(state.activeTool === 'hold'));
  document.getElementById('tool-top').setAttribute('aria-pressed', String(state.activeTool === 'top'));
  const moreBtn = document.getElementById('tool-more');
  moreBtn.setAttribute('aria-pressed', String(isMore || state.openMoreBar));
  moreBtn.setAttribute('aria-expanded', String(state.openMoreBar));

  const startShort = { start: 'Start', start_l: 'Start L', start_r: 'Start R', start_2: 'Match' };
  document.getElementById('tool-start-label').textContent = startShort[state.startVariant] || 'Start';
  document.getElementById('setter-start-bar').hidden = !isStart;
  for (const btn of document.querySelectorAll('#setter-start-bar [data-start-variant]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.startVariant === state.activeTool));
  }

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

  requestAnimationFrame(() => {
    moveLiquidThumb(
      document.getElementById('setter-tools-track'),
      document.getElementById('setter-tool-thumb'),
      getActiveSetterToolBtn(),
      { instant: instantThumb }
    );
    updateCameraTargetOffset(false);
  });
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

  document.getElementById('setter-top-title').textContent = routeToEdit ? 'EDIT CLIMB' : 'NEW CLIMB';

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
    state.draftCategory = 'custom';
    state.draftGradeIdx = 3;
    state.draftTapeColor = '#16A34A';
    document.getElementById('route-name').value = '';
    document.getElementById('route-notes').value = '';
    document.getElementById('route-tape-label').value = '';
  }

  setAppMode('create');
  renderSetterTools(true);
  redrawAllPanels();

  const startWall = routeToEdit?.focus || (state.wallFilter !== 'overview' ? state.wallFilter : null);
  for (const [sk, sb] of Object.entries(setterWallBtns)) {
    sb.setAttribute('aria-pressed', String(sk === startWall));
  }
  requestAnimationFrame(() => {
    moveLiquidThumb(
      document.getElementById('setter-wall-bar'),
      document.getElementById('setter-wall-thumb'),
      startWall ? setterWallBtns[startWall] : null,
      { instant: true }
    );
  });
  if (startWall) {
    document.getElementById('setter-hint-pill').hidden = true;
    flyCameraTo(startWall);
  } else {
    document.getElementById('setter-hint-pill').hidden = state.viewMode === 'flat';
  }
}

async function requestExitSetterMode() {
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
    if (snap.prevMode === 'spatial' && !isDesktopLayout()) {
      enterSpatialMode({ flyToCurrentWall: true });
      return;
    }
    enterBrowseMode({ flyToCurrentWall: true });
  }
}

// ============================================================================
// SERVERLESS URL HASH ROUTE SHARING & QR PLACARD MODALS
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
    n: (routeObj.name || 'Climb').slice(0, 36),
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
    const detId = 'shared_' + fnv1aHash(jsonStr);
    return {
      id: detId,
      name: String(p.n || 'Shared Climb'),
      gradeIndex: gInfo.idx,
      grade: gInfo.short,
      category: p.c === 'g' ? 'gym' : 'custom',
      tapeColor: String(p.tc || ''),
      tapeLabel: String(p.tl || ''),
      notes: String(p.d || ''),
      focus: VALID_FOCUS_KEYS.has(p.f) ? p.f : 'wall_D',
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

  document.getElementById('qr-modal-title').textContent = postPublish ? 'Climb Published' : 'Share Climb';
  document.getElementById('qr-caption').textContent = postPublish
    ? `"${route.name}" (${gInfo.short}) is live. Scan or send the link.`
    : `Scan to open "${route.name}" (${gInfo.short}) on any phone.`;
  document.getElementById('share-url-input').value = url;
  document.getElementById('qr-svg-host').innerHTML = generateQrSvg(url, { size: 200 });

  const nativeBtn = document.getElementById('native-share-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
  document.getElementById('qr-done-btn').hidden = !postPublish;

  document.getElementById('qr-modal').showModal();
}

function renderGymQrModal() {
  const picks = [
    ['all', 'ALL'], ['a', 'WALL A'], ['b', 'WALL B'],
    ['c', 'WALL C'], ['d', 'WALL D'], ['e', 'WALL E'], ['f', 'WALL F'],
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
  document.getElementById('gym-qr-svg-host').innerHTML = generateQrSvg(url, { size: 200 });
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
      notes: 'Clean jug ladder up vertical Wall A. All marked holds are hand & foot OK.',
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
      notes: 'Steep prow pull over the lip onto overhanging headwall D. High heel hook helps.',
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
  updateSpatialDockMorphLabel();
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
  if (!route || route.source === 'seed') return false;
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

function setButtonFloodOrigin(btn, evt) {
  if (!btn || !evt) return;
  const r = btn.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const x = evt.clientX ? evt.clientX - r.left : r.width / 2;
  const y = evt.clientY ? evt.clientY - r.top : r.height / 2;
  btn.style.setProperty('--tx', `${Math.round(x)}px`);
  btn.style.setProperty('--ty', `${Math.round(y)}px`);
}

async function toggleAscent(kind, evt = null) {
  const route = getActiveRoute();
  if (!route) return;

  if (evt?.currentTarget) setButtonFloodOrigin(evt.currentTarget, evt);

  const prev = getAscentStatus(route.id);
  let next = prev;

  if (kind === 'zone') {
    if (prev === 'top') {
      showToast('Already topped — tap Topped to clear', 1800);
      return;
    }
    next = prev === 'zone' ? 'none' : 'zone';
  } else if (kind === 'top') {
    next = prev === 'top' ? 'none' : 'top';
  }

  haptic(next === 'top' ? [14, 34, 20] : 12);
  state.ascents[route.id] = {
    status: next,
    zonedAt: next === 'zone' || next === 'top' ? (state.ascents[route.id]?.zonedAt || Date.now()) : null,
    toppedAt: next === 'top' ? Date.now() : null,
  };
  saveLocalAscents();

  // Staggered Double Concentric 3D Wall Hold Echo!
  if (next === 'top') {
    const topHoldId = Object.entries(route.holds || {}).find(([, r]) => r === 'top')?.[0];
    if (topHoldId) fireHoldShockwave(topHoldId, '#126B3E', true);
  } else if (next === 'zone') {
    const zoneHoldId = Object.entries(route.holds || {}).find(([, r]) => r === 'zone')?.[0];
    if (zoneHoldId) fireHoldShockwave(zoneHoldId, '#6D28D9', true);
  }

  // Strict FA integrity: use me.isLinked (!isAnonymous) or explicit custom name — NEVER stamp anonymous "FA Climber"!
  const me = getCurrentIdentity();
  const eligibleForFa = me.isLinked || (me.hasCustomName && route.source !== 'seed');
  let fas = Array.isArray(route.firstAscents) ? [...route.firstAscents] : [];
  let claimedRank = 0;

  if (prev !== 'top' && next === 'top') {
    route.topCount = (route.topCount || 0) + 1;
    if (eligibleForFa && fas.length < 3 && !fas.some((e) => e.uid === me.uid)) {
      fas.push({ uid: me.uid, name: me.name, photo: me.photo, at: Date.now() });
      route.firstAscents = fas;
      claimedRank = fas.length;
    }
  } else if (prev === 'top' && next !== 'top') {
    route.topCount = Math.max(0, (route.topCount || 0) - 1);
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
    if (!me.isLinked && !me.hasCustomName) {
      showToast(`Topped ${route.name}`, 3200, {
        actionLabel: 'Add name',
        onAction: () => openProfileModal('settings', { focusName: true }),
      });
    } else {
      const badge = claimedRank === 1 ? ' · First Ascent' : claimedRank > 1 ? ` · #${claimedRank} Ascent` : '';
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
      allowFaClaim: me.isLinked || me.hasCustomName,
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
// UI RENDERING: TOKYO TOPO LEDGER CATALOG & CLIMB VIEW (MOBILE + DESKTOP)
// ============================================================================
function renderFilterChipsForTab(category, containerId) {
  const el = document.getElementById(containerId);
  const activeFilter = state.gradeFilters[category] || 'all';
  const filters = [
    { id: 'all',  label: 'ALL' },
    { id: 'beg',  label: '8–6級' },
    { id: 'mid',  label: '5–3級' },
    { id: 'adv',  label: '2–1級' },
    { id: 'dan',  label: '初段+' },
    { sep: true },
    { id: 'todo', label: 'UNSENT' },
  ];
  el.innerHTML = '';
  for (const f of filters) {
    if (f.sep) {
      const sep = document.createElement('span');
      sep.className = 'filter-sep';
      sep.setAttribute('aria-hidden', 'true');
      el.appendChild(sep);
      continue;
    }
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
  const wallScopedCount = state.routes.filter((r) => r.category === category && routeMatchesWall(r, state.wallFilter)).length;
  const countEl = document.getElementById(category === 'custom' ? 'count-custom' : 'count-gym');
  if (countEl) countEl.textContent = pad2(wallScopedCount);

  if (!filtered.length) {
    const li = document.createElement('li');
    li.className = 'empty-list-box';
    const hasWall = state.wallFilter !== 'overview';
    const hasGrade = (state.gradeFilters[category] || 'all') !== 'all';
    const msg = hasWall
      ? `No ${category === 'gym' ? 'gym tape' : 'custom'} climbs on ${WALL_LABELS[state.wallFilter]}.`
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
    const wallTxt = (WALL_LABELS[r.focus] || 'GYM').toUpperCase();
    const holdN = Object.keys(r.holds || {}).length;
    const sendsTxt = r.topCount > 0 ? `${r.topCount} SEND${r.topCount === 1 ? '' : 'S'}` : `${holdN}H`;

    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'route-row-btn';

    const tapeDot = r.category === 'gym' && r.tapeColor
      ? `<span class="tape-dot" style="background:${escapeHtml(r.tapeColor)}" aria-hidden="true"></span>`
      : '';

    const statusHtml = st === 'top'
      ? `<span class="row-status-tag is-top">✓ TOP</span>`
      : st === 'zone'
        ? `<span class="row-status-tag is-zone">◆ ZONE</span>`
        : '';

    const setterPart = (r.setterName && r.setterName !== 'Home Gym' && r.setterName !== 'Wall Tape')
      ? ` · ${escapeHtml(r.setterName.toUpperCase())}`
      : '';
    const tapePart = r.category === 'gym' && r.tapeLabel ? ` · ${escapeHtml(r.tapeLabel.toUpperCase())}` : '';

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
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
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
  updateSpatialDockMorphLabel();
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
  const wallTxt = (WALL_LABELS[r.focus] || 'GYM').toUpperCase();
  const holdN = Object.keys(r.holds || {}).length;
  const sendsText = r.topCount > 0 ? `${r.topCount} SEND${r.topCount === 1 ? '' : 'S'}` : `${holdN}H`;
  const notesText = r.notes || 'All marked holds are hand & foot OK unless tagged otherwise.';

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

  // ---- Mobile Climb Deck ----
  const mGrade = document.getElementById('mobile-climb-grade');
  mGrade.className = `grade-swatch ${g.cls}`;
  mGrade.textContent = g.short;
  document.getElementById('mobile-climb-name').textContent = r.name;
  document.getElementById('mobile-climb-meta').textContent = `${wallTxt} · ${(r.setterName || 'GYM').toUpperCase()} · ${sendsText}`;
  document.getElementById('mobile-beta-notes').textContent = notesText;
  document.getElementById('mobile-beta-edit-btn').hidden = !editable;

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
  document.getElementById('desk-climb-meta').textContent = `SET BY ${(r.setterName || 'GYM').toUpperCase()} · ${holdN}H`;
  document.getElementById('desk-climb-notes').textContent = notesText;
  document.getElementById('desk-sends-count').textContent = r.topCount > 0 ? `${r.topCount} SEND${r.topCount === 1 ? '' : 'S'}` : '';

  // Hold Key folded inside Mobile Beta drawer & Desktop Inspector
  const legendItems = buildRoleLegendItems(r.holds);
  const legendHtml = legendItems.map((it) =>
    `<span class="legend-item"><span class="role-dot" style="background:${it.color}"></span><span>${it.label}</span></span>`
  ).join('');
  document.getElementById('desk-role-legend').innerHTML = legendHtml;
  document.getElementById('mobile-role-legend').innerHTML = legendHtml;

  // Verified First Ascent Podium (never shows anonymous "Guest"!)
  const fas = (Array.isArray(r.firstAscents) ? r.firstAscents : []).filter((f) => f && f.name && f.name.toLowerCase() !== 'guest');
  const medals = ['FA', '#2', '#3'];
  const faHtml = fas.length
    ? fas.slice(0, 3).map((f, i) => `<span class="fa-badge"><span>${medals[i]}</span><span>${escapeHtml(f.name)}</span></span>`).join('')
    : `<span class="fa-empty">${r.source === 'cloud' ? 'First Ascent open' : 'Log your send to track progress'}</span>`;
  document.getElementById('mobile-fa-row').innerHTML = faHtml;
  document.getElementById('desk-fa-row').innerHTML = faHtml;

  // Ascent Keys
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

  document.getElementById('pop-edit-btn').hidden = !editable;
  document.getElementById('pop-delete-btn').hidden = !editable;
  document.getElementById('desk-edit-btn').hidden = !editable;
  document.getElementById('desk-delete-btn').hidden = !editable;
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
    title: 'Delete climb?',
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
// ACCESSIBLE CATEGORY TABS & 2-TAB PROFILE SHEET (LOGBOOK | SETTINGS)
// ============================================================================
function activateCategoryTab(targetId) {
  state.activeTab = targetId;
  const pairs = [
    ['custom', document.getElementById('tab-custom'), document.getElementById('panel-custom')],
    ['gym',    document.getElementById('tab-gym'),    document.getElementById('panel-gym')],
  ];
  for (const [id, tab, panel] of pairs) {
    const selected = id === targetId;
    tab?.setAttribute('aria-selected', String(selected));
    if (selected) panel?.removeAttribute('hidden');
    else panel?.setAttribute('hidden', 'until-found');
  }
}

function initCategoryTabs() {
  const tablist = document.getElementById('category-tablist');
  const items = [
    { id: 'custom', tab: document.getElementById('tab-custom'), panel: document.getElementById('panel-custom') },
    { id: 'gym',    tab: document.getElementById('tab-gym'),    panel: document.getElementById('panel-gym') },
  ];
  for (const item of items) {
    item.tab.addEventListener('click', () => activateCategoryTab(item.id));
    item.panel.addEventListener('beforematch', () => activateCategoryTab(item.id));
  }
  tablist.addEventListener('keydown', (e) => {
    const idx = items.findIndex((t) => t.tab === document.activeElement);
    if (idx === -1) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % items.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + items.length) % items.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    if (next !== -1) {
      e.preventDefault();
      items[next].tab.focus();
      activateCategoryTab(items[next].id);
    }
  });
}

function activateProfileTab(tabId) {
  state.profileTab = tabId === 'settings' ? 'settings' : 'logbook';
  const isSettings = state.profileTab === 'settings';
  document.getElementById('ptab-logbook').setAttribute('aria-selected', String(!isSettings));
  document.getElementById('ptab-settings').setAttribute('aria-selected', String(isSettings));
  document.getElementById('ppanel-logbook').hidden = isSettings;
  document.getElementById('ppanel-settings').hidden = !isSettings;

  if (isSettings) {
    requestAnimationFrame(() => {
      moveLiquidThumb(
        document.getElementById('theme-seg-control'),
        document.getElementById('theme-seg-thumb'),
        document.querySelector(`#theme-seg-control button[data-theme-choice="${state.themePref}"]`),
        { instant: true }
      );
    });
  }
}

function openProfileModal(tabId = 'logbook', { focusName = false } = {}) {
  renderAccountUI();
  activateProfileTab(tabId);
  const dlg = document.getElementById('account-modal');
  if (!dlg.open) dlg.showModal();
  requestAnimationFrame(() => {
    if (tabId === 'settings') {
      moveLiquidThumb(
        document.getElementById('theme-seg-control'),
        document.getElementById('theme-seg-thumb'),
        document.querySelector(`#theme-seg-control button[data-theme-choice="${state.themePref}"]`),
        { instant: true }
      );
      if (focusName) document.getElementById('user-name-input')?.focus();
    }
  });
}

// ============================================================================
// UNIFIED DISPLAY NAME EDITOR (BOTH GUESTS & GOOGLE USERS) + OPTIONAL SYNC
// ============================================================================
async function handleDisplayNameSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('user-name-input');
  const raw = (input?.value || '').trim().slice(0, 32);

  if (state.cloudUser) {
    const clean = raw || state.cloudUser.googleName || 'Climber';
    state.cloudUser = { ...state.cloudUser, displayName: clean };
    await saveUserDisplayName(clean);
  } else {
    state.guestProfile.name = raw;
    saveGuestProfile();
    if (raw && state.authSession && isCloudReady()) {
      await saveUserDisplayName(raw);
    }
  }

  // Propagate updated display name immediately to all routes owned by this climber!
  const me = getCurrentIdentity();
  const ownedToSync = [];
  for (const r of state.routes) {
    const isOwned = (r.source === 'local' && !String(r.id).startsWith('shared_')) ||
      (r.source === 'cloud' && r.setterUid && r.setterUid === me.uid);
    if (isOwned) {
      r.setterName = me.name;
      if (r.source === 'cloud' && state.authSession && isCloudReady()) {
        ownedToSync.push(r);
      }
    }
  }
  saveLocalRoutes();
  renderAccountUI();
  renderRouteLists();
  if (state.appMode === 'climb') renderClimbView();

  // Inline "Saved" indicator (never trapped behind modal backdrop!)
  const tag = document.getElementById('name-saved-tag');
  if (tag) {
    tag.hidden = false;
    clearTimeout(nameSavedTimer);
    nameSavedTimer = setTimeout(() => { tag.hidden = true; }, 2200);
  }
  haptic(10);
  announce(`Display name saved as ${me.name}`);

  for (const cr of ownedToSync) {
    try { await saveCloudRoute(cr, me.name); } catch (_) {}
  }
}

async function triggerGoogleLinkFlow() {
  const preferredNickname = (state.guestProfile.name || '').trim();
  const prevUidSnapshot = state.authSession?.isAnonymous ? state.authSession.uid : null;
  // Snapshot any cloud routes created anonymously BEFORE credential switch so 'merged' never loses ownership!
  const anonOwnedRoutes = prevUidSnapshot
    ? state.routes.filter((r) => r.source === 'cloud' && r.setterUid === prevUidSnapshot).map((r) => ({ ...r }))
    : [];

  try {
    const res = await linkOrSignInWithGoogle({ preferredNickname });
    if (res?.user) {
      // If returning Google account triggered 'merged', re-save anonymous routes under the new Google UID!
      if (res.mode === 'merged' && anonOwnedRoutes.length > 0) {
        for (const ar of anonOwnedRoutes) {
          try {
            const cloneDraft = { ...ar, source: 'local', setterUid: res.user.uid, setterName: res.user.displayName || preferredNickname || 'Climber' };
            const newId = await saveCloudRoute(cloneDraft, cloneDraft.setterName);
            if (newId && state.ascents[ar.id]) {
              state.ascents[newId] = state.ascents[ar.id];
            }
          } catch (_) {}
        }
      }
      await handleAuthSessionChange(res.user);
      const msg = res.mode === 'linked'
        ? `Linked Google (${res.user.displayName})`
        : res.mode === 'merged'
          ? `Signed in as ${res.user.displayName} — guest sends merged`
          : `Signed in as ${res.user.displayName}`;
      showToast(msg, 2800, { allowOverModal: true });
    }
  } catch (err) {
    if (err.code === 'auth/popup-closed-by-user') return;
    if (err.code === 'auth/unauthorized-domain') {
      showToast('Add this domain in Firebase Auth → Authorized domains', 3800, { allowOverModal: true });
      return;
    }
    showToast(err.message || 'Could not link Google account', 2800, { allowOverModal: true });
  }
}

function renderAccountUI() {
  const user = state.cloudUser;
  const isAnonCloud = Boolean(state.authSession?.isAnonymous);
  const configured = isCloudConfigured() && isCloudReady();
  const me = getCurrentIdentity();

  const topAvatar = document.getElementById('top-avatar');
  const topLabel = document.getElementById('top-account-label');
  const modalAvatar = document.getElementById('modal-avatar');
  const modalName = document.getElementById('modal-display-name');
  const statusText = document.getElementById('cloud-status-text');
  const nameInput = document.getElementById('user-name-input');
  const syncSection = document.getElementById('account-sync-section');
  const signedInBlock = document.getElementById('google-signed-in-block');
  const signInBlock = document.getElementById('google-signin-block');
  const guestRefresh = document.getElementById('guest-refresh-btn');

  document.getElementById('firebase-connect-fold').hidden = !isAdminMode();
  syncSection.hidden = !configured;

  if (user) {
    const firstWord = (me.name || 'Climber').split(' ')[0];
    topLabel.textContent = firstWord;
    const avatarHtml = user.photoURL
      ? `<img src="${escapeHtml(user.photoURL)}" alt="" referrerpolicy="no-referrer">`
      : escapeHtml(me.name.charAt(0).toUpperCase());
    topAvatar.innerHTML = avatarHtml;
    modalAvatar.innerHTML = avatarHtml;
    modalName.textContent = me.name;
    statusText.textContent = 'GOOGLE SYNCED';
    statusText.classList.add('is-live');

    if (document.activeElement !== nameInput) {
      nameInput.value = me.name;
    }
    document.getElementById('settings-google-name').textContent = user.googleName || me.name;
    signedInBlock.hidden = false;
    signInBlock.hidden = true;
    guestRefresh.hidden = false;
  } else {
    topLabel.textContent = me.hasCustomName ? me.name : 'Profile';
    const initial = me.hasCustomName ? me.name.charAt(0).toUpperCase() : 'P';
    topAvatar.textContent = initial;
    modalAvatar.textContent = me.hasCustomName ? initial : 'C';
    modalName.textContent = me.hasCustomName ? me.name : 'Guest Climber';

    statusText.textContent = isAnonCloud ? 'GUEST · CLOUD READY' : 'LOCAL LOGBOOK';
    statusText.classList.toggle('is-live', isAnonCloud);

    if (document.activeElement !== nameInput) {
      nameInput.value = me.hasCustomName ? me.name : '';
    }
    signedInBlock.hidden = true;
    signInBlock.hidden = !configured;
    guestRefresh.hidden = !configured;
  }

  renderAccountModalStats();
}

function renderAccountModalStats() {
  // Exact non-double-counted stats: Topped = status==='top', Zoned = status==='zone'!
  let tops = 0, zones = 0, fas = 0;
  const sentEntries = [];

  for (const [rid, v] of Object.entries(state.ascents)) {
    if (v.status === 'top') {
      tops++;
      sentEntries.push({ rid, status: 'top', at: v.toppedAt || 0 });
    } else if (v.status === 'zone') {
      zones++;
      sentEntries.push({ rid, status: 'zone', at: v.zonedAt || 0 });
    }
  }

  const me = getCurrentIdentity();
  for (const r of state.routes) {
    if (r.firstAscents?.[0]?.uid === me.uid) fas++;
  }

  document.getElementById('prof-tops').textContent = pad2(tops);
  document.getElementById('prof-zones').textContent = pad2(zones);
  document.getElementById('prof-fas').textContent = pad2(fas);

  // Earned quiet backup row (ONLY shown to Guests with >= 1 send or custom climb when cloud is ready!)
  const ownedCustom = state.routes.filter((r) =>
    (r.source === 'local' && !String(r.id).startsWith('shared_')) ||
    (r.source === 'cloud' && r.setterUid && r.setterUid === me.uid)
  ).length;
  const backupRow = document.getElementById('logbook-backup-row');
  const showBackup = !state.cloudUser && isCloudConfigured() && isCloudReady() && (tops + zones + ownedCustom > 0);
  backupRow.hidden = !showBackup;
  if (showBackup) {
    const parts = [];
    if (tops) parts.push(`${tops} top${tops === 1 ? '' : 's'}`);
    if (zones) parts.push(`${zones} zone${zones === 1 ? '' : 's'}`);
    if (ownedCustom) parts.push(`${ownedCustom} climb${ownedCustom === 1 ? '' : 's'}`);
    document.getElementById('logbook-backup-sub').textContent = `Carries over ${parts.join(', ')} to any device`;
  }

  // Interactive Logbook Ledger (clears conflicting wall filter so < / > paging works!)
  const logList = document.getElementById('logbook-list');
  const emptyNote = document.getElementById('logbook-empty-note');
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
          <span class="route-row-sub">${escapeHtml((WALL_LABELS[route.focus] || 'GYM').toUpperCase())}</span>
        </span>
      </span>
      <span class="row-status-tag ${item.status === 'top' ? 'is-top' : 'is-zone'}">${item.status === 'top' ? '✓ TOP' : '◆ ZONE'}</span>
    `;
    b.addEventListener('click', () => {
      document.getElementById('account-modal').close();
      // Clear conflicting wall filter & match category tab so Climb < / > stepping never breaks!
      if (!routeMatchesWall(route, state.wallFilter)) {
        setWallFilter('overview', { fly: false, instantThumb: true });
      }
      if (state.gradeFilters[route.category] !== 'all') {
        state.gradeFilters[route.category] = 'all';
      }
      activateCategoryTab(route.category);
      renderRouteLists();
      enterClimbMode(route, { fly: true });
    });
    li.appendChild(b);
    logList.appendChild(li);
  }
  logList.hidden = shown === 0;
  emptyNote.hidden = shown > 0;
}

async function handleAuthSessionChange(session) {
  state.authSession = session || null;
  state.cloudUser = session && !session.isAnonymous ? session : null;
  renderAccountUI();
  if (!isCloudReady()) return;

  try {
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
              allowFaClaim: me.isLinked || me.hasCustomName,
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
// PUBLISH CLIMB MODAL (Sticky Footer + Enter-to-Submit Form)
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
    if (n > bestN && VALID_FOCUS_KEYS.has(k)) { best = k; bestN = n; }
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
    `${(WALL_LABELS[wall] || 'WALL').toUpperCase()} · ${roles.length} HOLD${roles.length === 1 ? '' : 'S'}${startCount ? ` · ${startCount} START` : ''}${topCount ? ` · ${topCount} TOP` : ''}`;

  const warn = document.getElementById('save-warn-note');
  if (!startCount || !topCount) {
    const missing = [!startCount ? 'Start' : '', !topCount ? 'Top' : ''].filter(Boolean).join(' & ');
    warn.textContent = `No ${missing} hold tagged yet — you can still publish or go back to add one.`;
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
  nameWrap.hidden = me.isLinked || me.hasCustomName;
  if (!nameWrap.hidden) document.getElementById('save-setter-name').value = '';

  document.getElementById('setter-credit-preview').textContent = me.isLinked
    ? `Publishing to cloud as ${me.name}`
    : me.isAnonymous
      ? `Publishing as ${me.name} · Link Google in Settings to sync across devices`
      : me.hasCustomName
        ? `Saving locally as ${me.name}`
        : 'Saved on device · Shareable via QR immediately';

  const isEdit = Boolean(state.editingRouteId);
  document.getElementById('save-modal-title').textContent = isEdit ? 'Update Climb' : 'Publish Climb';
  document.getElementById('save-confirm-btn').textContent = isEdit ? 'Save Changes' : 'Publish Climb';
  document.getElementById('save-modal').showModal();
}

async function confirmSaveRoute() {
  const gInfo = getGradeInfo(state.draftGradeIdx);
  const name = document.getElementById('route-name').value.trim() || `${gInfo.short} Climb`;
  const notes = document.getElementById('route-notes').value.trim();
  const isGym = document.getElementById('save-is-gym-tape').checked;
  state.draftCategory = isGym ? 'gym' : 'custom';
  const tapeLabel = document.getElementById('route-tape-label').value.trim();
  const focus = detectPrimaryWallFromHolds(state.selected);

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

  activateCategoryTab(savedRoute.category);
  renderRouteLists();
  enterClimbMode(savedRoute, { fly: true });
  haptic([14, 30, 18]);

  if (isNew) {
    openRouteShareModal(savedRoute, { postPublish: true });
  } else {
    showToast(`Updated "${savedRoute.name}"`, 2000);
  }
}

// ============================================================================
// DIALOG LIGHT-DISMISS, POPOVER FALLBACK, COPY BUTTONS & SWIPE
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

  const urlWallParam = (new URLSearchParams(window.location.search).get('wall') || '').toLowerCase();
  const initialWall = URL_WALL_MAP[urlWallParam] || 'overview';

  const resp = await fetch(`./gym_data.json?${ASSET_VER}`);
  state.data = await resp.json();

  const shared = decodeRouteFromHash();
  const priorityWall = shared?.focus || initialWall;
  loadGymInto3DProgressive(state.data, priorityWall);

  loadInitialRoutes();
  renderAccountUI();

  if (shared) {
    const existing = state.routes.find((r) => r.id === shared.id);
    const targetRoute = existing || shared;
    if (!existing) {
      state.routes = sortRoutes([shared, ...state.routes]);
      saveLocalRoutes();
    }
    activateCategoryTab(targetRoute.category);
    renderRouteLists();
    enterClimbMode(targetRoute, { fly: true });
    showToast(`Opened "${targetRoute.name}" (${targetRoute.grade})`, 2400);
  } else {
    // Mobile launches in State 1 (Consolidated Spatial Dock: ~86% 3D wall!); Desktop launches in Browse rail!
    setWallFilter(initialWall, { fly: false, instantThumb: true });
    if (isDesktopLayout()) {
      enterBrowseMode({ flyToCurrentWall: false });
    } else {
      enterSpatialMode({ flyToCurrentWall: false });
    }
    requestAnimationFrame(() => {
      updateCameraTargetOffset(true);
      flyCameraTo(initialWall, { duration: 1 });
      syncAllLiquidThumbs(true);
    });
  }

  document.fonts?.ready?.then(() => syncAllLiquidThumbs(true));

  // Optional Google Cloud + Anonymous Guest sync in background (zero blocking!)
  initCloud({ onAuthChange: handleAuthSessionChange }).then(() => renderAccountUI());

  // ---- Wire Events ----
  document.getElementById('toast-action-btn').addEventListener('click', () => {
    hideToast();
    if (toastActionCb) toastActionCb();
  });

  document.getElementById('fit-cam-btn').addEventListener('click', () => flyCameraTo(state.wallFilter || 'overview'));
  document.getElementById('wall-filter-clear').addEventListener('click', () => setWallFilter('overview', { fly: true }));

  // Spatial Dock -> Route Tray & Detached '+' Set Orb
  document.getElementById('open-tray-btn').addEventListener('click', () => {
    haptic(8);
    enterBrowseMode({ flyToCurrentWall: false });
  });
  document.getElementById('spatial-create-orb').addEventListener('click', () => {
    haptic(10);
    enterSetterMode(null);
  });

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
  document.getElementById('pop-recenter-btn').addEventListener('click', () => {
    closeClimbMorePopover();
    flyCameraToRoute(getActiveRoute());
  });
  document.getElementById('pop-spotlight-btn').addEventListener('click', () => {
    closeClimbMorePopover();
    state.spotlight = !state.spotlight;
    redrawAllPanels();
    renderClimbView();
  });
  document.getElementById('pop-edit-btn').addEventListener('click', () => {
    closeClimbMorePopover();
    const r = getActiveRoute();
    if (r && canEditRoute(r)) enterSetterMode(r);
  });
  document.getElementById('pop-delete-btn').addEventListener('click', () => {
    closeClimbMorePopover();
    handleDeleteActiveRoute();
  });
  document.getElementById('mobile-beta-edit-btn').addEventListener('click', () => {
    const r = getActiveRoute();
    if (r && canEditRoute(r)) enterSetterMode(r);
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

  // Origin-Aware Liquid Ascent Keys (Mobile + Desktop)
  for (const [id, kind] of [
    ['mobile-btn-zone', 'zone'],
    ['mobile-btn-top', 'top'],
    ['desk-btn-zone', 'zone'],
    ['desk-btn-top', 'top'],
  ]) {
    const btn = document.getElementById(id);
    btn.addEventListener('pointerdown', (e) => setButtonFloodOrigin(btn, e));
    btn.addEventListener('click', (e) => toggleAscent(kind, e));
  }

  // Create Mode Entry & Setter Tools
  document.getElementById('create-route-btn').addEventListener('click', () => enterSetterMode(null));

  document.getElementById('tool-start').addEventListener('click', () => {
    state.activeTool = state.startVariant;
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools(false);
  });
  document.getElementById('tool-hold').addEventListener('click', () => {
    state.activeTool = 'hold';
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools(false);
  });
  document.getElementById('tool-top').addEventListener('click', () => {
    state.activeTool = 'top';
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools(false);
  });
  document.getElementById('tool-more').addEventListener('click', () => {
    state.openMoreBar = !state.openMoreBar;
    if (state.openMoreBar && !['zone', 'foot', 'hand', 'erase'].includes(state.activeTool)) {
      state.activeTool = state.moreVariant;
    }
    haptic(8);
    renderSetterTools(false);
  });

  for (const btn of document.querySelectorAll('#setter-start-bar [data-start-variant]')) {
    btn.addEventListener('click', () => {
      state.startVariant = btn.dataset.startVariant;
      state.activeTool = state.startVariant;
      haptic(8);
      renderSetterTools(false);
    });
  }
  for (const btn of document.querySelectorAll('#setter-more-bar [data-more-role]')) {
    btn.addEventListener('click', () => {
      state.moreVariant = btn.dataset.moreRole;
      state.activeTool = state.moreVariant;
      state.openMoreBar = false;
      haptic(8);
      renderSetterTools(false);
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
  document.getElementById('setter-cancel-btn').addEventListener('click', requestExitSetterMode);
  document.getElementById('setter-save-btn').addEventListener('click', openSaveModal);

  // Publish Modal Form (Enter key submits cleanly!)
  document.getElementById('save-modal-close').addEventListener('click', () => document.getElementById('save-modal').close());
  document.getElementById('save-is-gym-tape').addEventListener('change', (e) => {
    document.getElementById('tape-fields-wrap').hidden = !e.target.checked;
  });
  document.getElementById('save-route-form').addEventListener('submit', (e) => {
    e.preventDefault();
    confirmSaveRoute();
  });

  // Share / QR Modal
  document.getElementById('qr-modal-close').addEventListener('click', () => document.getElementById('qr-modal').close());
  document.getElementById('qr-done-btn').addEventListener('click', () => document.getElementById('qr-modal').close());
  document.getElementById('native-share-btn').addEventListener('click', async () => {
    const url = document.getElementById('share-url-input').value;
    const active = getActiveRoute();
    const title = active ? `${active.name} (${active.grade})` : 'Open Climb';
    try { await navigator.share({ title, url }); } catch (_) {}
  });

  // 2-Tab Profile Sheet (Logbook | Settings)
  const accountModal = document.getElementById('account-modal');
  document.getElementById('account-open-btn').addEventListener('click', () => openProfileModal('logbook'));
  document.getElementById('account-modal-close').addEventListener('click', () => accountModal.close());
  document.getElementById('ptab-logbook').addEventListener('click', () => activateProfileTab('logbook'));
  document.getElementById('ptab-settings').addEventListener('click', () => activateProfileTab('settings'));
  document.getElementById('jump-to-settings-btn').addEventListener('click', () => {
    activateProfileTab('settings');
    requestAnimationFrame(() => document.getElementById('user-name-input')?.focus());
  });
  document.getElementById('logbook-backup-row').addEventListener('click', () => {
    activateProfileTab('settings');
    triggerGoogleLinkFlow();
  });

  // Unified Display Name Form (Enter OR Save button works for BOTH Guests & Google users!)
  document.getElementById('display-name-form').addEventListener('submit', handleDisplayNameSubmit);

  // Account & Sync controls inside Settings tab
  document.getElementById('google-signin-btn').addEventListener('click', triggerGoogleLinkFlow);
  document.getElementById('google-signout-btn').addEventListener('click', async () => {
    await signOutGoogle();
    showToast('Signed out — continuing as Guest', 2200, { allowOverModal: true });
  });
  const refreshCloud = async () => {
    const list = await fetchCloudRoutes();
    mergeCloudRoutes(list);
    showToast('Climbs synced', 1600, { allowOverModal: true });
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

  // Gym Wall QR Placards (Neutral row inside Settings -> Gym Tools)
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
      showToast(res.connected ? 'Cloud connected' : 'Config saved (check keys)', 2400, { allowOverModal: true });
    } catch (err) {
      showToast('Invalid JSON: ' + err.message, 2600, { allowOverModal: true });
    }
  });
  document.getElementById('firebase-cfg-clear').addEventListener('click', async () => {
    await clearRuntimeFirebaseConfig();
    state.cloudUser = null;
    state.authSession = null;
    renderAccountUI();
    showToast('Disconnected cloud config', 2000, { allowOverModal: true });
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

  // Keyboard shortcuts (Undo + Escape in Create; Arrows + Escape in Climb; Escape in Mobile Browse Tray)
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.matches('input, textarea, select')) return;
    if (document.querySelector('dialog[open]')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && state.settingMode) {
      e.preventDefault();
      undoLastEdit();
    } else if (state.appMode === 'create' && e.key === 'Escape') {
      e.preventDefault();
      requestExitSetterMode();
    } else if (state.appMode === 'climb') {
      if (e.key === 'ArrowLeft') stepClimb(-1);
      else if (e.key === 'ArrowRight') stepClimb(1);
      else if (e.key === 'Escape') enterBrowseMode({ flyToCurrentWall: true });
    } else if (state.appMode === 'browse' && !isDesktopLayout() && e.key === 'Escape') {
      enterSpatialMode({ flyToCurrentWall: false });
    }
  });
}

boot().catch((err) => {
  console.error(err);
  showToast('Load error: ' + err.message, 5000, { allowOverModal: true });
});
