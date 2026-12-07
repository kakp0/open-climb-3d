import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import { generateQrSvg, generateQrMatrix } from './qr.js?v=19';
import {
  LANG_KEY,
  hasStoredLang,
  detectInitialLang,
  getLang,
  setLang,
  t,
  translateStaticDom,
  getWallLabel,
  getWallBarAllLabel,
  formatHoldCount,
  formatTopCount,
  formatSendCount,
  formatZoneCount,
  formatClimbCount,
  formatPodiumLabelLocalized,
  formatMedalFilterLabel,
  formatRelativeTimeLocalized,
  getBadgeColorName,
  getBadgeIconName,
  getTapeColorName,
  getLocalizedSeedMeta,
} from './i18n.js?v=19';
import {
  sanitizeHexColor,
  sanitizeBetaVideoUrl,
  isValidBetaVideoUrl,
  sanitizeHeightCm,
  detectInAppBrowser,
  toEpochMs,
  initCloud,
  ensureCloudAuth,
  isCloudConfigured,
  isCloudReady,
  getAuthSession,
  linkOrSignInWithGoogle,
  signOutGoogle,
  signOutAnonymousForReset,
  saveUserProfileToCloud,
  saveUserListsToCloud,
  clearCloudSessionCaches,
  fetchCloudRoutes,
  fetchCloudRouteById,
  fetchUserAscents,
  fetchRouteSends,
  fetchGymPulse,
  fetchUserRouteRank,
  reconcileRouteFirstAscents,
  fetchPublicProfile,
  hydratePublicProfiles,
  fetchClimberRecentSends,
  saveCloudRoute,
  batchUpdateOwnedRoutesAuthor,
  deleteCloudRoute,
  claimOpenPodiumAfterNaming,
  syncAscentToCloud,
  upsertPublicSendDoc,
  submitHoldReport,
  fetchHoldReports,
  resolveHoldReport,
  deleteHoldReport,
  saveRuntimeFirebaseConfig,
  clearRuntimeFirebaseConfig,
} from './cloud.js?v=19';

// Conditional Popover polyfill only when native support is missing
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
}

// ============================================================================
// JAPANESE KYŪ / DAN GRADING SYSTEM (8級 -> 1級 -> 初段 -> 四段)
// ============================================================================
const GRADES = [
  { idx: 0,  short: '8級',  vScale: 'VB',  label: '8級 · 8-Kyu',   cls: 'grade-8q',     band: 'beg' },
  { idx: 1,  short: '7級',  vScale: 'V0',  label: '7級 · 7-Kyu',   cls: 'grade-7q',     band: 'beg' },
  { idx: 2,  short: '6級',  vScale: 'V1',  label: '6級 · 6-Kyu',   cls: 'grade-6q',     band: 'beg' },
  { idx: 3,  short: '5級',  vScale: 'V2',  label: '5級 · 5-Kyu',   cls: 'grade-5q',     band: 'mid' },
  { idx: 4,  short: '4級',  vScale: 'V3',  label: '4級 · 4-Kyu',   cls: 'grade-4q',     band: 'mid' },
  { idx: 5,  short: '3級',  vScale: 'V4',  label: '3級 · 3-Kyu',   cls: 'grade-3q',     band: 'mid' },
  { idx: 6,  short: '2級',  vScale: 'V5',  label: '2級 · 2-Kyu',   cls: 'grade-2q',     band: 'adv' },
  { idx: 7,  short: '1級',  vScale: 'V6',  label: '1級 · 1-Kyu',   cls: 'grade-1q',     band: 'adv' },
  { idx: 8,  short: '初段', vScale: 'V7',  label: '初段 · Shodan', cls: 'grade-shodan', band: 'dan' },
  { idx: 9,  short: '二段', vScale: 'V8',  label: '二段 · 2-Dan',  cls: 'grade-dan',    band: 'dan' },
  { idx: 10, short: '三段', vScale: 'V9',  label: '三段 · 3-Dan',  cls: 'grade-dan',    band: 'dan' },
  { idx: 11, short: '四段', vScale: 'V10', label: '四段 · 4-Dan',  cls: 'grade-dan',    band: 'dan' },
];
const GRADE_BY_IDX = Object.fromEntries(GRADES.map((g) => [g.idx, g]));

// Custom Climber Badge Presets (7 warm pigments x 7 monochrome glyphs)
const BADGE_COLORS = [
  { id: 'terracotta', name: 'Terracotta', hex: '#C84D26' },
  { id: 'emerald',    name: 'Pine',       hex: '#1F8A52' },
  { id: 'indigo',     name: 'Cobalt',     hex: '#5B4BC4' },
  { id: 'amber',      name: 'Ochre',      hex: '#B57614' },
  { id: 'sky',        name: 'Slate Blue', hex: '#0284C7' },
  { id: 'rose',       name: 'Crimson',    hex: '#C9356C' },
  { id: 'slate',      name: 'Basalt',     hex: '#57534E' },
];

const BADGE_ICONS = [
  { id: 'initials',  label: 'Initials',     svg: '' },
  { id: 'summit',    label: 'Summit',       svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M3 19l6.5-11 4.5 7 3-4.5L21 19H3z"/></svg>' },
  { id: 'hold',      label: 'Hold',         svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><path d="M5 17L7.5 8.5L15 5l4 5.5-2.5 7.5H5z"/><circle cx="13" cy="11" r="1.4" fill="currentColor"/></svg>' },
  { id: 'carabiner', label: 'Carabiner',    svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M9 4h5a5 5 0 0 1 5 5v6a5 5 0 0 1-5 5H9a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z"/><path d="M19 9l-3 5"/></svg>' },
  { id: 'hand',      label: 'Chalk Hand',   svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a1.5 1.5 0 0 0-3 0v4M15 10V4.5a1.5 1.5 0 0 0-3 0V10M12 10V5.5a1.5 1.5 0 0 0-3 0V12M9 12v-2a1.5 1.5 0 0 0-3 0v5a6 6 0 0 0 6 6h1.5a5.5 5.5 0 0 0 5.5-5.5V11a1.5 1.5 0 0 0-3 0"/></svg>' },
  { id: 'bolt',      label: 'Flash',        svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>' },
  { id: 'star',      label: 'First Ascent', svg: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"/></svg>' },
];
const BADGE_ICON_BY_ID = Object.fromEntries(BADGE_ICONS.map((i) => [i.id, i]));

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
const THEME_KEY   = 'open_climb_theme_v10';
const PREFS_KEY   = 'open_climb_prefs_v10';
const LAST_WALL_KEY = 'open_climb_last_wall_v10';
const DRAFT_KEY   = 'open_climb_setter_draft_v10';
const ASSET_VER   = 'v6';

const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
const isDesktopLayout = () => window.matchMedia('(min-width: 960px)').matches;
const isAdminMode = () => new URLSearchParams(window.location.search).get('admin') === '1';
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const supportsHaptics = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

const state = {
  data: null,
  appMode: isDesktopLayout() ? 'browse' : 'spatial', // 'spatial' | 'browse' | 'climb' | 'create'
  viewMode: '3d',      // '3d' | 'flat'
  activeTab: 'custom', // 'custom' | 'gym'
  profileTab: 'logbook', // 'logbook' | 'settings'
  gradeFilters: { custom: 'all', gym: 'all' },
  exactGradeFilter: { custom: null, gym: null },
  tapeColorFilter: '',
  faOpenOnly: { custom: false, gym: false },
  projectsOnly: { custom: false, gym: false },
  exactFilterOpen: { custom: false, gym: false },
  catalogSearch: '',
  catalogSearchOpen: false,
  unsentOnly: { custom: false, gym: false },
  sortBy: 'grade',     // 'grade' | 'newest' | 'popular' | 'rated'
  wallFilter: 'overview',
  sheetDetent: 'browse', // 'browse' | 'full'

  settingMode: false,
  editingRouteId: null,
  editingInitialJson: '',
  activeTool: 'start',
  startVariant: 'start',
  moreVariant: 'zone',
  openMoreBar: false,
  setterHeatmap: false,

  flatZoom: 1.0,
  spotlight: true,
  prefs: {
    gradeScale: 'jp',       // 'jp' | 'jp_v'
    spotlight: true,
    browseOutlines: false,
    startWall: 'overview',  // 'overview' | 'last' | 'wall_A'..
    haptics: true,
  },

  selected: {},
  visibleMask: null,
  savedSnapshot: null,
  undoStack: [],
  redoStack: [],

  lookupHoldId: null,
  lookupPanelId: null,
  holdUsageMap: new Map(),

  warmupQueue: [],
  warmupIdx: -1,
  warmupTargetGrade: 5, // default 3級

  routes: [],
  activeRouteId: null,
  ascents: {},
  ascentsSyncMeta: { uid: '', lastSyncAtMs: 0 },
  profileCache: new Map(), // uid -> public /profiles/{uid} doc
  routeMyRank: new Map(),  // routeId -> { rank, total, atMs }
  projects: [],            // Bookmarked route IDs (`宿題`, max 50)
  crewUids: [],            // Pinned gym partner UIDs (`仲間`, max 15)

  guestProfile: {
    uid: '',
    name: '',
    avatarColor: '#C84D26',
    avatarIcon: 'initials',
    useGooglePhoto: true,
    heightCm: null,
  },
  cloudUser: null,   // Linked permanent Google user (null for Guests & Anonymous Firebase users)
  authSession: null, // Active Firebase session (Google OR Anonymous)
  focusedKey: 'overview',
  userOrbited: false,

  draftGradeIdx: 3, // default 5級
  draftCategory: 'custom',
  draftTapeColor: '#16A34A',
  qrPostPublish: false,
  shareMode: 'qr',      // 'qr' | 'card'
  cardRatio: 'story',   // 'story' | 'post'
  shareRouteObj: null,
  shareSessionMode: false,
  shareProfileMode: false,
  gymQrWall: 'all',
  themePref: 'dark', // Dark-Mode-First default!
  isPublishing: false,
  saveAndSetNext: false,

  logbookFilter: 'auto', // 'auto' | 'top' | 'project' | 'podium' | 'zone' | 'set' | 'all'
  logbookSort: 'recent', // 'recent' | 'hardest' | 'wall' | 'podiums'
  logbookProgressMode: 'grades', // 'grades' | 'walls' | 'calendar'
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  logbookGradeFilter: null,
  logbookWallFilter: null,
  logbookMedalFilter: null, // 'fa' | '2nd' | '3rd' | 'flash'
  logbookSearch: '',

  ascentsModalRouteId: null,
  ascentsTab: 'tops', // 'tops' | 'zones'
  ascentsTopsList: [],
  ascentsZonesList: [],
  ascentsZonesLoadedFor: null,

  climberProfileUid: null,
  climberTab: 'sets',
  climberReturnToRouteId: null,

  reportRouteId: null,
  reportReason: 'spinning',
  adminModalView: 'balance', // 'balance' | 'batch_qr' | 'reports'
  holdReports: [],
};

let renderer, scene, camera, controls;
const panelRuntime = {};
const backingMeshes = [];
let shellMaterials = {};
let camTween = null;
let toastTimer = null;
let toastActionCb = null;
let nameSavedTimer = null;
let badgeSyncDebounceTimer = null;
let authSyncQueue = Promise.resolve();
const ascentOpQueues = new Map(); // Per-route serialized queue to prevent Top + Flash race conditions (FIX-5)
let isMergingGoogleAccount = false;
let myRankObserver = null;
let revealTimers = [];
let activeRevealDelayTimer = null;
let currentOffsetY = 0;
let targetOffsetY = 0;
let stageW = window.innerWidth;
let stageH = window.innerHeight;
let liveDragSheetOffsetPx = null;
let lastTickNow = 0;
let lastVisibilityRefreshAt = Date.now();
let hiddenAtMs = 0;

// ============================================================================
// UTILITY, TOP-LAYER ANIMATIONS, AVATAR BADGES, THEME & MERCURY THUMBS
// ============================================================================
function setVisible(el, visible) {
  if (!el) return;
  el.dataset.visible = visible ? 'true' : 'false';
  el.inert = !visible;
}

function setOpenAttr(el, open) {
  if (!el) return;
  el.dataset.open = open ? 'true' : 'false';
  el.inert = !open;
}

function announce(msg) {
  if (typeof document.ariaNotify === 'function') {
    try { document.ariaNotify(msg); return; } catch (_) {}
  }
  const el = document.getElementById('live-status');
  if (!el) return;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = msg; });
}

/** Cross-browser smooth <dialog> exit (uses [data-closing] fallback so Safari/Firefox animate too!) */
function closeModalAnimated(dlg, returnValue = undefined, onClosed = null) {
  if (!dlg || !dlg.open) {
    if (typeof onClosed === 'function') onClosed();
    return;
  }
  if (dlg.hasAttribute('data-closing')) {
    if (typeof onClosed === 'function') setTimeout(onClosed, 240);
    return;
  }
  if (prefersReducedMotion()) {
    dlg.close(returnValue);
    if (typeof onClosed === 'function') onClosed();
    return;
  }
  dlg.setAttribute('data-closing', '');
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    dlg.removeAttribute('data-closing');
    if (dlg.open) dlg.close(returnValue);
    if (typeof onClosed === 'function') onClosed();
  };
  dlg.addEventListener('transitionend', (e) => {
    if (e.target === dlg) finish();
  }, { once: true });
  setTimeout(finish, 260);
}

/** Smooth modal-to-modal handoff AFTER outgoing dialog finishes closing so focus is never stolen (FIX-9) */
function handoffModal(fromDlg, openNextFn) {
  if (!fromDlg || !fromDlg.open) {
    openNextFn?.();
    return;
  }
  closeModalAnimated(fromDlg, undefined, () => {
    requestAnimationFrame(() => openNextFn?.());
  });
}

function closePopoverAnimated(pop) {
  if (!pop) return;
  try {
    if (!pop.matches(':popover-open') && !pop.classList.contains(':popover-open')) return;
  } catch (_) { return; }
  if (pop.hasAttribute('data-closing')) return;
  if (prefersReducedMotion()) {
    try { pop.hidePopover(); } catch (_) {}
    return;
  }
  pop.setAttribute('data-closing', '');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    pop.removeAttribute('data-closing');
    try { pop.hidePopover(); } catch (_) {}
  };
  pop.addEventListener('transitionend', (e) => { if (e.target === pop) finish(); }, { once: true });
  setTimeout(finish, 180);
}

function hideToast() {
  clearTimeout(toastTimer);
  const pill = document.getElementById('toast-pill');
  if (!pill) return;
  closePopoverAnimated(pill);
}

function showToast(msg, duration = 2400, { actionLabel = null, onAction = null, allowOverModal = false } = {}) {
  announce(msg);
  if (!allowOverModal && document.querySelector('dialog[open]')) return;

  const pill = document.getElementById('toast-pill');
  const txt = document.getElementById('toast-text');
  const btn = document.getElementById('toast-action-btn');
  if (!pill || !txt) return;

  clearTimeout(toastTimer);
  pill.removeAttribute('data-closing');
  setVisible(document.getElementById('setter-hint-pill'), false);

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
  if (!state.prefs.haptics) return;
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

function formatGradeHtml(g, compact = false) {
  if (!g) return '6級';
  if (state.prefs.gradeScale === 'jp_v' && g.vScale && !compact) {
    return `${escapeHtml(g.short)}<span class="v-sub">${escapeHtml(g.vScale)}</span>`;
  }
  return escapeHtml(g.short);
}

function formatGradeText(g) {
  if (!g) return '6級';
  return (state.prefs.gradeScale === 'jp_v' && g.vScale) ? `${g.short} (${g.vScale})` : g.short;
}

function formatRelativeTime(ms) {
  return formatRelativeTimeLocalized(ms, toEpochMs);
}

function deterministicBadgeColor(seedStr) {
  const idx = parseInt(fnv1aHash(String(seedStr || 'climber')).slice(0, 6), 16) % BADGE_COLORS.length;
  return BADGE_COLORS[idx].hex;
}

/** Shared avatar renderer: respects Google photo toggle, custom badge color & monochrome SVG glyph! */
function renderAvatarBadge(el, {
  name = 'Climber',
  photo = '',
  avatarColor = '',
  avatarIcon = 'initials',
  useGooglePhoto = true,
  fallbackChar = '',
} = {}) {
  if (!el) return;
  const cleanName = String(name || 'Climber').trim();
  if (photo && useGooglePhoto !== false) {
    el.classList.remove('has-badge');
    el.style.removeProperty('--badge-bg');
    el.innerHTML = `<img src="${escapeHtml(photo)}" alt="" referrerpolicy="no-referrer">`;
    return;
  }
  const bg = sanitizeHexColor(avatarColor) || deterministicBadgeColor(cleanName);
  const iconDef = BADGE_ICON_BY_ID[avatarIcon];
  el.classList.add('has-badge');
  el.style.setProperty('--badge-bg', bg);
  if (iconDef && iconDef.svg) {
    el.innerHTML = iconDef.svg;
  } else {
    const ch = fallbackChar || (cleanName ? cleanName.charAt(0).toUpperCase() : 'C');
    el.textContent = ch;
  }
}

/**
 * 60fps GPU Mercury Sliding Liquid Thumb with live mid-flight X capture & zero-layout equal-width mode.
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

  let prevX = typeof thumbEl._curX === 'number' ? thumbEl._curX : x;
  const prevW = typeof thumbEl._curW === 'number' ? thumbEl._curW : w;

  if (thumbEl._anim) {
    try {
      const m = new DOMMatrixReadOnly(getComputedStyle(thumbEl).transform);
      if (Number.isFinite(m.m41)) prevX = m.m41;
      thumbEl._anim.cancel();
    } catch (_) {}
    thumbEl._anim = null;
  }

  thumbEl._curX = x;
  thumbEl._curW = w;

  thumbEl.style.width = `${w}px`;
  thumbEl.style.transform = `translate3d(${x}px, 0, 0)`;

  const dx = Math.abs(x - prevX);
  if (instant || prefersReducedMotion() || dx < 3 || typeof thumbEl.animate !== 'function') {
    return;
  }

  const midX = (prevX + x) * 0.5;
  const sx = Math.min(1.22, 1 + dx / 225);
  const sy = 1 / Math.sqrt(sx);
  const animateWidth = Math.abs(w - prevW) >= 1;

  const kf0 = { transform: `translate3d(${prevX}px, 0, 0) scale(1, 1)` };
  const kf1 = { transform: `translate3d(${midX}px, 0, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`, offset: 0.40 };
  const kf2 = { transform: `translate3d(${x}px, 0, 0) scale(1, 1)` };
  if (animateWidth) {
    kf0.width = `${prevW}px`;
    kf1.width = `${((prevW + w) * 0.5).toFixed(1)}px`;
    kf2.width = `${w}px`;
  }

  thumbEl._anim = thumbEl.animate([kf0, kf1, kf2], {
    duration: 310,
    easing: 'cubic-bezier(0.22, 1.18, 0.36, 1)',
  });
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
    ['category-tablist', 'category-tab-thumb', document.getElementById(state.activeTab === 'gym' ? 'tab-gym' : 'tab-custom')],
    ['profile-tab-bar', 'profile-tab-thumb', document.getElementById(state.profileTab === 'settings' ? 'ptab-settings' : 'ptab-logbook')],
    ['progress-mode-bar', 'progress-mode-thumb', document.getElementById(state.logbookProgressMode === 'walls' ? 'pmode-walls' : 'pmode-grades')],
    ['ascents-tab-bar', 'ascents-tab-thumb', document.getElementById(state.ascentsTab === 'zones' ? 'atab-zones' : 'atab-tops')],
    ['climber-tab-bar', 'climber-tab-thumb', document.getElementById(state.climberTab === 'sends' ? 'ctab-sends' : 'ctab-sets')],
    ['theme-seg-control', 'theme-seg-thumb', document.querySelector(`#theme-seg-control button[data-theme-choice="${state.themePref}"]`)],
    ['grade-scale-control', 'grade-scale-thumb', document.querySelector(`#grade-scale-control button[data-grade-scale="${state.prefs.gradeScale}"]`)],
    ['lang-seg-control', 'lang-seg-thumb', document.querySelector(`#lang-seg-control button[data-lang-choice="${getLang()}"]`)],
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
  const valid = ['light', 'dark', 'light dark'].includes(pref) ? pref : 'dark';
  state.themePref = valid;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = valid;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, valid); } catch (_) {}
  }

  const dark = getResolvedDark();
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = dark ? '#181715' : '#F7F5F1';
  const appleSb = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleSb) appleSb.content = dark ? 'black-translucent' : 'default';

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

function applyLocalizedSeedFields(route) {
  // Localize built-in starter climbs even after an Admin seeds them to Firestore (`seed_*` IDs)! (FIX-7)
  if (!route || !route.id) return route;
  const meta = getLocalizedSeedMeta(route.id);
  if (!meta) return route;
  if (route.source === 'seed' || (route.source === 'cloud' && String(route.id).startsWith('seed_'))) {
    route.name = meta.name;
    route.notes = meta.notes;
    if (meta.tapeLabel) route.tapeLabel = meta.tapeLabel;
  }
  return route;
}

function syncLangSegmentedControl(instant = false) {
  const lang = getLang();
  let activeBtn = null;
  for (const b of document.querySelectorAll('#lang-seg-control button')) {
    const isAct = b.dataset.langChoice === lang;
    b.setAttribute('aria-pressed', String(isAct));
    if (isAct) activeBtn = b;
  }
  moveLiquidThumb(
    document.getElementById('lang-seg-control'),
    document.getElementById('lang-seg-thumb'),
    activeBtn,
    { instant }
  );
}

function applyLanguage(lang, { persist = true, announceSwitch = false } = {}) {
  setLang(lang, { persist });
  translateStaticDom();

  // Translate dynamic <option data-wall-opt> items in Starting Wall selector
  for (const opt of document.querySelectorAll('#pref-start-wall option[data-wall-opt]')) {
    opt.textContent = getWallLabel(opt.dataset.wallOpt);
  }

  // Update built-in starter climbs (both local seed & cloud-seeded seed_* IDs) in-place!
  for (const r of state.routes) {
    applyLocalizedSeedFields(r);
  }

  syncLangSegmentedControl(!persist);
  buildWallCapsules();
  initBadgeCustomizer();
  populateSaveModalControls();

  // Preserve active setter wall highlight when wall bar is rebuilt (FIX-19)
  if (state.settingMode && state.focusedKey) {
    for (const b of document.querySelectorAll('#setter-wall-bar button')) {
      b.setAttribute('aria-pressed', String(b.dataset.wall === state.focusedKey));
    }
  }

  // Refresh active wall filter banner text if open
  if (state.wallFilter && state.wallFilter !== 'overview') {
    const wfEl = document.getElementById('wall-filter-text');
    if (wfEl) wfEl.textContent = t('browse.filteredTo', { wall: getWallLabel(state.wallFilter) });
  }

  // Re-render all visible UI surfaces cleanly
  if (state.routes.length > 0) {
    renderRouteLists();
    renderAccountUI();
  }
  if (state.appMode === 'climb') renderClimbView();
  if (state.appMode === 'create') {
    const stTitle = document.getElementById('setter-top-title');
    if (stTitle) stTitle.textContent = state.editingRouteId ? t('hud.editClimb') : t('hud.newClimb');
    renderSetterTools(true);
    updateSetterCounts();
  }
  if (state.viewMode === 'flat' && state.data) renderFlatStrip();
  if (state.lookupHoldId) renderHoldLookupCallout();
  if (state.warmupQueue.length) updateWarmupBanner();
  if (document.getElementById('gym-qr-modal')?.open) renderGymQrModal();
  if (document.getElementById('qr-modal')?.open && state.shareRouteObj && !state.shareProfileMode) {
    openRouteShareModal(state.shareRouteObj, { postPublish: state.qrPostPublish, skipOpen: true });
  }
  if (document.getElementById('ascents-modal')?.open && state.ascentsModalRouteId) {
    const ar = state.routes.find((x) => x.id === state.ascentsModalRouteId);
    if (ar) openAscentsModal(ar, { force: false });
  }
  if (document.getElementById('climber-modal')?.open && state.climberProfileUid) {
    openClimberModal(state.climberProfileUid, {}, { fromRouteId: state.climberReturnToRouteId });
  }
  if (document.getElementById('pulse-modal')?.open) renderPulseModalBody(false);
  if (document.getElementById('warmup-modal')?.open) renderWarmupModalBody();
  if (document.getElementById('admin-modal')?.open) renderAdminModalBody();

  // Force off-screen wall pills to pick up new language
  const edgeLayer = document.getElementById('edge-indicators-layer');
  if (edgeLayer) edgeLayer.dataset.edgeKey = '';
  updateSpatialPins();

  requestAnimationFrame(() => {
    syncAllLiquidThumbs(true);
    syncSettingsSegmentedThumbs(true);
  });

  if (announceSwitch) {
    showToast(t('toast.langSwitched'), 1800, { allowOverModal: true });
  }
}

function getCurrentIdentity() {
  if (state.cloudUser) {
    const cleanName = (state.cloudUser.displayName || '').trim() || t('profile.climberFallback');
    const usePhoto = typeof state.cloudUser.useGooglePhoto === 'boolean'
      ? state.cloudUser.useGooglePhoto
      : state.guestProfile.useGooglePhoto !== false;
    return {
      uid: state.cloudUser.uid,
      name: cleanName,
      googleName: state.cloudUser.googleName || cleanName,
      photo: usePhoto ? (state.cloudUser.photoURL || '') : '',
      rawGooglePhoto: state.cloudUser.photoURL || '',
      avatarColor: state.cloudUser.avatarColor || state.guestProfile.avatarColor || '#C84D26',
      avatarIcon: state.cloudUser.avatarIcon || state.guestProfile.avatarIcon || 'initials',
      useGooglePhoto: usePhoto,
      heightCm: state.cloudUser.heightCm ?? state.guestProfile.heightCm ?? null,
      isLinked: true,
      isCloud: true,
      isAnonymous: false,
      isAdmin: Boolean(state.cloudUser.isAdmin),
      hasCustomName: true,
    };
  }
  const rawName = (state.guestProfile.name || '').trim();
  const hasCustomName = Boolean(rawName && rawName.toLowerCase() !== 'guest');
  const anonUid = state.authSession?.isAnonymous ? state.authSession.uid : null;
  return {
    uid: anonUid || state.guestProfile.uid || 'guest_local',
    name: hasCustomName ? rawName : t('profile.climberFallback'),
    googleName: '',
    photo: '',
    rawGooglePhoto: '',
    avatarColor: state.guestProfile.avatarColor || '#C84D26',
    avatarIcon: state.guestProfile.avatarIcon || 'initials',
    useGooglePhoto: false,
    heightCm: state.guestProfile.heightCm ?? null,
    isLinked: false,
    isCloud: Boolean(anonUid),
    isAnonymous: Boolean(anonUid),
    isAdmin: false,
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
    } else {
      state.themePref = 'dark';
    }
  } catch (_) {}

  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (p && typeof p === 'object') {
      if (p.gradeScale === 'jp' || p.gradeScale === 'jp_v') state.prefs.gradeScale = p.gradeScale;
      if (typeof p.spotlight === 'boolean') state.prefs.spotlight = p.spotlight;
      if (typeof p.browseOutlines === 'boolean') state.prefs.browseOutlines = p.browseOutlines;
      if (typeof p.startWall === 'string') state.prefs.startWall = p.startWall;
      if (typeof p.haptics === 'boolean') state.prefs.haptics = p.haptics;
    }
  } catch (_) {}
  state.spotlight = state.prefs.spotlight;

  try {
    const g = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
    if (g && typeof g === 'object') {
      if (g.name && String(g.name).trim().toLowerCase() !== 'guest') {
        state.guestProfile.name = String(g.name).slice(0, 32);
      }
      if (g.uid) state.guestProfile.uid = String(g.uid);
      if (g.avatarColor) state.guestProfile.avatarColor = sanitizeHexColor(g.avatarColor) || '#C84D26';
      if (g.avatarIcon) state.guestProfile.avatarIcon = String(g.avatarIcon).slice(0, 24);
      if (typeof g.useGooglePhoto === 'boolean') state.guestProfile.useGooglePhoto = g.useGooglePhoto;
      if (g.heightCm != null) state.guestProfile.heightCm = sanitizeHeightCm(g.heightCm);
      if (Array.isArray(g.projects)) state.projects = [...new Set(g.projects.filter((x) => typeof x === 'string'))].slice(0, 50);
      if (Array.isArray(g.crewUids)) state.crewUids = [...new Set(g.crewUids.filter((x) => typeof x === 'string'))].slice(0, 15);
    }
  } catch (_) {}
  if (!state.guestProfile.uid) {
    state.guestProfile.uid = 'guest_' + Math.random().toString(36).slice(2, 10);
    saveGuestProfile();
  }
  try {
    const a = JSON.parse(localStorage.getItem(ASCENTS_KEY) || 'null');
    if (a && typeof a === 'object') {
      if (a.items && typeof a.items === 'object') {
        state.ascents = a.items;
        state.ascentsSyncMeta = {
          uid: String(a.uid || ''),
          lastSyncAtMs: Number(a.lastSyncAtMs || 0),
        };
      } else {
        // Seamless v6 flat map migration
        state.ascents = a;
        state.ascentsSyncMeta = { uid: '', lastSyncAtMs: 0 };
      }
    }
  } catch (_) {}
}

function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(state.prefs)); } catch (_) {}
}

function saveLocalRoutes() {
  try {
    const localOnly = state.routes.filter((r) => r.source === 'local');
    localStorage.setItem(ROUTES_KEY, JSON.stringify(localOnly));
  } catch (_) {}
}

function saveLocalAscents() {
  try {
    localStorage.setItem(ASCENTS_KEY, JSON.stringify({
      uid: state.ascentsSyncMeta.uid || '',
      lastSyncAtMs: Number(state.ascentsSyncMeta.lastSyncAtMs || 0),
      items: state.ascents,
    }));
  } catch (_) {}
}

function saveGuestProfile() {
  try {
    localStorage.setItem(GUEST_KEY, JSON.stringify({
      ...state.guestProfile,
      projects: state.projects,
      crewUids: state.crewUids,
    }));
  } catch (_) {}
}

function saveSetterDraftToSession() {
  try {
    if (!state.settingMode || state.editingRouteId) return;
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify({
      selected: state.selected,
      gradeIdx: state.draftGradeIdx,
      category: state.draftCategory,
      tapeColor: state.draftTapeColor,
    }));
  } catch (_) {}
}

function clearSetterDraftFromSession() {
  try { sessionStorage.removeItem(DRAFT_KEY); } catch (_) {}
}

// ============================================================================
// ACCESSIBLE DESTRUCTIVE CONFIRMATION MODAL (<dialog> with smooth close!)
// ============================================================================
function confirmAction({ title, desc, okLabel = t('confirm.defaultOk'), cancelLabel = t('confirm.defaultCancel') }) {
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm-modal');
    const form = document.getElementById('confirm-form');
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-desc').textContent = desc;
    document.getElementById('confirm-cancel-btn').textContent = cancelLabel;
    document.getElementById('confirm-ok-btn').textContent = okLabel;
    dlg.returnValue = '';

    const onSubmit = (e) => {
      e.preventDefault();
      const val = e.submitter?.value || 'cancel';
      closeModalAnimated(dlg, val);
    };
    form.addEventListener('submit', onSubmit);

    const onClose = () => {
      form.removeEventListener('submit', onSubmit);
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
  const backMat = new THREE.MeshBasicMaterial({ color: 0xD2CDC4, side: THREE.FrontSide });
  const capMat = new THREE.MeshBasicMaterial({ color: 0xE2DDD5, side: THREE.FrontSide });
  const sideMat = new THREE.MeshBasicMaterial({ color: 0xDAD5CD, side: THREE.FrontSide });
  const panelBackMat = new THREE.MeshBasicMaterial({
    color: 0xDAD5CD,
    side: THREE.BackSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
  const plinthMat = new THREE.MeshBasicMaterial({ color: 0x3A3631, side: THREE.FrontSide });
  const seamMat = new THREE.LineBasicMaterial({ color: 0x6B6256, transparent: true, opacity: 0.24 });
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
  if (shellMaterials.backMat)      shellMaterials.backMat.color.setHex(dark ? 0x211F1C : 0xD2CDC4);
  if (shellMaterials.capMat)       shellMaterials.capMat.color.setHex(dark ? 0x2B2824 : 0xE2DDD5);
  if (shellMaterials.sideMat)      shellMaterials.sideMat.color.setHex(dark ? 0x262420 : 0xDAD5CD);
  if (shellMaterials.panelBackMat) shellMaterials.panelBackMat.color.setHex(dark ? 0x262420 : 0xDAD5CD);
  if (shellMaterials.plinthMat)    shellMaterials.plinthMat.color.setHex(dark ? 0x141311 : 0x3A3631);
  if (shellMaterials.seamMat) {
    shellMaterials.seamMat.color.setHex(dark ? 0xEAE4DA : 0x6B6256);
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

function rebuildHoldUsageMap() {
  const m = new Map();
  for (const r of state.routes) {
    if (!r.holds) continue;
    for (const hid of Object.keys(r.holds)) {
      m.set(hid, (m.get(hid) || 0) + 1);
    }
  }
  state.holdUsageMap = m;
}

function dismissHoldLookup() {
  if (!state.lookupHoldId) return;
  const prevPid = state.lookupPanelId;
  state.lookupHoldId = null;
  state.lookupPanelId = null;
  setVisible(document.getElementById('hold-lookup-pill'), false);
  if (prevPid) redrawPanelCanvas(prevPid);
}

function renderHoldLookupCallout() {
  const pill = document.getElementById('hold-lookup-pill');
  const titleEl = document.getElementById('hold-lookup-title');
  const chipsEl = document.getElementById('hold-lookup-chips');
  if (!pill || !titleEl || !chipsEl || !state.lookupHoldId) return;

  const hid = state.lookupHoldId;
  const matches = state.routes.filter((r) => r.holds && Boolean(r.holds[hid]));
  sortRoutes(matches);

  titleEl.textContent = matches.length > 0
    ? t('holdSearch.matches', { n: matches.length })
    : t('holdSearch.empty');

  chipsEl.innerHTML = '';
  for (const r of matches.slice(0, 14)) {
    const g = getGradeInfo(r.gradeIndex);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hold-match-chip liquid-press';
    btn.innerHTML = `<span class="grade-swatch is-sm ${g.cls}">${formatGradeHtml(g, true)}</span><span class="hold-match-chip-name">${escapeHtml(r.name)}</span>`;
    btn.addEventListener('click', () => {
      dismissHoldLookup();
      enterClimbMode(r, { fly: true });
    });
    chipsEl.appendChild(btn);
  }

  const setBtn = document.createElement('button');
  setBtn.type = 'button';
  setBtn.className = 'hold-match-chip is-set-action liquid-press';
  setBtn.textContent = `+ ${t('holdSearch.setWithHold')}`;
  setBtn.addEventListener('click', () => {
    const targetHid = state.lookupHoldId;
    const targetPid = state.lookupPanelId;
    dismissHoldLookup();
    enterSetterMode(null);
    if (targetHid) {
      state.selected = { [targetHid]: 'start' };
      const focusKey = (targetPid === 'wall_D_lower' || targetPid === 'wall_D_upper') ? 'wall_D' : (targetPid || 'wall_D');
      flyCameraTo(focusKey);
      if (targetPid) redrawPanelCanvas(targetPid);
      rebuildSpatialPinElements();
      updateSetterCounts();
      saveSetterDraftToSession();
    }
  });
  chipsEl.appendChild(setBtn);
  setVisible(pill, true);
}

function openHoldLookup(hold) {
  if (!hold || !hold.id) return;
  const prevPid = state.lookupPanelId;
  const pid = hold.panel || hold.id.replace(/_\d+$/, '');
  if (state.lookupHoldId === hold.id) {
    dismissHoldLookup();
    return;
  }
  state.lookupHoldId = hold.id;
  state.lookupPanelId = pid;
  if (prevPid && prevPid !== pid) redrawPanelCanvas(prevPid);
  redrawPanelCanvas(pid);
  fireHoldShockwave(hold.id, '#E56C44', false);
  haptic(8);
  renderHoldLookupCallout();
}

function redrawPanelCanvas(pid) {
  const rt = panelRuntime[pid];
  if (!rt || (!rt.brightCanvas && !rt.img)) return;
  const { canvas, ctx, img, brightCanvas, dimCanvas, holds, tex } = rt;
  const W = canvas.width;
  const H = canvas.height;

  ctx.clearRect(0, 0, W, H);

  // NEVER dim unselected holds while in Setter Mode!
  const selectedIds = Object.keys(state.selected);
  const useSpot = state.spotlight && !state.settingMode && selectedIds.length > 0;

  // Blit pre-baked bright/dim canvases with ZERO runtime ctx.filter
  const baseSrc = useSpot ? (dimCanvas || brightCanvas || img) : (brightCanvas || img);
  ctx.drawImage(baseSrc, 0, 0, W, H);

  const showHeatmap = state.settingMode && state.setterHeatmap && holds.length > 0;
  const showOutlines = (state.settingMode || (state.prefs.browseOutlines && !useSpot)) && holds.length > 0;
  if (showOutlines || showHeatmap) {
    ctx.save();
    for (const h of holds) {
      if (state.selected[h.id]) continue;
      const pts = h.polygon_norm;
      if (!pts || pts.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
      ctx.closePath();

      if (showHeatmap) {
        const cnt = state.holdUsageMap.get(h.id) || 0;
        if (cnt === 0) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        } else if (cnt <= 2) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
        } else {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.30)';
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
        }
        ctx.fill();
        ctx.lineWidth = Math.max(2.0, W * 0.0018);
        ctx.stroke();
      } else {
        const alphaScale = state.settingMode ? 1 : 0.52;
        ctx.strokeStyle = h.kind === 'volume'
          ? `rgba(255, 224, 150, ${(0.55 * alphaScale).toFixed(2)})`
          : `rgba(255, 255, 255, ${(0.34 * alphaScale).toFixed(2)})`;
        ctx.lineWidth = h.kind === 'volume' ? Math.max(2.6, W * 0.0022) : Math.max(1.6, W * 0.0012);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Highlight Reverse Hold Lookup selection (IDEA-1)
  if (state.lookupHoldId && state.lookupPanelId === pid && !state.settingMode && state.appMode !== 'climb') {
    const lh = holds.find((x) => x.id === state.lookupHoldId);
    if (lh && lh.polygon_norm?.length >= 3) {
      const pts = lh.polygon_norm;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
      ctx.closePath();
      ctx.fillStyle = 'rgba(229, 108, 68, 0.24)';
      ctx.fill();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(17, 17, 16, 0.92)';
      ctx.lineWidth = Math.max(8, W * 0.009);
      ctx.stroke();
      ctx.strokeStyle = '#E56C44';
      ctx.lineWidth = Math.max(4.2, W * 0.0046);
      ctx.stroke();
      ctx.restore();
    }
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
      ctx.drawImage(brightCanvas || img, 0, 0, W, H);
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
  const W = stageW;
  const H = stageH;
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
    const wallLbl = getWallLabel(offLeftWall);
    b.textContent = `← ${wallLbl}`;
    b.setAttribute('aria-label', wallLbl);
    b.addEventListener('click', () => flyCameraTo(offLeftWall));
    edgeLayer.appendChild(b);
  }
  if (offRightWall && offRightWall !== offLeftWall) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'edge-pill is-right';
    const wallLbl = getWallLabel(offRightWall);
    b.textContent = `${wallLbl} →`;
    b.setAttribute('aria-label', wallLbl);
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

function cancelRouteReveal() {
  clearTimeout(activeRevealDelayTimer);
  activeRevealDelayTimer = null;
  for (const t of revealTimers) clearTimeout(t);
  revealTimers = [];
}

function startRouteReveal(holdsMap) {
  cancelRouteReveal();

  const entries = Object.entries(holdsMap || {});
  // In 2D Flat Mode, re-render the unfolded SVG strip immediately so stepping climbs ALWAYS updates holds! (FIX-6)
  if (state.viewMode === 'flat' || entries.length <= 2 || prefersReducedMotion()) {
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
  const W = stageW || window.innerWidth;
  const H = stageH || window.innerHeight;
  const topPad = state.appMode === 'create' ? 106 : 56;

  let bottomPad = 24;
  if (isDesktopLayout()) {
    bottomPad = state.appMode === 'create' ? 150 : (state.appMode === 'browse' || state.appMode === 'spatial') ? 68 : 24;
  } else {
    if (liveDragSheetOffsetPx !== null) {
      const sheetMaxH = Math.max(260, H - 68);
      const visSheetH = Math.max(112, sheetMaxH - liveDragSheetOffsetPx);
      bottomPad = Math.max(112, Math.min(H - topPad - 130, visSheetH + 6));
    } else if (state.appMode === 'spatial') {
      const dock = document.getElementById('spatial-dock-wrap');
      const dockH = dock ? dock.offsetHeight : 112;
      bottomPad = Math.max(112, dockH + 8);
    } else if (state.appMode === 'browse') {
      const visSheetH = getBrowseSheetTargetHeightPx();
      bottomPad = Math.max(120, Math.min(H - topPad - 130, visSheetH + 6));
    } else if (state.appMode === 'climb') {
      const dock = document.getElementById('mobile-climb-dock');
      const measuredH = dock ? dock.offsetHeight : 0;
      const lbBar = document.getElementById('mobile-leaderboard-bar');
      const lbExtra = (lbBar && !lbBar.hidden) ? 38 : 0;
      const betaDrawer = document.getElementById('mobile-beta-drawer');
      const betaInner = document.getElementById('mobile-beta-inner');
      const extraBeta = (betaDrawer?.dataset.open === 'true' && betaInner) ? betaInner.scrollHeight : 0;
      bottomPad = Math.max(measuredH + 6, 136 + lbExtra + extraBeta);
    } else if (state.appMode === 'create') {
      const dock = document.getElementById('setter-dock-wrap');
      const dockH = dock ? dock.offsetHeight : 156;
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

  const focusKey = (route.focus && route.focus !== 'overview' && VALID_FOCUS_KEYS.has(route.focus))
    ? route.focus
    : detectPrimaryWallFromHolds(route.holds);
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
  setVisible(btn, inNavMode && (state.userOrbited || state.focusedKey !== 'overview'));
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

  // Graceful WebGL context loss & restoration (FIX-3 — prevents permanent blank screen on iOS/Android!)
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    camTween = null;
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    for (const pid of Object.keys(panelRuntime)) {
      const rt = panelRuntime[pid];
      if (rt?.tex) rt.tex.needsUpdate = true;
    }
    syncThreeTheme();
    redrawAllPanels();
    showToast(t('toast.webglRestored'), 2000);
  }, false);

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
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size > 1) {
      gestureWasMulti = true;
      downInfo = null;
      if (!state.userOrbited) {
        state.userOrbited = true;
        syncFitButton();
      }
      spatialDock?.classList.add('is-orbiting');
      return;
    }
    gestureWasMulti = false;
    downInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType };
  });

  renderer.domElement.addEventListener('wheel', () => {
    camTween = null;
    if (!state.userOrbited) {
      state.userOrbited = true;
      syncFitButton();
    }
  }, { passive: true });

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!downInfo || downInfo.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y) > 8) {
      if (!state.userOrbited) {
        state.userOrbited = true;
        syncFitButton();
      }
      if (state.lookupHoldId) dismissHoldLookup();
      spatialDock?.classList.add('is-orbiting');
    }
  });

  // Track pointer release globally so lifting finger #2 outside the canvas NEVER leaks activePointers! (FIX-3)
  const releasePointer = (pointerId) => {
    activePointers.delete(pointerId);
    if (activePointers.size === 0) {
      gestureWasMulti = false;
      spatialDock?.classList.remove('is-orbiting');
    }
  };
  window.addEventListener('pointerup', (e) => {
    if (e.target !== renderer.domElement) {
      releasePointer(e.pointerId);
      if (downInfo && downInfo.id === e.pointerId) downInfo = null;
    }
  });
  window.addEventListener('pointercancel', (e) => {
    releasePointer(e.pointerId);
    if (downInfo && downInfo.id === e.pointerId) downInfo = null;
  });
  renderer.domElement.addEventListener('lostpointercapture', (e) => {
    releasePointer(e.pointerId);
    if (downInfo && downInfo.id === e.pointerId) downInfo = null;
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    const wasMulti = gestureWasMulti;
    releasePointer(e.pointerId);
    if (wasMulti) return;
    if (!downInfo || downInfo.id !== e.pointerId) return;
    const dt = performance.now() - downInfo.t;
    const dist = Math.hypot(e.clientX - downInfo.x, e.clientY - downInfo.y);
    // Align touch tap & orbit thresholds (<=8px touch, <=6px mouse) to prevent wobble-painting holds (FIX-10)
    const maxMove = downInfo.type === 'touch' ? 8 : 6;
    const pType = downInfo.type;
    downInfo = null;
    if (dist > maxMove || dt > 380) return;

    // On Mobile Browse (expanded Route Tray), tapping the unobstructed 3D wall peek collapses cleanly back to Spatial!
    if (!isDesktopLayout() && state.appMode === 'browse') {
      enterSpatialMode({ flyToCurrentWall: false });
      return;
    }

    const hits = raycastAt(e.clientX, e.clientY);
    if (!hits.length || !hits[0].uv) {
      if (state.lookupHoldId) dismissHoldLookup();
      return;
    }

    const now = performance.now();
    if (!state.settingMode && now - lastTap.time < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 32) {
      lastTap = { time: 0, x: 0, y: 0 };
      if (state.lookupHoldId) dismissHoldLookup();
      flyToPoint(hits[0]);
      haptic(10);
      return;
    }
    lastTap = { time: now, x: e.clientX, y: e.clientY };

    const pid = hits[0].object.userData.panelId;
    const hold = findHoldAtNorm(pid, hits[0].uv.x, 1.0 - hits[0].uv.y, pType);
    if (state.settingMode) {
      if (hold) applyHoldTap(hold);
    } else if (state.appMode === 'spatial' || state.appMode === 'browse') {
      // Signature IDEA-1: Tap any hold in 3D to find climbs using it!
      if (hold) openHoldLookup({ ...hold, panel: pid });
      else if (state.lookupHoldId) dismissHoldLookup();
    }
  });

  renderer.domElement.addEventListener('pointercancel', (e) => {
    releasePointer(e.pointerId);
    downInfo = null;
  });

  stageW = host.clientWidth || window.innerWidth;
  stageH = host.clientHeight || window.innerHeight;

  const ro = new ResizeObserver(() => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    stageW = w;
    stageH = h;
    renderer.setSize(w, h);
    updateCameraTargetOffset(true);
    updateSpatialPins();
    syncAllLiquidThumbs(true);
  });
  ro.observe(host);

  function tick(now) {
    requestAnimationFrame(tick);
    // Pause WebGL rendering while 2D unfolded strip is active or tab is hidden (saves phone battery! FIX-6)
    if (state.viewMode === 'flat' || document.hidden) {
      lastTickNow = now;
      return;
    }

    const dtSec = lastTickNow ? Math.min(0.05, Math.max(0.004, (now - lastTickNow) / 1000)) : 0.016;
    lastTickNow = now;

    if (Math.abs(targetOffsetY - currentOffsetY) > 0.35) {
      const alpha = 1 - Math.exp(-dtSec * 14);
      currentOffsetY += (targetOffsetY - currentOffsetY) * alpha;
      applyCameraOffsetNow(stageW, stageH, currentOffsetY);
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

/**
 * Pre-bake bright & dim wall canvases ONCE per panel with mobile-safe max dimension (1360px)
 * cutting iOS Safari canvas + WebGL texture RAM by >55% while staying razor-sharp! (FIX-3)
 */
function bakeWallVariants(img) {
  const maxDim = isCoarsePointer() ? 1280 : 1536;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const W = Math.max(64, Math.round((img.naturalWidth || 1024) * scale));
  const H = Math.max(64, Math.round((img.naturalHeight || 1024) * scale));

  const brightCanvas = document.createElement('canvas');
  brightCanvas.width = W;
  brightCanvas.height = H;
  const bCtx = brightCanvas.getContext('2d');
  if ('filter' in bCtx) bCtx.filter = 'brightness(1.09) contrast(1.03)';
  bCtx.drawImage(img, 0, 0, W, H);

  const dimCanvas = document.createElement('canvas');
  dimCanvas.width = W;
  dimCanvas.height = H;
  const dCtx = dimCanvas.getContext('2d');
  if ('filter' in dCtx) {
    dCtx.filter = 'saturate(0.32) brightness(0.68)';
    dCtx.drawImage(img, 0, 0, W, H);
  } else {
    dCtx.drawImage(img, 0, 0, W, H);
    dCtx.fillStyle = 'rgba(17, 17, 16, 0.38)';
    dCtx.fillRect(0, 0, W, H);
  }
  return { brightCanvas, dimCanvas, width: W, height: H };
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

    let backMesh = null;
    if (pid !== 'campus') {
      backMesh = new THREE.Mesh(geoms[pid], shellMaterials.panelBackMat);
      backMesh.userData.isBacking = true;
      scene.add(backMesh);
      backingMeshes.push(backMesh);
    }

    panelRuntime[pid] = {
      img: null, brightCanvas: null, dimCanvas: null, canvas: null, ctx: null, tex: null,
      mesh, backMesh, geom: geoms[pid], holds: pmeta.holds || [], meta: pmeta,
    };
  }

  const pill = document.getElementById('stream-pill');
  const statusEl = document.getElementById('stream-status');
  setVisible(pill, true);
  let loaded = 0;

  return Promise.all(
    entries.map(async ([pid, pmeta]) => {
      try {
        const img = await loadImage('./' + pmeta.texture + '?' + ASSET_VER);
        const { brightCanvas, dimCanvas, width, height } = bakeWallVariants(img);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.generateMipmaps = true;

        const rt = panelRuntime[pid];
        // Release raw decoded Image reference so GC reclaims ~100MB bitmap RAM on mobile (FIX-3)
        rt.img = null;
        rt.brightCanvas = brightCanvas;
        rt.dimCanvas = dimCanvas;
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
        if (statusEl) statusEl.textContent = t('stream.progress', { loaded, total: entries.length });
        if (loaded >= entries.length) setVisible(pill, false);
      }
    })
  );
}

// ============================================================================
// UNFOLDED 2D WALL STRIP (Unified Pin Labels + Safe Top Scroll!)
// ============================================================================
function scrollToFlatWall(presetKey, { instant = false } = {}) {
  const host = document.getElementById('flat-host');
  const normKey = (presetKey === 'wall_D_lower' || presetKey === 'wall_D_upper') ? 'wall_D' : presetKey;
  const targetId = normKey === 'wall_D' ? 'col_wall_D' : `col_${normKey}`;
  const el = document.getElementById(targetId);
  if (!host || !el) return;
  const doScroll = () => {
    const left = Math.max(0, el.offsetLeft - Math.max(0, (host.clientWidth - el.offsetWidth) / 2));
    host.scrollTo({ left, top: 0, behavior: instant ? 'auto' : 'smooth' });
  };
  requestAnimationFrame(() => requestAnimationFrame(doScroll));
}

const CHEEK_PANEL_IDS = new Set(['wall_C_left', 'wall_D_left', 'wall_D_right']);

function createFlatSvgCard(pid, targetHeightPx) {
  const rt = panelRuntime[pid];
  const pmeta = rt.meta;
  const W = pmeta.width;
  const H = pmeta.height;
  const displayW = Math.round((W / H) * targetHeightPx);
  const ns = 'http://www.w3.org/2000/svg';
  const isCheek = CHEEK_PANEL_IDS.has(pid) && Array.isArray(pmeta.valid_poly_norm) && pmeta.valid_poly_norm.length >= 3;

  const card = document.createElement('div');
  card.className = isCheek ? 'flat-panel-card is-cheek-card' : 'flat-panel-card';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'flat-svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.width = `${displayW}px`;
  svg.style.height = `${targetHeightPx}px`;

  const selectedIds = Object.keys(state.selected);
  const useSpot = state.spotlight && !state.settingMode && selectedIds.length > 0;
  const maskId = `spot_${pid}`;
  const filtId = `dim_${pid}`;
  const clipId = `clip_${pid}`;

  const clipMarkup = isCheek
    ? `<clipPath id="${clipId}"><polygon points="${pmeta.valid_poly_norm.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(' ')}"/></clipPath>`
    : '';

  const defs = document.createElementNS(ns, 'defs');
  defs.innerHTML = `
    ${clipMarkup}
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

  const imgGroup = document.createElementNS(ns, 'g');
  if (isCheek) imgGroup.setAttribute('clip-path', `url(#${clipId})`);

  const imDim = document.createElementNS(ns, 'image');
  imDim.setAttribute('href', './' + pmeta.texture + '?' + ASSET_VER);
  imDim.setAttribute('width', W); imDim.setAttribute('height', H);
  imDim.setAttribute('filter', `url(#${filtId})`);
  imgGroup.appendChild(imDim);

  const imBright = document.createElementNS(ns, 'image');
  imBright.setAttribute('href', './' + pmeta.texture + '?' + ASSET_VER);
  imBright.setAttribute('width', W); imBright.setAttribute('height', H);
  imBright.setAttribute('mask', `url(#${maskId})`);
  imgGroup.appendChild(imBright);
  svg.appendChild(imgGroup);

  const holdsG = document.createElementNS(ns, 'g');
  const tagsG = document.createElementNS(ns, 'g');
  const showHeat = state.settingMode && state.setterHeatmap;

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
    } else if (showHeat) {
      const cnt = state.holdUsageMap.get(h.id) || 0;
      const col = cnt === 0 ? '#38BDF8' : (cnt <= 2 ? '#FACC15' : '#EF4444');
      poly.setAttribute('fill', col);
      poly.setAttribute('fill-opacity', '0.24');
      poly.setAttribute('stroke', col);
      poly.setAttribute('stroke-width', '2.2');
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
      if (state.settingMode) applyHoldTap({ ...h, panel: pid });
      else if (state.appMode === 'spatial' || state.appMode === 'browse') openHoldLookup({ ...h, panel: pid });
    });
    holdsG.appendChild(poly);

    // Crisp colored pill badges in 2D matching 3D pins! (FIX-6)
    if (roleInfo && roleInfo.pin) {
      const cx = h.centroid[0] * W;
      const cy = h.centroid[1] * H;
      const fs = Math.max(18, Math.round(W * 0.020));
      const padX = Math.round(fs * 0.65);
      const pw = Math.round(roleInfo.pin.length * fs * 0.68 + padX * 2);
      const ph = Math.round(fs * 1.65);
      const pillRect = document.createElementNS(ns, 'rect');
      pillRect.setAttribute('x', (cx - pw / 2).toFixed(1));
      pillRect.setAttribute('y', (cy - ph / 2).toFixed(1));
      pillRect.setAttribute('width', String(pw));
      pillRect.setAttribute('height', String(ph));
      pillRect.setAttribute('rx', String(Math.round(ph / 2)));
      pillRect.setAttribute('fill', roleInfo.color);
      pillRect.setAttribute('stroke', 'rgba(255,255,255,0.92)');
      pillRect.setAttribute('stroke-width', '3');
      pillRect.setAttribute('pointer-events', 'none');
      tagsG.appendChild(pillRect);

      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', cx.toFixed(1));
      txt.setAttribute('y', (cy + 1).toFixed(1));
      txt.setAttribute('fill', '#FFFFFF');
      txt.setAttribute('font-size', fs);
      txt.setAttribute('font-weight', '700');
      txt.setAttribute('text-anchor', 'middle');
      txt.setAttribute('dominant-baseline', 'central');
      txt.setAttribute('pointer-events', 'none');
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
    { id: 'col_wall_A',       label: getWallLabel('wall_A'),       panels: [['wall_A', wallH]] },
    { id: 'col_wall_B',       label: getWallLabel('wall_B'),       panels: [['wall_B', wallH]] },
    { id: 'col_wall_C_left',  label: getWallLabel('wall_C_left'),  panels: [['wall_C_left', wallH]] },
    { id: 'col_wall_C',       label: getWallLabel('wall_C'),       panels: [['wall_C', wallH]] },
    { id: 'col_wall_D_left',  label: getWallLabel('wall_D_left'),  panels: [['wall_D_left', wallH]] },
    { id: 'col_wall_D',       label: getWallLabel('wall_D'),       panels: [['wall_D_upper', Math.round(wallH * 0.37)], ['wall_D_lower', Math.round(wallH * 0.61)]] },
    { id: 'col_wall_D_right', label: getWallLabel('wall_D_right'), panels: [['wall_D_right', wallH]] },
    { id: 'col_wall_E',       label: getWallLabel('wall_E'),       panels: [['wall_E', wallH]] },
    { id: 'col_wall_F',       label: getWallLabel('wall_F'),       panels: [['wall_F', wallH]] },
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
      e.preventDefault();
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const next = Math.max(0.65, Math.min(2.6, startZoom * (d / startDist)));
      if (Math.abs(next - state.flatZoom) > 0.08) {
        state.flatZoom = next;
        renderFlatStrip();
      }
    }
  }, { passive: false });
}

// ============================================================================
// 4-STATE CONSOLIDATED MODE MACHINE: SPATIAL | BROWSE | CLIMB | CREATE
// ============================================================================
function closeClimbMorePopover() {
  closePopoverAnimated(document.getElementById('climb-more-popover'));
}

function setAppMode(mode) {
  const resolved = (mode === 'spatial' && isDesktopLayout()) ? 'browse' : mode;
  state.appMode = resolved;
  state.settingMode = resolved === 'create';
  document.body.dataset.mode = resolved;

  closeClimbMorePopover();
  closePopoverAnimated(document.getElementById('catalog-explore-popover'));

  const isNavMode = resolved === 'spatial' || resolved === 'browse';
  if (!isNavMode && state.lookupHoldId) dismissHoldLookup();
  updateWarmupBanner();
  const desk = isDesktopLayout();

  // Persistent animated chrome: toggle .inert cleanly (ZERO display:none snapping or pointer leaks!)
  document.getElementById('top-bar-browse').inert = !isNavMode;
  document.getElementById('top-bar-climb').inert = resolved !== 'climb';
  document.getElementById('top-bar-create').inert = resolved !== 'create';
  document.getElementById('setter-wall-wrap').inert = resolved !== 'create';

  document.getElementById('spatial-dock-wrap').inert = desk
    ? (resolved === 'climb' || resolved === 'create')
    : (resolved !== 'spatial');
  document.getElementById('mobile-climb-dock').inert = resolved !== 'climb' || desk;
  document.getElementById('setter-dock-wrap').inert = resolved !== 'create';
  document.getElementById('panel-shell').inert = !desk && resolved !== 'browse';

  const showDeskInspector = resolved === 'climb' && desk;
  const browsePane = document.getElementById('panel-browse');
  const inspPane = document.getElementById('panel-inspector');
  if (browsePane) {
    browsePane.dataset.active = String(!showDeskInspector);
    browsePane.inert = showDeskInspector;
  }
  if (inspPane) {
    inspPane.dataset.active = String(showDeskInspector);
    inspPane.inert = !showDeskInspector;
  }

  if (isNavMode && state.viewMode === 'flat') {
    setViewMode('3d');
  }
  if (resolved !== 'create') {
    setVisible(document.getElementById('setter-hint-pill'), false);
  }

  syncFitButton();
  requestAnimationFrame(() => {
    updateCameraTargetOffset(false);
    updateSpatialPins();
    syncAllLiquidThumbs(true);
  });
}

function clearClimbUrlQuery() {
  try {
    const u = new URL(window.location.href);
    let changed = false;
    if (u.searchParams.has('c')) { u.searchParams.delete('c'); changed = true; }
    if (u.searchParams.has('route')) { u.searchParams.delete('route'); changed = true; }
    if (u.hash && u.hash.startsWith('#r=')) { u.hash = ''; changed = true; }
    if (changed) window.history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? `?${u.searchParams.toString()}` : '') + u.hash);
  } catch (_) {}
}

function enterSpatialMode({ flyToCurrentWall = false, refreshList = false } = {}) {
  cancelRouteReveal();
  clearClimbUrlQuery();
  const hadHolds = Object.keys(state.selected).length > 0;
  const wasSetting = state.settingMode;
  liveDragSheetOffsetPx = null;
  state.activeRouteId = null;
  state.selected = {};
  state.visibleMask = null;
  setAppMode(isDesktopLayout() ? 'browse' : 'spatial');
  if (hadHolds || wasSetting) redrawAllPanels();
  else rebuildSpatialPinElements();
  if (refreshList) renderRouteLists();
  if (flyToCurrentWall) {
    requestAnimationFrame(() => flyCameraTo(state.wallFilter || 'overview'));
  }
}

function enterBrowseMode({ flyToCurrentWall = true, refreshList = false } = {}) {
  cancelRouteReveal();
  clearClimbUrlQuery();
  const hadHolds = Object.keys(state.selected).length > 0;
  const wasSetting = state.settingMode;
  liveDragSheetOffsetPx = null;
  state.activeRouteId = null;
  state.selected = {};
  state.visibleMask = null;
  setAppMode('browse');
  if (!isDesktopLayout()) setSheetDetent('browse');
  if (hadHolds || wasSetting) redrawAllPanels();
  else rebuildSpatialPinElements();
  if (refreshList) renderRouteLists();
  if (flyToCurrentWall) {
    requestAnimationFrame(() => flyCameraTo(state.wallFilter || 'overview'));
  }
}

function enterClimbMode(route, { fly = true, slideDir = 0 } = {}) {
  if (!route) return;
  cancelRouteReveal();
  if (state.warmupQueue.length > 0 && !state.warmupQueue.includes(route.id)) {
    exitWarmupLadder();
  }
  liveDragSheetOffsetPx = null;
  state.activeRouteId = route.id;
  state.selected = { ...(route.holds || {}) };

  // Reset mobile Beta drawer cleanly via smooth accordion attribute!
  const betaDrawer = document.getElementById('mobile-beta-drawer');
  const betaToggle = document.getElementById('mobile-beta-toggle');
  setOpenAttr(betaDrawer, false);
  if (betaToggle) betaToggle.setAttribute('aria-expanded', 'false');

  // Suppress ascent liquid flood on programmatic climb entry / stepping!
  const ascRows = [document.getElementById('mobile-ascent-row'), document.getElementById('desk-ascent-row')];
  for (const row of ascRows) {
    if (!row) continue;
    row.classList.add('is-no-anim');
    for (const b of row.querySelectorAll('.ascent-btn')) {
      b.style.setProperty('--tx', '50%');
      b.style.setProperty('--ty', '50%');
    }
  }

  const wasBrowseMobile = !isDesktopLayout() && state.appMode === 'browse';
  setAppMode('climb');
  renderClimbView();

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      for (const row of ascRows) row?.classList.remove('is-no-anim');
    });
  });

  if (slideDir !== 0 && !prefersReducedMotion()) {
    const targetEl = isDesktopLayout()
      ? document.getElementById('desk-inspector-hero')
      : document.querySelector('.climb-dock-head');
    targetEl?.animate(
      [
        { opacity: 0.45, transform: `translate3d(${slideDir > 0 ? 16 : -16}px, 0, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }

  // On mobile browse -> climb, let the sheet dismiss & climb deck land cleanly before hold ripple starts!
  if (wasBrowseMobile && !prefersReducedMotion()) {
    activeRevealDelayTimer = setTimeout(() => {
      activeRevealDelayTimer = null;
      if (state.appMode === 'climb' && state.activeRouteId === route.id) {
        startRouteReveal(route.holds);
      }
    }, 100);
  } else {
    startRouteReveal(route.holds);
  }

  if (fly) {
    requestAnimationFrame(() => {
      updateCameraTargetOffset(false);
      flyCameraToRoute(route);
    });
  }

  // Silently hydrate live /profiles/{uid} for setter & podium (10-min cached, 0 send fanout!)
  if (route.source === 'cloud' && isCloudReady()) {
    const uids = [route.setterUid, ...(route.firstAscents || []).map((f) => f?.uid)].filter(Boolean);
    if (uids.length) {
      hydratePublicProfiles(uids).then((pMap) => {
        if (!pMap || !pMap.size) return;
        for (const [u, prof] of pMap.entries()) state.profileCache.set(u, prof);
        if (state.appMode === 'climb' && state.activeRouteId === route.id) {
          renderClimbView();
        }
      }).catch(() => {});
    }
  }
}

function setViewMode(mode) {
  state.viewMode = mode;
  const isFlat = mode === 'flat';
  document.body.dataset.view = isFlat ? 'flat' : '3d';

  for (const id of ['view-3d-btn', 'setter-3d-btn']) {
    document.getElementById(id)?.setAttribute('aria-pressed', String(!isFlat));
  }
  for (const id of ['view-flat-btn', 'setter-2d-btn']) {
    document.getElementById(id)?.setAttribute('aria-pressed', String(isFlat));
  }
  document.getElementById('gl-host').hidden = isFlat;
  document.getElementById('spatial-pins-layer').hidden = isFlat;
  document.getElementById('edge-indicators-layer').hidden = isFlat;
  setVisible(document.getElementById('flat-host'), isFlat);
  setVisible(document.getElementById('flat-zoom-bar'), isFlat);

  if (isFlat) {
    setVisible(document.getElementById('setter-hint-pill'), false);
    renderFlatStrip();
    const activeR = getActiveRoute();
    const targetWall = (activeR && activeR.focus && activeR.focus !== 'overview')
      ? activeR.focus
      : (activeR ? detectPrimaryWallFromHolds(activeR.holds) : state.focusedKey);
    if (targetWall && targetWall !== 'overview') scrollToFlatWall(targetWall, { instant: true });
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
// 60FPS MOBILE ROUTE TRAY GESTURES (Reflow Checkpoint, Full-Header Drag,
// Scroll-Top Pull-Down Handoff & Live Thumb-Tracking Pull-Up From Dock!)
// ============================================================================
let sheetCleanupTimer = null;

function commitSheetTransition(sheet, { durationMs = null, easing = null } = {}, applyTargetState) {
  clearTimeout(sheetCleanupTimer);
  if (durationMs !== null) sheet.style.setProperty('--sheet-dur', `${durationMs}ms`);
  else sheet.style.removeProperty('--sheet-dur');
  if (easing) sheet.style.setProperty('--sheet-ease', easing);
  else sheet.style.removeProperty('--sheet-ease');
  sheet.style.setProperty('--sheet-delay', '0ms');

  sheet.classList.remove('is-dragging');
  // Mandatory reflow checkpoint so the compositor locks the live pixel offset as the transition start!
  void getComputedStyle(sheet).transform;
  sheet.style.removeProperty('--sheet-y');

  applyTargetState();

  const cleanup = () => {
    sheet.style.removeProperty('--sheet-dur');
    sheet.style.removeProperty('--sheet-ease');
    sheet.style.removeProperty('--sheet-delay');
  };
  sheet.addEventListener('transitionend', (e) => {
    if (e.target === sheet && e.propertyName === 'transform') {
      clearTimeout(sheetCleanupTimer);
      cleanup();
    }
  }, { once: true });
  sheetCleanupTimer = setTimeout(cleanup, (durationMs || 440) + 120);
}

function setSheetDetent(detent) {
  state.sheetDetent = detent === 'full' ? 'full' : 'browse';
  const sheet = document.getElementById('panel-shell');
  sheet.dataset.detent = state.sheetDetent;
  sheet.style.removeProperty('--sheet-y');
  updateCameraTargetOffset(false);
}

function getLiveSheetTranslateY(sheet, fallbackPx) {
  try {
    const m = new DOMMatrixReadOnly(getComputedStyle(sheet).transform);
    if (Number.isFinite(m.m42)) return m.m42;
  } catch (_) {}
  return fallbackPx;
}

function initBottomSheetGestures() {
  const sheet = document.getElementById('panel-shell');
  const grab = document.getElementById('sheet-grab-area');
  const trayChrome = document.getElementById('tray-mobile-chrome');
  const browseHead = document.getElementById('browse-head');
  const browseScroll = document.getElementById('browse-scroll');
  const trayTrigger = document.getElementById('open-tray-btn');

  let activeDrag = null; // { mode: 'header'|'scroll'|'pullup', pointerId, startX, startY, startOff, lastY, lastT, velocity, moved, captureTarget }

  function detentOffsetPx(detent, sheetH) {
    return detent === 'full' ? 0 : sheetH * 0.26;
  }

  function startLiveDrag(mode, e, captureTarget, initialOff) {
    const sheetH = sheet.offsetHeight || 600;
    const liveOff = initialOff !== null ? initialOff : getLiveSheetTranslateY(sheet, detentOffsetPx(state.sheetDetent, sheetH));
    activeDrag = {
      mode,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOff: liveOff,
      curOff: liveOff,
      lastY: e.clientY,
      lastT: performance.now(),
      velocity: 0,
      engaged: mode === 'header' && e.target.closest('#sheet-grab-area') !== null,
      captureTarget,
    };
    if (activeDrag.engaged) {
      sheet.classList.add('is-dragging');
      sheet.style.setProperty('--sheet-y', `${liveOff}px`);
      liveDragSheetOffsetPx = liveOff;
      try { captureTarget?.setPointerCapture(e.pointerId); } catch (_) {}
    }
  }

  function updateLiveDrag(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const dx = e.clientX - activeDrag.startX;
    const dy = e.clientY - activeDrag.startY;

    if (!activeDrag.engaged) {
      if (activeDrag.mode === 'header') {
        if (Math.abs(dy) < 7 && Math.abs(dx) < 7) return;
        if (Math.abs(dx) > Math.abs(dy)) { activeDrag = null; return; } // let horizontal scrub win!
      } else if (activeDrag.mode === 'pullup') {
        if (dy > -8) return;
        if (Math.abs(dx) > Math.abs(dy)) { activeDrag = null; return; }
      } else {
        return;
      }
      activeDrag.engaged = true;
      sheet.classList.add('is-dragging');
      sheet.style.setProperty('--sheet-y', `${activeDrag.startOff}px`);
      liveDragSheetOffsetPx = activeDrag.startOff;
      try { activeDrag.captureTarget?.setPointerCapture(e.pointerId); } catch (_) {}
    }

    const sheetH = sheet.offsetHeight || 600;
    const rawOff = activeDrag.startOff + dy;
    const nextOff = rawOff < 0 ? rawOff * 0.22 : Math.min(sheetH * 1.08, rawOff);
    activeDrag.curOff = nextOff;
    sheet.style.setProperty('--sheet-y', `${nextOff}px`);

    // Zero-layout live camera offset tracking while thumb drags!
    liveDragSheetOffsetPx = Math.max(0, Math.min(sheetH, nextOff));
    updateCameraTargetOffset(false);

    const now = performance.now();
    const dt = Math.max(8, now - activeDrag.lastT);
    const instV = (e.clientY - activeDrag.lastY) / dt; // px/ms (+ = down, - = up)
    activeDrag.velocity = activeDrag.velocity * 0.65 + instV * 0.35;
    activeDrag.lastY = e.clientY;
    activeDrag.lastT = now;
  }

  function finishLiveDrag(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const drag = activeDrag;
    activeDrag = null;
    try {
      if (drag.captureTarget?.hasPointerCapture?.(e.pointerId)) {
        drag.captureTarget.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}

    if (!drag.engaged) {
      // Stationary tap on grab pill toggles browse <-> full detent
      if (drag.mode === 'header' && e.target.closest('#sheet-grab-area')) {
        setSheetDetent(state.sheetDetent === 'browse' ? 'full' : 'browse');
      }
      return;
    }

    // Suppress accidental click on header/trigger buttons after a drag!
    if (drag.captureTarget) drag.captureTarget._suppressClickUntil = performance.now() + 260;

    const sheetH = sheet.offsetHeight || 600;
    const staleMs = performance.now() - drag.lastT;
    const vel = staleMs > 100 ? 0 : drag.velocity;
    const dy = e.clientY - drag.startY;
    const curOff = drag.curOff;
    const projected = curOff + vel * 145;

    liveDragSheetOffsetPx = null;

    if (drag.mode === 'pullup') {
      const shouldOpen = curOff < sheetH * 0.78 || vel < -0.45;
      if (shouldOpen) {
        const nextDetent = projected < sheetH * 0.14 ? 'full' : 'browse';
        haptic(8);
        commitSheetTransition(sheet, { durationMs: 360, easing: 'var(--spring-detent)' }, () => {
          state.sheetDetent = nextDetent;
          sheet.dataset.detent = nextDetent;
          setAppMode('browse');
        });
      } else {
        commitSheetTransition(sheet, { durationMs: 210, easing: 'var(--ease-dismiss)' }, () => {
          setAppMode('spatial');
        });
      }
      return;
    }

    // Dismiss to Spatial Launch Dock if dragged past threshold or brisk downward flick!
    if (projected > sheetH * 0.54 || (vel > 0.52 && dy > 26)) {
      const remaining = Math.max(40, sheetH * 1.08 - curOff);
      const dur = Math.round(Math.max(150, Math.min(260, remaining / Math.max(0.95, vel))));
      haptic(8);
      commitSheetTransition(sheet, { durationMs: dur, easing: 'var(--ease-dismiss)' }, () => {
        enterSpatialMode({ flyToCurrentWall: false });
      });
      return;
    }

    // Snap smoothly between 'full' and 'browse' detents
    const nextDetent = projected < sheetH * 0.13 ? 'full' : 'browse';
    commitSheetTransition(sheet, { durationMs: 360, easing: 'var(--spring-detent)' }, () => {
      setSheetDetent(nextDetent);
    });
  }

  // 1. Full Tray Header Drag (Grab handle + Chrome + Browse Head — excluding horizontal wall scrubber!)
  for (const el of [trayChrome, browseHead]) {
    if (!el) continue;
    el.addEventListener('pointerdown', (e) => {
      if (isDesktopLayout() || state.appMode !== 'browse') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.target.closest('#tray-wall-bar')) return;
      startLiveDrag('header', e, el, null);
    });
    el.addEventListener('pointermove', updateLiveDrag);
    el.addEventListener('pointerup', finishLiveDrag);
    el.addEventListener('pointercancel', finishLiveDrag);
    el.addEventListener('click', (e) => {
      if (performance.now() < (el._suppressClickUntil || 0)) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
  }

  grab.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSheetDetent(state.sheetDetent === 'browse' ? 'full' : 'browse');
    }
  });

  // 2. Scroll-Top Pull-Down Handoff inside #browse-scroll!
  if (browseScroll) {
    let scrollTouch = null;
    browseScroll.addEventListener('touchstart', (e) => {
      if (isDesktopLayout() || state.appMode !== 'browse' || e.touches.length !== 1) return;
      if (browseScroll.scrollTop > 1) return;
      scrollTouch = {
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        lastY: e.touches[0].clientY,
        lastT: performance.now(),
        velocity: 0,
        startOff: getLiveSheetTranslateY(sheet, detentOffsetPx(state.sheetDetent, sheet.offsetHeight || 600)),
        curOff: 0,
        active: false,
      };
    }, { passive: true });

    browseScroll.addEventListener('touchmove', (e) => {
      if (!scrollTouch || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - scrollTouch.startX;
      const dy = t.clientY - scrollTouch.startY;
      if (!scrollTouch.active) {
        if (browseScroll.scrollTop > 1 || dy < 8 || Math.abs(dx) > Math.abs(dy)) {
          if (dy < -4 || Math.abs(dx) > 10) scrollTouch = null;
          return;
        }
        scrollTouch.active = true;
        sheet.classList.add('is-dragging');
      }
      if (e.cancelable) e.preventDefault();
      const sheetH = sheet.offsetHeight || 600;
      const nextOff = Math.max(0, Math.min(sheetH * 1.08, scrollTouch.startOff + dy));
      scrollTouch.curOff = nextOff;
      sheet.style.setProperty('--sheet-y', `${nextOff}px`);
      liveDragSheetOffsetPx = nextOff;
      updateCameraTargetOffset(false);

      const now = performance.now();
      const dt = Math.max(8, now - scrollTouch.lastT);
      const instV = (t.clientY - scrollTouch.lastY) / dt;
      scrollTouch.velocity = scrollTouch.velocity * 0.65 + instV * 0.35;
      scrollTouch.lastY = t.clientY;
      scrollTouch.lastT = now;
    }, { passive: false });

    const endScrollDrag = () => {
      if (!scrollTouch) return;
      const st = scrollTouch;
      scrollTouch = null;
      if (!st.active) return;
      const sheetH = sheet.offsetHeight || 600;
      const vel = (performance.now() - st.lastT) > 100 ? 0 : st.velocity;
      const projected = st.curOff + vel * 145;
      liveDragSheetOffsetPx = null;

      if (projected > sheetH * 0.54 || vel > 0.52) {
        const remaining = Math.max(40, sheetH * 1.08 - st.curOff);
        const dur = Math.round(Math.max(150, Math.min(260, remaining / Math.max(0.95, vel))));
        haptic(8);
        commitSheetTransition(sheet, { durationMs: dur, easing: 'var(--ease-dismiss)' }, () => {
          enterSpatialMode({ flyToCurrentWall: false });
        });
      } else {
        const nextDetent = projected < sheetH * 0.13 ? 'full' : 'browse';
        commitSheetTransition(sheet, { durationMs: 360, easing: 'var(--spring-detent)' }, () => {
          setSheetDetent(nextDetent);
        });
      }
    };
    browseScroll.addEventListener('touchend', endScrollDrag, { passive: true });
    browseScroll.addEventListener('touchcancel', endScrollDrag, { passive: true });
  }

  // 3. Live Thumb-Tracking Pull-Up Directly From the Collapsed Spatial Pill!
  if (trayTrigger) {
    trayTrigger.addEventListener('pointerdown', (e) => {
      if (isDesktopLayout() || state.appMode !== 'spatial') return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const sheetH = sheet.offsetHeight || 600;
      startLiveDrag('pullup', e, trayTrigger, sheetH);
    });
    trayTrigger.addEventListener('pointermove', updateLiveDrag);
    trayTrigger.addEventListener('pointerup', finishLiveDrag);
    trayTrigger.addEventListener('pointercancel', finishLiveDrag);
    trayTrigger.addEventListener('click', (e) => {
      if (performance.now() < (trayTrigger._suppressClickUntil || 0)) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);
  }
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
    ? t('spatial.allClimbs')
    : t('spatial.wallClimbs', { wall: getWallLabel(state.wallFilter) });
  countEl.textContent = String(matchingAll);
}

function setWallFilter(wallKey, { fly = true, instantThumb = false } = {}) {
  state.wallFilter = wallKey || 'overview';
  try { localStorage.setItem(LAST_WALL_KEY, state.wallFilter); } catch (_) {}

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
  const isFiltered = state.wallFilter !== 'overview';
  setOpenAttr(banner, isFiltered);
  if (isFiltered) {
    document.getElementById('wall-filter-text').textContent = t('browse.filteredTo', { wall: getWallLabel(state.wallFilter) });
  }

  renderRouteLists();
  updateSpatialDockMorphLabel();
  if (fly) flyCameraTo(state.wallFilter);
}

/** Enable live thumb-scrubbing across any segmented wall track WITHOUT duplicating listeners on language switch! (FIX-7) */
function attachThumbScrub(trackEl, btnMap, onSelect) {
  if (!trackEl) return;
  trackEl._scrubState = { btnMap, onSelect };
  if (trackEl.dataset.scrubBound === '1') return;
  trackEl.dataset.scrubBound = '1';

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
    const st = trackEl._scrubState;
    if (!st) return;
    pointerDown = true;
    didScrub = false;
    downX = e.clientX;
    downPointerId = e.pointerId;
    cachedRects = Object.entries(st.btnMap).map(([key, btn]) => {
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
      trackEl._scrubState?.onSelect?.(k);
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
    ['overview', getWallBarAllLabel()], ['wall_A', 'A'], ['wall_B', 'B'],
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
    setVisible(document.getElementById('setter-hint-pill'), false);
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
    b.dataset.wall = k;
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
// FOCUSED ROUTE BUILDER (0% Dimming, Undo+Redo, 45-Hold Cap, Single-Panel GPU)
// ============================================================================
function canonicalHoldsJson(holdsObj) {
  const keys = Object.keys(holdsObj || {}).sort();
  return JSON.stringify(keys.map((k) => [k, holdsObj[k]]));
}

function pushUndo() {
  state.undoStack.push({ ...state.selected });
  if (state.undoStack.length > 40) state.undoStack.shift();
  state.redoStack = [];
  updateSetterCounts();
}

function undoLastEdit() {
  if (!state.undoStack.length) return;
  state.redoStack.push({ ...state.selected });
  state.selected = state.undoStack.pop();
  haptic(10);
  saveSetterDraftToSession();
  redrawAllPanels();
}

function redoLastEdit() {
  if (!state.redoStack.length) return;
  state.undoStack.push({ ...state.selected });
  state.selected = state.redoStack.pop();
  haptic(10);
  saveSetterDraftToSession();
  redrawAllPanels();
}

function updateSetterCounts() {
  const n = Object.keys(state.selected).length;
  const countEl = document.getElementById('setter-hold-count');
  if (countEl) countEl.textContent = formatHoldCount(n);
  const undoBtn = document.getElementById('undo-btn');
  if (undoBtn) undoBtn.disabled = state.undoStack.length === 0;
  const redoBtn = document.getElementById('redo-btn');
  if (redoBtn) redoBtn.disabled = state.redoStack.length === 0;
  const clearBtn = document.getElementById('clear-holds-btn');
  if (clearBtn) clearBtn.disabled = n === 0;
  const heatBtn = document.getElementById('setter-heatmap-btn');
  if (heatBtn) heatBtn.setAttribute('aria-pressed', String(Boolean(state.setterHeatmap)));
}

function applyHoldTap(hold) {
  if (!hold || !state.settingMode) return;
  const isErase = state.activeTool === 'erase';
  const alreadySame = state.selected[hold.id] === state.activeTool;

  // Skip no-op erase taps on unselected holds (FIX-10)
  if (isErase && !state.selected[hold.id]) return;

  // Enforce Firestore 45-hold cap cleanly before adding a new hold (FIX-9)
  if (!isErase && !alreadySame && !state.selected[hold.id] && Object.keys(state.selected).length >= 45) {
    showToast(t('setter.holdLimitWarn'), 2200);
    return;
  }

  haptic(14);
  setVisible(document.getElementById('setter-hint-pill'), false);
  pushUndo();

  if (isErase || alreadySame) {
    delete state.selected[hold.id];
  } else {
    state.selected[hold.id] = state.activeTool;
    const roleInfo = HOLD_ROLES[state.activeTool];
    if (roleInfo) fireHoldShockwave(hold.id, roleInfo.color, false);
  }
  saveSetterDraftToSession();

  // Single-panel GPU texture update instead of re-uploading all 11 walls! (FIX-3)
  const pid = hold.panel || hold.id.replace(/_\d+$/, '');
  if (pid && panelRuntime[pid]) redrawPanelCanvas(pid);
  else redrawAllPanels();
  if (state.viewMode === 'flat') renderFlatStrip();
  rebuildSpatialPinElements();
  updateSetterCounts();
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

  const startShort = {
    start: t('setter.toolStart'),
    start_l: t('setter.toolStartL'),
    start_r: t('setter.toolStartR'),
    start_2: t('setter.toolMatch'),
  };
  document.getElementById('tool-start-label').textContent = startShort[state.startVariant] || t('setter.toolStart');
  setOpenAttr(document.getElementById('setter-start-bar'), isStart && !state.openMoreBar);
  for (const btn of document.querySelectorAll('#setter-start-bar [data-start-variant]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.startVariant === state.activeTool));
  }

  const moreMeta = {
    zone:  { label: t('setter.toolZone'),  color: 'var(--pin-zone)' },
    foot:  { label: t('setter.toolFoot'),  color: 'var(--pin-foot)' },
    hand:  { label: t('setter.toolHand'),  color: 'var(--pin-hand)' },
    erase: { label: t('setter.toolErase'), color: 'var(--text-tertiary)' },
  };
  const mInfo = isMore ? moreMeta[state.activeTool] : { label: t('setter.toolMore'), color: 'var(--pin-zone)' };
  document.getElementById('tool-more-label').textContent = mInfo.label;
  document.getElementById('tool-more-dot').style.background = mInfo.color;
  setOpenAttr(document.getElementById('setter-more-bar'), state.openMoreBar);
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

function enterSetterMode(routeToEdit = null, { keepDraftPrefs = false } = {}) {
  dismissHoldLookup();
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
  state.redoStack = [];
  state.visibleMask = null;

  document.getElementById('setter-top-title').textContent = routeToEdit ? t('hud.editClimb') : t('hud.newClimb');
  const betaUrlIn = document.getElementById('route-beta-url');

  if (routeToEdit) {
    state.selected = { ...(routeToEdit.holds || {}) };
    state.editingInitialJson = canonicalHoldsJson(state.selected);
    state.draftCategory = routeToEdit.category || 'custom';
    state.draftGradeIdx = routeToEdit.gradeIndex ?? 3;
    state.draftTapeColor = sanitizeHexColor(routeToEdit.tapeColor) || '#16A34A';
    document.getElementById('route-name').value = routeToEdit.name || '';
    document.getElementById('route-notes').value = routeToEdit.notes || '';
    document.getElementById('route-tape-label').value = routeToEdit.tapeLabel || '';
    if (betaUrlIn) betaUrlIn.value = routeToEdit.betaUrl || '';
  } else {
    state.editingInitialJson = '[]';
    let restored = null;
    if (!keepDraftPrefs) {
      try { restored = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); } catch (_) {}
    }
    if (restored && restored.selected && Object.keys(restored.selected).length > 0) {
      state.selected = { ...restored.selected };
      state.draftGradeIdx = Number.isFinite(restored.gradeIdx) ? restored.gradeIdx : 3;
      state.draftCategory = restored.category === 'gym' ? 'gym' : 'custom';
      state.draftTapeColor = sanitizeHexColor(restored.tapeColor) || '#16A34A';
      showToast(t('toast.restoredDraft'), 2000);
    } else {
      state.selected = {};
      if (!keepDraftPrefs) {
        state.draftCategory = 'custom';
        state.draftGradeIdx = 3;
        state.draftTapeColor = '#16A34A';
      }
    }
    document.getElementById('route-name').value = '';
    document.getElementById('route-notes').value = '';
    if (!keepDraftPrefs) document.getElementById('route-tape-label').value = '';
    if (betaUrlIn) betaUrlIn.value = '';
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
    setVisible(document.getElementById('setter-hint-pill'), false);
    flyCameraTo(startWall);
  } else {
    setVisible(document.getElementById('setter-hint-pill'), state.viewMode !== 'flat');
  }
}

async function requestExitSetterMode() {
  const n = Object.keys(state.selected).length;
  const isDirty = state.editingRouteId
    ? canonicalHoldsJson(state.selected) !== state.editingInitialJson
    : n > 0;
  if (isDirty) {
    const ok = await confirmAction({
      title: t('confirm.discardTitle'),
      desc: state.editingRouteId
        ? t('confirm.discardEditDesc')
        : t('confirm.discardNewDesc', { n, s: n === 1 ? '' : 's' }),
      okLabel: t('confirm.discardOk'),
      cancelLabel: t('confirm.discardCancel'),
    });
    if (!ok) return;
  }
  clearSetterDraftFromSession();
  exitSetterMode(true);
}

function exitSetterMode(restorePrevious = true) {
  state.openMoreBar = false;
  state.setterHeatmap = false;
  setVisible(document.getElementById('setter-hint-pill'), false);
  setOpenAttr(document.getElementById('setter-start-bar'), false);
  setOpenAttr(document.getElementById('setter-more-bar'), false);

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
// CLEAN QR SHARING, STORY SEND CARD PNG GENERATOR (IDEA-2) & PLACARDS
// ============================================================================
function safeFileSlug(str, fallback = 'open-climb') {
  const cleaned = String(str || '')
    .trim()
    .replace(/[/\\?%*:|"<>#\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 42);
  return cleaned || fallback;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Delay revoke so iOS Safari / WKWebView completes the download cleanly (FIX-8)
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function encodeRouteToUrl(routeObj) {
  const url = new URL(window.location.href);
  url.hash = '';
  // Cloud climbs use clean short ?c=<id> links — eliminates duplicate local imports AND Japanese QR overflow! (FIX-1)
  if (routeObj.source === 'cloud' && routeObj.id) {
    url.search = `?c=${encodeURIComponent(routeObj.id)}`;
    return url.toString();
  }

  const holdsArr = [];
  for (const [hid, role] of Object.entries(routeObj.holds || {})) {
    const m = hid.match(/^(.*)_(\d+)$/);
    if (!m) continue;
    const pc = PANEL_CODES[m[1]];
    const rc = (HOLD_ROLES[role] || HOLD_ROLES.hold).code;
    if (pc && rc) holdsArr.push(`${pc}.${parseInt(m[2], 10)}.${rc}`);
  }
  holdsArr.sort();
  const buildUrl = (includeNotes) => {
    const payload = {
      n: (routeObj.name || 'Climb').slice(0, 32),
      gi: Number(routeObj.gradeIndex ?? 2),
      f: routeObj.focus || 'wall_D',
      h: holdsArr,
    };
    if (routeObj.category === 'gym') payload.c = 'g';
    if (routeObj.tapeColor) payload.tc = sanitizeHexColor(routeObj.tapeColor);
    if (routeObj.tapeLabel) payload.tl = routeObj.tapeLabel.slice(0, 16);
    if (includeNotes && routeObj.notes) payload.d = routeObj.notes.slice(0, 48);
    if (routeObj.setterName && routeObj.setterName !== 'Climber') payload.s = routeObj.setterName.slice(0, 18);
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const u = new URL(window.location.href);
    u.search = '';
    u.hash = 'r=' + b64;
    return u.toString();
  };
  let out = buildUrl(true);
  if (new TextEncoder().encode(out).length > 440) out = buildUrl(false);
  return out;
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
      cloudId: p.cid ? String(p.cid) : null,
      name: String(p.n || t('save.defaultClimbName', { grade: gInfo.short })),
      gradeIndex: gInfo.idx,
      grade: gInfo.short,
      category: p.c === 'g' ? 'gym' : 'custom',
      tapeColor: sanitizeHexColor(p.tc),
      tapeLabel: String(p.tl || ''),
      notes: String(p.d || ''),
      focus: VALID_FOCUS_KEYS.has(p.f) ? p.f : 'wall_D',
      setterName: String(p.s || t('profile.friendFallback')),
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

function activateShareMode(mode, instant = false) {
  state.shareMode = mode === 'card' ? 'card' : 'qr';
  const isCard = state.shareMode === 'card';
  const qrBtn = document.getElementById('stab-qr');
  const cardBtn = document.getElementById('stab-card');
  qrBtn?.setAttribute('aria-selected', String(!isCard));
  cardBtn?.setAttribute('aria-selected', String(isCard));
  const qrPane = document.getElementById('spane-qr');
  const cardPane = document.getElementById('spane-card');
  if (qrPane) qrPane.hidden = isCard;
  if (cardPane) cardPane.hidden = !isCard;
  moveLiquidThumb(
    document.getElementById('share-mode-bar'),
    document.getElementById('share-mode-thumb'),
    isCard ? cardBtn : qrBtn,
    { instant }
  );
  if (isCard) renderStoryCardCanvas();
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawQrOnCanvas(ctx, url, x, y, size, fg = '#1C1917', bg = '#FFFFFF') {
  const mat = generateQrMatrix(url);
  drawRoundedRectPath(ctx, x, y, size, size, Math.round(size * 0.12));
  ctx.fillStyle = bg;
  ctx.fill();
  if (!mat) return;
  const N = mat.length;
  const pad = Math.round(size * 0.10);
  const cell = (size - pad * 2) / N;
  ctx.fillStyle = fg;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (mat[r][c] === 1) {
        ctx.fillRect(x + pad + c * cell, y + pad + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
}

/** Client-side 1080×1920 (Story) / 1080×1350 (Post) Obsidian Send Card PNG Generator (IDEA-2) */
function renderStoryCardCanvas(targetCanvas = null, fullRes = false) {
  const canvas = targetCanvas || document.getElementById('story-card-canvas');
  if (!canvas) return null;
  const isPost = state.cardRatio === 'post';
  const W = fullRes ? 1080 : 540;
  const H = fullRes ? (isPost ? 1350 : 1920) : (isPost ? 675 : 960);
  const S = W / 1080;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Obsidian background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#22201D');
  bgGrad.addColorStop(1, '#121110');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  const fontStack = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", sans-serif';
  const me = getCurrentIdentity();

  if (state.shareSessionMode) {
    // Today's Session Card (IDEA-6 + IDEA-2)
    const sess = computeTodaySessionStats();
    const pad = Math.round(72 * S);

    ctx.fillStyle = '#E56C44';
    ctx.font = `700 ${Math.round(32 * S)}px ${fontStack}`;
    ctx.fillText('OPEN CLIMB 3D', pad, Math.round(130 * S));

    ctx.fillStyle = '#F5F2EC';
    ctx.font = `800 ${Math.round(72 * S)}px ${fontStack}`;
    ctx.fillText(t('session.todayTitle'), pad, Math.round(230 * S));

    const dateStr = new Intl.DateTimeFormat(getLang() === 'ja' ? 'ja-JP' : 'en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
    }).format(new Date());
    ctx.fillStyle = '#A9A298';
    ctx.font = `600 ${Math.round(32 * S)}px ${fontStack}`;
    ctx.fillText(`${me.name} · ${dateStr}`, pad, Math.round(290 * S));

    // Big metric bento
    const cardY = Math.round(360 * S);
    const cardW = W - pad * 2;
    const cardH = Math.round((isPost ? 420 : 540) * S);
    drawRoundedRectPath(ctx, pad, cardY, cardW, cardH, Math.round(36 * S));
    ctx.fillStyle = '#2A2723';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,242,236,0.12)';
    ctx.lineWidth = Math.max(1, 2 * S);
    ctx.stroke();

    const cols = [
      { val: String(sess.tops), lbl: t('profile.statTopped'), col: '#34B574' },
      { val: String(sess.flashes), lbl: t('ascent.flashTitle').split('（')[0], col: '#F5BA47' },
      { val: sess.bestGradeIdx >= 0 ? getGradeInfo(sess.bestGradeIdx).short : '—', lbl: t('profile.statBest'), col: '#E56C44' },
    ];
    cols.forEach((c, idx) => {
      const cx = pad + (cardW / 3) * (idx + 0.5);
      ctx.textAlign = 'center';
      ctx.fillStyle = c.col;
      ctx.font = `800 ${Math.round(92 * S)}px ${fontStack}`;
      ctx.fillText(c.val, cx, cardY + Math.round(cardH * 0.48));
      ctx.fillStyle = '#A9A298';
      ctx.font = `600 ${Math.round(30 * S)}px ${fontStack}`;
      ctx.fillText(c.lbl, cx, cardY + Math.round(cardH * 0.72));
    });
    ctx.textAlign = 'left';

    // Topped climb list preview
    let ly = cardY + cardH + Math.round(78 * S);
    for (const item of sess.items.slice(0, isPost ? 4 : 7)) {
      const g = getGradeInfo(item.gradeIndex);
      drawRoundedRectPath(ctx, pad, ly - Math.round(38 * S), Math.round(126 * S), Math.round(52 * S), Math.round(14 * S));
      ctx.fillStyle = '#35312C';
      ctx.fill();
      ctx.fillStyle = '#F5F2EC';
      ctx.font = `700 ${Math.round(26 * S)}px ${fontStack}`;
      ctx.textAlign = 'center';
      ctx.fillText(g.short, pad + Math.round(63 * S), ly - Math.round(3 * S));
      ctx.textAlign = 'left';
      ctx.fillStyle = '#F5F2EC';
      ctx.font = `600 ${Math.round(32 * S)}px ${fontStack}`;
      ctx.fillText(String(item.name || '').slice(0, 22), pad + Math.round(148 * S), ly - Math.round(2 * S));
      ly += Math.round(76 * S);
    }

    // Bottom QR footer
    const qrSz = Math.round(170 * S);
    const gymUrl = new URL(window.location.href);
    gymUrl.search = '';
    gymUrl.hash = '';
    drawQrOnCanvas(ctx, gymUrl.toString(), W - pad - qrSz, H - pad - qrSz, qrSz);
    ctx.fillStyle = '#A9A298';
    ctx.font = `600 ${Math.round(28 * S)}px ${fontStack}`;
    ctx.fillText(t('card.scanFooter'), pad, H - pad - Math.round(42 * S));
    return canvas;
  }

  const route = state.shareRouteObj || getActiveRoute();
  if (!route) return canvas;
  const gInfo = getGradeInfo(route.gradeIndex);
  const pad = Math.round(64 * S);
  const photoTop = Math.round(168 * S);
  const photoH = Math.round((isPost ? 740 : 1140) * S);
  const photoW = W - pad * 2;

  // Brand header
  ctx.fillStyle = '#E56C44';
  ctx.font = `700 ${Math.round(30 * S)}px ${fontStack}`;
  ctx.fillText('OPEN CLIMB 3D', pad, Math.round(108 * S));
  ctx.textAlign = 'right';
  ctx.fillStyle = '#A9A298';
  ctx.font = `600 ${Math.round(28 * S)}px ${fontStack}`;
  ctx.fillText(getWallLabel(route.focus), W - pad, Math.round(108 * S));
  ctx.textAlign = 'left';

  // Cropped Spotlighted Wall Photo with Glowing Hold Outlines
  const primaryPid = Object.keys(route.holds || {}).map((hid) => hid.replace(/_\d+$/, ''))
    .find((pid) => panelRuntime[pid]?.brightCanvas) || 'wall_D_lower';
  const rt = panelRuntime[primaryPid];

  ctx.save();
  drawRoundedRectPath(ctx, pad, photoTop, photoW, photoH, Math.round(36 * S));
  ctx.clip();
  ctx.fillStyle = '#181715';
  ctx.fillRect(pad, photoTop, photoW, photoH);

  if (rt && rt.brightCanvas) {
    const srcW = rt.brightCanvas.width;
    const srcH = rt.brightCanvas.height;
    // Compute hold cluster bounding box on primary panel
    let minX = 1, minY = 1, maxX = 0, maxY = 0, found = 0;
    for (const h of rt.holds) {
      if (!route.holds[h.id]) continue;
      found++;
      for (const [px, py] of h.polygon_norm) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
    }
    if (!found) { minX = 0.05; minY = 0.05; maxX = 0.95; maxY = 0.95; }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const spanX = Math.max(0.42, (maxX - minX) * 1.48);
    const spanY = Math.max(0.42, (maxY - minY) * 1.48);
    const targetAspect = photoW / photoH;
    let cw = spanX * srcW;
    let ch = spanY * srcH;
    if (cw / ch > targetAspect) ch = cw / targetAspect;
    else cw = ch * targetAspect;
    cw = Math.min(srcW, cw);
    ch = Math.min(srcH, ch);
    const sx = Math.max(0, Math.min(srcW - cw, cx * srcW - cw / 2));
    const sy = Math.max(0, Math.min(srcH - ch, cy * srcH - ch / 2));

    // Draw dimmed backdrop then bright clipped holds
    ctx.drawImage(rt.dimCanvas || rt.brightCanvas, sx, sy, cw, ch, pad, photoTop, photoW, photoH);
    const mapX = (nx) => pad + ((nx * srcW - sx) / cw) * photoW;
    const mapY = (ny) => photoTop + ((ny * srcH - sy) / ch) * photoH;

    for (const h of rt.holds) {
      const roleKey = route.holds[h.id];
      if (!roleKey || !h.polygon_norm?.length) continue;
      const roleInfo = HOLD_ROLES[roleKey] || HOLD_ROLES.hold;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(mapX(h.polygon_norm[0][0]), mapY(h.polygon_norm[0][1]));
      for (let i = 1; i < h.polygon_norm.length; i++) {
        ctx.lineTo(mapX(h.polygon_norm[i][0]), mapY(h.polygon_norm[i][1]));
      }
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.drawImage(rt.brightCanvas, sx, sy, cw, ch, pad, photoTop, photoW, photoH);
      ctx.restore();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(17,17,16,0.92)';
      ctx.lineWidth = Math.max(3, 10 * S);
      ctx.stroke();
      ctx.strokeStyle = roleInfo.color;
      ctx.lineWidth = Math.max(2, 5.5 * S);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Bottom vignette inside photo frame
  const vig = ctx.createLinearGradient(0, photoTop + photoH * 0.62, 0, photoTop + photoH);
  vig.addColorStop(0, 'rgba(18,17,16,0)');
  vig.addColorStop(1, 'rgba(18,17,16,0.88)');
  ctx.fillStyle = vig;
  ctx.fillRect(pad, photoTop, photoW, photoH);

  // Dynamic Achievement Stamp (FA / Flash / Topped / Zoned / Problem)
  const st = getAscentStatus(route.id);
  const flashed = isRouteFlashed(route.id);
  const myRank = st === 'top' ? getUserPodiumRank(route, me.uid) : 0;
  let stampText = t('card.stampOpen');
  let stampBg = 'rgba(32,30,27,0.86)';
  let stampFg = '#F5F2EC';
  if (myRank === 1) { stampText = t('card.stampFa'); stampBg = 'rgba(226,184,78,0.24)'; stampFg = '#F4D57A'; }
  else if (flashed) { stampText = t('card.stampFlash'); stampBg = 'rgba(245,186,71,0.24)'; stampFg = '#F5BA47'; }
  else if (st === 'top') { stampText = t('card.stampTop'); stampBg = 'rgba(27,125,73,0.90)'; stampFg = '#FFFFFF'; }
  else if (st === 'zone') { stampText = t('card.stampZone'); stampBg = 'rgba(109,40,217,0.86)'; stampFg = '#FFFFFF'; }

  ctx.font = `700 ${Math.round(28 * S)}px ${fontStack}`;
  const stW = ctx.measureText(stampText).width + Math.round(52 * S);
  const stH = Math.round(58 * S);
  const stX = pad + Math.round(32 * S);
  const stY = photoTop + photoH - stH - Math.round(32 * S);
  drawRoundedRectPath(ctx, stX, stY, stW, stH, stH / 2);
  ctx.fillStyle = stampBg;
  ctx.fill();
  ctx.fillStyle = stampFg;
  ctx.fillText(stampText, stX + Math.round(26 * S), stY + Math.round(39 * S));
  ctx.restore();

  // Bottom Metadata + Scannable QR Block
  const footY = photoTop + photoH + Math.round(52 * S);
  const qrSz = Math.round((isPost ? 200 : 230) * S);
  const shareUrl = encodeRouteToUrl(route);
  drawQrOnCanvas(ctx, shareUrl, W - pad - qrSz, footY, qrSz);

  // Grade pill
  const gText = formatGradeText(gInfo);
  ctx.font = `800 ${Math.round(36 * S)}px ${fontStack}`;
  const gW = ctx.measureText(gText).width + Math.round(44 * S);
  const gH = Math.round(64 * S);
  drawRoundedRectPath(ctx, pad, footY, gW, gH, Math.round(18 * S));
  ctx.fillStyle = '#C84D26';
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(gText, pad + Math.round(22 * S), footY + Math.round(45 * S));

  // Route Name
  const maxTextW = W - pad * 2 - qrSz - Math.round(36 * S);
  ctx.fillStyle = '#F5F2EC';
  ctx.font = `800 ${Math.round(52 * S)}px ${fontStack}`;
  let titleStr = String(route.name || '');
  while (titleStr.length > 4 && ctx.measureText(titleStr).width > maxTextW) {
    titleStr = titleStr.slice(0, -1);
  }
  if (titleStr !== route.name) titleStr += '…';
  ctx.fillText(titleStr, pad, footY + Math.round(134 * S));

  // Climber / Setter footer
  ctx.fillStyle = '#A9A298';
  ctx.font = `600 ${Math.round(28 * S)}px ${fontStack}`;
  const subLine = (st === 'top' || st === 'zone') && (me.isLinked || me.hasCustomName)
    ? `${me.name} · ${t('card.scanFooter')}`
    : `${isOfficialSetterRoute(route) ? t('climb.gymCircuit') : (route.setterName || t('profile.climberFallback'))} · ${t('card.scanFooter')}`;
  ctx.fillText(subLine.slice(0, 34), pad, footY + Math.round(192 * S));

  return canvas;
}

async function exportStoryCardBlob() {
  const off = document.createElement('canvas');
  renderStoryCardCanvas(off, true);
  return new Promise((resolve) => off.toBlob((b) => resolve(b), 'image/png'));
}

async function downloadStoryCardPng() {
  const blob = await exportStoryCardBlob();
  if (!blob) return;
  const slug = state.shareSessionMode
    ? 'today-session'
    : safeFileSlug(state.shareRouteObj?.name || 'climb', 'climb');
  triggerBlobDownload(blob, `open-climb-${slug}.png`);
  showToast(t('card.savedToast'), 1800, { allowOverModal: true });
}

async function shareStoryCardImage() {
  const blob = await exportStoryCardBlob();
  if (!blob) return;
  const slug = state.shareSessionMode ? 'session' : safeFileSlug(state.shareRouteObj?.name || 'climb', 'climb');
  const file = new File([blob], `open-climb-${slug}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: state.shareSessionMode ? t('session.todayTitle') : (state.shareRouteObj?.name || 'Open Climb 3D'),
      });
      return;
    } catch (_) {
      return;
    }
  }
  downloadStoryCardPng();
}

function openRouteShareModal(route, { postPublish = false, skipOpen = false, initialMode = 'qr' } = {}) {
  if (!route) return;
  state.qrPostPublish = postPublish;
  state.shareRouteObj = route;
  state.shareSessionMode = false;
  state.shareProfileMode = false;

  const gInfo = getGradeInfo(route.gradeIndex);
  const url = encodeRouteToUrl(route);

  document.getElementById('qr-modal-title').textContent = postPublish ? t('qr.titlePublished') : t('qr.titleShare');
  document.getElementById('qr-climb-head').hidden = false;
  document.getElementById('share-mode-bar').hidden = false;

  const swatch = document.getElementById('qr-climb-grade');
  if (swatch) {
    swatch.className = `grade-swatch ${gInfo.cls}`;
    swatch.innerHTML = formatGradeHtml(gInfo);
  }
  document.getElementById('qr-climb-name').textContent = route.name;
  const shareSetterTxt = isOfficialSetterRoute(route) ? t('climb.gymCircuit') : (route.setterName || t('profile.climberFallback'));
  document.getElementById('qr-climb-sub').textContent = `${getWallLabel(route.focus)} · ${shareSetterTxt}`;
  document.getElementById('qr-caption').textContent = postPublish
    ? t('qr.captionPublished')
    : t('qr.captionShare');
  document.getElementById('share-url-input').value = url;
  document.getElementById('qr-svg-host').innerHTML = generateQrSvg(url, {
    size: 204,
    ariaLabel: t('qr.ariaLabel'),
    fallbackLabel: t('qr.tooLongFallback'),
  });

  const nativeBtn = document.getElementById('native-share-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
  document.getElementById('story-card-share-btn').hidden = typeof navigator.share !== 'function';
  document.getElementById('qr-done-btn').hidden = !postPublish;

  activateShareMode(initialMode, true);
  const dlg = document.getElementById('qr-modal');
  if (!skipOpen && !dlg.open) dlg.showModal();
  requestAnimationFrame(() => activateShareMode(state.shareMode, true));
}

/** Shareable Profile QR (?climber=<uid>) for scanning gym partners on the mats (IDEA-16) */
async function openProfileShareQrModal() {
  let me = getCurrentIdentity();
  if (!me.uid && isCloudReady()) {
    await ensureCloudAuth().catch(() => null);
    me = getCurrentIdentity();
  }
  if (!me.uid) {
    showToast(t('toast.cloudNotReady'), 2000, { allowOverModal: true });
    return;
  }
  state.qrPostPublish = false;
  state.shareRouteObj = null;
  state.shareSessionMode = false;
  state.shareProfileMode = true;

  const u = new URL(window.location.href);
  u.hash = '';
  u.search = `?climber=${encodeURIComponent(me.uid)}`;
  const url = u.toString();

  document.getElementById('qr-modal-title').textContent = t('crew.shareProfileTitle');
  document.getElementById('qr-climb-head').hidden = true;
  document.getElementById('share-mode-bar').hidden = true;
  document.getElementById('qr-caption').textContent = t('crew.shareProfileSub');
  document.getElementById('share-url-input').value = url;
  document.getElementById('qr-svg-host').innerHTML = generateQrSvg(url, {
    size: 204,
    ariaLabel: t('qr.ariaLabel'),
    fallbackLabel: t('qr.tooLongFallback'),
  });
  document.getElementById('native-share-btn').hidden = typeof navigator.share !== 'function';
  document.getElementById('qr-done-btn').hidden = true;

  activateShareMode('qr', true);
  handoffModal(document.getElementById('account-modal'), () => {
    document.getElementById('qr-modal').showModal();
  });
}

/** Open Today's Session Share Card PNG directly from Logbook (IDEA-6 + IDEA-2) */
function openTodaySessionShareCard() {
  state.qrPostPublish = false;
  state.shareRouteObj = null;
  state.shareSessionMode = true;
  state.shareProfileMode = false;
  document.getElementById('qr-modal-title').textContent = t('session.todayTitle');
  document.getElementById('qr-climb-head').hidden = true;
  document.getElementById('share-mode-bar').hidden = true;
  document.getElementById('story-card-share-btn').hidden = typeof navigator.share !== 'function';
  activateShareMode('card', true);
  handoffModal(document.getElementById('account-modal'), () => {
    document.getElementById('qr-modal').showModal();
    requestAnimationFrame(() => renderStoryCardCanvas());
  });
}

/** Build a crisp labeled printable vector placard SVG wrapping the raw QR code */
function buildGymPlacardSvg(url, wallTitle) {
  const rawQr = generateQrSvg(url, {
    size: 380,
    ariaLabel: t('qr.ariaLabel'),
    fallbackLabel: t('qr.tooLongFallback'),
  });
  const innerMatch = rawQr.match(/<svg[^>]*viewBox="([^"]+)"[^>]*>([\s\S]*?)<\/svg>/i);
  const vb = innerMatch ? innerMatch[1] : '0 0 380 380';
  const qrInner = innerMatch ? innerMatch[2] : '';

  const placardFont = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Yu Gothic", Helvetica, Arial, sans-serif';
  const placardTitle = getLang() === 'ja' ? wallTitle : wallTitle.toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760" width="600" height="760">
  <rect width="600" height="760" rx="36" fill="#FFFFFF"/>
  <rect x="14" y="14" width="572" height="732" rx="28" fill="none" stroke="#E5E0D8" stroke-width="3"/>
  <text x="300" y="78" text-anchor="middle" font-family='${placardFont}' font-size="22" font-weight="700" letter-spacing="3" fill="#BC4620">OPEN CLIMB 3D</text>
  <text x="300" y="138" text-anchor="middle" font-family='${placardFont}' font-size="46" font-weight="800" fill="#1C1917">${escapeHtml(placardTitle)}</text>
  <rect x="92" y="176" width="416" height="416" rx="22" fill="#FFFFFF" stroke="#ECE8E1" stroke-width="2"/>
  <svg x="110" y="194" width="380" height="380" viewBox="${vb}">${qrInner}</svg>
  <text x="300" y="654" text-anchor="middle" font-family='${placardFont}' font-size="22" font-weight="600" fill="#1C1917">${escapeHtml(t('gymQr.placardLine1'))}</text>
  <text x="300" y="694" text-anchor="middle" font-family='${placardFont}' font-size="17" font-weight="500" fill="#5E5851">${escapeHtml(t('gymQr.placardLine2'))}</text>
</svg>`;
}

function renderGymQrModal() {
  const picks = [
    ['all', getWallLabel('overview')], ['a', getWallLabel('wall_A')], ['b', getWallLabel('wall_B')],
    ['c', getWallLabel('wall_C')], ['d', getWallLabel('wall_D')], ['e', getWallLabel('wall_E')], ['f', getWallLabel('wall_F')],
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
  const activeLabel = picks.find(([id]) => id === state.gymQrWall)?.[1] || getWallLabel('overview');
  const u = new URL(window.location.href);
  u.hash = '';
  u.search = state.gymQrWall === 'all' ? '' : `?wall=${state.gymQrWall.toUpperCase()}`;
  const url = u.toString();
  document.getElementById('gym-qr-url-input').value = url;
  document.getElementById('gym-qr-svg-host').innerHTML = buildGymPlacardSvg(url, activeLabel);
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
  const seeds = buildSeedRoutes().map((r) => applyLocalizedSeedFields(r));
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
  rebuildHoldUsageMap();
}

function mergeCloudRoutes(cloudList) {
  const byId = new Map();
  const cloudIds = new Set(cloudList.map((cr) => cr.id));
  for (const r of state.routes) {
    // Strip legacy shared_* local duplicates if the live cloud climb is present (FIX-1)
    if (r.source === 'local' && r.cloudId && cloudIds.has(r.cloudId)) continue;
    if (r.source !== 'cloud') byId.set(r.id, r);
  }
  for (const cr of cloudList) byId.set(cr.id, applyLocalizedSeedFields(cr));
  state.routes = sortRoutes([...byId.values()]);
  rebuildHoldUsageMap();
  renderRouteLists();
  updateSpatialDockMorphLabel();
  if (state.appMode === 'climb') {
    if (!getActiveRoute()) enterBrowseMode({ flyToCurrentWall: false });
    else renderClimbView();
  }
}

/** Upsert a single deep-linked cloud route WITHOUT wiping the rest of the cloud catalog! (FIX-1) */
function upsertCloudRoute(liveRoute) {
  if (!liveRoute || !liveRoute.id) return;
  applyLocalizedSeedFields(liveRoute);
  const idx = state.routes.findIndex((r) => r.id === liveRoute.id);
  if (idx >= 0) state.routes[idx] = liveRoute;
  else state.routes.push(liveRoute);
  state.routes = sortRoutes(state.routes);
  rebuildHoldUsageMap();
  renderRouteLists();
  updateSpatialDockMorphLabel();
  if (state.appMode === 'climb' && state.activeRouteId === liveRoute.id) renderClimbView();
}

function sortRoutes(list) {
  const loc = getLang() === 'ja' ? 'ja' : 'en';
  return [...list].sort((a, b) => {
    if (state.sortBy === 'newest') {
      const diff = (toEpochMs(b.createdAtMs) || 0) - (toEpochMs(a.createdAtMs) || 0);
      if (diff !== 0) return diff;
    } else if (state.sortBy === 'popular') {
      const diff = (Number(b.topCount) || 0) - (Number(a.topCount) || 0);
      if (diff !== 0) return diff;
    } else if (state.sortBy === 'rated') {
      const diff = (Number(b.recommendCount) || 0) - (Number(a.recommendCount) || 0);
      if (diff !== 0) return diff;
      const topDiff = (Number(b.topCount) || 0) - (Number(a.topCount) || 0);
      if (topDiff !== 0) return topDiff;
    }
    return (a.gradeIndex - b.gradeIndex) || String(a.name).localeCompare(String(b.name), loc);
  });
}

function getActiveRoute() {
  return state.routes.find((r) => r.id === state.activeRouteId) || null;
}

function getAscentStatus(routeId) {
  return state.ascents[routeId]?.status || 'none';
}

function isRouteFlashed(routeId) {
  return Boolean(state.ascents[routeId]?.status === 'top' && state.ascents[routeId]?.flash);
}

function routeHasZoneHold(route) {
  return Boolean(route && Object.values(route.holds || {}).includes('zone'));
}

function isRouteOwnedByMe(route) {
  if (!route || route.source === 'seed' || route.isOfficial) return false;
  if (route.source === 'local') return !String(route.id).startsWith('shared_');
  const me = getCurrentIdentity();
  return Boolean(me.isCloud && route.setterUid && route.setterUid === me.uid);
}

function canEditRoute(route) {
  if (!route || route.source === 'seed') return false;
  if (route.source === 'local') return !String(route.id).startsWith('shared_');
  const me = getCurrentIdentity();
  if (me.isAdmin) return true;
  return Boolean(me.isCloud && !route.isOfficial && route.setterUid && route.setterUid === me.uid);
}

function isOfficialSetterRoute(route) {
  if (!route) return true;
  if (route.isOfficial) return true;
  if (!route.setterUid && (!route.setterName || route.setterName === 'Home Gym' || route.setterName === 'Wall Tape')) {
    return true;
  }
  return false;
}

function getUserPodiumRank(route, uid) {
  if (!route || !uid || route.source !== 'cloud') return 0;
  const fas = Array.isArray(route.firstAscents) ? route.firstAscents : [];
  const idx = fas.findIndex((f) => f && f.uid === uid);
  return idx >= 0 && idx < 3 ? idx + 1 : 0;
}

function formatPodiumLabel(rank, { short = false } = {}) {
  return formatPodiumLabelLocalized(rank, { short });
}

function getEffectiveProfileFor(uid, fallback = {}) {
  const me = getCurrentIdentity();
  const fallbackClimber = t('profile.climberFallback');
  if (uid && uid === me.uid) {
    return {
      uid: me.uid,
      name: me.hasCustomName || me.isLinked ? me.name : (fallback.name || fallbackClimber),
      photo: me.photo,
      avatarColor: me.avatarColor,
      avatarIcon: me.avatarIcon,
      useGooglePhoto: me.useGooglePhoto,
    };
  }
  const cached = uid ? state.profileCache.get(uid) : null;
  if (cached) {
    return {
      uid,
      name: cached.displayName || fallback.name || fallbackClimber,
      photo: cached.photoURL || '',
      avatarColor: cached.avatarColor || fallback.avatarColor || '',
      avatarIcon: cached.avatarIcon || fallback.avatarIcon || 'initials',
      useGooglePhoto: typeof cached.useGooglePhoto === 'boolean' ? cached.useGooglePhoto : Boolean(cached.photoURL),
    };
  }
  return {
    uid: uid || '',
    name: fallback.name || fallbackClimber,
    photo: fallback.photo || '',
    avatarColor: fallback.avatarColor || '',
    avatarIcon: fallback.avatarIcon || 'initials',
    useGooglePhoto: Boolean(fallback.photo),
  };
}

function isRouteBookmarked(routeId) {
  return Boolean(routeId && state.projects.includes(routeId));
}

async function toggleProjectBookmark(route) {
  if (!route?.id) return;
  const exists = state.projects.includes(route.id);
  if (exists) {
    state.projects = state.projects.filter((id) => id !== route.id);
    showToast(t('toast.projectRemoved'), 1400);
  } else {
    state.projects = [route.id, ...state.projects.filter((id) => id !== route.id)].slice(0, 50);
    showToast(t('toast.projectAdded', { name: route.name }), 1700);
  }
  haptic(8);
  saveGuestProfile();
  renderClimbView();
  renderRouteLists();
  renderAccountModalStats();
  if (isCloudReady()) {
    saveUserListsToCloud({ projects: state.projects, fallbackName: getCurrentIdentity().name }).catch(() => {});
  }
}

function getFilteredRoutesForTab(category) {
  const gf = state.gradeFilters[category] || 'all';
  const exactG = state.exactGradeFilter[category];
  const unsent = Boolean(state.unsentOnly[category]);
  const faOpen = Boolean(state.faOpenOnly[category]);
  const projOnly = Boolean(state.projectsOnly[category]);
  const q = (state.catalogSearch || '').trim().toLowerCase();
  const tapeCol = category === 'gym' ? state.tapeColorFilter : '';

  const filtered = state.routes.filter((r) => {
    if (r.category !== category) return false;
    if (!routeMatchesWall(r, state.wallFilter)) return false;
    if (unsent && getAscentStatus(r.id) === 'top') return false;
    if (faOpen && !(r.source === 'cloud' && Number(r.topCount || 0) === 0)) return false;
    if (projOnly && !isRouteBookmarked(r.id)) return false;
    if (tapeCol && (r.tapeColor || '').toLowerCase() !== tapeCol.toLowerCase()) return false;
    const g = getGradeInfo(r.gradeIndex);
    if (exactG !== null && exactG !== undefined) {
      if (r.gradeIndex !== exactG) return false;
    } else if (gf !== 'all' && g.band !== gf) {
      return false;
    }
    if (q) {
      const hay = `${r.name || ''} ${r.setterName || ''} ${r.tapeLabel || ''} ${r.notes || ''} ${g.short} ${g.vScale} ${getWallLabel(r.focus)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  return sortRoutes(filtered);
}

function computeMyProfileStats() {
  let topCount = 0, zoneCount = 0, faCount = 0, bestGradeIdx = -1;
  const me = getCurrentIdentity();
  for (const [rid, v] of Object.entries(state.ascents)) {
    if (v.status === 'top') {
      topCount++;
      const r = state.routes.find((x) => x.id === rid);
      const gi = r ? r.gradeIndex : (typeof v.gradeIndex === 'number' ? v.gradeIndex : -1);
      if (gi > bestGradeIdx) bestGradeIdx = gi;
    } else if (v.status === 'zone') {
      zoneCount++;
    }
  }
  for (const r of state.routes) {
    if (r.firstAscents?.[0]?.uid === me.uid) faCount++;
  }
  return { topCount, zoneCount, faCount, bestGradeIdx };
}

function syncMyPublicProfileQuietly() {
  const me = getCurrentIdentity();
  if (!state.authSession || !isCloudReady() || (!me.isLinked && !me.hasCustomName)) return;
  saveUserProfileToCloud({
    displayName: me.name,
    avatarColor: me.avatarColor,
    avatarIcon: me.avatarIcon,
    useGooglePhoto: me.useGooglePhoto,
    stats: computeMyProfileStats(),
  }).catch(() => {});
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

/** Serialize ascent/flash/feedback Firestore writes per route so rapid Top + ⚡ Flash never race! (FIX-5) */
function enqueueAscentOp(routeId, fn) {
  const prev = ascentOpQueues.get(routeId) || Promise.resolve();
  const next = prev.then(fn, fn).finally(() => {
    if (ascentOpQueues.get(routeId) === next) ascentOpQueues.delete(routeId);
  });
  ascentOpQueues.set(routeId, next);
  return next;
}

/** Retry any offline-queued `_dirty` ascents when browser regains connectivity (FIX-5) */
async function retryDirtyAscents() {
  if (!isCloudReady() || !navigator.onLine) return;
  const dirtyIds = Object.keys(state.ascents).filter((rid) => state.ascents[rid]?._dirty);
  if (!dirtyIds.length) return;
  const session = await ensureCloudAuth();
  if (!session) return;
  state.authSession = session;
  const me = getCurrentIdentity();
  for (const rid of dirtyIds) {
    const asc = state.ascents[rid];
    const r = state.routes.find((x) => x.id === rid);
    if (!asc || !r) continue;
    await enqueueAscentOp(rid, async () => {
      const res = await syncAscentToCloud(r, 'none', asc.status, {
        climberName: me.hasCustomName ? me.name : '',
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        photo: me.photo,
        heightCm: me.heightCm,
        flash: Boolean(asc.flash),
        recommend: Boolean(asc.recommend),
        feltGrade: typeof asc.feltGrade === 'number' ? asc.feltGrade : null,
        videoUrl: asc.videoUrl || '',
        betaTip: asc.betaTip || '',
        allowFaClaim: r.source === 'cloud' && (me.isLinked || me.hasCustomName),
      });
      if (res && state.ascents[rid]) {
        state.ascents[rid]._dirty = false;
        state.ascents[rid]._syncedUid = session.uid;
        if ('sendPublished' in res) state.ascents[rid]._sendPublished = Boolean(res.sendPublished);
        saveLocalAscents();
        if (typeof res.topCount === 'number') {
          r.topCount = res.topCount;
          r.zoneCount = res.zoneCount;
          if (res.firstAscents) r.firstAscents = res.firstAscents;
          if (typeof res.recommendCount === 'number') r.recommendCount = res.recommendCount;
          if (typeof res.feltGradeSum === 'number') r.feltGradeSum = res.feltGradeSum;
          if (typeof res.feltGradeCount === 'number') r.feltGradeCount = res.feltGradeCount;
        }
      }
    });
  }
  renderRouteLists();
  if (state.appMode === 'climb') renderClimbView();
  renderAccountModalStats();
}

async function savePostTopFeedback(route, { recommend, feltGrade, videoUrl, betaTip }) {
  if (!route || getAscentStatus(route.id) !== 'top') return false;
  const cleanVid = String(videoUrl || '').trim();
  if (cleanVid && !isValidBetaVideoUrl(cleanVid)) {
    showToast(t('save.betaUrlInvalid'), 2400);
    return false;
  }
  const cleanTip = String(betaTip || '').trim().slice(0, 140);
  const nextRec = Boolean(recommend);
  const nextFelt = typeof feltGrade === 'number' ? feltGrade : null;

  const asc = state.ascents[route.id];
  const prevRec = Boolean(asc.recommend);
  const prevFelt = typeof asc.feltGrade === 'number' ? asc.feltGrade : null;

  asc.recommend = nextRec;
  asc.feltGrade = nextFelt;
  asc.videoUrl = sanitizeBetaVideoUrl(cleanVid);
  asc.betaTip = cleanTip;
  asc.updatedAt = Date.now();
  asc._dirty = true;
  saveLocalAscents();

  // Optimistic local aggregate update
  route.recommendCount = Math.max(0, Number(route.recommendCount || 0) + ((nextRec ? 1 : 0) - (prevRec ? 1 : 0)));
  route.feltGradeCount = Math.max(0, Number(route.feltGradeCount || 0) + ((nextFelt !== null ? 1 : 0) - (prevFelt !== null ? 1 : 0)));
  route.feltGradeSum = Math.max(0, Number(route.feltGradeSum || 0) + ((nextFelt ?? 0) - (prevFelt ?? 0)));

  renderClimbView();
  renderRouteLists();
  showToast(t('feedback.savedToast'), 1800);

  if (isCloudReady()) {
    await enqueueAscentOp(route.id, async () => {
      const session = await ensureCloudAuth();
      if (!session) return;
      state.authSession = session;
      const me = getCurrentIdentity();
      const res = await syncAscentToCloud(route, 'top', 'top', {
        climberName: me.hasCustomName ? me.name : '',
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        photo: me.photo,
        heightCm: me.heightCm,
        flash: Boolean(asc.flash),
        recommend: nextRec,
        feltGrade: nextFelt,
        videoUrl: asc.videoUrl,
        betaTip: cleanTip,
        allowFaClaim: false,
      });
      if (res && state.ascents[route.id]) {
        state.ascents[route.id]._dirty = false;
        state.ascents[route.id]._syncedUid = session.uid;
        if ('sendPublished' in res) state.ascents[route.id]._sendPublished = Boolean(res.sendPublished);
        saveLocalAscents();
        if (typeof res.recommendCount === 'number') route.recommendCount = res.recommendCount;
        if (typeof res.feltGradeSum === 'number') route.feltGradeSum = res.feltGradeSum;
        if (typeof res.feltGradeCount === 'number') route.feltGradeCount = res.feltGradeCount;
        renderClimbView();
      } else {
        showToast(t('toast.syncOfflinePending'), 2200);
      }
    });
  }
  return true;
}

async function toggleAscent(kind, evt = null) {
  const route = getActiveRoute();
  if (!route) return;

  if (evt?.currentTarget) setButtonFloodOrigin(evt.currentTarget, evt);

  const prev = getAscentStatus(route.id);
  let next = prev;

  if (kind === 'zone') {
    if (prev === 'top') {
      showToast(t('toast.alreadyTopped'), 1800);
      return;
    }
    next = prev === 'zone' ? 'none' : 'zone';
  } else if (kind === 'top') {
    next = prev === 'top' ? 'none' : 'top';
  }

  const me = getCurrentIdentity();

  // Accidental chalky-hand un-top protection for Podium spots (always) & historical cloud tops (> 5m)
  if (prev === 'top' && next !== 'top') {
    const myPodiumRank = getUserPodiumRank(route, me.uid);
    const toppedAtMs = toEpochMs(state.ascents[route.id]?.toppedAt);
    const isHistoricalCloudTop = route.source === 'cloud' && toppedAtMs > 0 && (Date.now() - toppedAtMs) > 5 * 60_000;
    if (myPodiumRank > 0) {
      const rankLabel = formatPodiumLabel(myPodiumRank, { short: false });
      const ok = await confirmAction({
        title: t('confirm.removePodiumTitle', { rank: rankLabel }),
        desc: t('confirm.removePodiumDesc', { rank: rankLabel, name: route.name }),
        okLabel: t('confirm.removeTopOk'),
        cancelLabel: t('confirm.keepTop'),
      });
      if (!ok) return;
    } else if (isHistoricalCloudTop) {
      const ok = await confirmAction({
        title: t('confirm.removeTopTitle'),
        desc: t('confirm.removeTopDesc', { name: route.name }),
        okLabel: t('confirm.removeTopOk'),
        cancelLabel: t('confirm.keepTop'),
      });
      if (!ok) return;
    }
  }

  haptic(next === 'top' ? [14, 34, 20] : 12);
  const existingAsc = state.ascents[route.id] || {};
  const prevFlash = Boolean(existingAsc.flash);
  const nextFlash = next === 'top' ? prevFlash : false;
  const nowMs = Date.now();
  state.ascents[route.id] = {
    routeId: route.id,
    status: next,
    flash: nextFlash,
    recommend: next === 'top' ? Boolean(existingAsc.recommend) : false,
    feltGrade: next === 'top' && typeof existingAsc.feltGrade === 'number' ? existingAsc.feltGrade : null,
    videoUrl: next === 'top' ? (existingAsc.videoUrl || '') : '',
    betaTip: next === 'top' ? (existingAsc.betaTip || '') : '',
    gradeIndex: route.gradeIndex,
    grade: route.grade,
    category: route.category === 'gym' ? 'gym' : 'custom',
    zonedAt: next === 'zone' || next === 'top' ? (toEpochMs(existingAsc.zonedAt) || nowMs) : null,
    toppedAt: next === 'top' ? (prev === 'top' ? (toEpochMs(existingAsc.toppedAt) || nowMs) : nowMs) : null,
    updatedAt: nowMs,
    routeName: route.name || '',
    routeFocus: route.focus || 'wall_D',
    routeSetterName: route.setterName || '',
    tapeColor: sanitizeHexColor(route.tapeColor),
    tapeLabel: route.tapeLabel || '',
    _dirty: true,
    _syncedUid: existingAsc._syncedUid || '',
    _sendPublished: Boolean(existingAsc._sendPublished && next !== 'none'),
  };
  saveLocalAscents();

  // Staggered Double Concentric 3D Wall Hold Echo!
  if (next === 'top') {
    const topHoldId = Object.entries(route.holds || {}).find(([, r]) => r === 'top')?.[0];
    if (topHoldId) fireHoldShockwave(topHoldId, '#1B7D49', true);
  } else if (next === 'zone') {
    const zoneHoldId = Object.entries(route.holds || {}).find(([, r]) => r === 'zone')?.[0];
    if (zoneHoldId) fireHoldShockwave(zoneHoldId, '#6D28D9', true);
  }

  const eligibleForFa = route.source === 'cloud' && (me.isLinked || me.hasCustomName);
  let fas = Array.isArray(route.firstAscents) ? [...route.firstAscents] : [];
  let claimedRank = 0;

  if (prev !== 'top' && next === 'top') {
    route.topCount = (route.topCount || 0) + 1;
    if (eligibleForFa && fas.length < 3 && !fas.some((e) => e.uid === me.uid)) {
      fas.push({
        uid: me.uid,
        name: me.name,
        photo: me.photo,
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        at: nowMs,
      });
      route.firstAscents = fas;
      claimedRank = fas.length;
    }
  } else if (prev === 'top' && next !== 'top') {
    route.topCount = Math.max(0, (route.topCount || 0) - 1);
    route.firstAscents = fas.filter((e) => e.uid !== me.uid);
    state.routeMyRank.delete(route.id);
    if (existingAsc.recommend) route.recommendCount = Math.max(0, Number(route.recommendCount || 0) - 1);
    if (typeof existingAsc.feltGrade === 'number') {
      route.feltGradeCount = Math.max(0, Number(route.feltGradeCount || 0) - 1);
      route.feltGradeSum = Math.max(0, Number(route.feltGradeSum || 0) - existingAsc.feltGrade);
    }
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
    if (route.source === 'cloud' && !me.isLinked && !me.hasCustomName) {
      const podiumOpen = (route.firstAscents?.length || 0) < 3;
      showToast(t('toast.topped', { name: route.name, badge: '' }), 3600, {
        actionLabel: podiumOpen ? t('toast.actionClaim') : t('toast.actionAddName'),
        onAction: () => openAscentsModal(route, { focusClaim: true }),
      });
    } else {
      const badge = claimedRank === 1
        ? t('toast.toppedBadgeFa')
        : claimedRank === 2
          ? t('toast.toppedBadge2nd')
          : claimedRank === 3
            ? t('toast.toppedBadge3rd')
            : '';
      showToast(t('toast.topped', { name: route.name, badge }), 2400);
    }
  } else if (next === 'zone') {
    showToast(t('toast.zoned', { name: route.name }), 1500);
  } else {
    showToast(t('toast.clearedAscent'), 1200);
  }

  if (isCloudReady()) {
    await enqueueAscentOp(route.id, async () => {
      const session = await ensureCloudAuth();
      if (!session) return;
      state.authSession = session;
      const curMe = getCurrentIdentity();
      const res = await syncAscentToCloud(route, prev, next, {
        climberName: curMe.hasCustomName ? curMe.name : '',
        avatarColor: curMe.avatarColor,
        avatarIcon: curMe.avatarIcon,
        photo: curMe.photo,
        heightCm: curMe.heightCm,
        flash: nextFlash,
        recommend: state.ascents[route.id]?.recommend,
        feltGrade: state.ascents[route.id]?.feltGrade,
        videoUrl: state.ascents[route.id]?.videoUrl,
        betaTip: state.ascents[route.id]?.betaTip,
        allowFaClaim: eligibleForFa,
      });
      // FIX-5: Only clear `_dirty` when cloud write ACTUALLY succeeded (`res !== null`)!
      if (res && state.ascents[route.id]) {
        state.ascents[route.id]._dirty = false;
        state.ascents[route.id]._syncedUid = session.uid;
        if ('sendPublished' in res) state.ascents[route.id]._sendPublished = Boolean(res.sendPublished);
        saveLocalAscents();
        if (typeof res.topCount === 'number') {
          route.topCount = res.topCount;
          route.zoneCount = res.zoneCount;
          if (res.firstAscents) route.firstAscents = res.firstAscents;
          if (typeof res.recommendCount === 'number') route.recommendCount = res.recommendCount;
          if (typeof res.feltGradeSum === 'number') route.feltGradeSum = res.feltGradeSum;
          if (typeof res.feltGradeCount === 'number') route.feltGradeCount = res.feltGradeCount;
          if (res.claimedRank > 0) {
            state.routeMyRank.set(route.id, { rank: res.claimedRank, total: res.topCount, atMs: nowMs });
          }
          renderClimbView();
          renderRouteLists();
          renderAccountModalStats();
        }
        syncMyPublicProfileQuietly();
      } else if (!res) {
        showToast(t('toast.syncOfflinePending'), 2400);
      }
    });
  }
}

async function toggleFlash() {
  const route = getActiveRoute();
  if (!route || getAscentStatus(route.id) !== 'top') return;
  const nextFlash = !isRouteFlashed(route.id);
  state.ascents[route.id].flash = nextFlash;
  state.ascents[route.id].updatedAt = Date.now();
  state.ascents[route.id]._dirty = true;
  saveLocalAscents();
  haptic(10);
  renderClimbView();
  renderRouteLists();
  renderAccountModalStats();
  showToast(nextFlash ? t('toast.flashOn') : t('toast.flashOff'), 1500);

  if (isCloudReady()) {
    await enqueueAscentOp(route.id, async () => {
      const session = await ensureCloudAuth();
      if (!session) return;
      state.authSession = session;
      const me = getCurrentIdentity();
      const asc = state.ascents[route.id];
      const res = await syncAscentToCloud(route, 'top', 'top', {
        climberName: me.hasCustomName ? me.name : '',
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        photo: me.photo,
        heightCm: me.heightCm,
        flash: nextFlash,
        recommend: asc?.recommend,
        feltGrade: asc?.feltGrade,
        videoUrl: asc?.videoUrl,
        betaTip: asc?.betaTip,
        allowFaClaim: false,
      });
      if (res && state.ascents[route.id]) {
        state.ascents[route.id]._dirty = false;
        state.ascents[route.id]._syncedUid = session.uid;
        if ('sendPublished' in res) state.ascents[route.id]._sendPublished = Boolean(res.sendPublished);
        saveLocalAscents();
      } else if (!res) {
        showToast(t('toast.syncOfflinePending'), 2200);
      }
    });
  }
}

// ============================================================================
// UI RENDERING: CATALOG, INDEPENDENT UNSENT + SORT, CLIMB VIEW & SOCIAL SHEETS
// ============================================================================
function renderFilterChipsForTab(category, containerId) {
  const el = document.getElementById(containerId);
  const activeFilter = state.gradeFilters[category] || 'all';
  const exactG = state.exactGradeFilter[category];
  const unsentOn = Boolean(state.unsentOnly[category]);
  const faOn = Boolean(state.faOpenOnly[category]);
  const projOn = Boolean(state.projectsOnly[category]);
  const isV = state.prefs.gradeScale === 'jp_v';
  const filters = [
    { id: 'all', label: t('browse.filterAny') },
    { id: 'beg', label: isV ? '8–6級 (VB–V1)' : '8–6級' },
    { id: 'mid', label: isV ? '5–3級 (V2–V4)' : '5–3級' },
    { id: 'adv', label: isV ? '2–1級 (V5–V6)' : '2–1級' },
    { id: 'dan', label: isV ? '初段+ (V7+)' : '初段+' },
  ];
  el.innerHTML = '';
  const allClear = exactG === null && activeFilter === 'all' && !unsentOn && !faOn && !projOn && !(category === 'gym' && state.tapeColorFilter);
  for (const f of filters) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'filter-chip';
    b.textContent = f.label;
    b.setAttribute('aria-pressed', String(f.id === 'all' ? allClear : (exactG === null && activeFilter === f.id)));
    b.addEventListener('click', () => {
      state.exactGradeFilter[category] = null;
      state.gradeFilters[category] = f.id;
      if (f.id === 'all') {
        state.exactFilterOpen[category] = false;
        state.unsentOnly[category] = false;
        state.faOpenOnly[category] = false;
        state.projectsOnly[category] = false;
        if (category === 'gym') state.tapeColorFilter = null;
      }
      renderRouteLists();
    });
    el.appendChild(b);
  }

  // Progressive Exact-Grade / Tape Color toggle chip (0px extra row until tapped! IDEA-4)
  const exBtn = document.createElement('button');
  exBtn.type = 'button';
  exBtn.className = 'filter-chip';
  exBtn.textContent = exactG !== null && exactG !== undefined
    ? formatGradeText(getGradeInfo(exactG))
    : t('browse.filterExactBtn');
  exBtn.setAttribute('aria-pressed', String(Boolean(state.exactFilterOpen[category] || exactG !== null || (category === 'gym' && state.tapeColorFilter))));
  exBtn.addEventListener('click', () => {
    state.exactFilterOpen[category] = !state.exactFilterOpen[category];
    renderRouteLists();
  });
  el.appendChild(exBtn);

  const sep = document.createElement('span');
  sep.className = 'filter-sep';
  sep.setAttribute('aria-hidden', 'true');
  el.appendChild(sep);

  const uBtn = document.createElement('button');
  uBtn.type = 'button';
  uBtn.className = 'filter-chip';
  uBtn.textContent = t('browse.filterUnsent');
  uBtn.setAttribute('aria-pressed', String(unsentOn));
  uBtn.addEventListener('click', () => {
    state.unsentOnly[category] = !state.unsentOnly[category];
    renderRouteLists();
  });
  el.appendChild(uBtn);

  // ★ FA Open quick filter (IDEA-4)
  const faBtn = document.createElement('button');
  faBtn.type = 'button';
  faBtn.className = 'filter-chip is-fa-chip';
  faBtn.textContent = t('browse.filterFaOpen');
  faBtn.setAttribute('aria-pressed', String(faOn));
  faBtn.addEventListener('click', () => {
    state.faOpenOnly[category] = !state.faOpenOnly[category];
    renderRouteLists();
  });
  el.appendChild(faBtn);

  // 宿題 (Projects) quick filter — shown whenever user has >=1 project or active! (IDEA-5)
  if (state.projects.length > 0 || projOn) {
    const pBtn = document.createElement('button');
    pBtn.type = 'button';
    pBtn.className = 'filter-chip is-proj-chip';
    pBtn.textContent = t('browse.filterProjects');
    pBtn.setAttribute('aria-pressed', String(projOn));
    pBtn.addEventListener('click', () => {
      state.projectsOnly[category] = !state.projectsOnly[category];
      renderRouteLists();
    });
    el.appendChild(pBtn);
  }

  // Render progressive Exact-Grade / Tape Color sub-strip ONLY when open!
  const subWrap = document.getElementById(category === 'custom' ? 'exact-filter-custom-wrap' : 'exact-filter-gym-wrap');
  const subEl = document.getElementById(category === 'custom' ? 'exact-filter-custom' : 'exact-filter-gym');
  const subOpen = Boolean(state.exactFilterOpen[category]);
  setOpenAttr(subWrap, subOpen);
  if (subEl && subOpen) {
    subEl.innerHTML = '';
    for (const g of GRADES) {
      const gb = document.createElement('button');
      gb.type = 'button';
      gb.className = 'filter-chip';
      gb.textContent = isV ? `${g.short} ${g.vScale}` : g.short;
      gb.setAttribute('aria-pressed', String(exactG === g.idx));
      gb.addEventListener('click', () => {
        state.exactGradeFilter[category] = (state.exactGradeFilter[category] === g.idx) ? null : g.idx;
        renderRouteLists();
      });
      subEl.appendChild(gb);
    }
    if (category === 'gym') {
      const tSep = document.createElement('span');
      tSep.className = 'filter-sep';
      tSep.setAttribute('aria-hidden', 'true');
      subEl.appendChild(tSep);
      for (const tc of TAPE_COLORS) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'filter-chip is-tape-chip';
        tb.setAttribute('aria-pressed', String(state.tapeColorFilter.toLowerCase() === tc.hex.toLowerCase()));
        tb.innerHTML = `<span class="tape-dot" style="background:${tc.hex}" aria-hidden="true"></span><span>${escapeHtml(getTapeColorName(tc.id))}</span>`;
        tb.addEventListener('click', () => {
          state.tapeColorFilter = (state.tapeColorFilter.toLowerCase() === tc.hex.toLowerCase()) ? '' : tc.hex;
          renderRouteLists();
        });
        subEl.appendChild(tb);
      }
    }
  }
}

function renderSingleRouteList(category, listElId, filterElId) {
  renderFilterChipsForTab(category, filterElId);
  const ul = document.getElementById(listElId);
  ul.innerHTML = '';

  const filtered = getFilteredRoutesForTab(category);
  const wallScopedCount = state.routes.filter((r) => r.category === category && routeMatchesWall(r, state.wallFilter)).length;
  const countEl = document.getElementById(category === 'custom' ? 'count-custom' : 'count-gym');
  if (countEl) countEl.textContent = String(wallScopedCount);

  if (!filtered.length) {
    const li = document.createElement('li');
    li.className = 'empty-list-box';
    const hasWall = state.wallFilter !== 'overview';
    const hasSubFilter = (state.gradeFilters[category] || 'all') !== 'all'
      || state.exactGradeFilter[category] !== null
      || state.unsentOnly[category]
      || state.faOpenOnly[category]
      || state.projectsOnly[category]
      || Boolean(state.catalogSearch.trim())
      || (category === 'gym' && Boolean(state.tapeColorFilter));
    const catLabel = category === 'gym' ? t('browse.catGym') : t('browse.catCustom');
    const msg = hasWall
      ? t('browse.emptyWall', { cat: catLabel, wall: getWallLabel(state.wallFilter) })
      : t('browse.emptyFilter', { cat: catLabel });
    li.innerHTML = `<span>${escapeHtml(msg)}</span>`;
    if (hasWall || hasSubFilter) {
      const ctaRow = document.createElement('div');
      ctaRow.className = 'empty-cta-row';
      // FIX-9: Always offer Reset Filters when grade/search/unsent filter is active, alongside Show All Walls!
      if (hasSubFilter) {
        const resetF = document.createElement('button');
        resetF.type = 'button';
        resetF.className = 'btn-tonal';
        resetF.textContent = t('browse.resetFilters');
        resetF.addEventListener('click', () => {
          state.gradeFilters[category] = 'all';
          state.exactGradeFilter[category] = null;
          state.unsentOnly[category] = false;
          state.faOpenOnly[category] = false;
          state.projectsOnly[category] = false;
          state.tapeColorFilter = '';
          state.catalogSearch = '';
          const si = document.getElementById('catalog-search-input');
          if (si) si.value = '';
          renderRouteLists();
        });
        ctaRow.appendChild(resetF);
      }
      if (hasWall) {
        const allW = document.createElement('button');
        allW.type = 'button';
        allW.className = 'btn-tonal';
        allW.textContent = t('browse.showAllWalls');
        allW.addEventListener('click', () => {
          setWallFilter('overview', { fly: true });
        });
        ctaRow.appendChild(allW);
      }
      li.appendChild(ctaRow);
    }
    ul.appendChild(li);
    return;
  }

  const me = getCurrentIdentity();
  for (const r of filtered) {
    const g = getGradeInfo(r.gradeIndex);
    const st = getAscentStatus(r.id);
    const flashed = isRouteFlashed(r.id);
    const wallTxt = getWallLabel(r.focus);
    const holdN = Object.keys(r.holds || {}).length;
    const isFaOpen = r.source === 'cloud' && Number(r.topCount || 0) === 0;
    const recPart = Number(r.recommendCount || 0) > 0
      ? ` · ★${Number(r.recommendCount)}`
      : '';
    const sendsHtml = r.topCount > 0
      ? `${escapeHtml(formatTopCount(r.topCount, { lower: true }))}${escapeHtml(recPart)}`
      : isFaOpen
        ? `<span class="fa-open-cue">${escapeHtml(t('browse.faOpen'))}</span>`
        : escapeHtml(formatHoldCount(holdN));

    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'route-row-btn';

    const cleanTapeHex = sanitizeHexColor(r.tapeColor);
    const tapeDot = r.category === 'gym' && cleanTapeHex
      ? `<span class="tape-dot" style="background:${cleanTapeHex}" aria-hidden="true"></span>`
      : '';

    const myPodium = st === 'top' ? getUserPodiumRank(r, me.uid) : 0;
    let statusHtml = '';
    if (st === 'top') {
      if (myPodium >= 1 && myPodium <= 3) {
        const mLabel = formatPodiumLabel(myPodium, { short: true });
        statusHtml = `<span class="row-status-tag is-medal-${myPodium}">${escapeHtml(mLabel)}${flashed ? ' · ⚡' : ''}</span>`;
      } else if (flashed) {
        statusHtml = `<span class="row-status-tag is-flash">${escapeHtml(t('ascent.flashPill'))}</span>`;
      } else {
        statusHtml = `<span class="row-status-tag is-top">${escapeHtml(t('ascent.topped'))}</span>`;
      }
    } else if (st === 'zone') {
      statusHtml = `<span class="row-status-tag is-zone">${escapeHtml(t('ascent.zoned'))}</span>`;
    } else if (isRouteBookmarked(r.id)) {
      statusHtml = `<span class="row-status-tag">${escapeHtml(t('browse.filterProjects'))}</span>`;
    }

    const setterPart = (!isOfficialSetterRoute(r) && r.setterName)
      ? ` · ${escapeHtml(r.setterName)}`
      : '';
    const tapePart = r.category === 'gym' && r.tapeLabel ? ` · ${escapeHtml(r.tapeLabel)}` : '';

    btn.innerHTML = `
      <span class="route-row-main">
        <span class="grade-swatch ${g.cls}">${formatGradeHtml(g)}</span>
        <span class="route-row-text">
          <span class="route-row-name">${escapeHtml(r.name)}</span>
          <span class="route-row-sub">${tapeDot}${escapeHtml(wallTxt)}${tapePart}${setterPart} · ${sendsHtml}</span>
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
  const sortNames = {
    grade: t('browse.sort.grade'),
    newest: t('browse.sort.newest'),
    popular: t('browse.sort.popular'),
    rated: t('browse.sort.rated'),
  };
  const sortLbl = document.getElementById('catalog-sort-label');
  if (sortLbl) sortLbl.textContent = sortNames[state.sortBy] || t('browse.sort.grade');

  renderSingleRouteList('custom', 'route-list-custom', 'filter-custom');
  renderSingleRouteList('gym', 'route-list-gym', 'filter-gym');
  updateSpatialDockMorphLabel();
}

function buildRoleLegendItems(holdsMap) {
  const present = new Set(Object.values(holdsMap || {}));
  const items = [];
  if (present.has('start_l') || present.has('start_r')) {
    items.push({ color: 'var(--pin-start)', label: t('setter.legendLRStart') });
  } else if (present.has('start_2')) {
    items.push({ color: 'var(--pin-start)', label: t('setter.legendMatchStart') });
  } else if (present.has('start')) {
    items.push({ color: 'var(--pin-start)', label: t('setter.legendStart') });
  }
  if (present.has('hold')) items.push({ color: 'var(--pin-hold)', label: t('setter.legendHoldAny') });
  if (present.has('zone')) items.push({ color: 'var(--pin-zone)', label: t('setter.legendZone') });
  if (present.has('foot')) items.push({ color: 'var(--pin-foot)', label: t('setter.legendFoot') });
  if (present.has('hand')) items.push({ color: 'var(--pin-hand)', label: t('setter.legendHand') });
  if (present.has('top'))  items.push({ color: 'var(--pin-top)', label: t('setter.legendTop') });
  return items;
}

/** Render a chronological 3-column Horizontal Podium with muted Apple metallics */
function renderPodiumGrid(hostEl, route, entries, { compact = false, onOpenClimber = null, onOpenLeaderboard = null } = {}) {
  if (!hostEl) return;
  hostEl.innerHTML = '';

  const slots = [
    { rank: 1, label: t('podium.faShort'),  openLabel: t('podium.faOpen'),  cls: 'is-gold',   ring: 'is-ring-1' },
    { rank: 2, label: t('podium.2ndShort'), openLabel: t('podium.2ndOpen'), cls: 'is-silver', ring: 'is-ring-2' },
    { rank: 3, label: t('podium.3rdShort'), openLabel: t('podium.3rdOpen'), cls: 'is-bronze', ring: 'is-ring-3' },
  ];

  // Compact desktop card at 0 tops shows a single calm champagne-gold FA open callout
  if (compact && (!entries || entries.length === 0)) {
    const invite = document.createElement('button');
    invite.type = 'button';
    invite.className = 'podium-card is-gold';
    invite.style.gridColumn = '1 / -1';
    invite.style.flexDirection = 'row';
    invite.style.justifyContent = 'space-between';
    invite.style.padding = '0.58rem 0.78rem';
    invite.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:0.42rem;min-width:0;">
        <span class="podium-rank">${escapeHtml(t('podium.faShort'))}</span>
        <span class="podium-name">${escapeHtml(t('climb.faOpenTitle'))}</span>
      </span>
      <span class="podium-sub-tag">${escapeHtml(t('climb.beFirst'))}</span>
    `;
    invite.addEventListener('click', () => onOpenLeaderboard?.());
    hostEl.appendChild(invite);
    return;
  }

  for (let i = 0; i < 3; i++) {
    const slot = slots[i];
    const raw = entries?.[i];
    if (!raw || !raw.name) {
      const openEl = document.createElement('div');
      openEl.className = 'podium-card is-open';
      openEl.innerHTML = `
        <span class="podium-rank">${escapeHtml(slot.label)}</span>
        <span class="podium-name">${escapeHtml(slot.openLabel)}</span>
      `;
      hostEl.appendChild(openEl);
      continue;
    }

    const prof = getEffectiveProfileFor(raw.uid, {
      name: raw.name,
      photo: raw.photo || '',
      avatarColor: raw.avatarColor || '',
      avatarIcon: raw.avatarIcon || 'initials',
    });

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `podium-card ${slot.cls}`;
    card.innerHTML = `<span class="podium-rank">${escapeHtml(slot.label)}</span>`;

    const av = document.createElement('span');
    av.className = `avatar-dot ${compact ? 'is-xs' : 'is-sm'} ${slot.ring}`;
    av.setAttribute('aria-hidden', 'true');
    renderAvatarBadge(av, prof);
    card.appendChild(av);

    const nm = document.createElement('span');
    nm.className = 'podium-name';
    nm.textContent = prof.name;
    card.appendChild(nm);

    // Subtle secondary tag: Self-FA Setter cue, ⚡ Flash, or relative time
    const isSetter = Boolean(route.setterUid && raw.uid && raw.uid === route.setterUid);
    const sub = document.createElement('span');
    sub.className = 'podium-sub-tag';
    if (raw.flash) {
      sub.classList.add('is-flash-sub');
      sub.textContent = isSetter ? t('ascent.setterFlash') : t('ascent.flashPill');
    } else if (isSetter) {
      sub.textContent = t('ascent.setter');
    } else {
      const when = formatRelativeTime(raw.atMs || raw.at);
      sub.textContent = when || (compact ? '' : t('ascent.topped'));
    }
    if (sub.textContent) card.appendChild(sub);

    card.addEventListener('click', () => {
      if (raw.uid && onOpenClimber) onOpenClimber(raw.uid, prof);
      else onOpenLeaderboard?.();
    });
    hostEl.appendChild(card);
  }
}

function renderClimbView() {
  const r = getActiveRoute();
  if (!r) return;

  const g = getGradeInfo(r.gradeIndex);
  const st = getAscentStatus(r.id);
  const flashed = isRouteFlashed(r.id);
  const hasZone = routeHasZoneHold(r);
  const editable = canEditRoute(r);
  const wallTxt = getWallLabel(r.focus);
  const holdN = Object.keys(r.holds || {}).length;
  const notesText = r.notes || t('climb.defaultNotes');
  const isCloudRoute = r.source === 'cloud';
  const officialSetter = isOfficialSetterRoute(r);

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

  // Hydrated neutral Setter attribution (never gold; static for official Gym Circuit!)
  const me = getCurrentIdentity();
  const setterProf = officialSetter
    ? {
        name: t('climb.gymCircuit'),
        photo: '',
        avatarColor: '#57534E',
        avatarIcon: 'summit',
        useGooglePhoto: false,
      }
    : getEffectiveProfileFor(r.setterUid, {
        name: r.setterName || t('profile.climberFallback'),
        photo: r.setterPhoto || '',
        avatarColor: r.setterAvatarColor || '',
        avatarIcon: r.setterAvatarIcon || 'initials',
      });

  renderAvatarBadge(document.getElementById('mobile-setter-avatar'), setterProf);
  renderAvatarBadge(document.getElementById('desk-setter-avatar'), setterProf);
  const setterLabelTxt = officialSetter ? setterProf.name : t('climb.setBy', { name: setterProf.name });
  document.getElementById('mobile-setter-label').textContent = setterLabelTxt;

  const mobileSetterBtn = document.getElementById('mobile-setter-btn');
  const deskSetterBtn = document.getElementById('desk-setter-btn');
  const canInspectSetter = !officialSetter && Boolean(r.setterUid || r.setterName);
  mobileSetterBtn?.classList.toggle('is-static', !canInspectSetter);
  deskSetterBtn?.classList.toggle('is-static', !canInspectSetter);
  const mChev = document.getElementById('mobile-setter-chev');
  const dChev = document.getElementById('desk-setter-chev');
  if (mChev) mChev.hidden = !canInspectSetter;
  if (dChev) dChev.hidden = !canInspectSetter;

  // ---- Mobile Climb Deck Row 1 ----
  const mGrade = document.getElementById('mobile-climb-grade');
  mGrade.className = `grade-swatch ${g.cls}`;
  mGrade.innerHTML = formatGradeHtml(g);
  document.getElementById('mobile-climb-name').textContent = r.name;

  const cleanTapeHex = sanitizeHexColor(r.tapeColor) || '#16A34A';
  const tapeInline = r.category === 'gym' && r.tapeLabel
    ? `<span class="tape-dot" style="background:${cleanTapeHex}"></span>${escapeHtml(r.tapeLabel)} · `
    : '';
  document.getElementById('mobile-climb-meta').innerHTML =
    `${tapeInline}${escapeHtml(wallTxt)} · ${escapeHtml(setterLabelTxt)}`;
  document.getElementById('mobile-beta-notes').textContent = notesText;
  document.getElementById('mobile-beta-edit-btn').hidden = !editable;
  document.getElementById('mobile-drawer-foot').hidden = !editable;

  // Bookmark / Project state (IDEA-5)
  const bookmarked = isRouteBookmarked(r.id);
  for (const bId of ['climb-bookmark-btn', 'desk-bookmark-btn']) {
    const bEl = document.getElementById(bId);
    if (!bEl) continue;
    bEl.setAttribute('aria-pressed', String(bookmarked));
    const lbl = bookmarked ? t('climb.bookmarkSaved') : t('climb.bookmarkAdd');
    bEl.setAttribute('aria-label', lbl);
    bEl.setAttribute('title', lbl);
  }

  // ---- Verified Podium & Counts ----
  const fas = (Array.isArray(r.firstAscents) ? r.firstAscents : [])
    .filter((f) => f && f.name && f.name.toLowerCase() !== 'guest')
    .slice(0, 3);
  const mySt = getAscentStatus(r.id);
  const effTopCount = Math.max(Number(r.topCount || 0), mySt === 'top' ? 1 : 0);
  const effZoneCount = Math.max(Number(r.zoneCount || 0), mySt !== 'none' ? 1 : 0);
  const zoneOnlyCount = Math.max(0, effZoneCount - effTopCount);
  const myPodiumRank = mySt === 'top' ? getUserPodiumRank(r, me.uid) : 0;
  const cachedRankObj = state.routeMyRank.get(r.id);
  const myExactRank = myPodiumRank || (mySt === 'top' && cachedRankObj?.rank ? cachedRankObj.rank : 0);

  // ---- Mobile Climb Deck Row 2: 1-Tap Podium & Leaderboard Bar (Cloud Climbs ONLY!) ----
  const lbBar = document.getElementById('mobile-leaderboard-bar');
  const prevLbHidden = lbBar.hidden;
  lbBar.hidden = !isCloudRoute;
  if (isCloudRoute) {
    const lbLeft = document.getElementById('mobile-lb-left');
    const lbCount = document.getElementById('mobile-lb-count');
    lbLeft.innerHTML = '';
    lbCount.classList.remove('is-my-rank');

    if (fas.length === 0) {
      lbLeft.innerHTML = `<span class="mlb-fa-open">${escapeHtml(t('climb.faOpenBar'))}</span>`;
      lbCount.textContent = effTopCount > 0
        ? formatTopCount(effTopCount)
        : (zoneOnlyCount > 0 ? formatZoneCount(zoneOnlyCount) : t('climb.leaderboard'));
    } else {
      const stack = document.createElement('span');
      stack.className = 'podium-avatar-stack';
      stack.setAttribute('aria-hidden', 'true');
      const names = [];
      fas.forEach((f, i) => {
        const p = getEffectiveProfileFor(f.uid, f);
        names.push(p.name.split(/[\s\u3000]+/)[0]);
        const av = document.createElement('span');
        av.className = `avatar-dot is-xs is-ring-${i + 1}`;
        av.style.zIndex = String(3 - i);
        renderAvatarBadge(av, p);
        stack.appendChild(av);
      });
      lbLeft.appendChild(stack);

      const sum = document.createElement('span');
      sum.className = 'mlb-summary';
      const joinSpace = getLang() === 'ja' ? '' : ' ';
      if (fas.length === 1) {
        sum.innerHTML = `${escapeHtml(t('climb.faOneSummary', { name: names[0] }))}${joinSpace}<span class="mlb-dim">${escapeHtml(t('climb.secondOpenSuffix'))}</span>`;
      } else if (fas.length === 2) {
        const sep = getLang() === 'ja' ? '・' : ', ';
        sum.innerHTML = `${escapeHtml(names[0])}${sep}${escapeHtml(names[1])}${joinSpace}<span class="mlb-dim">${escapeHtml(t('climb.thirdOpenSuffix'))}</span>`;
      } else {
        sum.textContent = names.join(getLang() === 'ja' ? '・' : ', ');
      }
      lbLeft.appendChild(sum);

      if (myExactRank >= 4) {
        lbCount.classList.add('is-my-rank');
        lbCount.textContent = t('climb.yourRankCompact', { rank: myExactRank, total: effTopCount });
      } else {
        lbCount.textContent = formatTopCount(effTopCount);
      }
    }
  }
  if (prevLbHidden !== lbBar.hidden && !isDesktopLayout()) {
    updateCameraTargetOffset(false);
  }

  // ---- Desktop Inspector Hero, Above-the-Fold Leaderboard Card & Merged Beta/Holds Card ----
  const dGrade = document.getElementById('desk-climb-grade');
  dGrade.className = `grade-swatch is-lg ${g.cls}`;
  dGrade.innerHTML = formatGradeHtml(g);
  document.getElementById('desk-wall-tag').textContent = wallTxt;
  const dTape = document.getElementById('desk-tape-pill');
  if (r.category === 'gym' && r.tapeLabel) {
    dTape.hidden = false;
    dTape.innerHTML = `<span class="tape-dot" style="background:${cleanTapeHex}"></span><span>${escapeHtml(r.tapeLabel)}</span>`;
  } else {
    dTape.hidden = true;
  }
  const dOff = document.getElementById('desk-official-tag');
  if (dOff) dOff.hidden = !r.isOfficial;
  const dCons = document.getElementById('desk-consensus-tag');
  if (dCons) {
    const parts = [];
    if (Number(r.recommendCount || 0) > 0) parts.push(t('feedback.recommendCount', { n: Number(r.recommendCount) }));
    if (Number(r.feltGradeCount || 0) >= 2) {
      const avgIdx = Math.max(0, Math.min(11, Math.round(Number(r.feltGradeSum || 0) / Number(r.feltGradeCount))));
      parts.push(t('feedback.consensus', { grade: getGradeInfo(avgIdx).short }));
    }
    dCons.hidden = parts.length === 0;
    dCons.textContent = parts.join(' · ');
  }
  document.getElementById('desk-climb-name').textContent = r.name;
  document.getElementById('desk-climb-meta').textContent = `${setterLabelTxt} · ${formatHoldCount(holdN)}`;
  document.getElementById('desk-climb-notes').textContent = notesText;

  // Hold Key (merged cleanly inside #desk-beta-card)
  const legendItems = buildRoleLegendItems(r.holds);
  const legendHtml = legendItems.map((it) =>
    `<span class="legend-item"><span class="role-dot" style="background:${it.color}"></span><span>${escapeHtml(it.label)}</span></span>`
  ).join('');
  document.getElementById('desk-role-legend').innerHTML = legendHtml;
  document.getElementById('mobile-role-legend').innerHTML = legendHtml;
  const sep = document.getElementById('desk-legend-sep');
  if (sep) sep.hidden = legendItems.length === 0;

  // Above-the-Fold Desktop Leaderboard Card (Cloud climbs ONLY!)
  const deskLbCard = document.getElementById('desk-leaderboard-card');
  deskLbCard.hidden = !isCloudRoute;
  if (isCloudRoute) {
    const countTxt = effTopCount > 0
      ? `${formatTopCount(effTopCount)} ›`
      : (zoneOnlyCount > 0 ? `${formatZoneCount(zoneOnlyCount)} ›` : `${t('climb.viewAll')} ›`);
    document.getElementById('desk-sends-count').textContent = countTxt;

    renderPodiumGrid(document.getElementById('desk-podium-grid'), r, fas, {
      compact: true,
      onOpenClimber: (uid, prof) => openClimberModal(uid, prof, { fromRouteId: r.id }),
      onOpenLeaderboard: () => openAscentsModal(r),
    });

    const rankBtn = document.getElementById('desk-your-rank-btn');
    if (myExactRank >= 4) {
      const when = formatRelativeTime(toEpochMs(state.ascents[r.id]?.toppedAt));
      rankBtn.hidden = false;
      rankBtn.innerHTML = `<span>${t('climb.yourRankDesk', { rank: myExactRank })}${when ? ` · ${escapeHtml(when)}` : ''}</span><span>${escapeHtml(t('climb.view'))}</span>`;
    } else {
      rankBtn.hidden = true;
    }
  }

  // ---- Ascent Keys + Post-Top Morph (Zone->◆ + Topped · Rank + ⚡ Flash) ----
  const isTopped = st === 'top';
  const isZonedOnly = st === 'zone';
  document.getElementById('mobile-ascent-row')?.classList.toggle('is-topped-morph', isTopped);
  document.getElementById('desk-ascent-row')?.classList.toggle('is-topped-morph', isTopped);

  const earnedRankSuffix = isTopped
    ? (myPodiumRank > 0
      ? ` · ${formatPodiumLabel(myPodiumRank, { short: true })}`
      : (myExactRank >= 4 ? ` · #${myExactRank}` : ''))
    : '';

  for (const prefix of ['mobile', 'desk']) {
    const zBtn = document.getElementById(`${prefix}-btn-zone`);
    const tBtn = document.getElementById(`${prefix}-btn-top`);
    zBtn.hidden = !hasZone;
    zBtn.setAttribute('aria-pressed', String(isZonedOnly));
    zBtn.classList.toggle('is-implied-by-top', isTopped);
    const zAria = isTopped ? t('ascent.zoneImpliedAria') : (isZonedOnly ? t('ascent.zoned') : t('ascent.markZoneAria'));
    zBtn.setAttribute('aria-label', zAria);
    if (isTopped) zBtn.setAttribute('title', zAria);
    else zBtn.removeAttribute('title');
    document.getElementById(`${prefix}-zone-label`).textContent = (isZonedOnly || isTopped) ? t('ascent.zoned') : t('ascent.zone');

    tBtn.setAttribute('aria-pressed', String(isTopped));
    const topLblEl = document.getElementById(`${prefix}-top-label`);
    if (isTopped) {
      topLblEl.innerHTML = earnedRankSuffix
        ? `${escapeHtml(t('ascent.topped'))}<span class="top-rank-sub">${escapeHtml(earnedRankSuffix)}</span>`
        : escapeHtml(t('ascent.topped'));
    } else {
      topLblEl.textContent = hasZone ? t('ascent.top') : t('ascent.markTopped');
    }

    const flBtn = document.getElementById(`${prefix}-flash-btn`);
    if (flBtn) {
      flBtn.hidden = !isTopped;
      flBtn.setAttribute('aria-pressed', String(flashed));
      if (prefix === 'mobile') {
        flBtn.setAttribute('aria-label', flashed ? t('ascent.flashTapRemoveAria') : t('ascent.flashTapAddAria'));
      } else {
        const flLbl = document.getElementById('desk-flash-label');
        if (flLbl) flLbl.textContent = flashed ? t('ascent.flashTagged') : t('ascent.flashTag');
      }
    }
  }

  document.getElementById('pop-edit-btn').hidden = !editable;
  document.getElementById('pop-delete-btn').hidden = !editable;
  document.getElementById('pop-delete-sep').hidden = !editable;
  document.getElementById('desk-edit-btn').hidden = !editable;
  document.getElementById('desk-delete-btn').hidden = !editable;
  document.getElementById('pop-spotlight-label').textContent = state.spotlight ? t('hud.brightenWall') : t('hud.dimWall');

  // Render quiet Post-Top Feedback (IDEA-8) & Spoiler-Gated Community Beta Videos (IDEA-9)
  renderClimbFeedbackAndBeta(r);
}

function renderClimbFeedbackAndBeta(route) {
  const isTopped = getAscentStatus(route.id) === 'top';
  const asc = state.ascents[route.id] || {};
  const gInfo = getGradeInfo(route.gradeIndex);
  const softIdx = Math.max(0, route.gradeIndex - 1);
  const hardIdx = Math.min(11, route.gradeIndex + 1);

  for (const prefix of ['mobile', 'desk']) {
    const fbFold = document.getElementById(`${prefix}-feedback-fold`);
    const fbSum = document.getElementById(`${prefix}-feedback-summary`);
    const fbPanel = document.getElementById(`${prefix}-feedback-panel`);
    if (fbFold && fbSum && fbPanel) {
      fbFold.hidden = !isTopped;
      if (isTopped) {
        const hasAny = Boolean(asc.recommend || typeof asc.feltGrade === 'number' || asc.betaTip || asc.videoUrl);
        fbSum.textContent = hasAny ? t('feedback.toggleEdit') : t('feedback.toggleOpen');

        let curRec = Boolean(asc.recommend);
        let curFelt = typeof asc.feltGrade === 'number' ? asc.feltGrade : null;

        fbPanel.innerHTML = '';
        const row1 = document.createElement('div');
        row1.className = 'feedback-row';

        const recBtn = document.createElement('button');
        recBtn.type = 'button';
        recBtn.className = 'feedback-chip is-rec-chip';
        recBtn.setAttribute('aria-pressed', String(curRec));
        recBtn.textContent = `★ ${curRec ? t('feedback.recommended') : t('feedback.recommend')}`;
        recBtn.addEventListener('click', () => {
          curRec = !curRec;
          recBtn.setAttribute('aria-pressed', String(curRec));
          recBtn.textContent = `★ ${curRec ? t('feedback.recommended') : t('feedback.recommend')}`;
        });
        row1.appendChild(recBtn);

        const feltChoices = [
          ...(softIdx !== route.gradeIndex ? [{ idx: softIdx, label: `${t('feedback.soft')} (${getGradeInfo(softIdx).short})` }] : []),
          { idx: route.gradeIndex, label: t('feedback.feltKeep', { grade: gInfo.short }) },
          ...(hardIdx !== route.gradeIndex ? [{ idx: hardIdx, label: `${t('feedback.hard')} (${getGradeInfo(hardIdx).short})` }] : []),
        ];
        const feltBtns = [];
        for (const fc of feltChoices) {
          const fb = document.createElement('button');
          fb.type = 'button';
          fb.className = 'feedback-chip';
          fb.textContent = fc.label;
          fb.setAttribute('aria-pressed', String(curFelt === fc.idx));
          fb.addEventListener('click', () => {
            curFelt = (curFelt === fc.idx) ? null : fc.idx;
            feltBtns.forEach(({ btn, idx }) => btn.setAttribute('aria-pressed', String(curFelt === idx)));
          });
          feltBtns.push({ btn: fb, idx: fc.idx });
          row1.appendChild(fb);
        }
        fbPanel.appendChild(row1);

        const tipIn = document.createElement('input');
        tipIn.type = 'text';
        tipIn.className = 'text-input';
        tipIn.maxLength = 140;
        tipIn.placeholder = t('beta.tipPlaceholder');
        tipIn.value = asc.betaTip || '';
        fbPanel.appendChild(tipIn);

        const vidIn = document.createElement('input');
        vidIn.type = 'url';
        vidIn.className = 'text-input';
        vidIn.maxLength = 300;
        vidIn.placeholder = t('beta.videoPlaceholder');
        vidIn.value = asc.videoUrl || '';
        fbPanel.appendChild(vidIn);

        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-primary btn-full liquid-press';
        saveBtn.textContent = t('feedback.save');
        saveBtn.addEventListener('click', async () => {
          const ok = await savePostTopFeedback(route, {
            recommend: curRec,
            feltGrade: curFelt,
            videoUrl: vidIn.value,
            betaTip: tipIn.value,
          });
          if (ok) fbFold.open = false;
        });
        fbPanel.appendChild(saveBtn);
      }
    }

    // Spoiler-Gated Community Beta Videos & Tips (IDEA-9)
    const bvFold = document.getElementById(`${prefix}-beta-videos-fold`);
    const bvSum = document.getElementById(`${prefix}-beta-videos-summary`);
    const bvList = document.getElementById(`${prefix}-beta-videos-list`);
    if (bvFold && bvSum && bvList) {
      const hasSetterVid = Boolean(route.betaUrl);
      const isCloud = route.source === 'cloud' && isCloudReady();
      bvFold.hidden = !hasSetterVid && !isCloud;
      bvFold.open = false;
      bvSum.textContent = t('beta.spoilerBtn');
      bvList.innerHTML = '';

      bvFold.ontoggle = async () => {
        bvSum.textContent = bvFold.open ? t('beta.spoilerHide') : t('beta.spoilerBtn');
        if (!bvFold.open) return;
        bvList.innerHTML = `<div class="sub-meta">${escapeHtml(t('ascents.loading'))}</div>`;
        const items = [];
        if (route.betaUrl) {
          items.push({
            who: t('beta.setterVideo'),
            heightCm: null,
            tip: '',
            url: route.betaUrl,
          });
        }
        if (isCloud) {
          try {
            const sends = await fetchRouteSends(route.id, { status: 'top' });
            for (const s of sends) {
              if (s.videoUrl || s.betaTip) {
                const prof = getEffectiveProfileFor(s.uid, s);
                items.push({
                  who: prof.name,
                  heightCm: s.heightCm || state.profileCache.get(s.uid)?.heightCm || null,
                  tip: s.betaTip || '',
                  url: s.videoUrl || '',
                });
              }
            }
          } catch (_) {}
        }
        if (!items.length) {
          bvList.innerHTML = `<div class="sub-meta">${escapeHtml(t('beta.empty'))}</div>`;
          return;
        }
        bvList.innerHTML = '';
        for (const it of items) {
          const row = document.createElement('div');
          row.className = 'beta-video-item';
          const hTag = it.heightCm ? `<span class="sub-meta">${escapeHtml(t('profile.heightDisplay', { cm: it.heightCm }))}</span>` : '';
          const tipHtml = it.tip ? `<p class="beta-video-tip">${escapeHtml(it.tip)}</p>` : '';
          const linkHtml = it.url
            ? `<a class="beta-video-link" href="${escapeHtml(it.url)}" target="_blank" rel="noopener noreferrer">↗ ${escapeHtml(t('beta.watchVideo'))}</a>`
            : '';
          row.innerHTML = `<div class="beta-video-head"><span>${escapeHtml(it.who)}</span>${hTag}</div>${tipHtml}${linkHtml}`;
          bvList.appendChild(row);
        }
      };
    }
  }
}

// ============================================================================
// SMART WARM-UP LADDER & RANDOM UNSENT PICKER (IDEA-7)
// ============================================================================
function updateWarmupBanner() {
  const pill = document.getElementById('warmup-banner-pill');
  const txt = document.getElementById('warmup-banner-text');
  const active = state.warmupQueue.length > 0 && state.warmupIdx >= 0 && state.appMode === 'climb';
  if (txt && active) {
    txt.textContent = t('explore.warmupBanner', { idx: state.warmupIdx + 1, total: state.warmupQueue.length });
  }
  setVisible(pill, active);
}

function exitWarmupLadder() {
  state.warmupQueue = [];
  state.warmupIdx = -1;
  updateWarmupBanner();
}

function buildWarmupQueue(targetGradeIdx) {
  const wallEasiness = { wall_A: 0, wall_F: 1, wall_B: 2, wall_E: 3, wall_C: 4, wall_C_left: 4, wall_D_left: 5, wall_D_right: 5, wall_D: 6 };
  const pool = state.routes.filter((r) => r.gradeIndex <= targetGradeIdx);
  if (!pool.length) return [];
  // Build up to 5 progressive steps ending at targetGradeIdx (preferring unsent & gentler walls first!)
  const startG = Math.max(0, targetGradeIdx - 4);
  const chosen = [];
  const usedIds = new Set();
  for (let step = 0; step < 5; step++) {
    const wantG = Math.round(startG + (targetGradeIdx - startG) * (step / 4));
    const cands = pool
      .filter((r) => !usedIds.has(r.id))
      .sort((a, b) => {
        const da = Math.abs(a.gradeIndex - wantG);
        const db = Math.abs(b.gradeIndex - wantG);
        if (da !== db) return da - db;
        const ua = getAscentStatus(a.id) === 'top' ? 1 : 0;
        const ub = getAscentStatus(b.id) === 'top' ? 1 : 0;
        if (ua !== ub) return ua - ub;
        return (wallEasiness[a.focus] ?? 3) - (wallEasiness[b.focus] ?? 3);
      });
    if (cands[0]) {
      chosen.push(cands[0]);
      usedIds.add(cands[0].id);
    }
  }
  return chosen.sort((a, b) => (a.gradeIndex - b.gradeIndex) || ((wallEasiness[a.focus] ?? 3) - (wallEasiness[b.focus] ?? 3)));
}

function renderWarmupModalBody() {
  const grid = document.getElementById('warmup-grade-grid');
  const listEl = document.getElementById('warmup-preview-list');
  const startBtn = document.getElementById('warmup-start-btn');
  if (!grid || !listEl) return;

  grid.innerHTML = '';
  for (const g of GRADES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `grade-pick-btn ${g.cls}`;
    b.innerHTML = formatGradeHtml(g);
    b.setAttribute('aria-pressed', String(state.warmupTargetGrade === g.idx));
    b.addEventListener('click', () => {
      state.warmupTargetGrade = g.idx;
      renderWarmupModalBody();
    });
    grid.appendChild(b);
  }

  const queue = buildWarmupQueue(state.warmupTargetGrade);
  listEl.innerHTML = '';
  if (startBtn) startBtn.disabled = queue.length === 0;
  for (const r of queue) {
    const g = getGradeInfo(r.gradeIndex);
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="route-row-btn" style="cursor:default">
        <span class="route-row-main">
          <span class="grade-swatch ${g.cls}">${formatGradeHtml(g)}</span>
          <span class="route-row-text">
            <span class="route-row-name">${escapeHtml(r.name)}</span>
            <span class="route-row-sub">${escapeHtml(getWallLabel(r.focus))}</span>
          </span>
        </span>
      </div>`;
    listEl.appendChild(li);
  }
}

function openWarmupModal() {
  closePopoverAnimated(document.getElementById('catalog-explore-popover'));
  renderWarmupModalBody();
  document.getElementById('warmup-modal').showModal();
}

function pickRandomUnsentClimb() {
  closePopoverAnimated(document.getElementById('catalog-explore-popover'));
  const list = getFilteredRoutesForTab(state.activeTab).filter((r) => getAscentStatus(r.id) !== 'top');
  if (!list.length) {
    showToast(t('explore.randomEmpty'), 2000);
    return;
  }
  const pick = list[Math.floor(Math.random() * list.length)];
  exitWarmupLadder();
  haptic(10);
  enterClimbMode(pick, { fly: true });
  showToast(t('explore.randomToast', { name: pick.name }), 2000);
}

function stepClimb(delta) {
  const cur = getActiveRoute();
  if (!cur) return;
  if (state.warmupQueue.length > 0 && state.warmupIdx >= 0) {
    const nextIdx = state.warmupIdx + delta;
    if (nextIdx >= 0 && nextIdx < state.warmupQueue.length) {
      const nextR = state.routes.find((x) => x.id === state.warmupQueue[nextIdx]);
      if (nextR) {
        state.warmupIdx = nextIdx;
        haptic(8);
        enterClimbMode(nextR, { fly: true, slideDir: delta });
        updateWarmupBanner();
        return;
      }
    }
  }
  const list = getFilteredRoutesForTab(cur.category);
  const idx = list.findIndex((x) => x.id === cur.id);
  const next = list[idx + delta];
  if (next) {
    haptic(8);
    enterClimbMode(next, { fly: true, slideDir: delta });
  }
}

// ============================================================================
// SOCIAL SHEETS: CHRONOLOGICAL LEADERBOARD (TOPS | ZONES) & CLIMBER MINI-PROFILE
// ============================================================================
function disconnectRankObserver() {
  if (myRankObserver) {
    myRankObserver.disconnect();
    myRankObserver = null;
  }
}

async function activateAscentsTab(tabId, instant = false) {
  state.ascentsTab = tabId === 'zones' ? 'zones' : 'tops';
  const isZones = state.ascentsTab === 'zones';
  const tTops = document.getElementById('atab-tops');
  const tZones = document.getElementById('atab-zones');
  tTops.setAttribute('aria-selected', String(!isZones));
  tZones.setAttribute('aria-selected', String(isZones));
  document.getElementById('apanel-tops').hidden = isZones;
  document.getElementById('apanel-zones').hidden = !isZones;

  moveLiquidThumb(
    document.getElementById('ascents-tab-bar'),
    document.getElementById('ascents-tab-thumb'),
    isZones ? tZones : tTops,
    { instant }
  );

  // Lazy-fetch unranked Zones ONLY when user switches to Zones tab!
  const route = state.routes.find((r) => r.id === state.ascentsModalRouteId);
  if (isZones && route && state.ascentsZonesLoadedFor !== route.id) {
    await loadAscentsZonesTab(route);
  }
  syncAscentsStickyFooter(route);
}

async function loadAscentsZonesTab(route) {
  const loadingEl = document.getElementById('ascents-zones-loading');
  const listEl = document.getElementById('ascents-zones-list');
  const emptyEl = document.getElementById('ascents-zones-empty');
  listEl.hidden = true;
  emptyEl.hidden = true;
  loadingEl.hidden = route.source !== 'cloud';

  let zones = [];
  if (route.source === 'cloud' && isCloudReady()) {
    zones = await fetchRouteSends(route.id, { status: 'zone' });
    const pMap = await hydratePublicProfiles(zones.map((z) => z.uid));
    if (pMap?.size) {
      for (const [u, prof] of pMap.entries()) state.profileCache.set(u, prof);
    }
  }
  if (state.ascentsModalRouteId !== route.id) return;

  const me = getCurrentIdentity();
  const myAsc = state.ascents[route.id];
  if (myAsc?.status === 'zone' && (me.isLinked || me.hasCustomName) && !zones.some((z) => z.uid === me.uid)) {
    zones.push({
      uid: me.uid,
      routeId: route.id,
      name: me.name,
      photo: me.photo,
      avatarColor: me.avatarColor,
      avatarIcon: me.avatarIcon,
      status: 'zone',
      flash: false,
      atMs: toEpochMs(myAsc.zonedAt),
    });
  }
  zones.sort((a, b) => (a.atMs || 0) - (b.atMs || 0));
  state.ascentsZonesList = zones;
  state.ascentsZonesLoadedFor = route.id;
  loadingEl.hidden = true;
  renderAscentsZonesPane(route);
}

function renderAscentsZonesPane(route) {
  const listEl = document.getElementById('ascents-zones-list');
  const emptyEl = document.getElementById('ascents-zones-empty');
  const me = getCurrentIdentity();
  listEl.innerHTML = '';

  for (const item of state.ascentsZonesList) {
    const prof = getEffectiveProfileFor(item.uid, item);
    const isMe = Boolean(item.uid && item.uid === me.uid);
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ascent-person-btn${isMe ? ' is-me' : ''}`;

    const main = document.createElement('span');
    main.className = 'ascent-person-main';

    const av = document.createElement('span');
    av.className = 'avatar-dot is-sm';
    av.setAttribute('aria-hidden', 'true');
    renderAvatarBadge(av, prof);

    const txt = document.createElement('span');
    txt.className = 'ascent-person-text';
    const when = formatRelativeTime(item.atMs);
    txt.innerHTML = `
      <span class="ascent-person-name">${escapeHtml(prof.name)}</span>
      ${when ? `<span class="sub-meta">${escapeHtml(when)}</span>` : ''}
    `;
    main.append(av, txt);

    const trail = document.createElement('span');
    trail.className = 'ascent-person-trail';
    trail.innerHTML = `
      ${isMe ? `<span class="row-status-tag is-set">${escapeHtml(t('ascent.you'))}</span>` : ''}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
    `;
    btn.append(main, trail);
    btn.addEventListener('click', () => {
      handoffModal(document.getElementById('ascents-modal'), () => openClimberModal(item.uid, prof, { fromRouteId: route.id }));
    });
    li.appendChild(btn);
    listEl.appendChild(li);
  }

  listEl.hidden = state.ascentsZonesList.length === 0;
  emptyEl.hidden = state.ascentsZonesList.length > 0;
}

function syncAscentsStickyFooter(route, { myRowEl = null, myRank = 0, totalTops = 0, myAtMs = 0 } = {}) {
  disconnectRankObserver();
  const foot = document.getElementById('ascents-sticky-foot');
  const rankBar = document.getElementById('ascents-your-rank-bar');
  const claimForm = document.getElementById('ascents-claim-form');
  if (!foot || !rankBar || !claimForm || !route) return;

  const me = getCurrentIdentity();
  const mySt = getAscentStatus(route.id);
  const iAmUnnamedTopper = route.source === 'cloud' && mySt === 'top' && !me.isLinked && !me.hasCustomName;

  if (iAmUnnamedTopper) {
    foot.hidden = false;
    rankBar.hidden = true;
    claimForm.hidden = false;
    const podiumOpen = (state.ascentsTopsList.length || 0) < 3;
    document.getElementById('ascents-claim-sub').textContent = podiumOpen
      ? t('ascents.claimPodiumSub')
      : t('ascents.claimBoardSub');
    return;
  }

  claimForm.hidden = true;
  if (state.ascentsTab === 'tops' && myRank >= 4) {
    document.getElementById('ascents-your-rank-num').textContent = `#${myRank}`;
    const when = formatRelativeTime(myAtMs);
    document.getElementById('ascents-your-rank-text').textContent = totalTops > 50 && !myRowEl
      ? t('ascents.yourRankOf', { total: totalTops })
      : `${t('ascents.yourRank')}${when ? ` · ${when}` : ''}`;
    document.getElementById('ascents-your-rank-trail').textContent = myRowEl ? t('ascents.jumpUp') : '';
    rankBar.dataset.canScroll = myRowEl ? '1' : '0';
    rankBar.hidden = false;
    foot.hidden = false;

    if (myRowEl && typeof IntersectionObserver === 'function') {
      const scrollRoot = document.getElementById('ascents-scroll-body');
      myRankObserver = new IntersectionObserver((entries) => {
        const vis = entries[0]?.isIntersecting;
        foot.hidden = Boolean(vis);
      }, { root: scrollRoot, threshold: 0.65 });
      myRankObserver.observe(myRowEl);
    }
    return;
  }

  rankBar.hidden = true;
  foot.hidden = true;
}

function renderAscentsTopsPane(route) {
  if (!route) return;
  const zeroCallout = document.getElementById('ascents-zero-callout');
  const podiumEl = document.getElementById('ascents-podium');
  const listHead = document.getElementById('ascents-list-head');
  const listEl = document.getElementById('ascents-list');
  const emptyEl = document.getElementById('ascents-empty-note');

  const tops = state.ascentsTopsList;
  const me = getCurrentIdentity();
  const totalCloudTops = Math.max(Number(route.topCount || 0), tops.length);

  if (tops.length === 0) {
    zeroCallout.hidden = false;
    podiumEl.hidden = true;
    listHead.hidden = true;
    listEl.hidden = true;
    emptyEl.hidden = true;
    document.getElementById('ascents-zero-sub').textContent = route.source === 'cloud'
      ? (totalCloudTops > 0
        ? t('ascents.zeroAnon', { tops: formatTopCount(totalCloudTops, { lower: true }) })
        : t('ascents.zeroNone'))
      : t('ascents.zeroStarter');
    syncAscentsStickyFooter(route);
    return;
  }

  zeroCallout.hidden = true;
  podiumEl.hidden = false;
  renderPodiumGrid(podiumEl, route, tops.slice(0, 3), {
    compact: false,
    onOpenClimber: (uid, prof) => {
      handoffModal(document.getElementById('ascents-modal'), () => openClimberModal(uid, prof, { fromRouteId: route.id }));
    },
  });

  // Order of Completion strictly starts at #4 (zero duplication of #1-#3!)
  const rest = tops.slice(3);
  listEl.innerHTML = '';
  let myRowEl = null;
  let myRank = 0;
  let myAtMs = 0;

  const myTopIdx = tops.findIndex((t) => t.uid && t.uid === me.uid);
  if (myTopIdx >= 0) {
    myRank = myTopIdx + 1;
    myAtMs = tops[myTopIdx].atMs || 0;
    state.routeMyRank.set(route.id, { rank: myRank, total: totalCloudTops, atMs: myAtMs });
  }

  if (rest.length > 0) {
    listHead.hidden = false;
    document.getElementById('ascents-list-range').textContent = `#4–${tops.length}`;
    listEl.hidden = false;
    rest.forEach((item, i) => {
      const rank = i + 4;
      const prof = getEffectiveProfileFor(item.uid, item);
      const isMe = Boolean(item.uid && item.uid === me.uid);
      const isSetter = Boolean(route.setterUid && item.uid && item.uid === route.setterUid);

      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ascent-person-btn${isMe ? ' is-me' : ''}`;
      if (isMe) {
        btn.id = 'ascents-my-row';
        myRowEl = li;
      }

      const main = document.createElement('span');
      main.className = 'ascent-person-main';

      const rNum = document.createElement('span');
      rNum.className = 'ascent-rank-num';
      rNum.textContent = `#${rank}`;

      const av = document.createElement('span');
      av.className = 'avatar-dot is-sm';
      av.setAttribute('aria-hidden', 'true');
      renderAvatarBadge(av, prof);

      const txt = document.createElement('span');
      txt.className = 'ascent-person-text';
      const subBits = [];
      if (isSetter) subBits.push(t('ascent.setter'));
      const when = formatRelativeTime(item.atMs);
      if (when) subBits.push(when);
      txt.innerHTML = `
        <span class="ascent-person-name">${escapeHtml(prof.name)}</span>
        ${subBits.length ? `<span class="sub-meta">${escapeHtml(subBits.join(' · '))}</span>` : ''}
      `;
      main.append(rNum, av, txt);

      // NO repetitive "Topped" pill — ONLY ⚡ Flash and You!
      const trail = document.createElement('span');
      trail.className = 'ascent-person-trail';
      const tags = [];
      if (item.flash) tags.push(`<span class="row-status-tag is-flash">${escapeHtml(t('ascent.flashPill'))}</span>`);
      if (isMe) tags.push(`<span class="row-status-tag is-set">${escapeHtml(t('ascent.you'))}</span>`);
      trail.innerHTML = `${tags.join('')}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`;

      btn.append(main, trail);
      btn.addEventListener('click', () => {
        handoffModal(document.getElementById('ascents-modal'), () => openClimberModal(item.uid, prof, { fromRouteId: route.id }));
      });
      li.appendChild(btn);
      listEl.appendChild(li);
    });
  } else {
    listHead.hidden = true;
    listEl.hidden = true;
  }

  const anonDiff = Math.max(0, totalCloudTops - tops.length);
  if (anonDiff > 0) {
    emptyEl.hidden = false;
    // FIX-11: Don't falsely label #51+ finishers as "anonymous guests" when the top-50 list is full!
    emptyEl.textContent = tops.length >= 50
      ? t('climb.anonOthersCount', { n: anonDiff })
      : t('ascents.anonMore', { count: anonDiff, s: anonDiff === 1 ? '' : 's' });
  } else {
    emptyEl.hidden = true;
  }

  // If user topped a popular climb (>50 tops) outside top-50 list, compute exact rank with 1 aggregation read!
  const myAsc = state.ascents[route.id];
  if (myRank === 0 && myAsc?.status === 'top' && (me.isLinked || me.hasCustomName) && tops.length >= 50 && route.source === 'cloud') {
    const myTs = toEpochMs(myAsc.toppedAt);
    fetchUserRouteRank(route.id, myTs).then((exactRank) => {
      if (exactRank && state.ascentsModalRouteId === route.id) {
        state.routeMyRank.set(route.id, { rank: exactRank, total: totalCloudTops, atMs: myTs });
        syncAscentsStickyFooter(route, { myRowEl: null, myRank: exactRank, totalTops: totalCloudTops, myAtMs: myTs });
        if (state.appMode === 'climb' && state.activeRouteId === route.id) renderClimbView();
      }
    }).catch(() => {});
  }

  syncAscentsStickyFooter(route, { myRowEl, myRank, totalTops: totalCloudTops, myAtMs });
}

async function handleAscentsInlineClaim(e) {
  e.preventDefault();
  const route = state.routes.find((r) => r.id === state.ascentsModalRouteId);
  const input = document.getElementById('ascents-claim-input');
  const submitBtn = document.getElementById('ascents-claim-submit');
  const cleanName = (input?.value || '').trim().slice(0, 32);
  if (!route || !cleanName) {
    input?.focus();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = t('ascents.claimingBtn');
  const prevGuestName = state.guestProfile.name;
  try {
    if (isCloudReady()) {
      const session = await ensureCloudAuth();
      if (session) state.authSession = session;
    }
    const me = getCurrentIdentity();
    let claimedOk = !isCloudReady();
    if (state.authSession && isCloudReady()) {
      await saveUserProfileToCloud({
        displayName: cleanName,
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        useGooglePhoto: me.useGooglePhoto,
        heightCm: me.heightCm,
        stats: computeMyProfileStats(),
      });
      const res = await claimOpenPodiumAfterNaming(route, {
        name: cleanName,
        photo: me.photo,
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        heightCm: me.heightCm,
        flash: isRouteFlashed(route.id),
      });
      if (res) {
        claimedOk = true;
        route.firstAscents = res.firstAscents;
        if (state.ascents[route.id]) {
          state.ascents[route.id]._sendPublished = true;
          saveLocalAscents();
        }
        const badge = res.claimedRank >= 1 && res.claimedRank <= 3
          ? formatPodiumLabel(res.claimedRank, { short: false })
          : t('ascents.claimedSpotLabel');
        showToast(t('ascents.claimedToast', { badge, name: cleanName }), 2600, { allowOverModal: true });
      }
    }
    if (claimedOk && !state.cloudUser) {
      state.guestProfile.name = cleanName;
      saveGuestProfile();
    } else if (!claimedOk) {
      state.guestProfile.name = prevGuestName;
      showToast(t('toast.syncOfflinePending'), 2400, { allowOverModal: true });
    }
    renderAccountUI();
    renderRouteLists();
    if (state.appMode === 'climb') renderClimbView();
    await openAscentsModal(route, { force: true });
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = t('ascents.claimBtn');
  }
}

async function openAscentsModal(route, { focusClaim = false, force = false } = {}) {
  if (!route) return;
  disconnectRankObserver();
  state.ascentsModalRouteId = route.id;
  state.ascentsTab = 'tops';
  state.ascentsTopsList = [];
  state.ascentsZonesList = [];
  state.ascentsZonesLoadedFor = null;

  const g = getGradeInfo(route.gradeIndex);
  const sw = document.getElementById('ascents-grade-swatch');
  sw.className = `grade-swatch ${g.cls}`;
  sw.innerHTML = formatGradeHtml(g);
  document.getElementById('ascents-modal-title').textContent = route.name;

  // Header Setter attribution chip (neutral, tappable for community setters)
  const officialSetter = isOfficialSetterRoute(route);
  const setterProf = officialSetter
    ? { name: t('climb.gymCircuit'), photo: '', avatarColor: '#57534E', avatarIcon: 'summit', useGooglePhoto: false }
    : getEffectiveProfileFor(route.setterUid, {
        name: route.setterName || t('profile.climberFallback'),
        photo: route.setterPhoto || '',
        avatarColor: route.setterAvatarColor || '',
        avatarIcon: route.setterAvatarIcon || 'initials',
      });
  renderAvatarBadge(document.getElementById('ascents-setter-avatar'), setterProf);
  document.getElementById('ascents-setter-name').textContent = officialSetter ? setterProf.name : t('climb.setBy', { name: setterProf.name });
  document.getElementById('ascents-setter-btn').classList.toggle('is-static', officialSetter);

  const mySt = getAscentStatus(route.id);
  const topCount = Math.max(Number(route.topCount || 0), mySt === 'top' ? 1 : 0);
  const zoneTotal = Math.max(Number(route.zoneCount || 0), mySt !== 'none' ? 1 : 0);
  const zoneOnlyCount = Math.max(0, zoneTotal - topCount);
  document.getElementById('ascents-modal-sub').textContent =
    `${formatTopCount(topCount)}${zoneOnlyCount ? ` · ${formatZoneCount(zoneOnlyCount)}` : ''}`;

  const tabBar = document.getElementById('ascents-tab-bar');
  tabBar.hidden = zoneOnlyCount === 0;
  document.getElementById('atab-tops-count').textContent = String(topCount);
  document.getElementById('atab-zones-count').textContent = String(zoneOnlyCount);

  document.getElementById('ascents-zero-callout').hidden = true;
  document.getElementById('ascents-podium').hidden = true;
  document.getElementById('ascents-list-head').hidden = true;
  document.getElementById('ascents-list').hidden = true;
  document.getElementById('ascents-empty-note').hidden = true;
  document.getElementById('ascents-sticky-foot').hidden = true;
  const loadingEl = document.getElementById('ascents-loading');
  loadingEl.hidden = route.source !== 'cloud';

  const dlg = document.getElementById('ascents-modal');
  if (!dlg.open) dlg.showModal();
  requestAnimationFrame(() => activateAscentsTab('tops', true));

  let topSends = [];
  if (route.source === 'cloud' && isCloudReady()) {
    topSends = await fetchRouteSends(route.id, { status: 'top', force });
  }
  if (state.ascentsModalRouteId !== route.id) return;

  // Merge verified FAs & current named local top if not yet returned
  const byUid = new Map();
  for (const s of topSends) byUid.set(s.uid, s);

  const me = getCurrentIdentity();
  const myAsc = state.ascents[route.id];
  if (myAsc?.status === 'top' && (me.isLinked || me.hasCustomName) && !byUid.has(me.uid)) {
    byUid.set(me.uid, {
      uid: me.uid,
      routeId: route.id,
      name: me.name,
      photo: me.photo,
      avatarColor: me.avatarColor,
      avatarIcon: me.avatarIcon,
      status: 'top',
      flash: Boolean(myAsc.flash),
      atMs: toEpochMs(myAsc.toppedAt),
    });
  }
  for (const f of (Array.isArray(route.firstAscents) ? route.firstAscents : [])) {
    if (f?.uid && !byUid.has(f.uid) && f.name && f.name.toLowerCase() !== 'guest') {
      byUid.set(f.uid, {
        uid: f.uid,
        routeId: route.id,
        name: f.name,
        photo: f.photo || '',
        avatarColor: f.avatarColor || '',
        avatarIcon: f.avatarIcon || 'initials',
        status: 'top',
        flash: false,
        atMs: toEpochMs(f.at),
      });
    }
  }

  // Strictly chronological completion order: earliest toppedAt first (#1 FA, #2, #3, #4...)!
  state.ascentsTopsList = [...byUid.values()].sort((a, b) => (a.atMs || Number.MAX_SAFE_INTEGER) - (b.atMs || Number.MAX_SAFE_INTEGER));

  // Hydrate live /profiles/{uid} for setter + top finishers (10-min cached!)
  if (route.source === 'cloud' && isCloudReady()) {
    const uids = [route.setterUid, ...state.ascentsTopsList.slice(0, 25).map((x) => x.uid)].filter(Boolean);
    const pMap = await hydratePublicProfiles(uids);
    if (pMap?.size) {
      for (const [u, prof] of pMap.entries()) state.profileCache.set(u, prof);
    }
    if (state.ascentsModalRouteId !== route.id) return;

    // Self-healing podium reconcile if chronological sends differ from route.firstAscents
    if (topSends.length > 0 && state.authSession) {
      reconcileRouteFirstAscents(route.id, topSends, route.firstAscents).then((repaired) => {
        if (repaired) {
          route.firstAscents = repaired;
          if (state.appMode === 'climb' && state.activeRouteId === route.id) renderClimbView();
          renderRouteLists();
        }
      }).catch(() => {});
    }
  }

  loadingEl.hidden = true;
  renderAscentsTopsPane(route);

  if (focusClaim && !document.getElementById('ascents-claim-form').hidden) {
    requestAnimationFrame(() => document.getElementById('ascents-claim-input')?.focus());
  }
}

function activateClimberTab(tabId, instant = false) {
  state.climberTab = tabId === 'sends' ? 'sends' : 'sets';
  const isSends = state.climberTab === 'sends';
  document.getElementById('ctab-sets').setAttribute('aria-selected', String(!isSends));
  document.getElementById('ctab-sends').setAttribute('aria-selected', String(isSends));
  document.getElementById('cpanel-sets').hidden = isSends;
  document.getElementById('cpanel-sends').hidden = !isSends;
  moveLiquidThumb(
    document.getElementById('climber-tab-bar'),
    document.getElementById('climber-tab-thumb'),
    document.getElementById(isSends ? 'ctab-sends' : 'ctab-sets'),
    { instant }
  );
}

function jumpToClimbFromModal(dlg, route) {
  closeModalAnimated(dlg);
  if (!routeMatchesWall(route, state.wallFilter)) {
    setWallFilter('overview', { fly: false, instantThumb: true });
  }
  if (state.gradeFilters[route.category] !== 'all' || state.unsentOnly[route.category]) {
    state.gradeFilters[route.category] = 'all';
    state.unsentOnly[route.category] = false;
  }
  activateCategoryTab(route.category, true);
  renderRouteLists();
  enterClimbMode(route, { fly: true });
}

function syncClimberPinButton(uid, displayName) {
  const pinBtn = document.getElementById('climber-pin-btn');
  if (!pinBtn) return;
  const me = getCurrentIdentity();
  const canPin = Boolean(uid && uid !== me.uid);
  pinBtn.hidden = !canPin;
  if (!canPin) return;
  const pinned = state.crewUids.includes(uid);
  pinBtn.setAttribute('aria-pressed', String(pinned));
  pinBtn.textContent = pinned ? t('crew.pinnedBtn') : t('crew.pinBtn');
  pinBtn.onclick = () => {
    const currentlyPinned = state.crewUids.includes(uid);
    if (currentlyPinned) {
      state.crewUids = state.crewUids.filter((id) => id !== uid);
      showToast(t('crew.unpinnedToast'), 1600, { allowOverModal: true });
    } else {
      if (state.crewUids.length >= 15) {
        showToast(t('crew.maxLimit'), 2200, { allowOverModal: true });
        return;
      }
      state.crewUids = [uid, ...state.crewUids];
      showToast(t('crew.pinnedToast', { name: displayName }), 1800, { allowOverModal: true });
    }
    haptic(8);
    saveGuestProfile();
    syncClimberPinButton(uid, displayName);
    renderCrewCard();
    if (isCloudReady()) {
      saveUserListsToCloud({ crewUids: state.crewUids, fallbackName: me.name }).catch(() => {});
    }
  };
}

async function openClimberModal(uid, fallbackInfo = {}, { fromRouteId = null } = {}) {
  const me = getCurrentIdentity();
  const isMe = Boolean(uid && uid === me.uid);
  state.climberProfileUid = uid || null;
  state.climberReturnToRouteId = fromRouteId;

  const backBtn = document.getElementById('climber-back-btn');
  backBtn.hidden = !fromRouteId;

  const displayName = (isMe ? me.name : fallbackInfo.name) || t('profile.climberFallback');
  document.getElementById('climber-modal-title').textContent = isMe ? t('climber.titleMe') : t('climber.title');
  document.getElementById('climber-name').textContent = displayName;
  document.getElementById('climber-role-sub').textContent = isMe ? t('climber.subMe') : t('climber.subOther');
  syncClimberPinButton(uid, displayName);
  renderAvatarBadge(document.getElementById('climber-avatar'), {
    name: displayName,
    photo: isMe ? me.photo : (fallbackInfo.photo || ''),
    avatarColor: isMe ? me.avatarColor : (fallbackInfo.avatarColor || ''),
    avatarIcon: isMe ? me.avatarIcon : (fallbackInfo.avatarIcon || 'initials'),
    useGooglePhoto: isMe ? me.useGooglePhoto : Boolean(fallbackInfo.photo),
  });

  // Populate Set Climbs immediately from loaded catalog!
  const setRoutes = state.routes.filter((r) =>
    (uid && r.setterUid === uid) ||
    (!uid && fallbackInfo.name && r.setterName === fallbackInfo.name)
  );
  const faCountLocal = uid
    ? state.routes.filter((r) => r.source === 'cloud' && r.firstAscents?.[0]?.uid === uid).length
    : 0;
  const secondCountLocal = uid
    ? state.routes.filter((r) => r.source === 'cloud' && r.firstAscents?.[1]?.uid === uid).length
    : 0;
  const thirdCountLocal = uid
    ? state.routes.filter((r) => r.source === 'cloud' && r.firstAscents?.[2]?.uid === uid).length
    : 0;

  document.getElementById('climber-sets').textContent = String(setRoutes.length);
  document.getElementById('climber-fas').textContent = String(faCountLocal);
  document.getElementById('climber-tops').textContent = isMe ? String(computeMyProfileStats().topCount) : '—';

  const medalRibbon = document.getElementById('climber-medal-ribbon');
  const renderClimberMedals = (flashes = 0) => {
    if (!medalRibbon) return;
    const pills = [];
    if (secondCountLocal > 0) pills.push(`<span class="trophy-pill is-silver">${escapeHtml(t('profile.trophy2nd', { n: secondCountLocal }))}</span>`);
    if (thirdCountLocal > 0) pills.push(`<span class="trophy-pill is-bronze">${escapeHtml(t('profile.trophy3rd', { n: thirdCountLocal }))}</span>`);
    if (flashes > 0) pills.push(`<span class="trophy-pill is-flash">${escapeHtml(t('profile.trophyFlash', { n: flashes, s: flashes === 1 ? '' : 'es' }))}</span>`);
    medalRibbon.innerHTML = pills.join('');
    medalRibbon.hidden = pills.length === 0;
  };
  renderClimberMedals(0);

  const setsList = document.getElementById('climber-sets-list');
  const setsEmpty = document.getElementById('climber-sets-empty');
  const dlg = document.getElementById('climber-modal');
  setsList.innerHTML = '';
  for (const r of setRoutes) {
    const g = getGradeInfo(r.gradeIndex);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'route-row-btn';
    b.innerHTML = `
      <span class="route-row-main">
        <span class="grade-swatch ${g.cls}">${formatGradeHtml(g)}</span>
        <span class="route-row-text">
          <span class="route-row-name">${escapeHtml(r.name)}</span>
          <span class="route-row-sub">${escapeHtml(getWallLabel(r.focus))} · ${escapeHtml(formatSendCount(r.topCount || 0))}</span>
        </span>
      </span>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>
    `;
    b.addEventListener('click', () => jumpToClimbFromModal(dlg, r));
    li.appendChild(b);
    setsList.appendChild(li);
  }
  setsList.hidden = setRoutes.length === 0;
  setsEmpty.hidden = setRoutes.length > 0;

  // Default to Recent Sends if they have 0 set climbs!
  activateClimberTab(setRoutes.length > 0 ? 'sets' : 'sends', true);

  const sendsLoading = document.getElementById('climber-sends-loading');
  const sendsList = document.getElementById('climber-sends-list');
  const sendsEmpty = document.getElementById('climber-sends-empty');
  sendsList.innerHTML = '';
  sendsList.hidden = true;
  sendsEmpty.hidden = true;
  sendsLoading.hidden = !(uid && isCloudReady());

  if (!dlg.open) dlg.showModal();
  requestAnimationFrame(() => activateClimberTab(state.climberTab, true));

  // Lazy-fetch public profile & recent sends in parallel
  let pubProfile = null;
  let recentSends = [];
  if (uid && isCloudReady()) {
    [pubProfile, recentSends] = await Promise.all([
      fetchPublicProfile(uid),
      fetchClimberRecentSends(uid),
    ]);
  }
  if (state.climberProfileUid !== uid) return;

  if (pubProfile) {
    const resolvedName = pubProfile.displayName || displayName;
    document.getElementById('climber-name').textContent = resolvedName;
    syncClimberPinButton(uid, resolvedName);
    renderAvatarBadge(document.getElementById('climber-avatar'), {
      name: resolvedName,
      photo: pubProfile.photoURL || '',
      avatarColor: pubProfile.avatarColor || '',
      avatarIcon: pubProfile.avatarIcon || 'initials',
      useGooglePhoto: pubProfile.useGooglePhoto,
    });
    document.getElementById('climber-tops').textContent = String(pubProfile.topCount || recentSends.filter((s) => s.status === 'top').length);
    document.getElementById('climber-fas').textContent = String(Math.max(faCountLocal, pubProfile.faCount || 0));
    const subBits = [];
    if (pubProfile.bestGradeIdx >= 0) {
      subBits.push(t('climber.subBest', { grade: formatGradeText(getGradeInfo(pubProfile.bestGradeIdx)) }));
    }
    if (pubProfile.heightCm) {
      subBits.push(t('profile.heightDisplay', { cm: pubProfile.heightCm }));
    }
    if (subBits.length) {
      document.getElementById('climber-role-sub').textContent = subBits.join(' · ');
    }
  } else {
    const topsInSends = recentSends.filter((s) => s.status === 'top').length;
    if (!isMe) document.getElementById('climber-tops').textContent = String(topsInSends);
  }

  // Fallback to local ascents if inspecting own public card
  if (isMe && !recentSends.length) {
    for (const [rid, a] of Object.entries(state.ascents)) {
      if (a.status === 'top' || a.status === 'zone') {
        recentSends.push({
          uid: me.uid,
          routeId: rid,
          status: a.status,
          flash: Boolean(a.flash),
          atMs: toEpochMs(a.status === 'top' ? a.toppedAt : a.zonedAt),
        });
      }
    }
    recentSends.sort((a, b) => (b.atMs || 0) - (a.atMs || 0));
  }

  sendsLoading.hidden = true;
  renderClimberMedals(recentSends.filter((s) => s.status === 'top' && s.flash).length);
  let shownSends = 0;
  for (const s of recentSends) {
    const r = state.routes.find((x) => x.id === s.routeId);
    if (!r) continue;
    shownSends++;
    const g = getGradeInfo(r.gradeIndex);
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'route-row-btn';
    const when = formatRelativeTime(s.atMs);
    const pRank = s.status === 'top' && uid ? getUserPodiumRank(r, uid) : 0;
    const badgeCls = pRank > 0
      ? `is-medal-${pRank}`
      : (s.status === 'top' ? (s.flash ? 'is-flash' : 'is-top') : 'is-zone');
    const badgeLbl = pRank > 0
      ? `${formatPodiumLabel(pRank, { short: true })}${s.flash ? ' · ⚡' : ''}`
      : (s.status === 'top' ? (s.flash ? t('ascent.flashPill') : t('ascent.topped')) : t('ascent.zoned'));
    b.innerHTML = `
      <span class="route-row-main">
        <span class="grade-swatch ${g.cls}">${formatGradeHtml(g)}</span>
        <span class="route-row-text">
          <span class="route-row-name">${escapeHtml(r.name)}</span>
          <span class="route-row-sub">${escapeHtml(getWallLabel(r.focus))}${when ? ` · ${escapeHtml(when)}` : ''}</span>
        </span>
      </span>
      <span class="row-status-tag ${badgeCls}">${escapeHtml(badgeLbl)}</span>
    `;
    b.addEventListener('click', () => jumpToClimbFromModal(dlg, r));
    li.appendChild(b);
    sendsList.appendChild(li);
  }
  sendsList.hidden = shownSends === 0;
  sendsEmpty.hidden = shownSends > 0;
}

async function handleDeleteActiveRoute() {
  const r = getActiveRoute();
  if (!r || !canEditRoute(r)) return;
  const ok = await confirmAction({
    title: t('confirm.deleteClimbTitle'),
    desc: t('confirm.deleteClimbDesc', { name: r.name }),
    okLabel: t('confirm.deleteOk'),
    cancelLabel: t('confirm.keep'),
  });
  if (!ok) return;

  // FIX-9 & FIX-11: Await cloud delete BEFORE mutating local catalog so failed deletes roll back cleanly!
  if (r.source === 'cloud') {
    if (!state.authSession || !isCloudReady()) {
      showToast(t('toast.deleteFailed'), 2800);
      return;
    }
    try {
      await deleteCloudRoute(r.id);
    } catch (err) {
      console.warn('Cloud route delete failed:', err);
      showToast(t('toast.deleteFailed'), 2800);
      return;
    }
  }

  const idx = state.routes.findIndex((x) => x.id === r.id);
  if (idx !== -1) state.routes.splice(idx, 1);
  rebuildHoldUsageMap();
  saveLocalRoutes();
  showToast(t('toast.deletedClimb', { name: r.name }));
  enterBrowseMode({ flyToCurrentWall: true, refreshList: true });
}

// ============================================================================
// ACCESSIBLE TABS WITH MERCURY THUMBS & WAI-ARIA ARROW KEYS
// ============================================================================
function wireTabKeyboardNav(tablistEl, tabEls, onActivate) {
  if (!tablistEl) return;
  tablistEl.addEventListener('keydown', (e) => {
    const idx = tabEls.findIndex((t) => t === document.activeElement);
    if (idx === -1) return;
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % tabEls.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + tabEls.length) % tabEls.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabEls.length - 1;
    if (next !== -1) {
      e.preventDefault();
      tabEls[next].focus();
      onActivate(next);
    }
  });
}

function activateCategoryTab(targetId, instant = false) {
  state.activeTab = targetId;
  const pairs = [
    ['custom', document.getElementById('tab-custom'), document.getElementById('panel-custom')],
    ['gym',    document.getElementById('tab-gym'),    document.getElementById('panel-gym')],
  ];
  let activeBtn = null;
  for (const [id, tab, panel] of pairs) {
    const selected = id === targetId;
    tab?.setAttribute('aria-selected', String(selected));
    if (selected) {
      activeBtn = tab;
      panel?.removeAttribute('hidden');
    } else {
      panel?.setAttribute('hidden', 'until-found');
    }
  }
  moveLiquidThumb(
    document.getElementById('category-tablist'),
    document.getElementById('category-tab-thumb'),
    activeBtn,
    { instant }
  );
}

function initCategoryTabs() {
  const tablist = document.getElementById('category-tablist');
  const items = [
    { id: 'custom', tab: document.getElementById('tab-custom'), panel: document.getElementById('panel-custom') },
    { id: 'gym',    tab: document.getElementById('tab-gym'),    panel: document.getElementById('panel-gym') },
  ];
  for (const item of items) {
    item.tab.addEventListener('click', () => activateCategoryTab(item.id, false));
    item.panel.addEventListener('beforematch', () => activateCategoryTab(item.id, true));
  }
  wireTabKeyboardNav(tablist, items.map((i) => i.tab), (idx) => activateCategoryTab(items[idx].id, false));
}

function activateProfileTab(tabId, instant = false) {
  state.profileTab = tabId === 'settings' ? 'settings' : 'logbook';
  const isSettings = state.profileTab === 'settings';
  const logBtn = document.getElementById('ptab-logbook');
  const setBtn = document.getElementById('ptab-settings');
  logBtn.setAttribute('aria-selected', String(!isSettings));
  setBtn.setAttribute('aria-selected', String(isSettings));
  document.getElementById('ppanel-logbook').hidden = isSettings;
  document.getElementById('ppanel-settings').hidden = !isSettings;

  moveLiquidThumb(
    document.getElementById('profile-tab-bar'),
    document.getElementById('profile-tab-thumb'),
    isSettings ? setBtn : logBtn,
    { instant }
  );

  if (isSettings) {
    requestAnimationFrame(() => {
      syncSettingsSegmentedThumbs(true);
    });
  }
}

function syncSettingsSegmentedThumbs(instant = true) {
  syncLangSegmentedControl(instant);
  moveLiquidThumb(
    document.getElementById('theme-seg-control'),
    document.getElementById('theme-seg-thumb'),
    document.querySelector(`#theme-seg-control button[data-theme-choice="${state.themePref}"]`),
    { instant }
  );
  moveLiquidThumb(
    document.getElementById('grade-scale-control'),
    document.getElementById('grade-scale-thumb'),
    document.querySelector(`#grade-scale-control button[data-grade-scale="${state.prefs.gradeScale}"]`),
    { instant }
  );
}

function activateProgressMode(mode, instant = false) {
  const valid = ['grades', 'walls', 'calendar'].includes(mode) ? mode : 'grades';
  state.logbookProgressMode = valid;
  const btns = {
    grades: document.getElementById('pmode-grades'),
    walls: document.getElementById('pmode-walls'),
    calendar: document.getElementById('pmode-calendar'),
  };
  const panes = {
    grades: document.getElementById('pview-grades'),
    walls: document.getElementById('pview-walls'),
    calendar: document.getElementById('pview-calendar'),
  };
  for (const k of ['grades', 'walls', 'calendar']) {
    btns[k]?.setAttribute('aria-selected', String(k === valid));
    if (panes[k]) panes[k].hidden = k !== valid;
  }
  if (valid === 'calendar') renderMonthlyCalendar();
  moveLiquidThumb(
    document.getElementById('progress-mode-bar'),
    document.getElementById('progress-mode-thumb'),
    btns[valid],
    { instant }
  );
}

function openProfileModal(tabId = 'logbook', { focusName = false } = {}) {
  renderAccountUI();
  syncPreferencesUI();
  activateProfileTab(tabId, true);
  const dlg = document.getElementById('account-modal');
  if (!dlg.open) dlg.showModal();
  requestAnimationFrame(() => {
    activateProfileTab(state.profileTab, true);
    activateProgressMode(state.logbookProgressMode, true);
    if (tabId === 'settings') {
      syncSettingsSegmentedThumbs(true);
      if (focusName && !isCoarsePointer()) document.getElementById('user-name-input')?.focus();
    }
  });
}

// ============================================================================
// CUSTOM CLIMBER BADGE, PREFERENCES, LOGBOOK PYRAMID & DATA PORTABILITY
// ============================================================================
function initBadgeCustomizer() {
  const colorHost = document.getElementById('badge-color-picker');
  const iconHost = document.getElementById('badge-icon-picker');
  if (!colorHost || !iconHost) return;

  colorHost.innerHTML = '';
  for (const c of BADGE_COLORS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'badge-color-opt';
    b.style.background = c.hex;
    b.dataset.badgeColor = c.hex;
    b.setAttribute('aria-label', t('settings.badgeColorOptAria', { name: getBadgeColorName(c.id) }));
    b.addEventListener('click', () => applyBadgeChange({ avatarColor: c.hex, useGooglePhoto: false }));
    colorHost.appendChild(b);
  }

  iconHost.innerHTML = '';
  for (const ic of BADGE_ICONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'badge-icon-opt';
    b.dataset.badgeIcon = ic.id;
    b.setAttribute('aria-label', t('settings.badgeIconOptAria', { name: getBadgeIconName(ic.id) }));
    b.innerHTML = ic.svg ? ic.svg : 'Aa';
    b.addEventListener('click', () => applyBadgeChange({ avatarIcon: ic.id, useGooglePhoto: false }));
    iconHost.appendChild(b);
  }
}

function renderBadgeCustomizerState() {
  const me = getCurrentIdentity();
  for (const b of document.querySelectorAll('#badge-color-picker [data-badge-color]')) {
    b.setAttribute('aria-pressed', String(b.dataset.badgeColor === me.avatarColor));
  }
  for (const b of document.querySelectorAll('#badge-icon-picker [data-badge-icon]')) {
    b.setAttribute('aria-pressed', String(b.dataset.badgeIcon === me.avatarIcon));
  }
  const photoRow = document.getElementById('use-google-photo-row');
  const photoCb = document.getElementById('pref-use-google-photo');
  if (photoRow && photoCb) {
    photoRow.hidden = !me.rawGooglePhoto;
    photoCb.checked = me.useGooglePhoto;
  }
  renderAvatarBadge(document.getElementById('settings-avatar-preview'), {
    name: me.hasCustomName ? me.name : 'Climber',
    photo: me.photo,
    avatarColor: me.avatarColor,
    avatarIcon: me.avatarIcon,
    useGooglePhoto: me.useGooglePhoto,
  });
}

function applyBadgeChange({ avatarColor, avatarIcon, useGooglePhoto } = {}) {
  if (avatarColor !== undefined) {
    state.guestProfile.avatarColor = avatarColor;
    if (state.cloudUser) state.cloudUser = { ...state.cloudUser, avatarColor };
  }
  if (avatarIcon !== undefined) {
    state.guestProfile.avatarIcon = avatarIcon;
    if (state.cloudUser) state.cloudUser = { ...state.cloudUser, avatarIcon };
  }
  if (typeof useGooglePhoto === 'boolean') {
    state.guestProfile.useGooglePhoto = useGooglePhoto;
    if (state.cloudUser) state.cloudUser = { ...state.cloudUser, useGooglePhoto };
  }
  saveGuestProfile();
  haptic(8);
  renderAccountUI();
  if (state.appMode === 'climb') renderClimbView();
  // Debounce cloud writes (1.5s) while climber explores colors & icons!
  clearTimeout(badgeSyncDebounceTimer);
  badgeSyncDebounceTimer = setTimeout(() => {
    badgeSyncDebounceTimer = null;
    syncMyPublicProfileQuietly();
  }, 1500);
}

function applyGradeScale(scale, persist = true) {
  const valid = scale === 'jp_v' ? 'jp_v' : 'jp';
  state.prefs.gradeScale = valid;
  if (persist) savePrefs();
  let activeBtn = null;
  for (const b of document.querySelectorAll('#grade-scale-control button')) {
    const isAct = b.dataset.gradeScale === valid;
    b.setAttribute('aria-pressed', String(isAct));
    if (isAct) activeBtn = b;
  }
  moveLiquidThumb(
    document.getElementById('grade-scale-control'),
    document.getElementById('grade-scale-thumb'),
    activeBtn,
    { instant: !persist }
  );
  renderRouteLists();
  renderAccountModalStats();
  if (state.appMode === 'climb') renderClimbView();
}

function syncPreferencesUI() {
  for (const b of document.querySelectorAll('#grade-scale-control button')) {
    b.setAttribute('aria-pressed', String(b.dataset.gradeScale === state.prefs.gradeScale));
  }
  const sp = document.getElementById('pref-spotlight');
  if (sp) sp.checked = Boolean(state.prefs.spotlight);
  const ol = document.getElementById('pref-outlines');
  if (ol) ol.checked = Boolean(state.prefs.browseOutlines);
  const sw = document.getElementById('pref-start-wall');
  if (sw) sw.value = state.prefs.startWall || 'overview';
  const hapRow = document.getElementById('pref-haptics-row');
  const hapCb = document.getElementById('pref-haptics');
  if (hapRow && hapCb) {
    hapRow.hidden = !supportsHaptics();
    hapCb.checked = Boolean(state.prefs.haptics);
  }
}

async function handleDisplayNameSubmit(e) {
  e.preventDefault();
  const input = document.getElementById('user-name-input');
  const hInput = document.getElementById('user-height-input');
  const raw = (input?.value || '').trim().slice(0, 32);
  const nextHeight = sanitizeHeightCm(hInput?.value);

  state.guestProfile.heightCm = nextHeight;
  if (state.cloudUser) {
    const clean = raw || state.cloudUser.googleName || 'Climber';
    state.cloudUser = { ...state.cloudUser, displayName: clean, heightCm: nextHeight };
  } else {
    state.guestProfile.name = raw;
  }
  saveGuestProfile();

  const me = getCurrentIdentity();
  if (isCloudReady() && (me.isLinked || me.hasCustomName)) {
    const session = await ensureCloudAuth();
    if (session) state.authSession = session;
    if (state.authSession) {
      await saveUserProfileToCloud({
        displayName: me.name,
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        useGooglePhoto: me.useGooglePhoto,
        heightCm: me.heightCm,
        stats: computeMyProfileStats(),
      });
    }
  }

  // Propagate updated display name to owned routes in ONE atomic writeBatch (0 retroactive send fanout!)
  for (const r of state.routes) {
    if (isRouteOwnedByMe(r)) {
      r.setterName = me.name;
      r.setterAvatarColor = me.avatarColor;
      r.setterAvatarIcon = me.avatarIcon;
    }
  }
  saveLocalRoutes();
  renderAccountUI();
  renderRouteLists();
  if (state.appMode === 'climb') renderClimbView();

  const tag = document.getElementById('name-saved-tag');
  if (tag) {
    tag.hidden = false;
    clearTimeout(nameSavedTimer);
    nameSavedTimer = setTimeout(() => { tag.hidden = true; }, 2200);
  }
  haptic(10);
  announce(t('toast.nameSavedAnnounce', { name: me.name }));

  if (state.authSession && isCloudReady() && (me.isLinked || me.hasCustomName)) {
    batchUpdateOwnedRoutesAuthor(state.routes, {
      setterName: me.name,
      setterPhoto: me.photo,
      setterAvatarColor: me.avatarColor,
      setterAvatarIcon: me.avatarIcon,
    }).catch(() => {});

    // Backfill ONLY unpublished anonymous sends (live /profiles/{uid} handles already-published renames!)
    const unpublished = Object.entries(state.ascents)
      .filter(([, a]) => (a.status === 'top' || a.status === 'zone') && !a._sendPublished)
      .slice(0, 12);
    for (const [rid, a] of unpublished) {
      const r = state.routes.find((x) => x.id === rid);
      if (r && r.source === 'cloud') {
        upsertPublicSendDoc(rid, {
          status: a.status,
          name: me.name,
          photo: me.photo,
          avatarColor: me.avatarColor,
          avatarIcon: me.avatarIcon,
          flash: Boolean(a.flash),
        }).then((ok) => {
          if (ok && state.ascents[rid]) {
            state.ascents[rid]._sendPublished = true;
            saveLocalAscents();
          }
        }).catch(() => {});
      }
    }
  }
}

async function triggerGoogleLinkFlow() {
  const iab = detectInAppBrowser();
  if (iab) {
    showToast(t('toast.inAppBrowserGoogle', { app: iab }), 4600, { allowOverModal: true });
    return;
  }

  const preferredNickname = (state.guestProfile.name || '').trim();
  const prevUidSnapshot = state.authSession?.isAnonymous ? state.authSession.uid : null;
  const anonOwnedRoutes = prevUidSnapshot
    ? state.routes.filter((r) => r.source === 'cloud' && !r.isOfficial && r.setterUid === prevUidSnapshot).map((r) => ({ ...r }))
    : [];
  const anonAscentsSnapshot = prevUidSnapshot
    ? Object.entries(state.ascents)
        .filter(([, a]) => a && (a.status === 'top' || a.status === 'zone'))
        .map(([rid, a]) => ({ rid, status: a.status, flash: Boolean(a.flash) }))
    : [];

  // Track which anon-owned routes were ACTUALLY deleted before switch so we NEVER create duplicate routes! (FIX-5)
  const deletedAnonRouteIds = new Set();
  isMergingGoogleAccount = true;
  try {
    const res = await linkOrSignInWithGoogle({
      preferredNickname,
      avatarColor: state.guestProfile.avatarColor,
      avatarIcon: state.guestProfile.avatarIcon,
      useGooglePhoto: state.guestProfile.useGooglePhoto,
      heightCm: state.guestProfile.heightCm,
      beforeMergedSwitch: async (anonUid) => {
        for (const item of anonAscentsSnapshot) {
          const r = state.routes.find((x) => x.id === item.rid && x.source === 'cloud');
          if (r) {
            try {
              const unRes = await syncAscentToCloud(r, item.status, 'none');
              if (unRes && typeof unRes.topCount === 'number') {
                r.topCount = unRes.topCount;
                r.zoneCount = unRes.zoneCount;
              }
            } catch (_) {}
          }
        }
        // Re-check LIVE post-cleanup counts so self-FA'd climbs now have 0 sends and delete cleanly! (FIX-5)
        for (const ar of anonOwnedRoutes) {
          const liveR = state.routes.find((x) => x.id === ar.id) || ar;
          if ((Number(liveR.topCount || 0) + Number(liveR.zoneCount || 0)) === 0) {
            try {
              await deleteCloudRoute(ar.id);
              deletedAnonRouteIds.add(ar.id);
            } catch (_) {}
          }
        }
        for (const item of anonAscentsSnapshot) {
          if (state.ascents[item.rid]) {
            state.ascents[item.rid]._dirty = true;
            state.ascents[item.rid]._syncedUid = '';
            state.ascents[item.rid]._sendPublished = false;
          }
        }
        if (state.ascentsSyncMeta.uid === anonUid) {
          state.ascentsSyncMeta = { uid: '', lastSyncAtMs: 0 };
        }
        saveLocalAscents();
        return deletedAnonRouteIds.size > 0;
      },
    });
    if (res?.user) {
      // Only clone routes that were actually cleaned up from prevAnonUid — zero duplicates!
      if (res.mode === 'merged' && deletedAnonRouteIds.size > 0) {
        for (const ar of anonOwnedRoutes) {
          if (!deletedAnonRouteIds.has(ar.id)) continue;
          try {
            const cloneDraft = {
              ...ar,
              source: 'local',
              setterUid: res.user.uid,
              setterName: res.user.displayName || preferredNickname || 'Climber',
              setterAvatarColor: res.user.avatarColor || state.guestProfile.avatarColor,
              setterAvatarIcon: res.user.avatarIcon || state.guestProfile.avatarIcon,
            };
            const newId = await saveCloudRoute(cloneDraft, cloneDraft.setterName);
            if (newId && state.ascents[ar.id]) {
              state.ascents[newId] = { ...state.ascents[ar.id], routeId: newId, _dirty: true };
              delete state.ascents[ar.id];
              saveLocalAscents();
            }
          } catch (_) {}
        }
      }
      isMergingGoogleAccount = false;
      await handleAuthSessionChange(res.user);
      syncMyPublicProfileQuietly();
      const msg = res.mode === 'linked'
        ? t('toast.googleLinked', { name: res.user.displayName })
        : res.mode === 'merged'
          ? t('toast.googleMerged', { name: res.user.displayName })
          : t('toast.googleSignedIn', { name: res.user.displayName });
      showToast(msg, 2800, { allowOverModal: true });
    }
  } catch (err) {
    if (err.code === 'auth/popup-closed-by-user') return;
    if (err.code === 'auth/in-app-browser') {
      showToast(t('toast.inAppBrowserGoogle', { app: err.inAppBrowser || 'In-App' }), 4600, { allowOverModal: true });
      return;
    }
    if (err.code === 'auth/unauthorized-domain') {
      showToast(t('toast.googleDomainErr'), 3800, { allowOverModal: true });
      return;
    }
    showToast(t('toast.googleErr'), 2800, { allowOverModal: true });
  } finally {
    isMergingGoogleAccount = false;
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

  document.getElementById('firebase-connect-fold').hidden = !(me.isAdmin || isAdminMode());
  const adminStudioGroup = document.getElementById('admin-studio-group');
  if (adminStudioGroup) adminStudioGroup.hidden = !me.isAdmin;
  const shareProfBtn = document.getElementById('profile-share-qr-btn');
  if (shareProfBtn) shareProfBtn.hidden = !(isCloudReady() && (me.isLinked || me.hasCustomName));
  const hIn = document.getElementById('user-height-input');
  if (hIn && document.activeElement !== hIn) {
    hIn.value = me.heightCm ? String(me.heightCm) : '';
  }
  syncSection.hidden = !configured;

  const badgeSpec = {
    name: me.hasCustomName ? me.name : 'Profile',
    photo: me.photo,
    avatarColor: me.avatarColor,
    avatarIcon: me.avatarIcon,
    useGooglePhoto: me.useGooglePhoto,
    fallbackChar: me.hasCustomName ? me.name.charAt(0).toUpperCase() : 'C',
  };
  renderAvatarBadge(topAvatar, { ...badgeSpec, fallbackChar: me.hasCustomName ? me.name.charAt(0).toUpperCase() : 'P' });
  renderAvatarBadge(modalAvatar, badgeSpec);

  if (user) {
    const firstWord = (me.name || t('profile.climberFallback')).split(/[\s\u3000]+/)[0];
    topLabel.textContent = firstWord;
    modalName.textContent = me.name;
    statusText.textContent = me.isAdmin ? t('profile.statusAdmin') : t('profile.statusSynced');
    statusText.classList.add('is-live');

    if (document.activeElement !== nameInput) {
      nameInput.value = me.name;
    }
    document.getElementById('settings-google-name').textContent = user.googleName || me.name;
    signedInBlock.hidden = false;
    signInBlock.hidden = true;
    guestRefresh.hidden = false;
  } else {
    topLabel.textContent = me.hasCustomName ? me.name : t('hud.profile');
    modalName.textContent = me.hasCustomName ? me.name : t('profile.guestName');

    statusText.textContent = isAnonCloud ? t('profile.statusAnonCloud') : t('profile.statusLocal');
    statusText.classList.toggle('is-live', isAnonCloud);

    if (document.activeElement !== nameInput) {
      nameInput.value = me.hasCustomName ? me.name : '';
    }
    signedInBlock.hidden = true;
    signInBlock.hidden = !configured;
    guestRefresh.hidden = !configured;
  }

  renderBadgeCustomizerState();
  renderAccountModalStats();
}

function renderGradePyramid(perGrade) {
  const host = document.getElementById('grade-pyramid-bars');
  if (!host) return false;

  const activeGrades = [...perGrade.entries()]
    .filter(([, c]) => (c.top + c.zone) > 0)
    .sort((a, b) => b[0] - a[0]); // Hardest grade on top!

  host.innerHTML = '';
  if (!activeGrades.length) {
    host.innerHTML = `<p class="sub-meta" style="margin:0.2rem 0;text-align:center;">${escapeHtml(t('profile.pyramidEmpty'))}</p>`;
    return false;
  }

  const maxTotal = Math.max(1, ...activeGrades.map(([, c]) => c.top + c.zone));
  for (const [gi, counts] of activeGrades) {
    const g = getGradeInfo(gi);
    const total = counts.top + counts.zone;
    const topPct = (counts.top / maxTotal) * 100;
    const zonePct = (counts.zone / maxTotal) * 100;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pyramid-row';
    btn.setAttribute('aria-pressed', String(state.logbookGradeFilter === gi));
    btn.innerHTML = `
      <span class="pyramid-grade">${escapeHtml(formatGradeText(g))}</span>
      <span class="pyramid-track">
        <span class="pyramid-fill-top" style="width:${topPct.toFixed(1)}%"></span>
        <span class="pyramid-fill-zone" style="width:${zonePct.toFixed(1)}%"></span>
      </span>
      <span class="pyramid-count">${total}</span>
    `;
    btn.addEventListener('click', () => {
      state.logbookGradeFilter = state.logbookGradeFilter === gi ? null : gi;
      haptic(6);
      renderAccountModalStats();
    });
    host.appendChild(btn);
  }
  return true;
}

function renderWallCoverageGrid() {
  const host = document.getElementById('wall-coverage-grid');
  if (!host) return;
  const sectors = [
    { key: 'wall_A', letter: 'A' },
    { key: 'wall_B', letter: 'B' },
    { key: 'wall_C', letter: 'C' },
    { key: 'wall_D', letter: 'D' },
    { key: 'wall_E', letter: 'E' },
    { key: 'wall_F', letter: 'F' },
  ];
  host.innerHTML = '';
  for (const s of sectors) {
    const wallRoutes = state.routes.filter((r) => routeMatchesWall(r, s.key));
    const total = wallRoutes.length;
    const topped = wallRoutes.filter((r) => getAscentStatus(r.id) === 'top').length;
    const pct = total > 0 ? Math.min(100, Math.round((topped / total) * 100)) : 0;
    const isComplete = total > 0 && topped >= total;
    const isActive = state.logbookWallFilter === s.key;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wall-cov-cell${isComplete ? ' is-complete' : ''}`;
    btn.setAttribute('aria-pressed', String(isActive));
    btn.setAttribute('aria-label', t('profile.wallCovAria', { wall: getWallLabel(s.key), topped, total }));
    btn.innerHTML = `
      <span class="wall-cov-letter">${s.letter}</span>
      <span class="wall-cov-bar"><span class="wall-cov-fill" style="width:${pct}%"></span></span>
      <span class="wall-cov-ratio">${topped}/${total}${isComplete ? ' ✓' : ''}</span>
    `;
    btn.addEventListener('click', () => {
      state.logbookWallFilter = state.logbookWallFilter === s.key ? null : s.key;
      haptic(6);
      renderAccountModalStats();
    });
    host.appendChild(btn);
  }
}

function renderTrophyRibbon({ faCount, secondCount, thirdCount, flashCount }) {
  const ribbon = document.getElementById('trophy-ribbon');
  if (!ribbon) return;
  const items = [
    { id: 'fa',    count: faCount,     cls: 'is-gold',   label: t('profile.trophyFa', { n: faCount }) },
    { id: '2nd',   count: secondCount, cls: 'is-silver', label: t('profile.trophy2nd', { n: secondCount }) },
    { id: '3rd',   count: thirdCount,  cls: 'is-bronze', label: t('profile.trophy3rd', { n: thirdCount }) },
    { id: 'flash', count: flashCount,  cls: 'is-flash',  label: t('profile.trophyFlash', { n: flashCount, s: flashCount === 1 ? '' : 'es' }) },
  ].filter((x) => x.count > 0);

  ribbon.innerHTML = '';
  ribbon.hidden = items.length === 0;
  if (!items.length) {
    if (state.logbookMedalFilter) state.logbookMedalFilter = null;
    return;
  }

  for (const it of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `trophy-pill ${it.cls}`;
    btn.setAttribute('aria-pressed', String(state.logbookMedalFilter === it.id));
    btn.textContent = it.label;
    btn.addEventListener('click', () => {
      state.logbookMedalFilter = state.logbookMedalFilter === it.id ? null : it.id;
      haptic(6);
      renderAccountModalStats();
    });
    ribbon.appendChild(btn);
  }
}

/** Compute Today's Session summary directly from existing `state.ascents` timestamps (0 reads! IDEA-6) */
function computeTodaySessionStats() {
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
  let tops = 0, flashes = 0, bestGradeIdx = -1;
  const walls = new Set();
  const items = [];
  for (const [rid, v] of Object.entries(state.ascents)) {
    if (!v || v.status !== 'top') continue;
    const ts = toEpochMs(v.toppedAt || v.updatedAt);
    if (!ts) continue;
    const dt = new Date(ts);
    if (dt.getFullYear() === y && dt.getMonth() === m && dt.getDate() === d) {
      tops++;
      if (v.flash) flashes++;
      const r = state.routes.find((x) => x.id === rid);
      const gi = r ? r.gradeIndex : (typeof v.gradeIndex === 'number' ? v.gradeIndex : -1);
      if (gi > bestGradeIdx) bestGradeIdx = gi;
      const wall = r?.focus || v.routeFocus || '';
      if (wall) walls.add(wall);
      items.push({
        rid,
        name: r?.name || v.routeName || t('ascent.archivedClimb'),
        gradeIndex: gi >= 0 ? gi : 2,
        at: ts,
      });
    }
  }
  items.sort((a, b) => b.at - a.at);
  return { tops, flashes, bestGradeIdx, walls: [...walls], items };
}

function renderTodaySessionCard() {
  const card = document.getElementById('today-session-card');
  const sumEl = document.getElementById('today-session-summary');
  const wallsEl = document.getElementById('today-session-walls');
  if (!card || !sumEl || !wallsEl) return;
  const sess = computeTodaySessionStats();
  card.hidden = sess.tops === 0;
  if (sess.tops === 0) return;

  const bestTxt = sess.bestGradeIdx >= 0 ? formatGradeText(getGradeInfo(sess.bestGradeIdx)) : '—';
  sumEl.textContent = sess.flashes > 0
    ? t('session.summary', { tops: sess.tops, flashes: sess.flashes, best: bestTxt })
    : t('session.summaryNoFlash', { tops: sess.tops, best: bestTxt });
  wallsEl.innerHTML = sess.walls.slice(0, 6).map((w) => `<span class="soft-tag">${escapeHtml(getWallLabel(w))}</span>`).join('');
}

/** Compute muted-metallic Wall Mastery, Grade Sweep, FA Hunter & Popular Setter badges (IDEA-16) */
function renderMasteryBadgesShelf({ faCount, mySetRoutes }) {
  const shelf = document.getElementById('mastery-badges-shelf');
  if (!shelf) return;
  const pills = [];
  for (const wk of ['wall_A', 'wall_B', 'wall_C', 'wall_D', 'wall_E', 'wall_F']) {
    const wallGym = state.routes.filter((r) => routeMatchesWall(r, wk));
    if (wallGym.length >= 2 && wallGym.every((r) => getAscentStatus(r.id) === 'top')) {
      pills.push(`<span class="mastery-pill is-wall-master">✓ ${escapeHtml(t('badge.wallMaster', { wall: getWallLabel(wk) }))}</span>`);
    }
  }
  for (const g of GRADES) {
    const gRoutes = state.routes.filter((r) => r.gradeIndex === g.idx);
    if (gRoutes.length >= 2 && gRoutes.every((r) => getAscentStatus(r.id) === 'top')) {
      pills.push(`<span class="mastery-pill">★ ${escapeHtml(t('badge.gradeMaster', { grade: g.short }))}</span>`);
    }
  }
  if (faCount >= 3) {
    pills.push(`<span class="mastery-pill">★ ${escapeHtml(t('badge.faHunter', { n: faCount }))}</span>`);
  }
  const setSends = (mySetRoutes || []).reduce((acc, r) => acc + Number(r.topCount || 0), 0);
  if (setSends >= 5) {
    pills.push(`<span class="mastery-pill is-setter-master">◆ ${escapeHtml(t('badge.popularSetter', { n: setSends }))}</span>`);
  }
  shelf.innerHTML = pills.join('');
  shelf.hidden = pills.length === 0;
}

/** Interactive Monthly Climbing Calendar derived purely from `state.ascents` timestamps (IDEA-6) */
function renderMonthlyCalendar() {
  const grid = document.getElementById('cal-grid');
  const titleEl = document.getElementById('cal-month-title');
  const daysEl = document.getElementById('cal-days-count');
  if (!grid || !titleEl) return;

  const y = state.calYear;
  const m = state.calMonth;
  const locale = getLang() === 'ja' ? 'ja-JP' : 'en-US';
  titleEl.textContent = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long' }).format(new Date(y, m, 1));

  const dayCounts = new Map();
  for (const v of Object.values(state.ascents)) {
    if (!v || v.status !== 'top') continue;
    const ts = toEpochMs(v.toppedAt || v.updatedAt);
    if (!ts) continue;
    const dt = new Date(ts);
    if (dt.getFullYear() === y && dt.getMonth() === m) {
      dayCounts.set(dt.getDate(), (dayCounts.get(dt.getDate()) || 0) + 1);
    }
  }
  if (daysEl) daysEl.textContent = t('calendar.daysThisMonth', { n: dayCounts.size });

  grid.innerHTML = '';
  for (const wd of t('calendar.weekdays').split(',')) {
    const h = document.createElement('span');
    h.className = 'cal-wday';
    h.textContent = wd;
    grid.appendChild(h);
  }
  const firstDow = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const today = new Date();
  const isThisMonth = today.getFullYear() === y && today.getMonth() === m;

  for (let i = 0; i < firstDow; i++) {
    const e = document.createElement('span');
    e.className = 'cal-cell is-empty';
    grid.appendChild(e);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const c = dayCounts.get(day) || 0;
    const cell = document.createElement('span');
    const lvl = c >= 3 ? ' is-lvl-2' : (c >= 1 ? ' is-lvl-1' : '');
    const td = isThisMonth && today.getDate() === day ? ' is-today' : '';
    cell.className = `cal-cell${lvl}${td}`;
    cell.textContent = String(day);
    if (c > 0) cell.title = formatTopCount(c);
    grid.appendChild(cell);
  }
}

/** Pinned Gym Crew Shelf inside Profile Logbook (IDEA-16) */
function renderCrewCard() {
  const card = document.getElementById('crew-card');
  const host = document.getElementById('crew-chips');
  if (!card || !host) return;
  card.hidden = state.crewUids.length === 0;
  if (!state.crewUids.length) return;

  const paint = () => {
    host.innerHTML = '';
    const dlg = document.getElementById('account-modal');
    for (const uid of state.crewUids) {
      const prof = getEffectiveProfileFor(uid, {});
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'crew-chip-btn liquid-press';
      const av = document.createElement('span');
      av.className = 'avatar-dot is-xs';
      av.setAttribute('aria-hidden', 'true');
      renderAvatarBadge(av, prof);
      const lbl = document.createElement('span');
      lbl.textContent = prof.name;
      btn.append(av, lbl);
      btn.addEventListener('click', () => {
        handoffModal(dlg, () => openClimberModal(uid, prof));
      });
      host.appendChild(btn);
    }
  };
  paint();
  if (isCloudReady()) {
    const uncached = state.crewUids.filter((u) => !state.profileCache.has(u));
    if (uncached.length) {
      hydratePublicProfiles(uncached).then((pMap) => {
        if (!pMap?.size) return;
        for (const [u, prof] of pMap.entries()) state.profileCache.set(u, prof);
        paint();
      }).catch(() => {});
    }
  }
}

function renderAccountModalStats() {
  let tops = 0, zones = 0, flashCount = 0, bestGradeIdx = -1;
  let faCount = 0, secondCount = 0, thirdCount = 0;
  const sentEntries = [];
  const perGrade = new Map();
  const me = getCurrentIdentity();

  for (const [rid, v] of Object.entries(state.ascents)) {
    if (!v || (v.status !== 'top' && v.status !== 'zone')) continue;
    const route = state.routes.find((r) => r.id === rid) || null;
    const gi = route ? route.gradeIndex : (typeof v.gradeIndex === 'number' ? v.gradeIndex : null);
    const pRank = route && v.status === 'top' ? getUserPodiumRank(route, me.uid) : 0;

    if (v.status === 'top') {
      tops++;
      if (v.flash) flashCount++;
      if (pRank === 1) faCount++;
      else if (pRank === 2) secondCount++;
      else if (pRank === 3) thirdCount++;
      if (gi !== null) {
        if (gi > bestGradeIdx) bestGradeIdx = gi;
        const c = perGrade.get(gi) || { top: 0, zone: 0 };
        c.top++;
        perGrade.set(gi, c);
      }
      sentEntries.push({
        rid,
        route,
        asc: v,
        status: 'top',
        flash: Boolean(v.flash),
        podiumRank: pRank,
        at: toEpochMs(v.toppedAt || v.updatedAt),
      });
    } else if (v.status === 'zone') {
      zones++;
      if (gi !== null) {
        const c = perGrade.get(gi) || { top: 0, zone: 0 };
        c.zone++;
        perGrade.set(gi, c);
      }
      sentEntries.push({
        rid,
        route,
        asc: v,
        status: 'zone',
        flash: false,
        podiumRank: 0,
        at: toEpochMs(v.zonedAt || v.updatedAt),
      });
    }
  }

  const mySetRoutes = state.routes.filter((r) => isRouteOwnedByMe(r));
  const totalPodiums = faCount + secondCount + thirdCount;

  // Resolve smart default filter ('top' once you have tops, 'all' when empty)
  if (state.logbookFilter === 'auto') {
    state.logbookFilter = tops > 0 ? 'top' : 'all';
  }
  if (state.logbookFilter === 'podium' && totalPodiums === 0) {
    state.logbookFilter = tops > 0 ? 'top' : 'all';
  }

  document.getElementById('prof-tops').textContent = String(tops);
  document.getElementById('prof-zones').textContent = String(zones);
  document.getElementById('prof-best').textContent = bestGradeIdx >= 0 ? formatGradeText(getGradeInfo(bestGradeIdx)) : '—';
  document.getElementById('prof-set').textContent = String(mySetRoutes.length);

  const faPill = document.getElementById('modal-fa-pill');
  if (faPill) {
    faPill.hidden = faCount === 0;
    faPill.textContent = t('profile.trophyFa', { n: faCount });
  }

  // Progressive Earned Trophy Ribbon, Today's Session, Mastery Badges & Crew
  renderTrophyRibbon({ faCount, secondCount, thirdCount, flashCount });
  renderTodaySessionCard();
  renderMasteryBadgesShelf({ faCount, mySetRoutes });
  renderCrewCard();

  // Unified Progress Card (Grades | Walls A–F | Calendar)
  const progressCard = document.getElementById('progress-card');
  const hasAnyProgress = (tops + zones) > 0;
  if (progressCard) {
    progressCard.hidden = !hasAnyProgress;
    if (hasAnyProgress) {
      renderGradePyramid(perGrade);
      renderWallCoverageGrid();
      if (state.logbookProgressMode === 'calendar') renderMonthlyCalendar();
    }
  }

  // Sync Collection filter chips & sort button
  const podChip = document.getElementById('log-filter-podium-btn');
  if (podChip) podChip.hidden = totalPodiums === 0;
  for (const b of document.querySelectorAll('#logbook-filter-bar [data-log-filter]')) {
    b.setAttribute('aria-pressed', String(b.dataset.logFilter === state.logbookFilter));
  }
  const sortLabels = {
    recent: t('profile.colSort.recent'),
    hardest: t('profile.colSort.hardest'),
    wall: t('profile.colSort.wall'),
    podiums: t('profile.colSort.podiums'),
  };
  const sortLblEl = document.getElementById('collection-sort-label');
  if (sortLblEl) sortLblEl.textContent = sortLabels[state.logbookSort] || t('profile.colSort.recent');

  // Active Cross-Filter Banner (Grade / Wall / Trophy Pill)
  const activeFilterParts = [];
  if (state.logbookMedalFilter) {
    activeFilterParts.push(formatMedalFilterLabel(state.logbookMedalFilter));
  }
  if (state.logbookGradeFilter !== null) {
    activeFilterParts.push(formatGradeText(getGradeInfo(state.logbookGradeFilter)));
  }
  if (state.logbookWallFilter) {
    activeFilterParts.push(getWallLabel(state.logbookWallFilter));
  }
  const activeBar = document.getElementById('collection-active-filter');
  if (activeBar) {
    activeBar.hidden = activeFilterParts.length === 0;
    if (activeFilterParts.length) {
      document.getElementById('collection-active-filter-text').textContent = t('profile.activeFilterPrefix', { parts: activeFilterParts.join(' · ') });
    }
  }

  // Earned quiet backup row
  const backupRow = document.getElementById('logbook-backup-row');
  const showBackup = !state.cloudUser && isCloudConfigured() && isCloudReady() && (tops + zones + mySetRoutes.length > 0);
  backupRow.hidden = !showBackup;
  if (showBackup) {
    const parts = [];
    if (tops) parts.push(formatTopCount(tops, { lower: true }));
    if (zones) parts.push(formatZoneCount(zones, { lower: true }));
    if (mySetRoutes.length) parts.push(formatClimbCount(mySetRoutes.length));
    const sep = getLang() === 'ja' ? '・' : ', ';
    document.getElementById('logbook-backup-sub').textContent = t('profile.backupSubDetail', { summary: parts.join(sep) });
  }

  // Progressive Search (revealed once user has >= 6 total logbook/set items)
  const searchInput = document.getElementById('logbook-search-input');
  const totalActivityCount = sentEntries.length + mySetRoutes.length;
  if (searchInput) {
    searchInput.hidden = totalActivityCount < 6;
    if (searchInput.hidden && state.logbookSearch) {
      state.logbookSearch = '';
      searchInput.value = '';
    }
  }

  // Build filtered & sorted collection rows (including Archived climb snapshots!)
  const logList = document.getElementById('logbook-list');
  const emptyCard = document.getElementById('logbook-empty-card');
  const emptyNote = document.getElementById('logbook-empty-note');
  const exploreBtn = document.getElementById('logbook-explore-btn');
  const q = (state.logbookSearch || '').trim().toLowerCase();
  const dlg = document.getElementById('account-modal');

  let rows = [];
  if (state.logbookFilter === 'project') {
    rows = state.projects
      .map((pid) => state.routes.find((r) => r.id === pid))
      .filter(Boolean)
      .map((route) => ({
        route,
        archived: false,
        name: route.name,
        gradeIndex: route.gradeIndex,
        focus: route.focus || 'wall_D',
        setterName: route.setterName || '',
        kind: getAscentStatus(route.id) === 'top' ? 'top' : (getAscentStatus(route.id) === 'zone' ? 'zone' : 'project'),
        flash: isRouteFlashed(route.id),
        podiumRank: getAscentStatus(route.id) === 'top' ? getUserPodiumRank(route, me.uid) : 0,
        at: toEpochMs(route.createdAtMs || route.updatedAtMs),
      }));
  } else if (state.logbookFilter === 'set') {
    rows = mySetRoutes.map((route) => ({
      route,
      archived: false,
      name: route.name,
      gradeIndex: route.gradeIndex,
      focus: route.focus || 'wall_D',
      setterName: route.setterName || '',
      kind: 'set',
      flash: false,
      podiumRank: 0,
      at: toEpochMs(route.createdAtMs || route.updatedAtMs),
    }));
  } else {
    for (const item of sentEntries) {
      if (state.logbookFilter === 'top' && item.status !== 'top') continue;
      if (state.logbookFilter === 'zone' && item.status !== 'zone') continue;
      if (state.logbookFilter === 'podium' && item.podiumRank === 0) continue;

      if (item.route) {
        rows.push({
          route: item.route,
          archived: false,
          name: item.route.name,
          gradeIndex: item.route.gradeIndex,
          focus: item.route.focus || 'wall_D',
          setterName: item.route.setterName || '',
          kind: item.status,
          flash: item.flash,
          podiumRank: item.podiumRank,
          at: item.at,
        });
      } else {
        // Archived/deleted climb resilience via lightweight ascent snapshot!
        rows.push({
          route: null,
          archived: true,
          name: item.asc.routeName || t('ascent.archivedClimb'),
          gradeIndex: typeof item.asc.gradeIndex === 'number' ? item.asc.gradeIndex : 2,
          focus: item.asc.routeFocus || 'wall_D',
          setterName: item.asc.routeSetterName || '',
          kind: item.status,
          flash: item.flash,
          podiumRank: 0,
          at: item.at,
        });
      }
    }
  }

  // Apply interactive cross-filters (Trophy Ribbon, Grade Pyramid, Wall Coverage, Search)
  if (state.logbookMedalFilter === 'fa') rows = rows.filter((x) => x.podiumRank === 1);
  else if (state.logbookMedalFilter === '2nd') rows = rows.filter((x) => x.podiumRank === 2);
  else if (state.logbookMedalFilter === '3rd') rows = rows.filter((x) => x.podiumRank === 3);
  else if (state.logbookMedalFilter === 'flash') rows = rows.filter((x) => x.flash);

  if (state.logbookGradeFilter !== null) {
    rows = rows.filter((x) => x.gradeIndex === state.logbookGradeFilter);
  }
  if (state.logbookWallFilter) {
    rows = rows.filter((x) => {
      if (x.route) return routeMatchesWall(x.route, state.logbookWallFilter);
      return x.focus === state.logbookWallFilter || PANEL_TO_SECTORS[x.focus]?.includes(state.logbookWallFilter);
    });
  }
  if (q) {
    rows = rows.filter((x) => {
      const wName = getWallLabel(x.focus).toLowerCase();
      const gInfo = getGradeInfo(x.gradeIndex);
      const gTxt = `${gInfo.short} ${gInfo.vScale}`.toLowerCase();
      return x.name.toLowerCase().includes(q) || wName.includes(q) || gTxt.includes(q) || (x.setterName || '').toLowerCase().includes(q);
    });
  }

  // Sort Collection (Recent | Hardest | Wall in canonical A->F order | Podiums) (FIX-7)
  const WALL_SORT_ORDER = {
    wall_A: 1, wall_B: 2, wall_C_left: 3, wall_C: 4,
    wall_D_left: 5, wall_D: 6, wall_D_right: 7, wall_E: 8, wall_F: 9,
  };
  rows.sort((a, b) => {
    if (state.logbookSort === 'hardest') {
      return (b.gradeIndex - a.gradeIndex) || ((b.at || 0) - (a.at || 0));
    }
    if (state.logbookSort === 'wall') {
      const wa = WALL_SORT_ORDER[a.focus] || 99;
      const wb = WALL_SORT_ORDER[b.focus] || 99;
      return (wa - wb) || (b.gradeIndex - a.gradeIndex);
    }
    if (state.logbookSort === 'podiums') {
      const pa = a.podiumRank || 99;
      const pb = b.podiumRank || 99;
      return (pa - pb) || (Number(b.flash) - Number(a.flash)) || ((b.at || 0) - (a.at || 0));
    }
    return (b.at || 0) - (a.at || 0);
  });

  logList.innerHTML = '';
  for (const item of rows) {
    const g = getGradeInfo(item.gradeIndex);
    const li = document.createElement('li');
    const wrap = document.createElement('div');
    wrap.className = 'route-row-wrap';

    const b = document.createElement('button');
    b.type = 'button';
    b.className = `route-row-btn${item.archived ? ' is-archived-row' : ''}`;
    if (item.archived) b.disabled = true;

    const when = formatRelativeTime(item.at);
    const subParts = [getWallLabel(item.focus)];
    if (item.kind === 'set' && item.route) {
      subParts.push(formatTopCount(item.route.topCount || 0, { lower: true }));
    } else {
      if (item.setterName && item.setterName !== 'Home Gym' && item.setterName !== 'Wall Tape') {
        subParts.push(item.setterName);
      }
      if (when) subParts.push(when);
    }

    let tagCls = 'is-zone';
    let tagLbl = t('ascent.zoned');
    if (item.archived) {
      tagCls = 'is-muted';
      tagLbl = item.kind === 'top' ? t('ascent.toppedArchived') : t('ascent.archived');
    } else if (item.kind === 'project') {
      tagCls = 'is-muted';
      tagLbl = t('browse.filterProjects');
    } else if (item.kind === 'set') {
      tagCls = 'is-set';
      tagLbl = t('profile.filterSet');
    } else if (item.kind === 'top') {
      if (item.podiumRank >= 1 && item.podiumRank <= 3) {
        tagCls = `is-medal-${item.podiumRank}`;
        tagLbl = `${formatPodiumLabel(item.podiumRank, { short: true })}${item.flash ? ' · ⚡' : ''}`;
      } else if (item.flash) {
        tagCls = 'is-flash';
        tagLbl = t('ascent.flashPill');
      } else {
        tagCls = 'is-top';
        tagLbl = t('ascent.topped');
      }
    }

    b.innerHTML = `
      <span class="route-row-main">
        <span class="grade-swatch ${g.cls}">${formatGradeHtml(g)}</span>
        <span class="route-row-text">
          <span class="route-row-name">${escapeHtml(item.name)}</span>
          <span class="route-row-sub">${escapeHtml(subParts.join(' · '))}</span>
        </span>
      </span>
      <span class="row-status-tag ${tagCls}">${escapeHtml(tagLbl)}</span>
    `;
    if (item.route) {
      b.addEventListener('click', () => jumpToClimbFromModal(dlg, item.route));
    }
    wrap.appendChild(b);

    // Quick Share QR button right on your own set climbs!
    if (item.kind === 'set' && item.route) {
      const sh = document.createElement('button');
      sh.type = 'button';
      sh.className = 'row-share-btn';
      sh.setAttribute('aria-label', t('profile.shareRowQrAria', { name: item.route.name }));
      sh.title = t('profile.shareRowQrTitle');
      sh.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h6"/></svg>`;
      sh.addEventListener('click', (e) => {
        e.stopPropagation();
        handoffModal(dlg, () => openRouteShareModal(item.route));
      });
      wrap.appendChild(sh);
    }

    li.appendChild(wrap);
    logList.appendChild(li);
  }

  logList.hidden = rows.length === 0;
  emptyCard.hidden = rows.length > 0;
  if (rows.length === 0) {
    const hasFilter = activeFilterParts.length > 0 || Boolean(q);
    emptyNote.textContent = state.logbookFilter === 'set'
      ? t('profile.emptySet')
      : hasFilter
        ? t('profile.emptyFiltered')
        : t('profile.emptyDefault');
    exploreBtn.hidden = hasFilter;
  }
}

function exportLogbookJson() {
  const payload = {
    app: 'Open Climb 3D',
    version: 11,
    exportedAt: new Date().toISOString(),
    profile: state.guestProfile,
    prefs: state.prefs,
    ascents: state.ascents,
    localRoutes: state.routes.filter((r) => r.source === 'local'),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `open-climb-logbook-${new Date().toISOString().slice(0, 10)}.json`);
  showToast(t('toast.exportedJson'), 2200, { allowOverModal: true });
}

async function importLogbookJsonFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || (!data.ascents && !data.localRoutes)) {
      throw new Error(t('toast.invalidBackup'));
    }
    if (data.ascents && typeof data.ascents === 'object') {
      const incoming = data.ascents.items && typeof data.ascents.items === 'object' ? data.ascents.items : data.ascents;
      for (const [rid, val] of Object.entries(incoming)) {
        if (val && (val.status === 'top' || val.status === 'zone')) {
          state.ascents[rid] = { ...val, _dirty: true };
        }
      }
      saveLocalAscents();
    }
    if (Array.isArray(data.localRoutes)) {
      const existingIds = new Set(state.routes.map((r) => r.id));
      for (const r of data.localRoutes) {
        if (r && r.id && r.holds && !existingIds.has(r.id)) {
          state.routes.push({ ...r, source: 'local' });
        }
      }
      state.routes = sortRoutes(state.routes);
      saveLocalRoutes();
    }
    renderRouteLists();
    renderAccountUI();
    if (state.appMode === 'climb') renderClimbView();
    if (state.authSession && isCloudReady()) {
      handleAuthSessionChange(state.authSession).catch(() => {});
    }
    showToast(t('toast.importedBackup'), 2400, { allowOverModal: true });
  } catch (err) {
    showToast(t('toast.importFailed', { msg: err.message }), 3000, { allowOverModal: true });
  }
}

async function handleResetLocalCache() {
  const ok = await confirmAction({
    title: t('confirm.resetCacheTitle'),
    desc: t('confirm.resetCacheDesc'),
    okLabel: t('confirm.resetCacheOk'),
    cancelLabel: t('confirm.keep'),
  });
  if (!ok) return;
  clearCloudSessionCaches();
  clearSetterDraftFromSession();
  // FIX-11: Also sign out anonymous Firebase Auth so wiped guest ascents never resurrect on reload!
  if (!state.cloudUser) {
    await signOutAnonymousForReset();
    state.authSession = null;
  }
  state.ascents = {};
  state.ascentsSyncMeta = { uid: '', lastSyncAtMs: 0 };
  state.projects = [];
  state.crewUids = [];
  state.profileCache.clear();
  state.routeMyRank.clear();
  state.guestProfile.name = '';
  state.guestProfile.avatarColor = '#C84D26';
  state.guestProfile.avatarIcon = 'initials';
  state.guestProfile.heightCm = null;
  saveLocalAscents();
  saveGuestProfile();
  try {
    localStorage.removeItem(ROUTES_KEY);
    localStorage.removeItem(LAST_WALL_KEY);
  } catch (_) {}
  loadInitialRoutes();
  if (state.authSession && isCloudReady()) {
    const fresh = await fetchCloudRoutes({ force: true });
    mergeCloudRoutes(fresh);
    // Re-hydrate Google account's personal collection from Firestore immediately!
    if (state.cloudUser) {
      const cloudAsc = await fetchUserAscents(state.cloudUser.uid, { sinceMs: 0 });
      state.ascents = cloudAsc;
      state.ascentsSyncMeta = { uid: state.cloudUser.uid, lastSyncAtMs: Date.now() };
      saveLocalAscents();
    }
  }
  renderRouteLists();
  renderAccountUI();
  showToast(t('toast.cacheCleared'), 2200, { allowOverModal: true });
}

async function seedStarterRoutesToCloud() {
  if (!state.authSession || !isCloudReady()) {
    showToast(t('toast.cloudNotReady'), 2200, { allowOverModal: true });
    return;
  }
  if (!state.cloudUser?.isAdmin) {
    showToast(t('toast.adminSeedReq'), 3400, { allowOverModal: true });
    return;
  }
  const existingCloudIds = new Set(state.routes.filter((r) => r.source === 'cloud').map((r) => r.id));
  const seeds = buildSeedRoutes();
  let count = 0;
  for (const s of seeds) {
    if (existingCloudIds.has(s.id)) continue;
    try {
      await saveCloudRoute({ ...s, source: 'local' }, s.setterName, { customDocId: s.id, isOfficial: true });
      count++;
    } catch (err) {
      console.warn('Seed upload skipped:', s.id, err.message);
    }
  }
  const fresh = await fetchCloudRoutes({ force: true });
  mergeCloudRoutes(fresh);
  showToast(
    count > 0 ? t('toast.seededCount', { n: count, s: count === 1 ? '' : 's' }) : t('toast.seededAllDone'),
    2800,
    { allowOverModal: true }
  );
}

const STATUS_RANK = { none: 0, zone: 1, top: 2 };

function handleAuthSessionChange(session) {
  // Single-flight mutex prevents concurrent onAuthStateChanged + linkOrSignIn races!
  authSyncQueue = authSyncQueue.then(() => runAuthSessionChange(session)).catch((err) => {
    console.warn('Auth sync queue warning:', err);
  });
  return authSyncQueue;
}

async function runAuthSessionChange(session) {
  if (isMergingGoogleAccount) return;
  state.authSession = session || null;
  state.cloudUser = session && !session.isAnonymous ? session : null;
  if (session) {
    if (session.avatarColor) state.guestProfile.avatarColor = session.avatarColor;
    if (session.avatarIcon) state.guestProfile.avatarIcon = session.avatarIcon;
    if (typeof session.useGooglePhoto === 'boolean') state.guestProfile.useGooglePhoto = session.useGooglePhoto;
    if (session.heightCm != null) state.guestProfile.heightCm = session.heightCm;
    if (Array.isArray(session.projects) && session.projects.length) {
      state.projects = [...new Set([...session.projects, ...state.projects])].slice(0, 50);
    }
    if (Array.isArray(session.crewUids) && session.crewUids.length) {
      state.crewUids = [...new Set([...session.crewUids, ...state.crewUids])].slice(0, 15);
    }
    saveGuestProfile();
  }
  renderAccountUI();
  if (state.cloudUser?.isAdmin) refreshAdminReportsBadgeQuietly();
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
              state.ascents[newCloudId] = { ...state.ascents[oldId], routeId: newCloudId, _dirty: true };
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
      const sameUid = state.ascentsSyncMeta.uid === session.uid;
      const sinceMs = sameUid ? Number(state.ascentsSyncMeta.lastSyncAtMs || 0) : 0;
      const cloudAscents = await fetchUserAscents(session.uid, { sinceMs });

      // Monotonic Progress Merge (top > zone > none, flash = L.flash || C.flash)
      const merged = { ...state.ascents };
      for (const [rid, cloudVal] of Object.entries(cloudAscents)) {
        const localVal = merged[rid];
        const lRank = STATUS_RANK[localVal?.status || 'none'] || 0;
        const cRank = STATUS_RANK[cloudVal?.status || 'none'] || 0;
        if (!localVal || !localVal._dirty || cRank >= lRank) {
          merged[rid] = {
            ...cloudVal,
            flash: (cloudVal.status === 'top') ? Boolean(cloudVal.flash || (localVal?._dirty && localVal.flash)) : false,
            _dirty: Boolean(localVal?._dirty && cloudVal.status === 'top' && localVal.flash && !cloudVal.flash),
            _syncedUid: session.uid,
          };
        }
      }

      // Push strictly-better dirty/offline local sends to cloud once!
      for (const [rid, localVal] of Object.entries(merged)) {
        if (!localVal || localVal.status === 'none') continue;
        const cloudVal = cloudAscents[rid];
        const lRank = STATUS_RANK[localVal.status] || 0;
        const cRank = STATUS_RANK[cloudVal?.status || 'none'] || 0;
        const needsUpload = (localVal._dirty || localVal._syncedUid !== session.uid) &&
          (lRank > cRank || (lRank === cRank && localVal.status === 'top' && localVal.flash && !cloudVal?.flash));

        if (needsUpload) {
          const route = state.routes.find((r) => r.id === rid);
          if (route) {
            const res = await syncAscentToCloud(route, cloudVal?.status || 'none', localVal.status, {
              climberName: me.hasCustomName ? me.name : '',
              avatarColor: me.avatarColor,
              avatarIcon: me.avatarIcon,
              photo: me.photo,
              heightCm: me.heightCm,
              flash: Boolean(localVal.flash),
              recommend: Boolean(localVal.recommend),
              feltGrade: typeof localVal.feltGrade === 'number' ? localVal.feltGrade : null,
              videoUrl: localVal.videoUrl || '',
              betaTip: localVal.betaTip || '',
              allowFaClaim: route.source === 'cloud' && (me.isLinked || me.hasCustomName),
            });
            // FIX-5: Only clear `_dirty` when sync actually succeeded!
            if (res) {
              merged[rid]._dirty = false;
              merged[rid]._syncedUid = session.uid;
              if ('sendPublished' in res) merged[rid]._sendPublished = Boolean(res.sendPublished);
              if (typeof res.topCount === 'number') {
                route.topCount = res.topCount;
                route.zoneCount = res.zoneCount;
                if (res.firstAscents) route.firstAscents = res.firstAscents;
              }
            }
          }
        }
      }

      state.ascents = merged;
      state.ascentsSyncMeta = { uid: session.uid, lastSyncAtMs: Date.now() };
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
// PUBLISH CLIMB MODAL (Color-Tinted Grades + Double-Submit Lock + Back Nav)
// ============================================================================
function populateSaveModalControls() {
  const grid = document.getElementById('grade-pill-grid');
  grid.innerHTML = '';
  for (const g of GRADES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `grade-pick-btn ${g.cls}`;
    b.innerHTML = formatGradeHtml(g);
    b.dataset.gradeIdx = String(g.idx);
    b.setAttribute('aria-pressed', String(state.draftGradeIdx === g.idx));
    b.addEventListener('click', () => {
      state.draftGradeIdx = g.idx;
      saveSetterDraftToSession();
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
    b.setAttribute('aria-label', t('save.tapeAria', { color: getTapeColorName(tc.id) }));
    b.setAttribute('aria-pressed', String(state.draftTapeColor === tc.hex));
    b.addEventListener('click', () => {
      state.draftTapeColor = tc.hex;
      saveSetterDraftToSession();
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
    showToast(t('toast.tapHoldFirst'), 1800);
    return;
  }

  const wall = detectPrimaryWallFromHolds(state.selected);
  const startCount = roles.filter((r) => r.startsWith('start')).length;
  const topCount = roles.filter((r) => r === 'top').length;

  const summaryBits = [getWallLabel(wall), formatHoldCount(roles.length)];
  if (startCount) summaryBits.push(t('save.summaryStart', { n: startCount }));
  if (topCount) summaryBits.push(t('save.summaryTop', { n: topCount }));
  document.getElementById('save-summary-pill').textContent = summaryBits.join(' · ');

  const warn = document.getElementById('save-warn-note');
  if (!startCount || !topCount) {
    const missingJoin = getLang() === 'ja' ? '・' : ' & ';
    const missing = [!startCount ? t('setter.toolStart') : '', !topCount ? t('setter.toolTop') : ''].filter(Boolean).join(missingJoin);
    warn.textContent = t('save.warnMissing', { missing });
    warn.hidden = false;
  } else {
    warn.hidden = true;
  }

  for (const b of document.querySelectorAll('#grade-pill-grid button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.gradeIdx) === state.draftGradeIdx));
  }

  const isGymCb = document.getElementById('save-is-gym-tape');
  isGymCb.checked = state.draftCategory === 'gym';
  setOpenAttr(document.getElementById('tape-fields-wrap'), isGymCb.checked);

  const me = getCurrentIdentity();
  const isEdit = Boolean(state.editingRouteId);
  const existingForEdit = isEdit ? state.routes.find((r) => r.id === state.editingRouteId) : null;
  const isAdminEditingOther = Boolean(
    isEdit && existingForEdit && me.isAdmin && existingForEdit.setterUid && existingForEdit.setterUid !== me.uid
  );

  const nameWrap = document.getElementById('save-setter-name-wrap');
  nameWrap.hidden = isEdit || me.isLinked || me.hasCustomName;
  if (!nameWrap.hidden) document.getElementById('save-setter-name').value = '';

  // Optional unchecked Self-FA switch for brand-new climbs by named/linked setters
  const selfFaRow = document.getElementById('save-claim-self-fa-row');
  const selfFaCb = document.getElementById('save-claim-self-fa');
  if (selfFaRow && selfFaCb) {
    selfFaCb.checked = false;
    selfFaRow.hidden = isEdit || !(me.isLinked || me.hasCustomName);
  }

  // Reset inline validation state cleanly on open
  const nameIn = document.getElementById('route-name');
  const nameErr = document.getElementById('route-name-error');
  if (nameIn) nameIn.setAttribute('aria-invalid', 'false');
  if (nameErr) nameErr.hidden = true;
  const betaIn = document.getElementById('route-beta-url');
  const betaErr = document.getElementById('route-beta-url-error');
  if (betaIn) betaIn.setAttribute('aria-invalid', 'false');
  if (betaErr) betaErr.hidden = true;

  // Admin-only Official toggle & Rapid "Save & Set Next" button (IDEA-13)
  const offRow = document.getElementById('save-official-row');
  const offCb = document.getElementById('save-is-official');
  if (offRow && offCb) {
    offRow.hidden = !me.isAdmin;
    offCb.checked = isEdit ? Boolean(existingForEdit?.isOfficial) : false;
  }
  const saveNextBtn = document.getElementById('save-and-next-btn');
  if (saveNextBtn) saveNextBtn.hidden = !(me.isAdmin && !isEdit);

  document.getElementById('setter-credit-preview').textContent = isAdminEditingOther
    ? t('save.creditAdmin', { author: existingForEdit.setterName || t('profile.climberFallback') })
    : me.isLinked
      ? t('save.creditLinked', { name: me.name })
      : me.isAnonymous
        ? t('save.creditAnon', { name: me.name })
        : me.hasCustomName
          ? t('save.creditLocal', { name: me.name })
          : t('save.creditDevice');

  document.getElementById('save-modal-title').textContent = isEdit ? t('save.titleUpdate') : t('save.titlePublish');
  const btn = document.getElementById('save-confirm-btn');
  btn.disabled = false;
  btn.textContent = isEdit ? t('save.btnSave') : t('save.btnPublish');

  document.getElementById('save-modal').showModal();
  if (!isCoarsePointer()) {
    requestAnimationFrame(() => document.getElementById('route-name')?.focus());
  }
}

async function confirmSaveRoute({ setNext = false } = {}) {
  if (state.isPublishing) return;

  // Accessible inline validation before submit (FIX-7, FIX-9)
  const nameIn = document.getElementById('route-name');
  const nameErr = document.getElementById('route-name-error');
  const rawName = (nameIn?.value || '').trim();
  if (!rawName) {
    if (nameIn) {
      nameIn.setAttribute('aria-invalid', 'true');
      nameIn.focus();
    }
    if (nameErr) nameErr.hidden = false;
    return;
  }
  if (nameIn) nameIn.setAttribute('aria-invalid', 'false');
  if (nameErr) nameErr.hidden = true;

  const betaIn = document.getElementById('route-beta-url');
  const betaErr = document.getElementById('route-beta-url-error');
  const rawBetaUrl = (betaIn?.value || '').trim();
  if (rawBetaUrl && !isValidBetaVideoUrl(rawBetaUrl)) {
    if (betaIn) {
      betaIn.setAttribute('aria-invalid', 'true');
      betaIn.focus();
    }
    if (betaErr) betaErr.hidden = false;
    return;
  }
  if (betaIn) betaIn.setAttribute('aria-invalid', 'false');
  if (betaErr) betaErr.hidden = true;

  if (Object.keys(state.selected).length > 45) {
    showToast(t('setter.holdLimitWarn'), 2400, { allowOverModal: true });
    return;
  }

  state.isPublishing = true;
  const confirmBtn = document.getElementById('save-confirm-btn');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = t('save.btnPublishing');
  }

  try {
    const gInfo = getGradeInfo(state.draftGradeIdx);
    const name = rawName.slice(0, 60);
    const notes = document.getElementById('route-notes').value.trim();
    const betaUrl = sanitizeBetaVideoUrl(rawBetaUrl);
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
    const isOfficialFlag = me.isAdmin ? Boolean(document.getElementById('save-is-official')?.checked) : null;
    const existing = state.editingRouteId ? state.routes.find((r) => r.id === state.editingRouteId) : null;
    const existingBackup = existing ? { ...existing, holds: { ...(existing.holds || {}) } } : null;
    const isAdminEditingOther = Boolean(existing && me.isAdmin && existing.setterUid && existing.setterUid !== me.uid && !existing.isOfficial);
    let savedRoute;

    if (existing) {
      existing.name = name;
      existing.gradeIndex = gInfo.idx;
      existing.grade = gInfo.short;
      existing.category = state.draftCategory;
      existing.tapeColor = isGym ? sanitizeHexColor(state.draftTapeColor) : '';
      existing.tapeLabel = isGym ? tapeLabel : '';
      existing.notes = notes;
      existing.betaUrl = betaUrl;
      existing.focus = focus;
      existing.holds = { ...state.selected };
      if (typeof isOfficialFlag === 'boolean') existing.isOfficial = isOfficialFlag;
      existing.updatedAtMs = Date.now();
      savedRoute = existing;
    } else {
      savedRoute = {
        id: 'r_' + Date.now(),
        name,
        gradeIndex: gInfo.idx,
        grade: gInfo.short,
        category: state.draftCategory,
        tapeColor: isGym ? sanitizeHexColor(state.draftTapeColor) : '',
        tapeLabel: isGym ? tapeLabel : '',
        notes,
        betaUrl,
        focus,
        holds: { ...state.selected },
        setterUid: me.isCloud ? me.uid : null,
        setterName: me.name,
        setterPhoto: me.photo,
        setterAvatarColor: me.avatarColor,
        setterAvatarIcon: me.avatarIcon,
        isOfficial: Boolean(isOfficialFlag),
        topCount: 0,
        zoneCount: 0,
        recommendCount: 0,
        feltGradeSum: 0,
        feltGradeCount: 0,
        firstAscents: [],
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
        source: 'local',
      };
      state.routes.push(savedRoute);
    }

    const claimSelfFa = isNew && Boolean(document.getElementById('save-claim-self-fa')?.checked) && (me.isLinked || me.hasCustomName);

    if (isCloudReady()) {
      const session = await ensureCloudAuth();
      if (session) state.authSession = session;
      if (state.authSession) {
        try {
          const cloudId = await saveCloudRoute(savedRoute, me.name, { isOfficial: isOfficialFlag });
          if (cloudId) {
            savedRoute.id = cloudId;
            savedRoute.source = 'cloud';
            // FIX-9: Never overwrite another user's badge when an Admin edits their community climb!
            if (!isAdminEditingOther) {
              savedRoute.setterAvatarColor = me.avatarColor;
              savedRoute.setterAvatarIcon = me.avatarIcon;
            }
            if (isNew || !savedRoute.setterUid) {
              savedRoute.setterUid = state.authSession.uid;
            }
          }

          if (claimSelfFa && savedRoute.source === 'cloud') {
            const nowMs = Date.now();
            state.ascents[savedRoute.id] = {
              routeId: savedRoute.id,
              status: 'top',
              flash: false,
              gradeIndex: savedRoute.gradeIndex,
              grade: savedRoute.grade,
              category: savedRoute.category,
              zonedAt: nowMs,
              toppedAt: nowMs,
              updatedAt: nowMs,
              routeName: savedRoute.name,
              routeFocus: savedRoute.focus,
              routeSetterName: savedRoute.setterName,
              tapeColor: savedRoute.tapeColor || '',
              tapeLabel: savedRoute.tapeLabel || '',
              _dirty: false,
              _syncedUid: state.authSession.uid,
              _sendPublished: true,
            };
            saveLocalAscents();
            const res = await syncAscentToCloud(savedRoute, 'none', 'top', {
              climberName: me.name,
              avatarColor: me.avatarColor,
              avatarIcon: me.avatarIcon,
              photo: me.photo,
              heightCm: me.heightCm,
              flash: false,
              allowFaClaim: true,
            });
            if (res) {
              savedRoute.topCount = res.topCount;
              savedRoute.zoneCount = res.zoneCount;
              savedRoute.firstAscents = res.firstAscents;
            }
          }

          syncMyPublicProfileQuietly();
        } catch (err) {
          console.warn('Cloud publish failed:', err);
          if (!isNew && existing && existingBackup) {
            // FIX-9: Roll back in-place mutations on failed edit!
            Object.assign(existing, existingBackup);
            showToast(t('toast.permissionDenied'), 3400, { allowOverModal: true });
            return;
          }
        }
      }
    }

    clearSetterDraftFromSession();
    state.routes = sortRoutes(state.routes);
    rebuildHoldUsageMap();
    saveLocalRoutes();
    closeModalAnimated(document.getElementById('save-modal'));

    // Rapid Admin "Publish & Set Next" loop (auto-increments tape number #5 -> #6! IDEA-13)
    if (setNext && isNew) {
      const nextTape = tapeLabel.replace(/(\d+)(?!.*\d)/, (m) => String(Number(m) + 1));
      document.getElementById('route-tape-label').value = nextTape;
      renderRouteLists();
      enterSetterMode(null, { keepDraftPrefs: true });
      flyCameraTo(focus);
      showToast(t('toast.updatedClimb', { name: savedRoute.name }), 1800);
      return;
    }

    exitSetterMode(false);
    activateCategoryTab(savedRoute.category, true);
    renderRouteLists();
    enterClimbMode(savedRoute, { fly: true });
    haptic([14, 30, 18]);

    if (isNew) {
      setTimeout(() => openRouteShareModal(savedRoute, { postPublish: true }), 260);
    } else {
      showToast(t('toast.updatedClimb', { name: savedRoute.name }), 2000);
    }
  } finally {
    state.isPublishing = false;
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = state.editingRouteId ? t('save.btnSave') : t('save.btnPublish');
    }
  }
}

// ============================================================================
// GYM PULSE (IDEA-15), BROKEN HOLD REPORTS & ADMIN STUDIO (IDEA-13)
// ============================================================================
async function renderPulseModalBody(force = false) {
  const loading = document.getElementById('pulse-loading');
  const listEl = document.getElementById('pulse-list');
  const emptyEl = document.getElementById('pulse-empty');
  if (!listEl) return;

  listEl.innerHTML = '';
  emptyEl.hidden = true;
  loading.hidden = !isCloudReady();

  const events = [];
  if (isCloudReady()) {
    const sends = await fetchGymPulse({ force });
    const uids = [...new Set(sends.map((s) => s.uid).filter(Boolean))];
    if (uids.length) {
      const pMap = await hydratePublicProfiles(uids);
      if (pMap?.size) {
        for (const [u, prof] of pMap.entries()) state.profileCache.set(u, prof);
      }
    }
    for (const s of sends) {
      const r = state.routes.find((x) => x.id === s.routeId);
      if (!r) continue;
      const isFa = r.firstAscents?.[0]?.uid === s.uid;
      const prof = getEffectiveProfileFor(s.uid, s);
      events.push({
        kind: isFa ? 'fa' : (s.flash ? 'flash' : 'top'),
        who: prof.name,
        prof,
        route: r,
        at: s.toppedAtMs || s.atMs || 0,
      });
    }
  }
  // Mix in newest custom climbs published recently
  const newestRoutes = state.routes
    .filter((r) => r.source === 'cloud' && !r.isOfficial && r.createdAtMs > 0)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 8);
  for (const r of newestRoutes) {
    const prof = getEffectiveProfileFor(r.setterUid, {
      name: r.setterName,
      photo: r.setterPhoto,
      avatarColor: r.setterAvatarColor,
      avatarIcon: r.setterAvatarIcon,
    });
    events.push({ kind: 'new', who: prof.name, prof, route: r, at: r.createdAtMs });
  }

  events.sort((a, b) => (b.at || 0) - (a.at || 0));
  loading.hidden = true;
  const shown = events.slice(0, 20);
  if (!shown.length) {
    emptyEl.hidden = false;
    return;
  }

  const dlg = document.getElementById('pulse-modal');
  for (const ev of shown) {
    const g = getGradeInfo(ev.route.gradeIndex);
    const verb = ev.kind === 'fa'
      ? t('pulse.fa')
      : ev.kind === 'flash'
        ? t('pulse.flashed')
        : ev.kind === 'new'
          ? t('pulse.newClimb')
          : t('pulse.topped');
    const when = formatRelativeTime(ev.at);
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'route-row-btn';
    const av = document.createElement('span');
    av.className = 'avatar-dot is-sm';
    av.setAttribute('aria-hidden', 'true');
    renderAvatarBadge(av, ev.prof);

    const main = document.createElement('span');
    main.className = 'route-row-main';
    const txt = document.createElement('span');
    txt.className = 'route-row-text';
    txt.innerHTML = `
      <span class="route-row-name">${escapeHtml(ev.who)} ${escapeHtml(verb)}</span>
      <span class="route-row-sub">${escapeHtml(formatGradeText(g))} · ${escapeHtml(ev.route.name)} · ${escapeHtml(getWallLabel(ev.route.focus))}</span>
    `;
    main.append(av, txt);

    const trail = document.createElement('span');
    trail.className = 'route-row-trail';
    trail.innerHTML = `${when ? `<span class="pulse-time-tag">${escapeHtml(when)}</span>` : ''}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"/></svg>`;
    btn.append(main, trail);
    btn.addEventListener('click', () => jumpToClimbFromModal(dlg, ev.route));
    li.appendChild(btn);
    listEl.appendChild(li);
  }
}

function openPulseModal() {
  const dlg = document.getElementById('pulse-modal');
  if (!dlg.open) dlg.showModal();
  renderPulseModalBody(false);
}

function openReportModal(route) {
  if (!route) return;
  closeClimbMorePopover();
  state.reportRouteId = route.id;
  state.reportReason = 'spinning';
  document.getElementById('report-route-summary').textContent = `${formatGradeText(getGradeInfo(route.gradeIndex))} · ${route.name} (${getWallLabel(route.focus)})`;
  document.getElementById('report-note-input').value = '';
  for (const b of document.querySelectorAll('#report-reason-grid [data-report-reason]')) {
    b.setAttribute('aria-pressed', String(b.dataset.reportReason === state.reportReason));
  }
  document.getElementById('report-modal').showModal();
}

async function handleReportSubmit(e) {
  e.preventDefault();
  const route = state.routes.find((r) => r.id === state.reportRouteId);
  if (!route) return;
  const submitBtn = document.getElementById('report-submit-btn');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const me = getCurrentIdentity();
    const ok = await submitHoldReport({
      routeId: route.id,
      routeName: route.name,
      wall: route.focus || 'wall_D',
      reason: state.reportReason,
      note: document.getElementById('report-note-input')?.value || '',
      reporterName: me.hasCustomName || me.isLinked ? me.name : '',
    });
    closeModalAnimated(document.getElementById('report-modal'));
    showToast(ok ? t('report.submittedToast') : t('toast.cloudNotReady'), 2600);
    if (ok && state.cloudUser?.isAdmin) refreshAdminReportsBadgeQuietly();
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

async function refreshAdminReportsBadgeQuietly() {
  if (!state.cloudUser?.isAdmin || !isCloudReady()) return;
  const reports = await fetchHoldReports();
  state.holdReports = reports;
  const openN = reports.filter((r) => r.status === 'open').length;
  const badge = document.getElementById('admin-reports-badge');
  const sub = document.getElementById('admin-reports-sub');
  if (badge) {
    badge.hidden = openN === 0;
    badge.textContent = String(openN);
  }
  if (sub) {
    sub.textContent = openN > 0 ? t('admin.openCount', { n: openN }) : t('admin.reportsEmpty');
  }
}

function openBatchPrintWindow(title, cardsHtml) {
  const w = window.open('', '_blank', 'width=860,height=920');
  if (!w) {
    showToast(t('toast.allowPopupsPrint'), 2600, { allowOverModal: true });
    return;
  }
  w.document.write(`<!doctype html><html><head><title>${escapeHtml(title)}</title><style>
    body{margin:0;padding:18px;font-family:-apple-system,BlinkMacSystemFont,'Hiragino Sans',sans-serif;background:#fff;color:#1c1917}
    .page-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}
    .sticker-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
    .card{border:1px solid #e5e0d8;border-radius:16px;padding:14px;text-align:center;break-inside:avoid}
    .card svg{width:100%;height:auto;max-width:340px;display:block;margin:0 auto}
    .st-grade{display:inline-block;padding:2px 8px;border-radius:99px;background:#bc4620;color:#fff;font-weight:700;font-size:12px}
    .st-name{font-weight:700;font-size:13px;margin:6px 0 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .st-sub{font-size:11px;color:#5e5851}
    @media print{@page{margin:10mm}}
  </style></head><body>${cardsHtml}<script>setTimeout(()=>window.print(),300)<\/script></body></html>`);
  w.document.close();
}

async function renderAdminModalBody() {
  const body = document.getElementById('admin-modal-body');
  const titleEl = document.getElementById('admin-modal-title');
  if (!body || !titleEl) return;
  body.innerHTML = '';

  if (state.adminModalView === 'balance') {
    titleEl.textContent = t('admin.balanceTitle');
    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = t('admin.balanceSub');
    body.appendChild(sub);

    const walls = ['wall_A', 'wall_B', 'wall_C', 'wall_D', 'wall_E', 'wall_F'];
    const bands = [
      { id: 'beg', label: '8–6級' },
      { id: 'mid', label: '5–3級' },
      { id: 'adv', label: '2–1級' },
      { id: 'dan', label: '初段+' },
    ];
    let html = '<div class="admin-matrix-wrap"><table class="admin-matrix-table"><thead><tr><th></th>';
    for (const b of bands) html += `<th>${escapeHtml(b.label)}</th>`;
    html += `<th>${escapeHtml(t('browse.filterAny'))}</th></tr></thead><tbody>`;
    for (const wk of walls) {
      const wr = state.routes.filter((r) => routeMatchesWall(r, wk));
      html += `<tr><th>${escapeHtml(getWallLabel(wk))}</th>`;
      for (const b of bands) {
        const cnt = wr.filter((r) => getGradeInfo(r.gradeIndex).band === b.id).length;
        html += `<td class="${cnt === 0 ? 'is-zero' : (cnt >= 5 ? 'is-hot' : '')}">${cnt}</td>`;
      }
      html += `<td><strong>${wr.length}</strong></td></tr>`;
    }
    html += '</tbody></table></div>';
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    body.appendChild(wrap);

    const zeroRoutes = state.routes.filter((r) => r.source === 'cloud' && Number(r.topCount || 0) === 0);
    const k = document.createElement('div');
    k.className = 'section-kicker';
    k.textContent = t('admin.balanceZeroSends', { n: zeroRoutes.length });
    body.appendChild(k);
    const ul = document.createElement('ul');
    ul.className = 'grouped-list collection-list';
    const dlg = document.getElementById('admin-modal');
    for (const r of zeroRoutes.slice(0, 15)) {
      const g = getGradeInfo(r.gradeIndex);
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'route-row-btn';
      b.innerHTML = `<span class="route-row-main"><span class="grade-swatch ${g.cls}">${formatGradeHtml(g)}</span><span class="route-row-text"><span class="route-row-name">${escapeHtml(r.name)}</span><span class="route-row-sub">${escapeHtml(getWallLabel(r.focus))}</span></span></span>`;
      b.addEventListener('click', () => jumpToClimbFromModal(dlg, r));
      li.appendChild(b);
      ul.appendChild(li);
    }
    body.appendChild(ul);
    return;
  }

  if (state.adminModalView === 'batch_qr') {
    titleEl.textContent = t('admin.batchQrTitle');
    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = t('admin.batchQrSub');
    body.appendChild(sub);

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'btn-primary btn-full liquid-press';
    allBtn.textContent = t('admin.batchQrAllWalls');
    allBtn.addEventListener('click', () => {
      const picks = [
        ['all', getWallLabel('overview')], ['a', getWallLabel('wall_A')], ['b', getWallLabel('wall_B')],
        ['c', getWallLabel('wall_C')], ['d', getWallLabel('wall_D')], ['e', getWallLabel('wall_E')], ['f', getWallLabel('wall_F')],
      ];
      const cards = picks.map(([id, lbl]) => {
        const u = new URL(window.location.href);
        u.hash = '';
        u.search = id === 'all' ? '' : `?wall=${id.toUpperCase()}`;
        return `<div class="card">${buildGymPlacardSvg(u.toString(), lbl)}</div>`;
      }).join('');
      openBatchPrintWindow('Open Climb 3D — All Walls QR', `<div class="page-grid">${cards}</div>`);
    });
    body.appendChild(allBtn);

    const stBtn = document.createElement('button');
    stBtn.type = 'button';
    stBtn.className = 'btn-tonal btn-full';
    stBtn.textContent = t('admin.batchQrStickers');
    stBtn.addEventListener('click', () => {
      const list = getFilteredRoutesForTab(state.activeTab).slice(0, 24);
      const cards = list.map((r) => {
        const url = encodeRouteToUrl(r);
        const qr = generateQrSvg(url, { size: 150, ariaLabel: t('qr.ariaLabel'), fallbackLabel: t('qr.tooLongFallback') });
        return `<div class="card">${qr}<div class="st-name">${escapeHtml(r.name)}</div><span class="st-grade">${escapeHtml(formatGradeText(getGradeInfo(r.gradeIndex)))}</span> <span class="st-sub">${escapeHtml(getWallLabel(r.focus))}</span></div>`;
      }).join('');
      openBatchPrintWindow('Open Climb 3D — Climb Stickers', `<div class="sticker-grid">${cards}</div>`);
    });
    body.appendChild(stBtn);
    return;
  }

  // Reports queue
  titleEl.textContent = t('admin.reportsTitle');
  body.innerHTML = `<div class="ascents-loading">${escapeHtml(t('ascents.loading'))}</div>`;
  const reports = await fetchHoldReports();
  state.holdReports = reports;
  refreshAdminReportsBadgeQuietly();
  body.innerHTML = '';
  if (!reports.length) {
    body.innerHTML = `<p class="empty-log-note">${escapeHtml(t('admin.reportsEmpty'))}</p>`;
    return;
  }
  const reasonMap = {
    spinning: t('report.reasonSpinning'),
    broken: t('report.reasonBroken'),
    missing_tape: t('report.reasonTape'),
    wrong_holds: t('report.reasonHolds'),
    other: t('report.reasonOther'),
  };
  const dlg = document.getElementById('admin-modal');
  for (const rep of reports) {
    const card = document.createElement('div');
    card.className = 'report-item-card';
    const isResolved = rep.status === 'resolved';
    const when = formatRelativeTime(rep.createdAtMs);
    card.innerHTML = `
      <div class="report-item-head">
        <strong>${escapeHtml(reasonMap[rep.reason] || rep.reason)}</strong>
        <span class="row-status-tag ${isResolved ? 'is-top' : 'is-zone'}">${escapeHtml(isResolved ? t('admin.reportResolved') : t('admin.reportOpen'))}</span>
      </div>
      <div class="sub-meta">${escapeHtml(rep.routeName || rep.routeId)} · ${escapeHtml(getWallLabel(rep.wall))}${when ? ` · ${escapeHtml(when)}` : ''}</div>
      ${rep.note ? `<p class="beta-notes-text">${escapeHtml(rep.note)}</p>` : ''}
    `;
    const acts = document.createElement('div');
    acts.className = 'report-item-actions';

    const targetR = state.routes.find((x) => x.id === rep.routeId);
    if (targetR) {
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'btn-tonal is-sm-btn';
      goBtn.textContent = t('climb.view');
      goBtn.addEventListener('click', () => jumpToClimbFromModal(dlg, targetR));
      acts.appendChild(goBtn);
    }

    const togBtn = document.createElement('button');
    togBtn.type = 'button';
    togBtn.className = 'btn-tonal is-sm-btn';
    togBtn.textContent = isResolved ? t('admin.reportReopen') : t('admin.reportResolve');
    togBtn.addEventListener('click', async () => {
      await resolveHoldReport(rep.id, isResolved ? 'open' : 'resolved');
      renderAdminModalBody();
    });
    acts.appendChild(togBtn);

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn-tonal is-sm-btn is-danger-tonal';
    delBtn.textContent = t('admin.reportDelete');
    delBtn.addEventListener('click', async () => {
      await deleteHoldReport(rep.id);
      renderAdminModalBody();
    });
    acts.appendChild(delBtn);

    card.appendChild(acts);
    body.appendChild(card);
  }
}

function openAdminStudioView(viewName) {
  state.adminModalView = viewName;
  handoffModal(document.getElementById('account-modal'), () => {
    const dlg = document.getElementById('admin-modal');
    if (!dlg.open) dlg.showModal();
    renderAdminModalBody();
  });
}

// ============================================================================
// DIALOG ANIMATED ESCAPE & LIGHT-DISMISS, POPOVER FALLBACK, COPY & SWIPE
// ============================================================================
function initDialogAnimatedDismiss() {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog.modal-dialog')) {
    // Intercept Escape key: block dismissal on closedby="none" (#lang-modal FIX-12), animate exit otherwise!
    dialog.addEventListener('cancel', (e) => {
      if (dialog.getAttribute('closedby') === 'none') {
        e.preventDefault();
        return;
      }
      if (prefersReducedMotion()) return;
      e.preventDefault();
      closeModalAnimated(dialog, 'cancel');
    });

    if (dialog.getAttribute('closedby') === 'any') {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = e.target === dialog && outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && e.target === dialog && outside(e, dialog)) {
          e.preventDefault();
          closeModalAnimated(dialog);
        }
        pressedOutside = false;
      });
    }
  }
}

function initPopoverAnchorFallback() {
  if (CSS.supports('position-area: block-end')) return;
  const pairs = [
    ['climb-more-btn', 'climb-more-popover'],
    ['catalog-explore-btn', 'catalog-explore-popover'],
  ];
  for (const [trigId, popId] of pairs) {
    const trigger = document.getElementById(trigId);
    const pop = document.getElementById(popId);
    if (!trigger || !pop) continue;
    pop.addEventListener('beforetoggle', (e) => {
      if (e.newState !== 'open') return;
      const tr = trigger.getBoundingClientRect();
      pop.style.top = `${Math.min(window.innerHeight - 210, tr.bottom + 8)}px`;
      pop.style.right = `${Math.max(12, window.innerWidth - tr.right)}px`;
      pop.style.left = 'auto';
    });
  }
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
    if (tip) tip.textContent = ok ? t('qr.copied') : t('qr.copyFailed');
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

function initFirstVisitLanguagePrompt() {
  const dlg = document.getElementById('lang-modal');
  const form = document.getElementById('lang-picker-form');
  if (!dlg || !form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const chosen = e.submitter?.value === 'en' ? 'en' : 'ja';
    haptic(10);
    applyLanguage(chosen, { persist: true, announceSwitch: false });
    closeModalAnimated(dlg, chosen);
  });

  dlg.addEventListener('close', () => {
    const val = dlg.returnValue;
    dlg.returnValue = '';
    if (!hasStoredLang()) {
      const fallback = val === 'en' ? 'en' : 'ja';
      applyLanguage(fallback, { persist: true, announceSwitch: false });
    }
  });

  if (!hasStoredLang()) {
    requestAnimationFrame(() => {
      if (!dlg.open) dlg.showModal();
    });
  }
}

// ============================================================================
// BOOTSTRAP
// ============================================================================
async function boot() {
  loadLocalStore();
  applyLanguage(detectInitialLang(), { persist: false, announceSwitch: false });
  applyThemePreference(state.themePref, false);
  initCategoryTabs();
  initBottomSheetGestures();
  initDialogAnimatedDismiss();
  initPopoverAnchorFallback();
  initCopyButtons();
  initFlatPinchZoom();
  initClimbDockSwipe();
  initThree();

  // Register offline basement-gym PWA Service Worker (IDEA-3)
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const params = new URLSearchParams(window.location.search);
  const urlWallParam = (params.get('wall') || '').toLowerCase();
  const urlCloudRouteId = (params.get('c') || params.get('route') || '').trim();
  const urlClimberUid = (params.get('climber') || '').trim();

  let initialWall = URL_WALL_MAP[urlWallParam] || null;
  if (!initialWall) {
    if (state.prefs.startWall === 'last') {
      try {
        const lastW = localStorage.getItem(LAST_WALL_KEY);
        if (lastW && VALID_FOCUS_KEYS.has(lastW)) initialWall = lastW;
      } catch (_) {}
    } else if (VALID_FOCUS_KEYS.has(state.prefs.startWall)) {
      initialWall = state.prefs.startWall;
    }
  }
  initialWall = initialWall || 'overview';

  const resp = await fetch(`./gym_data.json?${ASSET_VER}`);
  state.data = await resp.json();

  const shared = decodeRouteFromHash();
  const priorityWall = shared?.focus || initialWall;
  loadGymInto3DProgressive(state.data, priorityWall);

  loadInitialRoutes();
  renderAccountUI();
  syncPreferencesUI();

  const pendingCloudId = urlCloudRouteId || shared?.cloudId || null;

  if (shared) {
    const existing = state.routes.find((r) => r.id === (pendingCloudId || shared.id));
    const targetRoute = existing || shared;
    // FIX-1: Only persist local-only #r= routes; cloud-backed ?c= links hydrate cleanly without duplicating!
    if (!existing && !pendingCloudId) {
      state.routes = sortRoutes([shared, ...state.routes]);
      saveLocalRoutes();
    } else if (!existing && pendingCloudId) {
      state.routes = sortRoutes([shared, ...state.routes]);
    }
    activateCategoryTab(targetRoute.category, true);
    renderRouteLists();
    enterClimbMode(targetRoute, { fly: true });
    showToast(t('toast.openedShared', { name: targetRoute.name, grade: formatGradeText(getGradeInfo(targetRoute.gradeIndex)) }), 2400);
  } else {
    setWallFilter(initialWall, { fly: false, instantThumb: true });
    if (isDesktopLayout()) {
      enterBrowseMode({ flyToCurrentWall: false, refreshList: true });
    } else {
      enterSpatialMode({ flyToCurrentWall: false, refreshList: true });
    }
    requestAnimationFrame(() => {
      updateCameraTargetOffset(true);
      flyCameraTo(initialWall, { duration: 1 });
      syncAllLiquidThumbs(true);
    });
  }

  document.fonts?.ready?.then(() => syncAllLiquidThumbs(true));

  // Support in-app #r= hash navigation
  window.addEventListener('hashchange', () => {
    const hashRoute = decodeRouteFromHash();
    if (!hashRoute) return;
    const matchId = hashRoute.cloudId || hashRoute.id;
    const existing = state.routes.find((r) => r.id === matchId);
    const target = existing || hashRoute;
    if (!existing && !hashRoute.cloudId) {
      state.routes = sortRoutes([hashRoute, ...state.routes]);
      saveLocalRoutes();
    }
    activateCategoryTab(target.category, true);
    renderRouteLists();
    enterClimbMode(target, { fly: true });
  });

  // Background cloud sync + ?c=<id> / ?route=<id> / ?climber=<uid> hydration (FIX-1 + IDEA-16)
  initCloud({ onAuthChange: handleAuthSessionChange }).then(async () => {
    renderAccountUI();
    if (pendingCloudId && isCloudReady()) {
      const liveRoute = state.routes.find((r) => r.id === pendingCloudId) || await fetchCloudRouteById(pendingCloudId);
      if (liveRoute) {
        // Remove transient #r= placeholder if its local id differed from the canonical cloud doc id
        if (shared && shared.id !== liveRoute.id) {
          state.routes = state.routes.filter((r) => r.id !== shared.id);
        }
        // FIX-1: Upsert single route without wiping the rest of the catalog!
        upsertCloudRoute(liveRoute);
        if (!shared || state.activeRouteId === shared.id || state.activeRouteId === liveRoute.id) {
          activateCategoryTab(liveRoute.category, true);
          enterClimbMode(liveRoute, { fly: !shared });
        }
      } else if (!shared) {
        showToast(t('toast.routeNotFound'), 2800);
      }
    }
    if (urlClimberUid) {
      let prof = state.profileCache.get(urlClimberUid) || {};
      if (isCloudReady()) {
        try {
          const pMap = await hydratePublicProfiles([urlClimberUid]);
          if (pMap?.has(urlClimberUid)) {
            prof = pMap.get(urlClimberUid);
            state.profileCache.set(urlClimberUid, prof);
          }
        } catch (_) {}
      }
      openClimberModal(urlClimberUid, prof);
    }
  });

  // FIX-4 & FIX-5: Respect 10-min TTL on tab return (no 2-min Spark quota storms) + retry offline ascents
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') {
      hiddenAtMs = Date.now();
    } else if (document.visibilityState === 'visible' && isCloudReady()) {
      const awayMs = hiddenAtMs ? Date.now() - hiddenAtMs : 0;
      if (awayMs > 120_000 && (Date.now() - lastVisibilityRefreshAt) > 120_000) {
        lastVisibilityRefreshAt = Date.now();
        try {
          const fresh = await fetchCloudRoutes({ force: false });
          mergeCloudRoutes(fresh);
        } catch (_) {}
        retryDirtyAscents();
      }
    }
  });
  window.addEventListener('online', () => {
    if (isCloudReady()) retryDirtyAscents();
  });

  // ---- Wire Events ----
  document.getElementById('toast-action-btn').addEventListener('click', () => {
    hideToast();
    if (toastActionCb) toastActionCb();
  });
  document.getElementById('toast-close-btn').addEventListener('click', hideToast);

  document.getElementById('fit-cam-btn').addEventListener('click', () => flyCameraTo(state.wallFilter || 'overview'));
  document.getElementById('wall-filter-clear').addEventListener('click', () => setWallFilter('overview', { fly: true }));

  // Gym Pulse (IDEA-15) & Hold Reverse-Lookup dismiss (IDEA-1)
  document.getElementById('gym-pulse-btn')?.addEventListener('click', () => {
    haptic(6);
    openPulseModal();
  });
  document.getElementById('pulse-refresh-btn')?.addEventListener('click', () => {
    haptic(6);
    renderPulseModalBody(true);
  });
  document.getElementById('pulse-modal-close')?.addEventListener('click', () => {
    closeModalAnimated(document.getElementById('pulse-modal'));
  });
  document.getElementById('hold-lookup-close')?.addEventListener('click', dismissHoldLookup);

  // Catalog collapsible search (IDEA-4) + Sort cycle (Grade -> Newest -> Popular -> Recommended) + Explore Popover (IDEA-7)
  const catSearchToggle = document.getElementById('catalog-search-toggle');
  const catSearchWrap = document.getElementById('catalog-search-wrap');
  const catSearchInput = document.getElementById('catalog-search-input');
  catSearchToggle?.addEventListener('click', () => {
    state.catalogSearchOpen = !state.catalogSearchOpen;
    setOpenAttr(catSearchWrap, state.catalogSearchOpen);
    catSearchToggle.setAttribute('aria-expanded', String(state.catalogSearchOpen));
    haptic(6);
    if (state.catalogSearchOpen) {
      requestAnimationFrame(() => catSearchInput?.focus());
    } else if (state.catalogSearch) {
      state.catalogSearch = '';
      if (catSearchInput) catSearchInput.value = '';
      renderRouteLists();
    }
  });
  catSearchInput?.addEventListener('input', (e) => {
    state.catalogSearch = e.target.value;
    renderRouteLists();
  });

  document.getElementById('catalog-sort-btn').addEventListener('click', () => {
    const order = ['grade', 'newest', 'popular', 'rated'];
    const idx = order.indexOf(state.sortBy);
    state.sortBy = order[(idx + 1) % order.length];
    haptic(6);
    renderRouteLists();
  });

  // Warm-Up Ladder & Random Unsent Picker (IDEA-7)
  document.getElementById('explore-warmup-btn')?.addEventListener('click', () => {
    haptic(6);
    openWarmupModal();
  });
  document.getElementById('explore-random-btn')?.addEventListener('click', () => {
    haptic(8);
    pickRandomUnsentClimb();
  });
  document.getElementById('warmup-modal-close')?.addEventListener('click', () => {
    closeModalAnimated(document.getElementById('warmup-modal'));
  });
  document.getElementById('warmup-start-btn')?.addEventListener('click', () => {
    const queue = buildWarmupQueue(state.warmupTargetGrade);
    if (!queue.length) return;
    state.warmupQueue = queue.map((r) => r.id);
    state.warmupIdx = 0;
    haptic(12);
    closeModalAnimated(document.getElementById('warmup-modal'));
    enterClimbMode(queue[0], { fly: true });
    updateWarmupBanner();
  });
  document.getElementById('warmup-exit-btn')?.addEventListener('click', () => {
    haptic(6);
    exitWarmupLadder();
  });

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

  document.getElementById('climb-bookmark-btn')?.addEventListener('click', () => toggleProjectBookmark(getActiveRoute()));
  document.getElementById('desk-bookmark-btn')?.addEventListener('click', () => toggleProjectBookmark(getActiveRoute()));
  document.getElementById('climb-share-btn').addEventListener('click', () => openRouteShareModal(getActiveRoute()));
  document.getElementById('desk-share-btn').addEventListener('click', () => openRouteShareModal(getActiveRoute()));

  // Interactive Social Actions in Mobile & Desktop Climb View
  const openActiveSetterProfile = () => {
    const r = getActiveRoute();
    if (!r || isOfficialSetterRoute(r)) return;
    const p = getEffectiveProfileFor(r.setterUid, {
      name: r.setterName || 'Climber',
      photo: r.setterPhoto || '',
      avatarColor: r.setterAvatarColor || '',
      avatarIcon: r.setterAvatarIcon || 'initials',
    });
    openClimberModal(r.setterUid || null, p);
  };
  document.getElementById('mobile-setter-btn').addEventListener('click', openActiveSetterProfile);
  document.getElementById('desk-setter-btn').addEventListener('click', openActiveSetterProfile);
  document.getElementById('mobile-leaderboard-bar').addEventListener('click', () => openAscentsModal(getActiveRoute()));
  document.getElementById('desk-ascents-open-btn').addEventListener('click', () => openAscentsModal(getActiveRoute()));
  document.getElementById('desk-your-rank-btn').addEventListener('click', () => openAscentsModal(getActiveRoute()));
  document.getElementById('mobile-flash-btn').addEventListener('click', toggleFlash);
  document.getElementById('desk-flash-btn').addEventListener('click', toggleFlash);

  // Overflow Popover items + Broken/Spinning Hold Report (IDEA-13)
  document.getElementById('pop-recenter-btn').addEventListener('click', () => {
    closeClimbMorePopover();
    flyCameraToRoute(getActiveRoute());
  });
  document.getElementById('pop-spotlight-btn').addEventListener('click', () => {
    closeClimbMorePopover();
    state.spotlight = !state.spotlight;
    state.prefs.spotlight = state.spotlight;
    savePrefs();
    syncPreferencesUI();
    redrawAllPanels();
    renderClimbView();
  });
  document.getElementById('pop-report-btn')?.addEventListener('click', () => {
    openReportModal(getActiveRoute());
  });
  document.getElementById('report-reason-grid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-report-reason]');
    if (!btn) return;
    state.reportReason = btn.dataset.reportReason;
    haptic(6);
    for (const b of document.querySelectorAll('#report-reason-grid [data-report-reason]')) {
      b.setAttribute('aria-pressed', String(b.dataset.reportReason === state.reportReason));
    }
  });
  document.getElementById('report-form')?.addEventListener('submit', handleReportSubmit);
  document.getElementById('report-modal-close')?.addEventListener('click', () => {
    closeModalAnimated(document.getElementById('report-modal'));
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

  // Smooth Grid-Row Mobile Beta Drawer toggle + Prev/Next climb stepping
  document.getElementById('mobile-beta-toggle').addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const drawer = document.getElementById('mobile-beta-drawer');
    const nextOpen = drawer.dataset.open !== 'true';
    setOpenAttr(drawer, nextOpen);
    btn.setAttribute('aria-expanded', String(nextOpen));
    haptic(6);
    updateCameraTargetOffset(false);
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

  // Create Mode Entry & Setter Tools (Undo, Redo, Hold Heatmap)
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
  document.getElementById('redo-btn')?.addEventListener('click', redoLastEdit);
  document.getElementById('setter-heatmap-btn')?.addEventListener('click', () => {
    state.setterHeatmap = !state.setterHeatmap;
    haptic(6);
    updateSetterCounts();
    redrawAllPanels();
    if (state.viewMode === 'flat') renderFlatStrip();
  });
  document.getElementById('clear-holds-btn').addEventListener('click', async () => {
    const n = Object.keys(state.selected).length;
    if (!n) return;
    const ok = await confirmAction({
      title: t('confirm.clearHoldsTitle'),
      desc: t('confirm.clearHoldsDesc', { n }),
      okLabel: t('confirm.clearOk'),
      cancelLabel: t('confirm.keep'),
    });
    if (!ok) return;
    pushUndo();
    state.selected = {};
    clearSetterDraftFromSession();
    redrawAllPanels();
  });
  document.getElementById('setter-cancel-btn').addEventListener('click', requestExitSetterMode);
  document.getElementById('setter-save-btn').addEventListener('click', openSaveModal);

  // Publish Modal Form (Back returns to Setter Mode without clearing holds! + Inline Validation + Admin Save & Next)
  const saveModal = document.getElementById('save-modal');
  document.getElementById('save-modal-close').addEventListener('click', () => closeModalAnimated(saveModal));
  document.getElementById('save-back-btn').addEventListener('click', () => closeModalAnimated(saveModal));
  document.getElementById('save-is-gym-tape').addEventListener('change', (e) => {
    setOpenAttr(document.getElementById('tape-fields-wrap'), e.target.checked);
  });
  document.getElementById('save-setter-name').addEventListener('input', (e) => {
    const row = document.getElementById('save-claim-self-fa-row');
    if (row && !state.editingRouteId) {
      row.hidden = e.target.value.trim().length === 0;
    }
  });
  document.getElementById('route-name')?.addEventListener('input', (e) => {
    e.target.setAttribute('aria-invalid', 'false');
    const err = document.getElementById('route-name-error');
    if (err) { err.hidden = true; err.textContent = ''; }
  });
  document.getElementById('route-beta-url')?.addEventListener('input', (e) => {
    e.target.setAttribute('aria-invalid', 'false');
    const err = document.getElementById('route-beta-url-error');
    if (err) { err.hidden = true; err.textContent = ''; }
  });
  document.getElementById('save-and-next-btn')?.addEventListener('click', () => confirmSaveRoute({ setNext: true }));
  document.getElementById('save-route-form').addEventListener('submit', (e) => {
    e.preventDefault();
    confirmSaveRoute({ setNext: false });
  });

  // Share / QR / Story Card PNG Modal (IDEA-2 + FIX-1 + FIX-8)
  const qrModal = document.getElementById('qr-modal');
  const stabQr = document.getElementById('stab-qr');
  const stabCard = document.getElementById('stab-card');
  document.getElementById('qr-modal-close').addEventListener('click', () => closeModalAnimated(qrModal));
  document.getElementById('qr-done-btn').addEventListener('click', () => closeModalAnimated(qrModal));
  stabQr?.addEventListener('click', () => { haptic(6); activateShareMode('qr', false); });
  stabCard?.addEventListener('click', () => { haptic(6); activateShareMode('card', false); });
  if (stabQr && stabCard) {
    wireTabKeyboardNav(document.getElementById('share-mode-bar'), [stabQr, stabCard], (idx) =>
      activateShareMode(idx === 1 ? 'card' : 'qr', false)
    );
  }
  const ratioStory = document.getElementById('card-ratio-story');
  const ratioPost = document.getElementById('card-ratio-post');
  const setCardRatio = (next) => {
    state.cardRatio = next;
    ratioStory?.setAttribute('aria-pressed', String(next === 'story'));
    ratioPost?.setAttribute('aria-pressed', String(next === 'post'));
    haptic(6);
    renderStoryCardCanvas();
  };
  ratioStory?.addEventListener('click', () => setCardRatio('story'));
  ratioPost?.addEventListener('click', () => setCardRatio('post'));
  document.getElementById('story-card-download-btn')?.addEventListener('click', downloadStoryCardPng);
  document.getElementById('story-card-share-btn')?.addEventListener('click', shareStoryCardImage);

  document.getElementById('native-share-btn').addEventListener('click', async () => {
    const url = document.getElementById('share-url-input').value;
    let title = 'Open Climb 3D';
    if (state.shareProfileMode) {
      title = `${getCurrentIdentity().name} · ${t('crew.shareProfileTitle')}`;
    } else {
      const target = state.shareRouteObj || getActiveRoute();
      if (target) title = `${target.name} (${formatGradeText(getGradeInfo(target.gradeIndex))})`;
    }
    try { await navigator.share({ title, url }); } catch (_) {}
  });
  document.getElementById('qr-download-btn').addEventListener('click', () => {
    const svgHtml = document.getElementById('qr-svg-host').innerHTML;
    const baseName = state.shareProfileMode
      ? getCurrentIdentity().name
      : (state.shareRouteObj?.name || getActiveRoute()?.name || 'climb');
    const slug = safeFileSlug(baseName, 'qr');
    const blob = new Blob([svgHtml], { type: 'image/svg+xml' });
    triggerBlobDownload(blob, `open-climb-${slug}.svg`);
  });

  // 2-Tab Profile Sheet (Logbook | Settings) + WAI-ARIA Arrow Keys + Share Profile QR + Today Session Share
  const accountModal = document.getElementById('account-modal');
  const ptabLog = document.getElementById('ptab-logbook');
  const ptabSet = document.getElementById('ptab-settings');
  document.getElementById('account-open-btn').addEventListener('click', () => openProfileModal('logbook'));
  document.getElementById('account-modal-close').addEventListener('click', () => closeModalAnimated(accountModal));
  document.getElementById('profile-share-qr-btn')?.addEventListener('click', openProfileShareQrModal);
  document.getElementById('today-session-share-btn')?.addEventListener('click', openTodaySessionShareCard);
  ptabLog.addEventListener('click', () => activateProfileTab('logbook', false));
  ptabSet.addEventListener('click', () => activateProfileTab('settings', false));
  wireTabKeyboardNav(document.getElementById('profile-tab-bar'), [ptabLog, ptabSet], (idx) =>
    activateProfileTab(idx === 1 ? 'settings' : 'logbook', false)
  );
  const jumpToSettings = () => {
    activateProfileTab('settings', false);
    if (!isCoarsePointer()) requestAnimationFrame(() => document.getElementById('user-name-input')?.focus());
  };
  document.getElementById('jump-to-settings-btn').addEventListener('click', jumpToSettings);
  document.getElementById('modal-avatar-btn').addEventListener('click', jumpToSettings);
  document.getElementById('logbook-backup-row').addEventListener('click', () => {
    activateProfileTab('settings', false);
    triggerGoogleLinkFlow();
  });

  // Personal Collection: 3-Tab Progress (Grades | Walls | Calendar), Calendar Nav, Sort Cycle, Filters, Search
  const pmodeGrades = document.getElementById('pmode-grades');
  const pmodeWalls = document.getElementById('pmode-walls');
  const pmodeCal = document.getElementById('pmode-calendar');
  pmodeGrades.addEventListener('click', () => { haptic(6); activateProgressMode('grades', false); });
  pmodeWalls.addEventListener('click', () => { haptic(6); activateProgressMode('walls', false); });
  pmodeCal?.addEventListener('click', () => { haptic(6); activateProgressMode('calendar', false); });
  const pmodeBtns = [pmodeGrades, pmodeWalls, pmodeCal].filter(Boolean);
  wireTabKeyboardNav(document.getElementById('progress-mode-bar'), pmodeBtns, (idx) =>
    activateProgressMode(idx === 2 ? 'calendar' : (idx === 1 ? 'walls' : 'grades'), false)
  );
  document.getElementById('cal-prev-month')?.addEventListener('click', () => {
    state.calMonth -= 1;
    if (state.calMonth < 0) { state.calMonth = 11; state.calYear -= 1; }
    haptic(6);
    renderMonthlyCalendar();
  });
  document.getElementById('cal-next-month')?.addEventListener('click', () => {
    state.calMonth += 1;
    if (state.calMonth > 11) { state.calMonth = 0; state.calYear += 1; }
    haptic(6);
    renderMonthlyCalendar();
  });

  document.getElementById('collection-sort-btn').addEventListener('click', () => {
    const order = ['recent', 'hardest', 'wall', 'podiums'];
    const idx = order.indexOf(state.logbookSort);
    state.logbookSort = order[(idx + 1) % order.length];
    haptic(6);
    renderAccountModalStats();
  });

  for (const b of document.querySelectorAll('#logbook-filter-bar [data-log-filter]')) {
    b.addEventListener('click', () => {
      state.logbookFilter = b.dataset.logFilter;
      haptic(6);
      renderAccountModalStats();
    });
  }
  document.getElementById('collection-active-filter-clear').addEventListener('click', () => {
    state.logbookGradeFilter = null;
    state.logbookWallFilter = null;
    state.logbookMedalFilter = null;
    haptic(6);
    renderAccountModalStats();
  });
  document.getElementById('logbook-search-input').addEventListener('input', (e) => {
    state.logbookSearch = e.target.value;
    renderAccountModalStats();
  });
  document.getElementById('logbook-explore-btn').addEventListener('click', () => {
    closeModalAnimated(accountModal);
    enterBrowseMode({ flyToCurrentWall: false });
  });

  // Chronological Leaderboard Sheet (Tops | Zones, Setter Header, Your Rank Jump, Inline Claim)
  const ascentsModal = document.getElementById('ascents-modal');
  const atabTops = document.getElementById('atab-tops');
  const atabZones = document.getElementById('atab-zones');
  document.getElementById('ascents-modal-close').addEventListener('click', () => closeModalAnimated(ascentsModal));
  ascentsModal.addEventListener('close', disconnectRankObserver);
  atabTops.addEventListener('click', () => activateAscentsTab('tops', false));
  atabZones.addEventListener('click', () => activateAscentsTab('zones', false));
  wireTabKeyboardNav(document.getElementById('ascents-tab-bar'), [atabTops, atabZones], (idx) =>
    activateAscentsTab(idx === 1 ? 'zones' : 'tops', false)
  );
  document.getElementById('ascents-setter-btn').addEventListener('click', () => {
    const r = state.routes.find((x) => x.id === state.ascentsModalRouteId);
    if (!r || isOfficialSetterRoute(r)) return;
    const p = getEffectiveProfileFor(r.setterUid, {
      name: r.setterName || 'Climber',
      photo: r.setterPhoto || '',
      avatarColor: r.setterAvatarColor || '',
      avatarIcon: r.setterAvatarIcon || 'initials',
    });
    handoffModal(ascentsModal, () => openClimberModal(r.setterUid || null, p, { fromRouteId: r.id }));
  });
  document.getElementById('ascents-your-rank-bar').addEventListener('click', () => {
    const row = document.getElementById('ascents-my-row');
    if (row) row.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
  });
  document.getElementById('ascents-claim-form').addEventListener('submit', handleAscentsInlineClaim);

  const climberModal = document.getElementById('climber-modal');
  const ctabSets = document.getElementById('ctab-sets');
  const ctabSends = document.getElementById('ctab-sends');
  document.getElementById('climber-modal-close').addEventListener('click', () => closeModalAnimated(climberModal));
  document.getElementById('climber-back-btn').addEventListener('click', () => {
    const returnId = state.climberReturnToRouteId;
    if (returnId) {
      const r = state.routes.find((x) => x.id === returnId);
      if (r) {
        handoffModal(climberModal, () => openAscentsModal(r));
        return;
      }
    }
    closeModalAnimated(climberModal);
  });
  ctabSets.addEventListener('click', () => activateClimberTab('sets', false));
  ctabSends.addEventListener('click', () => activateClimberTab('sends', false));
  wireTabKeyboardNav(document.getElementById('climber-tab-bar'), [ctabSets, ctabSends], (idx) =>
    activateClimberTab(idx === 1 ? 'sends' : 'sets', false)
  );

  // Unified Display Name, Height & Badge Customizer Form
  document.getElementById('display-name-form').addEventListener('submit', handleDisplayNameSubmit);
  document.getElementById('pref-use-google-photo').addEventListener('change', (e) => {
    applyBadgeChange({ useGooglePhoto: e.target.checked });
  });

  // Language, Appearance, Grade Scale & Climbing Preferences
  for (const b of document.querySelectorAll('#lang-seg-control button')) {
    b.addEventListener('click', () => {
      const next = b.dataset.langChoice === 'en' ? 'en' : 'ja';
      if (next === getLang()) return;
      haptic(8);
      applyLanguage(next, { persist: true, announceSwitch: true });
    });
  }
  for (const b of document.querySelectorAll('#theme-seg-control button')) {
    b.addEventListener('click', () => applyThemePreference(b.dataset.themeChoice, true));
  }
  for (const b of document.querySelectorAll('#grade-scale-control button')) {
    b.addEventListener('click', () => applyGradeScale(b.dataset.gradeScale, true));
  }
  document.getElementById('pref-spotlight').addEventListener('change', (e) => {
    state.prefs.spotlight = e.target.checked;
    state.spotlight = e.target.checked;
    savePrefs();
    redrawAllPanels();
    if (state.appMode === 'climb') renderClimbView();
  });
  document.getElementById('pref-outlines').addEventListener('change', (e) => {
    state.prefs.browseOutlines = e.target.checked;
    savePrefs();
    redrawAllPanels();
  });
  document.getElementById('pref-start-wall').addEventListener('change', (e) => {
    state.prefs.startWall = e.target.value;
    savePrefs();
  });
  document.getElementById('pref-haptics').addEventListener('change', (e) => {
    state.prefs.haptics = e.target.checked;
    savePrefs();
  });

  window.addEventListener('storage', (e) => {
    if (e.key === THEME_KEY) applyThemePreference(e.newValue || 'dark', false);
    if (e.key === LANG_KEY && (e.newValue === 'ja' || e.newValue === 'en')) {
      applyLanguage(e.newValue, { persist: false, announceSwitch: false });
    }
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.themePref === 'light dark') applyThemePreference('light dark', false);
  });

  // Account, Sign-Out Security Cleanup (FIX-19) & JSON Backup Portability
  document.getElementById('google-signin-btn').addEventListener('click', triggerGoogleLinkFlow);
  document.getElementById('google-signout-btn').addEventListener('click', async () => {
    const ok = await confirmAction({
      title: t('confirm.signOutTitle'),
      desc: t('confirm.signOutDesc'),
      okLabel: t('confirm.signOutOk'),
      cancelLabel: t('confirm.staySignedIn'),
    });
    if (!ok) return;
    // Wipe ALL cached user state BEFORE signOutGoogle() so nothing leaks to a fresh anon UID!
    state.ascents = {};
    state.ascentsSyncMeta = { uid: '', lastSyncAtMs: 0 };
    state.routeMyRank.clear();
    state.profileCache.clear();
    state.projects = [];
    state.crewUids = [];
    state.logbookFilter = 'auto';
    state.guestProfile.name = '';
    state.guestProfile.heightCm = null;
    state.guestProfile.avatarColor = '#C84D26';
    state.guestProfile.avatarIcon = 'initials';
    clearSetterDraftFromSession();
    try { localStorage.removeItem(ROUTES_KEY); } catch (_) {}
    saveLocalAscents();
    saveGuestProfile();
    await signOutGoogle();
    renderRouteLists();
    renderAccountUI();
    showToast(t('toast.signedOut'), 2200, { allowOverModal: true });
  });

  const refreshCloud = async () => {
    const list = await fetchCloudRoutes({ force: true });
    mergeCloudRoutes(list);
    showToast(t('toast.climbsSynced'), 1600, { allowOverModal: true });
  };
  document.getElementById('cloud-refresh-btn').addEventListener('click', refreshCloud);
  document.getElementById('guest-refresh-btn').addEventListener('click', refreshCloud);

  document.getElementById('export-logbook-btn').addEventListener('click', exportLogbookJson);
  const importFile = document.getElementById('import-logbook-file');
  document.getElementById('import-logbook-btn').addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', () => {
    if (importFile.files?.[0]) importLogbookJsonFile(importFile.files[0]);
    importFile.value = '';
  });
  document.getElementById('reset-guest-btn').addEventListener('click', handleResetLocalCache);

  // Gym Wall QR Placards (Printable SVG + Smooth handoffModal!)
  const gymQrModal = document.getElementById('gym-qr-modal');
  document.getElementById('open-gym-qr-btn').addEventListener('click', () => {
    handoffModal(accountModal, () => {
      renderGymQrModal();
      gymQrModal.showModal();
    });
  });
  document.getElementById('gym-qr-back-btn').addEventListener('click', () => {
    handoffModal(gymQrModal, () => openProfileModal('settings'));
  });
  document.getElementById('gym-qr-close').addEventListener('click', () => closeModalAnimated(gymQrModal));
  document.getElementById('gym-qr-download-btn').addEventListener('click', () => {
    const svgHtml = document.getElementById('gym-qr-svg-host').innerHTML;
    const blob = new Blob([svgHtml], { type: 'image/svg+xml' });
    triggerBlobDownload(blob, `open-climb-placard-${safeFileSlug(state.gymQrWall, 'wall')}.svg`);
  });
  document.getElementById('gym-qr-print-btn').addEventListener('click', () => {
    const svgHtml = document.getElementById('gym-qr-svg-host').innerHTML;
    const win = window.open('', '_blank', 'width=680,height=840');
    if (!win) {
      showToast(t('toast.allowPopupsPrint'), 2600, { allowOverModal: true });
      return;
    }
    win.document.write(`<!doctype html><html lang="${getLang()}"><head><title>${escapeHtml(t('gymQr.printTitle'))}</title><style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#fff}svg{width:min(92vw,560px);height:auto}@media print{body{background:#fff}}</style></head><body>${svgHtml}<script>window.onload=function(){window.print();}<\/script></body></html>`);
    win.document.close();
  });

  // Admin Studio (IDEA-13, strictly hidden for non-admins) & Admin Config (?admin=1)
  const adminModal = document.getElementById('admin-modal');
  document.getElementById('admin-open-balance-btn')?.addEventListener('click', () => openAdminStudioView('balance'));
  document.getElementById('admin-open-batch-qr-btn')?.addEventListener('click', () => openAdminStudioView('batch_qr'));
  document.getElementById('admin-open-reports-btn')?.addEventListener('click', () => openAdminStudioView('reports'));
  document.getElementById('admin-modal-back-btn')?.addEventListener('click', () => {
    handoffModal(adminModal, () => openProfileModal('settings'));
  });
  document.getElementById('admin-modal-close')?.addEventListener('click', () => closeModalAnimated(adminModal));

  document.getElementById('admin-seed-cloud-btn').addEventListener('click', seedStarterRoutesToCloud);
  document.getElementById('firebase-cfg-save').addEventListener('click', async () => {
    let parsed;
    try {
      parsed = JSON.parse(document.getElementById('firebase-cfg-input').value.trim());
    } catch (err) {
      showToast(t('toast.invalidJson', { msg: err.message }), 2600, { allowOverModal: true });
      return;
    }
    try {
      saveRuntimeFirebaseConfig(parsed);
      const res = await initCloud({ onAuthChange: handleAuthSessionChange });
      renderAccountUI();
      showToast(res.connected ? t('toast.cloudConnected') : t('toast.configSavedCheck'), 2400, { allowOverModal: true });
    } catch (_) {
      showToast(t('toast.invalidConfig'), 2600, { allowOverModal: true });
    }
  });
  document.getElementById('firebase-cfg-clear').addEventListener('click', async () => {
    await clearRuntimeFirebaseConfig();
    state.cloudUser = null;
    state.authSession = null;
    renderAccountUI();
    showToast(t('toast.disconnectedCloud'), 2000, { allowOverModal: true });
  });

  // 2D Zoom controls
  document.getElementById('flat-zoom-in').addEventListener('click', () => { state.flatZoom = Math.min(2.6, state.flatZoom * 1.25); renderFlatStrip(); });
  document.getElementById('flat-zoom-out').addEventListener('click', () => { state.flatZoom = Math.max(0.65, state.flatZoom / 1.25); renderFlatStrip(); });
  document.getElementById('flat-zoom-reset').addEventListener('click', () => { state.flatZoom = 1.0; renderFlatStrip(); });

  // Responsive breakpoint transition
  window.matchMedia('(min-width: 960px)').addEventListener('change', () => {
    setAppMode(state.appMode);
    if (state.appMode === 'climb') renderClimbView();
    requestAnimationFrame(() => {
      const glHost = document.getElementById('gl-host');
      if (renderer && glHost && glHost.clientWidth && glHost.clientHeight) {
        stageW = glHost.clientWidth;
        stageH = glHost.clientHeight;
        renderer.setSize(stageW, stageH);
      }
      updateCameraTargetOffset(true);
      updateSpatialPins();
      syncAllLiquidThumbs(true);
    });
  });

  // Keyboard shortcuts (Undo, Redo, Escape, Prev/Next climb)
  window.addEventListener('keydown', (e) => {
    if (e.target && e.target.matches('input, textarea, select')) return;
    if (document.querySelector('dialog[open]')) return;
    const key = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && ((e.shiftKey && key === 'z') || key === 'y') && state.settingMode) {
      e.preventDefault();
      redoLastEdit();
    } else if ((e.metaKey || e.ctrlKey) && key === 'z' && state.settingMode) {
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
  // First-visit language selector prompt (shown once until user picks 日本語 or English)
  initFirstVisitLanguagePrompt();
}

boot().catch((err) => {
  console.error(err);
  showToast(t('toast.loadError', { msg: err.message }), 5000, { allowOverModal: true });
});
