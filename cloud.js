/**
 * Open Climb 3D — Hardened Firebase Spark Free-Tier Sync Layer (v15)
 *
 * Pre-Release Security & Reliability Hardening:
 *  - A1 Public-Write Gate: Zero anonymous auth spam! Walk-in QR guests browse & log locally
 *    with 0 Firebase Auth calls; verified Google Sign-In required for public cloud writes.
 *  - Boot Race Fix: awaits fbAuth.authStateReady() before cloudReady = true and inside ensureCloudAuth().
 *  - Strict Input & URL Hygiene: Google-only avatar photo allowlist (zero tracking pixels!),
 *    strict URL-parsed beta video links, strict holds/focus/docId allowlists, finite Math.round ints.
 *  - Spark 50k Read Budget Protection: 60-min catalog cache + offline fallback getCachedCloudRoutes(),
 *    separate Official vs Community queries (spam can never displace official gym sets!),
 *    4-hour localStorage profile cache, 60s refresh cooldowns.
 *  - Privacy-First Defaults: useGooglePhoto defaults to false, scrubMyPublicPhotos(), Private Logbook
 *    mode, and full deleteMyCloudAccountAndData() + IndexedDB clear on Sign-Out.
 *  - Admin Moderation Suite: soft-hide routes, delete live vandal sends + repair podium,
 *    redact abusive profiles, manage /banned/{uid}, deterministic /reports IDs, and SEC-H3 promote fix.
 */

import { FIREBASE_CONFIG } from './firebase-config.js?v=10';

const RUNTIME_CFG_KEY = 'open_climb_firebase_cfg_v6';
const ROUTES_CACHE_KEY = 'open_climb_cloud_routes_cache_v16';
const LEGACY_ROUTES_CACHE_KEY = 'open_climb_cloud_routes_cache_v15';
const PROFILES_CACHE_KEY = 'open_climb_public_profiles_v15';
const REDIRECT_PREF_KEY = 'open_climb_redirect_pref_v15';
const ROUTES_CACHE_TTL_MS = 60 * 60 * 1000;   // 60 minutes (cuts Spark reads ~6x)
const PROFILE_CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours in localStorage
const PULSE_CACHE_TTL_MS = 5 * 60 * 1000;     // 5 minutes
const FORCE_REFRESH_COOLDOWN_MS = 60 * 1000;  // 60s cooldown on manual Refresh
const SDK_VER = '11.6.1';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const AVATAR_COLOR_RE = /^#[0-9A-Fa-f]{6}(:#[0-9A-Fa-f]{6}(:(45|90|135|180))?)?$/;
const DOC_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
const HOLD_KEY_RE = /^(wall_[A-F](_[a-z]+)?|campus)_[0-9]{1,4}$/;
const ALLOWED_HOLD_ROLES = new Set([
  'start', 'start_l', 'start_r', 'start_2', 'start_both',
  'hold', 'zone', 'top', 'foot', 'hand',
]);
const ALLOWED_FOCUS_KEYS = new Set([
  'overview', 'wall_A', 'wall_B', 'wall_C_left', 'wall_C',
  'wall_D_left', 'wall_D', 'wall_D_upper', 'wall_D_lower',
  'wall_D_right', 'wall_E', 'wall_F', 'campus',
]);
const ALLOWED_BETA_HOSTS = new Set([
  'instagram.com', 'youtube.com', 'youtu.be',
  'x.com', 'twitter.com', 'tiktok.com',
]);
const GOOGLE_AVATAR_HOST_RE = /^[a-z0-9-]+\.googleusercontent\.com$/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let sdk = null;
let currentAuthUser = null;
let cloudReady = false;
let lastForceRoutesAt = 0;
let lastForcePulseAt = 0;

// In-session caches to stay comfortably inside Spark 50k reads/day
const routeSendsCache = new Map();     // `${routeId}:${status}` -> { at, list }
const publicProfileCache = new Map();  // uid -> { at, profile }
const profileInflight = new Map();     // uid -> Promise
const climberSendsCache = new Map();   // uid -> { at, list }
let gymPulseCache = null;              // { at, list }

function safeInt(v, fallback = 0, min = 0, max = 10_000_000) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

export function isValidDocId(v) {
  return typeof v === 'string' && DOC_ID_RE.test(v);
}

export function sanitizeHexColor(v) {
  const s = String(v || '').trim();
  return HEX_COLOR_RE.test(s) ? s : '';
}

export function sanitizeAvatarColor(v) {
  const s = String(v || '').trim();
  return AVATAR_COLOR_RE.test(s) ? s : '';
}

/** Strict Google profile avatar URL allowlist — prevents IP tracking pixels & mixed content (CLI-H3) */
export function sanitizeAvatarPhotoUrl(v) {
  const s = String(v || '').trim();
  if (!s || s.length > 500 || /[\s"'<>]/.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    if (!GOOGLE_AVATAR_HOST_RE.test(u.hostname)) return '';
    return u.href;
  } catch (_) {
    return '';
  }
}

export function sanitizeBetaVideoUrl(v) {
  const s = String(v || '').trim().slice(0, 300);
  if (!s || /[\s"'<>]/.test(s)) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    const host = u.hostname.toLowerCase();
    const okHost = [...ALLOWED_BETA_HOSTS].some((h) => host === h || host.endsWith('.' + h));
    if (!okHost || !u.pathname || u.pathname === '/') return '';
    return u.href;
  } catch (_) {
    return '';
  }
}

export function isValidBetaVideoUrl(v) {
  const s = String(v || '').trim();
  if (!s) return true;
  return s.length <= 300 && Boolean(sanitizeBetaVideoUrl(s));
}

export function sanitizeHeightCm(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 100 || n > 230) return null;
  return n;
}

export function sanitizeFocusKey(v, fallback = 'wall_D') {
  const s = String(v || '').trim();
  return ALLOWED_FOCUS_KEYS.has(s) ? s : fallback;
}

export function sanitizeHoldsMap(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  let count = 0;
  for (const [k, val] of Object.entries(raw)) {
    if (count >= 45) break;
    if (FORBIDDEN_KEYS.has(k) || !HOLD_KEY_RE.test(k)) continue;
    if (typeof val !== 'string' || !ALLOWED_HOLD_ROLES.has(val)) continue;
    out[k] = val === 'start_both' ? 'start_2' : val;
    count++;
  }
  return out;
}

// Hydrate 4-hour publicProfileCache from localStorage (survives QR reloads, slashes profile reads!)
try {
  const raw = localStorage.getItem(PROFILES_CACHE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [uid, entry] of Object.entries(parsed)) {
        if (!isValidDocId(uid) || FORBIDDEN_KEYS.has(uid)) continue;
        if (entry && typeof entry.at === 'number' && (now - entry.at) < PROFILE_CACHE_TTL_MS) {
          const p = entry.profile;
          if (p && typeof p === 'object') {
            publicProfileCache.set(uid, {
              at: entry.at,
              profile: {
                uid,
                displayName: String(p.displayName || '').trim().slice(0, 48) || 'Climber',
                photoURL: sanitizeAvatarPhotoUrl(p.photoURL),
                avatarColor: sanitizeAvatarColor(p.avatarColor),
                avatarIcon: String(p.avatarIcon || '').slice(0, 24),
                useGooglePhoto: Boolean(p.useGooglePhoto),
                heightCm: sanitizeHeightCm(p.heightCm),
                topCount: safeInt(p.topCount, 0, 0, 100000),
                zoneCount: safeInt(p.zoneCount, 0, 0, 100000),
                faCount: safeInt(p.faCount, 0, 0, 100000),
                bestGradeIdx: safeInt(p.bestGradeIdx, -1, -1, 11),
              },
            });
          } else {
            publicProfileCache.set(uid, { at: entry.at, profile: null });
          }
        }
      }
    }
  }
} catch (_) {}

function persistProfileCacheSoon() {
  try {
    const obj = {};
    let count = 0;
    const now = Date.now();
    for (const [uid, entry] of publicProfileCache.entries()) {
      if (entry.profile && (now - entry.at) < PROFILE_CACHE_TTL_MS && count < 100) {
        obj[uid] = entry;
        count++;
      }
    }
    localStorage.setItem(PROFILES_CACHE_KEY, JSON.stringify(obj));
  } catch (_) {}
}

/** Detect in-app WebViews where Google OAuth blocks popups (LINE, IG, X, TikTok, FB, WeChat, Kakao, Slack, iOS WKWebView) */
export function detectInAppBrowser() {
  try {
    const ua = navigator.userAgent || '';
    if (/\bLine\//i.test(ua)) return 'LINE';
    if (/\bInstagram\b/i.test(ua)) return 'Instagram';
    if (/\b(Twitter|TwitterAndroid)\b/i.test(ua)) return 'X';
    if (/\b(BytedanceWebview|musical_ly|TikTok)\b/i.test(ua)) return 'TikTok';
    if (/\bBarcelona\b/i.test(ua)) return 'Threads';
    if (/\b(FBAN|FBAV)\b/i.test(ua)) return 'Facebook';
    if (/\bMicroMessenger\b/i.test(ua)) return 'WeChat';
    if (/\bKAKAOTALK\b/i.test(ua)) return 'KakaoTalk';
    if (/\bSlack\b/i.test(ua)) return 'Slack';
    const isIosWebView =
      /(iPhone|iPad|iPod).*AppleWebKit/i.test(ua) &&
      !/Safari|CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua) &&
      !window.navigator.standalone;
    if (isIosWebView) return 'In-App Browser';
  } catch (_) {}
  return '';
}

export function toEpochMs(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (!v) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
  const parsed = Date.parse(v);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function hasStaticFirebaseConfig() {
  return Boolean(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);
}

/** SEC-C3: Bundled production config ALWAYS takes precedence; runtime override disabled when static config exists */
export function getActiveFirebaseConfig() {
  if (hasStaticFirebaseConfig()) {
    return FIREBASE_CONFIG;
  }
  try {
    const raw = localStorage.getItem(RUNTIME_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.apiKey && parsed.projectId) {
        return parsed;
      }
    }
  } catch (_) {}
  return null;
}

export function saveRuntimeFirebaseConfig(cfgObj) {
  if (hasStaticFirebaseConfig()) {
    const e = new Error('STATIC_CONFIG_LOCKED');
    e.code = 'static-config-locked';
    throw e;
  }
  if (!cfgObj || typeof cfgObj !== 'object' || !cfgObj.apiKey || !cfgObj.projectId) {
    const e = new Error('INVALID_FIREBASE_CONFIG');
    e.code = 'invalid-config';
    throw e;
  }
  const pid = String(cfgObj.projectId).trim();
  const authDomain = String(cfgObj.authDomain || `${pid}.firebaseapp.com`).trim();
  if (!/^[a-z0-9-]{4,30}$/.test(pid) || !/^[a-z0-9-]+\.(firebaseapp\.com|web\.app)$/i.test(authDomain)) {
    const e = new Error('INVALID_FIREBASE_CONFIG');
    e.code = 'invalid-config';
    throw e;
  }
  const clean = {
    apiKey: String(cfgObj.apiKey).trim(),
    authDomain,
    projectId: pid,
    storageBucket: String(cfgObj.storageBucket || '').trim(),
    messagingSenderId: String(cfgObj.messagingSenderId || '').trim(),
    appId: String(cfgObj.appId || '').trim(),
  };
  try {
    localStorage.setItem(RUNTIME_CFG_KEY, JSON.stringify(clean));
  } catch (_) {}
  return clean;
}

export async function clearRuntimeFirebaseConfig() {
  try {
    if (fbAuth && sdk && currentAuthUser) {
      await sdk.signOut(fbAuth);
    }
  } catch (_) {}
  try { localStorage.removeItem(RUNTIME_CFG_KEY); } catch (_) {}
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  try { localStorage.removeItem(LEGACY_ROUTES_CACHE_KEY); } catch (_) {}
  currentAuthUser = null;
  cloudReady = false;
}

export function isCloudConfigured() {
  return Boolean(getActiveFirebaseConfig());
}

export function isCloudReady() {
  return cloudReady;
}

export function getAuthSession() {
  return currentAuthUser;
}

export function getSignedInUser() {
  return currentAuthUser && !currentAuthUser.isAnonymous && currentAuthUser.emailVerified
    ? currentAuthUser
    : null;
}

export function isVerifiedCloudUser() {
  return Boolean(getSignedInUser() && !currentAuthUser.isBanned);
}

export function isUserBanned() {
  return Boolean(currentAuthUser?.isBanned);
}

export function clearCloudSessionCaches() {
  routeSendsCache.clear();
  publicProfileCache.clear();
  profileInflight.clear();
  climberSendsCache.clear();
  gymPulseCache = null;
  lastForceRoutesAt = 0;
  lastForcePulseAt = 0;
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  try { localStorage.removeItem(LEGACY_ROUTES_CACHE_KEY); } catch (_) {}
  try { localStorage.removeItem(PROFILES_CACHE_KEY); } catch (_) {}
  try { localStorage.removeItem(RUNTIME_CFG_KEY); } catch (_) {}
  try { sessionStorage.removeItem('open_climb_public_profiles_v13'); } catch (_) {}
  try { sessionStorage.removeItem(REDIRECT_PREF_KEY); } catch (_) {}
}

function invalidateRouteSendsCache(routeId) {
  routeSendsCache.delete(`${routeId}:top`);
  routeSendsCache.delete(`${routeId}:zone`);
  gymPulseCache = null;
}

export function patchCachedCloudRoute(routeId, patchFn) {
  if (!routeId || typeof patchFn !== 'function') return;
  try {
    const cached = JSON.parse(localStorage.getItem(ROUTES_CACHE_KEY) || 'null');
    if (!cached || !Array.isArray(cached.routes)) return;
    let touched = false;
    cached.routes = cached.routes.map((r) => {
      if (r.id === routeId) {
        touched = true;
        return patchFn(r);
      }
      return r;
    });
    if (touched) {
      localStorage.setItem(ROUTES_CACHE_KEY, JSON.stringify(cached));
    }
  } catch (_) {}
}

export function upsertCachedCloudRoute(routeObj) {
  if (!routeObj || !isValidDocId(routeObj.id) || routeObj.source !== 'cloud') return;
  try {
    const raw = localStorage.getItem(ROUTES_CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const hasFullCache = Boolean(parsed && typeof parsed.at === 'number' && parsed.at > 0 && !parsed.partial);
    const list = (parsed && Array.isArray(parsed.routes)) ? [...parsed.routes] : [];
    const idx = list.findIndex((r) => r && r.id === routeObj.id);
    if (idx >= 0) list[idx] = routeObj;
    else list.unshift(routeObj);
    localStorage.setItem(ROUTES_CACHE_KEY, JSON.stringify({
      at: hasFullCache ? parsed.at : 0,
      partial: !hasFullCache,
      routes: list,
    }));
  } catch (_) {}
}

/** Decode a Firestore REST API v1 typed field value into plain JS values */
function decodeFirestoreRestValue(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    const vals = v.arrayValue?.values;
    return Array.isArray(vals) ? vals.map(decodeFirestoreRestValue) : [];
  }
  if ('mapValue' in v) {
    const out = {};
    const fields = v.mapValue?.fields;
    if (fields && typeof fields === 'object') {
      for (const [k, fv] of Object.entries(fields)) {
        if (FORBIDDEN_KEYS.has(k)) continue;
        out[k] = decodeFirestoreRestValue(fv);
      }
    }
    return out;
  }
  return null;
}

function decodeFirestoreRestDoc(docJson) {
  const out = {};
  const fields = docJson?.fields;
  if (fields && typeof fields === 'object') {
    for (const [k, fv] of Object.entries(fields)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      out[k] = decodeFirestoreRestValue(fv);
    }
  }
  return out;
}

/**
 * Zero-SDK ultra-fast single-doc public route fetch via Firestore REST v1 (~180ms cold!).
 * Obeys identical firestore.rules (allow get: if true) without waiting for Firebase ESM / IndexedDB / Auth.
 */
export async function fastFetchPublicRouteRest(routeId, { timeoutMs = 4500 } = {}) {
  if (!isValidDocId(routeId)) return { ok: false, invalid: true };
  const cfg = getActiveFirebaseConfig();
  if (!cfg?.projectId) return { ok: false, unconfigured: true };

  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const keyQ = cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : '';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/routes/${encodeURIComponent(routeId)}${keyQ}`;
    const resp = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: ctrl?.signal,
    });
    if (resp.status === 404) return { ok: false, notFound: true };
    if (!resp.ok) return { ok: false, transient: true, status: resp.status };
    const docJson = await resp.json();
    const plain = decodeFirestoreRestDoc(docJson);
    const route = hydrateCloudRouteDoc(routeId, plain);
    if (!route || !Object.keys(route.holds || {}).length) {
      return { ok: false, notFound: true };
    }
    upsertCachedCloudRoute(route);
    return { ok: true, route };
  } catch (err) {
    return { ok: false, transient: true, error: err?.message || 'network' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Zero-SDK ultra-fast public climber profile fetch via Firestore REST v1 (~180ms cold!).
 * Obeys identical firestore.rules (profiles/{uid} allow get: if true).
 */
export async function fastFetchPublicProfileRest(uid, { timeoutMs = 4500, force = false } = {}) {
  if (!isValidDocId(uid)) return { ok: false, invalid: true };
  const cached = publicProfileCache.get(uid);
  if (!force && cached?.profile && (Date.now() - cached.at) < PROFILE_CACHE_TTL_MS) {
    return { ok: true, profile: cached.profile, fromCache: true };
  }
  const cfg = getActiveFirebaseConfig();
  if (!cfg?.projectId) return { ok: false, unconfigured: true };

  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    const keyQ = cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : '';
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/(default)/documents/profiles/${encodeURIComponent(uid)}${keyQ}`;
    const resp = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: ctrl?.signal,
    });
    if (resp.status === 404) return { ok: false, notFound: true };
    if (!resp.ok) return { ok: false, transient: true, status: resp.status };
    const docJson = await resp.json();
    const d = decodeFirestoreRestDoc(docJson);
    const usePhoto = Boolean(d.useGooglePhoto);
    const profile = {
      uid,
      displayName: String(d.displayName || '').trim().slice(0, 48) || 'Climber',
      photoURL: usePhoto ? sanitizeAvatarPhotoUrl(d.photoURL) : '',
      avatarColor: sanitizeAvatarColor(d.avatarColor),
      avatarIcon: String(d.avatarIcon || '').slice(0, 24),
      useGooglePhoto: usePhoto,
      heightCm: sanitizeHeightCm(d.heightCm),
      topCount: safeInt(d.topCount, 0, 0, 100000),
      zoneCount: safeInt(d.zoneCount, 0, 0, 100000),
      faCount: safeInt(d.faCount, 0, 0, 100000),
      bestGradeIdx: safeInt(d.bestGradeIdx, -1, -1, 11),
    };
    publicProfileCache.set(uid, { at: Date.now(), profile });
    persistProfileCacheSoon();
    return { ok: true, profile };
  } catch (err) {
    return { ok: false, transient: true, error: err?.message || 'network' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** BUG-C5: Read cached cloud routes directly even when offline / cloudReady === false! */
export function getCachedCloudRoutes() {
  try {
    const raw = localStorage.getItem(ROUTES_CACHE_KEY) || localStorage.getItem(LEGACY_ROUTES_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.routes)) return [];
    return parsed.routes
      .filter((r) => r && typeof r === 'object' && isValidDocId(r.id))
      .map((r) => hydrateCloudRouteDoc(r.id, r));
  } catch (_) {
    return [];
  }
}

async function loadFirebaseSdk() {
  if (sdk) return sdk;
  const base = `https://www.gstatic.com/firebasejs/${SDK_VER}`;
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
  ]);
  sdk = { ...appMod, ...authMod, ...fsMod };
  return sdk;
}

function serializeAuthUser(user, stored = {}) {
  if (!user) return null;
  const googleName = (user.displayName || '').slice(0, 48);
  const effectiveName = (stored.displayName || googleName || '').slice(0, 48);
  return {
    uid: user.uid,
    isAnonymous: Boolean(user.isAnonymous),
    email: user.email || '',
    emailVerified: Boolean(user.emailVerified),
    isAdmin: Boolean(stored.isAdmin),
    isBanned: Boolean(stored.isBanned),
    displayName: effectiveName,
    googleName,
    photoURL: sanitizeAvatarPhotoUrl(user.photoURL || ''),
    avatarColor: sanitizeAvatarColor(stored.avatarColor),
    avatarIcon: String(stored.avatarIcon || '').slice(0, 24),
    // Decision C: privacy-first default (monogram/icon badge unless opted in!)
    useGooglePhoto: typeof stored.useGooglePhoto === 'boolean' ? stored.useGooglePhoto : false,
    privateLogbook: Boolean(stored.privateLogbook),
    heightCm: sanitizeHeightCm(stored.heightCm),
    projects: Array.isArray(stored.projects)
      ? [...new Set(stored.projects.filter((x) => isValidDocId(x)))].slice(0, 50)
      : [],
    crewUids: Array.isArray(stored.crewUids)
      ? [...new Set(stored.crewUids.filter((x) => isValidDocId(x) && x !== user.uid))].slice(0, 15)
      : [],
  };
}

/** Check /admins/{email} directly from server when online (prevents stale revoked-admin cache!) */
async function checkIsAdmin(user) {
  if (!user || user.isAnonymous || !user.email || !user.emailVerified || !fbDb || !sdk) return false;
  try {
    const emailKey = String(user.email).trim().toLowerCase();
    if (!emailKey) return false;
    const ref = sdk.doc(fbDb, 'admins', emailKey);
    const snap = typeof sdk.getDocFromServer === 'function'
      ? await sdk.getDocFromServer(ref).catch(() => sdk.getDoc(ref))
      : await sdk.getDoc(ref);
    return snap.exists();
  } catch (_) {
    return false;
  }
}

async function checkIsBanned(uid) {
  if (!uid || !fbDb || !sdk) return false;
  try {
    const snap = await sdk.getDoc(sdk.doc(fbDb, 'banned', uid));
    return snap.exists();
  } catch (_) {
    return false;
  }
}

async function syncOrReadUserProfile(user, preferred = {}) {
  if (!user || !fbDb || !sdk) return serializeAuthUser(user, preferred);
  if (user.isAnonymous || !user.emailVerified) {
    // Legacy anonymous sessions are treated read-only under A1; do not create new cloud records
    return serializeAuthUser(user, { ...preferred, isAdmin: false, isBanned: false });
  }

  try {
    const ref = sdk.doc(fbDb, 'users', user.uid);
    const [snap, isAdmin, isBanned] = await Promise.all([
      sdk.getDoc(ref),
      checkIsAdmin(user),
      checkIsBanned(user.uid),
    ]);
    const d = snap.exists() ? snap.data() : {};
    const existingName = String(d.displayName || '').trim();
    const finalName = (existingName || preferred.displayName || user.displayName || 'Climber').trim().slice(0, 48);
    const avatarColor = sanitizeAvatarColor(d.avatarColor || preferred.avatarColor || '');
    const avatarIcon = String(d.avatarIcon || preferred.avatarIcon || '').slice(0, 24);
    const useGooglePhoto = typeof d.useGooglePhoto === 'boolean'
      ? d.useGooglePhoto
      : (typeof preferred.useGooglePhoto === 'boolean' ? preferred.useGooglePhoto : false);
    const privateLogbook = typeof d.privateLogbook === 'boolean'
      ? d.privateLogbook
      : Boolean(preferred.privateLogbook);
    const heightCm = sanitizeHeightCm(d.heightCm ?? preferred.heightCm ?? null);
    const projects = Array.isArray(d.projects) ? d.projects : (preferred.projects || []);
    const crewUids = Array.isArray(d.crewUids) ? d.crewUids : (preferred.crewUids || []);

    if (!isBanned && (!snap.exists() || (!existingName && finalName))) {
      const safeGooglePhoto = sanitizeAvatarPhotoUrl(user.photoURL || '');
      const payload = {
        displayName: finalName,
        photoURL: safeGooglePhoto,
        useGooglePhoto,
        privateLogbook,
        updatedAt: sdk.serverTimestamp(),
      };
      if (avatarColor) payload.avatarColor = avatarColor;
      if (avatarIcon) payload.avatarIcon = avatarIcon;
      if (heightCm !== null) payload.heightCm = heightCm;
      if (projects.length) payload.projects = projects.filter(isValidDocId).slice(0, 50);
      if (crewUids.length) payload.crewUids = crewUids.filter((u) => isValidDocId(u) && u !== user.uid).slice(0, 15);

      const publicPayload = {
        displayName: finalName,
        photoURL: useGooglePhoto ? safeGooglePhoto : '',
        useGooglePhoto,
        updatedAt: sdk.serverTimestamp(),
      };
      if (avatarColor) publicPayload.avatarColor = avatarColor;
      if (avatarIcon) publicPayload.avatarIcon = avatarIcon;
      if (heightCm !== null) publicPayload.heightCm = heightCm;

      await Promise.allSettled([
        sdk.setDoc(ref, payload, { merge: true }),
        sdk.setDoc(sdk.doc(fbDb, 'profiles', user.uid), publicPayload, { merge: true }),
      ]);
    }
    return serializeAuthUser(user, {
      displayName: finalName,
      avatarColor,
      avatarIcon,
      useGooglePhoto,
      privateLogbook,
      heightCm,
      projects,
      crewUids,
      isAdmin,
      isBanned,
    });
  } catch (_) {
    const [isAdmin, isBanned] = await Promise.all([checkIsAdmin(user), checkIsBanned(user.uid)]);
    return serializeAuthUser(user, { ...preferred, isAdmin, isBanned });
  }
}

/**
 * A1 + SEC-H6: Awaits fbAuth.authStateReady() so persisted Google sessions are NEVER clobbered.
 * Never mints anonymous Firebase Auth accounts! Returns current verified Google user or null.
 */
export async function ensureCloudAuth() {
  if (!cloudReady || !fbAuth || !sdk) return null;
  if (typeof fbAuth.authStateReady === 'function') {
    try { await fbAuth.authStateReady(); } catch (_) {}
  }
  const u = fbAuth.currentUser;
  if (!u || u.isAnonymous || !u.emailVerified) return null;
  if (!currentAuthUser || currentAuthUser.uid !== u.uid) {
    currentAuthUser = await syncOrReadUserProfile(u);
  }
  return currentAuthUser && !currentAuthUser.isBanned ? currentAuthUser : null;
}

export async function saveUserProfileToCloud({
  displayName,
  avatarColor = '',
  avatarIcon = '',
  useGooglePhoto = false,
  privateLogbook = undefined,
  heightCm = undefined,
  stats = null,
} = {}) {
  const clean = String(displayName || '').trim().slice(0, 48);
  if (!clean) return false;
  const cleanColor = sanitizeAvatarColor(avatarColor);
  const cleanIcon = String(avatarIcon || '').slice(0, 24);
  const usePhoto = Boolean(useGooglePhoto);
  const privLog = privateLogbook === undefined
    ? Boolean(currentAuthUser?.privateLogbook)
    : Boolean(privateLogbook);
  const cleanHeight = heightCm === undefined
    ? (currentAuthUser?.heightCm ?? null)
    : sanitizeHeightCm(heightCm);

  if (!cloudReady || !fbDb || !sdk) return false;
  const user = await ensureCloudAuth();
  if (!user) return false;

  currentAuthUser = {
    ...user,
    displayName: clean,
    avatarColor: cleanColor,
    avatarIcon: cleanIcon,
    useGooglePhoto: usePhoto,
    privateLogbook: privLog,
    heightCm: cleanHeight,
  };

  const now = sdk.serverTimestamp();
  const safeGooglePhoto = sanitizeAvatarPhotoUrl(currentAuthUser.photoURL || '');
  const effectivePhoto = usePhoto ? safeGooglePhoto : '';

  try {
    const userPayload = {
      displayName: clean,
      photoURL: safeGooglePhoto,
      avatarColor: cleanColor,
      avatarIcon: cleanIcon,
      useGooglePhoto: usePhoto,
      privateLogbook: privLog,
      heightCm: cleanHeight,
      updatedAt: now,
    };
    const publicPayload = {
      displayName: clean,
      photoURL: effectivePhoto,
      avatarColor: cleanColor,
      avatarIcon: cleanIcon,
      useGooglePhoto: usePhoto,
      heightCm: cleanHeight,
      updatedAt: now,
    };
    if (stats && typeof stats === 'object') {
      const topN = safeInt(stats.topCount, 0, 0, 100000);
      const zoneN = Math.max(topN, safeInt(stats.zoneCount, 0, 0, 100000));
      const faN = Math.min(topN, safeInt(stats.faCount, 0, 0, 100000));
      publicPayload.topCount = topN;
      publicPayload.zoneCount = zoneN;
      publicPayload.faCount = faN;
      publicPayload.bestGradeIdx = safeInt(stats.bestGradeIdx, -1, -1, 11);
    }

    await Promise.all([
      sdk.setDoc(sdk.doc(fbDb, 'users', currentAuthUser.uid), userPayload, { merge: true }),
      sdk.setDoc(sdk.doc(fbDb, 'profiles', currentAuthUser.uid), publicPayload, { merge: true }),
    ]);
    publicProfileCache.set(currentAuthUser.uid, {
      at: Date.now(),
      profile: {
        uid: currentAuthUser.uid,
        displayName: clean,
        photoURL: effectivePhoto,
        avatarColor: cleanColor,
        avatarIcon: cleanIcon,
        useGooglePhoto: usePhoto,
        heightCm: cleanHeight,
        topCount: publicPayload.topCount || 0,
        zoneCount: publicPayload.zoneCount || 0,
        faCount: publicPayload.faCount || 0,
        bestGradeIdx: typeof publicPayload.bestGradeIdx === 'number' ? publicPayload.bestGradeIdx : -1,
      },
    });
    persistProfileCacheSoon();
    return true;
  } catch (err) {
    console.warn('Could not save profile to cloud:', err.message);
    return false;
  }
}

export async function saveUserDisplayName(newName, extra = {}) {
  return saveUserProfileToCloud({ displayName: newName, ...extra });
}

/** Save Projects (`宿題`, max 50), Crew Pins (`仲間`, max 15) & Private Logbook pref on /users/{uid} */
export async function saveUserListsToCloud({
  projects = null,
  crewUids = null,
  privateLogbook = undefined,
  fallbackName = 'Climber',
} = {}) {
  if (!cloudReady || !fbDb || !sdk) return false;
  const user = await ensureCloudAuth();
  if (!user) return false;
  const payload = {
    displayName: String(user.displayName || fallbackName || 'Climber').trim().slice(0, 48) || 'Climber',
    updatedAt: sdk.serverTimestamp(),
  };
  if (Array.isArray(projects)) {
    const clean = [...new Set(projects.filter((x) => isValidDocId(x)))].slice(0, 50);
    payload.projects = clean;
    currentAuthUser = { ...currentAuthUser, projects: clean };
  }
  if (Array.isArray(crewUids)) {
    const clean = [...new Set(crewUids.filter((x) => isValidDocId(x) && x !== user.uid))].slice(0, 15);
    payload.crewUids = clean;
    currentAuthUser = { ...currentAuthUser, crewUids: clean };
  }
  if (typeof privateLogbook === 'boolean') {
    payload.privateLogbook = privateLogbook;
    currentAuthUser = { ...currentAuthUser, privateLogbook };
  }
  try {
    await sdk.setDoc(sdk.doc(fbDb, 'users', user.uid), payload, { merge: true });
    return true;
  } catch (err) {
    console.warn('Could not save user lists:', err.message);
    return false;
  }
}

export async function initCloud({ onAuthChange, onRedirectError } = {}) {
  const cfg = getActiveFirebaseConfig();
  if (!cfg) {
    cloudReady = false;
    onAuthChange?.(null);
    return { configured: false, connected: false };
  }

  try {
    const s = await loadFirebaseSdk();
    fbApp = s.getApps().length ? s.getApps()[0] : s.initializeApp(cfg);
    fbAuth = s.getAuth(fbApp);

    try {
      if (typeof s.initializeFirestore === 'function' && typeof s.persistentLocalCache === 'function') {
        const tabManager = typeof s.persistentMultipleTabManager === 'function'
          ? s.persistentMultipleTabManager()
          : undefined;
        fbDb = s.initializeFirestore(fbApp, {
          localCache: s.persistentLocalCache(tabManager ? { tabManager } : {}),
        });
      } else {
        fbDb = s.getFirestore(fbApp);
      }
    } catch (_) {
      fbDb = s.getFirestore(fbApp);
    }

    // Only run getRedirectResult() when a redirect login was actually initiated in this tab!
    // Unconditional getRedirectResult() spawns a cross-origin firebaseapp.com iframe that stalls cold QR scans 2-10s.
    let savedPref = {};
    let hasPendingRedirect = false;
    try {
      const rawPref = sessionStorage.getItem(REDIRECT_PREF_KEY);
      if (rawPref) {
        hasPendingRedirect = true;
        savedPref = JSON.parse(rawPref) || {};
        sessionStorage.removeItem(REDIRECT_PREF_KEY);
      }
    } catch (_) {}

    if (hasPendingRedirect) {
      try {
        const redRes = await s.getRedirectResult(fbAuth);
        if (redRes?.user) {
          try { await redRes.user.getIdToken(true); } catch (_) {}
        }
      } catch (redirectErr) {
        if (redirectErr?.code === 'auth/credential-already-in-use' || redirectErr?.code === 'auth/email-already-in-use') {
          const cred = s.GoogleAuthProvider.credentialFromError(redirectErr);
          if (cred) {
            try {
              const credRes = await s.signInWithCredential(fbAuth, cred);
              try { await credRes.user.getIdToken(true); } catch (_) {}
            } catch (e2) {
              onRedirectError?.(e2);
            }
          }
        } else if (redirectErr) {
          onRedirectError?.(redirectErr);
        }
      }
    }

    if (typeof fbAuth.authStateReady === 'function') {
      try {
        await Promise.race([
          fbAuth.authStateReady(),
          new Promise((resolve) => setTimeout(resolve, 3500)),
        ]);
      } catch (_) {}
    }

    // Cleanly sign out any legacy anonymous session from pre-A1 visits
    if (fbAuth.currentUser?.isAnonymous) {
      try { await s.signOut(fbAuth); } catch (_) {}
    }

    cloudReady = true;

    s.onAuthStateChanged(fbAuth, async (user) => {
      if (user && user.isAnonymous) {
        currentAuthUser = null;
        onAuthChange?.(null);
        return;
      }
      currentAuthUser = user ? await syncOrReadUserProfile(user, savedPref) : null;
      savedPref = {};
      onAuthChange?.(currentAuthUser);
    });

    return { configured: true, connected: true, projectId: cfg.projectId };
  } catch (err) {
    console.warn('Firebase init skipped/failed (continuing locally):', err);
    cloudReady = false;
    onAuthChange?.(null);
    return { configured: true, connected: false, error: err.message };
  }
}

export async function linkOrSignInWithGoogle({
  preferredNickname = '',
  avatarColor = '',
  avatarIcon = '',
  useGooglePhoto = false,
  heightCm = null,
  privateLogbook = false,
} = {}) {
  if (!cloudReady || !fbAuth || !sdk) {
    const e = new Error('CLOUD_NOT_CONFIGURED');
    e.code = 'cloud-not-configured';
    throw e;
  }
  const iab = detectInAppBrowser();
  if (iab) {
    const e = new Error(`IN_APP_BROWSER:${iab}`);
    e.code = 'auth/in-app-browser';
    e.inAppBrowser = iab;
    throw e;
  }

  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const pref = {
    displayName: preferredNickname,
    avatarColor: sanitizeAvatarColor(avatarColor),
    avatarIcon: String(avatarIcon || '').slice(0, 24),
    useGooglePhoto: Boolean(useGooglePhoto),
    heightCm: sanitizeHeightCm(heightCm),
    privateLogbook: Boolean(privateLogbook),
  };

  try {
    const res = await sdk.signInWithPopup(fbAuth, provider);
    try { await res.user.getIdToken(true); } catch (_) {}
    currentAuthUser = await syncOrReadUserProfile(res.user, pref);
    return { user: currentAuthUser, mode: 'signed-in', prevAnonUid: null };
  } catch (err) {
    if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
      // Only fall back to signInWithRedirect on same-site Firebase Hosting origins;
      // cross-site github.io redirects silently fail under Safari ITP (SEC-H7).
      const cfg = getActiveFirebaseConfig();
      const sameOriginAuth =
        cfg?.authDomain &&
        (window.location.hostname === cfg.authDomain ||
          window.location.hostname === `${cfg.projectId}.web.app`);
      if (sameOriginAuth) {
        try { sessionStorage.setItem(REDIRECT_PREF_KEY, JSON.stringify(pref)); } catch (_) {}
        await sdk.signInWithRedirect(fbAuth, provider);
        return { user: null, mode: 'redirect', prevAnonUid: null };
      }
      const popupErr = new Error('POPUP_BLOCKED_CROSS_SITE');
      popupErr.code = 'auth/popup-blocked';
      throw popupErr;
    }
    throw err;
  }
}

/** SEC-C2: Sign out AND scrub Firestore IndexedDB persistence on shared devices! */
export async function clearCloudPersistenceOnSignOut() {
  clearCloudSessionCaches();
  if (fbAuth && sdk) {
    try { await sdk.signOut(fbAuth); } catch (_) {}
  }
  currentAuthUser = null;
  if (fbDb && sdk && typeof sdk.terminate === 'function' && typeof sdk.clearIndexedDbPersistence === 'function') {
    try {
      await sdk.terminate(fbDb);
      await sdk.clearIndexedDbPersistence(fbDb);
      // Re-attach fresh Firestore instance so public read-only browsing stays seamless
      if (fbApp) {
        fbDb = sdk.getFirestore(fbApp);
      }
    } catch (_) {
      // Multi-tab contention: ensure fresh handle if terminated
      try { if (fbApp) fbDb = sdk.getFirestore(fbApp); } catch (_2) {}
    }
  }
}

export async function signOutGoogle() {
  await clearCloudPersistenceOnSignOut();
}

export async function signOutAnonymousForReset() {
  clearCloudSessionCaches();
  if (fbAuth?.currentUser?.isAnonymous && sdk) {
    try { await sdk.signOut(fbAuth); } catch (_) {}
    currentAuthUser = null;
  }
}

function hydrateCloudRouteDoc(id, d) {
  const safeGrade = safeInt(d.gradeIndex, 2, 0, 11);
  return {
    id,
    name: String(d.name || '').trim().slice(0, 60) || 'Untitled',
    grade: String(d.grade || '6級').trim().slice(0, 20) || '6級',
    gradeIndex: safeGrade,
    category: d.category === 'gym' ? 'gym' : 'custom',
    tapeColor: sanitizeHexColor(d.tapeColor),
    tapeLabel: String(d.tapeLabel || '').slice(0, 24),
    notes: String(d.notes || '').slice(0, 300),
    betaUrl: sanitizeBetaVideoUrl(d.betaUrl),
    focus: sanitizeFocusKey(d.focus, 'wall_D'),
    holds: sanitizeHoldsMap(d.holds),
    setterUid: isValidDocId(d.setterUid) ? d.setterUid : null,
    setterName: String(d.setterName || '').trim().slice(0, 48) || 'Climber',
    setterPhoto: sanitizeAvatarPhotoUrl(d.setterPhoto),
    setterAvatarColor: sanitizeAvatarColor(d.setterAvatarColor),
    setterAvatarIcon: String(d.setterAvatarIcon || '').slice(0, 24),
    isOfficial: Boolean(d.isOfficial),
    isHidden: Boolean(d.isHidden),
    topCount: safeInt(d.topCount, 0, 0, 10_000_000),
    zoneCount: safeInt(d.zoneCount, 0, 0, 10_000_000),
    recommendCount: safeInt(d.recommendCount, 0, 0, 10_000_000),
    feltGradeSum: safeInt(d.feltGradeSum, 0, 0, 150_000_000),
    feltGradeCount: safeInt(d.feltGradeCount, 0, 0, 10_000_000),
    firstAscents: Array.isArray(d.firstAscents)
      ? d.firstAscents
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
    createdAtMs: toEpochMs(d.createdAt ?? d.createdAtMs),
    updatedAtMs: toEpochMs(d.updatedAt ?? d.updatedAtMs),
    source: 'cloud',
  };
}

/**
 * Fetch public routes with 60-min TTL cache, 60s manual refresh cooldown, and separate
 * Official Gym vs Community queries so spam can NEVER displace official gym sets (SEC-C5, SEC-C6)!
 */
export async function fetchCloudRoutes({ force = false, bypassCooldown = false } = {}) {
  if (!cloudReady || !fbDb || !sdk) {
    return getCachedCloudRoutes();
  }

  const now = Date.now();
  if (force && !bypassCooldown && (now - lastForceRoutesAt) < FORCE_REFRESH_COOLDOWN_MS) {
    const existing = getCachedCloudRoutes();
    if (existing.length) return existing;
  }

  if (!force) {
    try {
      const cached = JSON.parse(localStorage.getItem(ROUTES_CACHE_KEY) || 'null');
      if (cached && !cached.partial && typeof cached.at === 'number' && cached.at > 0 && Array.isArray(cached.routes) && (now - cached.at) < ROUTES_CACHE_TTL_MS) {
        return cached.routes
          .filter((r) => r && isValidDocId(r.id))
          .map((r) => hydrateCloudRouteDoc(r.id, r));
      }
    } catch (_) {}
  } else {
    lastForceRoutesAt = now;
  }

  const byId = new Map();
  try {
    // Query Official sets, Gym-category routes, and Latest routes independently:
    //  - Spam in Custom can NEVER displace Official / gym-category sets (SEC-C5, SEC-C6)
    //  - Legacy human routes created before `isOfficial` was added (where field is omitted) are NEVER dropped!
    const qOfficial = sdk.query(
      sdk.collection(fbDb, 'routes'),
      sdk.where('isOfficial', '==', true),
      sdk.orderBy('gradeIndex', 'asc'),
      sdk.limit(120)
    );
    const qGymCategory = sdk.query(
      sdk.collection(fbDb, 'routes'),
      sdk.where('category', '==', 'gym'),
      sdk.limit(120)
    );
    const qRecent = sdk.query(
      sdk.collection(fbDb, 'routes'),
      sdk.orderBy('createdAt', 'desc'),
      sdk.limit(200)
    );
    const [offSnap, gymSnap, recentSnap] = await Promise.all([
      sdk.getDocs(qOfficial).catch(() => null),
      sdk.getDocs(qGymCategory),
      sdk.getDocs(qRecent),
    ]);
    offSnap?.forEach((docSnap) => byId.set(docSnap.id, hydrateCloudRouteDoc(docSnap.id, docSnap.data())));
    gymSnap.forEach((docSnap) => {
      if (!byId.has(docSnap.id)) byId.set(docSnap.id, hydrateCloudRouteDoc(docSnap.id, docSnap.data()));
    });
    recentSnap.forEach((docSnap) => {
      if (!byId.has(docSnap.id)) byId.set(docSnap.id, hydrateCloudRouteDoc(docSnap.id, docSnap.data()));
    });
  } catch (_) {
    // Graceful fallback while composite indexes build (bounded to 200 per page, max 2 pages)
    try {
      let lastDoc = null;
      for (let page = 0; page < 2; page++) {
        const constraints = [
          sdk.orderBy('gradeIndex', 'asc'),
          ...(lastDoc ? [sdk.startAfter(lastDoc)] : []),
          sdk.limit(200),
        ];
        const snap = await sdk.getDocs(sdk.query(sdk.collection(fbDb, 'routes'), ...constraints));
        snap.forEach((docSnap) => byId.set(docSnap.id, hydrateCloudRouteDoc(docSnap.id, docSnap.data())));
        if (snap.size < 200) break;
        lastDoc = snap.docs[snap.docs.length - 1];
      }
    } catch (err2) {
      console.warn('Cloud routes fetch fallback failed:', err2.message);
      return getCachedCloudRoutes();
    }
  }

  const out = [...byId.values()];
  try {
    localStorage.setItem(ROUTES_CACHE_KEY, JSON.stringify({ at: Date.now(), routes: out }));
    localStorage.removeItem(LEGACY_ROUTES_CACHE_KEY);
  } catch (_) {}

  return out;
}

export async function fetchCloudRouteById(routeId) {
  if (!isValidDocId(routeId)) return null;
  if (!cloudReady || !fbDb || !sdk) {
    return getCachedCloudRoutes().find((r) => r.id === routeId) || null;
  }
  try {
    const snap = await sdk.getDoc(sdk.doc(fbDb, 'routes', routeId));
    if (!snap.exists()) return null;
    return hydrateCloudRouteDoc(snap.id, snap.data());
  } catch (_) {
    return getCachedCloudRoutes().find((r) => r.id === routeId) || null;
  }
}

export async function fetchUserAscents(uid, { sinceMs = 0 } = {}) {
  if (!cloudReady || !fbDb || !sdk || !isValidDocId(uid)) return {};
  const col = sdk.collection(fbDb, 'users', uid, 'ascents');
  const q = sinceMs > 0
    ? sdk.query(col, sdk.where('updatedAt', '>', sdk.Timestamp.fromMillis(Math.max(0, sinceMs - 5000))))
    : col;
  const snap = await sdk.getDocs(q);
  const map = {};
  snap.forEach((d) => {
    if (!isValidDocId(d.id) || FORBIDDEN_KEYS.has(d.id)) return;
    const raw = d.data();
    map[d.id] = {
      routeId: isValidDocId(raw.routeId) ? raw.routeId : d.id,
      status: ['none', 'zone', 'top'].includes(raw.status) ? raw.status : 'none',
      attempts: safeInt(raw.attempts, 1, 0, 999),
      gradeIndex: safeInt(raw.gradeIndex, 2, 0, 11),
      grade: String(raw.grade || '6級').slice(0, 20),
      category: raw.category === 'gym' ? 'gym' : 'custom',
      flash: Boolean(raw.flash),
      recommend: Boolean(raw.recommend),
      feltGrade: typeof raw.feltGrade === 'number' && Number.isFinite(raw.feltGrade)
        ? safeInt(raw.feltGrade, 0, 0, 11)
        : null,
      videoUrl: sanitizeBetaVideoUrl(raw.videoUrl),
      betaTip: String(raw.betaTip || '').slice(0, 140),
      zonedAt: toEpochMs(raw.zonedAt) || null,
      toppedAt: toEpochMs(raw.toppedAt) || null,
      updatedAt: toEpochMs(raw.updatedAt) || null,
      routeName: String(raw.routeName || '').slice(0, 60),
      routeFocus: sanitizeFocusKey(raw.routeFocus, ''),
      routeSetterName: String(raw.routeSetterName || '').slice(0, 48),
      tapeColor: sanitizeHexColor(raw.tapeColor),
      tapeLabel: String(raw.tapeLabel || '').slice(0, 24),
      _dirty: false,
      _syncedUid: uid,
    };
  });
  return map;
}

function hydrateSendDoc(routeId, docSnap) {
  const x = docSnap.data();
  const status = x.status === 'top' ? 'top' : 'zone';
  const toppedTs = x.toppedAt || (status === 'top' ? x.at : null);
  const zonedTs = x.zonedAt || x.at || null;
  return {
    uid: isValidDocId(x.uid) ? x.uid : docSnap.id,
    routeId: isValidDocId(x.routeId) ? x.routeId : routeId,
    name: String(x.name || '').trim().slice(0, 48) || 'Climber',
    photo: sanitizeAvatarPhotoUrl(x.photo),
    avatarColor: sanitizeAvatarColor(x.avatarColor),
    avatarIcon: String(x.avatarIcon || '').slice(0, 24),
    status,
    flash: status === 'top' && Boolean(x.flash),
    recommend: status === 'top' && Boolean(x.recommend),
    feltGrade: status === 'top' && typeof x.feltGrade === 'number' && Number.isFinite(x.feltGrade)
      ? safeInt(x.feltGrade, 0, 0, 11)
      : null,
    videoUrl: status === 'top' ? sanitizeBetaVideoUrl(x.videoUrl) : '',
    betaTip: status === 'top' ? String(x.betaTip || '').slice(0, 140) : '',
    heightCm: sanitizeHeightCm(x.heightCm),
    toppedAtMs: toEpochMs(toppedTs),
    zonedAtMs: toEpochMs(zonedTs),
    atMs: status === 'top' ? toEpochMs(toppedTs || x.at) : toEpochMs(zonedTs || x.at),
    _toppedTs: toppedTs || null,
  };
}

export async function fetchRouteSends(routeId, { status = 'top', force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !isValidDocId(routeId)) return [];
  const cacheKey = `${routeId}:${status}`;
  const cached = routeSendsCache.get(cacheKey);
  if (!force && cached && (Date.now() - cached.at) < 90_000) {
    return cached.list;
  }

  const col = sdk.collection(fbDb, 'routes', routeId, 'sends');
  const orderField = status === 'top' ? 'toppedAt' : 'zonedAt';
  try {
    const q = sdk.query(
      col,
      sdk.where('status', '==', status),
      sdk.orderBy(orderField, 'asc'),
      sdk.limit(50)
    );
    const snap = await sdk.getDocs(q);
    const list = [];
    snap.forEach((d) => list.push(hydrateSendDoc(routeId, d)));
    routeSendsCache.set(cacheKey, { at: Date.now(), list });
    return list;
  } catch (err) {
    try {
      const qFallback = sdk.query(col, sdk.orderBy('at', 'asc'), sdk.limit(50));
      const snap = await sdk.getDocs(qFallback);
      const list = [];
      snap.forEach((d) => {
        const item = hydrateSendDoc(routeId, d);
        if (item.status === status) list.push(item);
      });
      list.sort((a, b) => (a.atMs || 0) - (b.atMs || 0));
      routeSendsCache.set(cacheKey, { at: Date.now(), list });
      return list;
    } catch (err2) {
      console.warn('Could not load route sends:', err2.message || err.message);
      return [];
    }
  }
}

export async function fetchGymPulse({ force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk) return [];
  const now = Date.now();
  if (force && (now - lastForcePulseAt) < FORCE_REFRESH_COOLDOWN_MS && gymPulseCache) {
    return gymPulseCache.list;
  }
  if (!force && gymPulseCache && (now - gymPulseCache.at) < PULSE_CACHE_TTL_MS) {
    return gymPulseCache.list;
  }
  if (force) lastForcePulseAt = now;

  try {
    const q = sdk.query(
      sdk.collectionGroup(fbDb, 'sends'),
      sdk.where('status', '==', 'top'),
      sdk.orderBy('toppedAt', 'desc'),
      sdk.limit(15)
    );
    const snap = await sdk.getDocs(q);
    const list = [];
    snap.forEach((d) => {
      const x = d.data();
      list.push(hydrateSendDoc(x.routeId || '', d));
    });
    gymPulseCache = { at: Date.now(), list };
    return list;
  } catch (err) {
    try {
      const q2 = sdk.query(
        sdk.collectionGroup(fbDb, 'sends'),
        sdk.orderBy('at', 'desc'),
        sdk.limit(15)
      );
      const snap = await sdk.getDocs(q2);
      const list = [];
      snap.forEach((d) => {
        const item = hydrateSendDoc(d.data().routeId || '', d);
        if (item.status === 'top') list.push(item);
      });
      gymPulseCache = { at: Date.now(), list };
      return list;
    } catch (err2) {
      console.warn('Gym pulse skipped:', err2.message || err.message);
      return [];
    }
  }
}

/** SEC-H2: Avoid unconditionally-denied un-limited getCountFromServer against limit<=50 sends rule */
export async function fetchUserRouteRank() {
  return null;
}

/** Path 3 self-healing podium reconcile (requires verified Google user + checks photo/avatar parity) */
export async function reconcileRouteFirstAscents(routeId, topSends, currentFirstAscents = []) {
  if (!cloudReady || !fbDb || !sdk || !isVerifiedCloudUser() || !isValidDocId(routeId) || !Array.isArray(topSends)) {
    return null;
  }
  const canonical = topSends.slice(0, 3)
    .filter((s) => s && isValidDocId(s.uid) && s.name && s._toppedTs)
    .map((s) => ({
      uid: s.uid,
      name: String(s.name).trim().slice(0, 48),
      photo: sanitizeAvatarPhotoUrl(s.photo),
      avatarColor: sanitizeAvatarColor(s.avatarColor),
      avatarIcon: String(s.avatarIcon || '').slice(0, 24),
      at: s._toppedTs,
    }));

  const cur = Array.isArray(currentFirstAscents) ? currentFirstAscents.filter(Boolean) : [];
  const same = cur.length === canonical.length && cur.every((e, i) =>
    e.uid === canonical[i].uid &&
    e.name === canonical[i].name &&
    sanitizeAvatarPhotoUrl(e.photo) === canonical[i].photo &&
    sanitizeAvatarColor(e.avatarColor) === canonical[i].avatarColor &&
    String(e.avatarIcon || '') === canonical[i].avatarIcon &&
    Math.abs(toEpochMs(e.at) - toEpochMs(canonical[i].at)) < 15_000
  );
  if (same) return null;

  try {
    await sdk.updateDoc(sdk.doc(fbDb, 'routes', routeId), {
      firstAscents: canonical,
      updatedAt: sdk.serverTimestamp(),
    });
    const hydrated = canonical.map((e) => ({ ...e, at: toEpochMs(e.at) }));
    patchCachedCloudRoute(routeId, (r) => ({ ...r, firstAscents: hydrated }));
    return hydrated;
  } catch (_) {
    return null;
  }
}

export async function fetchPublicProfile(uid, { force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !isValidDocId(uid)) return null;
  const cached = publicProfileCache.get(uid);
  const ttl = cached?.profile ? PROFILE_CACHE_TTL_MS : 15_000;
  if (!force && cached && (Date.now() - cached.at) < ttl) {
    return cached.profile;
  }
  if (!force && profileInflight.has(uid)) {
    return profileInflight.get(uid);
  }
  const promise = (async () => {
    try {
      const snap = await sdk.getDoc(sdk.doc(fbDb, 'profiles', uid));
      if (!snap.exists()) {
        publicProfileCache.set(uid, { at: Date.now(), profile: null });
        persistProfileCacheSoon();
        return null;
      }
      const d = snap.data();
      const usePhoto = Boolean(d.useGooglePhoto);
      const profile = {
        uid,
        displayName: String(d.displayName || '').trim().slice(0, 48) || 'Climber',
        photoURL: usePhoto ? sanitizeAvatarPhotoUrl(d.photoURL) : '',
        avatarColor: sanitizeAvatarColor(d.avatarColor),
        avatarIcon: String(d.avatarIcon || '').slice(0, 24),
        useGooglePhoto: usePhoto,
        heightCm: sanitizeHeightCm(d.heightCm),
        topCount: safeInt(d.topCount, 0, 0, 100000),
        zoneCount: safeInt(d.zoneCount, 0, 0, 100000),
        faCount: safeInt(d.faCount, 0, 0, 100000),
        bestGradeIdx: safeInt(d.bestGradeIdx, -1, -1, 11),
      };
      publicProfileCache.set(uid, { at: Date.now(), profile });
      persistProfileCacheSoon();
      return profile;
    } catch (_) {
      return null;
    } finally {
      profileInflight.delete(uid);
    }
  })();
  profileInflight.set(uid, promise);
  return promise;
}

export async function hydratePublicProfiles(uids = []) {
  const unique = [...new Set((uids || []).filter((u) => isValidDocId(u)))].slice(0, 30);
  const results = await Promise.all(unique.map((uid) => fetchPublicProfile(uid)));
  const map = new Map();
  unique.forEach((uid, i) => {
    if (results[i]) map.set(uid, results[i]);
  });
  return map;
}

export async function fetchClimberRecentSends(uid, { force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !isValidDocId(uid)) return [];
  const cached = climberSendsCache.get(uid);
  if (!force && cached && (Date.now() - cached.at) < 120_000) {
    return cached.list;
  }
  try {
    const q = sdk.query(
      sdk.collectionGroup(fbDb, 'sends'),
      sdk.where('uid', '==', uid),
      sdk.orderBy('at', 'desc'),
      sdk.limit(20)
    );
    const snap = await sdk.getDocs(q);
    const list = [];
    snap.forEach((d) => {
      const x = d.data();
      list.push({
        uid: isValidDocId(x.uid) ? x.uid : uid,
        routeId: isValidDocId(x.routeId) ? x.routeId : '',
        status: x.status === 'top' ? 'top' : 'zone',
        flash: x.status === 'top' && Boolean(x.flash),
        atMs: toEpochMs(x.toppedAt || x.at),
      });
    });
    climberSendsCache.set(uid, { at: Date.now(), list });
    return list;
  } catch (err) {
    console.warn('Climber recent sends query skipped:', err.message);
    return [];
  }
}

export async function saveCloudRoute(
  route,
  fallbackDisplayName = 'Climber',
  { customDocId = null, isOfficial = null, wasOfficial = null } = {}
) {
  if (!cloudReady || !fbDb || !sdk) return null;
  const user = await ensureCloudAuth();
  if (!user) return null;

  const isOwner = Boolean(route.setterUid && route.setterUid === user.uid);
  const isAdmin = Boolean(user.isAdmin);
  if (route.source === 'cloud') {
    if (!isValidDocId(route.id) || !(isOwner || isAdmin)) {
      throw new Error('PERMISSION_DENIED');
    }
    if (!isAdmin && (user.isBanned || route.isOfficial || route.category === 'gym')) {
      throw new Error('PERMISSION_DENIED');
    }
  }
  const isUpdate = route.source === 'cloud' && isValidDocId(route.id) && (isOwner || isAdmin);
  const prevOfficial = wasOfficial !== null ? Boolean(wasOfficial) : Boolean(route.isOfficial);
  const nextOfficial = typeof isOfficial === 'boolean' && isAdmin ? isOfficial : prevOfficial;
  const isAdminEditOther = isUpdate && isAdmin && !isOwner && !prevOfficial && !nextOfficial;
  const geometryLocked = isUpdate && !isAdmin && safeInt(route.topCount, 0) > 0;

  const ref = isUpdate
    ? sdk.doc(fbDb, 'routes', route.id)
    : (customDocId && isValidDocId(customDocId))
      ? sdk.doc(fbDb, 'routes', customDocId)
      : sdk.doc(sdk.collection(fbDb, 'routes'));

  const setterDisplay = String(
    route.setterName || user.displayName || fallbackDisplayName || 'Climber'
  ).trim().slice(0, 48) || 'Climber';

  const effectivePhoto = nextOfficial
    ? ''
    : (user.useGooglePhoto ? sanitizeAvatarPhotoUrl(user.photoURL) : '');

  const setterColor = nextOfficial
    ? ''
    : sanitizeAvatarColor(route.setterAvatarColor || user.avatarColor);
  const setterIcon = nextOfficial
    ? 'summit'
    : String(route.setterAvatarIcon || user.avatarIcon || '').slice(0, 24);

  const now = sdk.serverTimestamp();
  const cleanName = String(route.name || '').trim().slice(0, 60) || 'Untitled';
  const cleanCategory = (route.category === 'gym' && isAdmin) ? 'gym' : 'custom';

  const basePayload = geometryLocked
    ? {
        name: cleanName,
        notes: String(route.notes || '').slice(0, 300),
        betaUrl: sanitizeBetaVideoUrl(route.betaUrl),
        updatedAt: now,
      }
    : {
        name: cleanName,
        grade: String(route.grade || '6級').trim().slice(0, 20) || '6級',
        gradeIndex: safeInt(route.gradeIndex, 2, 0, 11),
        category: cleanCategory,
        tapeColor: cleanCategory === 'gym' ? sanitizeHexColor(route.tapeColor) : '',
        tapeLabel: cleanCategory === 'gym' ? String(route.tapeLabel || '').slice(0, 24) : '',
        notes: String(route.notes || '').slice(0, 300),
        betaUrl: sanitizeBetaVideoUrl(route.betaUrl),
        focus: sanitizeFocusKey(route.focus, 'wall_D'),
        holds: sanitizeHoldsMap(route.holds),
        updatedAt: now,
      };

  if (!isAdminEditOther) {
    basePayload.setterName = setterDisplay;
    basePayload.setterPhoto = effectivePhoto;
    basePayload.setterAvatarColor = setterColor;
    basePayload.setterAvatarIcon = setterIcon;
  }
  if (typeof isOfficial === 'boolean' && isAdmin) {
    basePayload.isOfficial = isOfficial;
  }

  if (isUpdate) {
    await sdk.updateDoc(ref, basePayload);
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
    lastForceRoutesAt = 0;
    return ref.id;
  }

  const createPayload = {
    ...basePayload,
    setterName: setterDisplay,
    setterPhoto: effectivePhoto,
    setterAvatarColor: setterColor,
    setterAvatarIcon: setterIcon,
    setterUid: user.uid,
    isOfficial: Boolean(isOfficial === true && isAdmin),
    isHidden: false,
    topCount: 0,
    zoneCount: 0,
    recommendCount: 0,
    feltGradeSum: 0,
    feltGradeCount: 0,
    firstAscents: [],
    createdAt: now,
  };

  await sdk.setDoc(ref, createPayload);
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  lastForceRoutesAt = 0;
  return ref.id;
}

export async function batchUpdateOwnedRoutesAuthor(
  routes,
  { setterName, setterPhoto = '', setterAvatarColor = '', setterAvatarIcon = '' } = {}
) {
  if (!cloudReady || !fbDb || !sdk || !isVerifiedCloudUser() || !routes?.length) return;
  const targets = routes.filter((r) => r.source === 'cloud' && !r.isOfficial && r.setterUid === currentAuthUser.uid);
  if (!targets.length) return;
  const cleanName = String(setterName || '').trim().slice(0, 48) || 'Climber';
  const cleanPhoto = sanitizeAvatarPhotoUrl(setterPhoto);
  const cleanColor = sanitizeAvatarColor(setterAvatarColor);
  const cleanIcon = String(setterAvatarIcon || '').slice(0, 24);
  try {
    for (let i = 0; i < targets.length; i += 20) {
      const batch = sdk.writeBatch(fbDb);
      const now = sdk.serverTimestamp();
      for (const r of targets.slice(i, i + 20)) {
        batch.update(sdk.doc(fbDb, 'routes', r.id), {
          setterName: cleanName,
          setterPhoto: cleanPhoto,
          setterAvatarColor: cleanColor,
          setterAvatarIcon: cleanIcon,
          updatedAt: now,
        });
      }
      await batch.commit();
    }
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  } catch (err) {
    console.warn('Owned routes author batch skipped:', err.message);
  }
}

/** SEC-H9: Scrub Google photo URL from ALL owned routes & recent public sends when opt-out toggled */
export async function scrubMyPublicPhotos(routes = []) {
  if (!cloudReady || !fbDb || !sdk || !isVerifiedCloudUser()) return false;
  const uid = currentAuthUser.uid;
  try {
    // 1. Scrub all owned non-official routes
    const owned = routes.filter((r) => r.source === 'cloud' && !r.isOfficial && r.setterUid === uid && r.setterPhoto);
    for (let i = 0; i < owned.length; i += 20) {
      const batch = sdk.writeBatch(fbDb);
      const now = sdk.serverTimestamp();
      for (const r of owned.slice(i, i + 20)) {
        batch.update(sdk.doc(fbDb, 'routes', r.id), { setterPhoto: '', updatedAt: now });
      }
      await batch.commit();
    }
    // 2. Scrub recent public sends
    const q = sdk.query(
      sdk.collectionGroup(fbDb, 'sends'),
      sdk.where('uid', '==', uid),
      sdk.orderBy('at', 'desc'),
      sdk.limit(20)
    );
    const snap = await sdk.getDocs(q);
    if (!snap.empty) {
      const now = sdk.serverTimestamp();
      const tasks = [];
      snap.forEach((d) => {
        if (d.data()?.photo) {
          tasks.push(sdk.updateDoc(d.ref, { photo: '', updatedAt: now }));
        }
      });
      if (tasks.length) await Promise.allSettled(tasks);
    }
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
    climberSendsCache.delete(uid);
    return true;
  } catch (err) {
    console.warn('Photo scrub warning:', err.message);
    return false;
  }
}

/** SEC-H9: In-app Delete Account & Public Data workflow */
export async function deleteMyCloudAccountAndData(routes = []) {
  if (!cloudReady || !fbDb || !fbAuth || !sdk || !fbAuth.currentUser || fbAuth.currentUser.isAnonymous) {
    throw new Error('NOT_SIGNED_IN');
  }
  const uid = fbAuth.currentUser.uid;
  const routeMap = new Map(routes.map((r) => [r.id, r]));

  // 1. Fetch user's ascents and un-top/delete public sends cleanly (with banned-owner atomic batch fallback!)
  const ascCol = sdk.collection(fbDb, 'users', uid, 'ascents');
  const ascSnap = await sdk.getDocs(ascCol);
  for (const d of ascSnap.docs) {
    const raw = d.data();
    const r = routeMap.get(d.id);
    let cleared = false;
    if (r && r.source === 'cloud' && !currentAuthUser?.isBanned && (raw.status === 'top' || raw.status === 'zone')) {
      try {
        const res = await syncAscentToCloud(r, raw.status, 'none', { allowFaClaim: false, privateLogbook: false });
        if (res) cleared = true;
      } catch (_) {}
    }
    if (cleared) {
      try { await sdk.deleteDoc(d.ref); } catch (_) {}
    } else {
      // Atomic send+ascent delete works even for banned users or deleted routes under hardened rules
      try {
        const batch = sdk.writeBatch(fbDb);
        batch.delete(sdk.doc(fbDb, 'routes', d.id, 'sends', uid));
        batch.delete(d.ref);
        await batch.commit();
      } catch (_) {
        try { await sdk.deleteDoc(d.ref); } catch (_2) {}
      }
    }
  }

  // 2. Delete public /profiles/{uid} & private /users/{uid}
  try { await sdk.deleteDoc(sdk.doc(fbDb, 'profiles', uid)); } catch (_) {}
  try { await sdk.deleteDoc(sdk.doc(fbDb, 'users', uid)); } catch (_) {}

  // 3. Delete Firebase Auth account (may throw auth/requires-recent-login)
  await sdk.deleteUser(fbAuth.currentUser);
  await clearCloudPersistenceOnSignOut();
  return true;
}

export async function deleteCloudRoute(routeId) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !isValidDocId(routeId)) {
    throw new Error('NOT_SIGNED_IN');
  }
  const routeRef = sdk.doc(fbDb, 'routes', routeId);
  const routeSnap = await sdk.getDoc(routeRef);
  if (routeSnap.exists()) {
    const rd = routeSnap.data() || {};
    const isOwner = Boolean(rd.setterUid && rd.setterUid === currentAuthUser.uid);
    const isAdmin = Boolean(currentAuthUser.isAdmin);
    if (!isAdmin && (!isOwner || rd.isOfficial === true || rd.category !== 'custom')) {
      throw new Error('PERMISSION_DENIED');
    }
  }
  const sendsCol = sdk.collection(fbDb, 'routes', routeId, 'sends');

  const sendsSnap = await sdk.getDocs(sdk.query(sendsCol, sdk.limit(50)));
  const firstSnapSize = sendsSnap.size;
  if (firstSnapSize === 0) {
    await sdk.deleteDoc(routeRef);
  } else {
    const batch = sdk.writeBatch(fbDb);
    sendsSnap.forEach((d) => batch.delete(d.ref));
    batch.delete(routeRef);
    await batch.commit();
  }

  if (firstSnapSize === 50 && currentAuthUser.isAdmin) {
    for (let i = 0; i < 6; i++) {
      try {
        const more = await sdk.getDocs(sdk.query(sendsCol, sdk.limit(50)));
        if (more.empty) break;
        const batch = sdk.writeBatch(fbDb);
        more.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        if (more.size < 50) break;
      } catch (_) {
        break;
      }
    }
  }

  invalidateRouteSendsCache(routeId);
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  lastForceRoutesAt = 0;
  return true;
}

export async function claimOpenPodiumAfterNaming(route, {
  name,
  photo = '',
  avatarColor = '',
  avatarIcon = '',
  heightCm = null,
  flash = false,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !isValidDocId(route?.id) || route.source !== 'cloud' || !name) return null;
  const user = await ensureCloudAuth();
  if (!user || user.privateLogbook) return null;

  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  const ascRef = sdk.doc(fbDb, 'users', user.uid, 'ascents', route.id);
  const sendRef = sdk.doc(fbDb, 'routes', route.id, 'sends', user.uid);

  const cleanName = String(name).trim().slice(0, 48);
  if (!cleanName) return null;
  const cleanPhoto = user.useGooglePhoto ? sanitizeAvatarPhotoUrl(photo || user.photoURL) : '';
  const cleanColor = sanitizeAvatarColor(avatarColor);
  const cleanIcon = String(avatarIcon || '').slice(0, 24);
  const cleanHeight = sanitizeHeightCm(heightCm ?? user.heightCm);

  try {
    const res = await sdk.runTransaction(fbDb, async (tx) => {
      const [routeSnap, ascSnap] = await Promise.all([tx.get(routeRef), tx.get(ascRef)]);
      if (!routeSnap.exists() || !ascSnap.exists()) return null;
      const asc = ascSnap.data();
      if (asc.status !== 'top' && asc.status !== 'zone') return null;
      const now = sdk.serverTimestamp();
      const isTop = asc.status === 'top';
      const zonedTs = asc.zonedAt || now;
      const toppedTs = isTop ? (asc.toppedAt || now) : null;

      tx.set(sendRef, {
        uid: user.uid,
        routeId: route.id,
        name: cleanName,
        photo: cleanPhoto,
        avatarColor: cleanColor,
        avatarIcon: cleanIcon,
        status: asc.status,
        flash: isTop ? Boolean(asc.flash ?? flash) : false,
        recommend: isTop ? Boolean(asc.recommend) : false,
        feltGrade: isTop && typeof asc.feltGrade === 'number' ? safeInt(asc.feltGrade, 0, 0, 11) : null,
        videoUrl: isTop ? sanitizeBetaVideoUrl(asc.videoUrl) : '',
        betaTip: isTop ? String(asc.betaTip || '').slice(0, 140) : '',
        heightCm: cleanHeight,
        zonedAt: zonedTs,
        toppedAt: toppedTs,
        at: isTop ? toppedTs : zonedTs,
        updatedAt: now,
      });

      const d = routeSnap.data();
      const fas = Array.isArray(d.firstAscents) ? d.firstAscents.filter(Boolean) : [];
      let claimedRank = 0;
      if (isTop && fas.length < 3 && !fas.some((e) => e.uid === user.uid)) {
        fas.push({
          uid: user.uid,
          name: cleanName,
          photo: cleanPhoto,
          avatarColor: cleanColor,
          avatarIcon: cleanIcon,
          at: asc.toppedAt || sdk.Timestamp.now(),
        });
        claimedRank = fas.length;
        tx.update(routeRef, {
          topCount: safeInt(d.topCount, 0),
          zoneCount: safeInt(d.zoneCount, 0),
          firstAscents: fas,
          updatedAt: now,
        });
      }
      return {
        firstAscents: fas.map((e) => ({ ...e, at: toEpochMs(e.at) })),
        claimedRank,
      };
    });
    invalidateRouteSendsCache(route.id);
    climberSendsCache.delete(user.uid);
    if (res?.firstAscents) {
      patchCachedCloudRoute(route.id, (r) => ({ ...r, firstAscents: res.firstAscents }));
    }
    return res;
  } catch (err) {
    console.warn('Inline claim transaction skipped:', err.message);
    return null;
  }
}

export async function upsertPublicSendDoc(routeId, {
  status,
  name,
  photo = '',
  avatarColor = '',
  avatarIcon = '',
  heightCm = null,
  flash = false,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !isVerifiedCloudUser() || !isValidDocId(routeId) || !name) return false;
  if (currentAuthUser.privateLogbook) return false;
  if (status !== 'top' && status !== 'zone') return false;
  const cleanName = String(name).trim().slice(0, 48);
  if (!cleanName) return false;
  try {
    const ascSnap = await sdk.getDoc(sdk.doc(fbDb, 'users', currentAuthUser.uid, 'ascents', routeId));
    if (!ascSnap.exists()) return false;
    const asc = ascSnap.data();
    if (asc.status !== status) return false;

    const isTop = status === 'top';
    const zonedTs = asc.zonedAt || asc.updatedAt || sdk.serverTimestamp();
    const toppedTs = isTop ? (asc.toppedAt || asc.updatedAt || sdk.serverTimestamp()) : null;
    const cleanPhoto = currentAuthUser.useGooglePhoto ? sanitizeAvatarPhotoUrl(photo || currentAuthUser.photoURL) : '';

    await sdk.setDoc(sdk.doc(fbDb, 'routes', routeId, 'sends', currentAuthUser.uid), {
      uid: currentAuthUser.uid,
      routeId,
      name: cleanName,
      photo: cleanPhoto,
      avatarColor: sanitizeAvatarColor(avatarColor),
      avatarIcon: String(avatarIcon || '').slice(0, 24),
      status,
      flash: isTop ? Boolean(asc.flash ?? flash) : false,
      recommend: isTop ? Boolean(asc.recommend) : false,
      feltGrade: isTop && typeof asc.feltGrade === 'number' ? safeInt(asc.feltGrade, 0, 0, 11) : null,
      videoUrl: isTop ? sanitizeBetaVideoUrl(asc.videoUrl) : '',
      betaTip: isTop ? String(asc.betaTip || '').slice(0, 140) : '',
      heightCm: sanitizeHeightCm(heightCm ?? currentAuthUser.heightCm),
      zonedAt: zonedTs,
      toppedAt: toppedTs,
      at: isTop ? toppedTs : zonedTs,
      updatedAt: sdk.serverTimestamp(),
    });
    invalidateRouteSendsCache(routeId);
    climberSendsCache.delete(currentAuthUser.uid);
    return true;
  } catch (err) {
    console.warn('Public send backfill skipped:', err.message);
    return false;
  }
}

export async function syncAscentToCloud(route, prevStatus, nextStatus, {
  attempts = 1,
  climberName = '',
  avatarColor = '',
  avatarIcon = '',
  photo = '',
  heightCm = null,
  flash = false,
  recommend = undefined,
  feltGrade = undefined,
  videoUrl = undefined,
  betaTip = undefined,
  allowFaClaim = true,
  privateLogbook = undefined,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !isValidDocId(route?.id)) return null;
  const user = await ensureCloudAuth();
  if (!user) return null;

  const isPrivate = privateLogbook !== undefined ? Boolean(privateLogbook) : Boolean(user.privateLogbook);
  const now = sdk.serverTimestamp();
  const ascRef = sdk.doc(fbDb, 'users', user.uid, 'ascents', route.id);

  const snapshotFields = {
    routeName: String(route.name || '').slice(0, 60),
    routeFocus: sanitizeFocusKey(route.focus, 'wall_D'),
    routeSetterName: String(route.setterName || '').slice(0, 48),
    tapeColor: sanitizeHexColor(route.tapeColor),
    tapeLabel: String(route.tapeLabel || '').slice(0, 24),
  };

  if (route.source !== 'cloud') {
    try {
      const existingSnap = await sdk.getDoc(ascRef);
      const prev = existingSnap.exists() ? existingSnap.data() : null;
      const oldSt = prev?.status || 'none';
      const zonedAt = (nextStatus === 'zone' || nextStatus === 'top')
        ? ((oldSt === 'zone' || oldSt === 'top') && prev?.zonedAt ? prev.zonedAt : now)
        : null;
      const toppedAt = nextStatus === 'top'
        ? (oldSt === 'top' && prev?.toppedAt ? prev.toppedAt : now)
        : null;
      const nextRec = nextStatus === 'top' ? Boolean(recommend ?? prev?.recommend) : false;
      const nextFelt = nextStatus === 'top'
        ? (feltGrade !== undefined
            ? (typeof feltGrade === 'number' && Number.isFinite(feltGrade) ? safeInt(feltGrade, 0, 0, 11) : null)
            : (typeof prev?.feltGrade === 'number' && Number.isFinite(prev.feltGrade) ? safeInt(prev.feltGrade, 0, 0, 11) : null))
        : null;
      const nextVid = nextStatus === 'top'
        ? sanitizeBetaVideoUrl(videoUrl !== undefined ? videoUrl : prev?.videoUrl)
        : '';
      const nextTip = nextStatus === 'top'
        ? String(betaTip !== undefined ? betaTip : (prev?.betaTip || '')).trim().slice(0, 140)
        : '';
      await sdk.setDoc(ascRef, {
        routeId: route.id,
        status: nextStatus,
        attempts: safeInt(attempts, 1, 0, 999),
        gradeIndex: safeInt(route.gradeIndex, 2, 0, 11),
        grade: String(route.grade || '6級').trim().slice(0, 20) || '6級',
        category: route.category === 'gym' ? 'gym' : 'custom',
        flash: nextStatus === 'top' ? Boolean(flash) : false,
        recommend: nextRec,
        feltGrade: nextFelt,
        videoUrl: nextVid,
        betaTip: nextTip,
        zonedAt,
        toppedAt,
        ...snapshotFields,
        updatedAt: now,
      });
      return { ok: true, localOnly: true };
    } catch (err) {
      console.warn('Local route ascent backup failed:', err.message);
      return null;
    }
  }

  const publicName = isPrivate
    ? ''
    : String(user.displayName || climberName || '').trim().slice(0, 48);

  const effectivePhoto = (!isPrivate && user.useGooglePhoto)
    ? sanitizeAvatarPhotoUrl(photo || user.photoURL)
    : '';
  const effColor = sanitizeAvatarColor(avatarColor || user.avatarColor);
  const effIcon = String(avatarIcon || user.avatarIcon || '').slice(0, 24);
  const effHeight = sanitizeHeightCm(heightCm ?? user.heightCm);

  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  const sendRef = sdk.doc(fbDb, 'routes', route.id, 'sends', user.uid);

  let candidateUid = null;
  const isPodiumDrop = prevStatus === 'top' && (nextStatus !== 'top' || isPrivate) &&
    Array.isArray(route.firstAscents) &&
    route.firstAscents.length === 3 &&
    route.firstAscents.some((e) => e && e.uid === user.uid);

  if (isPodiumDrop) {
    try {
      const existingPodium = new Set(route.firstAscents.filter(Boolean).map((e) => e.uid));
      const q4 = sdk.query(
        sdk.collection(fbDb, 'routes', route.id, 'sends'),
        sdk.where('status', '==', 'top'),
        sdk.orderBy('toppedAt', 'asc'),
        sdk.limit(4)
      );
      const snap4 = await sdk.getDocs(q4);
      snap4.forEach((d) => {
        if (!candidateUid && !existingPodium.has(d.id)) {
          candidateUid = d.id;
        }
      });
    } catch (_) {}
  }

  try {
    const result = await sdk.runTransaction(fbDb, async (tx) => {
      const reads = [tx.get(routeRef), tx.get(ascRef), tx.get(sendRef)];
      const candRef = candidateUid ? sdk.doc(fbDb, 'routes', route.id, 'sends', candidateUid) : null;
      if (candRef) reads.push(tx.get(candRef));

      const snaps = await Promise.all(reads);
      const [routeSnap, ascSnap, sendSnap] = snaps;
      const candSnap = candRef ? snaps[3] : null;

      const prevAsc = ascSnap.exists() ? ascSnap.data() : null;
      const actualPrev = prevAsc?.status || 'none';

      const nextZonedAt = (nextStatus === 'zone' || nextStatus === 'top')
        ? ((actualPrev === 'zone' || actualPrev === 'top') && prevAsc?.zonedAt ? prevAsc.zonedAt : now)
        : null;
      const nextToppedAt = nextStatus === 'top'
        ? (actualPrev === 'top' && prevAsc?.toppedAt ? prevAsc.toppedAt : now)
        : null;

      const prevRec = actualPrev === 'top' && Boolean(prevAsc?.recommend);
      const prevFelt = actualPrev === 'top' && typeof prevAsc?.feltGrade === 'number' && Number.isFinite(prevAsc.feltGrade)
        ? safeInt(prevAsc.feltGrade, 0, 0, 11)
        : null;

      const nextRec = nextStatus === 'top'
        ? Boolean(recommend !== undefined ? recommend : prevRec)
        : false;
      const nextFelt = nextStatus === 'top'
        ? (feltGrade !== undefined
            ? (typeof feltGrade === 'number' && Number.isFinite(feltGrade) ? safeInt(feltGrade, 0, 0, 11) : null)
            : prevFelt)
        : null;
      const nextVid = nextStatus === 'top'
        ? sanitizeBetaVideoUrl(videoUrl !== undefined ? videoUrl : prevAsc?.videoUrl)
        : '';
      const nextTip = nextStatus === 'top'
        ? String(betaTip !== undefined ? betaTip : (prevAsc?.betaTip || '')).trim().slice(0, 140)
        : '';

      tx.set(ascRef, {
        routeId: route.id,
        status: nextStatus,
        attempts: safeInt(attempts, 1, 0, 999),
        gradeIndex: safeInt(route.gradeIndex, 2, 0, 11),
        grade: String(route.grade || '6級').trim().slice(0, 20) || '6級',
        category: route.category === 'gym' ? 'gym' : 'custom',
        flash: nextStatus === 'top' ? Boolean(flash) : false,
        recommend: nextRec,
        feltGrade: nextFelt,
        videoUrl: nextVid,
        betaTip: nextTip,
        zonedAt: nextZonedAt,
        toppedAt: nextToppedAt,
        ...snapshotFields,
        updatedAt: now,
      });

      let sendPublished = false;
      if (nextStatus === 'none' || isPrivate) {
        if (sendSnap.exists()) tx.delete(sendRef);
      } else if (publicName) {
        sendPublished = true;
        tx.set(sendRef, {
          uid: user.uid,
          routeId: route.id,
          name: publicName,
          photo: effectivePhoto,
          avatarColor: effColor,
          avatarIcon: effIcon,
          status: nextStatus,
          flash: nextStatus === 'top' ? Boolean(flash) : false,
          recommend: nextRec,
          feltGrade: nextFelt,
          videoUrl: nextVid,
          betaTip: nextTip,
          heightCm: effHeight,
          zonedAt: nextZonedAt,
          toppedAt: nextToppedAt,
          at: nextStatus === 'top' ? nextToppedAt : nextZonedAt,
          updatedAt: now,
        });
      } else if (sendSnap.exists() && sendSnap.data()?.status === 'top' && nextStatus !== 'top') {
        tx.delete(sendRef);
      }

      if (!routeSnap.exists()) return { ok: true, routeMissing: true };
      const d = routeSnap.data();

      let topCount = safeInt(d.topCount, 0);
      let zoneCount = safeInt(d.zoneCount, 0);
      let recommendCount = safeInt(d.recommendCount, 0);
      let feltGradeSum = safeInt(d.feltGradeSum, 0, 0, 150_000_000);
      let feltGradeCount = safeInt(d.feltGradeCount, 0);
      let fas = Array.isArray(d.firstAscents) ? d.firstAscents.filter(Boolean) : [];

      const wasTop = actualPrev === 'top';
      const nowTop = nextStatus === 'top';
      const wasZone = actualPrev === 'zone' || actualPrev === 'top';
      const nowZone = nextStatus === 'zone' || nextStatus === 'top';

      const recDelta = (nextRec ? 1 : 0) - (prevRec ? 1 : 0);
      const feltCountDelta = (nextFelt !== null ? 1 : 0) - (prevFelt !== null ? 1 : 0);
      const feltSumDelta = (nextFelt !== null ? nextFelt : 0) - (prevFelt !== null ? prevFelt : 0);

      recommendCount = Math.max(0, recommendCount + recDelta);
      feltGradeCount = Math.max(0, feltGradeCount + feltCountDelta);
      feltGradeSum = Math.max(0, feltGradeSum + feltSumDelta);

      const statusUnchanged = wasTop === nowTop && wasZone === nowZone;
      const feedbackChanged = recDelta !== 0 || feltCountDelta !== 0 || feltSumDelta !== 0;
      const isPrivatePodiumHide = isPrivate && wasTop && nowTop && fas.some((e) => e.uid === user.uid);

      if (statusUnchanged && !feedbackChanged && !isPrivatePodiumHide) {
        return {
          ok: true,
          topCount,
          zoneCount,
          recommendCount,
          feltGradeSum,
          feltGradeCount,
          firstAscents: fas.map((e) => ({ ...e, at: toEpochMs(e.at) })),
          claimedRank: 0,
          sendPublished,
          skippedRouteWrite: true,
        };
      }

      if (!wasTop && nowTop) topCount += 1;
      else if (wasTop && !nowTop) topCount = Math.max(0, topCount - 1);

      if (!wasZone && nowZone) zoneCount += 1;
      else if (wasZone && !nowZone) zoneCount = Math.max(0, zoneCount - 1);

      // Keep feedback counts bounded by topCount cleanly
      recommendCount = Math.min(recommendCount, topCount);
      feltGradeCount = Math.min(feltGradeCount, topCount);
      if (feltGradeCount === 0) feltGradeSum = 0;

      let claimedRank = 0;
      if (!isPrivate && allowFaClaim && publicName && !wasTop && nowTop && fas.length < 3 && !fas.some((e) => e.uid === user.uid)) {
        fas.push({
          uid: user.uid,
          name: publicName,
          photo: effectivePhoto,
          avatarColor: effColor,
          avatarIcon: effIcon,
          at: sdk.Timestamp.now(),
        });
        claimedRank = fas.length;
      } else if ((wasTop && !nowTop) || isPrivatePodiumHide) {
        const hadFullPodium = fas.length === 3 && fas.some((e) => e.uid === user.uid);
        fas = fas.filter((e) => e.uid !== user.uid);
        if (hadFullPodium && candSnap && candSnap.exists()) {
          const cd = candSnap.data();
          const cTopTs = cd.toppedAt || cd.at;
          const prevPodiumAt = toEpochMs(fas[1]?.at);
          if (cd.status === 'top' && cTopTs && !fas.some((e) => e.uid === cd.uid) && (!prevPodiumAt || toEpochMs(cTopTs) >= prevPodiumAt)) {
            fas.push({
              uid: isValidDocId(cd.uid) ? cd.uid : candSnap.id,
              name: String(cd.name || '').trim().slice(0, 48) || 'Climber',
              photo: sanitizeAvatarPhotoUrl(cd.photo),
              avatarColor: sanitizeAvatarColor(cd.avatarColor),
              avatarIcon: String(cd.avatarIcon || '').slice(0, 24),
              at: cTopTs,
            });
          }
        }
      }

      const routePatch = { updatedAt: now };
      if (!statusUnchanged) {
        routePatch.topCount = topCount;
        routePatch.zoneCount = zoneCount;
      }
      if (!statusUnchanged || isPrivatePodiumHide) {
        routePatch.firstAscents = fas;
      }
      if (recDelta !== 0 || (!statusUnchanged && recommendCount !== safeInt(d.recommendCount, 0))) {
        routePatch.recommendCount = recommendCount;
      }
      if (feltCountDelta !== 0 || feltSumDelta !== 0 || (!statusUnchanged && feltGradeCount !== safeInt(d.feltGradeCount, 0))) {
        routePatch.feltGradeCount = feltGradeCount;
        routePatch.feltGradeSum = feltGradeSum;
      }
      tx.update(routeRef, routePatch);

      return {
        ok: true,
        topCount,
        zoneCount,
        recommendCount,
        feltGradeSum,
        feltGradeCount,
        firstAscents: fas.map((e) => ({ ...e, at: toEpochMs(e.at) })),
        claimedRank,
        sendPublished,
      };
    });

    invalidateRouteSendsCache(route.id);
    climberSendsCache.delete(user.uid);
    if (result && !result.skippedRouteWrite && !result.routeMissing) {
      patchCachedCloudRoute(route.id, (r) => ({
        ...r,
        topCount: result.topCount,
        zoneCount: result.zoneCount,
        recommendCount: result.recommendCount,
        feltGradeSum: result.feltGradeSum,
        feltGradeCount: result.feltGradeCount,
        firstAscents: result.firstAscents,
      }));
    }
    return result;
  } catch (err) {
    console.warn('Cloud ascent counter tx skipped:', err.message);
    return null;
  }
}

// ============================================================================
// BROKEN / SPINNING HOLD REPORTS (SEC-H8: Deterministic ID `${routeId}_${uid}`)
// ============================================================================
export async function submitHoldReport({
  routeId,
  routeName = '',
  wall = 'wall_D',
  reason = 'spinning',
  note = '',
  reporterName = '',
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !isValidDocId(routeId)) return { ok: false, code: 'not-ready' };
  const user = await ensureCloudAuth();
  if (!user) return { ok: false, code: 'auth-required' };
  const ALLOWED = new Set(['spinning', 'broken', 'missing_tape', 'wrong_holds', 'other']);
  const cleanReason = ALLOWED.has(reason) ? reason : 'other';
  const reportId = `${routeId}_${user.uid}`;
  try {
    await sdk.setDoc(sdk.doc(fbDb, 'reports', reportId), {
      routeId,
      routeName: String(routeName || '').slice(0, 60),
      wall: sanitizeFocusKey(wall, 'wall_D'),
      reason: cleanReason,
      note: String(note || '').trim().slice(0, 240),
      reporterUid: user.uid,
      reporterName: String(reporterName || user.displayName || '').trim().slice(0, 48),
      status: 'open',
      createdAt: sdk.serverTimestamp(),
    });
    return { ok: true };
  } catch (err) {
    console.warn('Hold report submission failed:', err.code || err.message);
    return {
      ok: false,
      duplicate: err.code === 'permission-denied' && !currentAuthUser?.isBanned,
      code: err.code || 'failed',
    };
  }
}

export async function fetchHoldReports({ openOnly = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin) return [];
  const hydrate = (snap) => {
    const out = [];
    snap.forEach((d) => {
      const x = d.data();
      out.push({
        id: d.id,
        routeId: x.routeId || '',
        routeName: x.routeName || '',
        wall: sanitizeFocusKey(x.wall, 'wall_D'),
        reason: x.reason || 'other',
        note: x.note || '',
        reporterUid: x.reporterUid || '',
        reporterName: x.reporterName || '',
        status: x.status === 'resolved' ? 'resolved' : 'open',
        createdAtMs: toEpochMs(x.createdAt),
        resolvedAtMs: toEpochMs(x.resolvedAt),
      });
    });
    return out;
  };
  try {
    const q = openOnly
      ? sdk.query(
          sdk.collection(fbDb, 'reports'),
          sdk.where('status', '==', 'open'),
          sdk.orderBy('createdAt', 'desc'),
          sdk.limit(50)
        )
      : sdk.query(
          sdk.collection(fbDb, 'reports'),
          sdk.orderBy('createdAt', 'desc'),
          sdk.limit(50)
        );
    return hydrate(await sdk.getDocs(q));
  } catch (err) {
    if (openOnly) {
      try {
        const q2 = sdk.query(sdk.collection(fbDb, 'reports'), sdk.orderBy('createdAt', 'desc'), sdk.limit(50));
        return hydrate(await sdk.getDocs(q2)).filter((r) => r.status === 'open');
      } catch (_) {}
    }
    console.warn('Could not load hold reports:', err.message);
    return [];
  }
}

export async function resolveHoldReport(reportId, status = 'resolved') {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin || !reportId) return false;
  try {
    await sdk.updateDoc(sdk.doc(fbDb, 'reports', reportId), {
      status: status === 'open' ? 'open' : 'resolved',
      resolvedAt: sdk.serverTimestamp(),
      // Store admin UID (not personal email!) per privacy audit
      resolvedBy: String(currentAuthUser.uid).slice(0, 128),
    });
    return true;
  } catch (err) {
    console.warn('Could not update report:', err.message);
    return false;
  }
}

export async function deleteHoldReport(reportId) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin || !reportId) return false;
  try {
    await sdk.deleteDoc(sdk.doc(fbDb, 'reports', reportId));
    return true;
  } catch (err) {
    console.warn('Could not delete report:', err.message);
    return false;
  }
}

// ============================================================================
// ADMIN MODERATION SUITE (SEC-C4: Hide Route, Delete Live Send, Redact Profile, Banlist)
// ============================================================================
export async function adminSetRouteHidden(routeId, isHidden) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin || !isValidDocId(routeId)) return false;
  try {
    await sdk.updateDoc(sdk.doc(fbDb, 'routes', routeId), {
      isHidden: Boolean(isHidden),
      updatedAt: sdk.serverTimestamp(),
    });
    patchCachedCloudRoute(routeId, (r) => ({ ...r, isHidden: Boolean(isHidden) }));
    return true;
  } catch (err) {
    console.warn('Admin hide route failed:', err.message);
    return false;
  }
}

export async function adminDeleteSendAndRepair(routeId, targetUid) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin || !isValidDocId(routeId) || !isValidDocId(targetUid)) {
    return null;
  }
  try {
    const sendRef = sdk.doc(fbDb, 'routes', routeId, 'sends', targetUid);
    const sendSnap = await sdk.getDoc(sendRef);
    const wasTop = sendSnap.exists() && sendSnap.data()?.status === 'top';
    const wasZone = sendSnap.exists();
    if (sendSnap.exists()) {
      await sdk.deleteDoc(sendRef);
    }
    invalidateRouteSendsCache(routeId);
    climberSendsCache.delete(targetUid);

    const routeRef = sdk.doc(fbDb, 'routes', routeId);
    const [routeSnap, freshTops] = await Promise.all([
      sdk.getDoc(routeRef),
      fetchRouteSends(routeId, { status: 'top', force: true }),
    ]);
    if (!routeSnap.exists()) return { ok: true };
    const d = routeSnap.data();
    const newTop = wasTop ? Math.max(0, safeInt(d.topCount, 0) - 1) : safeInt(d.topCount, 0);
    const newZone = wasZone ? Math.max(newTop, safeInt(d.zoneCount, 0) - 1) : safeInt(d.zoneCount, 0);
    const newRec = Math.min(safeInt(d.recommendCount, 0), newTop);
    const newFgc = Math.min(safeInt(d.feltGradeCount, 0), newTop);
    const newFgs = Math.min(safeInt(d.feltGradeSum, 0, 0, 150_000_000), newFgc * 11);
    const canonical = freshTops.slice(0, 3)
      .filter((s) => s && isValidDocId(s.uid) && s.name && s._toppedTs)
      .map((s) => ({
        uid: s.uid,
        name: String(s.name).trim().slice(0, 48),
        photo: sanitizeAvatarPhotoUrl(s.photo),
        avatarColor: sanitizeAvatarColor(s.avatarColor),
        avatarIcon: String(s.avatarIcon || '').slice(0, 24),
        at: s._toppedTs,
      }));

    await sdk.updateDoc(routeRef, {
      topCount: newTop,
      zoneCount: newZone,
      recommendCount: newRec,
      feltGradeCount: newFgc,
      feltGradeSum: newFgs,
      firstAscents: canonical,
      updatedAt: sdk.serverTimestamp(),
    });
    const hydratedFa = canonical.map((e) => ({ ...e, at: toEpochMs(e.at) }));
    patchCachedCloudRoute(routeId, (r) => ({
      ...r,
      topCount: newTop,
      zoneCount: newZone,
      recommendCount: newRec,
      feltGradeCount: newFgc,
      feltGradeSum: newFgs,
      firstAscents: hydratedFa,
    }));
    return { ok: true, topCount: newTop, zoneCount: newZone, firstAscents: hydratedFa };
  } catch (err) {
    console.warn('Admin delete send failed:', err.message);
    return null;
  }
}

export async function adminRedactProfile(targetUid) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin || !isValidDocId(targetUid)) return false;
  try {
    await sdk.setDoc(
      sdk.doc(fbDb, 'profiles', targetUid),
      {
        displayName: 'Climber',
        photoURL: '',
        useGooglePhoto: false,
        updatedAt: sdk.serverTimestamp(),
      },
      { merge: true }
    );
    publicProfileCache.delete(targetUid);
    persistProfileCacheSoon();
    return true;
  } catch (err) {
    console.warn('Admin redact profile failed:', err.message);
    return false;
  }
}

export async function adminBanUser(targetUid, reason = 'vandalism') {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin || !isValidDocId(targetUid)) return false;
  if (targetUid === currentAuthUser.uid) return false;
  try {
    await sdk.setDoc(sdk.doc(fbDb, 'banned', targetUid), {
      reason: String(reason || '').trim().slice(0, 200) || 'policy',
      bannedAt: sdk.serverTimestamp(),
      bannedBy: String(currentAuthUser.uid).slice(0, 128),
    });
    return true;
  } catch (err) {
    console.warn('Admin ban failed:', err.message);
    return false;
  }
}

export async function adminUnbanUser(targetUid) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin || !isValidDocId(targetUid)) return false;
  try {
    await sdk.deleteDoc(sdk.doc(fbDb, 'banned', targetUid));
    return true;
  } catch (err) {
    console.warn('Admin unban failed:', err.message);
    return false;
  }
}

export async function fetchBannedUsers() {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin) return [];
  try {
    const snap = await sdk.getDocs(sdk.query(sdk.collection(fbDb, 'banned'), sdk.limit(50)));
    const out = [];
    snap.forEach((d) => {
      const x = d.data();
      out.push({
        uid: d.id,
        reason: x.reason || '',
        bannedAtMs: toEpochMs(x.bannedAt),
        bannedBy: x.bannedBy || '',
      });
    });
    return out.sort((a, b) => b.bannedAtMs - a.bannedAtMs);
  } catch (err) {
    console.warn('Could not load ban list:', err.message);
    return [];
  }
}
