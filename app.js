import * as THREE from 'three';
import { OrbitControls } from './vendor/three/OrbitControls.js';
import {
  generateQrSvg,
  generateQrMatrix,
  renderQrPngBlob,
  buildSubtleBRiverLogoSvgGroup,
  drawSubtleBRiverLogoCanvas,
} from './qr.js?v=32';
import { renderShareCard, getShareHeroSpec } from './share-cards.js?v=7';
import {
  BADGE_ICONS,
  BADGE_ICON_BY_ID,
  resolveCanonicalBadgeIconId,
  uiIcon,
  drawCanvasStampIcon,
} from './icons.js?v=31';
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
  formatCompactTimeLocalized,
  getBadgeColorName,
  getBadgeIconName,
  getTapeColorName,
  getLocalizedSeedMeta,
} from './i18n.js?v=44';
import {
  isValidDocId,
  sanitizeHexColor,
  sanitizeAvatarColor,
  sanitizeAvatarPhotoUrl,
  sanitizeBetaVideoUrl,
  isValidBetaVideoUrl,
  sanitizeHeightCm,
  sanitizeFocusKey,
  sanitizeHoldsMap,
  detectInAppBrowser,
  toEpochMs,
  initCloud,
  ensureCloudAuth,
  isCloudConfigured,
  isCloudReady,
  isVerifiedCloudUser,
  isUserBanned,
  getAuthSession,
  getCachedCloudRoutes,
  upsertCachedCloudRoute,
  fastFetchPublicRouteRest,
  fastFetchPublicProfileRest,
  linkOrSignInWithGoogle,
  signOutGoogle,
  clearCloudPersistenceOnSignOut,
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
  scrubMyPublicPhotos,
  deleteMyCloudAccountAndData,
  deleteCloudRoute,
  claimOpenPodiumAfterNaming,
  syncAscentToCloud,
  upsertPublicSendDoc,
  submitHoldReport,
  fetchHoldReports,
  resolveHoldReport,
  deleteHoldReport,
  adminSetRouteHidden,
  adminDeleteSendAndRepair,
  adminRedactProfile,
  adminBanUser,
  adminUnbanUser,
  fetchBannedUsers,
} from './cloud.js?v=34';

// Zero-dependency Popover fallback for Safari 16 / older WebViews (zero third-party CDN!)
const SUPPORTS_NATIVE_POPOVER =
  typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

function isPopoverOpen(el) {
  if (!el) return false;
  if (SUPPORTS_NATIVE_POPOVER) {
    try {
      return el.matches(':popover-open');
    } catch (_) {}
  }
  return el.classList.contains('is-fallback-open');
}

function showPopoverSafe(el) {
  if (!el) return;
  if (SUPPORTS_NATIVE_POPOVER && typeof el.showPopover === 'function') {
    try {
      if (isPopoverOpen(el)) el.hidePopover();
      el.showPopover();
      return;
    } catch (_) {}
  }
  el.classList.add('is-fallback-open');
}

function hidePopoverSafe(el) {
  if (!el) return;
  if (SUPPORTS_NATIVE_POPOVER && typeof el.hidePopover === 'function') {
    try {
      el.hidePopover();
      return;
    } catch (_) {}
  }
  el.classList.remove('is-fallback-open');
}

const SIGNOUT_BROADCAST_KEY = 'open_climb_signout_ts_v15';
const FORBIDDEN_OBJ_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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
  { idx: 9,  short: '二段', vScale: 'V8',  label: '二段 · 2-Dan',  cls: 'grade-2dan',   band: 'dan' },
  { idx: 10, short: '三段', vScale: 'V9',  label: '三段 · 3-Dan',  cls: 'grade-3dan',   band: 'dan' },
  { idx: 11, short: '四段', vScale: 'V10', label: '四段 · 4-Dan',  cls: 'grade-4dan',   band: 'dan' },
];
const GRADE_BY_IDX = Object.fromEntries(GRADES.map((g) => [g.idx, g]));

// Official B-River Hita Pillar 12-grade Kyū/Dan palette for Canvas Story Cards, Session Cards & Printed Stickers
const CANVAS_GRADE_PALETTE = [
  { rail: '#D64C8A', bg: '#3C1C2B', ink: '#F7B1D0', printBg: '#FDEAF2', printInk: '#9E255C', printBorder: '#C83F7D' },
  { rail: '#F3C31E', bg: '#382D0E', ink: '#F9DB76', printBg: '#FCF2CD', printInk: '#7C5A00', printBorder: '#C99704' },
  { rail: '#EC6A1C', bg: '#3E2212', ink: '#FBB384', printBg: '#FDECE0', printInk: '#A84208', printBorder: '#DF5F12' },
  { rail: '#D42B34', bg: '#3E191C', ink: '#FA9CA1', printBg: '#FCE6E8', printInk: '#9E1A22', printBorder: '#C7222B' },
  { rail: '#3E9AE6', bg: '#152E44', ink: '#96CFFA', printBg: '#E3F2FD', printInk: '#145B9C', printBorder: '#2381D0' },
  { rail: '#1B429B', bg: '#18264A', ink: '#9EBCFF', printBg: '#E4EBFA', printInk: '#163682', printBorder: '#1B429B' },
  { rail: '#196140', bg: '#143324', ink: '#7EE0B2', printBg: '#E1F2EA', printInk: '#124D32', printBorder: '#196140' },
  { rail: '#D5DBE3', bg: '#2C323D', ink: '#EDF1F6', printBg: '#E9EDF3', printInk: '#28303D', printBorder: '#5E6775' },
  { rail: '#121317', bg: '#0E1015', ink: '#F7F8FA', printBg: '#14161B', printInk: '#F7F8FA', printBorder: '#17191F' },
  { rail: '#E5C068', bg: '#252014', ink: '#F5D88B', printBg: '#15161B', printInk: '#F5D88B', printBorder: '#B5861D' },
  { rail: '#FB7185', bg: '#311A22', ink: '#FDA4AF', printBg: '#171319', printInk: '#FDA4AF', printBorder: '#BE123C' },
  { rail: '#38BDF8', bg: '#142A36', ink: '#7DD3FC', printBg: '#10171D', printInk: '#7DD3FC', printBorder: '#0284C7' },
];
function getCanvasGradePalette(gradeIndex) {
  return CANVAS_GRADE_PALETTE[gradeIndex] || CANVAS_GRADE_PALETTE[3];
}

// Studio Climber Gradient Presets (8 curated 2-stop OKLCH gradients + unlimited custom mixer)
const BADGE_COLORS = [
  { id: 'glacier',  name: 'River Blue',        c1: '#1F7AE0', c2: '#38BDF8', angle: 135, hex: '#1F7AE0:#38BDF8:135' },
  { id: 'matcha',   name: 'Kyoto Matcha',      c1: '#15803D', c2: '#34D399', angle: 135, hex: '#15803D:#34D399:135' },
  { id: 'twilight', name: 'Twilight Indigo',   c1: '#4F46E5', c2: '#A855F7', angle: 135, hex: '#4F46E5:#A855F7:135' },
  { id: 'sunset',   name: 'Terracotta Sunset', c1: '#C84D26', c2: '#F59E0B', angle: 135, hex: '#C84D26:#F59E0B:135' },
  { id: 'sakura',   name: 'Sakura Dusk',       c1: '#DB2777', c2: '#FB923C', angle: 135, hex: '#DB2777:#FB923C:135' },
  { id: 'solar',    name: 'Solar Ochre',       c1: '#B45309', c2: '#FCD34D', angle: 135, hex: '#B45309:#FCD34D:135' },
  { id: 'volcanic', name: 'Volcanic Rose',     c1: '#BE123C', c2: '#F43F5E', angle: 135, hex: '#BE123C:#F43F5E:135' },
  { id: 'obsidian', name: 'Obsidian Slate',    c1: '#334155', c2: '#64748B', angle: 135, hex: '#334155:#64748B:135' },
];

// Official Lucide v1.89.0 (ISC) icon pack & Canvas Path2D stamps imported from ./icons.js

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
  campus: 'Cp', wall_A: 'A', wall_B: 'B', wall_C_left: 'Cl', wall_C: 'C',
  wall_D_left: 'Dl', wall_D_upper: 'Du', wall_D_lower: 'Dd',
  wall_D_right: 'Dr', wall_E: 'E', wall_F: 'F',
};
const CODE_TO_PANEL = Object.fromEntries(Object.entries(PANEL_CODES).map(([k, v]) => [v, k]));

const WALL_LABELS = {
  overview: 'All Walls',
  campus: 'Wall A Left',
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
  campus: ['wall_A'],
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
  Z_FRONT: 5.68,
  XB0: 0.00,
  XB1: 3.05,
  XC1: 5.89,
  XD1: 9.53,
  XE1: 12.93,
  CAMPUS_X: 2.25,
  yKick: 0.55,
  yTopA: 4.15,
  yTopCampus: 3.7543,
  zTopCampus: 4.8214,
  yTopB: 3.7543,
  zTopB: 1.8500,
  yTopC: 3.7543,
  zTopC: 2.6887,
  yLipD: 2.5325,
  zLipD: 3.0528,
  yTopD: 4.2060,
  zTopD: 3.5645,
  yTopE: 3.7450,
  zTopE: 1.1629,
  yTopF: 3.7450,
};

const {
  Z_FRONT, XB0, XB1, XC1, XD1, XE1, CAMPUS_X, yKick,
  yTopA, yTopCampus, zTopCampus, yTopB, zTopB, yTopC, zTopC,
  yLipD, zLipD, yTopD, zTopD, yTopE, zTopE, yTopF,
} = GYM_DIMS;

// Exact metric 3D polygon vertices per wall panel (shared by mesh builder AND closed-form frustum fitter!)
const WALL_POLY_VERTS = {
  wall_A: [
    [XB0, yTopA,      zTopCampus],
    [XB0, yTopA,      zTopB],
    [XB0, yTopB,      zTopB],
    [XB0, yKick,      0.0],
    [XB0, 0.0,        0.0],
    [XB0, 0.0,        Z_FRONT],
    [XB0, yKick,      Z_FRONT],
    [XB0, yTopCampus, zTopCampus],
  ],
  campus: [
    [CAMPUS_X, yTopCampus, zTopCampus], [XB0, yTopCampus, zTopCampus],
    [CAMPUS_X, yKick,      Z_FRONT],    [XB0, yKick,      Z_FRONT],
    [CAMPUS_X, 0.0,        Z_FRONT],    [XB0, 0.0,        Z_FRONT],
  ],
  wall_B: [
    [XB0, yTopB, zTopB], [XB1, yTopB, zTopB],
    [XB0, yKick, 0.0],   [XB1, yKick, 0.0],
    [XB0, 0.0,   0.0],   [XB1, 0.0,   0.0],
  ],
  wall_C_left: [
    [XB1, yKick, 0.0], [XB1, yTopB, zTopB], [XB1, yTopC, zTopC],
  ],
  wall_C: [
    [XB1, yTopC, zTopC], [XC1, yTopC, zTopC],
    [XB1, yKick, 0.0],   [XC1, yKick, 0.0],
    [XB1, 0.0,   0.0],   [XC1, 0.0,   0.0],
  ],
  wall_D_left: [
    [XC1, yKick, 0.0], [XC1, yTopC, zTopC], [XC1, yTopD, zTopD], [XC1, yLipD, zLipD],
  ],
  wall_D_upper: [
    [XC1, yTopD, zTopD], [XD1, yTopD, zTopD], [XD1, yLipD, zLipD], [XC1, yLipD, zLipD],
  ],
  wall_D_lower: [
    [XC1, yLipD, zLipD], [XD1, yLipD, zLipD],
    [XC1, yKick, 0.0],   [XD1, yKick, 0.0],
    [XC1, 0.0,   0.0],   [XD1, 0.0,   0.0],
  ],
  wall_D_right: [
    [XD1, yTopD, zTopD], [XD1, yTopE, zTopE], [XD1, yKick, 0.0], [XD1, yLipD, zLipD],
  ],
  wall_E: [
    [XD1, yTopE, zTopE], [XE1, yTopE, zTopE],
    [XD1, yKick, 0.0],   [XE1, yKick, 0.0],
    [XD1, 0.0,   0.0],   [XE1, 0.0,   0.0],
  ],
  wall_F: [
    [XE1, yTopF, zTopE], [XE1, yTopF, Z_FRONT], [XE1, 0.0, Z_FRONT], [XE1, 0.0, 0.0], [XE1, yKick, 0.0],
  ],
};

// Verified 0.00%-occlusion vantage azimuths & fills across 390x844 mobile & 1280x800 desktop
const WALL_VANTAGES = {
  campus:       { az: 170.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: null, panels: ['campus'] },
  wall_A:       { az:  81.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: XB0, panels: ['wall_A'] },
  wall_B:       { az:  22.0, el: 1.0, fillH: 0.86, fillV: 0.88, planeX: null, panels: ['wall_B'] },
  wall_C_left:  { az: -12.0, el: 1.5, fillH: 0.84, fillV: 0.84, planeX: XB1, panels: ['wall_C_left'] },
  wall_C:       { az:   0.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: null, panels: ['wall_C'] },
  wall_D_left:  { az: -32.0, el: 1.5, fillH: 0.84, fillV: 0.84, planeX: XC1, panels: ['wall_D_left'] },
  wall_D:       { az:   0.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: null, panels: ['wall_D_upper', 'wall_D_lower'] },
  wall_D_right: { az:  20.0, el: 1.5, fillH: 0.84, fillV: 0.84, planeX: XD1, panels: ['wall_D_right'] },
  wall_E:       { az:   0.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: null, panels: ['wall_E'] },
  wall_F:       { az: -56.0, el: 1.0, fillH: 0.86, fillV: 0.86, planeX: XE1, panels: ['wall_F'] },
};

const VALID_FOCUS_KEYS = new Set(['overview', ...Object.keys(WALL_VANTAGES)]);

const ROUTES_KEY  = 'open_climb_routes_v6';
const ASCENTS_KEY = 'open_climb_ascents_v6';
const GUEST_KEY   = 'open_climb_guest_v6';
const THEME_KEY   = 'open_climb_theme_v10';
const SURFACE_KEY = 'open_climb_surface_v1';
const PREFS_KEY   = 'open_climb_prefs_v10';
const LAST_WALL_KEY = 'open_climb_last_wall_v10';
const DRAFT_KEY   = 'open_climb_setter_draft_v10';
const ASSET_VER   = 'v19';

const isCoarsePointer = () => window.matchMedia('(pointer: coarse)').matches;
const isDesktopLayout = () => window.matchMedia('(min-width: 960px)').matches;
const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const supportsHaptics = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

const state = {
  data: null,
  appMode: isDesktopLayout() ? 'browse' : 'spatial', // 'spatial' | 'browse' | 'climb' | 'create'
  viewMode: '3d',      // '3d' | 'flat'
  activeTab: 'custom', // 'custom' (Custom, primary/first) | 'gym' (Official, second)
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
  openStartBar: false,
  openMoreBar: false,
  setterHeatmap: false,

  flatZoom: 1.0,
  spotlight: false,
  prefs: {
    gradeScale: 'jp',       // 'jp' | 'jp_v'
    solidSurface: true,     // Default ON: Opaque Settings-style dark/light panels (toggle OFF for Liquid Glass)
    solidSurfaceDefaultV2: true,
    spotlight: false,       // Default OFF (0% wall dimming)
    wallDim: 0,             // 0..100 (%) wall dim strength when viewing or building a climb
    wallDimOffMigrated: true,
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
  warmupPreviewQueue: [],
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
    avatarColor: '#1F7AE0',
    avatarIcon: 'initials',
    useGooglePhoto: false,
    privateLogbook: false,
    heightCm: null,
  },
  cloudUser: null,   // Linked permanent verified Google user
  authSession: null, // Active Firebase session (verified Google only under A1)
  focusedKey: 'overview',
  userOrbited: false,

  draftGradeIdx: 3, // default 5級
  draftCategory: 'custom',
  draftTapeColor: '#16A34A',
  qrPostPublish: false,
  shareMode: 'card',        // 'card' (default) | 'sticker' | 'qr'
  cardStyle: 'spine',       // 'spine' (default) | 'editorial' | 'swiss'
  cardRatio: 'story',       // 'story' (9:16) | 'post' (4:5) | 'square' (1:1)
  cardMode: 'problem',      // 'problem' | 'ascent'
  cardSticker: false,       // true = Transparent Sticker (alpha = 0 PNG)
  cardShowQr: true,         // true = Show QR code (default ON)
  cardCameraMode: 'auto',   // 'auto' (Smart Multi-Wall 3D) | 'user' (My View)
  cardStatStyle: 'auto',    // 'auto' (flattering auto-swap) | 'abstract' (always Style) | 'flash' (raw Flash %)
  shareFrozenCam: null,
  shareRouteObj: null,
  shareSessionMode: false,
  shareSessionTodayOnly: false,
  shareProfileMode: false,
  qrReturnTo: null, // null | 'profile'
  gymQrWall: 'all',
  themePref: 'dark', // Dark-Mode-First default!
  isPublishing: false,
  isDeleting: false,
  saveAndSetNext: false,
  routeById: new Map(),
  authGeneration: 0,
  ascentOpSeq: new Map(),
  pulseReqId: 0,
  adminReqId: 0,
  betaReqId: 0,
  bannedUsers: [],

  logbookFilter: 'auto', // 'auto' | 'top' | 'project' | 'podium' | 'zone' | 'set' | 'all'
  logbookSort: 'recent', // 'recent' | 'hardest' | 'wall' | 'podiums'
  logbookProgressMode: 'grades', // 'grades' | 'walls' | 'calendar'
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  logbookGradeFilter: null,
  logbookWallFilter: null,
  logbookMedalFilter: null, // 'fa' | '2nd' | '3rd' | 'flash'
  logbookSearchOpen: false,
  editorialAchOpen: false,
  badgeGradOpen: false,
  badgeIconsAllOpen: false,
  badgeIconCat: 'all',
  logbookSearch: '',

  ascentsModalRouteId: null,
  ascentsTab: 'tops', // 'tops' | 'zones'
  ascentsTopsList: [],
  ascentsZonesList: [],
  ascentsZonesLoadedFor: null,

  climberProfileUid: null,
  climberTab: 'sets',
  climberReturnToRouteId: null,
  climberReturnTo: null, // null | 'ascents' | 'profile' | 'pulse'

  reportRouteId: null,
  reportReason: 'spinning',
  adminModalView: 'balance', // 'balance' | 'batch_qr' | 'reports'
  holdReports: [],
};

let renderer, scene, camera, controls;
let webglContextLost = false;
let floorMatTex = null;
const failedTexturePanels = new Set();
const panelRuntime = {};
const volumeRuntime = {};
const volumeHoldIndex = new Map();
const failedTextureVolumes = new Set();
const backingMeshes = [];
let shellMaterials = {};
let camTween = null;
let toastTimer = null;
let toastActionCb = null;
let lastPopoverCloseTs = 0;
let nameSavedTimer = null;
let badgeSyncDebounceTimer = null;
let catalogSearchDebounceTimer = null;
let logbookSearchDebounceTimer = null;
let authSyncQueue = Promise.resolve();
const ascentOpQueues = new Map();
let isMergingGoogleAccount = false;
let inFlightHandoff = false;
let confirmModalOpen = false;
let myRankObserver = null;
let revealTimers = [];
let activeRevealDelayTimer = null;
let currentOffsetY = 0;
let targetOffsetY = 0;
let stageW = window.innerWidth;
let stageH = window.innerHeight;
let liveDragSheetOffsetPx = null;
let lastTickNow = 0;
let rafId = 0;
let renderDirty = true;
let controlsInteracting = false;
let openDialogCount = 0;
let edgeLayerElCache = null;
const dirtyViews = { routeLists: false, accountStats: false };
let saveRoutesTimer = null;
let saveAscentsTimer = null;
let lastVisibilityRefreshAt = Date.now();
let hiddenAtMs = 0;

function requestRender() {
  renderDirty = true;
  if (!rafId && renderer && !webglContextLost && state.viewMode !== 'flat' && !document.hidden && openDialogCount === 0) {
    lastTickNow = 0;
    rafId = requestAnimationFrame(tickThree);
  }
}

function syncOpenModalFlags() {
  const openDlgs = document.querySelectorAll('dialog.modal-dialog[open]:not([data-closing])');
  const prevCount = openDialogCount;
  openDialogCount = openDlgs.length;
  let hasSheet = false;
  for (const d of openDlgs) {
    if (!d.classList.contains('is-compact')) { hasSheet = true; break; }
  }
  document.body.classList.toggle('has-sheet-modal', hasSheet);
  if (prevCount > 0 && openDialogCount === 0) {
    const host = document.getElementById('gl-host');
    if (renderer && host) {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (w && h && (w !== stageW || h !== stageH)) {
        stageW = w;
        stageH = h;
        renderer.setSize(w, h);
        updateCameraTargetOffset(true);
        updateSpatialPins();
        syncAllLiquidThumbs(true);
      }
    }
    requestRender();
  }
}

function markRouteListsDirty() {
  if (isDesktopLayout() || state.appMode === 'browse') {
    dirtyViews.routeLists = false;
    renderRouteLists();
  } else {
    dirtyViews.routeLists = true;
    updateSpatialDockMorphLabel();
  }
}

function markAccountStatsDirty() {
  if (document.getElementById('account-modal')?.open) {
    dirtyViews.accountStats = false;
    renderAccountModalStats();
  } else {
    dirtyViews.accountStats = true;
  }
}

function flushDirtyRouteListsIfVisible() {
  if (dirtyViews.routeLists && (isDesktopLayout() || state.appMode === 'browse')) {
    dirtyViews.routeLists = false;
    renderRouteLists();
  }
}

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

/** Safe <dialog>.showModal() wrapper that cancels stale close animations & prevents InvalidStateError (BUG-H4) */
function openModalSafe(dlg) {
  if (!dlg) return;
  cancelSendSharePrompt({ immediate: true });
  if (typeof dlg._cancelClose === 'function') {
    dlg._cancelClose();
  }
  if (!dlg._closeFlagBound) {
    dlg._closeFlagBound = true;
    dlg.addEventListener('close', syncOpenModalFlags);
  }
  dlg.removeAttribute('data-closing');
  dlg.removeAttribute('data-handoff');
  if (!dlg.open) {
    try {
      dlg.showModal();
    } catch (_) {}
  }
  syncOpenModalFlags();
}

/** Cross-browser smooth <dialog> exit with cancellable close timer (BUG-H4) */
function closeModalAnimated(dlg, returnValue = undefined, onClosed = null) {
  if (!dlg || !dlg.open) {
    syncOpenModalFlags();
    if (typeof onClosed === 'function') onClosed();
    return;
  }
  if (dlg.hasAttribute('data-closing')) {
    if (typeof onClosed === 'function') {
      dlg._onClosedQueue = dlg._onClosedQueue || [];
      dlg._onClosedQueue.push(onClosed);
    }
    return;
  }
  if (prefersReducedMotion()) {
    dlg.close(returnValue);
    syncOpenModalFlags();
    if (typeof onClosed === 'function') onClosed();
    return;
  }
  dlg.setAttribute('data-closing', '');
  syncOpenModalFlags();
  dlg._onClosedQueue = typeof onClosed === 'function' ? [onClosed] : [];
  let finished = false;
  let timerId = null;
  const onTransEnd = (e) => {
    if (e.target === dlg) finish();
  };
  const cleanup = () => {
    clearTimeout(timerId);
    dlg.removeEventListener('transitionend', onTransEnd);
    dlg._cancelClose = null;
  };
  dlg._cancelClose = () => {
    finished = true;
    cleanup();
    dlg._onClosedQueue = [];
    dlg.removeAttribute('data-closing');
  };
  const finish = () => {
    if (finished) return;
    finished = true;
    cleanup();
    dlg.removeAttribute('data-closing');
    if (dlg.open) dlg.close(returnValue);
    syncOpenModalFlags();
    const q = dlg._onClosedQueue || [];
    dlg._onClosedQueue = [];
    for (const fn of q) {
      try { fn(); } catch (_) {}
    }
  };
  dlg.addEventListener('transitionend', onTransEnd);
  timerId = setTimeout(finish, 240);
}

/** Deduplicated directional modal-to-modal handoff (zero InvalidStateError or double stack! BUG-H4) */
function handoffModal(fromDlg, openNextFn, dir = 'push') {
  if (inFlightHandoff) return;
  if (!fromDlg || !fromDlg.open) {
    openNextFn?.();
    return;
  }
  const reduced = prefersReducedMotion();
  const outAttr = dir === 'pop' ? 'pop-out' : 'push-out';
  const inCls = dir === 'pop' ? 'is-handoff-pop-in' : 'is-handoff-push-in';

  if (reduced) {
    fromDlg.close();
    openNextFn?.();
    return;
  }

  inFlightHandoff = true;
  document.body.classList.add('is-modal-handoff');
  fromDlg.setAttribute('data-handoff', outAttr);
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    inFlightHandoff = false;
    fromDlg.removeAttribute('data-handoff');
    if (fromDlg.open) fromDlg.close();
    requestAnimationFrame(() => {
      openNextFn?.();
      const nextOpen = document.querySelector('dialog.modal-dialog[open]');
      if (nextOpen) {
        nextOpen.classList.remove('is-handoff-push-in', 'is-handoff-pop-in');
        void nextOpen.offsetWidth;
        nextOpen.classList.add(inCls);
        nextOpen.addEventListener('animationend', () => nextOpen.classList.remove(inCls), { once: true });
      }
      requestAnimationFrame(() => document.body.classList.remove('is-modal-handoff'));
    });
  };
  fromDlg.addEventListener('transitionend', (e) => { if (e.target === fromDlg) finish(); }, { once: true });
  setTimeout(finish, 185);
}

/** Directional 14px glide + opacity crossfade via zero-reflow WAAPI */
function animatePaneSwap(paneEl, dir = 'next') {
  if (!paneEl || prefersReducedMotion() || typeof paneEl.animate !== 'function') return;
  const dx = dir === 'prev' ? -14 : 14;
  try { paneEl._swapAnim?.cancel(); } catch (_) {}
  paneEl._swapAnim = paneEl.animate(
    [
      { opacity: 0, transform: `translate3d(${dx}px, 0, 0)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0)' },
    ],
    { duration: 210, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  );
  paneEl._swapAnim.onfinish = () => { paneEl._swapAnim = null; };
}

function closePopoverAnimated(pop) {
  if (!pop || !isPopoverOpen(pop)) return;
  if (pop.hasAttribute('data-closing')) return;
  if (prefersReducedMotion()) {
    hidePopoverSafe(pop);
    return;
  }
  pop.setAttribute('data-closing', '');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    pop.removeAttribute('data-closing');
    hidePopoverSafe(pop);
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
  const promptEl = document.getElementById('send-share-prompt');
  if (promptEl && isPopoverOpen(promptEl) && !allowOverModal) {
    cancelSendSharePrompt({ immediate: true });
  }

  txt.textContent = msg;
  if (actionLabel && typeof onAction === 'function') {
    btn.textContent = actionLabel;
    btn.hidden = false;
    toastActionCb = onAction;
  } else {
    btn.hidden = true;
    toastActionCb = null;
  }

  showPopoverSafe(pill);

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

// ============================================================================
// DELAYED POST-SEND SHARE ACCOMPLISHMENT PROMPT
// ============================================================================
const sendSharePromptState = {
  delayTimer: null,
  autoHideTimer: null,
  routeId: null,
  pendingRouteId: null,
  kind: 'top',
};

function resolveSendShareKind(route) {
  if (!route) return 'top';
  const me = getCurrentIdentity();
  if (isRouteFlashed(route.id)) return 'flash';
  if (getUserPodiumRank(route, me.uid) === 1) return 'fa';
  return 'top';
}

function renderSendSharePromptContent(route, kind) {
  const emblem = document.getElementById('send-prompt-emblem');
  const titleEl = document.getElementById('send-prompt-title');
  const subEl = document.getElementById('send-prompt-sub');
  if (!route || !emblem || !titleEl) return;
  const iconName = kind === 'fa' ? 'star' : (kind === 'flash' ? 'bolt' : 'check');
  emblem.className = `send-prompt-emblem is-${kind}`;
  emblem.innerHTML = uiIcon(iconName, 17);
  const titleKey = kind === 'fa'
    ? 'sendPrompt.titleFa'
    : (kind === 'flash' ? 'sendPrompt.titleFlash' : 'sendPrompt.titleTop');
  titleEl.textContent = t(titleKey, { name: route.name });
  if (subEl) subEl.textContent = t('sendPrompt.sub');
}

function cancelSendSharePrompt({ immediate = false } = {}) {
  clearTimeout(sendSharePromptState.delayTimer);
  clearTimeout(sendSharePromptState.autoHideTimer);
  sendSharePromptState.delayTimer = null;
  sendSharePromptState.autoHideTimer = null;
  sendSharePromptState.pendingRouteId = null;
  sendSharePromptState.routeId = null;
  const el = document.getElementById('send-share-prompt');
  if (!el) return;
  if (immediate) {
    el.removeAttribute('data-closing');
    hidePopoverSafe(el);
  } else {
    closePopoverAnimated(el);
  }
}

function showSendSharePromptNow(route) {
  if (!route) return;
  if (state.activeRouteId !== route.id || state.appMode !== 'climb') return;
  if (getAscentStatus(route.id) !== 'top') return;
  if (document.querySelector('dialog[open]')) return;
  // Defer gracefully while user is interacting with the Kyū Rating Tray or a Guest Sign-In action toast
  if (kyuTrayState.open) {
    sendSharePromptState.pendingRouteId = route.id;
    return;
  }
  const toastEl = document.getElementById('toast-pill');
  const toastAct = document.getElementById('toast-action-btn');
  if (toastEl && isPopoverOpen(toastEl) && toastAct && !toastAct.hidden) {
    scheduleSendSharePrompt(route, { delayMs: 2200 });
    return;
  }

  const el = document.getElementById('send-share-prompt');
  if (!el) return;

  const kind = resolveSendShareKind(route);
  sendSharePromptState.pendingRouteId = null;
  sendSharePromptState.routeId = route.id;
  sendSharePromptState.kind = kind;
  renderSendSharePromptContent(route, kind);

  hideToast();
  clearTimeout(sendSharePromptState.autoHideTimer);
  el.removeAttribute('data-closing');
  if (!isPopoverOpen(el)) {
    showPopoverSafe(el);
  }
  announce(document.getElementById('send-prompt-title')?.textContent || '');

  const scheduleAutoHide = () => {
    clearTimeout(sendSharePromptState.autoHideTimer);
    sendSharePromptState.autoHideTimer = setTimeout(() => {
      if (el.matches(':hover, :focus-within')) {
        scheduleAutoHide();
        return;
      }
      cancelSendSharePrompt();
    }, 10_000);
  };
  scheduleAutoHide();
}

function scheduleSendSharePrompt(route, { delayMs = 2100 } = {}) {
  if (!route || getAscentStatus(route.id) !== 'top') return;
  const el = document.getElementById('send-share-prompt');
  if (el && isPopoverOpen(el) && sendSharePromptState.routeId === route.id) {
    showSendSharePromptNow(route);
    return;
  }
  clearTimeout(sendSharePromptState.delayTimer);
  sendSharePromptState.pendingRouteId = route.id;
  const waitMs = prefersReducedMotion() ? Math.min(delayMs, 900) : delayMs;
  sendSharePromptState.delayTimer = setTimeout(() => {
    sendSharePromptState.delayTimer = null;
    const curRoute = getRouteById(route.id);
    if (curRoute) showSendSharePromptNow(curRoute);
  }, waitMs);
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

/** Parse solid (#RRGGBB) OR 2-stop gradient (#RRGGBB:#RRGGBB[:angle]) safely */
function parseAvatarColor(spec) {
  const clean = sanitizeAvatarColor(spec);
  if (!clean) return { c1: '#1F7AE0', c2: null, angle: 135, isGradient: false, token: '#1F7AE0' };
  const parts = clean.split(':');
  const c1 = parts[0];
  const c2 = parts[1] || null;
  const angle = parts[2] ? Number(parts[2]) : 135;
  return { c1, c2, angle: [45, 90, 135, 180].includes(angle) ? angle : 135, isGradient: Boolean(c2), token: clean };
}

function relativeLuminance(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return 0.2;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Automatic WCAG AA contrast glyph ink over solid or 2-stop custom gradients */
function computeAvatarInk(spec) {
  const p = parseAvatarColor(spec);
  const avgLum = p.isGradient ? (relativeLuminance(p.c1) + relativeLuminance(p.c2)) / 2 : relativeLuminance(p.c1);
  return avgLum > 0.43 ? '#1C1917' : '#FFFFFF';
}

function formatAvatarBackground(spec) {
  const p = parseAvatarColor(spec);
  if (!p.isGradient) return p.c1;
  return `linear-gradient(${p.angle}deg var(--in-oklch), ${p.c1}, ${p.c2})`;
}

/** Shared avatar renderer: strict Google-only photo allowlist (CLI-H3), 2-stop OKLCH gradients & 24-icon pack! */
function renderAvatarBadge(el, {
  name = 'Climber',
  photo = '',
  avatarColor = '',
  avatarIcon = 'initials',
  useGooglePhoto = true,
  fallbackChar = '',
  fallbackSvg = '',
} = {}) {
  if (!el) return;
  const cleanName = String(name || 'Climber').trim();
  const safePhoto = sanitizeAvatarPhotoUrl(photo);
  if (safePhoto && useGooglePhoto !== false) {
    el.classList.remove('has-badge');
    el.style.removeProperty('--badge-bg');
    el.style.removeProperty('color');
    el.textContent = '';
    const img = document.createElement('img');
    img.src = safePhoto;
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    el.appendChild(img);
    return;
  }
  const rawToken = sanitizeAvatarColor(avatarColor) || deterministicBadgeColor(cleanName);
  const bg = formatAvatarBackground(rawToken);
  const ink = computeAvatarInk(rawToken);
  const iconDef = Object.hasOwn(BADGE_ICON_BY_ID, avatarIcon) ? BADGE_ICON_BY_ID[avatarIcon] : null;
  el.classList.add('has-badge');
  el.style.setProperty('--badge-bg', bg);
  el.style.color = ink;
  if (iconDef && iconDef.svg) {
    el.innerHTML = iconDef.svg;
  } else if (fallbackSvg) {
    el.innerHTML = fallbackSvg;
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
    ['setter-wall-bar', 'setter-wall-thumb', setterWallBtns[state.focusedKey]],
    ['climb-seg-track', 'climb-seg-thumb', document.getElementById(state.viewMode === 'flat' ? 'view-flat-btn' : 'view-3d-btn')],
    ['setter-seg-track', 'setter-seg-thumb', document.getElementById(state.viewMode === 'flat' ? 'setter-2d-btn' : 'setter-3d-btn')],
    ['setter-tools-track', 'setter-tool-thumb', getActiveSetterToolBtn()],
    ['profile-tab-bar', 'profile-tab-thumb', document.getElementById(state.profileTab === 'settings' ? 'ptab-settings' : 'ptab-logbook')],
    ['ascents-tab-bar', 'ascents-tab-thumb', document.getElementById(state.ascentsTab === 'zones' ? 'atab-zones' : 'atab-tops')],
    ['climber-tab-bar', 'climber-tab-thumb', document.getElementById(state.climberTab === 'sends' ? 'ctab-sends' : 'ctab-sets')],
    ['share-mode-bar', 'share-mode-thumb', document.getElementById(state.shareMode === 'qr' ? 'stab-qr' : (state.shareMode === 'sticker' ? 'stab-sticker' : 'stab-card'))],
    ['theme-seg-control', 'theme-seg-thumb', document.querySelector(`#theme-seg-control button[data-theme-choice="${state.themePref}"]`)],
    ['grade-scale-control', 'grade-scale-thumb', document.querySelector(`#grade-scale-control button[data-grade-scale="${state.prefs.gradeScale}"]`)],
    ['lang-seg-control', 'lang-seg-thumb', document.querySelector(`#lang-seg-control button[data-lang-choice="${getLang()}"]`)],
  ];
  // Phase 1: Batch-read all visible target measurements (1 single layout pass instead of 14 forced reflows!)
  const measured = [];
  for (const [trackId, thumbId, btn] of pairs) {
    const track = document.getElementById(trackId);
    const thumb = document.getElementById(thumbId);
    if (!track || !thumb || !btn || track.offsetParent === null) continue;
    const w = btn.offsetWidth;
    if (w <= 0) continue;
    measured.push({ track, thumb, btn, x: btn.offsetLeft, w });
  }
  const catTarget = document.getElementById(state.activeTab === 'gym' ? 'tab-gym' : 'tab-custom');
  const catThumb = document.getElementById('category-tab-thumb');
  const catM = (catTarget && catThumb && catTarget.offsetParent !== null && catTarget.offsetWidth > 0)
    ? { thumb: catThumb, x: catTarget.offsetLeft, w: catTarget.offsetWidth }
    : null;
  const progMap = {
    grades: document.getElementById('pmode-grades'),
    walls: document.getElementById('pmode-walls'),
    calendar: document.getElementById('pmode-calendar'),
  };
  const progTarget = progMap[state.logbookProgressMode] || progMap.grades;
  const progThumb = document.getElementById('progress-mode-thumb');
  const progM = (progTarget && progThumb && progTarget.offsetParent !== null && progTarget.offsetWidth > 0)
    ? { thumb: progThumb, x: progTarget.offsetLeft, w: progTarget.offsetWidth }
    : null;

  // Phase 2: Batch-write transforms
  for (const m of measured) {
    if (instant || prefersReducedMotion()) {
      try { m.thumb._anim?.cancel(); } catch (_) {}
      m.thumb._anim = null;
      m.thumb._curX = m.x;
      m.thumb._curW = m.w;
      m.thumb.style.opacity = '1';
      m.thumb.style.width = `${m.w}px`;
      m.thumb.style.transform = `translate3d(${m.x}px, 0, 0)`;
    } else {
      moveLiquidThumb(m.track, m.thumb, m.btn, { instant: false });
    }
  }
  if (catM) {
    catM.thumb.classList.toggle('is-instant', Boolean(instant || prefersReducedMotion()));
    catM.thumb.style.opacity = '1';
    catM.thumb.style.width = `${catM.w}px`;
    catM.thumb.style.transform = `translate3d(${catM.x}px, 0, 0)`;
    if (instant) requestAnimationFrame(() => catM.thumb.classList.remove('is-instant'));
  }
  if (progM) {
    progM.thumb.classList.toggle('is-instant', Boolean(instant || prefersReducedMotion()));
    progM.thumb.style.opacity = '1';
    progM.thumb.style.transform = `translate3d(${progM.x}px, 0, 0) scaleX(${progM.w})`;
    if (instant) requestAnimationFrame(() => progM.thumb.classList.remove('is-instant'));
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
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = dark ? '#13161B' : '#F4F6FA';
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
  // Localize unmodified built-in starter climbs; preserve Admin custom edits on cloud-seeded routes!
  if (!route || !route.id) return route;
  const meta = getLocalizedSeedMeta(route.id);
  if (!meta) return route;
  const isUneditedCloudSeed =
    route.source === 'cloud' &&
    String(route.id).startsWith('seed_') &&
    (!route.updatedAtMs || !route.createdAtMs || Math.abs(route.updatedAtMs - route.createdAtMs) < 5000);
  if (route.source === 'seed' || isUneditedCloudSeed) {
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
  const iconsMoreBtn = document.getElementById('badge-icons-more-btn');
  if (iconsMoreBtn) {
    iconsMoreBtn.textContent = state.badgeIconsAllOpen ? t('settings.allIconsLess') : t('settings.allIconsMore');
  }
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

  // Re-render all visible UI surfaces cleanly (keep dynamic settings/badges synced even when routes empty)
  syncPreferencesUI();
  renderAccountUI();
  if (state.cloudUser?.isAdmin) updateAdminReportsBadge(state.holdReports);
  if (state.routes.length > 0) {
    renderRouteLists();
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
    openRouteShareModal(state.shareRouteObj, { postPublish: state.qrPostPublish, skipOpen: true, initialMode: state.shareMode, returnTo: state.qrReturnTo });
  } else if (document.getElementById('qr-modal')?.open && (state.shareSessionMode || state.shareProfileMode)) {
    if (state.shareMode === 'qr') {
      document.getElementById('qr-modal-title').textContent = t('crew.shareProfileTitle');
      document.getElementById('qr-caption').textContent = t('crew.shareProfileSub');
    } else {
      document.getElementById('qr-modal-title').textContent = state.shareSessionTodayOnly ? t('session.todayTitle') : t('profile.tabLogbook');
      syncShareCardControls();
      renderStoryCardCanvas();
    }
  }
  if (document.getElementById('ascents-modal')?.open && state.ascentsModalRouteId) {
    const ar = state.routes.find((x) => x.id === state.ascentsModalRouteId);
    if (ar) openAscentsModal(ar, { force: false });
  }
  if (document.getElementById('climber-modal')?.open && state.climberProfileUid) {
    openClimberModal(state.climberProfileUid, {}, { fromRouteId: state.climberReturnToRouteId, returnTo: state.climberReturnTo });
  }
  if (document.getElementById('pulse-modal')?.open) renderPulseModalBody(false);
  if (sendSharePromptState.routeId) {
    const spRoute = getRouteById(sendSharePromptState.routeId);
    if (spRoute) renderSendSharePromptContent(spRoute, resolveSendShareKind(spRoute));
  }
  if (document.getElementById('warmup-modal')?.open) renderWarmupModalBody();
  if (document.getElementById('admin-modal')?.open) renderAdminModalBody();

  // Force off-screen wall pills to pick up new language
  const edgeLayer = document.getElementById('edge-indicators-layer');
  if (edgeLayer) edgeLayer.dataset.edgeKey = '';
  updateSpatialPins();

  // Re-measure all sliding thumbs & editorial hairline underlines after translated label widths update
  requestAnimationFrame(() => syncAllLiquidThumbs(true));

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
      : false;
    return {
      uid: state.cloudUser.uid,
      name: cleanName,
      googleName: state.cloudUser.googleName || cleanName,
      photo: usePhoto ? sanitizeAvatarPhotoUrl(state.cloudUser.photoURL || '') : '',
      rawGooglePhoto: sanitizeAvatarPhotoUrl(state.cloudUser.photoURL || ''),
      avatarColor: state.cloudUser.avatarColor || state.guestProfile.avatarColor || '#1F7AE0',
      avatarIcon: state.cloudUser.avatarIcon || state.guestProfile.avatarIcon || 'initials',
      useGooglePhoto: usePhoto,
      privateLogbook: Boolean(state.cloudUser.privateLogbook ?? state.guestProfile.privateLogbook),
      heightCm: state.cloudUser.heightCm ?? state.guestProfile.heightCm ?? null,
      isLinked: true,
      isCloud: true,
      isVerifiedCloud: isVerifiedCloudUser(),
      isAnonymous: false,
      isAdmin: Boolean(state.cloudUser.isAdmin),
      isBanned: Boolean(state.cloudUser.isBanned),
      hasCustomName: true,
    };
  }
  const rawName = (state.guestProfile.name || '').trim();
  const hasCustomName = Boolean(rawName && rawName.toLowerCase() !== 'guest');
  return {
    uid: state.guestProfile.uid || 'guest_local',
    name: hasCustomName ? rawName : t('profile.climberFallback'),
    googleName: '',
    photo: '',
    rawGooglePhoto: '',
    avatarColor: state.guestProfile.avatarColor || '#1F7AE0',
    avatarIcon: state.guestProfile.avatarIcon || 'initials',
    useGooglePhoto: false,
    privateLogbook: Boolean(state.guestProfile.privateLogbook),
    heightCm: state.guestProfile.heightCm ?? null,
    isLinked: false,
    isCloud: false,
    isVerifiedCloud: false,
    isAnonymous: false,
    isAdmin: false,
    isBanned: false,
    hasCustomName,
  };
}

function getGradeInfo(gradeIndex) {
  const n = Math.round(Number(gradeIndex));
  return Object.hasOwn(GRADE_BY_IDX, n) ? GRADE_BY_IDX[n] : GRADES[2];
}

function sanitizeAscentRecord(val, rid = '') {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
  const st = ['none', 'zone', 'top'].includes(val.status) ? val.status : 'none';
  const gIdx = Math.max(0, Math.min(11, Math.round(Number(val.gradeIndex ?? 2)) || 0));
  const att = Math.max(0, Math.min(999, Math.round(Number(val.attempts ?? 1)) || 1));
  const fgRaw = val.feltGrade;
  const feltGrade =
    st === 'top' && fgRaw !== null && fgRaw !== undefined && Number.isFinite(Number(fgRaw))
      ? Math.max(0, Math.min(11, Math.round(Number(fgRaw))))
      : null;
  return {
    routeId: isValidDocId(val.routeId) ? val.routeId : rid,
    status: st,
    attempts: att,
    gradeIndex: gIdx,
    grade: String(val.grade || getGradeInfo(gIdx).short).trim().slice(0, 20) || '6級',
    category: val.category === 'gym' ? 'gym' : 'custom',
    flash: st === 'top' && Boolean(val.flash),
    recommend: st === 'top' && Boolean(val.recommend),
    feltGrade,
    videoUrl: st === 'top' ? sanitizeBetaVideoUrl(val.videoUrl) : '',
    betaTip: st === 'top' ? String(val.betaTip || '').trim().slice(0, 140) : '',
    zonedAt: toEpochMs(val.zonedAt) || null,
    toppedAt: toEpochMs(val.toppedAt) || null,
    updatedAt: toEpochMs(val.updatedAt) || Date.now(),
    routeName: String(val.routeName || '').slice(0, 60),
    routeFocus: sanitizeFocusKey(val.routeFocus, ''),
    routeSetterName: String(val.routeSetterName || '').slice(0, 48),
    tapeColor: sanitizeHexColor(val.tapeColor),
    tapeLabel: String(val.tapeLabel || '').slice(0, 24),
    _dirty: Boolean(val._dirty),
    _syncedUid: typeof val._syncedUid === 'string' ? val._syncedUid.slice(0, 128) : '',
  };
}

function sanitizeRouteRecord(r, { forceSource = null } = {}) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const rawId = String(r.id || '').trim();
  const id = isValidDocId(rawId) ? rawId : `local_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const gIdx = Math.max(0, Math.min(11, Math.round(Number(r.gradeIndex ?? 2)) || 0));
  const holds = sanitizeHoldsMap(r.holds);
  if (!Object.keys(holds).length) return null;
  const src = forceSource || (['seed', 'cloud', 'local'].includes(r.source) ? r.source : 'local');
  return {
    id,
    name: String(r.name || '').trim().slice(0, 60) || 'Untitled',
    grade: String(r.grade || getGradeInfo(gIdx).short).trim().slice(0, 20) || getGradeInfo(gIdx).short,
    gradeIndex: gIdx,
    category: r.category === 'gym' ? 'gym' : 'custom',
    tapeColor: sanitizeHexColor(r.tapeColor),
    tapeLabel: String(r.tapeLabel || '').slice(0, 24),
    notes: String(r.notes || '').slice(0, 300),
    betaUrl: sanitizeBetaVideoUrl(r.betaUrl),
    focus: sanitizeFocusKey(r.focus, 'wall_D'),
    holds,
    setterUid: src === 'cloud' && isValidDocId(r.setterUid) ? r.setterUid : null,
    setterName: String(r.setterName || '').trim().slice(0, 48) || 'Climber',
    setterPhoto: src === 'cloud' ? sanitizeAvatarPhotoUrl(r.setterPhoto) : '',
    setterAvatarColor: sanitizeAvatarColor(r.setterAvatarColor),
    setterAvatarIcon: String(r.setterAvatarIcon || '').slice(0, 24),
    isOfficial: src === 'cloud' ? Boolean(r.isOfficial) : false,
    isHidden: src === 'cloud' ? Boolean(r.isHidden) : false,
    topCount: src === 'cloud' ? Math.max(0, Math.round(Number(r.topCount || 0)) || 0) : 0,
    zoneCount: src === 'cloud' ? Math.max(0, Math.round(Number(r.zoneCount || 0)) || 0) : 0,
    recommendCount: src === 'cloud' ? Math.max(0, Math.round(Number(r.recommendCount || 0)) || 0) : 0,
    feltGradeSum: src === 'cloud' ? Math.max(0, Math.round(Number(r.feltGradeSum || 0)) || 0) : 0,
    feltGradeCount: src === 'cloud' ? Math.max(0, Math.round(Number(r.feltGradeCount || 0)) || 0) : 0,
    firstAscents: src === 'cloud' && Array.isArray(r.firstAscents)
      ? r.firstAscents
          .filter((f) => f && typeof f === 'object' && isValidDocId(f.uid))
          .slice(0, 3)
          .map((f) => ({
            uid: f.uid,
            name: String(f.name || '').trim().slice(0, 48) || 'Climber',
            photo: sanitizeAvatarPhotoUrl(f.photo),
            avatarColor: sanitizeAvatarColor(f.avatarColor),
            avatarIcon: String(f.avatarIcon || '').slice(0, 24),
            at: toEpochMs(f.at),
          }))
      : [],
    createdAtMs: toEpochMs(r.createdAtMs ?? r.createdAt),
    updatedAtMs: toEpochMs(r.updatedAtMs ?? r.updatedAt),
    source: src,
    _localOnly: Boolean(r._localOnly),
  };
}

function rebuildRouteIndex() {
  state.routeById.clear();
  for (const r of state.routes) {
    if (r && r.id) state.routeById.set(r.id, r);
  }
}

function getRouteById(routeId) {
  if (!routeId) return null;
  return state.routeById.get(routeId) || state.routes.find((r) => r.id === routeId) || null;
}

const DEFAULT_WALL_DIM = 0;
const ENABLED_WALL_DIM = 25;

function applySurfacePreference(solid, persist = true) {
  const isSolid = Boolean(solid);
  state.prefs.solidSurface = isSolid;
  if (isSolid) {
    document.documentElement.dataset.uiSurface = 'solid';
  } else {
    delete document.documentElement.dataset.uiSurface;
  }
  const cb = document.getElementById('pref-solid-ui');
  if (cb) cb.checked = isSolid;
  if (persist) {
    try { localStorage.setItem(SURFACE_KEY, isSolid ? 'solid' : 'glass'); } catch (_) {}
    savePrefs();
  }
}

function normalizeWallDim(raw, fallback = DEFAULT_WALL_DIM) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n / 5) * 5));
}

function getEffectiveWallDimAlpha(hasSelected) {
  if (!hasSelected || !state.spotlight) return 0;
  const pct = normalizeWallDim(state.prefs.wallDim, DEFAULT_WALL_DIM);
  return pct <= 0 ? 0 : pct / 100;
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

  let migratedPrefs = false;
  let savedSurf = null;
  try {
    savedSurf = localStorage.getItem(SURFACE_KEY);
    if (savedSurf === 'glass') state.prefs.solidSurface = false;
    else if (savedSurf === 'solid') state.prefs.solidSurface = true;
  } catch (_) {}

  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (p && typeof p === 'object') {
      if (p.gradeScale === 'jp' || p.gradeScale === 'jp_v') state.prefs.gradeScale = p.gradeScale;
      if (!p.solidSurfaceDefaultV2 && savedSurf !== 'glass') {
        state.prefs.solidSurface = true;
        migratedPrefs = true;
      } else if (typeof p.solidSurface === 'boolean') {
        state.prefs.solidSurface = p.solidSurface;
      }
      if (!p.wallDimOffMigrated && p.spotlight === true && (p.wallDim === undefined || p.wallDim === 25)) {
        // Migrate untouched factory default (25% ON) to new factory default (OFF / 0%)
        state.prefs.spotlight = false;
        state.prefs.wallDim = 0;
        migratedPrefs = true;
      } else {
        if (typeof p.spotlight === 'boolean') state.prefs.spotlight = p.spotlight;
        if (typeof p.wallDim === 'number' && Number.isFinite(p.wallDim)) {
          state.prefs.wallDim = normalizeWallDim(p.wallDim, DEFAULT_WALL_DIM);
        }
      }
      if (typeof p.browseOutlines === 'boolean') state.prefs.browseOutlines = p.browseOutlines;
      if (typeof p.startWall === 'string') state.prefs.startWall = p.startWall;
      if (typeof p.haptics === 'boolean') state.prefs.haptics = p.haptics;
    }
  } catch (_) {}
  state.prefs.solidSurfaceDefaultV2 = true;
  state.prefs.wallDimOffMigrated = true;
  state.spotlight = Boolean(state.prefs.spotlight && state.prefs.wallDim > 0);
  applySurfacePreference(state.prefs.solidSurface, false);
  if (migratedPrefs) savePrefs();

  try {
    const g = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
    if (g && typeof g === 'object') {
      if (g.name && String(g.name).trim().toLowerCase() !== 'guest') {
        state.guestProfile.name = String(g.name).slice(0, 32);
      }
      if (g.uid) state.guestProfile.uid = String(g.uid).slice(0, 64);
      if (g.avatarColor) {
        const cleanAv = sanitizeAvatarColor(g.avatarColor) || '#1F7AE0';
        state.guestProfile.avatarColor = (!state.guestProfile.name && cleanAv.toUpperCase() === '#C84D26') ? '#1F7AE0' : cleanAv;
      }
      if (g.avatarIcon) state.guestProfile.avatarIcon = String(g.avatarIcon).slice(0, 24);
      if (typeof g.useGooglePhoto === 'boolean') state.guestProfile.useGooglePhoto = g.useGooglePhoto;
      if (typeof g.privateLogbook === 'boolean') state.guestProfile.privateLogbook = g.privateLogbook;
      if (g.heightCm != null) state.guestProfile.heightCm = sanitizeHeightCm(g.heightCm);
      if (Array.isArray(g.projects)) state.projects = [...new Set(g.projects.filter((x) => isValidDocId(x)))].slice(0, 50);
      if (Array.isArray(g.crewUids)) state.crewUids = [...new Set(g.crewUids.filter((x) => isValidDocId(x)))].slice(0, 15);
    }
  } catch (_) {}
  if (!state.guestProfile.uid) {
    state.guestProfile.uid = 'guest_' + Math.random().toString(36).slice(2, 10);
    saveGuestProfile();
  }
  try {
    const a = JSON.parse(localStorage.getItem(ASCENTS_KEY) || 'null');
    if (a && typeof a === 'object' && !Array.isArray(a)) {
      const rawItems = (a.items && typeof a.items === 'object' && !Array.isArray(a.items)) ? a.items : a;
      const cleanAsc = Object.create(null);
      let cnt = 0;
      for (const [rid, val] of Object.entries(rawItems)) {
        if (cnt >= 1000) break;
        if (FORBIDDEN_OBJ_KEYS.has(rid) || !isValidDocId(rid)) continue;
        const safe = sanitizeAscentRecord(val, rid);
        if (safe) {
          cleanAsc[rid] = safe;
          cnt++;
        }
      }
      state.ascents = cleanAsc;
      state.ascentsSyncMeta = {
        uid: typeof a.uid === 'string' ? a.uid : '',
        lastSyncAtMs: Number.isFinite(Number(a.lastSyncAtMs)) ? Number(a.lastSyncAtMs) : 0,
      };
    }
  } catch (_) {}
}

function safeLocalSetItem(key, jsonStr) {
  try {
    localStorage.setItem(key, jsonStr);
  } catch (err) {
    if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
      try {
        localStorage.removeItem('open_climb_cloud_routes_cache_v15');
        localStorage.removeItem('open_climb_cloud_routes_cache_v13');
        localStorage.setItem(key, jsonStr);
      } catch (_) {}
    }
  }
}

function savePrefs() {
  safeLocalSetItem(PREFS_KEY, JSON.stringify(state.prefs));
}

function flushLocalSavesNow() {
  if (saveRoutesTimer) {
    clearTimeout(saveRoutesTimer);
    saveRoutesTimer = null;
    const localOnly = state.routes.filter((r) => r.source === 'local').slice(0, 80);
    safeLocalSetItem(ROUTES_KEY, JSON.stringify(localOnly));
  }
  if (saveAscentsTimer) {
    clearTimeout(saveAscentsTimer);
    saveAscentsTimer = null;
    safeLocalSetItem(ASCENTS_KEY, JSON.stringify({
      uid: state.ascentsSyncMeta.uid || '',
      lastSyncAtMs: Number(state.ascentsSyncMeta.lastSyncAtMs || 0),
      items: state.ascents,
    }));
  }
}

function saveLocalRoutes(immediate = false) {
  if (immediate) {
    clearTimeout(saveRoutesTimer);
    saveRoutesTimer = null;
    const localOnly = state.routes.filter((r) => r.source === 'local').slice(0, 80);
    safeLocalSetItem(ROUTES_KEY, JSON.stringify(localOnly));
    return;
  }
  clearTimeout(saveRoutesTimer);
  saveRoutesTimer = setTimeout(() => {
    saveRoutesTimer = null;
    const localOnly = state.routes.filter((r) => r.source === 'local').slice(0, 80);
    safeLocalSetItem(ROUTES_KEY, JSON.stringify(localOnly));
  }, 220);
}

function saveLocalAscents(immediate = false) {
  if (immediate) {
    clearTimeout(saveAscentsTimer);
    saveAscentsTimer = null;
    safeLocalSetItem(ASCENTS_KEY, JSON.stringify({
      uid: state.ascentsSyncMeta.uid || '',
      lastSyncAtMs: Number(state.ascentsSyncMeta.lastSyncAtMs || 0),
      items: state.ascents,
    }));
    return;
  }
  clearTimeout(saveAscentsTimer);
  saveAscentsTimer = setTimeout(() => {
    saveAscentsTimer = null;
    safeLocalSetItem(ASCENTS_KEY, JSON.stringify({
      uid: state.ascentsSyncMeta.uid || '',
      lastSyncAtMs: Number(state.ascentsSyncMeta.lastSyncAtMs || 0),
      items: state.ascents,
    }));
  }, 220);
}

function saveGuestProfile() {
  safeLocalSetItem(GUEST_KEY, JSON.stringify({
    ...state.guestProfile,
    projects: state.projects,
    crewUids: state.crewUids,
  }));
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
// ACCESSIBLE DESTRUCTIVE CONFIRMATION MODAL (Mutex-guarded, safe showModal! BUG-H4)
// ============================================================================
function confirmAction({
  title,
  desc,
  okLabel = t('confirm.defaultOk'),
  cancelLabel = t('confirm.defaultCancel'),
  tone = 'danger',
  stacked = false,
  returnDetail = false,
}) {
  if (confirmModalOpen) return Promise.resolve(returnDetail ? 'abort' : false);
  confirmModalOpen = true;
  return new Promise((resolve) => {
    const dlg = document.getElementById('confirm-modal');
    const form = document.getElementById('confirm-form');
    const okBtn = document.getElementById('confirm-ok-btn');
    const cancelBtn = document.getElementById('confirm-cancel-btn');
    document.getElementById('confirm-modal-title').textContent = title;
    document.getElementById('confirm-modal-desc').textContent = desc;
    cancelBtn.textContent = cancelLabel;
    okBtn.textContent = okLabel;
    okBtn.className = tone === 'primary' ? 'btn-primary' : 'btn-danger';
    form.classList.toggle('is-stacked-confirm', Boolean(stacked));
    dlg.returnValue = '';

    const onSubmit = (e) => {
      e.preventDefault();
      const val = e.submitter?.value || 'cancel';
      closeModalAnimated(dlg, val);
    };
    form.addEventListener('submit', onSubmit);

    const onClose = () => {
      form.removeEventListener('submit', onSubmit);
      confirmModalOpen = false;
      const rawVal = dlg.returnValue;
      dlg.returnValue = '';
      if (returnDetail) {
        resolve(rawVal === 'confirm' ? 'confirm' : (rawVal === 'cancel' ? 'cancel' : 'abort'));
      } else {
        resolve(rawVal === 'confirm');
      }
    };
    dlg.addEventListener('close', onClose, { once: true });
    openModalSafe(dlg);
  });
}

/** Prompt verified Google Sign-In cleanly when a guest tries a public cloud action (A1) */
async function promptGoogleAuthForAction(reasonKey = 'auth.googleRequiredSyncDesc') {
  if (isUserBanned()) {
    showToast(t('auth.bannedNotice'), 3000, { allowOverModal: true });
    return false;
  }
  const ok = await confirmAction({
    title: t('auth.googleRequiredTitle'),
    desc: t(reasonKey),
    okLabel: t('auth.googleSignInNow'),
    cancelLabel: t('confirm.defaultCancel'),
    tone: 'primary',
  });
  if (!ok) return false;
  await triggerGoogleLinkFlow();
  return isVerifiedCloudUser();
}

// ============================================================================
// 3D GEOMETRY: VERIFIED INWARD WINDING + WATERTIGHT ARCHITECTURAL SHELL
// ============================================================================
function uvFromNorm(nx, ny) { return [nx, 1.0 - ny]; }

/**
 * Exact inward-CCW polygon geometry builder:
 * Supports explicit distortion-minimized triangle lists (guaranteed +1.0000 inward normal
 * and zero overlap on both convex and concave planar panels like 8-vertex wall_A) with
 * automatic inward-CCW fallback.
 */
function buildPolygonGeometry(verts3D, uvsNorm, explicitTris = null) {
  const positions = [];
  const uvs = [];
  const n = Math.min(verts3D.length, Array.isArray(uvsNorm) ? uvsNorm.length : 0);
  if (Array.isArray(explicitTris) && explicitTris.length > 0) {
    for (const [a, b, c] of explicitTris) {
      for (const k of [a, b, c]) {
        positions.push(...verts3D[k]);
        uvs.push(...uvFromNorm(uvsNorm[k][0], uvsNorm[k][1]));
      }
    }
  } else if (n >= 3) {
    for (let i = 1; i < n - 1; i++) {
      for (const idx of [0, i + 1, i]) {
        positions.push(...verts3D[idx]);
        uvs.push(...uvFromNorm(uvsNorm[idx][0], uvsNorm[idx][1]));
      }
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
  // Exact v4 texture perimeter UVs + optimal low-distortion triangulations onto measured metric 3D geometry
  // (0.00 px drift against v4 textures & holds; +1.0000 inward normal on every triangle!)
  geoms.wall_A = buildPolygonGeometry(
    WALL_POLY_VERTS.wall_A,
    [
      [0.0,    0.0],
      [0.6238, 0.0152],
      [0.6587, 0.0953],
      [0.991,  0.8578],
      [1.0,    1.0],
      [0.0,    1.0],
      [0.0,    0.8578],
      [0.0,    0.0953],
    ],
    [[0, 7, 2], [0, 2, 1], [7, 6, 3], [7, 3, 2], [6, 5, 4], [6, 4, 3]]
  );
  geoms.campus = buildBentQuadGeometry(
    [CAMPUS_X, yTopCampus, zTopCampus], [XB0, yTopCampus, zTopCampus],
    [CAMPUS_X, yKick, Z_FRONT], [XB0, yKick, Z_FRONT],
    [CAMPUS_X, 0.0, Z_FRONT], [XB0, 0.0, Z_FRONT], 0.85
  );
  geoms.wall_B = buildBentQuadGeometry(
    [XB0, yTopB, zTopB], [XB1, yTopB, zTopB],
    [XB0, yKick, 0.0], [XB1, yKick, 0.0],
    [XB0, 0.0, 0.0], [XB1, 0.0, 0.0], 0.83
  );
  if (panelsData.wall_C_left) {
    geoms.wall_C_left = buildPolygonGeometry(
      WALL_POLY_VERTS.wall_C_left,
      [[0.0, 1.0], [0.6227, 0.0371], [1.0, 0.0]],
      [[0, 2, 1]]
    );
  }
  geoms.wall_C = buildBentQuadGeometry(
    [XB1, yTopC, zTopC], [XC1, yTopC, zTopC],
    [XB1, yKick, 0.0], [XC1, yKick, 0.0],
    [XB1, 0.0, 0.0], [XC1, 0.0, 0.0], 0.86
  );
  geoms.wall_D_left = buildPolygonGeometry(
    WALL_POLY_VERTS.wall_D_left,
    panelsData.wall_D_left.valid_poly_norm,
    [[0, 3, 1], [1, 3, 2]]
  );
  geoms.wall_D_upper = buildPolygonGeometry(
    WALL_POLY_VERTS.wall_D_upper,
    [[0, 0], [1, 0], [1, 1], [0, 1]],
    [[0, 3, 2], [0, 2, 1]]
  );
  const dCrease = panelsData.wall_D_lower?.kick_crease_y_norm || 0.8065;
  geoms.wall_D_lower = buildBentQuadGeometry(
    [XC1, yLipD, zLipD], [XD1, yLipD, zLipD],
    [XC1, yKick, 0.0], [XD1, yKick, 0.0],
    [XC1, 0.0, 0.0], [XD1, 0.0, 0.0], dCrease
  );
  geoms.wall_D_right = buildPolygonGeometry(
    WALL_POLY_VERTS.wall_D_right,
    [[0.0, 0.0], [0.6206, 0.0817], [1.0, 1.0], [0.162, 0.4223]],
    [[0, 3, 1], [1, 3, 2]]
  );
  geoms.wall_E = buildBentQuadGeometry(
    [XD1, yTopE, zTopE], [XE1, yTopE, zTopE],
    [XD1, yKick, 0.0], [XE1, yKick, 0.0],
    [XD1, 0.0, 0.0], [XE1, 0.0, 0.0], 0.84
  );
  geoms.wall_F = buildPolygonGeometry(
    WALL_POLY_VERTS.wall_F,
    panelsData.wall_F.valid_poly_norm,
    [[0, 4, 2], [4, 3, 2], [0, 2, 1]]
  );
  return geoms;
}

/** Exact 3D protrusion volume geometry builder (unshared per-face UVs, verified outward-CCW FrontSide normals) */
function buildVolumeGeometry(vmeta) {
  const verts3D = vmeta?.verts3D || [];
  const tris = vmeta?.tris || [];
  const triUvs = vmeta?.tri_uvs_norm || [];
  const positions = [];
  const uvs = [];
  for (let f = 0; f < tris.length; f++) {
    const tri = tris[f];
    const uvTri = triUvs[f];
    if (!tri || tri.length !== 3 || !uvTri || uvTri.length !== 3) continue;
    for (let k = 0; k < 3; k++) {
      const v = verts3D[tri[k]];
      const uv = uvTri[k];
      if (!v || !uv) continue;
      positions.push(v[0], v[1], v[2]);
      uvs.push(...uvFromNorm(uv[0], uv[1]));
    }
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.computeVertexNormals();
  return geom;
}

/** Exact barycentric UV -> 3D world position + verified outward/inward normal on any UV-mapped BufferGeometry */
function sampleGeometryWorldPos(geom, nx, ny) {
  if (!geom) return null;
  const posAttr = geom.getAttribute('position');
  const uvAttr = geom.getAttribute('uv');
  if (!posAttr || !uvAttr) return null;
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

/** Exact barycentric UV -> 3D world position + verified inward normal (zero heuristic flip!) */
function samplePanelWorldPos(pid, nx, ny) {
  const rt = panelRuntime[pid];
  return rt?.geom ? sampleGeometryWorldPos(rt.geom, nx, ny) : null;
}

/** Exact barycentric UV -> 3D world position + outward face normal on a 3D protrusion volume */
function sampleVolumeWorldPos(vid, nx, ny) {
  const vrt = volumeRuntime[vid];
  return vrt?.geom ? sampleGeometryWorldPos(vrt.geom, nx, ny) : null;
}

/** Unified hold world position sampler: automatically routes 3D-volume holds onto their protruding 3D face! */
function sampleHoldWorldPos(pid, hold) {
  if (!hold) return null;
  const vh = volumeHoldIndex.get(hold.id);
  if (vh && volumeRuntime[vh.vid]?.geom && vh.hold?.centroid) {
    const res = sampleVolumeWorldPos(vh.vid, vh.hold.centroid[0], vh.hold.centroid[1]);
    if (res) return res;
  }
  return samplePanelWorldPos(pid, hold.centroid[0], hold.centroid[1]);
}

/** Unified hold polygon 3D vertex sampler (used by Share Card 3D hero captures) */
function sampleHoldPolygonWorldPos(pid, hold) {
  const poly3 = [];
  if (!hold) return poly3;
  const vh = volumeHoldIndex.get(hold.id);
  if (vh && volumeRuntime[vh.vid]?.geom && vh.hold?.polygon_norm?.length) {
    for (const [nx, ny] of vh.hold.polygon_norm) {
      const sp = sampleVolumeWorldPos(vh.vid, nx, ny);
      if (sp) poly3.push(sp.pos);
    }
    if (poly3.length) return poly3;
  }
  for (const [nx, ny] of hold.polygon_norm || []) {
    const sp = samplePanelWorldPos(pid, nx, ny);
    if (sp) poly3.push(sp.pos);
  }
  return poly3;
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
  addQuad([XB0, 0, ZR], [XB0, yTopB, ZR], [XB1, yTopB, ZR], [XB1, 0, ZR], backMat);
  addQuad([XB1, 0, ZR], [XB1, yTopC, ZR], [XC1, yTopC, ZR], [XC1, 0, ZR], backMat);
  addQuad([XC1, 0, ZR], [XC1, yTopD, ZR], [XD1, yTopD, ZR], [XD1, 0, ZR], backMat);
  addQuad([XD1, 0, ZR], [XD1, yTopE, ZR], [XE1, yTopE, ZR], [XE1, 0, ZR], backMat);

  // 2. Four top roof caps (outward normal: +Y)
  addQuad([XB0, yTopB, ZR], [XB0, yTopB, zTopB], [XB1, yTopB, zTopB], [XB1, yTopB, ZR], capMat);
  addQuad([XB1, yTopC, ZR], [XB1, yTopC, zTopC], [XC1, yTopC, zTopC], [XC1, yTopC, ZR], capMat);
  addQuad([XC1, yTopD, ZR], [XC1, yTopD, zTopD], [XD1, yTopD, zTopD], [XD1, yTopD, ZR], capMat);
  addQuad([XD1, yTopE, ZR], [XD1, yTopE, zTopE], [XE1, yTopE, zTopE], [XE1, yTopE, ZR], capMat);

  // 3. Two true roof step risers closing bay height steps (Wall B & Wall C are dead flush!)
  addQuad([XC1, yTopC, ZR], [XC1, yTopC, zTopC], [XC1, yTopD, zTopC], [XC1, yTopD, ZR], sideMat);
  addQuad([XD1, yTopE, ZR], [XD1, yTopD, ZR], [XD1, yTopD, zTopE], [XD1, yTopE, zTopE], sideMat);

  // 4. Four side closures sealing the exterior cavities behind Wall B (x=0) & Wall E (x=XE1)
  addQuad([XB0, 0, ZR], [XB0, 0, 0], [XB0, yKick, 0], [XB0, yKick, ZR], sideMat);
  addQuad([XB0, yKick, ZR], [XB0, yKick, 0], [XB0, yTopB, zTopB], [XB0, yTopB, ZR], sideMat);
  addQuad([XE1, 0, ZR], [XE1, yKick, ZR], [XE1, yKick, 0], [XE1, 0, 0], sideMat);
  addQuad([XE1, yKick, ZR], [XE1, yTopE, ZR], [XE1, yTopE, zTopE], [XE1, yKick, 0], sideMat);

  // 5. Architectural 10cm studio plinth beneath the crash mat
  const matW = XE1 + 0.40;
  const matD = Z_FRONT + 0.80;
  const matCX = XE1 * 0.5;
  const matCZ = matD * 0.5 - 0.02;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(matW, 0.10, matD), plinthMat);
  plinth.position.set(matCX, -0.055, matCZ);
  plinth.userData.isBacking = true;
  group.add(plinth);
  backingMeshes.push(plinth);

  // Crisp architectural panel seam hairlines ONLY on true internal ridges (zero open-edge lines!)
  const edges = [
    [[XB0, 0, Z_FRONT], [XB0, yKick, Z_FRONT], [XB0, yTopCampus, zTopCampus]],
    [[XB0, 0, 0], [XB0, yKick, 0], [XB0, yTopB, zTopB]],
    [[XB1, 0, 0], [XB1, yKick, 0], [XB1, yTopB, zTopB], [XB1, yTopC, zTopC], [XB1, yKick, 0]],
    [[XC1, 0, 0], [XC1, yKick, 0], [XC1, yTopC, zTopC], [XC1, yTopD, zTopD], [XC1, yLipD, zLipD], [XC1, yKick, 0]],
    [[XC1, yLipD, zLipD], [XD1, yLipD, zLipD]],
    [[XD1, yTopD, zTopD], [XD1, yLipD, zLipD], [XD1, yKick, 0]],
    [[XD1, 0, 0], [XD1, yKick, 0], [XD1, yTopE, zTopE], [XD1, yTopD, zTopD]],
    [[XE1, 0, 0], [XE1, yKick, 0], [XE1, yTopE, zTopE]],
  ];
  for (const chain of edges) {
    const geom = new THREE.BufferGeometry().setFromPoints(chain.map((p) => new THREE.Vector3(...p)));
    group.add(new THREE.Line(geom, seamMat));
  }
  return group;
}

function syncThreeTheme() {
  const dark = getResolvedDark();
  if (shellMaterials.backMat)      shellMaterials.backMat.color.setHex(dark ? 0x1A1F27 : 0xD2DAE4);
  if (shellMaterials.capMat)       shellMaterials.capMat.color.setHex(dark ? 0x222832 : 0xE2E8F0);
  if (shellMaterials.sideMat)      shellMaterials.sideMat.color.setHex(dark ? 0x1E242D : 0xD8E0EA);
  if (shellMaterials.panelBackMat) shellMaterials.panelBackMat.color.setHex(dark ? 0x1E242D : 0xD8E0EA);
  if (shellMaterials.plinthMat)    shellMaterials.plinthMat.color.setHex(dark ? 0x11151B : 0x333B47);
  if (shellMaterials.seamMat) {
    shellMaterials.seamMat.color.setHex(dark ? 0xE2ECF8 : 0x5E6A7A);
    shellMaterials.seamMat.opacity = dark ? 0.20 : 0.24;
  }
  requestRender();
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

  const matW = XE1 + 0.40;
  const matD = Z_FRONT + 0.80;
  const matCX = XE1 * 0.5;
  const matCZ = matD * 0.5 - 0.02;
  const mapX = (mx) => (mx / matW) * W;
  const mapZ = (mz) => (mz / matD) * H;
  const backGrad = ctx.createLinearGradient(0, 0, 0, mapZ(2.2));
  backGrad.addColorStop(0, 'rgba(10, 18, 15, 0.54)');
  backGrad.addColorStop(0.4, 'rgba(10, 18, 15, 0.18)');
  backGrad.addColorStop(1, 'rgba(10, 18, 15, 0)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, 0, W, mapZ(2.2));

  const prowGrad = ctx.createRadialGradient(mapX(7.7), mapZ(1.6), 22, mapX(7.7), mapZ(1.9), mapX(3.7));
  prowGrad.addColorStop(0, 'rgba(8, 16, 13, 0.36)');
  prowGrad.addColorStop(1, 'rgba(8, 16, 13, 0)');
  ctx.fillStyle = prowGrad;
  ctx.fillRect(mapX(3.1), 0, mapX(7.6), mapZ(4.0));

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  floorMatTex = tex;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(matW, matD),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(matCX, -0.004, matCZ);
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
  const isAdm = getCurrentIdentity().isAdmin;
  const matches = sortRoutes(state.routes.filter((r) => (!r.isHidden || isAdm) && r.holds && Boolean(r.holds[hid])));

  titleEl.textContent = matches.length > 0
    ? t('holdSearch.matches', { n: matches.length })
    : t('holdSearch.empty');

  chipsEl.innerHTML = '';
  for (const r of matches.slice(0, 14)) {
    const g = getGradeInfo(r.gradeIndex);
    const roleKey = typeof r.holds?.[hid] === 'string' ? r.holds[hid] : 'hold';
    const rMeta = HOLD_ROLES[roleKey];
    const isTopped = getAscentStatus(r.id) === 'top';
    const roleHtml = rMeta?.pin
      ? `<span class="hold-chip-role ${rMeta.pinCls}">${escapeHtml(rMeta.pin)}</span>`
      : '';
    const sentHtml = isTopped
      ? `<span class="hold-chip-sent" aria-label="${escapeHtml(t('ascent.topped'))}">${uiIcon('check', 12)}</span>`
      : '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hold-match-chip liquid-press${isTopped ? ' is-sent' : ''}`;
    btn.innerHTML = `<span class="grade-swatch is-sm ${g.cls}">${formatGradeHtml(g, true)}</span><span class="hold-match-chip-name">${escapeHtml(r.name)}</span>${roleHtml}${sentHtml}`;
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
      redrawAllPanels();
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
  fireHoldShockwave(hold.id, '#4DA3FF', false);
  haptic(8);
  renderHoldLookupCallout();
}

function redrawPanelCanvas(pid, { force = false } = {}) {
  const rt = panelRuntime[pid];
  if (!rt || !rt.canvas || !rt.ctx || (!rt.brightCanvas && !rt.img)) return;
  const { canvas, ctx, img, brightCanvas, dimCanvas, holds, tex } = rt;
  const W = canvas.width;
  const H = canvas.height;

  // Adjustable wall dimming for BOTH viewing and building a route (much lighter 25% default!)
  const selectedIds = Object.keys(state.selected);
  const dimAlpha = getEffectiveWallDimAlpha(selectedIds.length > 0);
  const useSpot = dimAlpha > 0.004;
  const dimKey = Math.round(dimAlpha * 100);
  const showHeatmap = state.settingMode && state.setterHeatmap && holds.length > 0;
  const showOutlines = (state.settingMode || (state.prefs.browseOutlines && !useSpot)) && holds.length > 0;
  const lookupActive = (state.lookupHoldId && state.lookupPanelId === pid && !state.settingMode && state.appMode !== 'climb')
    ? state.lookupHoldId
    : '';

  // Fast per-panel draw-key skip: avoids re-uploading unchanged 1280px mipmapped textures!
  let selSig = '';
  for (const h of holds) {
    const rk = state.selected[h.id];
    if (!rk || typeof rk !== 'string') continue;
    if (state.visibleMask && !state.visibleMask.has(h.id)) continue;
    selSig += `${h.id}:${rk};`;
  }
  const drawKey = `${dimKey}|${showHeatmap ? 1 : 0}|${showOutlines ? 1 : 0}|${lookupActive}|${selSig}`;
  if (!force && rt._lastDrawKey === drawKey) return;
  rt._lastDrawKey = drawKey;

  ctx.clearRect(0, 0, W, H);

  // Blit pre-baked bright canvas, then blend dimCanvas by user's slider alpha (0 runtime ctx.filter!)
  const brightBase = brightCanvas || img;
  ctx.drawImage(brightBase, 0, 0, W, H);
  if (useSpot && dimCanvas) {
    ctx.save();
    ctx.globalAlpha = dimAlpha;
    ctx.drawImage(dimCanvas, 0, 0, W, H);
    ctx.restore();
  }

  if (showOutlines || showHeatmap) {
    ctx.save();
    for (const h of holds) {
      if (volumeHoldIndex.has(h.id)) continue;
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
  if (lookupActive && !volumeHoldIndex.has(lookupActive)) {
    const lh = holds.find((x) => x.id === lookupActive);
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
      ctx.strokeStyle = '#4DA3FF';
      ctx.lineWidth = Math.max(4.2, W * 0.0046);
      ctx.stroke();
      ctx.restore();
    }
  }

  const brightSrc = brightCanvas || img;
  for (const h of holds) {
    if (volumeHoldIndex.has(h.id)) continue;
    const roleKey = state.selected[h.id];
    if (!roleKey || typeof roleKey !== 'string') continue;
    if (state.visibleMask && !state.visibleMask.has(h.id)) continue;
    const roleInfo = Object.hasOwn(HOLD_ROLES, roleKey) ? HOLD_ROLES[roleKey] : HOLD_ROLES.hold;
    const pts = h.polygon_norm;
    if (!pts || pts.length < 3) continue;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
    ctx.closePath();

    if (useSpot && brightSrc) {
      if (!h._bboxNorm) {
        let minX = 1, minY = 1, maxX = 0, maxY = 0;
        for (const pt of pts) {
          if (pt[0] < minX) minX = pt[0];
          if (pt[1] < minY) minY = pt[1];
          if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] > maxY) maxY = pt[1];
        }
        h._bboxNorm = [minX, minY, maxX, maxY];
      }
      const [nx0, ny0, nx1, ny1] = h._bboxNorm;
      const bx = Math.max(0, Math.floor(nx0 * W) - 2);
      const by = Math.max(0, Math.floor(ny0 * H) - 2);
      const bw = Math.min(W - bx, Math.ceil((nx1 - nx0) * W) + 4);
      const bh = Math.min(H - by, Math.ceil((ny1 - ny0) * H) + 4);
      ctx.save();
      ctx.clip();
      ctx.drawImage(brightSrc, bx, by, bw, bh, bx, by, bw, bh);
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

  if (tex) {
    tex.needsUpdate = true;
    requestRender();
  }
  // Sync any protruding 3D volumes mounted onto this parent panel!
  for (const [vid, vrt] of Object.entries(volumeRuntime)) {
    if (vrt.parentPanel === pid) redrawVolumeCanvas(vid, { force });
  }
}

function redrawVolumeCanvas(vid, { force = false } = {}) {
  const vrt = volumeRuntime[vid];
  if (!vrt || !vrt.canvas || !vrt.ctx || (!vrt.brightCanvas && !vrt.img)) return;
  const { canvas, ctx, img, brightCanvas, dimCanvas, holds, tex, parentPanel } = vrt;
  const W = canvas.width;
  const H = canvas.height;

  const selectedIds = Object.keys(state.selected);
  const dimAlpha = getEffectiveWallDimAlpha(selectedIds.length > 0);
  const useSpot = dimAlpha > 0.004;
  const dimKey = Math.round(dimAlpha * 100);
  const showHeatmap = state.settingMode && state.setterHeatmap && holds.length > 0;
  const showOutlines = (state.settingMode || (state.prefs.browseOutlines && !useSpot)) && holds.length > 0;
  const lookupActive = (state.lookupHoldId && state.lookupPanelId === parentPanel && !state.settingMode && state.appMode !== 'climb')
    ? state.lookupHoldId
    : '';

  let selSig = '';
  for (const h of holds) {
    const rk = state.selected[h.id];
    if (!rk || typeof rk !== 'string') continue;
    if (state.visibleMask && !state.visibleMask.has(h.id)) continue;
    selSig += `${h.id}:${rk};`;
  }
  const drawKey = `${dimKey}|${showHeatmap ? 1 : 0}|${showOutlines ? 1 : 0}|${lookupActive}|${selSig}`;
  if (!force && vrt._lastDrawKey === drawKey) return;
  vrt._lastDrawKey = drawKey;

  ctx.clearRect(0, 0, W, H);
  const brightBase = brightCanvas || img;
  ctx.drawImage(brightBase, 0, 0, W, H);
  if (useSpot && dimCanvas) {
    ctx.save();
    ctx.globalAlpha = dimAlpha;
    ctx.drawImage(dimCanvas, 0, 0, W, H);
    ctx.restore();
  }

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
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        } else if (cnt <= 2) {
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.78)';
        } else {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.30)';
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
        }
        ctx.fill();
        ctx.lineWidth = Math.max(4.5, W * 0.005);
        ctx.stroke();
      } else {
        const alphaScale = state.settingMode ? 1 : 0.56;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.40 * alphaScale).toFixed(2)})`;
        ctx.lineWidth = Math.max(3.6, W * 0.0042);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  if (lookupActive) {
    const lh = holds.find((x) => x.id === lookupActive);
    if (lh && lh.polygon_norm?.length >= 3) {
      const pts = lh.polygon_norm;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
      ctx.closePath();
      ctx.fillStyle = 'rgba(77, 163, 255, 0.24)';
      ctx.fill();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(17, 17, 16, 0.92)';
      ctx.lineWidth = Math.max(14, W * 0.015);
      ctx.stroke();
      ctx.strokeStyle = '#4DA3FF';
      ctx.lineWidth = Math.max(7.5, W * 0.0082);
      ctx.stroke();
      ctx.restore();
    }
  }

  const brightSrc = brightCanvas || img;
  for (const h of holds) {
    const roleKey = state.selected[h.id];
    if (!roleKey || typeof roleKey !== 'string') continue;
    if (state.visibleMask && !state.visibleMask.has(h.id)) continue;
    const roleInfo = Object.hasOwn(HOLD_ROLES, roleKey) ? HOLD_ROLES[roleKey] : HOLD_ROLES.hold;
    const pts = h.polygon_norm;
    if (!pts || pts.length < 3) continue;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * W, pts[0][1] * H);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * W, pts[i][1] * H);
    ctx.closePath();

    if (useSpot && brightSrc) {
      if (!h._bboxNorm) {
        let minX = 1, minY = 1, maxX = 0, maxY = 0;
        for (const pt of pts) {
          if (pt[0] < minX) minX = pt[0];
          if (pt[1] < minY) minY = pt[1];
          if (pt[0] > maxX) maxX = pt[0];
          if (pt[1] > maxY) maxY = pt[1];
        }
        h._bboxNorm = [minX, minY, maxX, maxY];
      }
      const [nx0, ny0, nx1, ny1] = h._bboxNorm;
      const bx = Math.max(0, Math.floor(nx0 * W) - 2);
      const by = Math.max(0, Math.floor(ny0 * H) - 2);
      const bw = Math.min(W - bx, Math.ceil((nx1 - nx0) * W) + 4);
      const bh = Math.min(H - by, Math.ceil((ny1 - ny0) * H) + 4);
      ctx.save();
      ctx.clip();
      ctx.drawImage(brightSrc, bx, by, bw, bh, bx, by, bw, bh);
      ctx.restore();
    }

    ctx.fillStyle = roleInfo.color + '20';
    ctx.fill();

    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(17, 17, 16, 0.92)';
    ctx.lineWidth = Math.max(15, W * 0.016);
    ctx.stroke();

    ctx.strokeStyle = roleInfo.color;
    ctx.lineWidth = Math.max(8, W * 0.0086);
    ctx.stroke();
    ctx.restore();
  }

  if (tex) {
    tex.needsUpdate = true;
    requestRender();
  }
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
    if (typeof roleKey !== 'string' || !Object.hasOwn(HOLD_ROLES, roleKey)) continue;
    if (state.visibleMask && !state.visibleMask.has(hid)) continue;
    const info = HOLD_ROLES[roleKey];
    if (!info) continue;
    const pid = hid.replace(/_\d+$/, '');
    const rt = panelRuntime[pid];
    if (!rt) continue;
    const hold = rt.holds.find((h) => h.id === hid);
    if (!hold) continue;
    const sampled = sampleHoldWorldPos(pid, hold);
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
      if (p._lastOp !== '0') {
        p.el.style.opacity = '0';
        p._lastOp = '0';
      }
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
    const { p, opacity } = item;
    if (p._lastOp !== opacity) {
      p.el.style.opacity = opacity;
      p._lastOp = opacity;
    }
    const rx = Math.round(item.x * 2) * 0.5;
    const ry = Math.round(item.y * 2) * 0.5;
    if (p._lastX !== rx || p._lastY !== ry) {
      p.el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`;
      p._lastX = rx;
      p._lastY = ry;
    }
  }

  const edgeLayer = edgeLayerElCache || (edgeLayerElCache = document.getElementById('edge-indicators-layer'));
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
    b.innerHTML = `${uiIcon('arrowLeft', 13)}<span>${escapeHtml(wallLbl)}</span>`;
    b.setAttribute('aria-label', wallLbl);
    b.addEventListener('click', () => flyCameraTo(offLeftWall));
    edgeLayer.appendChild(b);
  }
  if (offRightWall && offRightWall !== offLeftWall) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'edge-pill is-right';
    const wallLbl = getWallLabel(offRightWall);
    b.innerHTML = `<span>${escapeHtml(wallLbl)}</span>${uiIcon('arrowRight', 13)}`;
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
  const sampled = sampleHoldWorldPos(pid, hold);
  if (!sampled) return;
  const v = sampled.pos.clone().project(camera);
  if (v.z >= 1 || v.z <= -1) return;
  const sx = (v.x * 0.5 + 0.5) * stageW;
  const sy = (-v.y * 0.5 + 0.5) * stageH;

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

  // 3-Wave semantic reveal (Start -> Mid -> Top + Pins): max 3 texture uploads instead of 15!
  const wave0 = [];
  const wave1 = [];
  const wave2 = [];
  for (const [hid, role] of entries) {
    const r = typeof role === 'string' ? role : 'hold';
    if (r.startsWith('start')) wave0.push(hid);
    else if (r === 'top') wave2.push(hid);
    else wave1.push(hid);
  }
  const waves = [wave0, wave1, wave2].filter((w) => w.length > 0);
  if (waves.length <= 1) {
    state.visibleMask = null;
    redrawAllPanels();
    return;
  }

  state.visibleMask = new Set(waves[0]);
  const touchedPanels = new Set(entries.map(([hid]) => hid.replace(/_\d+$/, '')));
  for (const pid of Object.keys(panelRuntime)) redrawPanelCanvas(pid);

  waves.slice(1).forEach((wIds, idx) => {
    const isLast = idx === waves.length - 2;
    const t = setTimeout(() => {
      if (!state.visibleMask) return;
      for (const hid of wIds) state.visibleMask.add(hid);
      for (const pid of touchedPanels) redrawPanelCanvas(pid);
      if (isLast) {
        state.visibleMask = null;
        rebuildSpatialPinElements();
      }
    }, (idx + 1) * 85);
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
      const dockH = dock ? dock.offsetHeight : 104;
      bottomPad = Math.max(104, dockH + 8);
    } else if (state.appMode === 'browse') {
      const visSheetH = getBrowseSheetTargetHeightPx();
      bottomPad = Math.max(120, Math.min(H - topPad - 130, visSheetH + 6));
    } else if (state.appMode === 'climb') {
      const dock = document.getElementById('mobile-climb-dock');
      const measuredH = dock ? dock.offsetHeight : 0;
      const lbBar = document.getElementById('mobile-leaderboard-bar');
      const lbExtra = (lbBar && !lbBar.hidden) ? 49 : 0;
      const betaDrawer = document.getElementById('mobile-beta-drawer');
      const betaInner = document.getElementById('mobile-beta-inner');
      const extraBeta = (betaDrawer?.dataset.open === 'true' && betaInner) ? betaInner.scrollHeight : 0;
      bottomPad = Math.max(measuredH + 6, 130 + lbExtra + extraBeta);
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
  requestRender();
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
    pivot.y = Math.max(0.35, Math.min(4.15, pivot.y));
    pivot.z = Math.max(0.0, Math.min(Z_FRONT - 0.10, pivot.z));
  }

  const pos = pivot.clone().addScaledVector(dir, solvedDist);
  pos.y = Math.max(0.85, pos.y);
  return { pos, target: pivot };
}

function frameWallPreset(wallKey) {
  const { W, H } = getUnobstructedWindow();
  const aspect = W / Math.max(1, H);
  const gymCX = XE1 * 0.5;

  if (wallKey === 'overview' || !WALL_VANTAGES[wallKey]) {
    if (aspect < 0.78) {
      // Dramatic architectural 3/4 establishing view showcasing B–E across ~86% portrait stage
      return {
        pos: new THREE.Vector3(gymCX, 3.25, 15.8),
        target: new THREE.Vector3(gymCX, 1.98, 2.00),
      };
    }
    return {
      pos: new THREE.Vector3(gymCX, 3.55, 16.4),
      target: new THREE.Vector3(gymCX, 1.98, 2.00),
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

  // Wall B fallback: if narrow Browse strip pushes z > 9.50, widen azimuth to +24.5° to keep campus clear
  if (wallKey === 'wall_B' && res.pos.z > 9.50) {
    res = solveExactFrustumForPoints(pts, 24.5, v.el, v.fillH, v.fillV, null);
  }
  return res;
}

function clampCameraToGym() {
  if (!controls || !camera) return;
  controls.target.x = Math.max(XB0, Math.min(XE1, controls.target.x));
  controls.target.y = Math.max(0.35, Math.min(4.15, controls.target.y));
  controls.target.z = Math.max(0.0, Math.min(Z_FRONT - 0.10, controls.target.z));
  if (camera.position.y < 0.35) camera.position.y = 0.35;
}

function startCameraArc(endPos, endTgt, duration = 560) {
  if (prefersReducedMotion() || !camera || !controls) {
    if (camera && controls) {
      camera.position.copy(endPos);
      controls.target.copy(endTgt);
      const prevDamp = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = prevDamp;
    }
    camTween = null;
    requestRender();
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
  requestRender();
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
    const sampled = sampleHoldWorldPos(pid, h);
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

  // Multi-wall corner routes (e.g. Wall E + Wall F) use an unobstructed dihedral azimuth so Wall D prow never intrudes!
  const routePanels = new Set(Object.keys(route.holds).map((hid) => hid.replace(/_\d+$/, '')));
  let az = v.az;
  let el = v.el;
  let planeX = v.planeX;
  if (focusKey === 'wall_F' && routePanels.has('wall_E')) {
    az = -32.0;
    planeX = null;
  } else if (focusKey === 'wall_A' && routePanels.has('wall_B')) {
    az = 48.0;
    planeX = null;
  }

  // Pad the hold cluster gently by ~0.55m so surrounding volumes & landmarks stay legible
  const padded = [];
  const dir = vantageToDir(az, el);
  const rightAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize();
  const upAxis = new THREE.Vector3().crossVectors(dir, rightAxis).normalize();
  for (const p of pts) {
    padded.push(p.clone().addScaledVector(rightAxis, 0.55).addScaledVector(upAxis, 0.55));
    padded.push(p.clone().addScaledVector(rightAxis, -0.55).addScaledVector(upAxis, -0.55));
  }

  const { pos, target } = solveExactFrustumForPoints(padded, az, el, 0.80, 0.80, planeX);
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
  const isVol = Boolean(hit.object?.userData?.volumeId);
  const endTgt = hit.point.clone();
  const dist = isVol ? (isCoarsePointer() ? 1.85 : 1.65) : (isCoarsePointer() ? 3.2 : 2.8);
  const endPos = hit.point.clone().addScaledVector(normal, dist);
  endPos.y = Math.max(isVol ? 0.45 : 0.9, endPos.y);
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

function findVolumeHoldAtNorm(vid, nx, ny, pointerType = 'mouse') {
  const vrt = volumeRuntime[vid];
  if (!vrt || !vrt.holds.length) return null;
  for (let i = vrt.holds.length - 1; i >= 0; i--) {
    const h = vrt.holds[i];
    if (pointInPoly(nx, ny, h.polygon_norm)) return { ...h, panel: vrt.parentPanel };
  }
  let best = null;
  let bestD = pointerType === 'touch' ? 0.065 : 0.042;
  for (let i = vrt.holds.length - 1; i >= 0; i--) {
    const h = vrt.holds[i];
    const d = Math.hypot(h.centroid[0] - nx, h.centroid[1] - ny);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best ? { ...best, panel: vrt.parentPanel } : null;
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

  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch (err) {
    console.warn('WebGL unavailable, falling back to 2D Flat View:', err);
    renderer = null;
    scene = null;
    camera = null;
    controls = null;
    if (host) host.hidden = true;
    state.viewMode = 'flat';
    document.body.dataset.view = 'flat';
    setVisible(document.getElementById('flat-host'), true);
    setVisible(document.getElementById('flat-zoom-bar'), true);
    setTimeout(() => showToast(t('toast.webglFallback2d'), 3600), 600);
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarsePointer() ? 1.5 : 2));
  renderer.setSize(host.clientWidth, host.clientHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);

  // Graceful WebGL context loss & restoration (BUG-R7 / FIX-3 — prevents permanent blank screen on iOS/Android!)
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    webglContextLost = true;
    camTween = null;
  }, false);
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    webglContextLost = false;
    if (floorMatTex) floorMatTex.needsUpdate = true;
    for (const pid of Object.keys(panelRuntime)) {
      const rt = panelRuntime[pid];
      if (rt) rt._lastDrawKey = '';
      if (rt?.tex) rt.tex.needsUpdate = true;
    }
    for (const vid of Object.keys(volumeRuntime)) {
      const vrt = volumeRuntime[vid];
      if (vrt) vrt._lastDrawKey = '';
      if (vrt?.tex) vrt.tex.needsUpdate = true;
    }
    syncThreeTheme();
    redrawAllPanels();
    requestRender();
    showToast(t('toast.webglRestored'), 2000);
  }, false);

  const aspect = Math.max(1, host.clientWidth) / Math.max(1, host.clientHeight);
  camera = new THREE.PerspectiveCamera(getTargetFovForAspect(aspect), aspect, 0.1, 95);
  camera.position.set(XE1 * 0.5, 3.35, 14.6);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = isCoarsePointer() ? 0.68 : 0.85;
  controls.panSpeed = 0.85;
  controls.zoomSpeed = 1.15;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
  controls.target.set(XE1 * 0.5, 1.98, 2.00);
  controls.maxPolarAngle = Math.PI * 0.72;
  controls.minPolarAngle = Math.PI * 0.12;
  controls.minDistance = 0.85;
  controls.maxDistance = 28;
  controls.update();
  controls.addEventListener('start', () => { controlsInteracting = true; requestRender(); });
  controls.addEventListener('end', () => { controlsInteracting = false; requestRender(); });
  controls.addEventListener('change', () => { requestRender(); });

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
  let orbitReleaseTimer = null;
  const setOrbitRecede = (active) => {
    if (active) {
      if (orbitReleaseTimer) { clearTimeout(orbitReleaseTimer); orbitReleaseTimer = null; }
      spatialDock?.classList.add('is-orbiting');
      document.body.classList.add('is-stage-orbiting');
    } else {
      if (orbitReleaseTimer) clearTimeout(orbitReleaseTimer);
      orbitReleaseTimer = setTimeout(() => {
        orbitReleaseTimer = null;
        if (activePointers.size === 0) {
          spatialDock?.classList.remove('is-orbiting');
          document.body.classList.remove('is-stage-orbiting');
        }
      }, 180);
    }
  };

  /** WYSIWYG raycaster: intersects hold panels AND solid architectural backings so backfaces block clicks! */
  function raycastAt(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const volMeshes = Object.values(volumeRuntime).filter((vrt) => vrt.mesh).map((vrt) => vrt.mesh);
    const holdMeshes = Object.values(panelRuntime).filter((rt) => rt.holds.length > 0 && rt.mesh).map((rt) => rt.mesh);
    const hits = raycaster.intersectObjects([...volMeshes, ...holdMeshes, ...backingMeshes], false);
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
      setOrbitRecede(true);
      return;
    }
    gestureWasMulti = false;
    const hadOpenPopover =
      Boolean(document.querySelector('.action-popover:popover-open, .action-popover.is-fallback-open')) ||
      (performance.now() - lastPopoverCloseTs) < 250;
    downInfo = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType, hadOpenPopover };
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
      setOrbitRecede(true);
    }
  });

  // Track pointer release globally so lifting finger #2 outside the canvas NEVER leaks activePointers! (FIX-3)
  const releasePointer = (pointerId) => {
    activePointers.delete(pointerId);
    if (activePointers.size === 0) {
      gestureWasMulti = false;
      setOrbitRecede(false);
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
    const hadOpenPopover = Boolean(downInfo.hadOpenPopover);
    downInfo = null;
    if (dist > maxMove || dt > 380) return;

    // Guard against light-dismiss tap on open popovers double-collapsing Browse Sheet!
    const anyPopoverOpen = Boolean(document.querySelector('.action-popover:popover-open, .action-popover.is-fallback-open'));
    if (hadOpenPopover || anyPopoverOpen || (performance.now() - lastPopoverCloseTs) < 250) return;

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

    const vid = hits[0].object.userData.volumeId;
    const pid = vid ? volumeRuntime[vid]?.parentPanel : hits[0].object.userData.panelId;
    const hold = vid
      ? findVolumeHoldAtNorm(vid, hits[0].uv.x, 1.0 - hits[0].uv.y, pType)
      : findHoldAtNorm(pid, hits[0].uv.x, 1.0 - hits[0].uv.y, pType);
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
    if (!renderer) return;
    // Skip expensive WebGL resize thrashing while a modal keyboard is open on mobile (BUG-R8)
    if (document.querySelector('dialog[open]')) return;
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    stageW = w;
    stageH = h;
    renderer.setSize(w, h);
    updateCameraTargetOffset(true);
    updateSpatialPins();
    syncAllLiquidThumbs(true);
    requestRender();
  });
  ro.observe(host);

  requestRender();
}

/** Strict on-demand 60-120fps WebGL loop: sleeps completely when idle so CSS Liquid Glass never re-blurs unnecessarily! */
function tickThree(now) {
  rafId = 0;
  if (!renderer || webglContextLost || state.viewMode === 'flat' || document.hidden || openDialogCount > 0) {
    lastTickNow = 0;
    return;
  }

  const dtSec = lastTickNow ? Math.min(0.05, Math.max(0.004, (now - lastTickNow) / 1000)) : 0.016;
  lastTickNow = now;
  let cameraChanged = false;

  if (Math.abs(targetOffsetY - currentOffsetY) > 0.35) {
    const alpha = 1 - Math.exp(-dtSec * 14);
    currentOffsetY += (targetOffsetY - currentOffsetY) * alpha;
    if (Math.abs(targetOffsetY - currentOffsetY) <= 0.35) currentOffsetY = targetOffsetY;
    applyCameraOffsetNow(stageW, stageH, currentOffsetY);
    cameraChanged = true;
  }

  let controlsMoved = false;
  if (camTween) {
    const t = Math.max(0, Math.min(1, (now - camTween.startTime) / camTween.duration));
    const ease = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
    const travel = camTween.startPos.distanceTo(camTween.endPos);
    if (travel > 3.5) {
      camera.position.z += Math.sin(t * Math.PI) * Math.min(1.4, travel * 0.12);
    }
    controls.target.lerpVectors(camTween.startTgt, camTween.endTgt, ease);
    camera.lookAt(controls.target);
    cameraChanged = true;
    if (t >= 1) {
      camTween = null;
      const prevDamp = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = prevDamp;
    }
  } else {
    controlsMoved = Boolean(controls.update());
    if (controlsMoved) cameraChanged = true;
  }

  if (cameraChanged || renderDirty) {
    clampCameraToGym();
    renderer.render(scene, camera);
    updateSpatialPins();
    renderDirty = false;
  }

  const stillAnimating = Boolean(
    camTween ||
    controlsMoved ||
    controlsInteracting ||
    Math.abs(targetOffsetY - currentOffsetY) > 0.35
  );
  if (stillAnimating) {
    rafId = requestAnimationFrame(tickThree);
  } else {
    lastTickNow = 0;
  }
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
    dCtx.filter = 'saturate(0.35) brightness(0.52)';
    dCtx.drawImage(img, 0, 0, W, H);
  } else {
    dCtx.drawImage(img, 0, 0, W, H);
    dCtx.fillStyle = 'rgba(17, 17, 16, 0.50)';
    dCtx.fillRect(0, 0, W, H);
  }
  return { brightCanvas, dimCanvas, width: W, height: H };
}

function createFallbackPanelCanvas(pmeta) {
  const w = Math.max(256, Math.min(768, Number(pmeta?.width) || 512));
  const h = Math.max(256, Math.min(768, Number(pmeta?.height) || 512));
  const brightCanvas = document.createElement('canvas');
  brightCanvas.width = w;
  brightCanvas.height = h;
  const bCtx = brightCanvas.getContext('2d');
  bCtx.fillStyle = '#3B3630';
  bCtx.fillRect(0, 0, w, h);
  const dimCanvas = document.createElement('canvas');
  dimCanvas.width = w;
  dimCanvas.height = h;
  const dCtx = dimCanvas.getContext('2d');
  dCtx.fillStyle = '#25221E';
  dCtx.fillRect(0, 0, w, h);
  return { brightCanvas, dimCanvas, width: w, height: h };
}

// ============================================================================
// ROUTE BOOK LIVE WALL SPOTLIGHT THUMBNAIL ENGINE (@2x 104x112px LRU Cache)
// Single reused offscreen scratch canvas -> cached dataURL <img> (locked 60-120fps!)
// ============================================================================
const SPOTLIGHT_THUMB_CACHE = new Map();
const SPOTLIGHT_MAX_CACHE = 180;
const _spotPanelTexVer = new Map();
let _spotScratchCanvas = null;

function getSpotlightPrimaryPid(route) {
  const counts = new Map();
  for (const hid of Object.keys(route?.holds || {})) {
    const pid = hid.replace(/_\d+$/, '');
    counts.set(pid, (counts.get(pid) || 0) + 1);
  }
  let primaryPid = '';
  let best = 0;
  for (const [pid, cnt] of counts.entries()) {
    if (cnt > best) {
      best = cnt;
      primaryPid = pid;
    }
  }
  if (!primaryPid && route?.focus && panelRuntime[route.focus]) return route.focus;
  return primaryPid;
}

function getSpotlightThumbUrl(route) {
  if (!route) return '';
  const pid = getSpotlightPrimaryPid(route);
  const rt = pid ? panelRuntime[pid] : null;
  const texVer = _spotPanelTexVer.get(pid) || 0;
  const holdEntries = Object.entries(route.holds || {}).sort((a, b) => a[0].localeCompare(b[0]));
  const holdSig = holdEntries.map(([k, v]) => `${k}:${v}`).join(',');
  const cacheKey = `${route.id}|${pid}|v${texVer}|${holdSig}`;
  if (SPOTLIGHT_THUMB_CACHE.has(cacheKey)) {
    const hit = SPOTLIGHT_THUMB_CACHE.get(cacheKey);
    SPOTLIGHT_THUMB_CACHE.delete(cacheKey);
    SPOTLIGHT_THUMB_CACHE.set(cacheKey, hit);
    return hit;
  }

  if (!_spotScratchCanvas) {
    _spotScratchCanvas = document.createElement('canvas');
    _spotScratchCanvas.width = 104;
    _spotScratchCanvas.height = 112;
  }
  const W = 104;
  const H = 112;
  const ctx = _spotScratchCanvas.getContext('2d');
  ctx.clearRect(0, 0, W, H);

  if (rt && rt.brightCanvas && rt.holds?.length) {
    const srcW = rt.brightCanvas.width;
    const srcH = rt.brightCanvas.height;
    let minX = 1, minY = 1, maxX = 0, maxY = 0, found = 0;
    for (const h of rt.holds) {
      if (!route.holds?.[h.id] || !h.polygon_norm?.length) continue;
      found++;
      for (const [px, py] of h.polygon_norm) {
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
    }
    if (!found) { minX = 0.08; minY = 0.08; maxX = 0.92; maxY = 0.92; }
    const spanX = Math.max(0.32, (maxX - minX) * 1.44);
    const spanY = Math.max(0.34, (maxY - minY) * 1.44);
    const cx = (minX + maxX) * 0.5;
    // Bias framing slightly down so start holds clear the 18px bottom-left Kyū cap!
    const cy = (minY + maxY) * 0.5 + spanY * 0.05;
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

    // Real gym wall plywood: soft dimmed base lifted with 48% brightCanvas so warm wood grain reads naturally!
    ctx.drawImage(rt.dimCanvas || rt.brightCanvas, sx, sy, cw, ch, 0, 0, W, H);
    if (rt.dimCanvas && rt.brightCanvas) {
      ctx.save();
      ctx.globalAlpha = 0.48;
      ctx.drawImage(rt.brightCanvas, sx, sy, cw, ch, 0, 0, W, H);
      ctx.restore();
    }

    const mapX = (nx) => ((nx * srcW - sx) / cw) * W;
    const mapY = (ny) => ((ny * srcH - sy) / ch) * H;

    for (const h of rt.holds) {
      const roleKey = route.holds?.[h.id];
      if (!roleKey || !h.polygon_norm?.length) continue;
      const roleInfo = (typeof roleKey === 'string' && Object.hasOwn(HOLD_ROLES, roleKey)) ? HOLD_ROLES[roleKey] : HOLD_ROLES.hold;
      let pMinX = W, pMaxX = 0, pMinY = H, pMaxY = 0;
      ctx.save();
      ctx.beginPath();
      h.polygon_norm.forEach(([nx, ny], idx) => {
        const mx = mapX(nx);
        const my = mapY(ny);
        if (mx < pMinX) pMinX = mx;
        if (mx > pMaxX) pMaxX = mx;
        if (my < pMinY) pMinY = my;
        if (my > pMaxY) pMaxY = my;
        if (idx === 0) ctx.moveTo(mx, my);
        else ctx.lineTo(mx, my);
      });
      ctx.closePath();

      if (Math.max(pMaxX - pMinX, pMaxY - pMinY) < 4.5) {
        // Tiny jib fallback dot so subpixel holds never vanish at thumbnail scale
        const jx = (pMinX + pMaxX) * 0.5;
        const jy = (pMinY + pMaxY) * 0.5;
        ctx.beginPath();
        ctx.arc(jx, jy, 3.0, 0, Math.PI * 2);
        ctx.fillStyle = roleInfo.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(10, 12, 16, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        ctx.save();
        ctx.clip();
        ctx.drawImage(rt.brightCanvas, sx, sy, cw, ch, 0, 0, W, H);
        ctx.restore();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(10, 12, 16, 0.92)';
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.strokeStyle = roleInfo.color;
        ctx.lineWidth = 1.85;
        ctx.stroke();
      }
      ctx.restore();
    }
  } else {
    // Instant neutral plywood + hold dot fallback while real wall textures stream in
    const wg = ctx.createLinearGradient(0, 0, W, H);
    wg.addColorStop(0, '#44392E');
    wg.addColorStop(0.55, '#2E2720');
    wg.addColorStop(1, '#1C1814');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, W, H);
    if (rt?.holds?.length) {
      let minX = 1, minY = 1, maxX = 0, maxY = 0;
      const pts = [];
      for (const h of rt.holds) {
        const rk = route.holds?.[h.id];
        if (!rk || !h.polygon_norm?.length) continue;
        let sx2 = 0, sy2 = 0;
        for (const [px, py] of h.polygon_norm) { sx2 += px; sy2 += py; }
        const cx2 = sx2 / h.polygon_norm.length;
        const cy2 = sy2 / h.polygon_norm.length;
        if (cx2 < minX) minX = cx2; if (cx2 > maxX) maxX = cx2;
        if (cy2 < minY) minY = cy2; if (cy2 > maxY) maxY = cy2;
        pts.push({ cx: cx2, cy: cy2, role: rk });
      }
      const sp = Math.max(0.28, (maxX - minX) * 1.25, (maxY - minY) * 1.25);
      const mx0 = (minX + maxX) * 0.5;
      const my0 = (minY + maxY) * 0.5 + sp * 0.05;
      for (const pt of pts) {
        const roleInfo = (typeof pt.role === 'string' && Object.hasOwn(HOLD_ROLES, pt.role)) ? HOLD_ROLES[pt.role] : HOLD_ROLES.hold;
        const x = 14 + ((pt.cx - (mx0 - sp * 0.55)) / (sp * 1.1)) * (W - 28);
        const y = 12 + ((pt.cy - (my0 - sp * 0.55)) / (sp * 1.1)) * (H - 34);
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = roleInfo.color;
        ctx.fill();
        ctx.strokeStyle = 'rgba(10,12,16,0.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  }

  let dataUrl = '';
  try {
    dataUrl = _spotScratchCanvas.toDataURL('image/jpeg', 0.86);
  } catch (_) {
    dataUrl = '';
  }
  if (dataUrl) {
    SPOTLIGHT_THUMB_CACHE.set(cacheKey, dataUrl);
    if (SPOTLIGHT_THUMB_CACHE.size > SPOTLIGHT_MAX_CACHE) {
      const oldest = SPOTLIGHT_THUMB_CACHE.keys().next().value;
      if (oldest) SPOTLIGHT_THUMB_CACHE.delete(oldest);
    }
  }
  return dataUrl;
}

function hydrateSpotlightThumbsForPanel(pid) {
  if (!pid) return;
  _spotPanelTexVer.set(pid, (_spotPanelTexVer.get(pid) || 0) + 1);
  const imgs = document.querySelectorAll(`img.spot-thumb-img[data-spot-pid="${CSS.escape(pid)}"]`);
  if (!imgs.length) return;
  for (const img of imgs) {
    const rid = img.dataset.spotRoute;
    const route = rid ? state.routeById.get(rid) : null;
    if (!route) continue;
    const nextUrl = getSpotlightThumbUrl(route);
    if (nextUrl && img.src !== nextUrl) img.src = nextUrl;
  }
}

async function applyPanelTextureFromDisk(pid, pmeta, maxAniso) {
  const img = await loadImage('./' + pmeta.texture + '?' + ASSET_VER);
  const { brightCanvas, dimCanvas, width, height } = bakeWallVariants(img);
  const rt = panelRuntime[pid];
  if (!rt) return;
  if (!renderer || !rt.mesh) {
    rt.brightCanvas = brightCanvas;
    rt.dimCanvas = dimCanvas;
    failedTexturePanels.delete(pid);
    hydrateSpotlightThumbsForPanel(pid);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;

  rt.img = null;
  rt.brightCanvas = brightCanvas;
  rt.dimCanvas = dimCanvas;
  rt.canvas = canvas;
  rt.ctx = ctx;
  if (rt.tex) rt.tex.dispose();
  rt.tex = tex;
  rt.mesh.material.dispose();
  rt.mesh.material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
  rt._lastDrawKey = '';
  failedTexturePanels.delete(pid);
  redrawPanelCanvas(pid, { force: true });
  hydrateSpotlightThumbsForPanel(pid);
}

async function applyVolumeTextureFromDisk(vid, vmeta, maxAniso) {
  const img = await loadImage('./' + vmeta.texture + '?' + ASSET_VER);
  const { brightCanvas, dimCanvas, width, height } = bakeWallVariants(img);
  const vrt = volumeRuntime[vid];
  if (!vrt) return;
  if (!renderer || !vrt.mesh) {
    vrt.brightCanvas = brightCanvas;
    vrt.dimCanvas = dimCanvas;
    failedTextureVolumes.delete(vid);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;

  vrt.img = null;
  vrt.brightCanvas = brightCanvas;
  vrt.dimCanvas = dimCanvas;
  vrt.canvas = canvas;
  vrt.ctx = ctx;
  if (vrt.tex) vrt.tex.dispose();
  vrt.tex = tex;
  vrt.mesh.material.dispose();
  vrt.mesh.material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
  vrt._lastDrawKey = '';
  failedTextureVolumes.delete(vid);
  redrawVolumeCanvas(vid, { force: true });
}

async function retryFailedPanelTextures() {
  if (!failedTexturePanels.size && !failedTextureVolumes.size) return;
  const maxAniso = renderer ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 1;
  const pids = [...failedTexturePanels];
  const vids = [...failedTextureVolumes];
  await Promise.all([
    ...pids.map(async (pid) => {
      const rt = panelRuntime[pid];
      if (!rt?.meta) return;
      try {
        await applyPanelTextureFromDisk(pid, rt.meta, maxAniso);
      } catch (_) {}
    }),
    ...vids.map(async (vid) => {
      const vrt = volumeRuntime[vid];
      if (!vrt?.meta) return;
      try {
        await applyVolumeTextureFromDisk(vid, vrt.meta, maxAniso);
      } catch (_) {}
    }),
  ]);
  if (state.viewMode === 'flat') renderFlatStrip();
}

/** Progressive non-blocking wall loader with FrontSide hold textures + BackSide solid matte wall backs + WebGL-free 2D support! */
function loadGymInto3DProgressive(data, priorityWall = 'overview') {
  const geoms = buildAllPanelGeometries(data.panels);
  const maxAniso = renderer ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 1;
  const entries = Object.entries(data.panels).filter(([pid]) => Boolean(geoms[pid]));

  entries.sort(([a], [b]) => {
    const aMatch = priorityWall !== 'overview' && (a === priorityWall || a.startsWith(priorityWall + '_'));
    const bMatch = priorityWall !== 'overview' && (b === priorityWall || b.startsWith(priorityWall + '_'));
    return (bMatch ? 1 : 0) - (aMatch ? 1 : 0);
  });

  for (const [pid, pmeta] of entries) {
    let mesh = null;
    let backMesh = null;
    if (renderer && scene) {
      const frontMat = new THREE.MeshBasicMaterial({ color: 0xB89F82, side: THREE.FrontSide });
      mesh = new THREE.Mesh(geoms[pid], frontMat);
      mesh.userData.panelId = pid;
      scene.add(mesh);

      if (pid !== 'campus') {
        backMesh = new THREE.Mesh(geoms[pid], shellMaterials.panelBackMat);
        backMesh.userData.isBacking = true;
        scene.add(backMesh);
        backingMeshes.push(backMesh);
      }
    }

    panelRuntime[pid] = {
      img: null, brightCanvas: null, dimCanvas: null, canvas: null, ctx: null, tex: null,
      mesh, backMesh, geom: geoms[pid], holds: pmeta.holds || [], meta: pmeta,
    };
  }

  // Register any true 3D protruding volumes attached onto panels (e.g. Wall D pentagonal pyramid)
  const volEntries = Object.entries(data.volumes3d || {});
  volumeHoldIndex.clear();
  for (const [vid, vmeta] of volEntries) {
    const geom = buildVolumeGeometry(vmeta);
    let mesh = null;
    if (renderer && scene) {
      const frontMat = new THREE.MeshBasicMaterial({ color: 0x6F5B48, side: THREE.FrontSide });
      mesh = new THREE.Mesh(geom, frontMat);
      mesh.userData.volumeId = vid;
      mesh.userData.panelId = vmeta.parent_panel;
      scene.add(mesh);
    }
    const vHolds = vmeta.holds || [];
    volumeRuntime[vid] = {
      id: vid,
      parentPanel: vmeta.parent_panel,
      img: null, brightCanvas: null, dimCanvas: null, canvas: null, ctx: null, tex: null,
      mesh, geom, holds: vHolds, meta: vmeta, _lastDrawKey: '',
    };
    for (const vh of vHolds) {
      volumeHoldIndex.set(vh.id, { vid, parentPanel: vmeta.parent_panel, hold: vh });
    }
  }
  _shareOccluderTris = null;

  // If WebGL is unavailable, render the 2D unfolded strip immediately without blocking
  if (!renderer) {
    renderFlatStrip();
  }

  const pill = document.getElementById('stream-pill');
  const statusEl = document.getElementById('stream-status');
  setVisible(pill, Boolean(renderer));
  let loaded = 0;

  return Promise.all([
    ...entries.map(async ([pid, pmeta]) => {
      try {
        await applyPanelTextureFromDisk(pid, pmeta, maxAniso);
      } catch (err) {
        console.warn('Panel texture load warning:', pid, err);
        failedTexturePanels.add(pid);
        // Install neutral matte fallback canvas so hold polygons still draw cleanly while offline (BUG-B3)
        const rt = panelRuntime[pid];
        if (rt && renderer && rt.mesh && !rt.canvas) {
          const { brightCanvas, dimCanvas, width, height } = createFallbackPanelCanvas(pmeta);
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          const tex = new THREE.CanvasTexture(canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          rt.brightCanvas = brightCanvas;
          rt.dimCanvas = dimCanvas;
          rt.canvas = canvas;
          rt.ctx = ctx;
          rt.tex = tex;
          rt.mesh.material.dispose();
          rt.mesh.material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
          redrawPanelCanvas(pid);
        }
      } finally {
        loaded++;
        if (statusEl) statusEl.textContent = t('stream.progress', { loaded, total: entries.length });
        if (loaded >= entries.length) setVisible(pill, false);
      }
    }),
    ...volEntries.map(async ([vid, vmeta]) => {
      try {
        await applyVolumeTextureFromDisk(vid, vmeta, maxAniso);
      } catch (err) {
        console.warn('3D Volume texture load warning:', vid, err);
        failedTextureVolumes.add(vid);
        const vrt = volumeRuntime[vid];
        if (vrt && renderer && vrt.mesh && !vrt.canvas) {
          const { brightCanvas, dimCanvas, width, height } = createFallbackPanelCanvas(vmeta);
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          const tex = new THREE.CanvasTexture(canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          vrt.brightCanvas = brightCanvas;
          vrt.dimCanvas = dimCanvas;
          vrt.canvas = canvas;
          vrt.ctx = ctx;
          vrt.tex = tex;
          vrt.mesh.material.dispose();
          vrt.mesh.material = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
          redrawVolumeCanvas(vid, { force: true });
        }
      }
    }),
  ]);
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
const CLIPPED_POLY_PANEL_IDS = new Set(['wall_A', 'wall_F', 'wall_C_left', 'wall_D_left', 'wall_D_right']);

function createFlatSvgCard(pid, targetHeightPx) {
  const rt = panelRuntime[pid];
  const pmeta = rt.meta;
  const W = pmeta.width;
  const H = pmeta.height;
  const displayW = Math.round((W / H) * targetHeightPx);
  const ns = 'http://www.w3.org/2000/svg';
  const hasPoly = Array.isArray(pmeta.valid_poly_norm) && pmeta.valid_poly_norm.length >= 3;
  const isCheek = CHEEK_PANEL_IDS.has(pid) && hasPoly;
  const isClippedPoly = CLIPPED_POLY_PANEL_IDS.has(pid) && hasPoly;

  const card = document.createElement('div');
  const hasSelectedOnPanel = Object.keys(state.selected).some((hid) => hid.startsWith(pid + '_'));
  card.className = isCheek
    ? `flat-panel-card is-cheek-card${!hasSelectedOnPanel && !state.settingMode ? ' is-dim-cheek' : ''}`
    : (isClippedPoly ? 'flat-panel-card is-clipped-poly' : 'flat-panel-card');
  card.dataset.flatPanelId = pid;
  card.dataset.flatTargetH = String(targetHeightPx);
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'flat-svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.style.width = `${displayW}px`;
  svg.style.height = `${targetHeightPx}px`;

  const selectedIds = Object.keys(state.selected);
  const dimAlpha = getEffectiveWallDimAlpha(selectedIds.length > 0);
  const useSpot = dimAlpha > 0.004;
  const svgSat = (1 - 0.65 * dimAlpha).toFixed(3);
  const svgSlope = (1 - 0.48 * dimAlpha).toFixed(3);
  const maskId = `spot_${pid}`;
  const filtId = `dim_${pid}`;
  const clipId = `clip_${pid}`;

  const clipMarkup = isClippedPoly
    ? `<clipPath id="${clipId}"><polygon points="${pmeta.valid_poly_norm.map(([x, y]) => `${(x * W).toFixed(1)},${(y * H).toFixed(1)}`).join(' ')}"/></clipPath>`
    : '';

  const defs = document.createElementNS(ns, 'defs');
  defs.innerHTML = `
    ${clipMarkup}
    <filter id="${filtId}">
      <feColorMatrix type="saturate" values="${svgSat}"/>
      <feComponentTransfer>
        <feFuncR type="linear" slope="${svgSlope}"/>
        <feFuncG type="linear" slope="${svgSlope}"/>
        <feFuncB type="linear" slope="${svgSlope}"/>
      </feComponentTransfer>
    </filter>
    <mask id="${maskId}">
      <rect x="0" y="0" width="${W}" height="${H}" fill="${useSpot ? 'black' : 'white'}"/>
    </mask>
  `;
  svg.appendChild(defs);
  const maskEl = defs.querySelector(`#${maskId}`);

  const imgGroup = document.createElementNS(ns, 'g');
  if (isClippedPoly) imgGroup.setAttribute('clip-path', `url(#${clipId})`);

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

function refreshSingleFlatPanel(pid) {
  const host = document.getElementById('flat-host');
  if (!host || !pid || !panelRuntime[pid]) return false;
  const oldCard = host.querySelector(`.flat-panel-card[data-flat-panel-id="${pid}"]`);
  if (!oldCard) return false;
  const targetH = Number(oldCard.dataset.flatTargetH) || Math.round(Math.max(340, host.clientHeight - 280) * state.flatZoom);
  const nextCard = createFlatSvgCard(pid, targetH);
  oldCard.replaceWith(nextCard);
  return true;
}

function renderFlatStrip() {
  const host = document.getElementById('flat-host');
  const prevX = host.scrollLeft;
  const prevY = host.scrollTop;
  host.innerHTML = '';
  const baseH = Math.max(340, host.clientHeight - 280);
  const wallH = Math.round(baseH * state.flatZoom);
  document.getElementById('flat-zoom-reset').textContent = `${Math.round(state.flatZoom * 100)}%`;

  const inner = document.createElement('div');
  inner.className = 'flat-strip-inner';
  inner.id = 'flat-strip-inner';

  const columns = [
    ...((panelRuntime.campus?.holds?.length || 0) > 0
      ? [{ id: 'col_campus', label: getWallLabel('campus'), panels: [['campus', wallH]] }]
      : []),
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
    inner.appendChild(colEl);
  }
  host.appendChild(inner);
  host.scrollLeft = prevX;
  host.scrollTop = prevY;
}

function initFlatPinchZoom() {
  const host = document.getElementById('flat-host');
  let startDist = 0, startZoom = 1, pendingZoom = 1, pinching = false;
  let midClientX = 0, midClientY = 0, startScrollL = 0, startScrollT = 0;

  host.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      pinching = true;
      startDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      startZoom = state.flatZoom;
      pendingZoom = startZoom;
      midClientX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
      midClientY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
      startScrollL = host.scrollLeft;
      startScrollT = host.scrollTop;
    }
  }, { passive: true });

  host.addEventListener('touchmove', (e) => {
    if (pinching && e.touches.length === 2 && startDist > 10) {
      e.preventDefault();
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      pendingZoom = Math.max(0.65, Math.min(2.6, startZoom * (d / startDist)));
      const ratio = pendingZoom / startZoom;
      const inner = document.getElementById('flat-strip-inner');
      if (inner) {
        const rect = host.getBoundingClientRect();
        const ox = startScrollL + (midClientX - rect.left);
        const oy = startScrollT + (midClientY - rect.top);
        inner.style.transformOrigin = `${ox.toFixed(1)}px ${oy.toFixed(1)}px`;
        inner.style.transform = `scale(${ratio.toFixed(4)})`;
      }
      document.getElementById('flat-zoom-reset').textContent = `${Math.round(pendingZoom * 100)}%`;
    }
  }, { passive: false });

  const commitPinch = () => {
    if (!pinching) return;
    pinching = false;
    const inner = document.getElementById('flat-strip-inner');
    if (inner) {
      inner.style.transform = '';
      inner.style.transformOrigin = '';
    }
    if (Math.abs(pendingZoom - state.flatZoom) > 0.015) {
      const ratio = pendingZoom / startZoom;
      const rect = host.getBoundingClientRect();
      const focalX = midClientX - rect.left;
      const focalY = midClientY - rect.top;
      state.flatZoom = pendingZoom;
      renderFlatStrip();
      host.scrollLeft = Math.max(0, (startScrollL + focalX) * ratio - focalX);
      host.scrollTop = Math.max(0, (startScrollT + focalY) * ratio - focalY);
    }
  };
  host.addEventListener('touchend', (e) => { if (e.touches.length < 2) commitPinch(); }, { passive: true });
  host.addEventListener('touchcancel', commitPinch, { passive: true });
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
  closePopoverAnimated(document.getElementById('catalog-filter-popover'));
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
  flushDirtyRouteListsIfVisible();
  requestAnimationFrame(() => {
    updateCameraTargetOffset(false);
    updateSpatialPins();
    syncAllLiquidThumbs(true);
  });
}

let pinnedDeepRoute = null;

function clearClimbUrlQuery() {
  try {
    const u = new URL(window.location.href);
    let changed = false;
    if (u.searchParams.has('c')) { u.searchParams.delete('c'); changed = true; }
    if (u.searchParams.has('climb')) { u.searchParams.delete('climb'); changed = true; }
    if (u.searchParams.has('route')) { u.searchParams.delete('route'); changed = true; }
    if (u.hash && u.hash.startsWith('#r=')) { u.hash = ''; changed = true; }
    if (changed) window.history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? `?${u.searchParams.toString()}` : '') + u.hash);
  } catch (_) {}
}

function clearClimberUrlQuery() {
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has('climber')) {
      u.searchParams.delete('climber');
      window.history.replaceState(null, '', u.pathname + (u.searchParams.toString() ? `?${u.searchParams.toString()}` : '') + u.hash);
    }
  } catch (_) {}
}

function enterSpatialMode({ flyToCurrentWall = false, refreshList = false, preserveQuery = false } = {}) {
  cancelRouteReveal();
  cancelSendSharePrompt();
  if (!preserveQuery) {
    pinnedDeepRoute = null;
    clearClimbUrlQuery();
  }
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

function enterBrowseMode({ flyToCurrentWall = true, refreshList = false, preserveQuery = false } = {}) {
  cancelRouteReveal();
  cancelSendSharePrompt();
  if (!preserveQuery) {
    pinnedDeepRoute = null;
    clearClimbUrlQuery();
  }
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
  cancelSendSharePrompt();
  if (state.warmupQueue.length > 0 && !state.warmupQueue.includes(route.id)) {
    exitWarmupLadder();
  }
  liveDragSheetOffsetPx = null;
  state.activeRouteId = route.id;
  state.selected = { ...(route.holds || {}) };

  // Reset mobile Beta drawer & Floating Kyū Tray cleanly via smooth accordion attributes!
  const betaDrawer = document.getElementById('mobile-beta-drawer');
  const betaToggle = document.getElementById('mobile-beta-toggle');
  setOpenAttr(betaDrawer, false);
  if (betaToggle) betaToggle.setAttribute('aria-expanded', 'false');
  setKyuTrayOpen(false, { resetDismissed: true });

  // Suppress ascent liquid flood & tray bounces on programmatic climb entry / stepping!
  const deckAnchor = document.getElementById('mobile-climb-deck-anchor');
  const ascRows = [document.getElementById('mobile-ascent-row'), document.getElementById('desk-ascent-row')];
  deckAnchor?.classList.add('is-no-anim');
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
      deckAnchor?.classList.remove('is-no-anim');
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
      if (renderer) {
        updateCameraTargetOffset(false);
        flyCameraToRoute(route);
      } else if (state.viewMode === 'flat') {
        const targetWall = (route.focus && route.focus !== 'overview')
          ? route.focus
          : detectPrimaryWallFromHolds(route.holds);
        if (targetWall && targetWall !== 'overview') scrollToFlatWall(targetWall);
      }
    });
  }
  // Spark read discipline (SEC-C6): route docs already embed setter & podium snapshots, so tapping a climb triggers 0 profile reads!
}

function setViewMode(mode) {
  if (mode === '3d' && !renderer) {
    showToast(t('toast.webglFallback2d'), 2800);
    mode = 'flat';
  }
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
    requestRender();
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

  let activeDrag = null;
  let dragRafId = 0;

  function detentOffsetPx(detent, sheetH) {
    return detent === 'full' ? 0 : sheetH * 0.26;
  }

  function applyDragFrame(nextOff, sheetH) {
    sheet.style.setProperty('--sheet-y', `${nextOff}px`);
    sheet.style.setProperty('--sheet-cut', `${Math.max(0, Math.min(sheetH * 0.42, nextOff))}px`);
    liveDragSheetOffsetPx = Math.max(0, Math.min(sheetH, nextOff));
    updateCameraTargetOffset(false);
  }

  function startLiveDrag(mode, e, captureTarget, initialOff) {
    const sheetH = sheet.offsetHeight || 600;
    const liveOff = initialOff !== null ? initialOff : getLiveSheetTranslateY(sheet, detentOffsetPx(state.sheetDetent, sheetH));
    activeDrag = {
      mode,
      pointerId: e.pointerId,
      sheetH,
      startX: e.clientX,
      startY: e.clientY,
      startOff: liveOff,
      curOff: liveOff,
      lastY: e.clientY,
      lastT: performance.now(),
      velocity: 0,
      engaged: false,
      captureTarget,
    };
  }

  function updateLiveDrag(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    const dx = e.clientX - activeDrag.startX;
    const dy = e.clientY - activeDrag.startY;

    if (!activeDrag.engaged) {
      if (activeDrag.mode === 'header') {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        if (Math.abs(dx) > Math.abs(dy)) { activeDrag = null; return; }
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

    const sheetH = activeDrag.sheetH;
    const rawOff = activeDrag.startOff + dy;
    const nextOff = rawOff < 0 ? rawOff * 0.22 : Math.min(sheetH * 1.08, rawOff);
    activeDrag.curOff = nextOff;

    if (!dragRafId) {
      dragRafId = requestAnimationFrame(() => {
        dragRafId = 0;
        if (activeDrag && activeDrag.engaged) {
          applyDragFrame(activeDrag.curOff, activeDrag.sheetH);
        }
      });
    }

    const now = performance.now();
    const dt = Math.max(8, now - activeDrag.lastT);
    const instV = (e.clientY - activeDrag.lastY) / dt;
    activeDrag.velocity = activeDrag.velocity * 0.65 + instV * 0.35;
    activeDrag.lastY = e.clientY;
    activeDrag.lastT = now;
  }

  function finishLiveDrag(e) {
    if (!activeDrag || e.pointerId !== activeDrag.pointerId) return;
    if (dragRafId) { cancelAnimationFrame(dragRafId); dragRafId = 0; }
    const drag = activeDrag;
    activeDrag = null;
    try {
      if (drag.captureTarget?.hasPointerCapture?.(e.pointerId)) {
        drag.captureTarget.releasePointerCapture(e.pointerId);
      }
    } catch (_) {}

    if (!drag.engaged) {
      if (drag.mode === 'header' && e.target.closest('#sheet-grab-area')) {
        setSheetDetent(state.sheetDetent === 'browse' ? 'full' : 'browse');
      }
      return;
    }

    applyDragFrame(drag.curOff, drag.sheetH);
    if (drag.captureTarget) drag.captureTarget._suppressClickUntil = performance.now() + 260;

    const sheetH = drag.sheetH;
    const staleMs = performance.now() - drag.lastT;
    const vel = staleMs > 100 ? 0 : drag.velocity;
    const dy = e.clientY - drag.startY;
    const curOff = drag.curOff;
    const projected = curOff + vel * 145;

    liveDragSheetOffsetPx = null;
    sheet.style.removeProperty('--sheet-cut');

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
      if (e.target.closest('#tray-wall-bar, #catalog-active-filters button')) return;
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
    let scrollDragRafId = 0;
    browseScroll.addEventListener('touchstart', (e) => {
      if (isDesktopLayout() || state.appMode !== 'browse' || e.touches.length !== 1) return;
      if (browseScroll.scrollTop > 1) return;
      const sheetH = sheet.offsetHeight || 600;
      scrollTouch = {
        sheetH,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        lastY: e.touches[0].clientY,
        lastT: performance.now(),
        velocity: 0,
        startOff: getLiveSheetTranslateY(sheet, detentOffsetPx(state.sheetDetent, sheetH)),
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
      const sheetH = scrollTouch.sheetH;
      const nextOff = Math.max(0, Math.min(sheetH * 1.08, scrollTouch.startOff + dy));
      scrollTouch.curOff = nextOff;
      if (!scrollDragRafId) {
        scrollDragRafId = requestAnimationFrame(() => {
          scrollDragRafId = 0;
          if (scrollTouch && scrollTouch.active) {
            applyDragFrame(scrollTouch.curOff, scrollTouch.sheetH);
          }
        });
      }

      const now = performance.now();
      const dt = Math.max(8, now - scrollTouch.lastT);
      const instV = (t.clientY - scrollTouch.lastY) / dt;
      scrollTouch.velocity = scrollTouch.velocity * 0.65 + instV * 0.35;
      scrollTouch.lastY = t.clientY;
      scrollTouch.lastT = now;
    }, { passive: false });

    const endScrollDrag = () => {
      if (!scrollTouch) return;
      if (scrollDragRafId) { cancelAnimationFrame(scrollDragRafId); scrollDragRafId = 0; }
      const st = scrollTouch;
      scrollTouch = null;
      if (!st.active) return;
      const sheetH = st.sheetH;
      applyDragFrame(st.curOff, sheetH);
      const vel = (performance.now() - st.lastT) > 100 ? 0 : st.velocity;
      const projected = st.curOff + vel * 145;
      liveDragSheetOffsetPx = null;
    sheet.style.removeProperty('--sheet-cut');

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

  const isAdm = getCurrentIdentity().isAdmin;
  const matchingAll = state.routes.filter((r) => (!r.isHidden || isAdm) && routeMatchesWall(r, state.wallFilter)).length;
  titleEl.textContent = state.wallFilter === 'overview'
    ? t('browse.routeBook')
    : `${t('browse.routeBook')} · ${getWallLabel(state.wallFilter)}`;
  countEl.textContent = String(matchingAll);
}

function setWallFilter(wallKey, { fly = true, instantThumb = false, deferListRender = false } = {}) {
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

  if (deferListRender && state.appMode === 'spatial' && !isDesktopLayout()) {
    dirtyViews.routeLists = true;
  } else {
    renderRouteLists();
  }
  updateSpatialDockMorphLabel();
  if (fly) flyCameraTo(state.wallFilter);
}

/** Enable live thumb-scrubbing across any segmented wall track WITHOUT duplicating listeners on language switch! (FIX-7) */
function attachThumbScrub(trackEl, btnMap, onSelect, { onEnd = null } = {}) {
  if (!trackEl) return;
  trackEl._scrubState = { btnMap, onSelect, onEnd };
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
    let bestKey = null;
    let bestDist = Infinity;
    for (const item of cachedRects) {
      if (clientX >= item.left && clientX <= item.right) return item.key;
      const d = Math.abs(clientX - item.cx);
      if (d < bestDist) { bestDist = d; bestKey = item.key; }
    }
    return bestKey;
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
      return { key, left: r.left, right: r.right, cx: (r.left + r.right) * 0.5 };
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
    const wasScrub = didScrub;
    if (wasScrub) {
      suppressClickUntil = performance.now() + 220;
      try { if (trackEl.hasPointerCapture?.(e.pointerId)) trackEl.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    pointerDown = false;
    didScrub = false;
    downPointerId = null;
    cachedRects = [];
    if (wasScrub) trackEl._scrubState?.onEnd?.();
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

  // 1. Unified Control Island Wall Scrubber (also Desktop's sleek bottom-center 5-layer glass capsule)
  const browseBar = document.getElementById('wall-jump-bar');
  const browseThumb = document.getElementById('browse-wall-thumb');
  browseBar.innerHTML = '';
  browseBar.appendChild(browseThumb);

  for (const [k, lbl] of mainWalls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wall-seg';
    b.dataset.wallKey = k;
    b.innerHTML = k === 'overview'
      ? `<span class="spatial-wall-lbl">${escapeHtml(lbl)}</span>`
      : `<span class="spatial-wall-lbl">${escapeHtml(lbl)}</span><span class="spatial-wall-dot" aria-hidden="true"></span>`;
    b.setAttribute('aria-pressed', String(state.wallFilter === k));
    b.addEventListener('click', () => {
      haptic(8);
      setWallFilter(k, { fly: true });
    });
    browseBar.appendChild(b);
    browseWallBtns[k] = b;
  }
  attachThumbScrub(
    browseBar,
    browseWallBtns,
    (k) => setWallFilter(k, { fly: true, deferListRender: true }),
    { onEnd: () => { if (dirtyViews.routeLists) flushDirtyRouteListsIfVisible(); } }
  );

  // 2. Hairline Wall Micro-Index with Subliminal Completion Dots inside Apple Maps Climbs Hub
  const trayBar = document.getElementById('tray-wall-bar');
  if (trayBar) {
    trayBar.innerHTML = '';
    const railWalls = [
      ['overview', t('browse.allShort')],
      ['wall_A', 'A'], ['wall_B', 'B'], ['wall_C', 'C'],
      ['wall_D', 'D'], ['wall_E', 'E'], ['wall_F', 'F'],
    ];
    for (const [k, lbl] of railWalls) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'maps-wall-btn';
      b.dataset.wallKey = k;
      b.setAttribute('aria-pressed', String(state.wallFilter === k));
      b.setAttribute('aria-label', k === 'overview' ? t('browse.allWalls') : getWallLabel(k));
      b.innerHTML = `<span class="maps-wall-lbl">${escapeHtml(lbl)}</span><span class="maps-wall-dot" aria-hidden="true"></span>`;
      b.addEventListener('click', () => {
        haptic(8);
        setWallFilter(k, { fly: true });
      });
      trayBar.appendChild(b);
      trayWallBtns[k] = b;
    }
    attachThumbScrub(trayBar, trayWallBtns, (k) => setWallFilter(k, { fly: true }));
    updateTrayWallCompletionDots();
  }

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

function isEditingGeometryLocked() {
  if (!state.editingRouteId) return false;
  const r = getRouteById(state.editingRouteId);
  const me = getCurrentIdentity();
  return Boolean(r && r.source === 'cloud' && !me.isAdmin && Number(r.topCount || 0) > 0);
}

function applyHoldTap(hold) {
  if (!hold || !state.settingMode) return;
  if (isEditingGeometryLocked()) {
    showToast(t('save.geometryLockedNote'), 2600);
    return;
  }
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

  const hadHoldsBefore = Object.keys(state.selected).length > 0;
  if (isErase || alreadySame) {
    delete state.selected[hold.id];
  } else {
    state.selected[hold.id] = state.activeTool;
    const roleInfo = HOLD_ROLES[state.activeTool];
    if (roleInfo) fireHoldShockwave(hold.id, roleInfo.color, false);
  }
  const hasHoldsAfter = Object.keys(state.selected).length > 0;
  saveSetterDraftToSession();

  // Single-panel GPU texture update unless 0↔1 hold transition flips wall dimming across all 11 walls!
  const pid = hold.panel || hold.id.replace(/_\d+$/, '');
  if ((hadHoldsBefore !== hasHoldsAfter && state.spotlight) || !pid || !panelRuntime[pid]) {
    redrawAllPanels();
  } else {
    redrawPanelCanvas(pid);
  }
  if (state.viewMode === 'flat') {
    if (hadHoldsBefore !== hasHoldsAfter && state.spotlight) renderFlatStrip();
    else if (!refreshSingleFlatPanel(pid)) renderFlatStrip();
  }
  rebuildSpatialPinElements();
  updateSetterCounts();
}

function renderSetterTools(instantThumb = false) {
  const isStart = ['start', 'start_l', 'start_r', 'start_2'].includes(state.activeTool);
  const isMore = ['zone', 'foot', 'hand', 'erase'].includes(state.activeTool);

  const startBtn = document.getElementById('tool-start');
  startBtn.setAttribute('aria-pressed', String(isStart));
  startBtn.setAttribute('aria-expanded', String(isStart && state.openStartBar && !state.openMoreBar));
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
  setOpenAttr(document.getElementById('setter-start-bar'), isStart && state.openStartBar && !state.openMoreBar);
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
  if (routeToEdit && !canEditRoute(routeToEdit)) {
    showToast(t('toast.permissionDenied'), 2600);
    return;
  }
  cancelRouteReveal();
  cancelSendSharePrompt({ immediate: true });
  dismissHoldLookup();
  state.savedSnapshot = {
    prevMode: state.appMode,
    activeRouteId: state.activeRouteId,
    selected: { ...state.selected },
  };
  state.editingRouteId = routeToEdit ? routeToEdit.id : null;
  state.activeTool = 'start';
  state.startVariant = 'start';
  state.openStartBar = false;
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
  if (isEditingGeometryLocked()) {
    showToast(t('save.geometryLockedNote'), 3200);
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

function syncSetterHeatmapLegend() {
  const legend = document.getElementById('setter-heatmap-legend');
  const show = Boolean(state.settingMode && state.setterHeatmap);
  setVisible(legend, show);
  if (show) {
    setVisible(document.getElementById('setter-hint-pill'), false);
  }
}

function exitSetterMode(restorePrevious = true) {
  state.openStartBar = false;
  state.openMoreBar = false;
  state.setterHeatmap = false;
  setVisible(document.getElementById('setter-hint-pill'), false);
  setVisible(document.getElementById('setter-heatmap-legend'), false);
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
function safeFileSlug(str, fallback = 'b-river') {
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

/** Canonical minimal base URL (strips /index.html, query & hash so QR codes are shortest & skip 301 redirects) */
function getCanonicalShareBaseUrl() {
  const u = new URL(window.location.href);
  u.search = '';
  u.hash = '';
  if (u.pathname.endsWith('/index.html')) {
    u.pathname = u.pathname.slice(0, -'index.html'.length);
  }
  return u;
}

function encodeRouteToUrl(routeObj) {
  const url = getCanonicalShareBaseUrl();
  // Cloud climbs use clean short ?c=<id> links — eliminates duplicate local imports AND Japanese QR overflow! (FIX-1)
  const cloudDocId = (routeObj.source === 'cloud' && isValidDocId(routeObj.id))
    ? routeObj.id
    : (isValidDocId(routeObj.cloudId) ? routeObj.cloudId : '');
  if (cloudDocId) {
    url.search = `?c=${encodeURIComponent(cloudDocId)}`;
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
    const u = getCanonicalShareBaseUrl();
    u.hash = 'r=' + b64;
    return u.toString();
  };
  let out = buildUrl(true);
  if (new TextEncoder().encode(out).length > 440) out = buildUrl(false);
  return out;
}

function resolveDecodedHoldId(pid, num) {
  const padded = `${pid}_${String(num).padStart(3, '0')}`;
  const raw = `${pid}_${num}`;
  const pHolds = state.data?.panels?.[pid]?.holds;
  if (Array.isArray(pHolds)) {
    if (pHolds.some((h) => h.id === padded)) return padded;
    if (pHolds.some((h) => h.id === raw)) return raw;
  }
  return padded;
}

function decodeRouteFromHash() {
  const hash = window.location.hash || '';
  if (!hash.startsWith('#r=')) return null;
  try {
    const rawHash = hash.slice(3);
    if (!rawHash || rawHash.length > 4096) return null;
    let b64 = rawHash.replace(/-/g, '+').replace(/_/g, '/');
    while (b64.length % 4) b64 += '=';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const jsonStr = new TextDecoder().decode(bytes);
    const p = JSON.parse(jsonStr);
    if (!p || typeof p !== 'object' || Array.isArray(p) || !Array.isArray(p.h)) return null;
    const holds = {};
    let holdCount = 0;
    for (const item of p.h) {
      if (holdCount >= 45) break;
      const [pc, idxStr, rc] = String(item).split('.');
      const pid = Object.hasOwn(CODE_TO_PANEL, pc) ? CODE_TO_PANEL[pc] : null;
      const role = Object.hasOwn(CODE_TO_ROLE, rc) ? CODE_TO_ROLE[rc] : 'hold';
      const num = parseInt(idxStr, 10);
      if (pid && Number.isInteger(num) && num >= 0 && num <= 9999) {
        holds[resolveDecodedHoldId(pid, num)] = role;
        holdCount++;
      }
    }
    if (!Object.keys(holds).length) return null;
    const gInfo = getGradeInfo(Number(p.gi ?? 2));
    const detId = 'shared_' + fnv1aHash(jsonStr);
    const safeCid = isValidDocId(p.cid) ? String(p.cid) : null;
    return {
      id: detId,
      cloudId: safeCid,
      name: String(p.n || t('save.defaultClimbName', { grade: gInfo.short })).trim().slice(0, 60),
      gradeIndex: gInfo.idx,
      grade: gInfo.short,
      category: p.c === 'g' ? 'gym' : 'custom',
      tapeColor: sanitizeHexColor(p.tc),
      tapeLabel: String(p.tl || '').trim().slice(0, 24),
      notes: String(p.d || '').slice(0, 300),
      focus: VALID_FOCUS_KEYS.has(p.f) ? p.f : 'wall_D',
      setterName: String(p.s || t('profile.friendFallback')).trim().slice(0, 48),
      setterUid: null,
      holds,
      topCount: 0,
      zoneCount: 0,
      firstAscents: [],
      source: 'local',
      _ephemeralShared: true,
      _localOnly: true,
    };
  } catch (_) {
    return null;
  }
}

function activateShareMode(mode, instant = false) {
  const prev = state.shareMode;
  const normMode = mode === 'qr' ? 'qr' : (mode === 'sticker' ? 'sticker' : 'card');
  state.shareMode = normMode;
  const isQr = normMode === 'qr';
  const isSticker = normMode === 'sticker';
  const isCardPane = !isQr;
  if (isCardPane) {
    if (state.cardSticker !== isSticker) clearPrewarmedStoryCard();
    state.cardSticker = isSticker;
  }
  const isProfileCtx = Boolean(state.shareSessionMode || state.shareProfileMode);
  const cardBtn = document.getElementById('stab-card');
  const stickerBtn = document.getElementById('stab-sticker');
  const qrBtn = document.getElementById('stab-qr');
  cardBtn?.setAttribute('aria-selected', String(normMode === 'card'));
  stickerBtn?.setAttribute('aria-selected', String(isSticker));
  qrBtn?.setAttribute('aria-selected', String(isQr));
  const settingsBtn = document.getElementById('card-settings-btn');
  if (settingsBtn) {
    settingsBtn.hidden = isQr;
  }
  const profileQrBtn = document.getElementById('profile-qr-toggle-btn');
  if (profileQrBtn) {
    profileQrBtn.hidden = !isProfileCtx || !isCloudConfigured();
    profileQrBtn.setAttribute('aria-pressed', String(isQr));
  }
  if (isQr) closeCardSettingsPopover();
  const climbHead = document.getElementById('qr-climb-head');
  if (climbHead) {
    climbHead.hidden = isCardPane || isProfileCtx;
  }
  const qrPane = document.getElementById('spane-qr');
  const cardPane = document.getElementById('spane-card');
  if (qrPane) qrPane.hidden = isCardPane;
  if (cardPane) {
    cardPane.hidden = isQr;
    cardPane.setAttribute('aria-labelledby', isSticker ? 'stab-sticker' : 'stab-card');
  }
  if (!instant && prev !== normMode) {
    const prevWasQr = prev === 'qr';
    if (prevWasQr !== isQr) {
      animatePaneSwap(isCardPane ? cardPane : qrPane, isCardPane ? 'prev' : 'next');
    } else {
      animateShareCanvasSwap(0);
    }
  }
  const activeTabBtn = isQr ? qrBtn : (isSticker ? stickerBtn : cardBtn);
  moveLiquidThumb(
    document.getElementById('share-mode-bar'),
    document.getElementById('share-mode-thumb'),
    activeTabBtn,
    { instant }
  );
  if (isCardPane) {
    syncShareCardControls();
    renderStoryCardCanvas();
  }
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
  if (!mat) return false;
  drawRoundedRectPath(ctx, x, y, size, size, Math.round(size * 0.12));
  ctx.fillStyle = bg;
  ctx.fill();
  const N = mat.length;
  const pad = Math.round(size * 0.10);
  const cell = (size - pad * 2) / N;
  ctx.fillStyle = fg;
  for (let r = 0; r < N; r++) {
    const ry0 = Math.round(y + pad + r * cell);
    const ry1 = Math.round(y + pad + (r + 1) * cell);
    for (let c = 0; c < N; c++) {
      if (mat[r][c] === 1) {
        const rx0 = Math.round(x + pad + c * cell);
        const rx1 = Math.round(x + pad + (c + 1) * cell);
        ctx.fillRect(rx0, ry0, Math.max(1, rx1 - rx0), Math.max(1, ry1 - ry0));
      }
    }
  }
  return true;
}

/** Build real 12-grade pyramid, active days, flash rate & wall stats (including archived climbs!) */
function buildLogbookShareStats({ todayOnly = false } = {}) {
  const me = getCurrentIdentity();
  const lang = getLang();
  const pyramid = new Array(12).fill(0);
  const angleBuckets = { '0°': 0, '20°': 0, '30°': 0, '40°': 0, '57°': 0 };
  const wallCounts = new Map();
  const activeDayKeys = new Set();
  const degMap = { A: '0°', F: '0°', E: '20°', B: '30°', C: '40°', D: '57°' };
  const degNumMap = { A: 0, F: 0, E: 20, B: 30, C: 40, D: 57 };

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayMs = todayStart.getTime();

  let tops = 0;
  let flashes = 0;
  let firstAscents = 0;
  let bestGradeIdx = -1;
  let angleSum = 0;
  let angleCount = 0;

  for (const [rid, entry] of Object.entries(state.ascents || {})) {
    if (!entry || typeof entry !== 'object' || entry.status !== 'top') continue;
    const ts = toEpochMs(entry.toppedAt || entry.updatedAt);
    if (todayOnly && ts < todayMs) continue;

    const r = state.routeById.get(rid) || null;
    tops++;
    if (entry.flash) flashes++;
    if (r && getUserPodiumRank(r, me.uid) === 1) firstAscents++;

    if (ts > 0) {
      const dt = new Date(ts);
      activeDayKeys.add(`${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`);
    }

    const rawGi = r ? r.gradeIndex : entry.gradeIndex;
    const gi = Math.max(0, Math.min(11, Number(rawGi ?? 0) || 0));
    pyramid[gi]++;
    if (gi > bestGradeIdx) bestGradeIdx = gi;

    const wf = String((r ? r.focus : entry.routeFocus) || '');
    const wm = wf.match(/wall_([A-F])/i);
    if (wm) {
      const letter = wm[1].toUpperCase();
      wallCounts.set(letter, (wallCounts.get(letter) || 0) + 1);
      const dk = degMap[letter] || '0°';
      angleBuckets[dk] = (angleBuckets[dk] || 0) + 1;
      angleSum += degNumMap[letter] ?? 0;
      angleCount++;
    }
  }

  let favWall = '';
  let topW = 0;
  for (const [ltr, cnt] of wallCounts.entries()) {
    if (cnt > topW) {
      topW = cnt;
      const deg = degMap[ltr] || '0°';
      favWall = lang === 'ja' ? `${ltr}壁 · ${deg}` : `Wall ${ltr} · ${deg}`;
    }
  }

  const climbsSet = state.routes.filter((r) => isRouteOwnedByMe(r) && !isOfficialSetterRoute(r)).length;
  const gradeSpread = pyramid.filter((n) => n > 0).length;

  return {
    tops,
    flashes,
    flashRate: tops > 0 ? Math.round((flashes / tops) * 100) : null,
    firstAscents,
    activeDays: activeDayKeys.size || (tops > 0 ? 1 : 0),
    wallsHit: wallCounts.size,
    avgAngle: angleCount > 0 ? Math.round(angleSum / angleCount) : 0,
    gradeSpread,
    climbsSet,
    bestGradeIdx,
    favWall,
    pyramid,
    angles: ['0°', '20°', '30°', '40°', '57°'].map((deg) => ({ deg, n: angleBuckets[deg] || 0 })),
  };
}

function resolveRouteAscentBadge(route, me) {
  if (!route) return null;
  const st = getAscentStatus(route.id);
  const flashed = isRouteFlashed(route.id);
  const myRank = st === 'top' ? getUserPodiumRank(route, me.uid) : 0;
  if (myRank === 1) return 'fa';
  if (flashed && st === 'top') return 'flash';
  if (myRank >= 2 && myRank <= 3) return 'podium';
  if (st === 'top') return 'top';
  if (st === 'zone') return 'zone';
  return null;
}

const SHARE_STYLE_ORDER = ['spine', 'editorial', 'swiss'];
const SHARE_TAP_SEEN_KEY = 'briver_share_tap_seen_v1';

// ============================================================================
// SMART MULTI-WALL 3D HERO CAPTURE ENGINE (Zero extra VRAM · Zero flicker!)
// ============================================================================
let _shareOccluderTris = null;
let _shareShotCam = null;
let _shareHeroCache = null;

function clearShareHeroCache() {
  if (_shareHeroCache?.result?.bitmap) {
    _shareHeroCache.result.bitmap.width = 0;
    _shareHeroCache.result.bitmap.height = 0;
  }
  _shareHeroCache = null;
  clearPrewarmedStoryCard();
}

// Native OS Share Sheet file-share detection + instant pre-warmed 1080p PNG cache (0ms iOS gesture activation!)
let _canSharePngFile = null;
function supportsNativeImageFileShare() {
  if (_canSharePngFile !== null) return _canSharePngFile;
  try {
    if (typeof navigator?.share !== 'function' || typeof navigator?.canShare !== 'function' || typeof File !== 'function') {
      _canSharePngFile = false;
      return false;
    }
    const probe = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'b-river.png', { type: 'image/png' });
    _canSharePngFile = Boolean(navigator.canShare({ files: [probe] }));
  } catch (_) {
    _canSharePngFile = false;
  }
  return _canSharePngFile;
}

function isIosDevice() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
}

let _prewarmCardTimer = null;
let _prewarmCardGen = 0;
let _prewarmedCard = null; // { key, blob, file, objectUrl, title }

function getStoryCardRenderKey() {
  const r = state.shareRouteObj || getActiveRoute();
  const me = getCurrentIdentity();
  return [
    state.shareSessionMode ? 'sess' : (r?.id || ''),
    state.shareSessionTodayOnly ? 'today' : 'all',
    state.cardStyle,
    state.cardRatio,
    state.cardSticker ? 'stk' : 'crd',
    state.cardShowQr !== false ? 'qr1' : 'qr0',
    state.cardMode,
    state.cardCameraMode || 'auto',
    state.cardStatStyle || 'auto',
    getLang(),
    me.uid || '',
    me.name || '',
  ].join('|');
}

function clearPrewarmedStoryCard() {
  _prewarmCardGen++;
  if (_prewarmCardTimer) {
    clearTimeout(_prewarmCardTimer);
    _prewarmCardTimer = null;
  }
  if (_prewarmedCard?.objectUrl) {
    try { URL.revokeObjectURL(_prewarmedCard.objectUrl); } catch (_) {}
  }
  _prewarmedCard = null;
  const imgEl = document.getElementById('story-card-img');
  if (imgEl) {
    imgEl.hidden = true;
    imgEl.removeAttribute('src');
  }
}

function buildStoryCardFileMeta({ unique = false } = {}) {
  const slug = state.shareSessionMode
    ? 'logbook'
    : safeFileSlug(state.shareRouteObj?.name || 'climb', 'climb');
  const styleTag = state.cardSticker ? `${state.cardStyle}-sticker` : state.cardStyle;
  const uniq = unique ? `-${Date.now().toString(36).slice(-4)}` : '';
  const filename = `b-river-${slug}-${styleTag}${uniq}.png`;
  const title = state.shareSessionMode ? t('session.todayTitle') : (state.shareRouteObj?.name || 'B-River 3D');
  return { filename, title };
}

function schedulePrewarmStoryCard() {
  const dlg = document.getElementById('qr-modal');
  if (!dlg?.open || state.shareMode === 'qr') return;
  const key = getStoryCardRenderKey();
  if (_prewarmedCard?.key === key && _prewarmedCard.file) return;
  clearPrewarmedStoryCard();
  const gen = _prewarmCardGen;
  _prewarmCardTimer = setTimeout(async () => {
    _prewarmCardTimer = null;
    if (gen !== _prewarmCardGen || !document.getElementById('qr-modal')?.open || state.shareMode === 'qr') return;
    const blob = await exportStoryCardBlob();
    if (!blob || gen !== _prewarmCardGen || !document.getElementById('qr-modal')?.open) return;
    const { filename, title } = buildStoryCardFileMeta({ unique: false });
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
    const objectUrl = URL.createObjectURL(blob);
    _prewarmedCard = { key, blob, file, objectUrl, title };
    const imgEl = document.getElementById('story-card-img');
    if (imgEl) {
      imgEl.alt = title;
      imgEl.src = objectUrl;
      imgEl.hidden = false;
    }
  }, 60);
}

function getShareOccluderTris() {
  if (_shareOccluderTris && _shareOccluderTris.length > 0) return _shareOccluderTris;
  const tris = [];
  for (const [pid, rt] of Object.entries(panelRuntime)) {
    const pos = rt?.geom?.getAttribute('position');
    if (!pos || pos.count < 3) continue;
    const frontSideOnly = pid === 'campus';
    for (let i = 0; i < pos.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(pos, i);
      const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
      const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
      const e1 = new THREE.Vector3().subVectors(b, a);
      const e2 = new THREE.Vector3().subVectors(c, a);
      const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
      tris.push({ pid, a, e1, e2, n, frontSideOnly });
    }
  }
  for (const [vid, vrt] of Object.entries(volumeRuntime)) {
    const pos = vrt?.geom?.getAttribute('position');
    if (!pos || pos.count < 3) continue;
    for (let i = 0; i < pos.count; i += 3) {
      const a = new THREE.Vector3().fromBufferAttribute(pos, i);
      const b = new THREE.Vector3().fromBufferAttribute(pos, i + 1);
      const c = new THREE.Vector3().fromBufferAttribute(pos, i + 2);
      const e1 = new THREE.Vector3().subVectors(b, a);
      const e2 = new THREE.Vector3().subVectors(c, a);
      const n = new THREE.Vector3().crossVectors(e1, e2).normalize();
      tris.push({ pid: vrt.parentPanel || vid, a, e1, e2, n, frontSideOnly: false });
    }
  }
  if (tris.length > 0) _shareOccluderTris = tris;
  return tris;
}

/** Fast Möller–Trumbore ray-triangle segment intersection for <0.3ms gym occlusion check */
function rayHitsTriSegment(orig, dir, maxDist, tri) {
  if (tri.frontSideOnly && dir.dot(tri.n) >= 0) return false;
  const hx = dir.y * tri.e2.z - dir.z * tri.e2.y;
  const hy = dir.z * tri.e2.x - dir.x * tri.e2.z;
  const hz = dir.x * tri.e2.y - dir.y * tri.e2.x;
  const det = tri.e1.x * hx + tri.e1.y * hy + tri.e1.z * hz;
  if (Math.abs(det) < 1e-6) return false;
  const invDet = 1 / det;
  const sx = orig.x - tri.a.x;
  const sy = orig.y - tri.a.y;
  const sz = orig.z - tri.a.z;
  const u = (sx * hx + sy * hy + sz * hz) * invDet;
  if (u < 0 || u > 1) return false;
  const qx = sy * tri.e1.z - sz * tri.e1.y;
  const qy = sz * tri.e1.x - sx * tri.e1.z;
  const qz = sx * tri.e1.y - sy * tri.e1.x;
  const v = (dir.x * qx + dir.y * qy + dir.z * qz) * invDet;
  if (v < 0 || u + v > 1) return false;
  const t = (tri.e2.x * qx + tri.e2.y * qy + tri.e2.z * qz) * invDet;
  return t > 0.08 && t < maxDist - 0.10;
}

function countOccludedShareHolds(camPos, entries, occluders) {
  let occluded = 0;
  const dir = new THREE.Vector3();
  const target = new THREE.Vector3();
  for (const e of entries) {
    target.copy(e.pos3).addScaledVector(e.normal, 0.045);
    dir.subVectors(target, camPos);
    const dist = dir.length();
    if (dist < 0.1) continue;
    dir.divideScalar(dist);
    // Reject hold facing away from camera
    if (-dir.dot(e.normal) <= 0.10) {
      occluded++;
      continue;
    }
    let blocked = false;
    for (let i = 0; i < occluders.length; i++) {
      const tri = occluders[i];
      if (tri.pid === e.pid) continue;
      if (rayHitsTriSegment(camPos, dir, dist, tri)) {
        blocked = true;
        break;
      }
    }
    if (blocked) occluded++;
  }
  return occluded;
}

function vantageToDirVec(azRad, elRad) {
  return new THREE.Vector3(
    Math.sin(azRad) * Math.cos(elRad),
    Math.sin(elRad),
    Math.cos(azRad) * Math.cos(elRad)
  ).normalize();
}

function solveFrustumFitForVantage(entries, azRad, elRad, spec) {
  const { width: W, height: H, insetT, insetB, insetL, insetR, fovDeg, padM, fillH, fillV } = spec;
  const safeW = Math.max(40, W - insetL - insetR);
  const safeH = Math.max(40, H - insetT - insetB);
  const dir = vantageToDirVec(azRad, elRad);
  const rAx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir);
  if (rAx.lengthSq() < 1e-6) rAx.set(1, 0, 0);
  else rAx.normalize();
  const uAx = new THREE.Vector3().crossVectors(dir, rAx).normalize();

  const pts = [];
  for (const e of entries) {
    pts.push(e.pos3.clone().addScaledVector(rAx, padM).addScaledVector(uAx, padM));
    pts.push(e.pos3.clone().addScaledVector(rAx, -padM).addScaledVector(uAx, -padM));
    for (const p3 of e.poly3) pts.push(p3);
  }
  const pivot = new THREE.Vector3();
  for (const p of pts) pivot.add(p);
  pivot.divideScalar(Math.max(1, pts.length));

  const fovRad = THREE.MathUtils.degToRad(fovDeg);
  const tanV = Math.tan(fovRad * 0.5) * (safeH / H) * fillV;
  const tanH = Math.tan(fovRad * 0.5) * (W / H) * (safeW / W) * fillH;

  let dist = 6.0;
  let fillRatio = 0.5;
  for (let outer = 0; outer < 5; outer++) {
    let maxW = -Infinity;
    const rels = pts.map((p) => {
      const d = new THREE.Vector3().subVectors(p, pivot);
      const w = d.dot(dir);
      if (w > maxW) maxW = w;
      return { u: d.dot(rAx), v: d.dot(uAx), w };
    });
    let lo = Math.max(1.35, maxW + 0.55);
    let hi = 24.0;
    const fits = (d0) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const r of rels) {
        const dp = d0 - r.w;
        if (dp <= 0.4) return false;
        const rx = r.u / dp;
        const ry = r.v / dp;
        if (rx < x0) x0 = rx;
        if (rx > x1) x1 = rx;
        if (ry < y0) y0 = ry;
        if (ry > y1) y1 = ry;
      }
      return (x1 - x0) <= 2 * tanH && (y1 - y0) <= 2 * tanV;
    };
    for (let it = 0; it < 20; it++) {
      const mid = (lo + hi) * 0.5;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    dist = hi;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, dSum = 0;
    for (const r of rels) {
      const dp = dist - r.w;
      dSum += dp;
      const rx = r.u / dp;
      const ry = r.v / dp;
      if (rx < x0) x0 = rx;
      if (rx > x1) x1 = rx;
      if (ry < y0) y0 = ry;
      if (ry > y1) y1 = ry;
    }
    const avgD = dSum / Math.max(1, rels.length);
    pivot.addScaledVector(rAx, (x0 + x1) * 0.5 * avgD);
    pivot.addScaledVector(uAx, (y0 + y1) * 0.5 * avgD);
    fillRatio = Math.max((x1 - x0) / Math.max(0.01, 2 * tanH), (y1 - y0) / Math.max(0.01, 2 * tanV));
  }

  const camPos = pivot.clone().addScaledVector(dir, dist);
  // Coupled floor-mat clearance (keep camera above mat!)
  if (camPos.y < 0.90) camPos.y = 0.90;
  return { camPos, pivot, dist, dir, fillRatio };
}

function solveShareHeroCamera(entries, spec) {
  // Hold-weighted 3D surface normal prior
  const avgN = new THREE.Vector3();
  for (const e of entries) {
    const wt = (e.role.startsWith('start') || e.role === 'top') ? 1.3 : 1.0;
    avgN.addScaledVector(e.normal, wt);
  }
  if (avgN.lengthSq() < 1e-6) avgN.set(0, 0, 1);
  else avgN.normalize();

  const az0 = Math.atan2(avgN.x, avgN.z);
  // Spotter low-angle overhang tilt on steep walls so overhanging holds read heroically
  const isOverhang = avgN.y < -0.15;
  const el0Deg = isOverhang ? THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(Math.asin(avgN.y)) * 0.32, -13, -4) : -2.5;
  const el0 = THREE.MathUtils.degToRad(el0Deg);

  const occluders = getShareOccluderTris();
  const dAzList = [0, -14, 14, -26, 26, -38, 38];
  const dElList = [0, -7, 7];

  let best = null;
  let bestScore = -Infinity;

  for (const dAzDeg of dAzList) {
    for (const dElDeg of dElList) {
      const az = az0 + THREE.MathUtils.degToRad(dAzDeg);
      const el = THREE.MathUtils.clamp(el0 + THREE.MathUtils.degToRad(dElDeg), THREE.MathUtils.degToRad(-22), THREE.MathUtils.degToRad(14));
      const solved = solveFrustumFitForVantage(entries, az, el, spec);
      const occ = countOccludedShareHolds(solved.camPos, entries, occluders);

      let meanCos = 0;
      const toCam = new THREE.Vector3();
      for (const e of entries) {
        toCam.subVectors(solved.camPos, e.pos3).normalize();
        meanCos += Math.max(0, toCam.dot(e.normal));
      }
      meanCos /= Math.max(1, entries.length);

      // Gentle room-interior bonus so camera never clips outside left/right/rear walls
      let outOfRoomPen = 0;
      if (solved.camPos.x < 0.30) outOfRoomPen += (0.30 - solved.camPos.x) * 40;
      if (solved.camPos.x > XE1 - 0.30) outOfRoomPen += (solved.camPos.x - (XE1 - 0.30)) * 40;
      if (solved.camPos.z < 0.35) outOfRoomPen += (0.35 - solved.camPos.z) * 45;

      const priorPen = (Math.abs(dAzDeg) * 0.008) + (Math.abs(dElDeg) * 0.010);
      const score = (-occ * 1000) + (meanCos * 24) - (solved.dist * 0.65) - outOfRoomPen - priorPen;

      if (score > bestScore) {
        bestScore = score;
        best = solved;
      }
    }
  }
  return best || solveFrustumFitForVantage(entries, az0, el0, spec);
}

function captureShareCard3DHero(route, spec, { cameraMode = 'auto', fullRes = false } = {}) {
  if (!renderer || !scene || webglContextLost || !route?.holds) return null;

  const holdsSig = Object.entries(route.holds)
    .filter(([, r]) => typeof r === 'string')
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, r]) => `${id}:${r}`)
    .join(',');
  if (!holdsSig) return null;

  const cacheKey = `${route.id || ''}|${spec.width}x${spec.height}|${spec.insetT},${spec.insetB},${spec.insetL},${spec.insetR}|${cameraMode}|${fullRes ? 1 : 0}|${holdsSig}`;
  if (!fullRes && _shareHeroCache && _shareHeroCache.key === cacheKey) {
    return _shareHeroCache.result;
  }

  // Collect all 3D hold centroids, normals & projected polygons across EVERY wall panel
  const entries = [];
  for (const [pid, rt] of Object.entries(panelRuntime)) {
    if (!rt?.geom || !rt.holds?.length) continue;
    for (const h of rt.holds) {
      const role = route.holds[h.id];
      if (!role || typeof role !== 'string' || !h.polygon_norm?.length) continue;
      const sampled = sampleHoldWorldPos(pid, h);
      if (!sampled) continue;
      const poly3 = sampleHoldPolygonWorldPos(pid, h);
      entries.push({ h, pid, role, pos3: sampled.pos, normal: sampled.normal, poly3 });
    }
  }
  if (!entries.length) return null;

  const W = spec.width;
  const H = spec.height;
  const safeW = Math.max(40, W - spec.insetL - spec.insetR);
  const safeH = Math.max(40, H - spec.insetT - spec.insetB);
  const safeCX = spec.insetL + safeW * 0.5;
  const safeCY = spec.insetT + safeH * 0.5;

  if (!_shareShotCam) _shareShotCam = new THREE.PerspectiveCamera(46, W / H, 0.1, 80);
  const cam = _shareShotCam;

  if (cameraMode === 'user' && state.shareFrozenCam) {
    cam.fov = state.shareFrozenCam.fov || 48;
    cam.aspect = W / H;
    cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.position.copy(state.shareFrozenCam.pos);
    cam.lookAt(state.shareFrozenCam.target);
    cam.updateMatrixWorld(true);
  } else {
    const solved = solveShareHeroCamera(entries, spec);
    cam.fov = spec.fovDeg || 46;
    cam.aspect = W / H;
    cam.setViewOffset(W, H, W * 0.5 - safeCX, H * 0.5 - safeCY, W, H);
    cam.updateProjectionMatrix();
    cam.position.copy(solved.camPos);
    cam.lookAt(solved.pivot);
    cam.updateMatrixWorld(true);
  }

  // Save live renderer & scene state, paint clean dimmed walls + bright route holds, render 1 synchronous frame, then restore atomically!
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevDpr = renderer.getPixelRatio();
  const prevClearCol = new THREE.Color();
  renderer.getClearColor(prevClearCol);
  const prevClearAlpha = renderer.getClearAlpha();
  const modifiedPanels = [];
  const modifiedVolumes = [];

  let outCanvas = null;
  try {
    const dimAlpha = spec.dimAlpha ?? 0.42;
    for (const [pid, rt] of Object.entries(panelRuntime)) {
      const baseSrc = rt?.brightCanvas || rt?.img;
      if (!rt?.canvas || !rt.ctx || !baseSrc) continue;
      const pctx = rt.ctx;
      const pw = rt.canvas.width;
      const ph = rt.canvas.height;
      pctx.clearRect(0, 0, pw, ph);
      pctx.drawImage(baseSrc, 0, 0, pw, ph);
      pctx.fillStyle = `rgba(10,12,17,${dimAlpha})`;
      pctx.fillRect(0, 0, pw, ph);

      for (const h of rt.holds || []) {
        if (volumeHoldIndex.has(h.id)) continue;
        const role = route.holds[h.id];
        if (!role || typeof role !== 'string' || !h.polygon_norm?.length) continue;
        pctx.save();
        pctx.beginPath();
        pctx.moveTo(h.polygon_norm[0][0] * pw, h.polygon_norm[0][1] * ph);
        for (let i = 1; i < h.polygon_norm.length; i++) {
          pctx.lineTo(h.polygon_norm[i][0] * pw, h.polygon_norm[i][1] * ph);
        }
        pctx.closePath();
        pctx.clip();
        pctx.drawImage(baseSrc, 0, 0, pw, ph);
        pctx.restore();
      }
      if (rt.tex) rt.tex.needsUpdate = true;
      modifiedPanels.push(pid);
    }

    for (const [vid, vrt] of Object.entries(volumeRuntime)) {
      const baseSrc = vrt?.brightCanvas || vrt?.img;
      if (!vrt?.canvas || !vrt.ctx || !baseSrc) continue;
      const vctx = vrt.ctx;
      const vw = vrt.canvas.width;
      const vh = vrt.canvas.height;
      vctx.clearRect(0, 0, vw, vh);
      vctx.drawImage(baseSrc, 0, 0, vw, vh);
      vctx.fillStyle = `rgba(10,12,17,${dimAlpha})`;
      vctx.fillRect(0, 0, vw, vh);
      for (const h of vrt.holds || []) {
        const role = route.holds[h.id];
        if (!role || typeof role !== 'string' || !h.polygon_norm?.length) continue;
        vctx.save();
        vctx.beginPath();
        vctx.moveTo(h.polygon_norm[0][0] * vw, h.polygon_norm[0][1] * vh);
        for (let i = 1; i < h.polygon_norm.length; i++) {
          vctx.lineTo(h.polygon_norm[i][0] * vw, h.polygon_norm[i][1] * vh);
        }
        vctx.closePath();
        vctx.clip();
        vctx.drawImage(baseSrc, 0, 0, vw, vh);
        vctx.restore();
      }
      if (vrt.tex) vrt.tex.needsUpdate = true;
      modifiedVolumes.push(vid);
    }

    renderer.setPixelRatio(1);
    renderer.setSize(W, H, false);
    renderer.setClearColor(0x0b0e14, 1);
    renderer.render(scene, cam);

    outCanvas = document.createElement('canvas');
    outCanvas.width = W;
    outCanvas.height = H;
    const outCtx = outCanvas.getContext('2d');
    if (outCtx) outCtx.drawImage(renderer.domElement, 0, 0, W, H);
  } catch (err) {
    console.warn('3D Share Hero capture warning:', err);
    outCanvas = null;
  } finally {
    renderer.setPixelRatio(prevDpr);
    renderer.setSize(prevSize.x, prevSize.y, false);
    renderer.setClearColor(prevClearCol, prevClearAlpha);
    for (const pid of modifiedPanels) {
      redrawPanelCanvas(pid, { force: true });
    }
    for (const vid of modifiedVolumes) {
      redrawVolumeCanvas(vid, { force: true });
    }
    if (camera) renderer.render(scene, camera);
  }

  if (!outCanvas) return null;

  const proj = (v3) => {
    const p = v3.clone().project(cam);
    return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H];
  };
  const projected = entries.map((e) => {
    const [px, py] = proj(e.pos3);
    const poly2 = e.poly3.map(proj);
    let maxR = 12 * (fullRes ? 1 : 0.5);
    for (const [qx, qy] of poly2) maxR = Math.max(maxR, Math.hypot(qx - px, qy - py));
    return {
      ...e,
      px,
      py,
      poly2,
      ringR: Math.max(12 * (fullRes ? 1 : 0.5), Math.min(60 * (fullRes ? 1 : 0.5), maxR * 1.12)),
    };
  });

  const sRef = (projected.find((h) => h.role.startsWith('start')) || projected[0])?.pos3;
  const tRef = (projected.find((h) => h.role === 'top') || projected[projected.length - 1])?.pos3;
  const climbAxis = new THREE.Vector3();
  if (sRef && tRef) climbAxis.subVectors(tRef, sRef);
  if (climbAxis.lengthSq() < 1e-4) climbAxis.set(0, 1, 0);
  else climbAxis.normalize();
  const spine = projected
    .filter((h) => h.role !== 'foot')
    .sort((a, b) => a.pos3.dot(climbAxis) - b.pos3.dot(climbAxis));

  const result = { bitmap: outCanvas, holds: projected, spine };
  if (!fullRes) {
    clearShareHeroCache();
    _shareHeroCache = { key: cacheKey, result };
  }
  return result;
}

// ============================================================================
// MINIMALIST INSTAGRAM TAP-TO-SWITCH SHARE STUDIO CONTROLS
// ============================================================================
function hasSeenShareTapHint() {
  try { return localStorage.getItem(SHARE_TAP_SEEN_KEY) === '1'; } catch (_) { return false; }
}

function dismissShareTapHint() {
  try { localStorage.setItem(SHARE_TAP_SEEN_KEY, '1'); } catch (_) {}
  const nudge = document.getElementById('card-tap-nudge');
  if (nudge) nudge.hidden = true;
}

function isCardSettingsOpen() {
  const pop = document.getElementById('card-settings-popover');
  return Boolean(pop && !pop.hidden);
}

function closeCardSettingsPopover() {
  const pop = document.getElementById('card-settings-popover');
  const btn = document.getElementById('card-settings-btn');
  const stage = document.getElementById('story-card-stage');
  const nudge = document.getElementById('card-tap-nudge');
  if (pop) pop.hidden = true;
  if (btn) btn.setAttribute('aria-expanded', 'false');
  if (stage) stage.classList.remove('is-dimmed');
  if (nudge) nudge.hidden = hasSeenShareTapHint();
}

function toggleCardSettingsPopover() {
  const pop = document.getElementById('card-settings-popover');
  const btn = document.getElementById('card-settings-btn');
  const stage = document.getElementById('story-card-stage');
  const nudge = document.getElementById('card-tap-nudge');
  if (!pop) return;
  const nextOpen = pop.hidden;
  pop.hidden = !nextOpen;
  if (btn) btn.setAttribute('aria-expanded', String(nextOpen));
  if (stage) stage.classList.toggle('is-dimmed', nextOpen);
  if (nudge) nudge.hidden = nextOpen || hasSeenShareTapHint();
  if (nextOpen) haptic(6);
}

function animateShareCanvasSwap(dir = 0) {
  if (prefersReducedMotion()) return;
  const frame = document.getElementById('ig-canvas-frame');
  if (!frame || typeof frame.animate !== 'function') return;
  const dx = dir === 0 ? 0 : (dir > 0 ? 16 : -16);
  frame.animate(
    [
      { opacity: 0.76, transform: `translate3d(${dx}px, 0, 0) scale(0.978)` },
      { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
    ],
    { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
  );
}

function selectCardVisualStyle(styleKey, { dir = 0 } = {}) {
  if (!SHARE_STYLE_ORDER.includes(styleKey)) return;
  const prevKey = state.cardStyle || 'spine';
  if (styleKey === prevKey && dir === 0) return;
  const slideDir = dir !== 0 ? dir : (SHARE_STYLE_ORDER.indexOf(styleKey) >= SHARE_STYLE_ORDER.indexOf(prevKey) ? 1 : -1);
  state.cardStyle = styleKey;
  dismissShareTapHint();
  haptic(6);
  syncShareCardControls();
  renderStoryCardCanvas();
  animateShareCanvasSwap(slideDir);
}

function stepCardVisualStyle(delta = 1) {
  const cur = state.cardStyle || 'spine';
  const idx = Math.max(0, SHARE_STYLE_ORDER.indexOf(cur));
  const nextIdx = (idx + delta + SHARE_STYLE_ORDER.length) % SHARE_STYLE_ORDER.length;
  selectCardVisualStyle(SHARE_STYLE_ORDER[nextIdx], { dir: delta >= 0 ? 1 : -1 });
}

function getCardStyleDisplayLabel(styleKey) {
  const keyMap = {
    spine: 'card.styleSpine',
    editorial: 'card.styleEditorial',
    swiss: 'card.styleSwiss',
  };
  const base = t(keyMap[styleKey] || 'card.styleSpine');
  return state.cardSticker ? `${base} · ${t('card.formatSticker')}` : base;
}

function syncShareCardControls() {
  const isSession = Boolean(state.shareSessionMode);
  const route = state.shareRouteObj || getActiveRoute();
  const me = getCurrentIdentity();
  const hasAscent = !isSession && Boolean(resolveRouteAscentBadge(route, me));
  const activeStyle = SHARE_STYLE_ORDER.includes(state.cardStyle) ? state.cardStyle : 'spine';
  state.cardStyle = activeStyle;

  // Quiet style indicator dots + active style whisper
  for (const dot of document.querySelectorAll('#card-style-dots [data-card-style]')) {
    dot.setAttribute('aria-pressed', String(dot.dataset.cardStyle === activeStyle));
  }
  const styleLbl = document.getElementById('card-style-label');
  if (styleLbl) styleLbl.textContent = getCardStyleDisplayLabel(activeStyle);

  // First-time tap prompt (shown once until first tap/swipe/dot)
  const nudge = document.getElementById('card-tap-nudge');
  if (nudge) nudge.hidden = hasSeenShareTapHint() || isCardSettingsOpen();

  // Checkerboard backdrop only when transparent Sticker mode is active
  const frame = document.getElementById('ig-canvas-frame');
  if (frame) frame.classList.toggle('is-alpha-checker', Boolean(state.cardSticker));

  // Settings popover controls
  for (const btn of document.querySelectorAll('[data-card-format]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cardFormat === (state.cardSticker ? 'sticker' : 'card')));
  }
  for (const btn of document.querySelectorAll('[data-card-ratio]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cardRatio === state.cardRatio));
  }
  for (const btn of document.querySelectorAll('[data-card-angle]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cardAngle === (state.cardCameraMode || 'auto')));
  }
  const showAngle = !isSession && !state.cardSticker && Boolean(state.shareFrozenCam) && Boolean(renderer && !webglContextLost);
  const angleRow = document.getElementById('card-set-angle-row');
  const angleSep = document.getElementById('card-set-angle-sep');
  if (angleRow) angleRow.hidden = !showAngle;
  if (angleSep) angleSep.hidden = !showAngle;

  const postRow = document.getElementById('card-set-posttype-row');
  const rangeRow = document.getElementById('card-set-range-row');
  const statStyleRow = document.getElementById('card-set-statstyle-row');
  const ctxSep = document.getElementById('card-set-context-sep');
  const showPostRow = !isSession && hasAscent;
  const showRangeRow = isSession;
  if (postRow) postRow.hidden = !showPostRow;
  if (rangeRow) rangeRow.hidden = !showRangeRow;
  if (statStyleRow) statStyleRow.hidden = !showRangeRow;
  if (ctxSep) ctxSep.hidden = !(showPostRow || showRangeRow);

  for (const btn of document.querySelectorAll('[data-card-mode]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cardMode === state.cardMode));
  }
  for (const btn of document.querySelectorAll('[data-card-range]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cardRange === (state.shareSessionTodayOnly ? 'today' : 'all')));
  }
  for (const btn of document.querySelectorAll('[data-card-statstyle]')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.cardStatstyle === (state.cardStatStyle || 'auto')));
  }

  const qrSwitch = document.getElementById('card-qr-switch');
  if (qrSwitch) qrSwitch.checked = state.cardShowQr !== false;

  // OS-aware action hierarchy:
  // - Android OS Share Sheet has NO built-in "Save to Gallery", so ALWAYS keep 1-tap Save FIRST on the left + Share on the right!
  // - iOS OS Share Sheet HAS Apple's built-in "Save Image" to Photos (while <a download> dumps to Files), so Share is clean primary on iOS!
  const canShareFile = supportsNativeImageFileShare();
  const isIos = isIosDevice();
  const canCopyImg = typeof ClipboardItem === 'function' && Boolean(navigator.clipboard?.write);
  const copyBtn = document.getElementById('story-card-copy-btn');
  const shareBtn = document.getElementById('story-card-share-btn');
  const dlBtn = document.getElementById('story-card-download-btn');

  const setBtnEmphasis = (btn, primary) => {
    if (!btn) return;
    btn.classList.toggle('btn-primary', primary);
    btn.classList.toggle('btn-tonal', !primary);
  };

  if (state.cardSticker) {
    if (dlBtn) dlBtn.textContent = t('card.downloadSticker');
    if (isIos && canShareFile) {
      if (dlBtn) { dlBtn.hidden = true; setBtnEmphasis(dlBtn, false); }
      if (copyBtn) { copyBtn.hidden = !canCopyImg; setBtnEmphasis(copyBtn, canCopyImg); }
      if (shareBtn) { shareBtn.hidden = false; setBtnEmphasis(shareBtn, !canCopyImg); }
    } else if (canShareFile) {
      // Android & desktop with file share: Save Sticker FIRST (left) + Copy Sticker (or Share) so saving for later is always 1 tap!
      if (dlBtn) { dlBtn.hidden = false; setBtnEmphasis(dlBtn, false); }
      if (copyBtn) { copyBtn.hidden = !canCopyImg; setBtnEmphasis(copyBtn, canCopyImg); }
      if (shareBtn) { shareBtn.hidden = canCopyImg; setBtnEmphasis(shareBtn, !canCopyImg); }
    } else {
      if (dlBtn) { dlBtn.hidden = false; setBtnEmphasis(dlBtn, !canCopyImg); }
      if (copyBtn) { copyBtn.hidden = !canCopyImg; setBtnEmphasis(copyBtn, canCopyImg); }
      if (shareBtn) shareBtn.hidden = true;
    }
  } else {
    if (copyBtn) copyBtn.hidden = true;
    if (dlBtn) dlBtn.textContent = t('card.downloadImage');
    if (canShareFile) {
      // iOS: single Share Sheet CTA (includes Save to Photos + IG Stories).
      // Android / Desktop Safari: Save FIRST (1-tap Gallery/device save) + Share (OS Share Sheet for IG Stories/apps).
      if (dlBtn) { dlBtn.hidden = isIos; setBtnEmphasis(dlBtn, false); }
      if (shareBtn) { shareBtn.hidden = false; setBtnEmphasis(shareBtn, true); }
    } else {
      if (dlBtn) { dlBtn.hidden = false; setBtnEmphasis(dlBtn, true); }
      if (shareBtn) shareBtn.hidden = true;
    }
  }
}

/** Client-side 1080p 3-Style Story Card & Transparent Sticker Generator */
function renderStoryCardCanvas(targetCanvas = null, fullRes = false) {
  const canvas = targetCanvas || document.getElementById('story-card-canvas');
  if (!canvas) return null;
  const me = getCurrentIdentity();
  const lang = getLang();

  if (state.shareSessionMode) {
    const sess = buildLogbookShareStats({ todayOnly: Boolean(state.shareSessionTodayOnly) });
    const gymUrl = getCanonicalShareBaseUrl();
    gymUrl.search = me.isVerifiedCloud && me.uid ? `?climber=${encodeURIComponent(me.uid)}` : '';
    const outSess = renderShareCard(canvas, {
      style: state.cardStyle,
      ratio: state.cardRatio,
      sticker: state.cardSticker,
      showQr: state.cardShowQr !== false,
      statStyle: state.cardStatStyle || 'auto',
      fullRes,
      cardMode: 'session',
      todayOnly: Boolean(state.shareSessionTodayOnly),
      lang,
      session: sess,
      climberName: me.name || t('profile.climberFallback'),
      hasCustomName: me.hasCustomName,
      avatarColor: me.avatarColor,
      avatarIcon: me.avatarIcon,
      shareUrl: gymUrl.toString(),
      panelRuntime,
    });
    if (!fullRes && !targetCanvas) schedulePrewarmStoryCard();
    return outSess;
  }

  const route = state.shareRouteObj || getActiveRoute();
  if (!route) return canvas;
  const ascentBadge = resolveRouteAscentBadge(route, me);
  const effectiveMode = state.cardMode === 'ascent' && ascentBadge ? 'ascent' : 'problem';
  const shareUrl = encodeRouteToUrl(route);
  const setterName = isOfficialSetterRoute(route)
    ? (lang === 'ja' ? 'B-River 公式' : 'B-River Official')
    : (route.setterName || t('profile.climberFallback'));

  const ascentStatus = getAscentStatus(route.id);
  const isSetter = Boolean(me.uid && route.setterUid && route.setterUid === me.uid && !isOfficialSetterRoute(route));
  const ascentInfo = {
    status: ascentStatus,
    flash: isRouteFlashed(route.id),
    podiumRank: ascentStatus === 'top' ? getUserPodiumRank(route, me.uid) : 0,
    isSetter,
    isProjecting: Array.isArray(state.projects) && state.projects.includes(route.id),
  };

  let hero3d = null;
  if (!state.cardSticker) {
    const spec = getShareHeroSpec(state.cardStyle, state.cardRatio, { fullRes });
    hero3d = captureShareCard3DHero(route, spec, {
      cameraMode: state.cardCameraMode || 'auto',
      fullRes,
    });
  }

  const out = renderShareCard(canvas, {
    style: state.cardStyle,
    ratio: state.cardRatio,
    sticker: state.cardSticker,
    showQr: state.cardShowQr !== false,
    fullRes,
    cardMode: effectiveMode,
    ascentBadge,
    ascent: ascentInfo,
    route,
    hero3d,
    panelRuntime,
    lang,
    shareUrl,
    climberName: me.name || t('profile.climberFallback'),
    hasCustomName: me.hasCustomName,
    avatarColor: me.avatarColor,
    avatarIcon: me.avatarIcon,
    setterName,
  });

  // Immediately release temporary full-res 3D capture canvas so VRAM stays flat
  if (fullRes && hero3d?.bitmap) {
    hero3d.bitmap.width = 0;
    hero3d.bitmap.height = 0;
  }
  if (!fullRes && !targetCanvas) schedulePrewarmStoryCard();
  return out;
}

async function exportStoryCardBlob() {
  const off = document.createElement('canvas');
  try {
    renderStoryCardCanvas(off, true);
    return await new Promise((resolve) => {
      off.toBlob((b) => {
        off.width = 0;
        off.height = 0;
        resolve(b);
      }, 'image/png');
    });
  } catch (err) {
    off.width = 0;
    off.height = 0;
    console.warn('Story card export error:', err);
    return null;
  }
}

/** Synchronous Promise<Blob> ClipboardItem for rock-solid iOS Safari sticker copy */
function copyStoryCardSticker() {
  const fallbackExport = () => (supportsNativeImageFileShare() ? shareStoryCardImage() : downloadStoryCardPng());
  if (typeof ClipboardItem !== 'function' || !navigator.clipboard?.write) {
    fallbackExport();
    return;
  }
  try {
    const curKey = getStoryCardRenderKey();
    const blobPromise = (_prewarmedCard?.key === curKey && _prewarmedCard.blob)
      ? Promise.resolve(_prewarmedCard.blob)
      : exportStoryCardBlob().then((b) => {
          if (!b) throw new Error('empty_blob');
          return b;
        });
    const item = new ClipboardItem({ 'image/png': blobPromise });
    navigator.clipboard.write([item]).then(() => {
      haptic(10);
      showToast(t('card.copiedStickerToast'), 2400, { allowOverModal: true });
    }).catch(fallbackExport);
  } catch (_) {
    fallbackExport();
  }
}

async function downloadStoryCardPng() {
  const curKey = getStoryCardRenderKey();
  const blob = (_prewarmedCard?.key === curKey && _prewarmedCard.blob)
    ? _prewarmedCard.blob
    : await exportStoryCardBlob();
  if (!blob) {
    showToast(t('toast.storyCardError'), 2600, { allowOverModal: true });
    return;
  }
  const { filename } = buildStoryCardFileMeta({ unique: true });
  triggerBlobDownload(blob, filename);
  showToast(
    state.cardSticker ? t('card.savedStickerToast') : t('card.savedImageToast'),
    1900,
    { allowOverModal: true }
  );
}

function shareStoryCardImage() {
  const curKey = getStoryCardRenderKey();
  // Pure image-only { files: [file] } payload (omitting title/text) ensures Android One UI & iOS
  // surface photo-only targets like Instagram Stories & Gallery instead of messaging contacts!
  if (_prewarmedCard?.key === curKey && _prewarmedCard.file && supportsNativeImageFileShare()) {
    const { file } = _prewarmedCard;
    haptic(8);
    navigator.share({ files: [file] }).catch((err) => {
      if (err?.name === 'AbortError') return;
      downloadStoryCardPng();
    });
    return;
  }

  // Fallback async path if user tapped Share within the first ~60ms before prewarm completed
  (async () => {
    const blob = await exportStoryCardBlob();
    if (!blob) {
      showToast(t('toast.storyCardError'), 2600, { allowOverModal: true });
      return;
    }
    const { filename } = buildStoryCardFileMeta({ unique: false });
    const file = typeof File === 'function' ? new File([blob], filename, { type: 'image/png' }) : null;
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        haptic(8);
        await navigator.share({ files: [file] });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    downloadStoryCardPng();
  })();
}

function openRouteShareModal(route, { postPublish = false, skipOpen = false, initialMode = 'card', returnTo = null } = {}) {
  if (!route) return;
  state.qrPostPublish = postPublish;
  state.shareRouteObj = route;
  state.shareSessionMode = false;
  state.shareSessionTodayOnly = false;
  state.shareProfileMode = false;
  state.qrReturnTo = returnTo;
  if (!skipOpen) {
    state.cardSticker = false;
    state.cardCameraMode = 'auto';
    state.shareFrozenCam = (camera && controls && renderer && !webglContextLost)
      ? { pos: camera.position.clone(), target: controls.target.clone(), fov: camera.fov }
      : null;
    clearShareHeroCache();
    closeCardSettingsPopover();
  }
  // Auto-select Ascent mode if the climber has topped/zoned/FA'd this route
  const me = getCurrentIdentity();
  state.cardMode = resolveRouteAscentBadge(route, me) ? 'ascent' : 'problem';
  const qrBack = document.getElementById('qr-back-btn');
  if (qrBack) qrBack.hidden = !returnTo;

  const gInfo = getGradeInfo(route.gradeIndex);
  const url = encodeRouteToUrl(route);

  document.getElementById('qr-modal-title').textContent = postPublish ? t('qr.titlePublished') : t('qr.titleShare');
  const shareBar = document.getElementById('share-mode-bar');
  if (shareBar) {
    shareBar.hidden = false;
    shareBar.classList.add('is-share-3tab');
    shareBar.classList.remove('is-share-2tab');
  }
  const stabQrEl = document.getElementById('stab-qr');
  if (stabQrEl) stabQrEl.hidden = false;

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
    brandCorner: true,
  });

  const nativeBtn = document.getElementById('native-share-btn');
  nativeBtn.hidden = typeof navigator.share !== 'function';
  document.getElementById('qr-done-btn').hidden = !postPublish;

  syncShareCardControls();
  activateShareMode(initialMode, true);
  const dlg = document.getElementById('qr-modal');
  if (!skipOpen) openModalSafe(dlg);
  requestAnimationFrame(() => activateShareMode(state.shareMode, true));
}

let _ensuredPublicProfileUid = '';
function ensureMyPublicProfileSyncedQuietly(me) {
  if (!me?.isVerifiedCloud || !me.uid || !isCloudReady() || _ensuredPublicProfileUid === me.uid) return;
  _ensuredPublicProfileUid = me.uid;
  const stats = computeMyProfileStats();
  saveUserProfileToCloud({
    displayName: me.name || 'Climber',
    avatarColor: me.avatarColor || '',
    avatarIcon: me.avatarIcon || 'initials',
    useGooglePhoto: Boolean(me.useGooglePhoto),
    privateLogbook: Boolean(me.privateLogbook),
    heightCm: me.heightCm ?? null,
    stats,
  }).catch(() => { _ensuredPublicProfileUid = ''; });
}

/** Populate the shared #spane-qr pane with the signed-in climber's Profile QR (?climber=<uid>) */
function populateProfileQrPane(me) {
  ensureMyPublicProfileSyncedQuietly(me);
  const u = getCanonicalShareBaseUrl();
  u.search = `?climber=${encodeURIComponent(me.uid)}`;
  const url = u.toString();

  document.getElementById('qr-caption').textContent = t('crew.shareProfileSub');
  document.getElementById('share-url-input').value = url;
  const copyBtn = document.querySelector('#spane-qr .copy-btn');
  if (copyBtn) copyBtn.removeAttribute('data-copied');
  document.getElementById('qr-svg-host').innerHTML = generateQrSvg(url, {
    size: 204,
    ariaLabel: t('qr.ariaLabel'),
    fallbackLabel: t('qr.tooLongFallback'),
    brandCorner: true,
  });
  document.getElementById('native-share-btn').hidden = typeof navigator.share !== 'function';
  document.getElementById('qr-done-btn').hidden = true;
}

/** Toggle Profile Story Card <-> Profile QR Code right from the small QR orb beside Settings */
async function toggleProfileQrMode() {
  if (!(state.shareSessionMode || state.shareProfileMode)) return;
  closeCardSettingsPopover();

  if (state.shareMode === 'qr') {
    haptic(6);
    state.shareSessionMode = true;
    state.shareProfileMode = false;
    document.getElementById('qr-modal-title').textContent = state.shareSessionTodayOnly
      ? t('session.todayTitle')
      : t('profile.tabLogbook');
    const shareBar = document.getElementById('share-mode-bar');
    if (shareBar) {
      shareBar.hidden = false;
      shareBar.classList.remove('is-share-3tab');
      shareBar.classList.add('is-share-2tab');
    }
    const stabQrEl = document.getElementById('stab-qr');
    if (stabQrEl) stabQrEl.hidden = true;
    const targetMode = state.cardSticker ? 'sticker' : 'card';
    activateShareMode(targetMode, false);
    requestAnimationFrame(() => activateShareMode(targetMode, true));
    return;
  }

  let me = getCurrentIdentity();
  if (!me.isVerifiedCloud || !me.uid) {
    const signedIn = await promptGoogleAuthForAction('auth.googleRequiredProfileQrDesc');
    if (!signedIn) return;
    me = getCurrentIdentity();
    if (!me.isVerifiedCloud || !me.uid) return;
  }
  haptic(6);
  state.shareProfileMode = true;
  document.getElementById('share-mode-bar').hidden = true;
  populateProfileQrPane(me);
  document.getElementById('qr-modal-title').textContent = t('crew.shareProfileTitle');
  activateShareMode('qr', false);
}

/** Shareable Profile QR (?climber=<uid>) for scanning gym partners on the mats (IDEA-16) */
async function openProfileShareQrModal() {
  let me = getCurrentIdentity();
  if (!me.isVerifiedCloud || !me.uid) {
    const signedIn = await promptGoogleAuthForAction('auth.googleRequiredProfileQrDesc');
    if (!signedIn) return;
    me = getCurrentIdentity();
    if (!me.isVerifiedCloud || !me.uid) return;
  }
  state.qrPostPublish = false;
  state.shareRouteObj = null;
  state.shareSessionMode = true;
  state.shareSessionTodayOnly = false;
  state.shareProfileMode = true;
  state.qrReturnTo = 'profile';
  const qrBack = document.getElementById('qr-back-btn');
  if (qrBack) qrBack.hidden = false;

  document.getElementById('qr-modal-title').textContent = t('crew.shareProfileTitle');
  document.getElementById('qr-climb-head').hidden = true;
  document.getElementById('share-mode-bar').hidden = true;
  populateProfileQrPane(me);

  activateShareMode('qr', true);
  handoffModal(document.getElementById('account-modal'), () => {
    openModalSafe(document.getElementById('qr-modal'));
  });
}

/** Open Today's Session or Full Logbook Share Card directly from Profile */
function openTodaySessionShareCard({ todayOnly = true } = {}) {
  ensureMyPublicProfileSyncedQuietly(getCurrentIdentity());
  state.qrPostPublish = false;
  state.shareRouteObj = null;
  state.shareSessionMode = true;
  state.shareSessionTodayOnly = todayOnly;
  state.shareProfileMode = false;
  state.cardSticker = false;
  state.shareFrozenCam = null;
  clearShareHeroCache();
  closeCardSettingsPopover();
  state.qrReturnTo = 'profile';
  const qrBack = document.getElementById('qr-back-btn');
  if (qrBack) qrBack.hidden = false;
  document.getElementById('qr-modal-title').textContent = todayOnly ? t('session.todayTitle') : t('profile.tabLogbook');
  document.getElementById('qr-climb-head').hidden = true;
  const shareBar = document.getElementById('share-mode-bar');
  if (shareBar) {
    shareBar.hidden = false;
    shareBar.classList.remove('is-share-3tab');
    shareBar.classList.add('is-share-2tab');
  }
  const stabQrEl = document.getElementById('stab-qr');
  if (stabQrEl) stabQrEl.hidden = true;
  activateShareMode('card', true);
  handoffModal(document.getElementById('account-modal'), () => {
    openModalSafe(document.getElementById('qr-modal'));
    requestAnimationFrame(() => activateShareMode(state.shareMode, true));
  });
}

/** Build a crisp labeled printable vector placard SVG wrapping the raw QR code + subtle bottom-right B-River mark */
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
  const cornerLogo = buildSubtleBRiverLogoSvgGroup(600 - 28 - 34, 760 - 28 - 34, 34, { opacity: 0.72 });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 760" width="600" height="760">
  <rect width="600" height="760" rx="36" fill="#FFFFFF"/>
  <rect x="14" y="14" width="572" height="732" rx="28" fill="none" stroke="#DCE3EC" stroke-width="3"/>
  <text x="300" y="78" text-anchor="middle" font-family='${placardFont}' font-size="22" font-weight="700" letter-spacing="3" fill="#0B68CC">B-RIVER 3D · HITA</text>
  <text x="300" y="138" text-anchor="middle" font-family='${placardFont}' font-size="46" font-weight="800" fill="#141922">${escapeHtml(placardTitle)}</text>
  <rect x="92" y="176" width="416" height="416" rx="22" fill="#FFFFFF" stroke="#E4EAF2" stroke-width="2"/>
  <svg x="110" y="194" width="380" height="380" viewBox="${vb}">${qrInner}</svg>
  <text x="300" y="654" text-anchor="middle" font-family='${placardFont}' font-size="22" font-weight="600" fill="#141922">${escapeHtml(t('gymQr.placardLine1'))}</text>
  <text x="300" y="694" text-anchor="middle" font-family='${placardFont}' font-size="17" font-weight="500" fill="#4F5A6B">${escapeHtml(t('gymQr.placardLine2'))}</text>
  ${cornerLogo}
</svg>`;
}

/** Render crisp 2x (1200x1520) printable Wall QR Placard PNG directly on Canvas with subtle bottom-right B-River mark */
async function renderGymPlacardPngBlob(url, wallTitle) {
  const S = 2;
  const W = 600 * S;
  const H = 760 * S;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const rr = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  rr(14 * S, 14 * S, 572 * S, 732 * S, 28 * S);
  ctx.strokeStyle = '#DCE3EC';
  ctx.lineWidth = 3 * S;
  ctx.stroke();

  const font = '-apple-system, BlinkMacSystemFont, "Hiragino Sans", "Yu Gothic", Helvetica, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#0B68CC';
  ctx.font = `700 ${22 * S}px ${font}`;
  ctx.fillText('B-RIVER 3D · HITA', 300 * S, 78 * S);

  const placardTitle = getLang() === 'ja' ? wallTitle : wallTitle.toUpperCase();
  ctx.fillStyle = '#141922';
  ctx.font = `800 ${46 * S}px ${font}`;
  ctx.fillText(placardTitle, 300 * S, 138 * S);

  rr(92 * S, 176 * S, 416 * S, 416 * S, 22 * S);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#E4EAF2';
  ctx.lineWidth = 2 * S;
  ctx.stroke();

  const mat = generateQrMatrix(url);
  if (mat) {
    const N = mat.length;
    const quiet = 4;
    const full = N + quiet * 2;
    const qrBox = 380 * S;
    const cell = Math.max(1, Math.floor(qrBox / full));
    const drawSpan = cell * full;
    const ox = 110 * S + Math.floor((qrBox - drawSpan) / 2) + quiet * cell;
    const oy = 194 * S + Math.floor((qrBox - drawSpan) / 2) + quiet * cell;
    ctx.fillStyle = '#0b0e14';
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (mat[r][c] === 1) ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
      }
    }
  }

  ctx.fillStyle = '#141922';
  ctx.font = `600 ${22 * S}px ${font}`;
  ctx.fillText(t('gymQr.placardLine1'), 300 * S, 654 * S);
  ctx.fillStyle = '#4F5A6B';
  ctx.font = `500 ${17 * S}px ${font}`;
  ctx.fillText(t('gymQr.placardLine2'), 300 * S, 694 * S);

  const logoSize = 34 * S;
  const logoPad = 28 * S;
  drawSubtleBRiverLogoCanvas(ctx, W - logoSize - logoPad, H - logoSize - logoPad, logoSize, { opacity: 0.72 });

  return await new Promise((resolve) => {
    canvas.toBlob((blob) => {
      canvas.width = 0;
      canvas.height = 0;
      resolve(blob);
    }, 'image/png');
  });
}

function renderGymQrModal() {
  const picks = [
    ['all', getWallBarAllLabel(), getWallLabel('overview')],
    ['a', 'A', getWallLabel('wall_A')],
    ['b', 'B', getWallLabel('wall_B')],
    ['c', 'C', getWallLabel('wall_C')],
    ['d', 'D', getWallLabel('wall_D')],
    ['e', 'E', getWallLabel('wall_E')],
    ['f', 'F', getWallLabel('wall_F')],
  ];
  const host = document.getElementById('gym-qr-wall-picks');
  host.innerHTML = '';
  for (const [id, shortLbl, fullLbl] of picks) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'maps-wall-btn';
    b.setAttribute('aria-label', fullLbl);
    b.title = fullLbl;
    b.setAttribute('aria-pressed', String(state.gymQrWall === id));
    b.innerHTML = `<span class="maps-wall-lbl">${escapeHtml(shortLbl)}</span><span class="maps-wall-dot" aria-hidden="true"></span>`;
    b.addEventListener('click', () => {
      state.gymQrWall = id;
      haptic(6);
      renderGymQrModal();
    });
    host.appendChild(b);
  }
  const activeLabel = picks.find(([id]) => id === state.gymQrWall)?.[2] || getWallLabel('overview');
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

function isHumanRoute(r) {
  return Boolean(r && r.source !== 'seed' && !String(r.id || '').startsWith('seed_'));
}

function buildSeedRoutes() {
  // All non-human starter/demo climbs removed — catalog shows real human-set climbs only.
  return [];
}

function loadInitialRoutes() {
  let savedLocal = [];
  try {
    const raw = JSON.parse(localStorage.getItem(ROUTES_KEY) || 'null');
    if (Array.isArray(raw)) {
      savedLocal = raw
        .filter((r) => isHumanRoute(r) && r.source === 'local')
        .map((r) => sanitizeRouteRecord(r, { forceSource: 'local' }))
        .filter(Boolean);
    }
  } catch (_) {}

  // Hydrate offline cached cloud catalog immediately so B1F / subway visits still show all human climbs! (BUG-C5)
  const cachedCloud = getCachedCloudRoutes().filter(isHumanRoute);
  const cachedCloudIds = new Set(cachedCloud.map((cr) => cr.id));

  const byId = new Map();
  for (const r of savedLocal) {
    if (r.cloudId && cachedCloudIds.has(r.cloudId)) continue;
    byId.set(r.id, r);
  }
  for (const cr of cachedCloud) {
    byId.set(cr.id, cr);
  }
  state.routes = sortRoutes([...byId.values()]);
  rebuildRouteIndex();
  rebuildHoldUsageMap();
}

function mergeCloudRoutes(cloudList) {
  const byId = new Map();
  const humanCloud = (Array.isArray(cloudList) ? cloudList : []).filter(isHumanRoute);
  const cloudIds = new Set(humanCloud.map((cr) => cr.id));
  const activeRouteBefore = state.appMode === 'climb' ? getActiveRoute() : null;
  for (const r of state.routes) {
    if (!isHumanRoute(r)) continue;
    // Strip legacy shared_* local duplicates if the live cloud climb is present (FIX-1)
    if (r.source === 'local' && r.cloudId && cloudIds.has(r.cloudId)) continue;
    if (r.source !== 'cloud') byId.set(r.id, r);
  }
  for (const cr of humanCloud) byId.set(cr.id, cr);
  // NEVER drop a freshly deep-linked (?c=) or currently-open climb when merging a stale 60-min cache!
  if (pinnedDeepRoute?.id && !byId.has(pinnedDeepRoute.id) && !pinnedDeepRoute.isHidden) {
    byId.set(pinnedDeepRoute.id, pinnedDeepRoute);
  }
  if (activeRouteBefore?.source === 'cloud' && activeRouteBefore.id && !byId.has(activeRouteBefore.id) && !activeRouteBefore.isHidden) {
    byId.set(activeRouteBefore.id, activeRouteBefore);
  }
  state.routes = sortRoutes([...byId.values()]);
  rebuildRouteIndex();
  rebuildHoldUsageMap();
  renderRouteLists();
  updateSpatialDockMorphLabel();
  if (state.appMode === 'climb') {
    if (!getActiveRoute()) enterBrowseMode({ flyToCurrentWall: false });
    else renderClimbView();
  }
  // If a deep-linked ?climber= modal opened before the catalog finished hydrating, refresh its sets/sends now!
  if (document.getElementById('climber-modal')?.open && state.climberProfileUid) {
    const cachedProf = state.profileCache.get(state.climberProfileUid) || {};
    openClimberModal(state.climberProfileUid, cachedProf, {
      fromRouteId: state.climberReturnToRouteId,
      returnTo: state.climberReturnTo,
    });
  }
}

/** Upsert a single deep-linked cloud route WITHOUT wiping the rest of the cloud catalog! (FIX-1) */
function upsertCloudRoute(liveRoute) {
  if (!liveRoute || !liveRoute.id || !isHumanRoute(liveRoute)) return;
  upsertCachedCloudRoute(liveRoute);
  const idx = state.routes.findIndex((r) => r.id === liveRoute.id);
  if (idx >= 0) state.routes[idx] = liveRoute;
  else state.routes.push(liveRoute);
  state.routes = sortRoutes(state.routes);
  rebuildRouteIndex();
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
  return getRouteById(state.activeRouteId);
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
  if (!route || route.source === 'seed' || route.isOfficial || route.category === 'gym') return false;
  const me = getCurrentIdentity();
  if (route.source === 'local') {
    if (String(route.id).startsWith('shared_')) return false;
    return !route.setterUid || route.setterUid === me.uid;
  }
  return Boolean(me.isVerifiedCloud && route.setterUid && route.setterUid === me.uid);
}

function canEditRoute(route) {
  if (!route || route.source === 'seed') return false;
  const me = getCurrentIdentity();
  if (route.source === 'local') {
    if (String(route.id).startsWith('shared_')) return false;
    if (route.setterUid && route.setterUid !== me.uid && !me.isAdmin) return false;
    return true;
  }
  if (!me.isVerifiedCloud) return false;
  if (me.isAdmin) return true;
  if (me.isBanned || route.isOfficial || route.category === 'gym') return false;
  return Boolean(route.setterUid && route.setterUid === me.uid);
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
  if (!prefersReducedMotion()) {
    const bmId = isDesktopLayout() ? 'desk-bookmark-btn' : 'climb-bookmark-btn';
    const btn = document.getElementById(bmId);
    if (btn) {
      replayAnimClass(btn, exists ? 'is-bm-unsaving' : 'is-bm-saving', 450);
      if (!exists) replayAnimClass(btn, 'is-bm-blooming', 480);
    }
  }
  markRouteListsDirty();
  markAccountStatsDirty();
  if (isCloudReady() && isVerifiedCloudUser() && !getCurrentIdentity().isBanned) {
    saveUserListsToCloud({ projects: state.projects, fallbackName: getCurrentIdentity().name }).catch(() => {});
  }
}

function getFilteredRoutesForTab(category) {
  const isAdm = getCurrentIdentity().isAdmin;
  const gf = state.gradeFilters[category] || 'all';
  const exactG = state.exactGradeFilter[category];
  const unsent = Boolean(state.unsentOnly[category]);
  const faOpen = Boolean(state.faOpenOnly[category]);
  const projOnly = Boolean(state.projectsOnly[category]);
  const q = (state.catalogSearch || '').trim().toLowerCase();
  const tapeCol = category === 'gym' ? (state.tapeColorFilter || '') : '';

  const filtered = state.routes.filter((r) => {
    if (r.isHidden && !isAdm) return false;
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
    if (!v || typeof v !== 'object') continue;
    if (v.status === 'top') {
      topCount++;
      const r = getRouteById(rid);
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
  if (!isVerifiedCloudUser() || !isCloudReady() || me.isBanned) return;
  saveUserProfileToCloud({
    displayName: me.name,
    avatarColor: me.avatarColor,
    avatarIcon: me.avatarIcon,
    useGooglePhoto: me.useGooglePhoto,
    heightCm: me.heightCm,
    privateLogbook: me.privateLogbook,
    stats: computeMyProfileStats(),
  }).catch(() => {});
}

const kyuTrayState = {
  open: false,
  dismissed: false,
  expanded: false,
  timer: null,
};

const pendingAnimAdds = new Map();
let animBatchRaf = 0;

/** Zero-reflow single-rAF batched CSS keyframe replay (eliminates synchronous offsetWidth stalls!) */
function replayAnimClass(el, cls, fallbackMs = 540) {
  if (!el || prefersReducedMotion()) return;
  el.classList.remove(cls);
  if (!pendingAnimAdds.has(el)) pendingAnimAdds.set(el, []);
  pendingAnimAdds.get(el).push({ cls, fallbackMs });
  if (!animBatchRaf) {
    animBatchRaf = requestAnimationFrame(() => {
      animBatchRaf = 0;
      for (const [node, items] of pendingAnimAdds) {
        for (const { cls: c, fallbackMs: ms } of items) {
          node.classList.add(c);
          const cleanup = () => node.classList.remove(c);
          node.addEventListener('animationend', cleanup, { once: true });
          setTimeout(cleanup, ms);
        }
      }
      pendingAnimAdds.clear();
    });
  }
}

function setButtonFloodOrigin(btn, evt) {
  if (!btn || !evt) return;
  const r = btn.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const isKeyboard = evt.detail === 0 || (evt.clientX === 0 && evt.clientY === 0);
  const x = isKeyboard ? r.width / 2 : Math.max(0, Math.min(r.width, evt.clientX - r.left));
  const y = isKeyboard ? r.height / 2 : Math.max(0, Math.min(r.height, evt.clientY - r.top));
  btn.style.setProperty('--tx', `${Math.round(x)}px`);
  btn.style.setProperty('--ty', `${Math.round(y)}px`);
}

function setKyuTrayOpen(open, { trigger = 'auto', resetDismissed = false } = {}) {
  clearTimeout(kyuTrayState.timer);
  const wasOpen = kyuTrayState.open;
  kyuTrayState.open = Boolean(open);
  if (resetDismissed) kyuTrayState.dismissed = false;
  if (open) {
    kyuTrayState.dismissed = false;
    // Mutual exclusion on mobile: collapse Beta Drawer when Kyū Tray opens so they never double-stack
    const betaDrawer = document.getElementById('mobile-beta-drawer');
    const betaBtn = document.getElementById('mobile-beta-toggle');
    if (betaDrawer && betaDrawer.dataset.open === 'true') {
      setOpenAttr(betaDrawer, false);
      if (betaBtn) betaBtn.setAttribute('aria-expanded', 'false');
    }
  } else if (wasOpen && sendSharePromptState.pendingRouteId && sendSharePromptState.pendingRouteId === state.activeRouteId) {
    const pendingRoute = getRouteById(sendSharePromptState.pendingRouteId);
    if (pendingRoute) scheduleSendSharePrompt(pendingRoute, { delayMs: 650 });
  }

  for (const prefix of ['mobile', 'desk']) {
    const stage = document.getElementById(`${prefix}-kyu-tray-stage`);
    const tray = document.getElementById(`${prefix}-kyu-tray`);
    const gradeBtn = document.getElementById(`${prefix}-grade-vote-btn`);
    if (stage) {
      stage.dataset.trigger = trigger;
      stage.dataset.open = String(kyuTrayState.open);
      stage.inert = !kyuTrayState.open;
      if (prefix === 'mobile' && kyuTrayState.open) {
        const anchor = document.getElementById('mobile-climb-deck-anchor');
        if (anchor) {
          requestAnimationFrame(() => {
            const h = stage.offsetHeight || tray?.offsetHeight || 84;
            anchor.style.setProperty('--kyu-tray-h', `${h}px`);
          });
        }
      }
    }
    if (gradeBtn) gradeBtn.setAttribute('aria-expanded', String(kyuTrayState.open));
    if (!kyuTrayState.open && tray) {
      setTimeout(() => {
        if (!kyuTrayState.open) {
          kyuTrayState.expanded = false;
          tray.dataset.expanded = 'false';
          tray.classList.remove('is-confirming');
          document.getElementById(`${prefix}-kyu-more-btn`)?.setAttribute('aria-expanded', 'false');
        }
      }, prefersReducedMotion() ? 0 : 220);
    }
  }
}

function populateKyuTray(route) {
  if (!route) return;
  const asc = state.ascents[route.id] || {};
  const curFelt = typeof asc.feltGrade === 'number' ? asc.feltGrade : null;
  const baseIdx = Math.max(0, Math.min(11, Number(route.gradeIndex || 0)));

  for (const prefix of ['mobile', 'desk']) {
    const tray = document.getElementById(`${prefix}-kyu-tray`);
    if (!tray) continue;
    tray.dataset.expanded = String(kyuTrayState.expanded);
    const moreBtn = document.getElementById(`${prefix}-kyu-more-btn`);
    if (moreBtn) moreBtn.setAttribute('aria-expanded', String(kyuTrayState.expanded));

    let hasAnyFlank = false;
    for (const slot of tray.querySelectorAll('.kyu-slot')) {
      const off = Number(slot.dataset.offset);
      const targetIdx = baseIdx + off;
      const valid = targetIdx >= 0 && targetIdx <= 11;
      slot.dataset.unavailable = String(!valid);
      if (valid && Math.abs(off) === 2) hasAnyFlank = true;
      const chip = slot.querySelector('.kyu-chip');
      if (!chip || !valid) continue;
      const g = getGradeInfo(targetIdx);
      chip.className = `kyu-chip liquid-press ${g.cls}${curFelt === targetIdx ? ' is-chosen' : ''}`;
      chip.dataset.gradeIdx = String(targetIdx);
      chip.setAttribute('aria-pressed', String(curFelt === targetIdx));
      const lbl = chip.querySelector('.kyu-lbl');
      if (lbl) lbl.textContent = g.short;
    }
    if (moreBtn) moreBtn.hidden = !hasAnyFlank;
  }
}

function updateGradeVoteCapsules(route, { landPop = false } = {}) {
  if (!route) return;
  const g = getGradeInfo(route.gradeIndex);
  const isTopped = getAscentStatus(route.id) === 'top';
  const asc = state.ascents[route.id] || {};
  const curFelt = typeof asc.feltGrade === 'number' ? asc.feltGrade : null;
  const votedG = curFelt !== null ? getGradeInfo(curFelt) : null;

  for (const prefix of ['mobile', 'desk']) {
    const btn = document.getElementById(`${prefix}-grade-vote-btn`);
    const baseEl = document.getElementById(`${prefix}-climb-grade`);
    const tagEl = document.getElementById(`${prefix}-grade-vote-tag`);
    if (!btn || !baseEl || !tagEl) continue;

    btn.className = `grade-vote-btn${prefix === 'desk' ? ' is-desk-grade-btn' : ''} liquid-press ${g.cls}`;
    baseEl.innerHTML = formatGradeHtml(g);

    if (!isTopped) {
      tagEl.hidden = true;
      tagEl.className = 'vote-tag';
      tagEl.textContent = '';
      btn.setAttribute('aria-label', g.short);
      btn.setAttribute('aria-expanded', 'false');
    } else if (votedG) {
      tagEl.hidden = false;
      tagEl.className = `vote-tag ${votedG.cls}`;
      tagEl.textContent = curFelt === route.gradeIndex ? '✓' : `▸ ${votedG.short}`;
      tagEl.style.color = curFelt === route.gradeIndex ? '' : 'var(--grade-jewel-ink, var(--grade-ink))';
      btn.setAttribute('aria-label', `${g.short} · ${t('kyuTray.reopenAria')}`);
      btn.setAttribute('aria-expanded', String(kyuTrayState.open));
      if (landPop) replayAnimClass(btn, 'is-landing', 390);
    } else if (kyuTrayState.dismissed && !kyuTrayState.open) {
      tagEl.hidden = false;
      tagEl.className = 'vote-tag';
      tagEl.textContent = t('kyuTray.rateTag');
      tagEl.style.color = 'var(--accent)';
      btn.setAttribute('aria-label', `${g.short} · ${t('kyuTray.reopenAria')}`);
      btn.setAttribute('aria-expanded', 'false');
    } else {
      tagEl.hidden = true;
      tagEl.className = 'vote-tag';
      tagEl.textContent = '';
      btn.setAttribute('aria-label', `${g.short} · ${t('kyuTray.reopenAria')}`);
      btn.setAttribute('aria-expanded', String(kyuTrayState.open));
    }
  }
}

function handleKyuTrayVote(route, kIdx, clickedChipEl) {
  if (!route || getAscentStatus(route.id) !== 'top') return;
  clearTimeout(kyuTrayState.timer);
  haptic(8);

  savePostTopFeedback(route, { feltGrade: kIdx });

  const tray = clickedChipEl?.closest('.kyu-tray');
  if (tray) {
    tray.classList.add('is-confirming');
    for (const c of tray.querySelectorAll('.kyu-chip')) {
      c.classList.toggle('is-chosen', Number(c.dataset.gradeIdx) === kIdx);
    }
  }
  if (clickedChipEl) replayAnimClass(clickedChipEl, 'is-ring-flashing', 340);

  const beatMs = prefersReducedMotion() ? 40 : 290;
  kyuTrayState.timer = setTimeout(() => {
    setKyuTrayOpen(false, { resetDismissed: true });
    updateGradeVoteCapsules(route, { landPop: true });
    if (sendSharePromptState.pendingRouteId === route.id) {
      scheduleSendSharePrompt(route, { delayMs: 650 });
    }
  }, beatMs);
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

/** Retry any offline-queued `_dirty` ascents when browser regains connectivity (A1 + BUG-H7) */
async function retryDirtyAscents() {
  if (!isCloudReady() || !navigator.onLine || !isVerifiedCloudUser()) return;
  const me = getCurrentIdentity();
  if (me.isBanned) return;
  const dirtyIds = Object.keys(state.ascents).filter((rid) => {
    const a = state.ascents[rid];
    return a && a._dirty && (!a._syncedUid || a._syncedUid === me.uid);
  });
  if (!dirtyIds.length) return;
  const authGen = state.authGeneration;
  const session = await ensureCloudAuth();
  if (!session || authGen !== state.authGeneration) return;
  state.authSession = session;
  let anySynced = false;
  for (const rid of dirtyIds) {
    const asc = state.ascents[rid];
    if (!asc) continue;
    let r = getRouteById(rid);
    if (!r) {
      if (asc.status !== 'none' || !isValidDocId(rid)) continue;
      const liveRoute = await fetchCloudRouteById(rid).catch(() => null);
      r = liveRoute || {
        id: rid,
        source: 'cloud',
        name: asc.routeName || '',
        gradeIndex: typeof asc.gradeIndex === 'number' ? asc.gradeIndex : 2,
        grade: asc.grade || getGradeInfo(asc.gradeIndex ?? 2).short,
        category: asc.category === 'gym' ? 'gym' : 'custom',
        focus: asc.routeFocus || 'wall_D',
        setterName: asc.routeSetterName || '',
        tapeColor: asc.tapeColor || '',
        tapeLabel: asc.tapeLabel || '',
        firstAscents: [],
      };
    }
    const opSeq = (state.ascentOpSeq.get(rid) || 0) + 1;
    state.ascentOpSeq.set(rid, opSeq);
    await enqueueAscentOp(rid, async () => {
      if (authGen !== state.authGeneration) return;
      const curMe = getCurrentIdentity();
      if (!curMe.isVerifiedCloud || curMe.isBanned) return;
      const prevHint = asc.status === 'none' ? 'top' : 'none';
      const res = await syncAscentToCloud(r, prevHint, asc.status, {
        climberName: curMe.name,
        avatarColor: curMe.avatarColor,
        avatarIcon: curMe.avatarIcon,
        photo: curMe.photo,
        heightCm: curMe.heightCm,
        flash: Boolean(asc.flash),
        recommend: Boolean(asc.recommend),
        feltGrade: typeof asc.feltGrade === 'number' ? asc.feltGrade : null,
        videoUrl: asc.videoUrl || '',
        betaTip: asc.betaTip || '',
        privateLogbook: curMe.privateLogbook,
        allowFaClaim: asc.status === 'top' && r.source === 'cloud' && !curMe.privateLogbook,
      });
      if (authGen !== state.authGeneration || opSeq !== state.ascentOpSeq.get(rid)) return;
      if (res && state.ascents[rid]) {
        state.ascents[rid]._dirty = false;
        state.ascents[rid]._syncedUid = session.uid;
        if ('sendPublished' in res) state.ascents[rid]._sendPublished = Boolean(res.sendPublished);
        saveLocalAscents();
        if (typeof res.topCount === 'number' && getRouteById(rid)) {
          r.topCount = res.topCount;
          r.zoneCount = res.zoneCount;
          if (res.firstAscents) r.firstAscents = res.firstAscents;
          if (typeof res.recommendCount === 'number') r.recommendCount = res.recommendCount;
          if (typeof res.feltGradeSum === 'number') r.feltGradeSum = res.feltGradeSum;
          if (typeof res.feltGradeCount === 'number') r.feltGradeCount = res.feltGradeCount;
        }
        anySynced = true;
      }
    });
  }
  if (anySynced) syncMyPublicProfileQuietly();
  renderRouteLists();
  if (state.appMode === 'climb') renderClimbView();
  renderAccountModalStats();
}

async function savePostTopFeedback(route, { recommend, feltGrade, videoUrl, betaTip } = {}) {
  if (!route || getAscentStatus(route.id) !== 'top') return false;
  const asc = state.ascents[route.id];
  if (!asc) return false;

  const rawVid = videoUrl === undefined ? (asc.videoUrl || '') : videoUrl;
  const cleanVid = String(rawVid || '').trim();
  if (cleanVid && !isValidBetaVideoUrl(cleanVid)) {
    showToast(t('save.betaUrlInvalid'), 2400);
    return false;
  }
  const rawTip = betaTip === undefined ? (asc.betaTip || '') : betaTip;
  const cleanTip = String(rawTip || '').trim().slice(0, 140);
  const nextRec = recommend === undefined ? Boolean(asc.recommend) : Boolean(recommend);
  const nextFelt = feltGrade === undefined
    ? (typeof asc.feltGrade === 'number' ? asc.feltGrade : null)
    : (typeof feltGrade === 'number' ? feltGrade : null);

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
  markRouteListsDirty();
  showToast(t('feedback.savedToast'), 1800);

  if (isCloudReady() && isVerifiedCloudUser()) {
    const meCheck = getCurrentIdentity();
    if (meCheck.isBanned) {
      showToast(t('auth.bannedNotice'), 2800);
      return true;
    }
    const authGen = state.authGeneration;
    const opSeq = (state.ascentOpSeq.get(route.id) || 0) + 1;
    state.ascentOpSeq.set(route.id, opSeq);
    await enqueueAscentOp(route.id, async () => {
      if (authGen !== state.authGeneration) return;
      const session = await ensureCloudAuth();
      if (!session || authGen !== state.authGeneration) return;
      state.authSession = session;
      const me = getCurrentIdentity();
      const res = await syncAscentToCloud(route, 'top', 'top', {
        climberName: me.name,
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        photo: me.photo,
        heightCm: me.heightCm,
        flash: Boolean(asc.flash),
        recommend: nextRec,
        feltGrade: nextFelt,
        videoUrl: asc.videoUrl,
        betaTip: cleanTip,
        privateLogbook: me.privateLogbook,
        allowFaClaim: false,
      });
      if (authGen !== state.authGeneration || opSeq !== state.ascentOpSeq.get(route.id)) return;
      if (res && state.ascents[route.id]) {
        state.ascents[route.id]._dirty = false;
        state.ascents[route.id]._syncedUid = session.uid;
        if ('sendPublished' in res) state.ascents[route.id]._sendPublished = Boolean(res.sendPublished);
        saveLocalAscents();
        if (typeof res.recommendCount === 'number') route.recommendCount = res.recommendCount;
        if (typeof res.feltGradeSum === 'number') route.feltGradeSum = res.feltGradeSum;
        if (typeof res.feltGradeCount === 'number') route.feltGradeCount = res.feltGradeCount;
        if (res.firstAscents) route.firstAscents = res.firstAscents;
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
  const undoTopSnapshot = (prev === 'top' && next === 'none') ? { ...existingAsc } : null;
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

  // A1: Only verified (non-banned) Google users mutate public leaderboard / podium counts
  const canSyncCloud = isCloudReady() && me.isVerifiedCloud && !me.isBanned;
  const eligibleForFa = route.source === 'cloud' && canSyncCloud && !me.privateLogbook;
  let fas = Array.isArray(route.firstAscents) ? [...route.firstAscents] : [];
  let claimedRank = 0;

  if (canSyncCloud || route.source !== 'cloud') {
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
  }

  saveLocalRoutes();
  renderClimbView();
  markRouteListsDirty();
  markAccountStatsDirty();

  // Variant A2 60fps Post-Top / Zone Choreography (active layout only — 0 forced reflows!)
  const activePrefix = isDesktopLayout() ? 'desk' : 'mobile';
  if (next === 'top') {
    replayAnimClass(document.getElementById(`${activePrefix}-btn-top`), 'is-glow-blooming', 540);
    replayAnimClass(document.getElementById(`${activePrefix}-btn-top`), 'is-ico-popping', 400);
    if (routeHasZoneHold(route)) replayAnimClass(document.getElementById(`${activePrefix}-btn-zone`), 'is-implied-nod', 440);
    const alreadyVoted = typeof state.ascents[route.id]?.feltGrade === 'number';
    if (!alreadyVoted) setKyuTrayOpen(true, { trigger: 'auto', resetDismissed: true });
    updateGradeVoteCapsules(route);
  } else if (next === 'zone') {
    replayAnimClass(document.getElementById(`${activePrefix}-btn-zone`), 'is-glow-blooming', 540);
    replayAnimClass(document.getElementById(`${activePrefix}-btn-zone`), 'is-ico-popping', 400);
    setKyuTrayOpen(false, { resetDismissed: true });
    updateGradeVoteCapsules(route);
  } else {
    setKyuTrayOpen(false, { resetDismissed: true });
    updateGradeVoteCapsules(route);
  }

  if (next === 'top') {
    const isGuestCloud = route.source === 'cloud' && !me.isVerifiedCloud;
    if (isGuestCloud) {
      showToast(t('auth.localSavedSignInHint'), 3800, {
        actionLabel: t('auth.googleSignInNow'),
        onAction: () => triggerGoogleLinkFlow(),
      });
    } else if (me.isBanned) {
      showToast(t('auth.bannedNotice'), 2800);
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
    if (prev !== 'top') {
      scheduleSendSharePrompt(route, { delayMs: isGuestCloud ? 3000 : 2100 });
    }
  } else if (next === 'zone') {
    cancelSendSharePrompt();
    showToast(t('toast.zoned', { name: route.name }), 1500);
  } else {
    cancelSendSharePrompt();
    if (undoTopSnapshot) {
      showToast(t('toast.clearedAscent'), 3400, {
        actionLabel: t('toast.undo'),
        onAction: () => restoreClearedTop(route, undoTopSnapshot),
      });
    } else {
      showToast(t('toast.clearedAscent'), 1400);
    }
  }

  if (canSyncCloud) {
    const authGen = state.authGeneration;
    const opSeq = (state.ascentOpSeq.get(route.id) || 0) + 1;
    state.ascentOpSeq.set(route.id, opSeq);
    await enqueueAscentOp(route.id, async () => {
      if (authGen !== state.authGeneration) return;
      const session = await ensureCloudAuth();
      if (!session || authGen !== state.authGeneration) return;
      state.authSession = session;
      const curMe = getCurrentIdentity();
      if (!curMe.isVerifiedCloud || curMe.isBanned) return;
      const res = await syncAscentToCloud(route, prev, next, {
        climberName: curMe.name,
        avatarColor: curMe.avatarColor,
        avatarIcon: curMe.avatarIcon,
        photo: curMe.photo,
        heightCm: curMe.heightCm,
        flash: nextFlash,
        recommend: state.ascents[route.id]?.recommend,
        feltGrade: state.ascents[route.id]?.feltGrade,
        videoUrl: state.ascents[route.id]?.videoUrl,
        betaTip: state.ascents[route.id]?.betaTip,
        privateLogbook: curMe.privateLogbook,
        allowFaClaim: eligibleForFa,
      });
      if (authGen !== state.authGeneration || opSeq !== state.ascentOpSeq.get(route.id)) return;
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

/** 1-Tap Undo after accidental chalky-hand Un-Top: restores local send, flash, rating & beta cleanly */
async function restoreClearedTop(route, snapshot) {
  if (!route || !snapshot || getAscentStatus(route.id) === 'top') return;
  const me = getCurrentIdentity();
  const prevStatus = getAscentStatus(route.id);
  const nowMs = Date.now();
  haptic(12);
  state.ascents[route.id] = {
    ...snapshot,
    routeId: route.id,
    status: 'top',
    flash: Boolean(snapshot.flash),
    recommend: Boolean(snapshot.recommend),
    feltGrade: typeof snapshot.feltGrade === 'number' ? snapshot.feltGrade : null,
    videoUrl: snapshot.videoUrl || '',
    betaTip: snapshot.betaTip || '',
    zonedAt: toEpochMs(snapshot.zonedAt) || nowMs,
    toppedAt: toEpochMs(snapshot.toppedAt) || nowMs,
    updatedAt: nowMs,
    _dirty: true,
  };
  saveLocalAscents();

  const canSyncCloud = isCloudReady() && me.isVerifiedCloud && !me.isBanned;
  if (canSyncCloud || route.source !== 'cloud') {
    route.topCount = (route.topCount || 0) + 1;
    if (prevStatus === 'none') route.zoneCount = (route.zoneCount || 0) + 1;
    if (snapshot.recommend) route.recommendCount = Number(route.recommendCount || 0) + 1;
    if (typeof snapshot.feltGrade === 'number') {
      route.feltGradeCount = Number(route.feltGradeCount || 0) + 1;
      route.feltGradeSum = Number(route.feltGradeSum || 0) + snapshot.feltGrade;
    }
  }
  saveLocalRoutes();
  renderClimbView();
  markRouteListsDirty();
  markAccountStatsDirty();

  if (canSyncCloud) {
    const authGen = state.authGeneration;
    const opSeq = (state.ascentOpSeq.get(route.id) || 0) + 1;
    state.ascentOpSeq.set(route.id, opSeq);
    await enqueueAscentOp(route.id, async () => {
      if (authGen !== state.authGeneration) return;
      const session = await ensureCloudAuth();
      if (!session || authGen !== state.authGeneration) return;
      state.authSession = session;
      const curMe = getCurrentIdentity();
      if (!curMe.isVerifiedCloud || curMe.isBanned) return;
      const curAsc = state.ascents[route.id];
      if (!curAsc || curAsc.status !== 'top') return;
      const res = await syncAscentToCloud(route, prevStatus, 'top', {
        climberName: curMe.name,
        avatarColor: curMe.avatarColor,
        avatarIcon: curMe.avatarIcon,
        photo: curMe.photo,
        heightCm: curMe.heightCm,
        flash: Boolean(curAsc.flash),
        recommend: Boolean(curAsc.recommend),
        feltGrade: typeof curAsc.feltGrade === 'number' ? curAsc.feltGrade : null,
        videoUrl: curAsc.videoUrl || '',
        betaTip: curAsc.betaTip || '',
        privateLogbook: curMe.privateLogbook,
        allowFaClaim: route.source === 'cloud' && !curMe.privateLogbook,
      });
      if (authGen !== state.authGeneration || opSeq !== state.ascentOpSeq.get(route.id)) return;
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
          renderClimbView();
          renderRouteLists();
          renderAccountModalStats();
        }
        syncMyPublicProfileQuietly();
      }
    });
  }
}

/** Allow climbers to untop / remove archived (deleted or hidden) climbs from their logbook & cloud sync */
async function clearArchivedAscent(routeId, item = null) {
  if (!routeId) return;
  const existingAsc = state.ascents[routeId];
  if (!existingAsc || (existingAsc.status !== 'top' && existingAsc.status !== 'zone')) return;

  const prev = existingAsc.status;
  const wasTop = prev === 'top';
  const climbName = item?.name || existingAsc.routeName || t('ascent.archivedClimb');
  const ok = await confirmAction({
    title: wasTop ? t('confirm.removeArchivedTopTitle') : t('confirm.removeArchivedZoneTitle'),
    desc: wasTop
      ? t('confirm.removeArchivedTopDesc', { name: climbName })
      : t('confirm.removeArchivedZoneDesc', { name: climbName }),
    okLabel: wasTop ? t('confirm.removeTopOk') : t('confirm.removeZoneOk'),
    cancelLabel: wasTop ? t('confirm.keepTop') : t('confirm.keepRecord'),
  });
  if (!ok) return;

  haptic(12);
  const nowMs = Date.now();
  state.ascents[routeId] = {
    ...existingAsc,
    routeId,
    status: 'none',
    flash: false,
    recommend: false,
    feltGrade: null,
    videoUrl: '',
    betaTip: '',
    zonedAt: null,
    toppedAt: null,
    updatedAt: nowMs,
    _dirty: true,
    _syncedUid: existingAsc._syncedUid || '',
    _sendPublished: false,
  };
  saveLocalAscents();
  renderAccountModalStats();
  markRouteListsDirty();
  showToast(t('toast.clearedAscent'), 1800, { allowOverModal: true });

  const me = getCurrentIdentity();
  const canSyncCloud = isCloudReady() && me.isVerifiedCloud && !me.isBanned;
  if (canSyncCloud && isValidDocId(routeId)) {
    const authGen = state.authGeneration;
    const opSeq = (state.ascentOpSeq.get(routeId) || 0) + 1;
    state.ascentOpSeq.set(routeId, opSeq);
    await enqueueAscentOp(routeId, async () => {
      if (authGen !== state.authGeneration) return;
      const session = await ensureCloudAuth();
      if (!session || authGen !== state.authGeneration) return;
      state.authSession = session;
      const curMe = getCurrentIdentity();
      if (!curMe.isVerifiedCloud || curMe.isBanned) return;
      // If archived via admin hide (route doc still exists), fetch live doc so counters & podium stay exact!
      const liveRoute = await fetchCloudRouteById(routeId).catch(() => null);
      const targetRoute = liveRoute || {
        id: routeId,
        source: 'cloud',
        name: existingAsc.routeName || '',
        gradeIndex: typeof existingAsc.gradeIndex === 'number' ? existingAsc.gradeIndex : 2,
        grade: existingAsc.grade || getGradeInfo(existingAsc.gradeIndex ?? 2).short,
        category: existingAsc.category === 'gym' ? 'gym' : 'custom',
        focus: existingAsc.routeFocus || 'wall_D',
        setterName: existingAsc.routeSetterName || '',
        tapeColor: existingAsc.tapeColor || '',
        tapeLabel: existingAsc.tapeLabel || '',
        firstAscents: [],
      };
      const res = await syncAscentToCloud(targetRoute, prev, 'none', {
        climberName: curMe.name,
        avatarColor: curMe.avatarColor,
        avatarIcon: curMe.avatarIcon,
        photo: curMe.photo,
        heightCm: curMe.heightCm,
        flash: false,
        recommend: false,
        feltGrade: null,
        videoUrl: '',
        betaTip: '',
        privateLogbook: curMe.privateLogbook,
        allowFaClaim: false,
      });
      if (authGen !== state.authGeneration || opSeq !== state.ascentOpSeq.get(routeId)) return;
      if (res && state.ascents[routeId]) {
        state.ascents[routeId]._dirty = false;
        state.ascents[routeId]._syncedUid = session.uid;
        state.ascents[routeId]._sendPublished = false;
        saveLocalAscents();
        const localRt = getRouteById(routeId);
        if (localRt && typeof res.topCount === 'number') {
          localRt.topCount = res.topCount;
          localRt.zoneCount = res.zoneCount;
          if (res.firstAscents) localRt.firstAscents = res.firstAscents;
          saveLocalRoutes();
        }
        syncMyPublicProfileQuietly();
      } else if (!res) {
        showToast(t('toast.syncOfflinePending'), 2400, { allowOverModal: true });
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
  if (nextFlash) {
    replayAnimClass(document.getElementById(isDesktopLayout() ? 'desk-flash-btn' : 'mobile-flash-btn'), 'is-flash-popping', 380);
  }
  markRouteListsDirty();
  markAccountStatsDirty();
  const promptEl = document.getElementById('send-share-prompt');
  const promptAlreadyOpenHere = Boolean(promptEl && isPopoverOpen(promptEl) && sendSharePromptState.routeId === route.id);
  if (nextFlash) {
    if (promptAlreadyOpenHere) {
      showSendSharePromptNow(route);
    } else {
      showToast(t('toast.flashOn'), 1500);
      scheduleSendSharePrompt(route, { delayMs: 1600 });
    }
  } else {
    if (promptAlreadyOpenHere) {
      renderSendSharePromptContent(route, resolveSendShareKind(route));
    } else {
      showToast(t('toast.flashOff'), 1500);
    }
  }

  const meCheck = getCurrentIdentity();
  if (isCloudReady() && meCheck.isVerifiedCloud && !meCheck.isBanned) {
    const authGen = state.authGeneration;
    const opSeq = (state.ascentOpSeq.get(route.id) || 0) + 1;
    state.ascentOpSeq.set(route.id, opSeq);
    await enqueueAscentOp(route.id, async () => {
      if (authGen !== state.authGeneration) return;
      const session = await ensureCloudAuth();
      if (!session || authGen !== state.authGeneration) return;
      state.authSession = session;
      const me = getCurrentIdentity();
      const asc = state.ascents[route.id];
      const res = await syncAscentToCloud(route, 'top', 'top', {
        climberName: me.name,
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        photo: me.photo,
        heightCm: me.heightCm,
        flash: nextFlash,
        recommend: asc?.recommend,
        feltGrade: asc?.feltGrade,
        videoUrl: asc?.videoUrl,
        betaTip: asc?.betaTip,
        privateLogbook: me.privateLogbook,
        allowFaClaim: false,
      });
      if (authGen !== state.authGeneration || opSeq !== state.ascentOpSeq.get(route.id)) return;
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
// UI RENDERING: APPLE MAPS LIQUID GLASS ISLAND CATALOG & SOCIAL SHEETS
// ============================================================================
function updateTrayWallCompletionDots() {
  const isAdm = getCurrentIdentity().isAdmin;
  const cat = state.activeTab || 'custom';
  for (const [k, btn] of Object.entries(trayWallBtns)) {
    const pool = state.routes.filter((r) => (!r.isHidden || isAdm) && r.category === cat && routeMatchesWall(r, k));
    const total = pool.length;
    const sent = pool.filter((r) => getAscentStatus(r.id) === 'top').length;
    const done = total > 0 && sent >= total;
    const started = total > 0 && sent > 0 && sent < total;
    if (btn) {
      btn.classList.toggle('is-wall-done', done);
      btn.classList.toggle('is-wall-started', started);
    }
    const sBtn = browseWallBtns[k];
    if (sBtn && k !== 'overview') {
      sBtn.classList.toggle('is-wall-done', done);
      sBtn.classList.toggle('is-wall-started', started);
    }
  }
}

function resetCatalogFiltersFor(category, { clearSearch = false } = {}) {
  state.gradeFilters[category] = 'all';
  state.exactGradeFilter[category] = null;
  state.unsentOnly[category] = false;
  state.faOpenOnly[category] = false;
  state.projectsOnly[category] = false;
  if (category === 'gym') state.tapeColorFilter = '';
  if (clearSearch) {
    state.catalogSearch = '';
    const si = document.getElementById('catalog-search-input');
    if (si) si.value = '';
    const sc = document.getElementById('catalog-search-clear');
    if (sc) sc.hidden = true;
  }
}

function getActiveCatalogFilterCount(category) {
  let n = 0;
  if (state.exactGradeFilter[category] !== null && state.exactGradeFilter[category] !== undefined) n++;
  else if ((state.gradeFilters[category] || 'all') !== 'all') n++;
  if (state.unsentOnly[category]) n++;
  if (state.faOpenOnly[category]) n++;
  if (state.projectsOnly[category]) n++;
  if (category === 'gym' && state.tapeColorFilter) n++;
  if (state.sortBy !== 'grade') n++;
  return n;
}

function renderCatalogFilterPopover() {
  const body = document.getElementById('catalog-filter-body');
  const badge = document.getElementById('catalog-filter-badge');
  const btn = document.getElementById('catalog-filter-btn');
  const resetBtn = document.getElementById('catalog-filter-reset');
  const category = state.activeTab || 'custom';
  const activeCount = getActiveCatalogFilterCount(category);

  if (badge) {
    badge.textContent = String(activeCount);
    badge.hidden = activeCount === 0;
  }
  if (btn) btn.classList.toggle('has-active-filters', activeCount > 0);
  if (resetBtn) resetBtn.hidden = activeCount === 0;
  if (!body) return;

  const activeBand = state.gradeFilters[category] || 'all';
  const exactG = state.exactGradeFilter[category];
  const unsentOn = Boolean(state.unsentOnly[category]);
  const faOn = Boolean(state.faOpenOnly[category]);
  const projOn = Boolean(state.projectsOnly[category]);
  const isV = state.prefs.gradeScale === 'jp_v';

  body.innerHTML = '';

  // 1. Difficulty Tier Row
  const secBand = document.createElement('div');
  secBand.className = 'island-sec';
  secBand.innerHTML = `<span class="island-sec-lbl">${escapeHtml(t('browse.gradeBandLabel'))}</span>`;
  const bandGrid = document.createElement('div');
  bandGrid.className = 'island-band-grid';
  const bands = [
    { id: 'all', label: t('browse.filterAny') },
    { id: 'beg', label: t('browse.bandBeg') },
    { id: 'mid', label: t('browse.bandMid') },
    { id: 'adv', label: t('browse.bandAdv') },
    { id: 'dan', label: t('browse.bandDan') },
  ];
  for (const f of bands) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'island-chip';
    b.textContent = f.label;
    b.setAttribute('aria-pressed', String(exactG === null && activeBand === f.id));
    b.addEventListener('click', () => {
      haptic(6);
      state.exactGradeFilter[category] = null;
      state.gradeFilters[category] = f.id;
      renderRouteLists();
    });
    bandGrid.appendChild(b);
  }
  secBand.appendChild(bandGrid);
  body.appendChild(secBand);

  // 2. Individual-Color Exact Kyū / Dan Grid (All 12 unique Kyu/Dan colors!)
  const secKyu = document.createElement('div');
  secKyu.className = 'island-sec';
  secKyu.innerHTML = `<span class="island-sec-lbl">${escapeHtml(t('browse.exactGradeLabel'))}</span>`;
  const kyuGrid = document.createElement('div');
  kyuGrid.className = 'island-kyu-grid';
  for (const g of GRADES) {
    const gb = document.createElement('button');
    gb.type = 'button';
    gb.className = `island-kyu-btn ${g.cls}`;
    gb.textContent = g.short;
    gb.title = isV ? `${g.short} (${g.vScale})` : g.label;
    gb.setAttribute('aria-pressed', String(exactG === g.idx));
    gb.addEventListener('click', () => {
      haptic(6);
      state.exactGradeFilter[category] = (state.exactGradeFilter[category] === g.idx) ? null : g.idx;
      if (state.exactGradeFilter[category] !== null) state.gradeFilters[category] = 'all';
      renderRouteLists();
    });
    kyuGrid.appendChild(gb);
  }
  secKyu.appendChild(kyuGrid);
  body.appendChild(secKyu);

  // 3. Official Physical Tape Color Filter (shown only when 2+ distinct tape colors exist so Custom & Official share identical menus!)
  const distinctTapes = category === 'gym'
    ? new Set(state.routes.filter((r) => r.category === 'gym' && r.tapeColor).map((r) => r.tapeColor.toLowerCase()))
    : new Set();
  if (category === 'gym' && (distinctTapes.size >= 2 || state.tapeColorFilter)) {
    const secTape = document.createElement('div');
    secTape.className = 'island-sec';
    secTape.innerHTML = `<span class="island-sec-lbl">${escapeHtml(t('browse.tapeColorLabel'))}</span>`;
    const tapeRow = document.createElement('div');
    tapeRow.className = 'island-tape-row';
    const curTape = (state.tapeColorFilter || '').toLowerCase();
    for (const tc of TAPE_COLORS) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'island-tape-dot';
      tb.style.background = tc.hex;
      tb.title = getTapeColorName(tc.id);
      tb.setAttribute('aria-label', getTapeColorName(tc.id));
      tb.setAttribute('aria-pressed', String(curTape === tc.hex.toLowerCase()));
      tb.addEventListener('click', () => {
        haptic(6);
        state.tapeColorFilter = (curTape === tc.hex.toLowerCase()) ? '' : tc.hex;
        renderRouteLists();
      });
      tapeRow.appendChild(tb);
    }
    secTape.appendChild(tapeRow);
    body.appendChild(secTape);
  }

  // 4. Quick Intent Toggles (Unsent, ★ FA Open, Projects)
  const secIntent = document.createElement('div');
  secIntent.className = 'island-sec';
  secIntent.innerHTML = `<span class="island-sec-lbl">${escapeHtml(t('browse.quickFilterLabel'))}</span>`;
  const intentRow = document.createElement('div');
  intentRow.className = 'island-intent-row';

  const uBtn = document.createElement('button');
  uBtn.type = 'button';
  uBtn.className = 'island-chip';
  uBtn.textContent = t('browse.filterUnsent');
  uBtn.setAttribute('aria-pressed', String(unsentOn));
  uBtn.addEventListener('click', () => { haptic(6); state.unsentOnly[category] = !state.unsentOnly[category]; renderRouteLists(); });
  intentRow.appendChild(uBtn);

  const faBtn = document.createElement('button');
  faBtn.type = 'button';
  faBtn.className = 'island-chip is-fa-intent';
  faBtn.innerHTML = `${uiIcon('star', 11)}<span>${escapeHtml(t('browse.filterFaOpen'))}</span>`;
  faBtn.setAttribute('aria-pressed', String(faOn));
  faBtn.addEventListener('click', () => { haptic(6); state.faOpenOnly[category] = !state.faOpenOnly[category]; renderRouteLists(); });
  intentRow.appendChild(faBtn);

  if (state.projects.length > 0 || projOn) {
    const pBtn = document.createElement('button');
    pBtn.type = 'button';
    pBtn.className = 'island-chip';
    pBtn.innerHTML = `${uiIcon('bookmark', 10)}<span>${escapeHtml(t('browse.filterProjects'))}</span>`;
    pBtn.setAttribute('aria-pressed', String(projOn));
    pBtn.addEventListener('click', () => { haptic(6); state.projectsOnly[category] = !state.projectsOnly[category]; renderRouteLists(); });
    intentRow.appendChild(pBtn);
  }
  secIntent.appendChild(intentRow);
  body.appendChild(secIntent);

  // 5. Sort Segmented Row
  const secSort = document.createElement('div');
  secSort.className = 'island-sec';
  secSort.innerHTML = `<span class="island-sec-lbl">${escapeHtml(t('browse.sortLabel'))}</span>`;
  const sortGrid = document.createElement('div');
  sortGrid.className = 'island-sort-grid';
  const sorts = [
    { id: 'grade',   label: t('browse.sort.grade') },
    { id: 'newest',  label: t('browse.sort.newest') },
    { id: 'popular', label: t('browse.sort.popular') },
    { id: 'rated',   label: t('browse.sort.rated') },
  ];
  for (const sf of sorts) {
    const sb = document.createElement('button');
    sb.type = 'button';
    sb.className = 'island-chip';
    sb.textContent = sf.label;
    sb.setAttribute('aria-pressed', String(state.sortBy === sf.id));
    sb.addEventListener('click', () => {
      haptic(6);
      state.sortBy = sf.id;
      renderRouteLists();
    });
    sortGrid.appendChild(sb);
  }
  secSort.appendChild(sortGrid);
  body.appendChild(secSort);
}

function renderActiveFilterStrip() {
  const host = document.getElementById('catalog-active-filters');
  if (!host) return;
  const cat = state.activeTab || 'custom';
  const tags = [];
  const exactG = state.exactGradeFilter[cat];
  const band = state.gradeFilters[cat] || 'all';
  if (exactG !== null && exactG !== undefined) {
    tags.push(formatGradeText(getGradeInfo(exactG)));
  } else if (band !== 'all') {
    const bMap = {
      beg: t('browse.bandBeg'),
      mid: t('browse.bandMid'),
      adv: t('browse.bandAdv'),
      dan: t('browse.bandDan'),
    };
    if (bMap[band]) tags.push(bMap[band]);
  }
  if (cat === 'gym' && state.tapeColorFilter) {
    const tc = TAPE_COLORS.find((x) => x.hex.toLowerCase() === state.tapeColorFilter.toLowerCase());
    if (tc) tags.push(getTapeColorName(tc.id));
  }
  if (state.unsentOnly[cat]) tags.push(t('browse.filterUnsent'));
  if (state.faOpenOnly[cat]) tags.push(t('browse.filterFaOpen'));
  if (state.projectsOnly[cat]) tags.push(t('browse.filterProjects'));
  if (state.sortBy !== 'grade') {
    const sortNames = { newest: t('browse.sort.newest'), popular: t('browse.sort.popular'), rated: t('browse.sort.rated') };
    if (sortNames[state.sortBy]) tags.push(sortNames[state.sortBy]);
  }

  if (!tags.length) {
    host.hidden = true;
    host.innerHTML = '';
    return;
  }

  host.hidden = false;
  host.innerHTML = `
    <div class="maps-active-tags">${tags.map((lbl) => `<span class="maps-active-pill">${escapeHtml(lbl)}</span>`).join('')}</div>
    <button type="button" class="quiet-link-btn is-xs-link" id="maps-active-clear-btn">${escapeHtml(t('browse.clearAllShort'))}</button>
  `;
  host.querySelector('#maps-active-clear-btn')?.addEventListener('click', () => {
    haptic(6);
    resetCatalogFiltersFor(cat, { clearSearch: false });
    state.sortBy = 'grade';
    renderRouteLists();
  });
}

function updateBrowseHeaderSummary() {
  const titleTxtEl = document.querySelector('#browse-location-title .rb-title-text');
  const metaEl = document.getElementById('browse-location-meta');
  const ringEl = document.getElementById('rb-progress-ring');
  const bmBtn = document.getElementById('browse-bookmarks-btn');
  const cat = state.activeTab || 'custom';
  const isAdm = getCurrentIdentity().isAdmin;
  const scoped = state.routes.filter((r) => (!r.isHidden || isAdm) && r.category === cat && routeMatchesWall(r, state.wallFilter));
  const sent = scoped.filter((r) => getAscentStatus(r.id) === 'top').length;
  const pct = scoped.length ? Math.round((sent / scoped.length) * 100) : 0;

  // Option A Apple Sheet Title: Always unmistakably "Route Book" / "課題帳"
  if (titleTxtEl) {
    titleTxtEl.textContent = t('browse.routeBook');
  }
  if (metaEl) {
    metaEl.textContent = `${sent}/${scoped.length}`;
  }
  if (ringEl) {
    ringEl.style.setProperty('--pct', `${pct}%`);
  }
  if (bmBtn) {
    const isBmActive = Boolean(state.projectsOnly[cat]);
    bmBtn.setAttribute('aria-pressed', String(isBmActive));
  }
  updateTrayWallCompletionDots();
  renderCatalogFilterPopover();
  renderActiveFilterStrip();
}

function buildMapsRouteRow(r, me) {
  const g = getGradeInfo(r.gradeIndex);
  const st = getAscentStatus(r.id);
  const flashed = isRouteFlashed(r.id);
  const isSent = st === 'top';
  const wallTxt = getWallLabel(r.focus);
  const isFaOpen = r.source === 'cloud' && Number(r.topCount || 0) === 0;
  // Strictly Baseline 2-line metadata — NEVER leak hold counts when topCount === 0!
  const sendsHtml = escapeHtml(formatTopCount(Number(r.topCount || 0), { lower: true }));

  const cleanTapeHex = sanitizeHexColor(r.tapeColor);
  const tapeDot = r.category === 'gym' && cleanTapeHex
    ? `<span class="tape-dot" style="background:${cleanTapeHex}" aria-hidden="true"></span>`
    : '';

  const myPodium = isSent ? getUserPodiumRank(r, me.uid) : 0;
  const isBm = isRouteBookmarked(r.id);
  let statusHtml = '';
  if (isBm) {
    statusHtml += `<span class="maps-micro-status is-bm" title="${escapeHtml(t('browse.filterProjects'))}">${uiIcon('bookmark', 11)}</span>`;
  }
  if (isSent) {
    if (myPodium >= 1 && myPodium <= 3) {
      const mLabel = formatPodiumLabel(myPodium, { short: true });
      const medalLead = myPodium === 1 ? uiIcon('star', 10) : '';
      const flashTrail = flashed ? uiIcon('bolt', 10) : '';
      statusHtml += `<span class="maps-micro-status is-medal-${myPodium}">${medalLead}<span>${escapeHtml(mLabel)}</span>${flashTrail}</span>`;
    } else if (flashed) {
      statusHtml += `<span class="maps-micro-status is-flash" title="${escapeHtml(t('ascent.flashPill'))}">${uiIcon('bolt', 12)}</span>`;
    } else {
      statusHtml += `<span class="maps-micro-status is-top" title="${escapeHtml(t('ascent.topped'))}">${uiIcon('check', 13)}</span>`;
    }
  } else if (st === 'zone') {
    statusHtml += `<span class="maps-micro-status is-zone" title="${escapeHtml(t('ascent.zoned'))}">${uiIcon('diamond', 9)}</span>`;
  } else if (isFaOpen) {
    statusHtml += `<span class="maps-micro-status is-fa" title="${escapeHtml(t('browse.faOpen'))}"><span>${escapeHtml(t('browse.faOpen'))}</span></span>`;
  }

  const subTokens = [];
  if (state.wallFilter === 'overview') subTokens.push(escapeHtml(wallTxt));
  if (r.category === 'gym' && r.tapeLabel) subTokens.push(escapeHtml(r.tapeLabel));
  if (!isOfficialSetterRoute(r) && r.setterName) subTokens.push(escapeHtml(r.setterName));
  subTokens.push(sendsHtml);

  const hiddenTag = r.isHidden
    ? `<span class="soft-tag is-hidden-tag">${escapeHtml(t('admin.hiddenTag'))}</span>`
    : '';

  const primaryPid = getSpotlightPrimaryPid(r);
  const thumbSrc = getSpotlightThumbUrl(r);

  const li = document.createElement('li');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `maps-route-row is-fusion-row ${g.cls}${isSent ? ' is-row-sent' : ''}`;
  btn.innerHTML = `
    <span class="spot-thumb">
      <img class="spot-thumb-img" src="${thumbSrc}" data-spot-pid="${escapeHtml(primaryPid)}" data-spot-route="${escapeHtml(r.id)}" alt="" width="52" height="56" decoding="async">
      <span class="spot-grade-cap">${escapeHtml(g.short)}</span>
    </span>
    <span class="maps-route-body">
      <span class="maps-route-title">${tapeDot}<span class="maps-route-title-text">${escapeHtml(r.name)}</span>${hiddenTag}</span>
      <span class="maps-route-sub">${subTokens.join(' · ')}</span>
    </span>
    <span class="maps-route-trail">
      ${statusHtml}
      <svg class="maps-row-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
    </span>
  `;
  btn.addEventListener('click', () => {
    haptic(8);
    enterClimbMode(r, { fly: true });
  });
  li.appendChild(btn);
  return li;
}

function renderSingleRouteList(category, listElId) {
  const host = document.getElementById(listElId);
  if (!host) return;
  host.innerHTML = '';

  const filtered = getFilteredRoutesForTab(category);
  const isAdm = getCurrentIdentity().isAdmin;
  const wallScopedCount = state.routes.filter((r) => (!r.isHidden || isAdm) && r.category === category && routeMatchesWall(r, state.wallFilter)).length;
  const countEl = document.getElementById(category === 'custom' ? 'count-custom' : 'count-gym');
  if (countEl) countEl.textContent = String(wallScopedCount);

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-list-box';
    const hasWall = state.wallFilter !== 'overview';
    const hasSubFilter = getActiveCatalogFilterCount(category) > 0 || Boolean(state.catalogSearch.trim());
    const catLabel = category === 'gym' ? t('browse.catGym') : t('browse.catCustom');
    const msg = hasWall
      ? t('browse.emptyWall', { cat: catLabel, wall: getWallLabel(state.wallFilter) })
      : t('browse.emptyFilter', { cat: catLabel });
    empty.innerHTML = `<span>${escapeHtml(msg)}</span>`;
    if (hasWall || hasSubFilter) {
      const ctaRow = document.createElement('div');
      ctaRow.className = 'empty-cta-row';
      if (hasSubFilter) {
        const resetF = document.createElement('button');
        resetF.type = 'button';
        resetF.className = 'btn-tonal';
        resetF.textContent = t('browse.resetFilters');
        resetF.addEventListener('click', () => {
          resetCatalogFiltersFor(category, { clearSearch: true });
          state.sortBy = 'grade';
          renderRouteLists();
        });
        ctaRow.appendChild(resetF);
      }
      if (hasWall) {
        const allW = document.createElement('button');
        allW.type = 'button';
        allW.className = 'btn-tonal';
        allW.textContent = t('browse.showAllWalls');
        allW.addEventListener('click', () => setWallFilter('overview', { fly: true }));
        ctaRow.appendChild(allW);
      }
      empty.appendChild(ctaRow);
    }
    host.appendChild(empty);
    return;
  }

  const me = getCurrentIdentity();

  // Group under quiet Apple Maps difficulty bands when sorted by Grade!
  if (state.sortBy === 'grade') {
    const tiers = [
      { id: 'beg', label: t('browse.tierBeg') },
      { id: 'mid', label: t('browse.tierMid') },
      { id: 'adv', label: t('browse.tierAdv') },
      { id: 'dan', label: t('browse.tierDan') },
    ];
    for (const tier of tiers) {
      const items = filtered.filter((r) => getGradeInfo(r.gradeIndex).band === tier.id);
      if (!items.length) continue;
      const group = document.createElement('section');
      group.className = 'maps-tier-group';
      group.innerHTML = `
        <div class="maps-tier-head">
          <span class="maps-tier-label">${escapeHtml(tier.label)}</span>
          <span class="maps-tier-count tab-num">${items.length}</span>
        </div>
      `;
      const ul = document.createElement('ul');
      ul.className = 'maps-tier-list';
      for (const r of items) ul.appendChild(buildMapsRouteRow(r, me));
      group.appendChild(ul);
      host.appendChild(group);
    }
  } else {
    const ul = document.createElement('ul');
    ul.className = 'maps-tier-list';
    for (const r of filtered) ul.appendChild(buildMapsRouteRow(r, me));
    host.appendChild(ul);
  }
}

function renderRouteLists() {
  renderSingleRouteList('custom', 'route-list-custom');
  renderSingleRouteList('gym', 'route-list-gym');
  updateBrowseHeaderSummary();
  updateSpatialDockMorphLabel();
  positionCategoryTabThumb(true);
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
function renderPodiumGrid(hostEl, route, entries, { compact = false, onOpenClimber = null, onOpenLeaderboard = null, onAdminDeleteSend = null } = {}) {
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
        <span class="podium-rank fa-chip-inline">${uiIcon('star', 10)}<span>${escapeHtml(t('podium.faShort'))}</span></span>
        <span class="podium-name">${escapeHtml(t('climb.faOpenTitle'))}</span>
      </span>
      <span class="podium-sub-tag fa-chip-inline"><span>${escapeHtml(t('climb.beFirst'))}</span>${uiIcon('chevR', 11)}</span>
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
    const rankIcon = slot.rank === 1 ? uiIcon('star', 10) : '';
    card.innerHTML = `<span class="podium-rank fa-chip-inline">${rankIcon}<span>${escapeHtml(slot.label)}</span></span>`;

    const av = document.createElement('span');
    av.className = `avatar-dot ${compact ? 'is-xs' : 'is-sm'} ${slot.ring}`;
    av.setAttribute('aria-hidden', 'true');
    renderAvatarBadge(av, prof);
    card.appendChild(av);

    const nm = document.createElement('span');
    nm.className = 'podium-name';
    nm.textContent = prof.name;
    card.appendChild(nm);

    // Subtle secondary tag: Self-FA Setter cue, 2D Flash SVG, or relative time
    const isSetter = Boolean(route.setterUid && raw.uid && raw.uid === route.setterUid);
    const sub = document.createElement('span');
    sub.className = 'podium-sub-tag';
    if (raw.flash) {
      sub.classList.add('is-flash-sub', 'fa-chip-inline');
      sub.innerHTML = `${uiIcon('bolt', 10)}<span>${escapeHtml(isSetter ? t('ascent.setterFlash') : t('ascent.flashPill'))}</span>`;
    } else if (isSetter) {
      sub.textContent = t('ascent.setter');
    } else {
      const when = formatRelativeTime(raw.atMs || raw.at);
      sub.textContent = when || (compact ? '' : t('ascent.topped'));
    }
    if (sub.textContent || sub.innerHTML) card.appendChild(sub);

    card.addEventListener('click', () => {
      if (raw.uid && onOpenClimber) onOpenClimber(raw.uid, prof);
      else onOpenLeaderboard?.();
    });
    if (onAdminDeleteSend && raw.uid) {
      const slotWrap = document.createElement('div');
      slotWrap.className = 'podium-slot-wrap';
      const xBtn = document.createElement('button');
      xBtn.type = 'button';
      xBtn.className = 'admin-send-del-btn';
      xBtn.innerHTML = uiIcon('x', 12);
      xBtn.title = t('admin.delSendAria');
      xBtn.setAttribute('aria-label', t('admin.delSendAria'));
      xBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        onAdminDeleteSend(route, { ...raw, name: prof.name });
      });
      slotWrap.append(card, xBtn);
      hostEl.appendChild(slotWrap);
    } else {
      hostEl.appendChild(card);
    }
  }
}

/**
 * Concept A — Overlapping 3-Slot Podium Avatar Stack (Gold / Silver / Bronze rings + dashed open slots)
 */
function buildPodiumAvatarStack(fas, { sizeCls = 'is-xs', showGhostSlots = true } = {}) {
  const stack = document.createElement('span');
  stack.className = `podium-avatar-stack${sizeCls === 'is-sm' ? ' is-sm-stack' : ''}`;
  stack.setAttribute('aria-hidden', 'true');
  const names = [];

  for (let i = 0; i < 3; i++) {
    const f = fas[i];
    if (f) {
      const p = getEffectiveProfileFor(f.uid, f);
      names.push(p.name.split(/[\s\u3000]+/)[0]);
      const av = document.createElement('span');
      av.className = `avatar-dot ${sizeCls} is-ring-${i + 1}`;
      av.style.zIndex = String(3 - i);
      renderAvatarBadge(av, p);
      stack.appendChild(av);
    } else if (showGhostSlots) {
      const ghost = document.createElement('span');
      ghost.className = `podium-ghost-dot ${sizeCls} is-slot-${i + 1}`;
      ghost.style.zIndex = String(3 - i);
      ghost.textContent = String(i + 1);
      stack.appendChild(ghost);
    }
  }
  return { stack, names };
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

  // Warm-Up Ladder Prev/Next uses the active queue so filtered wall/grade never deadlocks stepping! (BUG-H3)
  let hasPrev = false;
  let hasNext = false;
  if (state.warmupQueue.length > 0 && state.warmupIdx >= 0) {
    hasPrev = state.warmupIdx > 0;
    hasNext = state.warmupIdx < state.warmupQueue.length - 1;
  } else {
    const list = getFilteredRoutesForTab(r.category);
    const idx = list.findIndex((x) => x.id === r.id);
    hasPrev = idx > 0;
    hasNext = idx !== -1 && idx < list.length - 1;
  }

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

  // ---- Mobile Climb Deck Row 1 (Jewel Grade / Vote Capsule + Title) ----
  document.getElementById('mobile-climb-name').textContent = r.name;

  const cleanTapeHex = sanitizeHexColor(r.tapeColor) || '#16A34A';
  const tapeInline = r.category === 'gym' && r.tapeLabel
    ? `<span class="tape-dot" style="background:${cleanTapeHex}"></span>${escapeHtml(r.tapeLabel)} · `
    : '';
  document.getElementById('mobile-climb-meta').innerHTML =
    `${tapeInline}${escapeHtml(wallTxt)} · ${escapeHtml(setterLabelTxt)} · ${escapeHtml(formatHoldCount(holdN))}`;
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
    .filter((f) => f && typeof f.name === 'string' && f.name.trim() && f.name.toLowerCase() !== 'guest')
    .slice(0, 3);
  const mySt = getAscentStatus(r.id);
  const effTopCount = Math.max(Number(r.topCount || 0), mySt === 'top' ? 1 : 0);
  const effZoneCount = Math.max(Number(r.zoneCount || 0), mySt !== 'none' ? 1 : 0);
  const zoneOnlyCount = Math.max(0, effZoneCount - effTopCount);
  const myPodiumRank = mySt === 'top' ? getUserPodiumRank(r, me.uid) : 0;
  const cachedRankObj = state.routeMyRank.get(r.id);
  const myExactRank = myPodiumRank || (mySt === 'top' && cachedRankObj?.rank ? cachedRankObj.rank : 0);

  // ---- Mobile Climb Deck Row 2: Concept A Overlapping Medal-Ring Stack (Consistent across Custom & Official!) ----
  const lbBar = document.getElementById('mobile-leaderboard-bar');
  const prevLbHidden = lbBar.hidden;
  lbBar.hidden = false;
  {
    const lbLeft = document.getElementById('mobile-lb-left');
    const lbCount = document.getElementById('mobile-lb-count');
    lbLeft.innerHTML = '';
    lbCount.classList.remove('is-my-rank');

    const { stack, names } = buildPodiumAvatarStack(fas, { sizeCls: 'is-xs', showGhostSlots: true });
    lbLeft.appendChild(stack);

    if (fas.length === 0) {
      const openSpan = document.createElement('span');
      openSpan.className = 'mlb-fa-open';
      openSpan.textContent = t('climb.faOpenBar');
      lbLeft.appendChild(openSpan);
      lbCount.textContent = effTopCount > 0
        ? formatTopCount(effTopCount)
        : (zoneOnlyCount > 0 ? formatZoneCount(zoneOnlyCount) : t('climb.beFirst'));
    } else {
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
  const dRail = document.getElementById('desk-grade-rail');
  if (dRail) dRail.className = `maps-grade-rail is-inspector-rail ${g.cls}`;
  document.getElementById('desk-wall-tag').textContent = wallTxt;
  const dTape = document.getElementById('desk-tape-pill');
  if (r.category === 'gym' && r.tapeLabel) {
    dTape.hidden = false;
    dTape.innerHTML = `<span class="tape-dot" style="background:${cleanTapeHex}"></span><span>${escapeHtml(r.tapeLabel)}</span>`;
  } else {
    dTape.hidden = true;
  }
  const dOff = document.getElementById('desk-official-tag');
  if (dOff) {
    if (r.isHidden) {
      dOff.hidden = false;
      dOff.classList.add('is-hidden-tag');
      dOff.textContent = t('admin.hiddenTag');
    } else {
      dOff.classList.remove('is-hidden-tag');
      dOff.hidden = !r.isOfficial;
      dOff.textContent = t('climb.officialBadge');
    }
  }
  const dCons = document.getElementById('desk-consensus-tag');
  if (dCons) {
    const parts = [];
    if (Number(r.recommendCount || 0) > 0) {
      parts.push(`<span class="fa-chip-inline">${uiIcon('star', 11)}<span>${escapeHtml(t('feedback.recommendCount', { n: Number(r.recommendCount) }))}</span></span>`);
    }
    if (Number(r.feltGradeCount || 0) >= 2) {
      const avgIdx = Math.max(0, Math.min(11, Math.round(Number(r.feltGradeSum || 0) / Number(r.feltGradeCount))));
      parts.push(escapeHtml(t('feedback.consensus', { grade: getGradeInfo(avgIdx).short })));
    }
    dCons.hidden = parts.length === 0;
    dCons.innerHTML = parts.join(' · ');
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

  // Above-the-Fold Desktop Leaderboard Card — Concept A Overlapping Podium Row (Consistent across Custom & Official!)
  const deskLbCard = document.getElementById('desk-leaderboard-card');
  deskLbCard.hidden = false;
  {
    const countTxt = effTopCount > 0
      ? formatTopCount(effTopCount)
      : (zoneOnlyCount > 0 ? formatZoneCount(zoneOnlyCount) : t('climb.viewAll'));
    const sendsEl = document.getElementById('desk-sends-count');
    sendsEl.className = 'fa-chip-inline';
    sendsEl.innerHTML = `<span>${escapeHtml(countTxt)}</span>${uiIcon('chevR', 12)}`;

    const deskGrid = document.getElementById('desk-podium-grid');
    deskGrid.classList.add('is-stack-mode');
    deskGrid.innerHTML = '';

    const rowBtn = document.createElement('button');
    rowBtn.type = 'button';
    rowBtn.className = 'desk-podium-row';
    rowBtn.setAttribute('aria-label', t('climb.openLeaderboardAria'));
    rowBtn.addEventListener('click', () => openAscentsModal(r));

    const { stack: deskStack, names: deskNames } = buildPodiumAvatarStack(fas, { sizeCls: 'is-sm', showGhostSlots: true });
    const copyCol = document.createElement('span');
    copyCol.className = 'desk-podium-copy';

    const namesEl = document.createElement('span');
    namesEl.className = 'desk-podium-names';
    const subEl = document.createElement('span');
    subEl.className = 'desk-podium-sub';

    if (fas.length === 0) {
      namesEl.classList.add('is-fa-open');
      namesEl.textContent = t('climb.faOpenTitle');
      subEl.textContent = t('climb.podiumFaClaimSub');
    } else {
      const sep = getLang() === 'ja' ? '・' : ' · ';
      namesEl.textContent = fas.length === 1
        ? t('climb.faOneSummary', { name: deskNames[0] })
        : deskNames.join(sep);

      if (myExactRank >= 4) {
        const when = formatRelativeTime(toEpochMs(state.ascents[r.id]?.toppedAt));
        subEl.classList.add('is-my-rank');
        subEl.textContent = when
          ? `${t('climb.yourRankDesk', { rank: myExactRank })} · ${when}`
          : t('climb.yourRankDesk', { rank: myExactRank });
      } else if (fas.length === 1) {
        subEl.textContent = t('climb.podiumOpenSub');
      } else if (fas.length === 2) {
        subEl.textContent = t('climb.podiumThirdOpenSub');
      } else if (fas[0]?.flash) {
        subEl.innerHTML = `${uiIcon('bolt', 11)}<span>${escapeHtml(t('climb.podiumFaByFlash', { name: deskNames[0] }))}</span>`;
      } else {
        subEl.textContent = t('climb.podiumFaBy', { name: deskNames[0] });
      }
    }

    copyCol.append(namesEl, subEl);
    const chevWrap = document.createElement('span');
    chevWrap.className = 'desk-podium-chev';
    chevWrap.innerHTML = uiIcon('chevR', 13);

    rowBtn.append(deskStack, copyCol, chevWrap);
    deskGrid.appendChild(rowBtn);

    const rankBtn = document.getElementById('desk-your-rank-btn');
    if (rankBtn) rankBtn.hidden = true;
  }

  // ---- Ascent Keys + Post-Top Morph (Zone->Diamond + Topped · Rank + Elastic Flash Slot) ----
  const isTopped = st === 'top';
  const isZonedOnly = st === 'zone';
  for (const prefix of ['mobile', 'desk']) {
    const row = document.getElementById(`${prefix}-ascent-row`);
    if (row) {
      row.dataset.hasZone = String(hasZone);
      row.classList.toggle('is-topped-morph', isTopped);
    }
  }

  const earnedRankHtml = isTopped
    ? (myPodiumRank > 0
      ? ` · ${myPodiumRank === 1 ? `${uiIcon('star', 11)} ` : ''}${escapeHtml(formatPodiumLabel(myPodiumRank, { short: true }))}`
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
      topLblEl.innerHTML = earnedRankHtml
        ? `${escapeHtml(t('ascent.topped'))}<span class="top-rank-sub">${earnedRankHtml}</span>`
        : escapeHtml(t('ascent.topped'));
    } else {
      topLblEl.textContent = hasZone ? t('ascent.top') : t('ascent.markTopped');
    }

    const flSlot = document.getElementById(`${prefix}-flash-slot`);
    if (flSlot) flSlot.inert = !isTopped;
    const flBtn = document.getElementById(`${prefix}-flash-btn`);
    if (flBtn) {
      flBtn.setAttribute('aria-pressed', String(isTopped && flashed));
      flBtn.setAttribute('aria-label', flashed ? t('ascent.flashTapRemoveAria') : t('ascent.flashTapAddAria'));
    }
  }

  // Keep Variant A2 Kyū Accessory Tray & Jewel Grade/Vote Capsules synced!
  populateKyuTray(r);
  updateGradeVoteCapsules(r);

  const canHide = Boolean(me.isAdmin && isCloudRoute);
  document.getElementById('pop-edit-btn').hidden = !editable;
  const popHideBtn = document.getElementById('pop-hide-btn');
  const popHideLbl = document.getElementById('pop-hide-label');
  if (popHideBtn) popHideBtn.hidden = !canHide;
  if (popHideLbl) popHideLbl.textContent = r.isHidden ? t('admin.unhideClimb') : t('admin.hideClimb');
  document.getElementById('pop-delete-btn').hidden = !editable;
  document.getElementById('pop-delete-sep').hidden = !(editable || canHide);
  document.getElementById('desk-edit-btn').hidden = !editable;
  const deskHideBtn = document.getElementById('desk-hide-btn');
  if (deskHideBtn) {
    deskHideBtn.hidden = !canHide;
    deskHideBtn.textContent = r.isHidden ? t('admin.unhideClimb') : t('admin.hideClimb');
  }
  document.getElementById('desk-delete-btn').hidden = !editable;
  syncClimbDimToggleUI();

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
        recBtn.className = 'feedback-chip is-rec-chip rec-btn-inline';
        recBtn.setAttribute('aria-pressed', String(curRec));
        recBtn.innerHTML = `${uiIcon('star', 12)}<span>${escapeHtml(curRec ? t('feedback.recommended') : t('feedback.recommend'))}</span>`;
        recBtn.addEventListener('click', () => {
          curRec = !curRec;
          recBtn.setAttribute('aria-pressed', String(curRec));
          recBtn.innerHTML = `${uiIcon('star', 12)}<span>${escapeHtml(curRec ? t('feedback.recommended') : t('feedback.recommend'))}</span>`;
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
        const reqId = ++state.betaReqId;
        bvList.innerHTML = `<div class="sub-meta">${escapeHtml(t('ascents.loading'))}</div>`;
        const items = [];
        const safeSetterUrl = sanitizeBetaVideoUrl(route.betaUrl);
        if (safeSetterUrl) {
          items.push({
            who: t('beta.setterVideo'),
            heightCm: null,
            tip: '',
            url: safeSetterUrl,
          });
        }
        if (isCloud) {
          try {
            const sends = await fetchRouteSends(route.id, { status: 'top' });
            if (reqId !== state.betaReqId || state.activeRouteId !== route.id) return;
            for (const s of sends) {
              const safeSendUrl = sanitizeBetaVideoUrl(s.videoUrl);
              if (safeSendUrl || s.betaTip) {
                const prof = getEffectiveProfileFor(s.uid, s);
                items.push({
                  who: prof.name,
                  heightCm: s.heightCm || state.profileCache.get(s.uid)?.heightCm || null,
                  tip: s.betaTip || '',
                  url: safeSendUrl,
                });
              }
            }
          } catch (_) {}
        }
        if (reqId !== state.betaReqId || state.activeRouteId !== route.id) return;
        if (!items.length) {
          bvList.innerHTML = `<div class="sub-meta">${escapeHtml(t('beta.empty'))}</div>`;
          return;
        }
        bvList.innerHTML = '';
        for (const it of items) {
          const row = document.createElement('div');
          row.className = 'beta-video-item';
          const head = document.createElement('div');
          head.className = 'beta-video-head';
          const whoEl = document.createElement('span');
          whoEl.textContent = it.who;
          head.appendChild(whoEl);
          if (it.heightCm) {
            const hSpan = document.createElement('span');
            hSpan.className = 'sub-meta';
            hSpan.textContent = t('profile.heightDisplay', { cm: it.heightCm });
            head.appendChild(hSpan);
          }
          row.appendChild(head);
          if (it.tip) {
            const tipP = document.createElement('p');
            tipP.className = 'beta-video-tip';
            tipP.textContent = it.tip;
            row.appendChild(tipP);
          }
          const safeUrl = sanitizeBetaVideoUrl(it.url);
          if (safeUrl) {
            const a = document.createElement('a');
            a.className = 'beta-video-link';
            a.href = safeUrl;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.innerHTML = `${uiIcon('externalLink', 12)}<span>${escapeHtml(t('beta.watchVideo'))}</span>`;
            row.appendChild(a);
          }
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

function buildWarmupQueue(targetGradeIdx, { shuffle = false, avoidIds = null } = {}) {
  const wallEasiness = { wall_A: 0, wall_F: 1, wall_B: 2, wall_E: 3, wall_C: 4, wall_C_left: 4, wall_D_left: 5, wall_D_right: 5, wall_D: 6 };
  const isAdm = getCurrentIdentity().isAdmin;
  const pool = state.routes.filter((r) => (!r.isHidden || isAdm) && r.gradeIndex <= targetGradeIdx);
  if (!pool.length) return [];
  // Assign a fresh random jitter per route when shuffling so rerolls deal new progressive climbs!
  const randKey = shuffle ? new Map(pool.map((r) => [r.id, Math.random()])) : null;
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
        if (shuffle) {
          const avA = avoidIds?.has(a.id) ? 1 : 0;
          const avB = avoidIds?.has(b.id) ? 1 : 0;
          const scoreA = da * 1.35 + avA * 1.15 + (randKey.get(a.id) || 0) * 1.35;
          const scoreB = db * 1.35 + avB * 1.15 + (randKey.get(b.id) || 0) * 1.35;
          return scoreA - scoreB;
        }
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

function renderWarmupModalBody({ shuffle = false } = {}) {
  const grid = document.getElementById('warmup-grade-grid');
  const listEl = document.getElementById('warmup-preview-list');
  const startBtn = document.getElementById('warmup-start-btn');
  const shuffleBtn = document.getElementById('warmup-shuffle-btn');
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
      state.warmupPreviewQueue = [];
      renderWarmupModalBody({ shuffle: false });
    });
    grid.appendChild(b);
  }

  const prevIds = shuffle && state.warmupPreviewQueue.length
    ? new Set(state.warmupPreviewQueue.map((r) => r.id))
    : null;
  const queue = buildWarmupQueue(state.warmupTargetGrade, { shuffle, avoidIds: prevIds });
  state.warmupPreviewQueue = queue;

  const isAdm = getCurrentIdentity().isAdmin;
  const poolSize = state.routes.filter((r) => (!r.isHidden || isAdm) && r.gradeIndex <= state.warmupTargetGrade).length;
  if (shuffleBtn) {
    shuffleBtn.disabled = poolSize <= queue.length;
  }

  listEl.innerHTML = '';
  if (startBtn) {
    startBtn.disabled = queue.length === 0;
    startBtn.textContent = queue.length === 0 || queue.length === 5
      ? t('explore.startWarmup')
      : t('explore.startWarmupCount', { n: queue.length });
  }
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
  state.warmupPreviewQueue = [];
  renderWarmupModalBody({ shuffle: false });
  openModalSafe(document.getElementById('warmup-modal'));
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
    let nextIdx = state.warmupIdx + delta;
    while (nextIdx >= 0 && nextIdx < state.warmupQueue.length) {
      const nextR = getRouteById(state.warmupQueue[nextIdx]);
      if (nextR) {
        state.warmupIdx = nextIdx;
        haptic(8);
        enterClimbMode(nextR, { fly: true, slideDir: delta });
        updateWarmupBanner();
        return;
      }
      nextIdx += delta;
    }
    return;
  }
  const list = getFilteredRoutesForTab(cur.category);
  const idx = list.findIndex((x) => x.id === cur.id);
  if (idx === -1) return;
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
  const prev = state.ascentsTab;
  state.ascentsTab = tabId === 'zones' ? 'zones' : 'tops';
  const isZones = state.ascentsTab === 'zones';
  const tTops = document.getElementById('atab-tops');
  const tZones = document.getElementById('atab-zones');
  const pTops = document.getElementById('apanel-tops');
  const pZones = document.getElementById('apanel-zones');
  tTops.setAttribute('aria-selected', String(!isZones));
  tZones.setAttribute('aria-selected', String(isZones));
  pTops.hidden = isZones;
  pZones.hidden = !isZones;
  if (!instant && prev !== state.ascentsTab) {
    animatePaneSwap(isZones ? pZones : pTops, isZones ? 'next' : 'prev');
  }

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

async function handleAdminDeleteSend(route, item) {
  const me = getCurrentIdentity();
  if (!me.isAdmin || !route || route.source !== 'cloud' || !item?.uid) return;
  const ok = await confirmAction({
    title: t('admin.delSendConfirmTitle'),
    desc: t('admin.delSendConfirmDesc', { name: item.name || item.uid }),
    okLabel: t('confirm.deleteOk'),
    cancelLabel: t('confirm.keep'),
  });
  if (!ok) return;
  try {
    const res = await adminDeleteSendAndRepair(route.id, item.uid);
    if (res) {
      route.topCount = res.topCount;
      route.zoneCount = res.zoneCount;
      route.firstAscents = res.firstAscents;
      showToast(t('admin.sendDeletedToast'), 2000, { allowOverModal: true });
      renderRouteLists();
      if (state.appMode === 'climb' && state.activeRouteId === route.id) renderClimbView();
      await openAscentsModal(route, { force: true });
    }
  } catch (err) {
    console.warn('Admin send delete failed:', err);
    showToast(t('toast.deleteFailed'), 2400, { allowOverModal: true });
  }
}

function renderAscentsZonesPane(route) {
  const listEl = document.getElementById('ascents-zones-list');
  const emptyEl = document.getElementById('ascents-zones-empty');
  const me = getCurrentIdentity();
  const canAdminDel = Boolean(me.isAdmin && route?.source === 'cloud');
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
      ${isMe ? `<span class="row-inline-meta is-set">${escapeHtml(t('ascent.you'))}</span>` : ''}
      ${uiIcon('chevR', 14)}
    `;
    btn.append(main, trail);
    btn.addEventListener('click', () => {
      handoffModal(document.getElementById('ascents-modal'), () => openClimberModal(item.uid, prof, { fromRouteId: route.id }));
    });
    if (canAdminDel && item.uid) {
      const wrap = document.createElement('div');
      wrap.className = 'ascent-row-wrap';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'admin-send-del-btn';
      delBtn.innerHTML = uiIcon('x', 12);
      delBtn.title = t('admin.delSendAria');
      delBtn.setAttribute('aria-label', t('admin.delSendAria'));
      delBtn.addEventListener('click', () => handleAdminDeleteSend(route, { ...item, name: prof.name }));
      wrap.append(btn, delBtn);
      li.appendChild(wrap);
    } else {
      li.appendChild(btn);
    }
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
  // A1: Walk-in guests who topped locally can sign in with Google to claim their public leaderboard spot
  const iAmUnverifiedTopper = route.source === 'cloud' && mySt === 'top' && !me.isVerifiedCloud;

  if (iAmUnverifiedTopper) {
    foot.hidden = false;
    rankBar.hidden = true;
    claimForm.hidden = false;
    const claimIn = document.getElementById('ascents-claim-input');
    const claimBtn = document.getElementById('ascents-claim-submit');
    if (claimIn) claimIn.hidden = true;
    if (claimBtn) claimBtn.textContent = t('auth.googleSignInNow');
    const podiumOpen = (state.ascentsTopsList.length || 0) < 3;
    document.getElementById('ascents-claim-sub').textContent = podiumOpen
      ? t('ascents.claimPodiumSub')
      : t('auth.googleRequiredSyncDesc');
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
  const canAdminDel = Boolean(me.isAdmin && route.source === 'cloud');
  renderPodiumGrid(podiumEl, route, tops.slice(0, 3), {
    compact: false,
    onOpenClimber: (uid, prof) => {
      handoffModal(document.getElementById('ascents-modal'), () => openClimberModal(uid, prof, { fromRouteId: route.id }));
    },
    onAdminDeleteSend: canAdminDel ? handleAdminDeleteSend : null,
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

      // NO repetitive "Topped" pill — ONLY Quiet inline Flash & You cues!
      const trail = document.createElement('span');
      trail.className = 'ascent-person-trail';
      const tags = [];
      if (item.flash) tags.push(`<span class="row-inline-meta is-flash">${uiIcon('bolt', 11)}<span>${escapeHtml(t('ascent.flashPill'))}</span></span>`);
      if (isMe) tags.push(`<span class="row-inline-meta is-set">${escapeHtml(t('ascent.you'))}</span>`);
      trail.innerHTML = `${tags.join('')}${uiIcon('chevR', 14)}`;

      btn.append(main, trail);
      btn.addEventListener('click', () => {
        handoffModal(document.getElementById('ascents-modal'), () => openClimberModal(item.uid, prof, { fromRouteId: route.id }));
      });
      if (canAdminDel && item.uid) {
        const wrap = document.createElement('div');
        wrap.className = 'ascent-row-wrap';
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'admin-send-del-btn';
        delBtn.innerHTML = uiIcon('x', 12);
        delBtn.title = t('admin.delSendAria');
        delBtn.setAttribute('aria-label', t('admin.delSendAria'));
        delBtn.addEventListener('click', () => handleAdminDeleteSend(route, { ...item, name: prof.name }));
        wrap.append(btn, delBtn);
        li.appendChild(wrap);
      } else {
        li.appendChild(btn);
      }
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
      ? t('climb.anonOthersCount', { n: anonDiff, s: anonDiff === 1 ? '' : 's' })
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
  const route = getRouteById(state.ascentsModalRouteId);
  if (!route) return;
  // A1: Claiming a public leaderboard / FA podium spot requires verified Google Sign-In
  if (!isVerifiedCloudUser()) {
    await triggerGoogleLinkFlow();
    if (isVerifiedCloudUser() && document.getElementById('ascents-modal')?.open) {
      await openAscentsModal(route, { force: true });
    }
    return;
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
  openModalSafe(dlg);
  requestAnimationFrame(() => activateAscentsTab('tops', true));

  let topSends = [];
  if (route.source === 'cloud' && isCloudReady()) {
    topSends = await fetchRouteSends(route.id, { status: 'top', force });
  }
  if (state.ascentsModalRouteId !== route.id) return;

  // Merge verified FAs & current verified local top if not yet returned
  const byUid = new Map();
  for (const s of topSends) byUid.set(s.uid, s);

  const me = getCurrentIdentity();
  const myAsc = state.ascents[route.id];
  if (myAsc?.status === 'top' && me.isVerifiedCloud && !me.privateLogbook && !byUid.has(me.uid)) {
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
    if (f?.uid && !byUid.has(f.uid) && typeof f.name === 'string' && f.name.trim() && f.name.toLowerCase() !== 'guest') {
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

  // Hydrate live /profiles/{uid} for setter + top finishers (4-hr localStorage + memory cached!)
  if (route.source === 'cloud' && isCloudReady()) {
    const uids = [route.setterUid, ...state.ascentsTopsList.slice(0, 25).map((x) => x.uid)].filter(Boolean);
    const pMap = await hydratePublicProfiles(uids);
    if (pMap?.size) {
      for (const [u, prof] of pMap.entries()) state.profileCache.set(u, prof);
    }
    if (state.ascentsModalRouteId !== route.id) return;

    // Re-render setter avatar & name now that live /profiles/{uid} cache is hydrated! (v18 P0 fix)
    if (!officialSetter && route.setterUid) {
      const hydratedSetter = getEffectiveProfileFor(route.setterUid, {
        name: route.setterName || t('profile.climberFallback'),
        photo: route.setterPhoto || '',
        avatarColor: route.setterAvatarColor || '',
        avatarIcon: route.setterAvatarIcon || 'initials',
      });
      renderAvatarBadge(document.getElementById('ascents-setter-avatar'), hydratedSetter);
      document.getElementById('ascents-setter-name').textContent = t('climb.setBy', { name: hydratedSetter.name });
    }

    // Admin-only self-healing podium reconcile if chronological sends differ from route.firstAscents
    if (topSends.length > 0 && me.isAdmin) {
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
    requestAnimationFrame(() => document.getElementById('ascents-claim-submit')?.focus());
  }
}

function activateClimberTab(tabId, instant = false) {
  const prev = state.climberTab;
  state.climberTab = tabId === 'sends' ? 'sends' : 'sets';
  const isSends = state.climberTab === 'sends';
  const pSets = document.getElementById('cpanel-sets');
  const pSends = document.getElementById('cpanel-sends');
  document.getElementById('ctab-sets').setAttribute('aria-selected', String(!isSends));
  document.getElementById('ctab-sends').setAttribute('aria-selected', String(isSends));
  pSets.hidden = isSends;
  pSends.hidden = !isSends;
  if (!instant && prev !== state.climberTab) {
    animatePaneSwap(isSends ? pSends : pSets, isSends ? 'next' : 'prev');
  }
  moveLiquidThumb(
    document.getElementById('climber-tab-bar'),
    document.getElementById('climber-tab-thumb'),
    document.getElementById(isSends ? 'ctab-sends' : 'ctab-sets'),
    { instant }
  );
}

function jumpToClimbFromModal(dlg, route) {
  closeModalAnimated(dlg);
  const cat = route.category === 'gym' ? 'gym' : 'custom';
  if (!routeMatchesWall(route, state.wallFilter)) {
    setWallFilter('overview', { fly: false, instantThumb: true });
  }
  state.gradeFilters[cat] = 'all';
  state.exactGradeFilter[cat] = null;
  state.unsentOnly[cat] = false;
  state.faOpenOnly[cat] = false;
  state.projectsOnly[cat] = false;
  if (cat === 'gym') state.tapeColorFilter = '';
  if (state.catalogSearch) {
    state.catalogSearch = '';
    const inp = document.getElementById('catalog-search-input');
    const clr = document.getElementById('catalog-search-clear');
    if (inp) inp.value = '';
    if (clr) clr.hidden = true;
  }
  activateCategoryTab(cat, true);
  renderRouteLists();
  enterClimbMode(route, { fly: true });
}

function syncClimberPinButton(uid, displayName, { allowPin = true } = {}) {
  const pinBtn = document.getElementById('climber-pin-btn');
  if (!pinBtn) return;
  const me = getCurrentIdentity();
  const canPin = Boolean(allowPin && isValidDocId(uid) && uid !== me.uid);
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
    syncClimberPinButton(uid, displayName, { allowPin: true });
    renderCrewCard();
    if (isCloudReady() && isVerifiedCloudUser() && !me.isBanned) {
      saveUserListsToCloud({ crewUids: state.crewUids, fallbackName: me.name }).catch(() => {});
    }
  };
}

function syncClimberAdminBar(uid, displayName) {
  const bar = document.getElementById('climber-admin-bar');
  const redactBtn = document.getElementById('climber-admin-redact-btn');
  const banBtn = document.getElementById('climber-admin-ban-btn');
  if (!bar) return;
  const me = getCurrentIdentity();
  const show = Boolean(me.isAdmin && isValidDocId(uid) && uid !== me.uid && isCloudReady());
  bar.hidden = !show;
  if (!show) return;

  if (redactBtn) {
    redactBtn.onclick = async () => {
      const ok = await confirmAction({
        title: t('admin.redactProfile'),
        desc: `${displayName}`,
        okLabel: t('admin.redactProfile'),
        cancelLabel: t('confirm.keep'),
      });
      if (!ok) return;
      try {
        await adminRedactProfile(uid);
        state.profileCache.delete(uid);
        document.getElementById('climber-name').textContent = t('profile.climberFallback');
        showToast(t('admin.profileRedactedToast'), 2200, { allowOverModal: true });
      } catch (err) {
        console.warn('Admin redact failed:', err);
        showToast(t('toast.deleteFailed'), 2200, { allowOverModal: true });
      }
    };
  }

  if (banBtn) {
    banBtn.textContent = t('admin.banUser');
    banBtn.onclick = async () => {
      const ok = await confirmAction({
        title: t('admin.banConfirmTitle'),
        desc: t('admin.banConfirmDesc', { name: displayName }),
        okLabel: t('admin.banUser'),
        cancelLabel: t('confirm.keep'),
      });
      if (!ok) return;
      try {
        await adminBanUser(uid, `Admin moderation (${displayName})`);
        showToast(t('admin.userBannedToast'), 2400, { allowOverModal: true });
      } catch (err) {
        console.warn('Admin ban failed:', err);
        showToast(t('toast.deleteFailed'), 2200, { allowOverModal: true });
      }
    };
  }
}

async function openClimberModal(uid, fallbackInfo = {}, { fromRouteId = null, returnTo = null } = {}) {
  const me = getCurrentIdentity();
  const isMe = Boolean(uid && uid === me.uid);
  state.climberProfileUid = uid || null;
  state.climberReturnToRouteId = fromRouteId;
  state.climberReturnTo = fromRouteId ? 'ascents' : (returnTo || null);

  const backBtn = document.getElementById('climber-back-btn');
  const backLbl = document.getElementById('climber-back-label');
  backBtn.hidden = !state.climberReturnTo;
  if (backLbl && state.climberReturnTo) {
    backLbl.textContent = state.climberReturnTo === 'profile'
      ? t('climber.backProfile')
      : state.climberReturnTo === 'pulse'
        ? t('climber.backPulse')
        : t('climber.backAscents');
  }

  const fbName = fallbackInfo.displayName || fallbackInfo.name || '';
  const fbPhoto = fallbackInfo.photoURL || fallbackInfo.photo || '';
  const displayName = (isMe ? me.name : fbName) || t('profile.climberFallback');
  const initialColor = isMe ? me.avatarColor : (fallbackInfo.avatarColor || '');
  const climberBand = document.getElementById('climber-identity-band');
  if (climberBand) {
    const parsedCol = parseAvatarColor(initialColor);
    climberBand.style.setProperty('--id-glow', parsedCol.c1 || 'var(--accent)');
  }
  document.getElementById('climber-modal-title').textContent = isMe ? t('climber.titleMe') : t('climber.title');
  document.getElementById('climber-name').textContent = displayName;
  const initSubBits = [];
  if (typeof fallbackInfo.bestGradeIdx === 'number' && fallbackInfo.bestGradeIdx >= 0) {
    initSubBits.push(t('climber.subBest', { grade: formatGradeText(getGradeInfo(fallbackInfo.bestGradeIdx)) }));
  }
  if (fallbackInfo.heightCm) {
    initSubBits.push(t('profile.heightDisplay', { cm: fallbackInfo.heightCm }));
  }
  document.getElementById('climber-role-sub').textContent = initSubBits.length
    ? initSubBits.join(' · ')
    : (isMe ? t('climber.subMe') : t('climber.subOther'));
  syncClimberPinButton(uid, displayName, { allowPin: Boolean(fbName) });
  syncClimberAdminBar(uid, displayName);
  renderAvatarBadge(document.getElementById('climber-avatar'), {
    name: displayName,
    photo: isMe ? me.photo : fbPhoto,
    avatarColor: initialColor,
    avatarIcon: isMe ? me.avatarIcon : (fallbackInfo.avatarIcon || 'initials'),
    useGooglePhoto: isMe ? me.useGooglePhoto : Boolean(fallbackInfo.useGooglePhoto && fbPhoto),
  });

  // Populate Set Climbs immediately from loaded catalog (excluding admin-hidden climbs for non-admins!)
  const isAdm = me.isAdmin;
  const visibleRoutes = state.routes.filter((r) => !r.isHidden || isAdm);
  const setRoutes = visibleRoutes.filter((r) =>
    (uid && r.setterUid === uid) ||
    (!uid && fbName && r.setterName === fbName)
  );
  const faCountLocal = uid
    ? visibleRoutes.filter((r) => r.source === 'cloud' && r.firstAscents?.[0]?.uid === uid).length
    : 0;
  const secondCountLocal = uid
    ? visibleRoutes.filter((r) => r.source === 'cloud' && r.firstAscents?.[1]?.uid === uid).length
    : 0;
  const thirdCountLocal = uid
    ? visibleRoutes.filter((r) => r.source === 'cloud' && r.firstAscents?.[2]?.uid === uid).length
    : 0;

  document.getElementById('climber-sets').textContent = String(setRoutes.length);
  document.getElementById('climber-fas').textContent = String(Math.max(faCountLocal, Number(fallbackInfo.faCount) || 0));
  document.getElementById('climber-tops').textContent = isMe
    ? String(computeMyProfileStats().topCount)
    : (typeof fallbackInfo.topCount === 'number' ? String(fallbackInfo.topCount) : '—');

  const medalRibbon = document.getElementById('climber-medal-ribbon');
  const renderClimberMedals = (flashes = 0) => {
    if (!medalRibbon) return;
    const parts = [];
    if (faCountLocal > 0) parts.push(`<span class="editorial-trophy-static is-fa">${uiIcon('star', 11)}<span>${escapeHtml(t('profile.trophyFa', { n: faCountLocal }))}</span></span>`);
    if (secondCountLocal > 0) parts.push(`<span class="editorial-trophy-static is-silver"><span>${escapeHtml(t('profile.trophy2nd', { n: secondCountLocal }))}</span></span>`);
    if (thirdCountLocal > 0) parts.push(`<span class="editorial-trophy-static is-bronze"><span>${escapeHtml(t('profile.trophy3rd', { n: thirdCountLocal }))}</span></span>`);
    if (flashes > 0) parts.push(`<span class="editorial-trophy-static is-flash">${uiIcon('bolt', 11)}<span>${escapeHtml(t('profile.trophyFlash', { n: flashes, s: flashes === 1 ? '' : 'es' }))}</span></span>`);
    medalRibbon.innerHTML = parts.join('<span class="editorial-trophy-sep" aria-hidden="true">·</span>');
    medalRibbon.hidden = parts.length === 0;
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
  const cloudPendingForSends = Boolean(uid && isCloudConfigured() && !isCloudReady());
  sendsLoading.hidden = !(uid && (isCloudReady() || cloudPendingForSends));

  openModalSafe(dlg);
  requestAnimationFrame(() => activateClimberTab(state.climberTab, true));

  // If opened instantaneously via REST before Firebase SDK connects, keep sends spinner until mergeCloudRoutes refreshes!
  if (cloudPendingForSends) return;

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

  // Reconcile max grade against visible topped sends so stale bestGradeIdx never under-reports! (v18 P0 fix)
  const bestFromSends = recentSends
    .filter((s) => s.status === 'top')
    .reduce((mx, s) => {
      const rt = visibleRoutes.find((x) => x.id === s.routeId);
      return rt && typeof rt.gradeIndex === 'number' ? Math.max(mx, rt.gradeIndex) : mx;
    }, -1);

  if (pubProfile) {
    const resolvedName = pubProfile.displayName || displayName;
    document.getElementById('climber-name').textContent = resolvedName;
    syncClimberPinButton(uid, resolvedName, { allowPin: true });
    syncClimberAdminBar(uid, resolvedName);
    if (climberBand && pubProfile.avatarColor) {
      const parsedCol = parseAvatarColor(pubProfile.avatarColor);
      climberBand.style.setProperty('--id-glow', parsedCol.c1 || 'var(--accent)');
    }
    renderAvatarBadge(document.getElementById('climber-avatar'), {
      name: resolvedName,
      photo: pubProfile.photoURL || '',
      avatarColor: pubProfile.avatarColor || '',
      avatarIcon: pubProfile.avatarIcon || 'initials',
      useGooglePhoto: pubProfile.useGooglePhoto,
    });
    const topsFromSends = recentSends.filter((s) => s.status === 'top').length;
    document.getElementById('climber-tops').textContent = String(Math.max(pubProfile.topCount || 0, topsFromSends));
    document.getElementById('climber-fas').textContent = String(Math.max(faCountLocal, pubProfile.faCount || 0));
    const resolvedBestIdx = Math.max(typeof pubProfile.bestGradeIdx === 'number' ? pubProfile.bestGradeIdx : -1, bestFromSends);
    const subBits = [];
    if (resolvedBestIdx >= 0) {
      subBits.push(t('climber.subBest', { grade: formatGradeText(getGradeInfo(resolvedBestIdx)) }));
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
    if (bestFromSends >= 0) {
      document.getElementById('climber-role-sub').textContent = t('climber.subBest', { grade: formatGradeText(getGradeInfo(bestFromSends)) });
    }
    syncClimberPinButton(uid, displayName, { allowPin: Boolean(setRoutes.length > 0 || recentSends.length > 0) });
  }

  // Fallback to local ascents if inspecting own public card
  if (isMe && !recentSends.length) {
    for (const [rid, a] of Object.entries(state.ascents)) {
      if (!a || typeof a !== 'object') continue;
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
    const badgeHtml = pRank > 0
      ? `${pRank === 1 ? uiIcon('star', 11) : ''}<span>${escapeHtml(formatPodiumLabel(pRank, { short: true }))}</span>${s.flash ? ` · ${uiIcon('bolt', 11)}` : ''}`
      : (s.status === 'top'
        ? (s.flash ? `${uiIcon('bolt', 11)}<span>${escapeHtml(t('ascent.flashPill'))}</span>` : `${uiIcon('check', 11)}<span>${escapeHtml(t('ascent.topped'))}</span>`)
        : `${uiIcon('diamond', 9)}<span>${escapeHtml(t('ascent.zoned'))}</span>`);
    b.innerHTML = `
      <span class="route-row-main">
        <span class="grade-swatch ${g.cls}">${formatGradeHtml(g)}</span>
        <span class="route-row-text">
          <span class="route-row-name">${escapeHtml(r.name)}</span>
          <span class="route-row-sub">${escapeHtml(getWallLabel(r.focus))}${when ? ` · ${escapeHtml(when)}` : ''}</span>
        </span>
      </span>
      <span class="row-inline-meta ${badgeCls}">${badgeHtml}</span>
    `;
    b.addEventListener('click', () => jumpToClimbFromModal(dlg, r));
    li.appendChild(b);
    sendsList.appendChild(li);
  }
  sendsList.hidden = shownSends === 0;
  sendsEmpty.hidden = shownSends > 0;
}

async function handleToggleHideActiveRoute() {
  const r = getActiveRoute();
  const me = getCurrentIdentity();
  if (!r || !me.isAdmin || r.source !== 'cloud' || !isCloudReady()) return;
  const nextHidden = !r.isHidden;
  try {
    await adminSetRouteHidden(r.id, nextHidden);
    r.isHidden = nextHidden;
    renderClimbView();
    renderRouteLists();
    showToast(nextHidden ? t('admin.routeHiddenToast') : t('admin.routeUnhiddenToast'), 2000);
  } catch (err) {
    console.warn('Admin toggle hide failed:', err);
    showToast(t('toast.deleteFailed'), 2400);
  }
}

async function handleDeleteActiveRoute() {
  if (state.isDeleting) return;
  const r = getActiveRoute();
  if (!r || !canEditRoute(r)) return;
  const ok = await confirmAction({
    title: t('confirm.deleteClimbTitle'),
    desc: t('confirm.deleteClimbDesc', { name: r.name }),
    okLabel: t('confirm.deleteOk'),
    cancelLabel: t('confirm.keep'),
  });
  if (!ok) return;

  state.isDeleting = true;
  try {
    // FIX-9 & BUG-H7: Await cloud delete BEFORE mutating local catalog so failed deletes roll back cleanly!
    if (r.source === 'cloud') {
      if (!isVerifiedCloudUser() || !isCloudReady()) {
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
    if (state.projects.includes(r.id)) {
      state.projects = state.projects.filter((id) => id !== r.id);
      saveGuestProfile();
    }
    rebuildRouteIndex();
    rebuildHoldUsageMap();
    saveLocalRoutes();
    showToast(t('toast.deletedClimb', { name: r.name }));
    if (state.activeRouteId === r.id) {
      enterBrowseMode({ flyToCurrentWall: true, refreshList: true });
    } else {
      renderRouteLists();
    }
  } finally {
    state.isDeleting = false;
  }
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

function positionCategoryTabThumb(instant = false) {
  const bar = document.getElementById('category-tablist');
  const thumb = document.getElementById('category-tab-thumb');
  const target = document.getElementById(state.activeTab === 'gym' ? 'tab-gym' : 'tab-custom');
  if (!bar || !thumb) return;
  if (!target || target.offsetWidth <= 0) {
    thumb.style.opacity = '0';
    return;
  }
  thumb.classList.toggle('is-instant', Boolean(instant || prefersReducedMotion()));
  thumb.style.opacity = '1';
  thumb.style.width = `${target.offsetWidth}px`;
  thumb.style.transform = `translate3d(${target.offsetLeft}px, 0, 0)`;
  if (instant) {
    requestAnimationFrame(() => thumb.classList.remove('is-instant'));
  }
}

function activateCategoryTab(targetId, instant = false) {
  const valid = targetId === 'gym' ? 'gym' : 'custom';
  const prev = state.activeTab;
  state.activeTab = valid;
  // Custom FIRST (main), Official (gym) SECOND!
  const pairs = [
    ['custom', document.getElementById('tab-custom'), document.getElementById('panel-custom')],
    ['gym',    document.getElementById('tab-gym'),    document.getElementById('panel-gym')],
  ];
  let activePanel = null;
  for (const [id, tab, panel] of pairs) {
    const selected = id === valid;
    tab?.setAttribute('aria-selected', String(selected));
    if (selected) {
      activePanel = panel;
      panel?.removeAttribute('hidden');
    } else {
      panel?.setAttribute('hidden', 'until-found');
    }
  }
  if (!instant && prev !== valid && activePanel) {
    animatePaneSwap(activePanel, valid === 'gym' ? 'next' : 'prev');
  }
  updateBrowseHeaderSummary();
  positionCategoryTabThumb(instant);
}

function initCategoryTabs() {
  const tablist = document.getElementById('category-tablist');
  // Custom FIRST (main), Official (gym) SECOND!
  const items = [
    { id: 'custom', tab: document.getElementById('tab-custom'), panel: document.getElementById('panel-custom') },
    { id: 'gym',    tab: document.getElementById('tab-gym'),    panel: document.getElementById('panel-gym') },
  ];
  for (const item of items) {
    item.tab?.addEventListener('click', () => { haptic(6); activateCategoryTab(item.id, false); });
    item.panel?.addEventListener('beforematch', () => activateCategoryTab(item.id, true));
  }
  wireTabKeyboardNav(tablist, items.map((i) => i.tab), (idx) => activateCategoryTab(items[idx].id, false));
}

function activateProfileTab(tabId, instant = false) {
  const prev = state.profileTab;
  state.profileTab = tabId === 'settings' ? 'settings' : 'logbook';
  const isSettings = state.profileTab === 'settings';
  const logBtn = document.getElementById('ptab-logbook');
  const setBtn = document.getElementById('ptab-settings');
  const logPane = document.getElementById('ppanel-logbook');
  const setPane = document.getElementById('ppanel-settings');
  logBtn.setAttribute('aria-selected', String(!isSettings));
  setBtn.setAttribute('aria-selected', String(isSettings));
  logPane.hidden = isSettings;
  setPane.hidden = !isSettings;

  if (!instant && prev !== state.profileTab) {
    animatePaneSwap(isSettings ? setPane : logPane, isSettings ? 'next' : 'prev');
  }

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
  } else {
    requestAnimationFrame(() => activateProgressMode(state.logbookProgressMode, true));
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

function positionProgressModeThumb(instant = false) {
  const bar = document.getElementById('progress-mode-bar');
  const thumb = document.getElementById('progress-mode-thumb');
  const btnMap = {
    grades: document.getElementById('pmode-grades'),
    walls: document.getElementById('pmode-walls'),
    calendar: document.getElementById('pmode-calendar'),
  };
  const target = btnMap[state.logbookProgressMode] || btnMap.grades;
  if (!bar || !thumb) return;
  if (!target || target.offsetWidth <= 0) {
    thumb.style.opacity = '0';
    return;
  }
  thumb.classList.toggle('is-instant', Boolean(instant || prefersReducedMotion()));
  thumb.style.opacity = '1';
  thumb.style.transform = `translate3d(${target.offsetLeft}px, 0, 0) scaleX(${target.offsetWidth})`;
  if (instant) {
    requestAnimationFrame(() => thumb.classList.remove('is-instant'));
  }
}

function activateProgressMode(mode, instant = false) {
  const order = ['grades', 'walls', 'calendar'];
  const prevIdx = Math.max(0, order.indexOf(state.logbookProgressMode));
  const valid = order.includes(mode) ? mode : 'grades';
  const nextIdx = order.indexOf(valid);
  const changed = state.logbookProgressMode !== valid;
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
  for (const k of order) {
    btns[k]?.setAttribute('aria-selected', String(k === valid));
    if (panes[k]) panes[k].hidden = k !== valid;
  }
  if (!instant && changed) {
    animatePaneSwap(panes[valid], nextIdx >= prevIdx ? 'next' : 'prev');
  }
  if (valid === 'calendar') renderMonthlyCalendar();
  if (valid === 'walls') animateWallProgressRings();

  // Position crisp hairline editorial underline under active tab
  positionProgressModeThumb(instant);
}

function openProfileModal(tabId = 'logbook', { focusName = false } = {}) {
  dirtyViews.accountStats = false;
  renderAccountUI();
  syncPreferencesUI();
  activateProfileTab(tabId, true);
  const dlg = document.getElementById('account-modal');
  openModalSafe(dlg);
  positionProgressModeThumb(true);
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
    b.style.background = formatAvatarBackground(c.hex);
    b.dataset.badgeColor = c.hex;
    b.setAttribute('aria-label', t('settings.badgeColorOptAria', { name: getBadgeColorName(c.id) }));
    b.title = getBadgeColorName(c.id);
    b.addEventListener('click', () => applyBadgeChange({ avatarColor: c.hex, useGooglePhoto: false }));
    colorHost.appendChild(b);
  }

  // Favorite 7 icons inline for effortless 1-tap selection
  iconHost.innerHTML = '';
  for (const ic of BADGE_ICONS.filter((x) => x.fav)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'badge-icon-opt';
    b.dataset.badgeIcon = ic.id;
    b.setAttribute('aria-label', t('settings.badgeIconOptAria', { name: getBadgeIconName(ic.id) }));
    b.title = getBadgeIconName(ic.id);
    b.innerHTML = ic.svg ? ic.svg : 'Aa';
    b.addEventListener('click', () => applyBadgeChange({ avatarIcon: ic.id, useGooglePhoto: false }));
    iconHost.appendChild(b);
  }

  renderBadgeIconAllGrid();
}

function renderBadgeIconAllGrid() {
  const grid = document.getElementById('badge-icon-all-grid');
  if (!grid) return;
  const me = getCurrentIdentity();
  const activeIconId = resolveCanonicalBadgeIconId(me.avatarIcon);
  const cat = state.badgeIconCat || 'all';
  grid.innerHTML = '';
  for (const ic of BADGE_ICONS) {
    if (cat !== 'all' && ic.cat !== cat) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'badge-icon-opt badge-icon-btn';
    b.dataset.badgeIcon = ic.id;
    b.setAttribute('aria-pressed', String(ic.id === activeIconId));
    b.setAttribute('aria-label', t('settings.badgeIconOptAria', { name: getBadgeIconName(ic.id) }));
    b.title = getBadgeIconName(ic.id);
    b.innerHTML = ic.svg ? ic.svg : 'Aa';
    b.addEventListener('click', () => applyBadgeChange({ avatarIcon: ic.id, useGooglePhoto: false }));
    grid.appendChild(b);
  }
  for (const cb of document.querySelectorAll('#badge-icon-cats [data-icon-cat]')) {
    cb.setAttribute('aria-pressed', String(cb.dataset.iconCat === cat));
  }
}

function renderBadgeCustomizerState() {
  const me = getCurrentIdentity();
  const activeIconId = resolveCanonicalBadgeIconId(me.avatarIcon);
  const normCurrent = String(me.avatarColor || '').toUpperCase();
  for (const b of document.querySelectorAll('#badge-color-picker [data-badge-color]')) {
    b.setAttribute('aria-pressed', String(String(b.dataset.badgeColor || '').toUpperCase() === normCurrent));
  }
  for (const b of document.querySelectorAll('#badge-icon-picker [data-badge-icon], #badge-icon-all-grid [data-badge-icon]')) {
    b.setAttribute('aria-pressed', String(b.dataset.badgeIcon === activeIconId));
  }

  // Sync progressive custom 2-stop gradient inputs
  const parsed = parseAvatarColor(me.avatarColor);
  const c1El = document.getElementById('badge-grad-c1');
  const c2El = document.getElementById('badge-grad-c2');
  if (c1El && document.activeElement !== c1El) c1El.value = parsed.c1;
  if (c2El && document.activeElement !== c2El) c2El.value = parsed.c2 || parsed.c1;
  for (const ab of document.querySelectorAll('#badge-grad-angles [data-grad-angle]')) {
    ab.setAttribute('aria-pressed', String(Number(ab.dataset.gradAngle) === parsed.angle));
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

function syncWallDimSliderUI() {
  const row = document.getElementById('pref-wall-dim-row');
  const slider = document.getElementById('pref-wall-dim');
  const out = document.getElementById('pref-wall-dim-val');
  const effectivePct = state.spotlight ? normalizeWallDim(state.prefs.wallDim, DEFAULT_WALL_DIM) : 0;
  if (slider) {
    slider.value = String(effectivePct);
    slider.style.setProperty('--attr-min', slider.min || '0');
    slider.style.setProperty('--attr-max', slider.max || '100');
    slider.style.setProperty('--control-value', String(effectivePct));
    slider.setAttribute('aria-valuetext', effectivePct === 0 ? `${t('settings.wallDimOff')} (0%)` : `${effectivePct}%`);
  }
  if (out) {
    out.textContent = effectivePct === 0 ? t('settings.wallDimOff') : `${effectivePct}%`;
  }
  if (row) {
    row.classList.toggle('is-dim-off', effectivePct === 0);
  }
  syncClimbDimToggleUI();
}

function syncClimbDimToggleUI() {
  const isOn = Boolean(state.spotlight && normalizeWallDim(state.prefs.wallDim, DEFAULT_WALL_DIM) > 0);
  const popLbl = document.getElementById('pop-spotlight-label');
  if (popLbl) popLbl.textContent = isOn ? t('hud.brightenWall') : t('hud.dimWall');
  const tip = isOn ? t('hud.brightenWall') : t('hud.dimWall');
  for (const id of ['mobile-dim-orb', 'desk-dim-orb']) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    btn.setAttribute('aria-pressed', String(isOn));
    btn.setAttribute('aria-label', tip);
    btn.title = tip;
  }
}

function toggleWallDimming({ announceToast = false } = {}) {
  haptic(8);
  state.spotlight = !state.spotlight;
  if (state.spotlight && normalizeWallDim(state.prefs.wallDim, DEFAULT_WALL_DIM) <= 0) {
    state.prefs.wallDim = ENABLED_WALL_DIM;
  }
  state.prefs.spotlight = state.spotlight;
  savePrefs();
  syncPreferencesUI();
  redrawAllPanels();
  if (renderer && scene && camera && state.viewMode !== 'flat' && !webglContextLost) {
    renderer.render(scene, camera);
  }
  syncClimbDimToggleUI();
  for (const id of ['mobile-dim-orb', 'desk-dim-orb']) {
    replayAnimClass(document.getElementById(id), 'is-bulb-popping', 260);
  }
  if (announceToast) {
    const promptEl = document.getElementById('send-share-prompt');
    if (!promptEl || !isPopoverOpen(promptEl)) {
      showToast(state.spotlight ? t('toast.wallDimOn') : t('toast.wallDimOff'), 1400);
    }
  }
}

function syncPreferencesUI() {
  for (const b of document.querySelectorAll('#grade-scale-control button')) {
    b.setAttribute('aria-pressed', String(b.dataset.gradeScale === state.prefs.gradeScale));
  }
  const solidCb = document.getElementById('pref-solid-ui');
  if (solidCb) solidCb.checked = Boolean(state.prefs.solidSurface);
  const sp = document.getElementById('pref-spotlight');
  if (sp) sp.checked = Boolean(state.spotlight);
  syncWallDimSliderUI();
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
  const privCb = document.getElementById('pref-private-logbook');
  if (privCb) {
    privCb.checked = Boolean(getCurrentIdentity().privateLogbook);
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
    const clean = raw || state.cloudUser.googleName || t('profile.climberFallback');
    state.cloudUser = { ...state.cloudUser, displayName: clean, heightCm: nextHeight };
  } else {
    state.guestProfile.name = raw;
  }
  saveGuestProfile();

  const me = getCurrentIdentity();
  if (isCloudReady() && me.isVerifiedCloud && !me.isBanned) {
    const session = await ensureCloudAuth();
    if (session) state.authSession = session;
    if (state.authSession) {
      await saveUserProfileToCloud({
        displayName: me.name,
        avatarColor: me.avatarColor,
        avatarIcon: me.avatarIcon,
        useGooglePhoto: me.useGooglePhoto,
        heightCm: me.heightCm,
        privateLogbook: me.privateLogbook,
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

  if (isCloudReady() && me.isVerifiedCloud && !me.isBanned) {
    batchUpdateOwnedRoutesAuthor(state.routes, {
      setterName: me.name,
      setterPhoto: me.photo,
      setterAvatarColor: me.avatarColor,
      setterAvatarIcon: me.avatarIcon,
    }).catch(() => {});

    // Backfill unpublished sends ONLY when private logbook is OFF
    if (!me.privateLogbook) {
      const unpublished = Object.entries(state.ascents)
        .filter(([, a]) => a && typeof a === 'object' && (a.status === 'top' || a.status === 'zone') && !a._sendPublished)
        .slice(0, 12);
      for (const [rid, a] of unpublished) {
        const r = getRouteById(rid);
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
}

/** Complete shared-device / sign-out / account-switch user-state wipe (SEC-C2) */
function wipeAllUserScopedState({ clearLocalRoutes = true } = {}) {
  state.authGeneration += 1;
  clearTimeout(badgeSyncDebounceTimer);
  badgeSyncDebounceTimer = null;
  ascentOpQueues.clear();
  state.ascentOpSeq.clear();
  clearCloudSessionCaches();
  clearSetterDraftFromSession();

  state.ascents = Object.create(null);
  state.ascentsSyncMeta = { uid: '', lastSyncAtMs: 0 };
  state.projects = [];
  state.crewUids = [];
  state.profileCache.clear();
  state.routeMyRank.clear();
  state.holdReports = [];
  state.bannedUsers = [];
  state.logbookFilter = 'auto';
  state.logbookGradeFilter = null;
  state.logbookWallFilter = null;
  state.logbookMedalFilter = null;
  state.guestProfile = {
    uid: 'guest_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    name: '',
    avatarColor: '#1F7AE0',
    avatarIcon: 'initials',
    useGooglePhoto: false,
    privateLogbook: false,
    heightCm: null,
  };

  const adminBadge = document.getElementById('admin-reports-badge');
  if (adminBadge) {
    adminBadge.hidden = true;
    adminBadge.textContent = '';
  }

  if (clearLocalRoutes) {
    state.routes = state.routes.filter((r) => r.source !== 'local');
    rebuildRouteIndex();
    rebuildHoldUsageMap();
    try { localStorage.removeItem(ROUTES_KEY); } catch (_) {}
  }

  try {
    localStorage.removeItem(ASCENTS_KEY);
    localStorage.removeItem(GUEST_KEY);
  } catch (_) {}
}

function hasLocalGuestDataToMerge() {
  const hasAscents = Object.values(state.ascents).some((a) => a && (a.status === 'top' || a.status === 'zone'));
  const hasLocalMeta = state.projects.length > 0 || state.crewUids.length > 0 || Boolean((state.guestProfile.name || '').trim());
  return hasAscents || hasLocalMeta;
}

async function triggerGoogleLinkFlow() {
  const iab = detectInAppBrowser();
  if (iab) {
    showToast(t('toast.inAppBrowserGoogle', { app: iab }), 4600, { allowOverModal: true });
    return;
  }

  // SEC-H7: On shared / gym devices with local guest data, ask whether to merge or start fresh!
  // Defer any local wipe until Google OAuth succeeds so Escape / popup close NEVER loses guest sends.
  let wantCleanSignIn = false;
  if (!isVerifiedCloudUser() && hasLocalGuestDataToMerge()) {
    const choice = await confirmAction({
      title: t('auth.mergeChoiceTitle'),
      desc: t('auth.mergeChoiceDesc'),
      okLabel: t('auth.mergeKeepBtn'),
      cancelLabel: t('auth.mergeCleanBtn'),
      tone: 'primary',
      stacked: true,
      returnDetail: true,
    });
    if (choice === 'abort') return;
    wantCleanSignIn = choice === 'cancel';
  }

  const preferredNickname = wantCleanSignIn ? '' : (state.guestProfile.name || '').trim();
  if (wantCleanSignIn) {
    try { sessionStorage.setItem('open_climb_clean_signin_v1', '1'); } catch (_) {}
  }
  isMergingGoogleAccount = true;
  try {
    const res = await linkOrSignInWithGoogle({
      preferredNickname,
      avatarColor: wantCleanSignIn ? '' : state.guestProfile.avatarColor,
      avatarIcon: wantCleanSignIn ? '' : state.guestProfile.avatarIcon,
      useGooglePhoto: wantCleanSignIn ? false : state.guestProfile.useGooglePhoto,
      heightCm: wantCleanSignIn ? null : state.guestProfile.heightCm,
      privateLogbook: wantCleanSignIn ? false : state.guestProfile.privateLogbook,
    });
    if (res?.user) {
      try { sessionStorage.removeItem('open_climb_clean_signin_v1'); } catch (_) {}
      if (wantCleanSignIn) {
        wipeAllUserScopedState({ clearLocalRoutes: true });
      }
      isMergingGoogleAccount = false;
      await handleAuthSessionChange(res.user);
      syncMyPublicProfileQuietly();
      if (res.user.isBanned) {
        showToast(t('auth.bannedNotice'), 4200, { allowOverModal: true });
      } else {
        const msg = res.mode === 'linked'
          ? t('toast.googleLinked', { name: res.user.displayName })
          : res.mode === 'merged'
            ? t('toast.googleMerged', { name: res.user.displayName })
            : t('toast.googleSignedIn', { name: res.user.displayName });
        showToast(msg, 2800, { allowOverModal: true });
      }
    }
  } catch (err) {
    try { sessionStorage.removeItem('open_climb_clean_signin_v1'); } catch (_) {}
    if (err.code === 'auth/popup-closed-by-user') return;
    if (err.code === 'auth/popup-blocked') {
      showToast(t('auth.popupBlockedHint'), 4200, { allowOverModal: true });
      return;
    }
    if (err.code === 'auth/in-app-browser') {
      showToast(t('toast.inAppBrowserGoogle', { app: err.inAppBrowser || t('common.inAppBrowser') }), 4600, { allowOverModal: true });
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

  const adminStudioGroup = document.getElementById('admin-studio-group');
  if (adminStudioGroup) adminStudioGroup.hidden = !me.isAdmin;
  const shareProfBtn = document.getElementById('profile-share-qr-btn');
  if (shareProfBtn) shareProfBtn.hidden = !(isCloudReady() && me.isVerifiedCloud);
  const privCb = document.getElementById('pref-private-logbook');
  if (privCb) privCb.checked = Boolean(me.privateLogbook);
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
  const guestUserSvg = (!user && !me.hasCustomName && (!me.avatarIcon || me.avatarIcon === 'initials'))
    ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
    : '';
  renderAvatarBadge(topAvatar, { ...badgeSpec, fallbackChar: me.hasCustomName ? me.name.charAt(0).toUpperCase() : '', fallbackSvg: guestUserSvg });
  renderAvatarBadge(modalAvatar, { ...badgeSpec, fallbackSvg: guestUserSvg });
  const idBand = document.getElementById('editorial-identity-band');
  if (idBand) {
    const glowHex = parseAvatarColor(me.avatarColor || deterministicBadgeColor(me.name)).c1;
    idBand.style.setProperty('--id-glow', glowHex);
  }

  if (user) {
    const firstWord = (me.name || t('profile.climberFallback')).split(/[\s\u3000]+/)[0];
    topLabel.textContent = firstWord;
    modalName.textContent = me.name;
    statusText.textContent = me.isBanned
      ? t('auth.bannedNotice')
      : (me.isAdmin ? t('profile.statusAdmin') : t('profile.statusSynced'));
    statusText.classList.toggle('is-live', !me.isBanned);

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

    statusText.textContent = t('profile.statusLocal');
    statusText.classList.remove('is-live');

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
    btn.className = `pyramid-row ${g.cls}`;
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

function animateWallProgressRings() {
  const rings = document.querySelectorAll('#wall-coverage-grid .wall-ring-visual');
  if (!rings.length) return;
  if (prefersReducedMotion()) {
    for (const r of rings) r.style.setProperty('--ring-val', r.dataset.targetVal || '0');
    return;
  }
  for (const r of rings) r.style.setProperty('--ring-val', '0');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      for (const r of rings) r.style.setProperty('--ring-val', r.dataset.targetVal || '0');
    });
  });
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
  const isAdm = getCurrentIdentity().isAdmin;
  for (const s of sectors) {
    const wallRoutes = state.routes.filter((r) => (!r.isHidden || isAdm) && routeMatchesWall(r, s.key));
    const total = wallRoutes.length;
    const topped = wallRoutes.filter((r) => getAscentStatus(r.id) === 'top').length;
    const zoned = wallRoutes.filter((r) => getAscentStatus(r.id) === 'zone').length;
    const pct = total > 0 ? Math.min(100, Math.round((topped / total) * 100)) : 0;
    const visualPct = pct > 0 ? pct : (zoned > 0 && total > 0 ? Math.min(100, Math.round((zoned / total) * 100)) : 0);
    const isComplete = total > 0 && topped >= total;
    const isZonedOnly = pct === 0 && zoned > 0;
    const isActive = state.logbookWallFilter === s.key;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `wall-ring-btn${isComplete ? ' is-complete' : ''}`;
    btn.setAttribute('aria-pressed', String(isActive));
    const ariaTxt = t('profile.wallCovAria', { wall: getWallLabel(s.key), topped, total });
    btn.setAttribute('aria-label', ariaTxt);
    btn.innerHTML = `
      <span class="wall-ring-wrap">
        <progress class="visually-hidden" value="${visualPct}" max="100" aria-valuetext="${escapeHtml(ariaTxt)}"></progress>
        <span class="wall-ring-visual${isComplete ? ' is-complete' : (isZonedOnly ? ' is-zoned' : '')}" aria-hidden="true" data-target-val="${visualPct}" style="--ring-val:${visualPct}"></span>
        <span class="wall-ring-letter" aria-hidden="true">${s.letter}</span>
      </span>
      <span class="wall-ring-ratio">${topped}/${total}</span>
    `;
    btn.addEventListener('click', () => {
      state.logbookWallFilter = state.logbookWallFilter === s.key ? null : s.key;
      haptic(6);
      renderAccountModalStats();
    });
    host.appendChild(btn);
  }
}

/** Quiet Editorial inline clickable trophies directly under the climber's name (Zero duplicate pills!) */
function renderEditorialIdentityTrophies({ faCount, secondCount, thirdCount, flashCount }) {
  const host = document.getElementById('identity-trophies-inline');
  if (!host) return;
  const items = [
    { id: 'fa',    count: faCount,     cls: 'is-fa',     ico: 'star',  label: t('profile.trophyFa', { n: faCount }) },
    { id: '2nd',   count: secondCount, cls: 'is-silver', ico: '',      label: t('profile.trophy2nd', { n: secondCount }) },
    { id: '3rd',   count: thirdCount,  cls: 'is-bronze', ico: '',      label: t('profile.trophy3rd', { n: thirdCount }) },
    { id: 'flash', count: flashCount,  cls: 'is-flash',  ico: 'bolt',  label: t('profile.trophyFlash', { n: flashCount, s: flashCount === 1 ? '' : 'es' }) },
  ].filter((x) => x.count > 0);

  host.innerHTML = '';
  host.hidden = items.length === 0;
  if (!items.length) {
    if (state.logbookMedalFilter) state.logbookMedalFilter = null;
    return;
  }

  items.forEach((it, idx) => {
    if (idx > 0) {
      const sep = document.createElement('span');
      sep.className = 'editorial-trophy-sep';
      sep.setAttribute('aria-hidden', 'true');
      sep.textContent = '·';
      host.appendChild(sep);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `editorial-trophy-btn ${it.cls}`;
    btn.setAttribute('aria-pressed', String(state.logbookMedalFilter === it.id));
    btn.innerHTML = `${it.ico ? uiIcon(it.ico, 11) : ''}<span>${escapeHtml(it.label)}</span>`;
    btn.addEventListener('click', () => {
      state.logbookMedalFilter = state.logbookMedalFilter === it.id ? null : it.id;
      haptic(6);
      renderAccountModalStats();
    });
    host.appendChild(btn);
  });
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
  const ts = sess.tops === 1 ? '' : 's';
  const fs = sess.flashes === 1 ? '' : 'es';
  sumEl.textContent = sess.flashes > 0
    ? t('session.summary', { tops: sess.tops, ts, flashes: sess.flashes, fs, best: bestTxt })
    : t('session.summaryNoFlash', { tops: sess.tops, ts, best: bestTxt });
  wallsEl.innerHTML = sess.walls.slice(0, 6).map((w) => `<span class="soft-tag">${escapeHtml(getWallLabel(w))}</span>`).join('');
}

/** Compute clean editorial Milestone rows (2D SVG icons, zero capsule soup! IDEA-16) */
function renderMasteryBadgesShelf({ faCount, mySetRoutes }) {
  const shelf = document.getElementById('mastery-badges-shelf');
  if (!shelf) return 0;
  const isAdm = getCurrentIdentity().isAdmin;
  const visible = state.routes.filter((r) => !r.isHidden || isAdm);
  const rows = [];
  for (const wk of ['wall_A', 'wall_B', 'wall_C', 'wall_D', 'wall_E', 'wall_F']) {
    const wallGym = visible.filter((r) => routeMatchesWall(r, wk));
    if (wallGym.length >= 2 && wallGym.every((r) => getAscentStatus(r.id) === 'top')) {
      rows.push(`<div class="mastery-editorial-row is-wall"><span class="mastery-editorial-lead">${uiIcon('check', 13)}<span>${escapeHtml(t('badge.wallMaster', { wall: getWallLabel(wk) }))}</span></span></div>`);
    }
  }
  for (const g of GRADES) {
    const gRoutes = visible.filter((r) => r.gradeIndex === g.idx);
    if (gRoutes.length >= 2 && gRoutes.every((r) => getAscentStatus(r.id) === 'top')) {
      rows.push(`<div class="mastery-editorial-row is-gold"><span class="mastery-editorial-lead">${uiIcon('crown', 13)}<span>${escapeHtml(t('badge.gradeMaster', { grade: g.short }))}</span></span></div>`);
    }
  }
  if (faCount >= 3) {
    rows.push(`<div class="mastery-editorial-row is-gold"><span class="mastery-editorial-lead">${uiIcon('star', 13)}<span>${escapeHtml(t('badge.faHunter', { n: faCount }))}</span></span></div>`);
  }
  const setSends = (mySetRoutes || []).reduce((acc, r) => acc + Number(r.topCount || 0), 0);
  if (setSends >= 5) {
    rows.push(`<div class="mastery-editorial-row is-setter"><span class="mastery-editorial-lead">${uiIcon('diamond', 11)}<span>${escapeHtml(t('badge.popularSetter', { n: setSends }))}</span></span></div>`);
  }
  shelf.innerHTML = rows.join('');
  shelf.hidden = rows.length === 0;
  return rows.length;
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
  if (daysEl) daysEl.textContent = t('calendar.daysThisMonth', { n: dayCounts.size, s: dayCounts.size === 1 ? '' : 's' });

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
        handoffModal(dlg, () => openClimberModal(uid, prof, { returnTo: 'profile' }));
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
  const isAdm = me.isAdmin;

  for (const [rid, v] of Object.entries(state.ascents)) {
    if (!v || (v.status !== 'top' && v.status !== 'zone')) continue;
    const rawRoute = state.routes.find((r) => r.id === rid) || null;
    const route = rawRoute && (!rawRoute.isHidden || isAdm) ? rawRoute : null;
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

  // Quiet Editorial Inline Trophies, Today's Session, Collapsible Milestones & Crew
  renderEditorialIdentityTrophies({ faCount, secondCount, thirdCount, flashCount });
  renderTodaySessionCard();
  const milestoneCount = renderMasteryBadgesShelf({ faCount, mySetRoutes }) || 0;
  renderCrewCard();
  const achTotal = milestoneCount + state.crewUids.length;
  const achBlock = document.getElementById('editorial-ach-block');
  const achCountEl = document.getElementById('editorial-ach-count');
  if (achBlock) achBlock.hidden = achTotal === 0;
  if (achCountEl) achCountEl.textContent = t('profile.achievementsCount', { n: achTotal });

  // Unified Progress Card (Grades · Walls A–F Rings · Calendar)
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

  // Sync Quiet 1-Menu Collection Filter Trigger + Popover Options
  const projCount = state.projects.filter((pid) => state.routes.some((r) => r.id === pid && (!r.isHidden || isAdm))).length;
  const filterCounts = {
    top: tops,
    project: projCount,
    podium: totalPodiums,
    zone: zones,
    set: mySetRoutes.length,
    all: sentEntries.length,
  };
  const filterNames = {
    top: t('profile.filterTop'),
    project: t('browse.filterProjects'),
    podium: t('profile.filterPodium'),
    zone: t('profile.filterZone'),
    set: t('profile.filterSet'),
    all: t('profile.filterAll'),
  };
  const podChip = document.getElementById('log-filter-podium-btn');
  if (podChip) podChip.hidden = totalPodiums === 0;
  const filterTriggerLbl = document.getElementById('logbook-filter-label');
  const filterTriggerCnt = document.getElementById('logbook-filter-count');
  if (filterTriggerLbl) filterTriggerLbl.textContent = filterNames[state.logbookFilter] || t('profile.filterTop');
  if (filterTriggerCnt) filterTriggerCnt.textContent = String(filterCounts[state.logbookFilter] ?? 0);
  for (const b of document.querySelectorAll('#logbook-filter-bar [data-log-filter]')) {
    const fk = b.dataset.logFilter;
    b.setAttribute('aria-pressed', String(fk === state.logbookFilter));
    const cntEl = b.querySelector('[data-filter-count]');
    if (cntEl) cntEl.textContent = String(filterCounts[fk] ?? 0);
  }
  const sortLabels = {
    recent: t('profile.colSort.recent'),
    hardest: t('profile.colSort.hardest'),
    wall: t('profile.colSort.wall'),
    podiums: t('profile.colSort.podiums'),
  };
  const sortLblEl = document.getElementById('collection-sort-label');
  if (sortLblEl) sortLblEl.textContent = sortLabels[state.logbookSort] || t('profile.colSort.recent');

  // Active Cross-Filter Banner (Grade / Wall / Trophy)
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

  // Progressive Collapsible Search Toggle (0px search input until tapped!)
  const searchToggle = document.getElementById('logbook-search-toggle');
  const searchWrap = document.getElementById('logbook-search-wrap');
  const searchInput = document.getElementById('logbook-search-input');
  const totalActivityCount = sentEntries.length + mySetRoutes.length + projCount;
  const canSearch = totalActivityCount >= 4;
  if (searchToggle) searchToggle.hidden = !canSearch;
  if (!canSearch && state.logbookSearchOpen) {
    state.logbookSearchOpen = false;
    setOpenAttr(searchWrap, false);
    searchToggle?.setAttribute('aria-expanded', 'false');
    if (state.logbookSearch) {
      state.logbookSearch = '';
      if (searchInput) searchInput.value = '';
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
      .map((pid) => state.routes.find((r) => r.id === pid && (!r.isHidden || isAdm)))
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
          rid: item.rid,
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
      return String(x.name || '').toLowerCase().includes(q) || wName.includes(q) || gTxt.includes(q) || String(x.setterName || '').toLowerCase().includes(q);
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
    let tagHtml = `${uiIcon('diamond', 9)}<span>${escapeHtml(t('ascent.zoned'))}</span>`;
    if (item.archived) {
      tagCls = '';
      tagHtml = `<span>${escapeHtml(t('ascent.archived'))}</span>`;
    } else if (item.kind === 'project') {
      tagCls = 'is-proj';
      tagHtml = `${uiIcon('bookmark', 10)}<span>${escapeHtml(t('browse.filterProjects'))}</span>`;
    } else if (item.kind === 'set') {
      tagCls = '';
      tagHtml = `<span>${escapeHtml(t('profile.filterSet'))}</span>`;
    } else if (item.kind === 'top') {
      if (item.podiumRank >= 1 && item.podiumRank <= 3) {
        tagCls = `is-medal-${item.podiumRank}`;
        const lead = item.podiumRank === 1 ? uiIcon('star', 11) : '';
        const fl = item.flash ? ` · ${uiIcon('bolt', 11)}` : '';
        tagHtml = `${lead}<span>${escapeHtml(formatPodiumLabel(item.podiumRank, { short: true }))}</span>${fl}`;
      } else if (item.flash) {
        tagCls = 'is-flash';
        tagHtml = `${uiIcon('bolt', 11)}<span>${escapeHtml(t('ascent.flashPill'))}</span>`;
      } else {
        tagCls = 'is-top';
        tagHtml = `${uiIcon('check', 11)}<span>${escapeHtml(t('ascent.topped'))}</span>`;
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
      <span class="route-row-trail">
        <span class="row-inline-meta ${tagCls}">${tagHtml}</span>
        ${item.route ? uiIcon('chevR', 13) : ''}
      </span>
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
      sh.innerHTML = uiIcon('qrCode', 15);
      sh.addEventListener('click', (e) => {
        e.stopPropagation();
        handoffModal(dlg, () => openRouteShareModal(item.route, { returnTo: 'profile' }));
      });
      wrap.appendChild(sh);
    }

    // Allow untopping / clearing archived (deleted or hidden) climbs directly from Logbook!
    if (item.archived && item.rid && (item.kind === 'top' || item.kind === 'zone')) {
      const isTop = item.kind === 'top';
      const ut = document.createElement('button');
      ut.type = 'button';
      ut.className = 'row-untop-btn';
      const ariaLbl = isTop
        ? t('ascent.untopArchivedAria', { name: item.name })
        : t('ascent.removeArchivedAria', { name: item.name });
      ut.setAttribute('aria-label', ariaLbl);
      ut.title = ariaLbl;
      ut.innerHTML = `${uiIcon('x', 13)}<span>${escapeHtml(isTop ? t('ascent.untopShort') : t('ascent.removeShort'))}</span>`;
      ut.addEventListener('click', (e) => {
        e.stopPropagation();
        clearArchivedAscent(item.rid, item);
      });
      wrap.appendChild(ut);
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
    app: 'B-River 3D',
    version: 12,
    exportedAt: new Date().toISOString(),
    profile: state.guestProfile,
    prefs: state.prefs,
    ascents: state.ascents,
    localRoutes: state.routes.filter((r) => r.source === 'local'),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `b-river-logbook-${new Date().toISOString().slice(0, 10)}.json`);
  showToast(t('toast.exportedJson'), 2200, { allowOverModal: true });
}

async function importLogbookJsonFile(file) {
  if (!file) return;
  // Cap backup file size to 1 MB to protect phone memory & localStorage quota (CLI-H2)
  if (file.size > 1024 * 1024) {
    showToast(t('toast.importTooLarge'), 2800, { allowOverModal: true });
    return;
  }
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data) || (!data.ascents && !data.localRoutes)) {
      throw new Error(t('toast.invalidBackup'));
    }
    if (data.ascents && typeof data.ascents === 'object' && !Array.isArray(data.ascents)) {
      const incoming = (data.ascents.items && typeof data.ascents.items === 'object' && !Array.isArray(data.ascents.items))
        ? data.ascents.items
        : data.ascents;
      let ascImported = 0;
      for (const [rid, val] of Object.entries(incoming)) {
        if (ascImported >= 500) break;
        if (FORBIDDEN_OBJ_KEYS.has(rid) || !isValidDocId(rid)) continue;
        const clean = sanitizeAscentRecord(val, rid);
        if (clean && (clean.status === 'top' || clean.status === 'zone')) {
          clean._dirty = true;
          clean._syncedUid = '';
          state.ascents[rid] = clean;
          ascImported++;
        }
      }
      saveLocalAscents();
    }
    if (Array.isArray(data.localRoutes)) {
      const existingIds = new Set(state.routes.map((r) => r.id));
      let routeImported = 0;
      for (const r of data.localRoutes) {
        if (routeImported >= 50) break;
        const cleanR = sanitizeRouteRecord(r, { forceSource: 'local' });
        if (cleanR && !existingIds.has(cleanR.id)) {
          // Imported routes stay strictly local-only unless explicitly published by the user (CLI-H2)
          cleanR._localOnly = true;
          state.routes.push(cleanR);
          existingIds.add(cleanR.id);
          routeImported++;
        }
      }
      state.routes = sortRoutes(state.routes);
      rebuildRouteIndex();
      rebuildHoldUsageMap();
      saveLocalRoutes();
    }
    renderRouteLists();
    renderAccountUI();
    if (state.appMode === 'climb') renderClimbView();
    if (isVerifiedCloudUser() && isCloudReady()) {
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
  const activeGoogleUser = state.cloudUser;
  wipeAllUserScopedState({ clearLocalRoutes: true });
  try { localStorage.removeItem(LAST_WALL_KEY); } catch (_) {}

  // MED-6: For signed-in Google users, immediately restore synced profile & lists instead of leaving them blank!
  if (activeGoogleUser) {
    state.guestProfile.avatarColor = activeGoogleUser.avatarColor || '#1F7AE0';
    state.guestProfile.avatarIcon = activeGoogleUser.avatarIcon || 'initials';
    state.guestProfile.useGooglePhoto = Boolean(activeGoogleUser.useGooglePhoto);
    state.guestProfile.privateLogbook = Boolean(activeGoogleUser.privateLogbook);
    state.guestProfile.heightCm = activeGoogleUser.heightCm ?? null;
    state.projects = Array.isArray(activeGoogleUser.projects) ? [...activeGoogleUser.projects] : [];
    state.crewUids = Array.isArray(activeGoogleUser.crewUids) ? [...activeGoogleUser.crewUids] : [];
    saveGuestProfile();
  }

  loadInitialRoutes();
  if (isCloudReady()) {
    const fresh = await fetchCloudRoutes({ force: true });
    mergeCloudRoutes(fresh);
    if (activeGoogleUser) {
      const cloudAsc = await fetchUserAscents(activeGoogleUser.uid, { sinceMs: 0 });
      state.ascents = Object.assign(Object.create(null), cloudAsc);
      state.ascentsSyncMeta = { uid: activeGoogleUser.uid, lastSyncAtMs: Date.now() };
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
  const prevUid = state.cloudUser?.uid || state.authSession?.uid || '';
  const nextUid = (session && !session.isAnonymous) ? session.uid : '';

  // Complete deferred clean sign-in wipe if returning from same-site redirect
  if (nextUid) {
    let pendingClean = false;
    try {
      pendingClean = sessionStorage.getItem('open_climb_clean_signin_v1') === '1';
      if (pendingClean) sessionStorage.removeItem('open_climb_clean_signin_v1');
    } catch (_) {}
    if (pendingClean) {
      wipeAllUserScopedState({ clearLocalRoutes: true });
    }
  }

  // SEC-C2: If signing out or switching to a DIFFERENT Google account, wipe all prior user state!
  if (prevUid && prevUid !== nextUid) {
    wipeAllUserScopedState({ clearLocalRoutes: true });
  }

  state.authSession = (session && !session.isAnonymous) ? session : null;
  state.cloudUser = state.authSession;
  const authGen = state.authGeneration;

  if (state.cloudUser) {
    if (state.cloudUser.avatarColor) state.guestProfile.avatarColor = state.cloudUser.avatarColor;
    if (state.cloudUser.avatarIcon) state.guestProfile.avatarIcon = state.cloudUser.avatarIcon;
    if (typeof state.cloudUser.useGooglePhoto === 'boolean') state.guestProfile.useGooglePhoto = state.cloudUser.useGooglePhoto;
    if (typeof state.cloudUser.privateLogbook === 'boolean') state.guestProfile.privateLogbook = state.cloudUser.privateLogbook;
    if (state.cloudUser.heightCm != null) state.guestProfile.heightCm = state.cloudUser.heightCm;
    const cloudProjs = Array.isArray(state.cloudUser.projects) ? state.cloudUser.projects : [];
    const cloudCrew = Array.isArray(state.cloudUser.crewUids) ? state.cloudUser.crewUids : [];
    const mergedProjs = [...new Set([...cloudProjs, ...state.projects])].slice(0, 50);
    const mergedCrew = [...new Set([...cloudCrew, ...state.crewUids])].slice(0, 15);
    const listsAddedLocal = mergedProjs.length > cloudProjs.length || mergedCrew.length > cloudCrew.length;
    state.projects = mergedProjs;
    state.crewUids = mergedCrew;
    saveGuestProfile();
    if (listsAddedLocal && isCloudReady() && !state.cloudUser.isBanned) {
      saveUserListsToCloud({
        projects: state.projects,
        crewUids: state.crewUids,
        fallbackName: getCurrentIdentity().name,
      }).catch(() => {});
    }
  }
  renderAccountUI();
  if (state.cloudUser?.isAdmin) refreshAdminReportsBadgeQuietly();
  if (!isCloudReady()) return;

  try {
    // Public catalog is always readable without login (A1)
    const cloudRoutes = await fetchCloudRoutes();
    if (authGen !== state.authGeneration) return;
    mergeCloudRoutes(cloudRoutes);

    if (state.cloudUser && !state.cloudUser.isBanned) {
      const me = getCurrentIdentity();
      const sameUid = state.ascentsSyncMeta.uid === state.cloudUser.uid;
      const sinceMs = sameUid ? Number(state.ascentsSyncMeta.lastSyncAtMs || 0) : 0;
      const cloudAscents = await fetchUserAscents(state.cloudUser.uid, { sinceMs });
      if (authGen !== state.authGeneration) return;

      // Smart Conflict Merge: preserve dirty local un-tops & feedback when newer than cloud (BUG-H7)
      const merged = Object.assign(Object.create(null), state.ascents);
      for (const [rid, cloudVal] of Object.entries(cloudAscents)) {
        if (FORBIDDEN_OBJ_KEYS.has(rid)) continue;
        const localVal = merged[rid];
        const lRank = STATUS_RANK[localVal?.status || 'none'] || 0;
        const cRank = STATUS_RANK[cloudVal?.status || 'none'] || 0;
        const localNewerDirty = Boolean(
          localVal?._dirty &&
          (!localVal._syncedUid || localVal._syncedUid === state.cloudUser.uid) &&
          toEpochMs(localVal.updatedAt) > toEpochMs(cloudVal.updatedAt)
        );
        if (localNewerDirty) {
          // Keep user's explicit offline edit (including offline un-top or feedback update) to push below!
          continue;
        }
        if (!localVal || !localVal._dirty || cRank >= lRank) {
          merged[rid] = {
            ...cloudVal,
            flash: (cloudVal.status === 'top') ? Boolean(cloudVal.flash || (localVal?._dirty && localVal.flash)) : false,
            _dirty: Boolean(localVal?._dirty && cloudVal.status === 'top' && localVal.flash && !cloudVal.flash),
            _syncedUid: state.cloudUser.uid,
          };
        }
      }

      // Push dirty local ascents (ONLY belonging to guest or THIS uid — never cross-account leak! SEC-C2)
      for (const [rid, localVal] of Object.entries(merged)) {
        if (!localVal || typeof localVal !== 'object') continue;
        if (localVal._syncedUid && localVal._syncedUid !== state.cloudUser.uid) continue;
        const cloudVal = cloudAscents[rid];
        const lRank = STATUS_RANK[localVal.status || 'none'] || 0;
        const cRank = STATUS_RANK[cloudVal?.status || 'none'] || 0;
        const isDirtyOfflineEdit = Boolean(localVal._dirty && toEpochMs(localVal.updatedAt) > toEpochMs(cloudVal?.updatedAt));
        const needsUpload =
          (localVal.status !== 'none' && (localVal._dirty || !localVal._syncedUid) &&
            (lRank > cRank || (lRank === cRank && localVal.status === 'top' && localVal.flash && !cloudVal?.flash))) ||
          isDirtyOfflineEdit;

        if (needsUpload) {
          const route = getRouteById(rid);
          if (route) {
            const res = await syncAscentToCloud(route, cloudVal?.status || 'none', localVal.status || 'none', {
              climberName: me.name,
              avatarColor: me.avatarColor,
              avatarIcon: me.avatarIcon,
              photo: me.photo,
              heightCm: me.heightCm,
              flash: Boolean(localVal.flash),
              recommend: Boolean(localVal.recommend),
              feltGrade: typeof localVal.feltGrade === 'number' ? localVal.feltGrade : null,
              videoUrl: localVal.videoUrl || '',
              betaTip: localVal.betaTip || '',
              privateLogbook: me.privateLogbook,
              allowFaClaim: route.source === 'cloud' && !me.privateLogbook,
            });
            if (authGen !== state.authGeneration) return;
            if (res) {
              merged[rid]._dirty = false;
              merged[rid]._syncedUid = state.cloudUser.uid;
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

      if (authGen !== state.authGeneration) return;
      state.ascents = merged;
      state.ascentsSyncMeta = { uid: state.cloudUser.uid, lastSyncAtMs: Date.now() };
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

  const me = getCurrentIdentity();
  const isEdit = Boolean(state.editingRouteId);
  const existingForEdit = isEdit ? getRouteById(state.editingRouteId) : null;
  if (isEdit && (!existingForEdit || !canEditRoute(existingForEdit))) {
    showToast(t('toast.permissionDenied'), 2800);
    return;
  }
  const geomLocked = isEditingGeometryLocked();
  const isAdminEditingOther = Boolean(
    isEdit && existingForEdit && me.isAdmin && existingForEdit.setterUid && existingForEdit.setterUid !== me.uid
  );

  const warn = document.getElementById('save-warn-note');
  if (geomLocked) {
    warn.textContent = t('save.geometryLockedNote');
    warn.hidden = false;
  } else if (!startCount || !topCount) {
    const missingJoin = getLang() === 'ja' ? '・' : ' & ';
    const missing = [!startCount ? t('setter.toolStart') : '', !topCount ? t('setter.toolTop') : ''].filter(Boolean).join(missingJoin);
    warn.textContent = t('save.warnMissing', { missing });
    warn.hidden = false;
  } else {
    warn.hidden = true;
  }

  for (const b of document.querySelectorAll('#grade-pill-grid button')) {
    b.setAttribute('aria-pressed', String(Number(b.dataset.gradeIdx) === state.draftGradeIdx));
    b.disabled = geomLocked;
  }

  // Decision B1: Gym Tape Problem toggle is strictly Admin-only!
  const gymTapeRow = document.getElementById('save-gym-tape-row');
  const isGymCb = document.getElementById('save-is-gym-tape');
  if (gymTapeRow) gymTapeRow.hidden = !me.isAdmin;
  if (!me.isAdmin) {
    state.draftCategory = 'custom';
    isGymCb.checked = false;
  } else {
    isGymCb.checked = state.draftCategory === 'gym';
  }
  setOpenAttr(document.getElementById('tape-fields-wrap'), me.isAdmin && isGymCb.checked);

  const nameWrap = document.getElementById('save-setter-name-wrap');
  // A1: Signed-in Google users already have a profile name; guests are prompted for Google Sign-In on publish
  nameWrap.hidden = true;

  // Optional unchecked Self-FA switch for brand-new climbs by verified setters (when not private logbook)
  const selfFaRow = document.getElementById('save-claim-self-fa-row');
  const selfFaCb = document.getElementById('save-claim-self-fa');
  if (selfFaRow && selfFaCb) {
    selfFaCb.checked = false;
    selfFaRow.hidden = isEdit || !me.isVerifiedCloud;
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
      : t('auth.googleRequiredPublishDesc');

  document.getElementById('save-modal-title').textContent = isEdit ? t('save.titleUpdate') : t('save.titlePublish');
  const btn = document.getElementById('save-confirm-btn');
  btn.disabled = false;
  btn.textContent = isEdit ? t('save.btnSave') : t('save.btnPublish');

  openModalSafe(document.getElementById('save-modal'));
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

  // A1: Publishing to the shared gym catalog requires verified Google Sign-In
  if (isCloudReady() && !isVerifiedCloudUser()) {
    const signedIn = await promptGoogleAuthForAction('auth.googleRequiredPublishDesc');
    if (!signedIn) return;
  }
  if (getCurrentIdentity().isBanned) {
    showToast(t('auth.bannedNotice'), 3200, { allowOverModal: true });
    return;
  }

  state.isPublishing = true;
  const confirmBtn = document.getElementById('save-confirm-btn');
  const saveNextBtn = document.getElementById('save-and-next-btn');
  const saveBackBtn = document.getElementById('save-back-btn');
  const saveCloseBtn = document.getElementById('save-modal-close');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = t('save.btnPublishing');
  }
  if (saveNextBtn) saveNextBtn.disabled = true;
  if (saveBackBtn) saveBackBtn.disabled = true;
  if (saveCloseBtn) saveCloseBtn.disabled = true;

  try {
    const me = getCurrentIdentity();
    const isNew = !state.editingRouteId;
    const existing = state.editingRouteId ? getRouteById(state.editingRouteId) : null;
    if (!isNew && (!existing || !canEditRoute(existing))) {
      showToast(t('toast.permissionDenied'), 3000, { allowOverModal: true });
      return;
    }
    const geomLocked = isEditingGeometryLocked();
    const gInfo = getGradeInfo(geomLocked && existing ? existing.gradeIndex : state.draftGradeIdx);
    const name = rawName.slice(0, 60);
    const notes = document.getElementById('route-notes').value.trim().slice(0, 300);
    const betaUrl = sanitizeBetaVideoUrl(rawBetaUrl);
    // Decision B1: Only verified Admins can set Gym Tape category!
    const isGym = me.isAdmin && Boolean(document.getElementById('save-is-gym-tape')?.checked);
    state.draftCategory = geomLocked && existing ? existing.category : (isGym ? 'gym' : 'custom');
    const tapeLabel = isGym ? document.getElementById('route-tape-label').value.trim().slice(0, 24) : '';
    const effectiveHolds = geomLocked && existing ? { ...(existing.holds || {}) } : { ...state.selected };
    const focus = geomLocked && existing ? (existing.focus || 'wall_D') : detectPrimaryWallFromHolds(effectiveHolds);

    const isOfficialFlag = me.isAdmin ? Boolean(document.getElementById('save-is-official')?.checked) : null;
    const wasOfficial = Boolean(existing?.isOfficial);
    const isAdminEditingOther = Boolean(existing && me.isAdmin && existing.setterUid && existing.setterUid !== me.uid && !existing.isOfficial);

    // SEC-H3: Build clean candidate WITHOUT mutating `existing` in place until cloud write succeeds!
    const candidate = existing
      ? {
          ...existing,
          name,
          gradeIndex: gInfo.idx,
          grade: gInfo.short,
          category: state.draftCategory,
          tapeColor: isGym ? sanitizeHexColor(state.draftTapeColor) : (geomLocked ? (existing.tapeColor || '') : ''),
          tapeLabel: isGym ? tapeLabel : (geomLocked ? (existing.tapeLabel || '') : ''),
          notes,
          betaUrl,
          focus,
          holds: effectiveHolds,
          isOfficial: typeof isOfficialFlag === 'boolean' ? isOfficialFlag : Boolean(existing.isOfficial),
          updatedAtMs: Date.now(),
        }
      : {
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
          holds: effectiveHolds,
          setterUid: me.isVerifiedCloud ? me.uid : null,
          setterName: me.name,
          setterPhoto: me.photo,
          setterAvatarColor: me.avatarColor,
          setterAvatarIcon: me.avatarIcon,
          isOfficial: Boolean(isOfficialFlag),
          isHidden: false,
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

    const claimSelfFa = isNew && Boolean(document.getElementById('save-claim-self-fa')?.checked) && me.isVerifiedCloud;

    if (isCloudReady() && me.isVerifiedCloud) {
      const session = await ensureCloudAuth();
      if (session) state.authSession = session;
      if (state.authSession) {
        try {
          const cloudId = await saveCloudRoute(candidate, me.name, {
            isOfficial: isOfficialFlag,
            wasOfficial,
          });
          if (cloudId) {
            candidate.id = cloudId;
            candidate.source = 'cloud';
            if (!isAdminEditingOther) {
              candidate.setterAvatarColor = me.avatarColor;
              candidate.setterAvatarIcon = me.avatarIcon;
            }
            if (isNew || !candidate.setterUid) {
              candidate.setterUid = state.authSession.uid;
            }
          }
        } catch (err) {
          console.warn('Cloud publish failed:', err);
          showToast(t('toast.permissionDenied'), 3400, { allowOverModal: true });
          return;
        }
      }
    }

    // Commit candidate cleanly to local state AFTER cloud confirmation!
    let savedRoute;
    if (existing) {
      Object.assign(existing, candidate);
      savedRoute = existing;
    } else {
      savedRoute = candidate;
      state.routes.push(savedRoute);
    }

    if (claimSelfFa) {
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
        _dirty: savedRoute.source !== 'cloud',
        _syncedUid: savedRoute.source === 'cloud' ? (state.authSession?.uid || '') : '',
        _sendPublished: savedRoute.source === 'cloud' && !me.privateLogbook,
      };
      saveLocalAscents();
      if (savedRoute.source === 'cloud' && isCloudReady()) {
        const res = await syncAscentToCloud(savedRoute, 'none', 'top', {
          climberName: me.name,
          avatarColor: me.avatarColor,
          avatarIcon: me.avatarIcon,
          photo: me.photo,
          heightCm: me.heightCm,
          flash: false,
          privateLogbook: me.privateLogbook,
          allowFaClaim: !me.privateLogbook,
        });
        if (res) {
          savedRoute.topCount = res.topCount;
          savedRoute.zoneCount = res.zoneCount;
          savedRoute.firstAscents = res.firstAscents;
        }
      }
    }

    if (savedRoute.source === 'cloud') syncMyPublicProfileQuietly();

    clearSetterDraftFromSession();
    state.routes = sortRoutes(state.routes);
    rebuildRouteIndex();
    rebuildHoldUsageMap();
    saveLocalRoutes();

    const saveModal = document.getElementById('save-modal');

    // Rapid Admin "Publish & Set Next" loop (auto-increments tape number #5 -> #6! IDEA-13)
    if (setNext && isNew) {
      closeModalAnimated(saveModal);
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
      handoffModal(saveModal, () => openRouteShareModal(savedRoute, { postPublish: true }));
    } else {
      closeModalAnimated(saveModal);
      showToast(t('toast.updatedClimb', { name: savedRoute.name }), 2000);
    }
  } finally {
    state.isPublishing = false;
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = state.editingRouteId ? t('save.btnSave') : t('save.btnPublish');
    }
    if (saveNextBtn) saveNextBtn.disabled = false;
    if (saveBackBtn) saveBackBtn.disabled = false;
    if (saveCloseBtn) saveCloseBtn.disabled = false;
  }
}

// ============================================================================
// B-RIVER VENUE & ACTIVITY FEED (Living Brand Pill), HOLD REPORTS & ADMIN STUDIO
// ============================================================================
function updateVenueSummaryBar(todayCount = 0) {
  const txtEl = document.getElementById('venue-summary-text');
  const overviewBtn = document.getElementById('venue-overview-btn');
  const isAdm = getCurrentIdentity().isAdmin;
  const visibleClimbs = state.routes.filter((r) => !r.isHidden || isAdm).length;
  if (txtEl) {
    const base = `<strong>${escapeHtml(formatClimbCount(visibleClimbs))}</strong>`;
    txtEl.innerHTML = todayCount > 0
      ? `${base} · ${escapeHtml(t('pulse.todayCount', { n: todayCount, s: todayCount === 1 ? '' : 's' }))}`
      : base;
  }
  if (overviewBtn) {
    const canOverview = state.wallFilter !== 'overview' || state.focusedKey !== 'overview' || state.userOrbited;
    overviewBtn.hidden = !canOverview;
  }
}

function getActivityTimeBucket(epochMs, startOfTodayMs) {
  const ts = toEpochMs(epochMs);
  if (!ts) return 'earlier';
  if (ts >= startOfTodayMs) return 'today';
  if (ts >= startOfTodayMs - 86_400_000) return 'yesterday';
  if (ts >= startOfTodayMs - 6 * 86_400_000) return 'week';
  return 'earlier';
}

async function renderPulseModalBody(force = false) {
  const loading = document.getElementById('pulse-loading');
  const listEl = document.getElementById('pulse-list');
  const emptyEl = document.getElementById('pulse-empty');
  if (!listEl) return;

  const reqId = ++state.pulseReqId;
  const hasExistingRows = listEl.childElementCount > 0;
  emptyEl.hidden = true;
  loading.hidden = !(isCloudReady() && !hasExistingRows);
  if (!hasExistingRows) updateVenueSummaryBar(0);

  const events = [];
  const isAdm = getCurrentIdentity().isAdmin;
  if (isCloudReady()) {
    const sends = await fetchGymPulse({ force });
    if (reqId !== state.pulseReqId) return;
    const missingAnyRoute = sends.some((s) => s.routeId && !getRouteById(s.routeId));
    if (force || missingAnyRoute) {
      try {
        const freshRoutes = await fetchCloudRoutes({ force: true });
        if (reqId !== state.pulseReqId) return;
        mergeCloudRoutes(freshRoutes);
      } catch (_) {}
    }
    const uids = [...new Set(sends.map((s) => s.uid).filter(Boolean))];
    if (uids.length) {
      const pMap = await hydratePublicProfiles(uids);
      if (reqId !== state.pulseReqId) return;
      if (pMap?.size) {
        for (const [u, prof] of pMap.entries()) state.profileCache.set(u, prof);
      }
    }
    for (const s of sends) {
      const r = getRouteById(s.routeId);
      if (!r || (r.isHidden && !isAdm)) continue;
      const isFa = r.firstAscents?.[0]?.uid === s.uid;
      const prof = getEffectiveProfileFor(s.uid, s);
      events.push({
        kind: isFa ? 'fa' : (s.flash ? 'flash' : 'top'),
        uid: s.uid || '',
        who: prof.name,
        prof,
        route: r,
        at: s.toppedAtMs || s.atMs || 0,
      });
    }
  }
  // Mix in newest custom climbs published recently
  const newestRoutes = state.routes
    .filter((r) => r.source === 'cloud' && !r.isOfficial && (!r.isHidden || isAdm) && r.createdAtMs > 0)
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 8);
  for (const r of newestRoutes) {
    const prof = getEffectiveProfileFor(r.setterUid, {
      name: r.setterName,
      photo: r.setterPhoto,
      avatarColor: r.setterAvatarColor,
      avatarIcon: r.setterAvatarIcon,
    });
    events.push({ kind: 'new', uid: r.setterUid || '', who: prof.name, prof, route: r, at: r.createdAtMs });
  }

  events.sort((a, b) => (b.at || 0) - (a.at || 0));
  loading.hidden = true;
  // Clear AFTER awaits so rapid double-clicks on Refresh can never duplicate rows! (BUG-H7)
  listEl.innerHTML = '';
  const shown = events.slice(0, 20);

  const nowDt = new Date();
  const startOfTodayMs = new Date(nowDt.getFullYear(), nowDt.getMonth(), nowDt.getDate()).getTime();
  const todayCount = shown.filter((ev) => toEpochMs(ev.at) >= startOfTodayMs).length;
  updateVenueSummaryBar(todayCount);

  if (!shown.length) {
    emptyEl.hidden = false;
    return;
  }

  const dlg = document.getElementById('pulse-modal');
  const isJa = getLang() === 'ja';
  const bucketOrder = [
    { key: 'today', label: t('pulse.secToday'), items: [] },
    { key: 'yesterday', label: t('pulse.secYesterday'), items: [] },
    { key: 'week', label: t('pulse.secWeek'), items: [] },
    { key: 'earlier', label: t('pulse.secEarlier'), items: [] },
  ];
  const bucketMap = new Map(bucketOrder.map((b) => [b.key, b]));
  for (const ev of shown) {
    const bk = getActivityTimeBucket(ev.at, startOfTodayMs);
    bucketMap.get(bk).items.push(ev);
  }

  for (const group of bucketOrder) {
    if (!group.items.length) continue;
    const sec = document.createElement('section');
    sec.className = 'venue-feed-group';
    const head = document.createElement('h3');
    head.className = 'venue-feed-sec-label';
    head.textContent = group.label;
    const ul = document.createElement('ul');
    ul.className = 'venue-feed-card';

    for (const ev of group.items) {
      const g = getGradeInfo(ev.route.gradeIndex);
      const verb = ev.kind === 'fa'
        ? t('pulse.fa')
        : ev.kind === 'flash'
          ? t('pulse.flashed')
          : ev.kind === 'new'
            ? t('pulse.newClimb')
            : t('pulse.topped');
      const when = formatCompactTimeLocalized(ev.at, toEpochMs);

      const li = document.createElement('li');
      li.className = 'venue-feed-item';
      const canOpenProfile = Boolean(ev.uid && isValidDocId(ev.uid));

      const avWrap = document.createElement('span');
      avWrap.className = 'venue-feed-av-wrap';
      avWrap.setAttribute('aria-hidden', 'true');
      const av = document.createElement('span');
      av.className = 'avatar-dot';
      renderAvatarBadge(av, ev.prof);
      avWrap.appendChild(av);

      if (ev.kind === 'fa' || ev.kind === 'flash' || ev.kind === 'new') {
        const pip = document.createElement('span');
        pip.className = `venue-feed-pip is-${ev.kind}`;
        const pipIcon = ev.kind === 'fa' ? 'star' : (ev.kind === 'flash' ? 'bolt' : 'plus');
        pip.innerHTML = uiIcon(pipIcon, 9);
        avWrap.appendChild(pip);
      } else if (canOpenProfile) {
        const pip = document.createElement('span');
        pip.className = 'venue-feed-pip is-profile-cue';
        pip.innerHTML = uiIcon('user', 9);
        avWrap.appendChild(pip);
      }

      const mid = document.createElement('span');
      mid.className = 'venue-feed-mid';
      const actorCls = canOpenProfile ? 'venue-feed-actor is-profile-link' : 'venue-feed-actor';
      const actorVerbHtml = isJa
        ? `<strong class="${actorCls}">${escapeHtml(ev.who)}</strong>${escapeHtml(verb)}`
        : `<strong class="${actorCls}">${escapeHtml(ev.who)}</strong> ${escapeHtml(verb)}`;
      mid.innerHTML = `
        <span class="venue-feed-top">
          <span class="venue-feed-actor-line">${actorVerbHtml}</span>
          ${when ? `<span class="venue-feed-time">${escapeHtml(when)}</span>` : ''}
        </span>
        <span class="venue-feed-sub">
          <span class="venue-grade-dot ${g.cls}" aria-hidden="true"></span>
          <span class="venue-grade-lbl ${g.cls}">${escapeHtml(formatGradeText(g))}</span>
          <span class="venue-route-nm">${escapeHtml(ev.route.name)}</span>
          <span>· ${escapeHtml(getWallLabel(ev.route.focus))}</span>
        </span>
      `;

      const chev = document.createElement('span');
      chev.className = 'venue-feed-chev';
      chev.setAttribute('aria-hidden', 'true');
      chev.innerHTML = uiIcon('chevR', 14);

      if (canOpenProfile) {
        const openActorProfile = () => {
          haptic(6);
          handoffModal(dlg, () => openClimberModal(ev.uid, ev.prof, { returnTo: 'pulse' }));
        };
        const row = document.createElement('div');
        row.className = 'venue-feed-row';

        const actorBtn = document.createElement('button');
        actorBtn.type = 'button';
        actorBtn.className = 'venue-actor-btn';
        actorBtn.setAttribute('aria-label', t('pulse.viewProfileAria', { name: ev.who }));
        actorBtn.appendChild(avWrap);
        actorBtn.addEventListener('click', openActorProfile);

        const climbBtn = document.createElement('button');
        climbBtn.type = 'button';
        climbBtn.className = 'venue-climb-btn';
        climbBtn.append(mid, chev);
        climbBtn.addEventListener('click', (e) => {
          if (e.target.closest('.venue-feed-actor.is-profile-link')) {
            openActorProfile();
            return;
          }
          jumpToClimbFromModal(dlg, ev.route);
        });

        row.append(actorBtn, climbBtn);
        li.appendChild(row);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'venue-feed-row is-single-btn';
        btn.append(avWrap, mid, chev);
        btn.addEventListener('click', () => jumpToClimbFromModal(dlg, ev.route));
        li.appendChild(btn);
      }
      ul.appendChild(li);
    }

    sec.append(head, ul);
    listEl.appendChild(sec);
  }
}

function openPulseModal() {
  const dlg = document.getElementById('pulse-modal');
  const brandBtn = document.getElementById('brand-home-btn');
  if (dlg && !dlg._venueExpandedBound) {
    dlg._venueExpandedBound = true;
    dlg.addEventListener('close', () => {
      document.getElementById('brand-home-btn')?.setAttribute('aria-expanded', 'false');
    });
  }
  if (brandBtn) brandBtn.setAttribute('aria-expanded', 'true');
  updateVenueSummaryBar(0);
  openModalSafe(dlg);
  renderPulseModalBody(false);
}

async function openReportModal(route) {
  if (!route) return;
  closeClimbMorePopover();
  // A1: Hold reports require verified Google Sign-In
  if (isCloudReady() && !isVerifiedCloudUser()) {
    const signedIn = await promptGoogleAuthForAction('auth.googleRequiredReportDesc');
    if (!signedIn) return;
  }
  if (getCurrentIdentity().isBanned) {
    showToast(t('auth.bannedNotice'), 3000);
    return;
  }
  state.reportRouteId = route.id;
  state.reportReason = 'spinning';
  document.getElementById('report-route-summary').textContent = `${formatGradeText(getGradeInfo(route.gradeIndex))} · ${route.name} (${getWallLabel(route.focus)})`;
  document.getElementById('report-note-input').value = '';
  for (const b of document.querySelectorAll('#report-reason-grid [data-report-reason]')) {
    const active = b.dataset.reportReason === state.reportReason;
    b.setAttribute('aria-pressed', String(active));
    b.setAttribute('aria-checked', String(active));
  }
  openModalSafe(document.getElementById('report-modal'));
}

async function handleReportSubmit(e) {
  e.preventDefault();
  const route = getRouteById(state.reportRouteId);
  if (!route) return;
  const submitBtn = document.getElementById('report-submit-btn');
  if (submitBtn) submitBtn.disabled = true;
  try {
    const me = getCurrentIdentity();
    const res = await submitHoldReport({
      routeId: route.id,
      routeName: route.name,
      wall: route.focus || 'wall_D',
      reason: state.reportReason,
      note: document.getElementById('report-note-input')?.value || '',
      reporterName: me.name,
    });
    closeModalAnimated(document.getElementById('report-modal'));
    if (res?.ok) {
      showToast(t('report.submittedToast'), 2600);
      if (state.cloudUser?.isAdmin) refreshAdminReportsBadgeQuietly();
    } else if (res?.duplicate) {
      showToast(t('toast.reportAlreadyOpen'), 2800);
    } else if (res?.code === 'auth-required') {
      await promptGoogleAuthForAction('auth.googleRequiredReportDesc');
    } else {
      showToast(t('toast.cloudNotReady'), 2600);
    }
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

function updateAdminReportsBadge(reports) {
  const list = Array.isArray(reports) ? reports : [];
  state.holdReports = list;
  const openN = list.filter((r) => r.status === 'open').length;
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

async function refreshAdminReportsBadgeQuietly() {
  if (!state.cloudUser?.isAdmin || !isCloudReady()) return;
  const reports = await fetchHoldReports();
  updateAdminReportsBadge(reports);
}

/** Parse a local SVG string safely into a live SVG DOM element (strict DOM-only, zero inline script!) */
function parseSafeSvgElement(doc, svgStr) {
  try {
    const parsed = new DOMParser().parseFromString(String(svgStr || ''), 'image/svg+xml');
    const root = parsed.documentElement;
    if (!root || root.nodeName.toLowerCase() !== 'svg') return null;
    return doc.importNode(root, true);
  } catch (_) {
    return null;
  }
}

/** DOM-built safe print popup (zero HTML injection, zero inline <script> — MED-4) */
function openSafePrintWindow({ title, gridClass = 'page-grid', items = [], singleSvg = '' }) {
  const w = window.open('', '_blank', 'width=860,height=920');
  if (!w) {
    showToast(t('toast.allowPopupsPrint'), 2600, { allowOverModal: true });
    return;
  }
  try { w.opener = null; } catch (_) {}
  const d = w.document;
  d.title = String(title || 'B-River 3D');
  const style = d.createElement('style');
  style.textContent = singleSvg
    ? 'body{margin:0;display:grid;place-items:center;min-height:100vh;background:#fff}svg{width:min(92vw,560px);height:auto}@media print{body{background:#fff}}'
    : `body{margin:0;padding:18px;font-family:-apple-system,BlinkMacSystemFont,'Hiragino Sans',sans-serif;background:#fff;color:#141922}
       .page-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:18px}
       .sticker-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
       .card{border:1px solid #dce3ec;border-radius:16px;padding:14px;text-align:center;break-inside:avoid}
       .card svg{width:100%;height:auto;max-width:340px;display:block;margin:0 auto}
       .st-grade{display:inline-block;padding:2px 8px;border-radius:99px;background:#0e6ed6;color:#fff;font-weight:700;font-size:12px}
       .st-name{font-weight:700;font-size:13px;margin:6px 0 4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
       .st-sub{font-size:11px;color:#4f5a6b}
       @media print{@page{margin:10mm}}`;
  d.head.appendChild(style);
  d.body.innerHTML = '';

  if (singleSvg) {
    const svgNode = parseSafeSvgElement(d, singleSvg);
    if (svgNode) d.body.appendChild(svgNode);
  } else {
    const grid = d.createElement('div');
    grid.className = gridClass;
    for (const it of items) {
      const card = d.createElement('div');
      card.className = 'card';
      const svgNode = parseSafeSvgElement(d, it.svg);
      if (svgNode) card.appendChild(svgNode);
      if (it.name) {
        const nm = d.createElement('div');
        nm.className = 'st-name';
        nm.textContent = it.name;
        card.appendChild(nm);
      }
      if (it.grade) {
        const gr = d.createElement('span');
        gr.className = 'st-grade';
        if (it.gradeBg) gr.style.background = it.gradeBg;
        if (it.gradeInk) gr.style.color = it.gradeInk;
        if (it.gradeBorder) gr.style.border = `1px solid ${it.gradeBorder}`;
        gr.textContent = it.grade;
        card.appendChild(gr);
      }
      if (it.sub) {
        card.appendChild(d.createTextNode(' '));
        const sb = d.createElement('span');
        sb.className = 'st-sub';
        sb.textContent = it.sub;
        card.appendChild(sb);
      }
      grid.appendChild(card);
    }
    d.body.appendChild(grid);
  }
  setTimeout(() => {
    try { w.focus(); w.print(); } catch (_) {}
  }, 260);
}

async function renderAdminModalBody() {
  const body = document.getElementById('admin-modal-body');
  const titleEl = document.getElementById('admin-modal-title');
  if (!body || !titleEl) return;
  const reqId = ++state.adminReqId;
  body.innerHTML = '';

  if (state.adminModalView === 'balance') {
    titleEl.textContent = t('admin.balanceTitle');
    const sub = document.createElement('p');
    sub.className = 'modal-sub';
    sub.textContent = t('admin.balanceSub');
    body.appendChild(sub);

    const walls = ['wall_A', 'wall_B', 'wall_C', 'wall_D', 'wall_E', 'wall_F'];
    const bands = [
      { id: 'beg', label: t('browse.bandBeg') },
      { id: 'mid', label: t('browse.bandMid') },
      { id: 'adv', label: t('browse.bandAdv') },
      { id: 'dan', label: t('browse.bandDan') },
    ];
    let html = `<div class="admin-matrix-wrap"><table class="admin-matrix-table"><thead><tr><th>${escapeHtml(t('admin.wallCol'))}</th>`;
    for (const b of bands) html += `<th>${escapeHtml(b.label)}</th>`;
    html += `<th>${escapeHtml(t('admin.totalCol'))}</th></tr></thead><tbody>`;
    for (const wk of walls) {
      const wr = state.routes.filter((r) => !r.isHidden && routeMatchesWall(r, wk));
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

    const zeroRoutes = state.routes.filter((r) => !r.isHidden && r.source === 'cloud' && Number(r.topCount || 0) === 0);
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
      const items = picks.map(([id, lbl]) => {
        const u = new URL(window.location.href);
        u.hash = '';
        u.search = id === 'all' ? '' : `?wall=${id.toUpperCase()}`;
        return { svg: buildGymPlacardSvg(u.toString(), lbl) };
      });
      openSafePrintWindow({ title: t('print.allWallsTitle'), gridClass: 'page-grid', items });
    });
    body.appendChild(allBtn);

    const stBtn = document.createElement('button');
    stBtn.type = 'button';
    stBtn.className = 'btn-tonal btn-full';
    stBtn.textContent = t('admin.batchQrStickers');
    stBtn.addEventListener('click', () => {
      const list = getFilteredRoutesForTab(state.activeTab).slice(0, 24);
      const items = list.map((r) => {
        const url = encodeRouteToUrl(r);
        const pal = getCanvasGradePalette(r.gradeIndex);
        return {
          svg: generateQrSvg(url, { size: 150, ariaLabel: t('qr.ariaLabel'), fallbackLabel: t('qr.tooLongFallback') }),
          name: r.name,
          grade: formatGradeText(getGradeInfo(r.gradeIndex)),
          gradeBg: pal.printBg,
          gradeInk: pal.printInk,
          gradeBorder: pal.printBorder,
          sub: getWallLabel(r.focus),
        };
      });
      openSafePrintWindow({ title: t('print.stickersTitle'), gridClass: 'sticker-grid', items });
    });
    body.appendChild(stBtn);
    return;
  }

  if (state.adminModalView === 'bans') {
    titleEl.textContent = t('admin.bansTitle');
    body.innerHTML = `<div class="ascents-loading">${escapeHtml(t('ascents.loading'))}</div>`;
    const bans = await fetchBannedUsers();
    if (reqId !== state.adminReqId) return;
    state.bannedUsers = bans;
    body.innerHTML = '';
    if (!bans.length) {
      body.innerHTML = `<p class="empty-log-note">${escapeHtml(t('admin.bansEmpty'))}</p>`;
      return;
    }
    for (const b of bans) {
      const card = document.createElement('div');
      card.className = 'report-item-card';
      const when = formatRelativeTime(b.bannedAtMs);
      card.innerHTML = `
        <div class="report-item-head">
          <strong>${escapeHtml(b.displayName || b.uid)}</strong>
          <span class="sub-meta">${escapeHtml(when || '')}</span>
        </div>
        <div class="sub-meta">${escapeHtml(b.uid)}${b.reason ? ` · ${escapeHtml(b.reason)}` : ''}</div>
      `;
      const acts = document.createElement('div');
      acts.className = 'report-item-actions';
      const unbanBtn = document.createElement('button');
      unbanBtn.type = 'button';
      unbanBtn.className = 'btn-tonal is-sm-btn';
      unbanBtn.textContent = t('admin.unbanUser');
      unbanBtn.addEventListener('click', async () => {
        unbanBtn.disabled = true;
        try {
          await adminUnbanUser(b.uid);
          showToast(t('admin.userUnbannedToast'), 2000, { allowOverModal: true });
          card.remove();
          if (!body.querySelector('.report-item-card')) {
            body.innerHTML = `<p class="empty-log-note">${escapeHtml(t('admin.bansEmpty'))}</p>`;
          }
        } catch (_) {
          unbanBtn.disabled = false;
          showToast(t('toast.deleteFailed'), 2200, { allowOverModal: true });
        }
      });
      acts.appendChild(unbanBtn);
      card.appendChild(acts);
      body.appendChild(card);
    }
    return;
  }

  // Reports queue — SEC-C6: reuse already-fetched list to update badge (eliminates 100-read double fetch!)
  titleEl.textContent = t('admin.reportsTitle');
  body.innerHTML = `<div class="ascents-loading">${escapeHtml(t('ascents.loading'))}</div>`;
  const reports = await fetchHoldReports();
  if (reqId !== state.adminReqId) return;
  updateAdminReportsBadge(reports);

  const paintReports = () => {
    body.innerHTML = '';
    if (!state.holdReports.length) {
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
    const me = getCurrentIdentity();
    for (const rep of state.holdReports) {
      const card = document.createElement('div');
      card.className = 'report-item-card';
      const isResolved = rep.status === 'resolved';
      const when = formatRelativeTime(rep.createdAtMs);
      const whoLine = rep.reporterName ? ` · ${rep.reporterName}` : '';
      card.innerHTML = `
        <div class="report-item-head">
          <strong>${escapeHtml(reasonMap[rep.reason] || rep.reason)}</strong>
          <span class="row-status-tag ${isResolved ? 'is-top' : 'is-zone'}">${escapeHtml(isResolved ? t('admin.reportResolved') : t('admin.reportOpen'))}</span>
        </div>
        <div class="sub-meta">${escapeHtml(rep.routeName || rep.routeId)} · ${escapeHtml(getWallLabel(rep.wall))}${escapeHtml(whoLine)}${when ? ` · ${escapeHtml(when)}` : ''}</div>
        ${rep.note ? `<p class="beta-notes-text">${escapeHtml(rep.note)}</p>` : ''}
      `;
      const acts = document.createElement('div');
      acts.className = 'report-item-actions';

      const targetR = getRouteById(rep.routeId);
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
        togBtn.disabled = true;
        const nextSt = isResolved ? 'open' : 'resolved';
        try {
          await resolveHoldReport(rep.id, nextSt);
          rep.status = nextSt;
          updateAdminReportsBadge(state.holdReports);
          paintReports();
        } catch (_) {
          togBtn.disabled = false;
        }
      });
      acts.appendChild(togBtn);

      if (rep.reporterUid && rep.reporterUid !== me.uid) {
        const banRepBtn = document.createElement('button');
        banRepBtn.type = 'button';
        banRepBtn.className = 'btn-tonal is-sm-btn is-danger-tonal';
        banRepBtn.textContent = t('admin.banUser');
        banRepBtn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: t('admin.banConfirmTitle'),
            desc: t('admin.banConfirmDesc', { name: rep.reporterName || rep.reporterUid }),
            okLabel: t('admin.banUser'),
            cancelLabel: t('confirm.keep'),
          });
          if (!ok) return;
          banRepBtn.disabled = true;
          try {
            await adminBanUser(rep.reporterUid, `Report spam (${rep.reporterName || rep.reporterUid})`);
            showToast(t('admin.userBannedToast'), 2400, { allowOverModal: true });
          } catch (_) {
            banRepBtn.disabled = false;
          }
        });
        acts.appendChild(banRepBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-tonal is-sm-btn is-danger-tonal';
      delBtn.textContent = t('admin.reportDelete');
      delBtn.addEventListener('click', async () => {
        delBtn.disabled = true;
        try {
          await deleteHoldReport(rep.id);
          state.holdReports = state.holdReports.filter((x) => x.id !== rep.id);
          updateAdminReportsBadge(state.holdReports);
          paintReports();
        } catch (_) {
          delBtn.disabled = false;
        }
      });
      acts.appendChild(delBtn);

      card.appendChild(acts);
      body.appendChild(card);
    }
  };
  paintReports();
}

function openAdminStudioView(viewName) {
  state.adminModalView = viewName;
  handoffModal(document.getElementById('account-modal'), () => {
    const dlg = document.getElementById('admin-modal');
    openModalSafe(dlg);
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
    // Intercept Escape key: block dismissal on closedby="none" (#lang-modal) or while publishing!
    dialog.addEventListener('cancel', (e) => {
      if (dialog.getAttribute('closedby') === 'none' || (dialog.id === 'save-modal' && state.isPublishing)) {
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
          if (dialog.id === 'save-modal' && state.isPublishing) return;
          closeModalAnimated(dialog);
        }
        pressedOutside = false;
      });
    }
  }
}

function initPopoverAnchorFallback() {
  const pairs = [
    ['climb-more-btn', 'climb-more-popover', 'right', 'down'],
    ['catalog-filter-btn', 'catalog-filter-popover', 'right', 'up'],
    ['catalog-explore-btn', 'catalog-explore-popover', 'right', 'up'],
    ['logbook-filter-trigger', 'logbook-filter-popover', 'left', 'down'],
  ];

  const positionFallback = (trigger, pop, align, dir = 'down') => {
    const tr = trigger.getBoundingClientRect();
    if (dir === 'up') {
      pop.style.bottom = `${Math.max(12, window.innerHeight - tr.top + 10)}px`;
      pop.style.top = 'auto';
    } else {
      pop.style.top = `${Math.min(window.innerHeight - 230, tr.bottom + 8)}px`;
      pop.style.bottom = 'auto';
    }
    if (align === 'left') {
      pop.style.left = `${Math.max(12, tr.left)}px`;
      pop.style.right = 'auto';
    } else {
      pop.style.right = `${Math.max(12, window.innerWidth - tr.right)}px`;
      pop.style.left = 'auto';
    }
  };

  if (!SUPPORTS_NATIVE_POPOVER) {
    // Zero-dependency Safari 16 fallback (replaces external CDN polyfill — CLI-H1)
    for (const [trigId, popId, align, dir] of pairs) {
      const trigger = document.getElementById(trigId);
      const pop = document.getElementById(popId);
      if (!trigger || !pop) continue;
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isPopoverOpen(pop)) {
          hidePopoverSafe(pop);
        } else {
          for (const [, otherId] of pairs) {
            if (otherId !== popId) hidePopoverSafe(document.getElementById(otherId));
          }
          positionFallback(trigger, pop, align, dir);
          showPopoverSafe(pop);
        }
      });
    }
    document.addEventListener('click', (e) => {
      for (const [trigId, popId] of pairs) {
        const pop = document.getElementById(popId);
        const trig = document.getElementById(trigId);
        if (pop && isPopoverOpen(pop) && !pop.contains(e.target) && !trig?.contains(e.target)) {
          hidePopoverSafe(pop);
        }
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        for (const [, popId] of pairs) hidePopoverSafe(document.getElementById(popId));
      }
    });
    return;
  }

  if (CSS.supports('position-area: block-end')) return;
  for (const [trigId, popId, align, dir] of pairs) {
    const trigger = document.getElementById(trigId);
    const pop = document.getElementById(popId);
    if (!trigger || !pop) continue;
    pop.addEventListener('beforetoggle', (e) => {
      if (e.newState !== 'open') return;
      positionFallback(trigger, pop, align, dir);
    });
  }
}

function initVisualViewportSupport() {
  if (!window.visualViewport) return;
  let lastH = window.visualViewport.height || window.innerHeight;
  const syncVvh = () => {
    const h = Math.round(window.visualViewport.height || window.innerHeight);
    if (h > 200) document.documentElement.style.setProperty('--vvh', `${h}px`);
    // When virtual keyboard opens inside an open dialog, gently keep focused input visible!
    if (h < lastH - 80) {
      const ae = document.activeElement;
      if (ae && ae.matches('input, textarea') && ae.closest('dialog[open]')) {
        requestAnimationFrame(() => ae.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' }));
      }
    }
    lastH = h;
  };
  syncVvh();
  window.visualViewport.addEventListener('resize', syncVvh, { passive: true });
}

function initCopyButtons() {
  const timers = new WeakMap();
  function legacyCopy(text) {
    const prev = document.activeElement;
    const f = Object.assign(document.createElement('textarea'), { value: text });
    f.setAttribute('readonly', '');
    f.style.cssText = 'position:fixed;top:0;opacity:0';
    // Append inside active top-layer <dialog> if open so focus/selection isn't blocked by inert backdrop! (BUG-R6)
    const host = document.querySelector('dialog[open]') || document.body;
    host.append(f);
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

let pendingAfterLangClose = null;

function initFirstVisitLanguagePrompt({ skipPrompt = false } = {}) {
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
    if (pendingAfterLangClose) {
      const cb = pendingAfterLangClose;
      pendingAfterLangClose = null;
      requestAnimationFrame(cb);
    }
  });

  // Never block scanned QR deep links (?c= / #r= / ?climber=) behind a language modal wall!
  if (!hasStoredLang() && !skipPrompt) {
    requestAnimationFrame(() => {
      openModalSafe(dlg);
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
  initVisualViewportSupport();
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
  const rawCloudId = (params.get('c') || params.get('climb') || params.get('route') || '').trim();
  const urlCloudRouteId = isValidDocId(rawCloudId) ? rawCloudId : '';
  const rawClimberUid = (params.get('climber') || '').trim();
  const urlClimberUid = isValidDocId(rawClimberUid) ? rawClimberUid : '';

  // Kick off zero-SDK Firestore REST single-doc fetches at t=0ms IN PARALLEL with gym_data.json!
  const cachedForDeep = urlCloudRouteId
    ? getCachedCloudRoutes().find((r) => r.id === urlCloudRouteId) || null
    : null;
  const fastRoutePromise = (urlCloudRouteId && !cachedForDeep)
    ? fastFetchPublicRouteRest(urlCloudRouteId, { timeoutMs: 4500 })
    : null;
  const fastProfilePromise = urlClimberUid
    ? fastFetchPublicProfileRest(urlClimberUid, { timeoutMs: 4500 })
    : null;

  let initialWall = Object.hasOwn(URL_WALL_MAP, urlWallParam) ? URL_WALL_MAP[urlWallParam] : null;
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

  // BUG-C4: Gracefully survive gym_data.json failure so Profile/Settings & Retry still work!
  let gymDataLoaded = false;
  const gymDataPromise = (async () => {
    try {
      const resp = await fetch(`./gym_data.json?${ASSET_VER}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const parsed = await resp.json();
      if (!parsed || typeof parsed !== 'object' || !parsed.panels) throw new Error('Invalid gym_data.json');
      state.data = parsed;
      gymDataLoaded = true;
    } catch (err) {
      console.error('gym_data.json load failed:', err);
      state.data = { panels: {} };
      showToast(t('toast.loadError', { msg: err?.message || t('common.offline') }), 0, {
        actionLabel: t('toast.loadRetryBtn'),
        onAction: () => window.location.reload(),
      });
    }
  })();

  // Race fast REST deep-link (normally ~180ms!) alongside gym_data.json so first paint lands DIRECTLY on the climb/profile!
  let fastRouteRes = null;
  let fastProfileRes = null;
  const raceTimeout = (p, ms) => p ? Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]) : Promise.resolve(null);
  [, fastRouteRes, fastProfileRes] = await Promise.all([
    gymDataPromise,
    raceTimeout(fastRoutePromise, 1400),
    raceTimeout(fastProfilePromise, 1400),
  ]);

  const shared = decodeRouteFromHash();
  loadInitialRoutes();
  renderAccountUI();
  syncPreferencesUI();

  const pendingCloudId = urlCloudRouteId || shared?.cloudId || null;
  let deepRouteResolved = false;
  let deepProfileOpened = false;

  const openResolvedDeepRoute = (liveRoute, { fly = true } = {}) => {
    if (!liveRoute) return false;
    pinnedDeepRoute = liveRoute;
    deepRouteResolved = true;
    if (shared && shared.id !== liveRoute.id) {
      state.routes = state.routes.filter((r) => r.id !== shared.id);
    }
    upsertCloudRoute(liveRoute);
    activateCategoryTab(liveRoute.category, true);
    renderRouteLists();
    enterClimbMode(liveRoute, { fly });
    return true;
  };

  // Resolve immediate climb route (from local cache, fast REST, or #r= hash!) BEFORE streaming 3D textures
  const immediateCloudRoute = fastRouteRes?.ok
    ? fastRouteRes.route
    : (pendingCloudId ? (getRouteById(pendingCloudId) || cachedForDeep) : null);

  const priorityWall = immediateCloudRoute?.focus || shared?.focus || initialWall;
  if (gymDataLoaded) {
    loadGymInto3DProgressive(state.data, priorityWall);
  }

  if (immediateCloudRoute) {
    openResolvedDeepRoute(immediateCloudRoute, { fly: true });
  } else if (shared) {
    const existing = getRouteById(pendingCloudId || shared.id);
    const targetRoute = existing || shared;
    // MED-4: Keep transient #r= shared climbs in memory only — never auto-poison localStorage!
    if (!existing) {
      state.routes = sortRoutes([shared, ...state.routes]);
      rebuildRouteIndex();
    }
    activateCategoryTab(targetRoute.category, true);
    renderRouteLists();
    enterClimbMode(targetRoute, { fly: true });
    showToast(t('toast.openedShared', { name: targetRoute.name, grade: formatGradeText(getGradeInfo(targetRoute.gradeIndex)) }), 2400);
  } else {
    setWallFilter(initialWall, { fly: false, instantThumb: true });
    const keepDeepQuery = Boolean(pendingCloudId || urlClimberUid);
    if (isDesktopLayout()) {
      enterBrowseMode({ flyToCurrentWall: false, refreshList: true, preserveQuery: keepDeepQuery });
    } else {
      enterSpatialMode({ flyToCurrentWall: false, refreshList: true, preserveQuery: keepDeepQuery });
    }
    requestAnimationFrame(() => {
      updateCameraTargetOffset(true);
      flyCameraTo(initialWall, { duration: 1 });
      syncAllLiquidThumbs(true);
    });
    if (pendingCloudId && fastRouteRes?.notFound) {
      deepRouteResolved = true;
      showToast(t('toast.routeNotFound'), 3200);
    } else if (pendingCloudId) {
      showToast(getLang() === 'ja' ? '課題を読み込み中…' : 'Opening climb…', 6000);
    }
  }

  // Open scanned Profile QR (?climber=<uid>) immediately on frame 1 when REST/cache resolved!
  const openResolvedDeepProfile = (profObj) => {
    if (!urlClimberUid || deepProfileOpened) return;
    deepProfileOpened = true;
    const cleanProf = profObj || {};
    if (cleanProf.displayName) state.profileCache.set(urlClimberUid, cleanProf);
    openClimberModal(urlClimberUid, cleanProf);
  };

  if (urlClimberUid) {
    if (fastProfileRes?.ok && fastProfileRes.profile) {
      openResolvedDeepProfile(fastProfileRes.profile);
    } else if (state.profileCache.has(urlClimberUid)) {
      openResolvedDeepProfile(state.profileCache.get(urlClimberUid));
    } else if (!fastProfileRes) {
      showToast(getLang() === 'ja' ? 'プロフィールを読み込み中…' : 'Opening profile…', 6000);
    }
  }

  // If slow mobile network kept fast REST promise in flight past 1.4s, resolve as soon as it lands!
  if (fastRoutePromise && !deepRouteResolved && !fastRouteRes) {
    fastRoutePromise.then((res) => {
      if (deepRouteResolved) return;
      if (res?.ok && res.route) {
        hideToast();
        openResolvedDeepRoute(res.route, { fly: true });
      } else if (res?.notFound) {
        deepRouteResolved = true;
        showToast(t('toast.routeNotFound'), 3200);
      }
    });
  }
  if (fastProfilePromise && !deepProfileOpened && !fastProfileRes) {
    fastProfilePromise.then((res) => {
      if (deepProfileOpened) return;
      if (res?.ok && res.profile) {
        hideToast();
        openResolvedDeepProfile(res.profile);
      }
    });
  }

  document.fonts?.ready?.then(() => syncAllLiquidThumbs(true));

  // Support in-app #r= hash navigation (ephemeral, never persists to localStorage!)
  window.addEventListener('hashchange', () => {
    const hashRoute = decodeRouteFromHash();
    if (!hashRoute) return;
    const matchId = hashRoute.cloudId || hashRoute.id;
    const existing = getRouteById(matchId);
    const target = existing || hashRoute;
    if (!existing) {
      state.routes = sortRoutes([hashRoute, ...state.routes]);
      rebuildRouteIndex();
    }
    activateCategoryTab(target.category, true);
    renderRouteLists();
    enterClimbMode(target, { fly: true });
  });

  // Background cloud sync + SDK fallback for ?c=<id> / ?route=<id> / ?climber=<uid> (FIX-1 + IDEA-16)
  initCloud({ onAuthChange: handleAuthSessionChange }).then(async () => {
    renderAccountUI();
    if (pendingCloudId && !deepRouteResolved) {
      const liveRoute = getRouteById(pendingCloudId) || (isCloudReady() ? await fetchCloudRouteById(pendingCloudId) : null);
      if (liveRoute) {
        hideToast();
        openResolvedDeepRoute(liveRoute, { fly: !shared });
      } else if (!shared) {
        showToast(isCloudReady() ? t('toast.routeNotFound') : t('toast.loadError', { msg: t('common.offline') }), 0, {
          actionLabel: t('toast.loadRetryBtn'),
          onAction: () => window.location.reload(),
        });
      }
    }
    if (urlClimberUid) {
      let prof = state.profileCache.get(urlClimberUid) || null;
      if (isCloudReady()) {
        try {
          const pMap = await hydratePublicProfiles([urlClimberUid]);
          if (pMap?.has(urlClimberUid)) {
            prof = pMap.get(urlClimberUid);
            state.profileCache.set(urlClimberUid, prof);
          }
        } catch (_) {}
      }
      if (!deepProfileOpened) {
        hideToast();
        openResolvedDeepProfile(prof || {});
      } else if (document.getElementById('climber-modal')?.open && state.climberProfileUid === urlClimberUid) {
        // Hydrate Recent Sends & fresh profile fields once Firebase SDK becomes ready!
        openClimberModal(urlClimberUid, prof || {});
      }
    }
  });

  // Spark read discipline: respect 60-min TTL on tab return + retry offline ascents + flush debounced saves
  window.addEventListener('pagehide', flushLocalSavesNow);
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'hidden') {
      hiddenAtMs = Date.now();
      flushLocalSavesNow();
    } else if (document.visibilityState === 'visible') {
      requestRender();
      if (isCloudReady()) {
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
    }
  });
  window.addEventListener('online', () => {
    // BUG-C5 & BUG-B3: Re-init Firebase if booted offline, retry failed panel WebPs, and flush dirty ascents!
    if (!isCloudReady() && isCloudConfigured()) {
      initCloud({ onAuthChange: handleAuthSessionChange }).then(() => {
        renderAccountUI();
        retryDirtyAscents();
      }).catch(() => {});
    } else if (isCloudReady()) {
      retryDirtyAscents();
    }
    retryFailedPanelTextures();
  });

  // ---- Wire Events ----
  document.getElementById('toast-action-btn').addEventListener('click', () => {
    hideToast();
    if (toastActionCb) toastActionCb();
  });
  document.getElementById('toast-close-btn').addEventListener('click', hideToast);

  document.getElementById('send-prompt-save-btn')?.addEventListener('click', () => {
    haptic(8);
    const targetRoute = getRouteById(sendSharePromptState.routeId);
    cancelSendSharePrompt({ immediate: true });
    if (targetRoute) openRouteShareModal(targetRoute, { initialMode: 'card' });
  });
  document.getElementById('send-prompt-later-btn')?.addEventListener('click', () => {
    haptic(6);
    cancelSendSharePrompt();
  });

  // Living B-River Venue Pill -> opens B-River Hita Venue & Activity sheet
  document.getElementById('brand-home-btn')?.addEventListener('click', () => {
    haptic(6);
    openPulseModal();
  });
  document.getElementById('venue-overview-btn')?.addEventListener('click', () => {
    haptic(6);
    closeModalAnimated(document.getElementById('pulse-modal'));
    setWallFilter('overview', { fly: true });
  });
  document.getElementById('fit-cam-btn').addEventListener('click', () => {
    haptic(6);
    if (state.userOrbited) {
      flyCameraTo(state.wallFilter || 'overview');
    } else if (state.wallFilter !== 'overview' || state.focusedKey !== 'overview') {
      setWallFilter('overview', { fly: true });
    } else {
      flyCameraTo('overview');
    }
  });
  document.getElementById('wall-filter-clear')?.addEventListener('click', () => setWallFilter('overview', { fly: true }));

  document.getElementById('pulse-refresh-btn')?.addEventListener('click', () => {
    haptic(6);
    renderPulseModalBody(true);
  });
  document.getElementById('pulse-modal-close')?.addEventListener('click', () => {
    closeModalAnimated(document.getElementById('pulse-modal'));
  });
  document.getElementById('hold-lookup-close')?.addEventListener('click', dismissHoldLookup);

  // Floating Bottom Liquid Glass Island: Live Search + Clear + Filter Popover Reset
  const catSearchInput = document.getElementById('catalog-search-input');
  const catSearchClear = document.getElementById('catalog-search-clear');
  let catSearchDebounce = null;
  catSearchInput?.addEventListener('focus', () => {
    if (!isDesktopLayout() && state.appMode === 'browse' && state.sheetDetent !== 'full') {
      setSheetDetent('full');
    }
  });
  catSearchInput?.addEventListener('input', (e) => {
    const val = e.target.value;
    if (catSearchClear) catSearchClear.hidden = !val;
    clearTimeout(catSearchDebounce);
    catSearchDebounce = setTimeout(() => {
      state.catalogSearch = val;
      renderRouteLists();
    }, 150);
  });
  catSearchClear?.addEventListener('click', () => {
    haptic(6);
    state.catalogSearch = '';
    if (catSearchInput) {
      catSearchInput.value = '';
      catSearchInput.focus();
    }
    catSearchClear.hidden = true;
    renderRouteLists();
  });

  document.getElementById('catalog-filter-reset')?.addEventListener('click', () => {
    haptic(6);
    resetCatalogFiltersFor(state.activeTab || 'custom', { clearSearch: false });
    state.sortBy = 'grade';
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
  document.getElementById('warmup-shuffle-btn')?.addEventListener('click', (e) => {
    haptic(8);
    replayAnimClass(e.currentTarget, 'is-shuffling', 340);
    renderWarmupModalBody({ shuffle: true });
  });
  document.getElementById('warmup-modal-close')?.addEventListener('click', () => {
    closeModalAnimated(document.getElementById('warmup-modal'));
  });
  document.getElementById('warmup-start-btn')?.addEventListener('click', () => {
    const queue = state.warmupPreviewQueue.length
      ? state.warmupPreviewQueue
      : buildWarmupQueue(state.warmupTargetGrade);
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
      name: r.setterName || t('profile.climberFallback'),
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
  document.getElementById('mobile-dim-orb')?.addEventListener('click', () => {
    toggleWallDimming({ announceToast: true });
  });
  document.getElementById('desk-dim-orb')?.addEventListener('click', () => {
    toggleWallDimming({ announceToast: true });
  });
  document.getElementById('pop-spotlight-btn').addEventListener('click', () => {
    closeClimbMorePopover();
    toggleWallDimming();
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
      const active = b.dataset.reportReason === state.reportReason;
      b.setAttribute('aria-pressed', String(active));
      b.setAttribute('aria-checked', String(active));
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
  document.getElementById('pop-hide-btn')?.addEventListener('click', () => {
    closeClimbMorePopover();
    handleToggleHideActiveRoute();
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
  document.getElementById('desk-hide-btn')?.addEventListener('click', handleToggleHideActiveRoute);
  document.getElementById('desk-delete-btn').addEventListener('click', handleDeleteActiveRoute);

  // Smooth Grid-Row Mobile Beta Drawer toggle (defer camera offset until drawer finishes so WebGL doesn't invalidate glass mid-transition!)
  let betaCamTimer = null;
  const toggleMobileBetaDrawer = () => {
    const btn = document.getElementById('mobile-beta-toggle');
    const drawer = document.getElementById('mobile-beta-drawer');
    if (!btn || !drawer) return;
    const nextOpen = drawer.dataset.open !== 'true';
    if (nextOpen && kyuTrayState.open) {
      setKyuTrayOpen(false);
      const r = getActiveRoute();
      if (r) updateGradeVoteCapsules(r);
    }
    setOpenAttr(drawer, nextOpen);
    btn.setAttribute('aria-expanded', String(nextOpen));
    haptic(6);
    clearTimeout(betaCamTimer);
    betaCamTimer = setTimeout(() => updateCameraTargetOffset(false), 240);
  };
  document.getElementById('mobile-beta-toggle').addEventListener('click', toggleMobileBetaDrawer);

  // Jewel Grade / Post-Top Vote Re-entry Capsule (Mobile + Desktop)
  for (const prefix of ['mobile', 'desk']) {
    document.getElementById(`${prefix}-grade-vote-btn`)?.addEventListener('click', () => {
      const r = getActiveRoute();
      if (!r) return;
      if (getAscentStatus(r.id) !== 'top') {
        if (prefix === 'mobile') toggleMobileBetaDrawer();
        return;
      }
      haptic(6);
      const nextOpen = !kyuTrayState.open;
      if (!nextOpen) kyuTrayState.dismissed = true;
      setKyuTrayOpen(nextOpen, { trigger: 'manual' });
      updateGradeVoteCapsules(r);
    });

    document.getElementById(`${prefix}-kyu-close-btn`)?.addEventListener('click', () => {
      const r = getActiveRoute();
      kyuTrayState.dismissed = true;
      setKyuTrayOpen(false);
      haptic(5);
      if (r) updateGradeVoteCapsules(r);
    });

    document.getElementById(`${prefix}-kyu-more-btn`)?.addEventListener('click', () => {
      kyuTrayState.expanded = !kyuTrayState.expanded;
      haptic(6);
      for (const p of ['mobile', 'desk']) {
        const tray = document.getElementById(`${p}-kyu-tray`);
        const mb = document.getElementById(`${p}-kyu-more-btn`);
        if (tray) tray.dataset.expanded = String(kyuTrayState.expanded);
        if (mb) mb.setAttribute('aria-expanded', String(kyuTrayState.expanded));
      }
    });

    document.getElementById(`${prefix}-kyu-strip`)?.addEventListener('click', (e) => {
      const chip = e.target.closest('.kyu-chip');
      if (!chip || chip.dataset.gradeIdx === undefined) return;
      const r = getActiveRoute();
      if (!r) return;
      handleKyuTrayVote(r, Number(chip.dataset.gradeIdx), chip);
    });
  }

  // Reliable mobile touch press squish for .liquid-press controls
  document.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.liquid-press');
    if (el && !el.disabled) el.dataset.pressing = 'true';
  });
  const clearLiquidPress = () => {
    for (const el of document.querySelectorAll('[data-pressing="true"]')) delete el.dataset.pressing;
  };
  document.addEventListener('pointerup', clearLiquidPress);
  document.addEventListener('pointercancel', clearLiquidPress);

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
    const wasStart = ['start', 'start_l', 'start_r', 'start_2'].includes(state.activeTool);
    state.activeTool = state.startVariant;
    state.openMoreBar = false;
    // First tap selects Start cleanly; tapping Start again reveals Standard/Left/Right/Match!
    state.openStartBar = wasStart ? !state.openStartBar : false;
    haptic(8);
    renderSetterTools(false);
  });
  document.getElementById('tool-hold').addEventListener('click', () => {
    state.activeTool = 'hold';
    state.openStartBar = false;
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools(false);
  });
  document.getElementById('tool-top').addEventListener('click', () => {
    state.activeTool = 'top';
    state.openStartBar = false;
    state.openMoreBar = false;
    haptic(8);
    renderSetterTools(false);
  });
  document.getElementById('tool-more').addEventListener('click', () => {
    state.openStartBar = false;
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
      state.openStartBar = false;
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
    syncSetterHeatmapLegend();
    redrawAllPanels();
    if (state.viewMode === 'flat') renderFlatStrip();
  });
  document.getElementById('clear-holds-btn').addEventListener('click', async () => {
    if (isEditingGeometryLocked()) {
      showToast(t('save.geometryLockedNote'), 2600);
      return;
    }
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

  // Share / Story Card Studio / QR Code Modal
  const qrModal = document.getElementById('qr-modal');
  const stabCard = document.getElementById('stab-card');
  const stabSticker = document.getElementById('stab-sticker');
  const stabQr = document.getElementById('stab-qr');
  qrModal?.addEventListener('close', () => {
    closeCardSettingsPopover();
    clearShareHeroCache();
    state.shareFrozenCam = null;
  });
  document.getElementById('qr-back-btn')?.addEventListener('click', () => {
    if (state.qrReturnTo === 'profile') {
      handoffModal(qrModal, () => openProfileModal('logbook'), 'pop');
      return;
    }
    closeModalAnimated(qrModal);
  });
  document.getElementById('profile-qr-toggle-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleProfileQrMode();
  });
  document.getElementById('qr-modal-close').addEventListener('click', () => closeModalAnimated(qrModal));
  document.getElementById('qr-done-btn').addEventListener('click', () => closeModalAnimated(qrModal));
  stabCard?.addEventListener('click', () => { haptic(6); activateShareMode('card', false); });
  stabSticker?.addEventListener('click', () => { haptic(6); activateShareMode('sticker', false); });
  stabQr?.addEventListener('click', () => { haptic(6); activateShareMode('qr', false); });
  if (stabCard && stabSticker && stabQr) {
    const shareModes = ['card', 'sticker', 'qr'];
    wireTabKeyboardNav(document.getElementById('share-mode-bar'), [stabCard, stabSticker, stabQr], (idx) => {
      const targetMode = shareModes[idx] || 'card';
      if (targetMode === 'qr' && stabQr.hidden) return;
      activateShareMode(targetMode, false);
    });
  }
  // Route Book Option A Bookmarks Quick-Toggle Orb (Synced across Custom & Official + smart auto-switch!)
  document.getElementById('browse-bookmarks-btn')?.addEventListener('click', () => {
    haptic(6);
    const cat = state.activeTab || 'custom';
    const next = !state.projectsOnly[cat];
    state.projectsOnly.custom = next;
    state.projectsOnly.gym = next;
    if (next) {
      const otherCat = cat === 'custom' ? 'gym' : 'custom';
      const curHas = getFilteredRoutesForTab(cat).length > 0;
      const otherHas = getFilteredRoutesForTab(otherCat).length > 0;
      if (!curHas && otherHas) {
        activateCategoryTab(otherCat, false);
        return;
      }
    }
    renderRouteLists();
  });

  // Minimalist Instagram Tap-to-Switch Share Studio Controls + Settings Popover
  const cardSettingsBtn = document.getElementById('card-settings-btn');
  const cardSettingsPop = document.getElementById('card-settings-popover');
  const qrSwitchEl = document.getElementById('card-qr-switch');
  if (qrSwitchEl && 'switch' in HTMLInputElement.prototype) {
    qrSwitchEl.classList.add('has-native-switch');
  }
  cardSettingsBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCardSettingsPopover();
  });
  qrModal?.addEventListener('click', (e) => {
    if (!isCardSettingsOpen()) return;
    if (cardSettingsPop?.contains(e.target) || cardSettingsBtn?.contains(e.target)) return;
    closeCardSettingsPopover();
  });
  qrModal?.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isCardSettingsOpen()) {
      e.preventDefault();
      e.stopPropagation();
      closeCardSettingsPopover();
      cardSettingsBtn?.focus();
    }
  });

  cardSettingsPop?.addEventListener('click', (e) => {
    const fmtBtn = e.target.closest('button[data-card-format]');
    if (fmtBtn) {
      const wantSticker = fmtBtn.dataset.cardFormat === 'sticker';
      if (state.cardSticker !== wantSticker) {
        state.cardSticker = wantSticker;
        haptic(6);
        syncShareCardControls();
        renderStoryCardCanvas();
        animateShareCanvasSwap(0);
      }
      return;
    }
    const ratioBtn = e.target.closest('button[data-card-ratio]');
    if (ratioBtn) {
      const next = ratioBtn.dataset.cardRatio;
      if (next && state.cardRatio !== next) {
        state.cardRatio = next;
        haptic(6);
        syncShareCardControls();
        renderStoryCardCanvas();
        animateShareCanvasSwap(0);
      }
      return;
    }
    const angleBtn = e.target.closest('button[data-card-angle]');
    if (angleBtn) {
      const next = angleBtn.dataset.cardAngle === 'user' ? 'user' : 'auto';
      if (state.cardCameraMode !== next) {
        state.cardCameraMode = next;
        haptic(6);
        syncShareCardControls();
        renderStoryCardCanvas();
        animateShareCanvasSwap(0);
      }
      return;
    }
    const modeBtn = e.target.closest('button[data-card-mode]');
    if (modeBtn) {
      const next = modeBtn.dataset.cardMode === 'ascent' ? 'ascent' : 'problem';
      if (state.cardMode !== next) {
        state.cardMode = next;
        haptic(6);
        syncShareCardControls();
        renderStoryCardCanvas();
        animateShareCanvasSwap(0);
      }
      return;
    }
    const rangeBtn = e.target.closest('button[data-card-range]');
    if (rangeBtn) {
      const wantToday = rangeBtn.dataset.cardRange === 'today';
      if (state.shareSessionTodayOnly !== wantToday) {
        state.shareSessionTodayOnly = wantToday;
        document.getElementById('qr-modal-title').textContent = wantToday ? t('session.todayTitle') : t('profile.tabLogbook');
        haptic(6);
        syncShareCardControls();
        renderStoryCardCanvas();
        animateShareCanvasSwap(0);
      }
      return;
    }
    const statBtn = e.target.closest('button[data-card-statstyle]');
    if (statBtn) {
      const next = ['auto', 'abstract', 'flash'].includes(statBtn.dataset.cardStatstyle) ? statBtn.dataset.cardStatstyle : 'auto';
      if (state.cardStatStyle !== next) {
        state.cardStatStyle = next;
        haptic(6);
        syncShareCardControls();
        renderStoryCardCanvas();
        animateShareCanvasSwap(0);
      }
    }
  });
  qrSwitchEl?.addEventListener('change', () => {
    state.cardShowQr = Boolean(qrSwitchEl.checked);
    haptic(6);
    renderStoryCardCanvas();
  });

  // Style Indicator Dots (direct jump to Spine / Editorial / Swiss)
  document.getElementById('card-style-dots')?.addEventListener('click', (e) => {
    const dot = e.target.closest('button[data-card-style]');
    if (!dot) return;
    selectCardVisualStyle(dot.dataset.cardStyle || 'spine');
  });

  // Tap OR Swipe on Hero Card Stage cycles Spine → Editorial → Swiss!
  const cardStageEl = document.getElementById('story-card-stage');
  if (cardStageEl) {
    let gestureStart = null;
    cardStageEl.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      gestureStart = { x: e.clientX, y: e.clientY, id: e.pointerId, t: Date.now() };
    });
    cardStageEl.addEventListener('pointerup', (e) => {
      if (!gestureStart || e.pointerId !== gestureStart.id) return;
      const dx = e.clientX - gestureStart.x;
      const dy = e.clientY - gestureStart.y;
      const dt = Date.now() - gestureStart.t;
      gestureStart = null;
      if (isCardSettingsOpen()) {
        closeCardSettingsPopover();
        return;
      }
      if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        stepCardVisualStyle(dx < 0 ? 1 : -1);
      } else if (Math.hypot(dx, dy) < 14 && dt < 340) {
        stepCardVisualStyle(1);
      }
    });
    cardStageEl.addEventListener('pointercancel', () => { gestureStart = null; });
    cardStageEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        stepCardVisualStyle(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepCardVisualStyle(-1);
      }
    });
  }

  document.getElementById('story-card-copy-btn')?.addEventListener('click', copyStoryCardSticker);
  document.getElementById('story-card-download-btn')?.addEventListener('click', downloadStoryCardPng);
  document.getElementById('story-card-share-btn')?.addEventListener('click', shareStoryCardImage);

  document.getElementById('native-share-btn').addEventListener('click', async () => {
    const url = document.getElementById('share-url-input').value;
    let title = 'B-River 3D';
    if (state.shareProfileMode || state.shareSessionMode) {
      title = `${getCurrentIdentity().name} · ${t('crew.shareProfileTitle')}`;
    } else {
      const target = state.shareRouteObj || getActiveRoute();
      if (target) title = `${target.name} (${formatGradeText(getGradeInfo(target.gradeIndex))})`;
    }
    try { await navigator.share({ title, url }); } catch (_) {}
  });
  document.getElementById('qr-download-btn').addEventListener('click', async () => {
    const url = document.getElementById('share-url-input')?.value || window.location.href;
    const baseName = (state.shareProfileMode || state.shareSessionMode)
      ? getCurrentIdentity().name
      : (state.shareRouteObj?.name || getActiveRoute()?.name || 'climb');
    const slug = safeFileSlug(baseName, 'qr');
    const blob = await renderQrPngBlob(url, {
      size: 1024,
      brandCorner: true,
      fallbackLabel: t('qr.tooLongFallback'),
    });
    if (!blob) return;
    const fname = `b-river-${slug}-qr-${Date.now().toString(36).slice(-4)}.png`;
    if (isIosDevice() && supportsNativeImageFileShare()) {
      const file = new File([blob], fname, { type: 'image/png' });
      try {
        haptic(8);
        await navigator.share({ files: [file] });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    triggerBlobDownload(blob, fname);
    showToast(t('qr.savedPngToast'), 1800, { allowOverModal: true });
  });

  // 2-Tab Profile Sheet (Logbook | Settings) + WAI-ARIA Arrow Keys + Share Profile QR + Today Session Share
  const accountModal = document.getElementById('account-modal');
  const ptabLog = document.getElementById('ptab-logbook');
  const ptabSet = document.getElementById('ptab-settings');
  document.getElementById('account-open-btn').addEventListener('click', () => openProfileModal('logbook'));
  document.getElementById('account-modal-close').addEventListener('click', () => closeModalAnimated(accountModal));
  document.getElementById('profile-share-card-btn')?.addEventListener('click', () => openTodaySessionShareCard({ todayOnly: false }));
  document.getElementById('profile-share-qr-btn')?.addEventListener('click', openProfileShareQrModal);
  document.getElementById('today-session-share-btn')?.addEventListener('click', () => openTodaySessionShareCard({ todayOnly: true }));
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

  // Quiet Editorial 1-Menu Collection Filter Popover + Collapsible Search + Collapsible Achievements/Crew
  const logFilterPop = document.getElementById('logbook-filter-popover');
  for (const b of document.querySelectorAll('#logbook-filter-bar [data-log-filter]')) {
    b.addEventListener('click', () => {
      state.logbookFilter = b.dataset.logFilter;
      haptic(6);
      closePopoverAnimated(logFilterPop);
      renderAccountModalStats();
      const ll = document.getElementById('logbook-list');
      if (ll && !prefersReducedMotion()) {
        ll.classList.remove('is-list-settle');
        void ll.offsetWidth;
        ll.classList.add('is-list-settle');
      }
    });
  }
  const logSearchToggle = document.getElementById('logbook-search-toggle');
  const logSearchWrap = document.getElementById('logbook-search-wrap');
  const logSearchInput = document.getElementById('logbook-search-input');
  logSearchToggle?.addEventListener('click', () => {
    state.logbookSearchOpen = !state.logbookSearchOpen;
    setOpenAttr(logSearchWrap, state.logbookSearchOpen);
    logSearchToggle.setAttribute('aria-expanded', String(state.logbookSearchOpen));
    haptic(6);
    if (state.logbookSearchOpen) {
      requestAnimationFrame(() => logSearchInput?.focus());
    } else if (state.logbookSearch) {
      state.logbookSearch = '';
      if (logSearchInput) logSearchInput.value = '';
      renderAccountModalStats();
    }
  });
  const achToggle = document.getElementById('editorial-ach-toggle');
  const achWrap = document.getElementById('editorial-ach-wrap');
  achToggle?.addEventListener('click', () => {
    state.editorialAchOpen = !state.editorialAchOpen;
    setOpenAttr(achWrap, state.editorialAchOpen);
    achToggle.setAttribute('aria-expanded', String(state.editorialAchOpen));
    haptic(6);
  });

  document.getElementById('collection-active-filter-clear').addEventListener('click', () => {
    state.logbookGradeFilter = null;
    state.logbookWallFilter = null;
    state.logbookMedalFilter = null;
    haptic(6);
    renderAccountModalStats();
  });
  let logSearchDebounce = null;
  logSearchInput?.addEventListener('input', (e) => {
    const val = e.target.value;
    clearTimeout(logSearchDebounce);
    logSearchDebounce = setTimeout(() => {
      state.logbookSearch = val;
      renderAccountModalStats();
    }, 150);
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
      name: r.setterName || t('profile.climberFallback'),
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
  climberModal?.addEventListener('close', clearClimberUrlQuery);
  const ctabSets = document.getElementById('ctab-sets');
  const ctabSends = document.getElementById('ctab-sends');
  document.getElementById('climber-modal-close').addEventListener('click', () => closeModalAnimated(climberModal));
  document.getElementById('climber-back-btn').addEventListener('click', () => {
    if (state.climberReturnTo === 'profile') {
      handoffModal(climberModal, () => openProfileModal('logbook'), 'pop');
      return;
    }
    if (state.climberReturnTo === 'pulse') {
      handoffModal(climberModal, () => openPulseModal(), 'pop');
      return;
    }
    const returnId = state.climberReturnToRouteId;
    if (returnId) {
      const r = state.routes.find((x) => x.id === returnId);
      if (r) {
        handoffModal(climberModal, () => openAscentsModal(r), 'pop');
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

  // Unified Display Name, Height, Privacy Controls, Custom 2-Stop OKLCH Gradient Studio & 24-Icon Pack
  document.getElementById('display-name-form').addEventListener('submit', handleDisplayNameSubmit);
  document.getElementById('pref-use-google-photo').addEventListener('change', async (e) => {
    const nextUse = Boolean(e.target.checked);
    applyBadgeChange({ useGooglePhoto: nextUse });
    // SEC-H9: Scrub historical Google photo URLs from public routes & profile when opted out!
    if (!nextUse && isCloudReady() && isVerifiedCloudUser()) {
      try {
        await scrubMyPublicPhotos(state.routes);
        for (const r of state.routes) {
          if (r.setterUid === state.cloudUser?.uid) r.setterPhoto = '';
        }
        showToast(t('toast.photosScrubbed'), 2200, { allowOverModal: true });
      } catch (_) {}
    }
  });
  document.getElementById('pref-private-logbook')?.addEventListener('change', (e) => {
    const priv = Boolean(e.target.checked);
    state.guestProfile.privateLogbook = priv;
    if (state.cloudUser) state.cloudUser = { ...state.cloudUser, privateLogbook: priv };
    saveGuestProfile();
    haptic(6);
    if (isCloudReady() && isVerifiedCloudUser() && !getCurrentIdentity().isBanned) {
      saveUserListsToCloud({ privateLogbook: priv, fallbackName: getCurrentIdentity().name }).catch(() => {});
    }
    showToast(priv ? t('privacy.privateLogbookEnabled') : t('privacy.privateLogbookDisabled'), 2200, { allowOverModal: true });
  });

  const gradToggle = document.getElementById('badge-grad-toggle');
  const gradWrap = document.getElementById('badge-gradient-wrap');
  gradToggle?.addEventListener('click', () => {
    state.badgeGradOpen = !state.badgeGradOpen;
    setOpenAttr(gradWrap, state.badgeGradOpen);
    gradToggle.setAttribute('aria-expanded', String(state.badgeGradOpen));
    haptic(6);
  });

  const commitCustomGradient = (overrides = {}) => {
    const parsed = parseAvatarColor(getCurrentIdentity().avatarColor);
    const c1 = String(overrides.c1 || document.getElementById('badge-grad-c1')?.value || parsed.c1).toUpperCase();
    const c2 = String(overrides.c2 || document.getElementById('badge-grad-c2')?.value || parsed.c2 || parsed.c1).toUpperCase();
    const angle = [45, 90, 135, 180].includes(Number(overrides.angle)) ? Number(overrides.angle) : parsed.angle;
    const token = c1 === c2 ? c1 : `${c1}:${c2}:${angle}`;
    if (sanitizeAvatarColor(token)) {
      applyBadgeChange({ avatarColor: token, useGooglePhoto: false });
    }
  };
  document.getElementById('badge-grad-c1')?.addEventListener('input', (e) => commitCustomGradient({ c1: e.target.value }));
  document.getElementById('badge-grad-c2')?.addEventListener('input', (e) => commitCustomGradient({ c2: e.target.value }));
  document.getElementById('badge-grad-swap')?.addEventListener('click', () => {
    const c1El = document.getElementById('badge-grad-c1');
    const c2El = document.getElementById('badge-grad-c2');
    if (!c1El || !c2El) return;
    const a = c1El.value, b = c2El.value;
    c1El.value = b; c2El.value = a;
    commitCustomGradient({ c1: b, c2: a });
  });
  document.getElementById('badge-grad-shuffle')?.addEventListener('click', () => {
    const randHex = () => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0').toUpperCase();
    const angles = [45, 90, 135, 180];
    const c1 = randHex(), c2 = randHex();
    const angle = angles[Math.floor(Math.random() * angles.length)];
    const randIcon = BADGE_ICONS[Math.floor(Math.random() * BADGE_ICONS.length)]?.id || 'initials';
    const c1El = document.getElementById('badge-grad-c1');
    const c2El = document.getElementById('badge-grad-c2');
    if (c1El) c1El.value = c1;
    if (c2El) c2El.value = c2;
    applyBadgeChange({ avatarColor: `${c1}:${c2}:${angle}`, avatarIcon: randIcon, useGooglePhoto: false });
  });
  for (const ab of document.querySelectorAll('#badge-grad-angles [data-grad-angle]')) {
    ab.addEventListener('click', () => commitCustomGradient({ angle: Number(ab.dataset.gradAngle) }));
  }

  const iconsMoreBtn = document.getElementById('badge-icons-more-btn');
  const iconsAllWrap = document.getElementById('badge-icons-all-wrap');
  iconsMoreBtn?.addEventListener('click', () => {
    state.badgeIconsAllOpen = !state.badgeIconsAllOpen;
    setOpenAttr(iconsAllWrap, state.badgeIconsAllOpen);
    iconsMoreBtn.setAttribute('aria-expanded', String(state.badgeIconsAllOpen));
    iconsMoreBtn.textContent = state.badgeIconsAllOpen ? t('settings.allIconsLess') : t('settings.allIconsMore');
    haptic(6);
  });
  for (const cb of document.querySelectorAll('#badge-icon-cats [data-icon-cat]')) {
    cb.addEventListener('click', () => {
      state.badgeIconCat = cb.dataset.iconCat || 'all';
      haptic(6);
      renderBadgeIconAllGrid();
    });
  }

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
  document.getElementById('pref-solid-ui')?.addEventListener('change', (e) => {
    haptic(6);
    applySurfacePreference(Boolean(e.target.checked), true);
  });
  document.getElementById('pref-spotlight').addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    if (on && normalizeWallDim(state.prefs.wallDim, DEFAULT_WALL_DIM) <= 0) {
      state.prefs.wallDim = ENABLED_WALL_DIM;
    }
    state.prefs.spotlight = on;
    state.spotlight = on;
    savePrefs();
    syncWallDimSliderUI();
    redrawAllPanels();
    if (renderer && scene && camera && state.viewMode !== 'flat' && !webglContextLost) {
      renderer.render(scene, camera);
    }
    syncClimbDimToggleUI();
  });
  let wallDimRaf = 0;
  const wallDimSlider = document.getElementById('pref-wall-dim');
  if (wallDimSlider) {
    const applyWallDimSlider = (persist) => {
      const pct = normalizeWallDim(wallDimSlider.value, DEFAULT_WALL_DIM);
      state.prefs.wallDim = pct;
      state.spotlight = pct > 0;
      state.prefs.spotlight = state.spotlight;
      const sp = document.getElementById('pref-spotlight');
      if (sp) sp.checked = state.spotlight;
      syncWallDimSliderUI();
      if (persist) savePrefs();
      if (!wallDimRaf) {
        wallDimRaf = requestAnimationFrame(() => {
          wallDimRaf = 0;
          redrawAllPanels();
          if (renderer && scene && camera && state.viewMode !== 'flat' && !webglContextLost) {
            renderer.render(scene, camera);
          }
          syncClimbDimToggleUI();
        });
      }
    };
    wallDimSlider.addEventListener('input', () => applyWallDimSlider(false));
    wallDimSlider.addEventListener('change', () => applyWallDimSlider(true));
  }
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
    if (e.key === SURFACE_KEY) applySurfacePreference(e.newValue !== 'glass', false);
    if (e.key === LANG_KEY && (e.newValue === 'ja' || e.newValue === 'en')) {
      applyLanguage(e.newValue, { persist: false, announceSwitch: false });
    }
    // SEC-C2: Cross-tab sign-out broadcast wipes memory/state immediately in every open tab!
    if (e.key === SIGNOUT_BROADCAST_KEY) {
      state.cloudUser = null;
      state.authSession = null;
      wipeAllUserScopedState({ clearLocalRoutes: true });
      renderRouteLists();
      renderAccountUI();
      if (state.appMode === 'climb') renderClimbView();
    }
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.themePref === 'light dark') applyThemePreference('light dark', false);
  });

  // Account, Sign-Out Security Cleanup (SEC-C2), Delete Account (SEC-H9) & JSON Backup Portability
  document.getElementById('google-signin-btn').addEventListener('click', triggerGoogleLinkFlow);
  document.getElementById('google-signout-btn').addEventListener('click', async () => {
    const ok = await confirmAction({
      title: t('confirm.signOutTitle'),
      desc: t('confirm.signOutDesc'),
      okLabel: t('confirm.signOutOk'),
      cancelLabel: t('confirm.staySignedIn'),
    });
    if (!ok) return;
    // SEC-C2: Wipe ALL user-scoped memory, localStorage, cross-tab state AND Firestore IndexedDB!
    state.cloudUser = null;
    state.authSession = null;
    wipeAllUserScopedState({ clearLocalRoutes: true });
    try { localStorage.setItem(SIGNOUT_BROADCAST_KEY, String(Date.now())); } catch (_) {}
    await clearCloudPersistenceOnSignOut();
    renderRouteLists();
    renderAccountUI();
    showToast(t('toast.signedOut'), 2200, { allowOverModal: true });
  });

  document.getElementById('delete-account-btn')?.addEventListener('click', async () => {
    if (!isVerifiedCloudUser() || !isCloudReady()) return;
    const ok = await confirmAction({
      title: t('confirm.deleteAccountTitle'),
      desc: t('confirm.deleteAccountDesc'),
      okLabel: t('confirm.deleteAccountOk'),
      cancelLabel: t('confirm.keep'),
    });
    if (!ok) return;
    const btn = document.getElementById('delete-account-btn');
    if (btn) btn.disabled = true;
    try {
      await deleteMyCloudAccountAndData(state.routes);
      state.cloudUser = null;
      state.authSession = null;
      wipeAllUserScopedState({ clearLocalRoutes: true });
      try { localStorage.setItem(SIGNOUT_BROADCAST_KEY, String(Date.now())); } catch (_) {}
      renderRouteLists();
      renderAccountUI();
      showToast(t('toast.accountDeleted'), 3200, { allowOverModal: true });
    } catch (err) {
      console.warn('Delete account failed:', err);
      showToast(t('toast.accountDeleteFailed'), 3200, { allowOverModal: true });
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  let lastManualRefreshAt = 0;
  const refreshCloud = async () => {
    const now = Date.now();
    if (now - lastManualRefreshAt < 60_000) {
      showToast(t('toast.refreshCooldown'), 1800, { allowOverModal: true });
      return;
    }
    lastManualRefreshAt = now;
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

  // Gym Wall QR Placards (Printable SVG + Safe DOM Print + Smooth handoffModal!)
  const gymQrModal = document.getElementById('gym-qr-modal');
  document.getElementById('open-gym-qr-btn').addEventListener('click', () => {
    handoffModal(accountModal, () => {
      renderGymQrModal();
      openModalSafe(gymQrModal);
    });
  });
  document.getElementById('gym-qr-back-btn').addEventListener('click', () => {
    handoffModal(gymQrModal, () => openProfileModal('settings'), 'pop');
  });
  document.getElementById('gym-qr-close').addEventListener('click', () => closeModalAnimated(gymQrModal));
  document.getElementById('gym-qr-download-btn').addEventListener('click', async () => {
    const url = document.getElementById('gym-qr-url-input')?.value || window.location.href;
    const wallMap = {
      all: getWallLabel('overview'),
      a: getWallLabel('wall_A'),
      b: getWallLabel('wall_B'),
      c: getWallLabel('wall_C'),
      d: getWallLabel('wall_D'),
      e: getWallLabel('wall_E'),
      f: getWallLabel('wall_F'),
    };
    const wallTitle = wallMap[state.gymQrWall] || getWallLabel('overview');
    const blob = await renderGymPlacardPngBlob(url, wallTitle);
    if (!blob) return;
    const fname = `b-river-placard-${safeFileSlug(state.gymQrWall, 'wall')}-${Date.now().toString(36).slice(-4)}.png`;
    if (isIosDevice() && supportsNativeImageFileShare()) {
      const file = new File([blob], fname, { type: 'image/png' });
      try {
        haptic(8);
        await navigator.share({ files: [file] });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    triggerBlobDownload(blob, fname);
    showToast(t('qr.savedPngToast'), 1800, { allowOverModal: true });
  });
  document.getElementById('gym-qr-print-btn').addEventListener('click', () => {
    const svgHtml = document.getElementById('gym-qr-svg-host').innerHTML;
    openSafePrintWindow({ title: t('gymQr.printTitle'), singleSvg: svgHtml });
  });

  // Admin Studio (strictly hidden for non-admins — SEC-C3 & SEC-C4)
  const adminModal = document.getElementById('admin-modal');
  document.getElementById('admin-open-balance-btn')?.addEventListener('click', () => openAdminStudioView('balance'));
  document.getElementById('admin-open-batch-qr-btn')?.addEventListener('click', () => openAdminStudioView('batch_qr'));
  document.getElementById('admin-open-reports-btn')?.addEventListener('click', () => openAdminStudioView('reports'));
  document.getElementById('admin-open-bans-btn')?.addEventListener('click', () => openAdminStudioView('bans'));
  document.getElementById('admin-modal-back-btn')?.addEventListener('click', () => {
    handoffModal(adminModal, () => openProfileModal('settings'), 'pop');
  });
  document.getElementById('admin-modal-close')?.addEventListener('click', () => closeModalAnimated(adminModal));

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

  // Track popover light-dismiss timestamps across capture pointerdown + beforetoggle + toggle so outside taps & Escape NEVER double-dismiss underlying UI (v18 P0 fix)
  window.addEventListener('pointerdown', (e) => {
    const openPop = document.querySelector('.action-popover:popover-open, .action-popover.is-fallback-open');
    if (openPop && !e.target?.closest?.('.action-popover')) {
      lastPopoverCloseTs = performance.now();
    }
  }, true);
  const stampPopoverClose = (e) => {
    if (e.target?.classList?.contains('action-popover') && e.newState === 'closed') {
      lastPopoverCloseTs = performance.now();
    }
  };
  document.addEventListener('beforetoggle', stampPopoverClose, true);
  document.addEventListener('toggle', stampPopoverClose, true);

  // Keyboard shortcuts (Undo, Redo, topmost-first Escape, Prev/Next climb)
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
    } else if (e.key === 'Escape') {
      // 1. Open popover closes first (native Popover API handles it; never double-dismiss underlying sheet/mode!)
      const openPop = document.querySelector('.action-popover:popover-open, .action-popover.is-fallback-open');
      if (openPop || (performance.now() - lastPopoverCloseTs) < 120) {
        if (openPop && openPop.classList.contains('is-fallback-open')) closePopoverAnimated(openPop);
        return;
      }
      // 2. Active Reverse Hold Lookup closes next
      if (state.lookupHoldId) {
        e.preventDefault();
        dismissHoldLookup();
        return;
      }
      // 3. Open Setter sub-bars close before prompting draft discard
      if (state.appMode === 'create') {
        if (state.openMoreBar || state.openStartBar) {
          e.preventDefault();
          state.openMoreBar = false;
          state.openStartBar = false;
          renderSetterTools(false);
          return;
        }
        e.preventDefault();
        requestExitSetterMode();
      } else if (state.appMode === 'climb') {
        // 4. Open Floating Kyū Tray dismisses first, then Beta drawer, before leaving Climb mode
        if (kyuTrayState.open) {
          e.preventDefault();
          kyuTrayState.dismissed = true;
          setKyuTrayOpen(false);
          updateGradeVoteCapsules(getActiveRoute());
          return;
        }
        const betaDrawer = document.getElementById('mobile-beta-drawer');
        if (betaDrawer && betaDrawer.dataset.open === 'true') {
          e.preventDefault();
          setOpenAttr(betaDrawer, false);
          document.getElementById('mobile-beta-toggle')?.setAttribute('aria-expanded', 'false');
          updateCameraTargetOffset(false);
          return;
        }
        enterBrowseMode({ flyToCurrentWall: true });
      } else if (state.appMode === 'browse' && !isDesktopLayout()) {
        enterSpatialMode({ flyToCurrentWall: false });
      }
    } else if (state.appMode === 'climb') {
      if (e.key === 'ArrowLeft') stepClimb(-1);
      else if (e.key === 'ArrowRight') stepClimb(1);
    }
  });
  // First-visit language selector prompt (skip obstructing modal when landing via QR climb/profile deep link!)
  initFirstVisitLanguagePrompt({ skipPrompt: Boolean(pendingCloudId || shared || urlClimberUid) });
}

boot().catch((err) => {
  console.error(err);
  showToast(t('toast.loadError', { msg: err.message }), 5000, { allowOverModal: true });
});
