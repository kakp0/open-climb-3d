/**
 * Open Climb 3D — Firebase Spark Free-Tier Sync Layer (v13)
 *
 * Hardening & Features in v13:
 *  - Lazy anonymous authentication on first write (zero auth/too-many-requests storms on gym Wi-Fi NAT!)
 *  - Strict hex color (#RRGGBB) & beta video URL allowlist sanitization on read & write (FIX-2)
 *  - Firestore persistentLocalCache() for offline basement-gym reads (IDEA-3)
 *  - Paginated fetchCloudRoutes() past 200 climbs + 10-min TTL cache (FIX-4)
 *  - Fixed reconcileRouteFirstAscents() timestamp tolerance (eliminates phantom writes & cache wipes!)
 *  - Safe returning-Google merge + LINE/Instagram in-app browser detection + redirect error recovery (FIX-5, FIX-8)
 *  - Paginated orphan-free deleteCloudRoute() + Reset-Cache anonymous sign-out (FIX-11)
 *  - Projects (宿題), Crew Pins (仲間), Climber Height, Quality Recommend & Felt Grade Consensus,
 *    Spoiler-gated Beta Video URLs/Tips, Lazy Gym Pulse (15 reads max), and Broken-Hold Reports!
 */

import { FIREBASE_CONFIG } from './firebase-config.js?v=10';

const RUNTIME_CFG_KEY = 'open_climb_firebase_cfg_v6';
const ROUTES_CACHE_KEY = 'open_climb_cloud_routes_cache_v13';
const PROFILES_SESSION_KEY = 'open_climb_public_profiles_v13';
const ROUTES_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const PROFILE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const PULSE_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SDK_VER = '11.6.1';

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
const BETA_VIDEO_URL_RE = /^https:\/\/([a-zA-Z0-9-]+\.)?(instagram\.com|youtube\.com|youtu\.be|x\.com|twitter\.com|tiktok\.com)\/.+/;

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let sdk = null;
let currentAuthUser = null;
let cloudReady = false;
let anonSignInPromise = null;

// In-session caches to stay well inside Spark 50k reads/day
const routeSendsCache = new Map();     // `${routeId}:${status}` -> { at, list }
const publicProfileCache = new Map();  // uid -> { at, profile }
const profileInflight = new Map();     // uid -> Promise
const climberSendsCache = new Map();   // uid -> { at, list }
let gymPulseCache = null;              // { at, list }

// Hydrate short-lived publicProfileCache from sessionStorage so page reloads save reads
try {
  const raw = sessionStorage.getItem(PROFILES_SESSION_KEY);
  if (raw) {
    const parsed = JSON.parse(raw);
    const now = Date.now();
    if (parsed && typeof parsed === 'object') {
      for (const [uid, entry] of Object.entries(parsed)) {
        if (entry && typeof entry.at === 'number' && (now - entry.at) < PROFILE_CACHE_TTL_MS) {
          publicProfileCache.set(uid, entry);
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
      if ((now - entry.at) < PROFILE_CACHE_TTL_MS && count < 80) {
        obj[uid] = entry;
        count++;
      }
    }
    sessionStorage.setItem(PROFILES_SESSION_KEY, JSON.stringify(obj));
  } catch (_) {}
}

export function sanitizeHexColor(v) {
  const s = String(v || '').trim();
  return HEX_COLOR_RE.test(s) ? s : '';
}

export function sanitizeBetaVideoUrl(v) {
  const s = String(v || '').trim().slice(0, 300);
  if (!s) return '';
  return BETA_VIDEO_URL_RE.test(s) ? s : '';
}

export function isValidBetaVideoUrl(v) {
  const s = String(v || '').trim();
  if (!s) return true;
  return s.length <= 300 && BETA_VIDEO_URL_RE.test(s);
}

export function sanitizeHeightCm(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 100 || n > 230) return null;
  return n;
}

/** Detect LINE / Instagram / Facebook / WeChat in-app WebViews where Google OAuth blocks popups */
export function detectInAppBrowser() {
  try {
    const ua = navigator.userAgent || '';
    if (/\bLine\//i.test(ua)) return 'LINE';
    if (/\bInstagram\b/i.test(ua)) return 'Instagram';
    if (/\b(FBAN|FBAV)\b/i.test(ua)) return 'Facebook';
    if (/\bMicroMessenger\b/i.test(ua)) return 'WeChat';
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

export function getActiveFirebaseConfig() {
  // Allow explicit runtime override to take precedence over bundled default when present
  try {
    const raw = localStorage.getItem(RUNTIME_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.apiKey && parsed.projectId) return parsed;
    }
  } catch (_) {}
  if (FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId) {
    return FIREBASE_CONFIG;
  }
  return null;
}

export function saveRuntimeFirebaseConfig(cfgObj) {
  if (!cfgObj || !cfgObj.apiKey || !cfgObj.projectId) {
    const e = new Error('INVALID_FIREBASE_CONFIG');
    e.code = 'invalid-config';
    throw e;
  }
  const clean = {
    apiKey: String(cfgObj.apiKey).trim(),
    authDomain: String(cfgObj.authDomain || `${cfgObj.projectId}.firebaseapp.com`).trim(),
    projectId: String(cfgObj.projectId).trim(),
    storageBucket: String(cfgObj.storageBucket || '').trim(),
    messagingSenderId: String(cfgObj.messagingSenderId || '').trim(),
    appId: String(cfgObj.appId).trim(),
  };
  localStorage.setItem(RUNTIME_CFG_KEY, JSON.stringify(clean));
  return clean;
}

export async function clearRuntimeFirebaseConfig() {
  try {
    if (fbAuth && sdk && currentAuthUser) {
      await sdk.signOut(fbAuth);
    }
  } catch (_) {}
  localStorage.removeItem(RUNTIME_CFG_KEY);
  localStorage.removeItem(ROUTES_CACHE_KEY);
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
  return currentAuthUser && !currentAuthUser.isAnonymous ? currentAuthUser : null;
}

export function clearCloudSessionCaches() {
  routeSendsCache.clear();
  publicProfileCache.clear();
  profileInflight.clear();
  climberSendsCache.clear();
  gymPulseCache = null;
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  try { sessionStorage.removeItem(PROFILES_SESSION_KEY); } catch (_) {}
}

function invalidateRouteSendsCache(routeId) {
  routeSendsCache.delete(`${routeId}:top`);
  routeSendsCache.delete(`${routeId}:zone`);
  gymPulseCache = null;
}

/** Update a single cached route in localStorage without forcing a full 200-doc re-fetch */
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
    displayName: effectiveName,
    googleName,
    photoURL: user.photoURL || '',
    avatarColor: sanitizeHexColor(stored.avatarColor),
    avatarIcon: String(stored.avatarIcon || '').slice(0, 24),
    useGooglePhoto: typeof stored.useGooglePhoto === 'boolean' ? stored.useGooglePhoto : true,
    heightCm: sanitizeHeightCm(stored.heightCm),
    projects: Array.isArray(stored.projects)
      ? [...new Set(stored.projects.filter((x) => typeof x === 'string' && x.length > 0))].slice(0, 50)
      : [],
    crewUids: Array.isArray(stored.crewUids)
      ? [...new Set(stored.crewUids.filter((x) => typeof x === 'string' && x.length > 0))].slice(0, 15)
      : [],
  };
}

/** Check whether the signed-in Google user's verified email is in Firestore /admins/{email} */
async function checkIsAdmin(user) {
  if (!user || user.isAnonymous || !user.email || !user.emailVerified || !fbDb || !sdk) return false;
  try {
    const emailKey = String(user.email).trim().toLowerCase();
    if (!emailKey) return false;
    const snap = await sdk.getDoc(sdk.doc(fbDb, 'admins', emailKey));
    return snap.exists();
  } catch (_) {
    return false;
  }
}

/** Read stored custom nickname, badge, projects, crew, height & admin status */
async function syncOrReadUserProfile(user, preferred = {}) {
  if (!user || !fbDb || !sdk) return serializeAuthUser(user, preferred);
  if (user.isAnonymous) {
    try {
      const snap = await sdk.getDoc(sdk.doc(fbDb, 'users', user.uid));
      const d = snap.exists() ? snap.data() : {};
      return serializeAuthUser(user, {
        isAdmin: false,
        displayName: String(d.displayName || '').trim() || preferred.displayName || '',
        avatarColor: d.avatarColor || preferred.avatarColor || '',
        avatarIcon: d.avatarIcon || preferred.avatarIcon || '',
        useGooglePhoto: typeof d.useGooglePhoto === 'boolean' ? d.useGooglePhoto : true,
        heightCm: d.heightCm ?? preferred.heightCm ?? null,
        projects: Array.isArray(d.projects) ? d.projects : (preferred.projects || []),
        crewUids: Array.isArray(d.crewUids) ? d.crewUids : (preferred.crewUids || []),
      });
    } catch (_) {
      return serializeAuthUser(user, { ...preferred, isAdmin: false });
    }
  }

  try {
    const ref = sdk.doc(fbDb, 'users', user.uid);
    const [snap, isAdmin] = await Promise.all([sdk.getDoc(ref), checkIsAdmin(user)]);
    const d = snap.exists() ? snap.data() : {};
    const existingName = String(d.displayName || '').trim();
    const finalName = (existingName || preferred.displayName || user.displayName || 'Climber').trim().slice(0, 48);
    const avatarColor = sanitizeHexColor(d.avatarColor || preferred.avatarColor || '');
    const avatarIcon = String(d.avatarIcon || preferred.avatarIcon || '').slice(0, 24);
    const useGooglePhoto = typeof d.useGooglePhoto === 'boolean'
      ? d.useGooglePhoto
      : (typeof preferred.useGooglePhoto === 'boolean' ? preferred.useGooglePhoto : true);
    const heightCm = sanitizeHeightCm(d.heightCm ?? preferred.heightCm ?? null);
    const projects = Array.isArray(d.projects) ? d.projects : (preferred.projects || []);
    const crewUids = Array.isArray(d.crewUids) ? d.crewUids : (preferred.crewUids || []);

    if (!snap.exists() || (!existingName && finalName)) {
      const payload = {
        displayName: finalName,
        photoURL: user.photoURL || '',
        useGooglePhoto,
        updatedAt: sdk.serverTimestamp(),
      };
      if (avatarColor) payload.avatarColor = avatarColor;
      if (avatarIcon) payload.avatarIcon = avatarIcon;
      if (heightCm !== null) payload.heightCm = heightCm;
      if (projects.length) payload.projects = projects.slice(0, 50);
      if (crewUids.length) payload.crewUids = crewUids.slice(0, 15);
      await sdk.setDoc(ref, payload, { merge: true });
    }
    return serializeAuthUser(user, {
      displayName: finalName,
      avatarColor,
      avatarIcon,
      useGooglePhoto,
      heightCm,
      projects,
      crewUids,
      isAdmin,
    });
  } catch (_) {
    const isAdmin = await checkIsAdmin(user);
    return serializeAuthUser(user, { ...preferred, isAdmin });
  }
}

/**
 * Lazy Anonymous Auth (FIX-4):
 * Only creates an anonymous Firebase Auth session when the user actually writes data
 * (tops a climb, publishes a route, saves profile/projects/crew, reports a hold),
 * keeping read-only QR scans completely zero-auth to protect gym Wi-Fi NAT quotas!
 */
export async function ensureCloudAuth() {
  if (!cloudReady || !fbAuth || !sdk) return null;
  if (fbAuth.currentUser) {
    if (!currentAuthUser || currentAuthUser.uid !== fbAuth.currentUser.uid) {
      currentAuthUser = await syncOrReadUserProfile(fbAuth.currentUser);
    }
    return currentAuthUser;
  }
  if (anonSignInPromise) return anonSignInPromise;
  anonSignInPromise = (async () => {
    try {
      const res = await sdk.signInAnonymously(fbAuth);
      currentAuthUser = await syncOrReadUserProfile(res.user);
      return currentAuthUser;
    } catch (err) {
      console.info('Anonymous auth unavailable, continuing locally:', err.code || err.message);
      return null;
    } finally {
      anonSignInPromise = null;
    }
  })();
  return anonSignInPromise;
}

/** Persist Display Name, Badge & Optional Height to /users/{uid} AND public /profiles/{uid}! */
export async function saveUserProfileToCloud({
  displayName,
  avatarColor = '',
  avatarIcon = '',
  useGooglePhoto = true,
  heightCm = undefined,
  stats = null,
} = {}) {
  const clean = String(displayName || '').trim().slice(0, 48);
  if (!clean) return false;
  const cleanColor = sanitizeHexColor(avatarColor);
  const cleanIcon = String(avatarIcon || '').slice(0, 24);
  const usePhoto = Boolean(useGooglePhoto);
  const cleanHeight = heightCm === undefined
    ? (currentAuthUser?.heightCm ?? null)
    : sanitizeHeightCm(heightCm);

  if (!cloudReady || !fbDb || !sdk) return true;
  await ensureCloudAuth();
  if (!currentAuthUser) return false;

  currentAuthUser = {
    ...currentAuthUser,
    displayName: clean,
    avatarColor: cleanColor,
    avatarIcon: cleanIcon,
    useGooglePhoto: usePhoto,
    heightCm: cleanHeight,
  };

  const now = sdk.serverTimestamp();
  const effectivePhoto = (usePhoto && !currentAuthUser.isAnonymous && currentAuthUser.photoURL)
    ? currentAuthUser.photoURL
    : '';

  try {
    const userPayload = {
      displayName: clean,
      photoURL: currentAuthUser.photoURL || '',
      avatarColor: cleanColor,
      avatarIcon: cleanIcon,
      useGooglePhoto: usePhoto,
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
      publicPayload.topCount = Math.max(0, Math.min(100000, Math.round(stats.topCount || 0)));
      publicPayload.zoneCount = Math.max(0, Math.min(100000, Math.round(stats.zoneCount || 0)));
      publicPayload.faCount = Math.max(0, Math.min(100000, Math.round(stats.faCount || 0)));
      publicPayload.bestGradeIdx = typeof stats.bestGradeIdx === 'number'
        ? Math.max(-1, Math.min(15, Math.round(stats.bestGradeIdx)))
        : -1;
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

/** Save user's bookmarked Projects (`宿題`, max 50) & Crew Pins (`仲間`, max 15) on /users/{uid} */
export async function saveUserListsToCloud({ projects = null, crewUids = null, fallbackName = 'Climber' } = {}) {
  if (!cloudReady || !fbDb || !sdk) return false;
  await ensureCloudAuth();
  if (!currentAuthUser) return false;
  const payload = {
    displayName: String(currentAuthUser.displayName || fallbackName || 'Climber').trim().slice(0, 48) || 'Climber',
    updatedAt: sdk.serverTimestamp(),
  };
  if (Array.isArray(projects)) {
    const clean = [...new Set(projects.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 128))].slice(0, 50);
    payload.projects = clean;
    currentAuthUser = { ...currentAuthUser, projects: clean };
  }
  if (Array.isArray(crewUids)) {
    const clean = [...new Set(crewUids.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 128 && x !== currentAuthUser.uid))].slice(0, 15);
    payload.crewUids = clean;
    currentAuthUser = { ...currentAuthUser, crewUids: clean };
  }
  try {
    await sdk.setDoc(sdk.doc(fbDb, 'users', currentAuthUser.uid), payload, { merge: true });
    return true;
  } catch (err) {
    console.warn('Could not save user lists:', err.message);
    return false;
  }
}

export async function initCloud({ onAuthChange } = {}) {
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

    // Enable Firestore IndexedDB offline cache when supported (IDEA-3)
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
    cloudReady = true;

    // Recover redirect sign-in cleanly, including returning-Google credential-already-in-use (FIX-5)!
    try {
      await s.getRedirectResult(fbAuth);
    } catch (redirectErr) {
      if (redirectErr?.code === 'auth/credential-already-in-use' || redirectErr?.code === 'auth/email-already-in-use') {
        const cred = s.GoogleAuthProvider.credentialFromError(redirectErr);
        if (cred) {
          try {
            await s.signInWithCredential(fbAuth, cred);
          } catch (_) {}
        }
      }
    }

    // Read-only QR guests do NOT eagerly call signInAnonymously() (protects shared gym Wi-Fi NAT!)
    // Existing signed-in or previously-created anonymous sessions restore automatically here.
    s.onAuthStateChanged(fbAuth, async (user) => {
      currentAuthUser = user ? await syncOrReadUserProfile(user) : null;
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

/**
 * Link an anonymous guest UID to Google in-place via linkWithPopup(),
 * or cleanly switch into a returning Google account WITHOUT risking data loss if user cancels!
 */
export async function linkOrSignInWithGoogle({
  preferredNickname = '',
  avatarColor = '',
  avatarIcon = '',
  useGooglePhoto = true,
  heightCm = null,
  beforeMergedSwitch = null,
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
  const cur = fbAuth.currentUser;
  const prevAnonUid = cur && cur.isAnonymous ? cur.uid : null;
  const pref = {
    displayName: preferredNickname,
    avatarColor: sanitizeHexColor(avatarColor),
    avatarIcon: String(avatarIcon || '').slice(0, 24),
    useGooglePhoto,
    heightCm: sanitizeHeightCm(heightCm),
  };

  if (cur && cur.isAnonymous) {
    try {
      const res = await sdk.linkWithPopup(cur, provider);
      try { await res.user.getIdToken(true); } catch (_) {}
      currentAuthUser = await syncOrReadUserProfile(res.user, pref);
      return { user: currentAuthUser, mode: 'linked', prevAnonUid };
    } catch (err) {
      if (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use') {
        const cred = sdk.GoogleAuthProvider.credentialFromError(err);
        // Only run pre-switch cleanup when we ALREADY hold a valid OAuth credential (`cred`),
        // guaranteeing we NEVER destroy anonymous data if the user cancels a second popup! (FIX-5)
        let cleanedRoutes = false;
        if (cred && typeof beforeMergedSwitch === 'function' && prevAnonUid) {
          try {
            cleanedRoutes = Boolean(await beforeMergedSwitch(prevAnonUid));
          } catch (_) {}
        }
        const res = cred
          ? await sdk.signInWithCredential(fbAuth, cred)
          : await sdk.signInWithPopup(fbAuth, provider);
        try { await res.user.getIdToken(true); } catch (_) {}
        currentAuthUser = await syncOrReadUserProfile(res.user, pref);
        return { user: currentAuthUser, mode: 'merged', prevAnonUid, cleanedBeforeSwitch: cleanedRoutes };
      }
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
        await sdk.linkWithRedirect(cur, provider);
        return { user: null, mode: 'redirect', prevAnonUid };
      }
      throw err;
    }
  }

  try {
    const res = await sdk.signInWithPopup(fbAuth, provider);
    try { await res.user.getIdToken(true); } catch (_) {}
    currentAuthUser = await syncOrReadUserProfile(res.user, pref);
    return { user: currentAuthUser, mode: 'signed-in', prevAnonUid: null };
  } catch (err) {
    if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
      await sdk.signInWithRedirect(fbAuth, provider);
      return { user: null, mode: 'redirect', prevAnonUid: null };
    }
    throw err;
  }
}

export async function signOutGoogle() {
  if (!cloudReady || !fbAuth || !sdk) return;
  clearCloudSessionCaches();
  await sdk.signOut(fbAuth);
  currentAuthUser = null;
}

/** Sign out anonymous auth during "Reset Local Cache" so wiped guest ascents don't resurrect (FIX-11) */
export async function signOutAnonymousForReset() {
  if (!cloudReady || !fbAuth || !sdk) return;
  clearCloudSessionCaches();
  if (fbAuth.currentUser?.isAnonymous) {
    try { await sdk.signOut(fbAuth); } catch (_) {}
    currentAuthUser = null;
  }
}

function hydrateCloudRouteDoc(id, d) {
  return {
    id,
    name: String(d.name || '').trim() || 'Untitled',
    grade: d.grade || '6級',
    gradeIndex: typeof d.gradeIndex === 'number' ? d.gradeIndex : 2,
    category: d.category === 'gym' ? 'gym' : 'custom',
    tapeColor: sanitizeHexColor(d.tapeColor),
    tapeLabel: d.tapeLabel || '',
    notes: d.notes || '',
    betaUrl: sanitizeBetaVideoUrl(d.betaUrl),
    focus: d.focus || 'wall_D',
    holds: d.holds || {},
    setterUid: d.setterUid || null,
    setterName: String(d.setterName || '').trim() || 'Climber',
    setterPhoto: d.setterPhoto || '',
    setterAvatarColor: sanitizeHexColor(d.setterAvatarColor),
    setterAvatarIcon: String(d.setterAvatarIcon || '').slice(0, 24),
    isOfficial: Boolean(d.isOfficial),
    topCount: Number(d.topCount || 0),
    zoneCount: Number(d.zoneCount || 0),
    recommendCount: Number(d.recommendCount || 0),
    feltGradeSum: Number(d.feltGradeSum || 0),
    feltGradeCount: Number(d.feltGradeCount || 0),
    firstAscents: Array.isArray(d.firstAscents)
      ? d.firstAscents.map((f) => ({
          uid: f.uid || '',
          name: String(f.name || '').trim() || 'Climber',
          photo: f.photo || '',
          avatarColor: sanitizeHexColor(f.avatarColor),
          avatarIcon: String(f.avatarIcon || '').slice(0, 24),
          at: toEpochMs(f.at),
        }))
      : [],
    createdAtMs: toEpochMs(d.createdAt),
    updatedAtMs: toEpochMs(d.updatedAt),
    source: 'cloud',
  };
}

/**
 * Fetch public community routes with a 10-min client TTL cache and pagination past 200 climbs!
 * (FIX-4: prevents silent 1級–四段 truncation while staying safely inside Spark 50k reads/day)
 */
export async function fetchCloudRoutes({ force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk) return [];

  if (!force) {
    try {
      const cached = JSON.parse(localStorage.getItem(ROUTES_CACHE_KEY) || 'null');
      if (cached && Array.isArray(cached.routes) && (Date.now() - cached.at) < ROUTES_CACHE_TTL_MS) {
        return cached.routes;
      }
    } catch (_) {}
  }

  const out = [];
  const PAGE_SIZE = 200;
  const MAX_PAGES = 3; // Up to 600 routes before stopping safely
  let lastDoc = null;

  for (let page = 0; page < MAX_PAGES; page++) {
    const constraints = [
      sdk.orderBy('gradeIndex', 'asc'),
      ...(lastDoc ? [sdk.startAfter(lastDoc)] : []),
      sdk.limit(PAGE_SIZE),
    ];
    const snap = await sdk.getDocs(sdk.query(sdk.collection(fbDb, 'routes'), ...constraints));
    snap.forEach((docSnap) => {
      out.push(hydrateCloudRouteDoc(docSnap.id, docSnap.data()));
    });
    if (snap.size < PAGE_SIZE) break;
    lastDoc = snap.docs[snap.docs.length - 1];
  }

  try {
    localStorage.setItem(ROUTES_CACHE_KEY, JSON.stringify({ at: Date.now(), routes: out }));
  } catch (_) {}

  return out;
}

export async function fetchCloudRouteById(routeId) {
  if (!cloudReady || !fbDb || !sdk || !routeId) return null;
  try {
    const snap = await sdk.getDoc(sdk.doc(fbDb, 'routes', routeId));
    if (!snap.exists()) return null;
    return hydrateCloudRouteDoc(snap.id, snap.data());
  } catch (_) {
    return null;
  }
}

/** Fetch personal ascents (supports 1-read incremental delta sync via sinceMs!) */
export async function fetchUserAscents(uid, { sinceMs = 0 } = {}) {
  if (!cloudReady || !fbDb || !sdk || !uid) return {};
  const col = sdk.collection(fbDb, 'users', uid, 'ascents');
  const q = sinceMs > 0
    ? sdk.query(col, sdk.where('updatedAt', '>', sdk.Timestamp.fromMillis(Math.max(0, sinceMs - 5000))))
    : col;
  const snap = await sdk.getDocs(q);
  const map = {};
  snap.forEach((d) => {
    const raw = d.data();
    map[d.id] = {
      routeId: raw.routeId || d.id,
      status: raw.status || 'none',
      attempts: Number(raw.attempts || 1),
      gradeIndex: typeof raw.gradeIndex === 'number' ? raw.gradeIndex : 2,
      grade: raw.grade || '6級',
      category: raw.category === 'gym' ? 'gym' : 'custom',
      flash: Boolean(raw.flash),
      recommend: Boolean(raw.recommend),
      feltGrade: typeof raw.feltGrade === 'number' ? raw.feltGrade : null,
      videoUrl: sanitizeBetaVideoUrl(raw.videoUrl),
      betaTip: String(raw.betaTip || '').slice(0, 140),
      zonedAt: toEpochMs(raw.zonedAt) || null,
      toppedAt: toEpochMs(raw.toppedAt) || null,
      updatedAt: toEpochMs(raw.updatedAt) || null,
      routeName: raw.routeName || '',
      routeFocus: raw.routeFocus || '',
      routeSetterName: raw.routeSetterName || '',
      tapeColor: sanitizeHexColor(raw.tapeColor),
      tapeLabel: raw.tapeLabel || '',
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
    uid: x.uid || docSnap.id,
    routeId: x.routeId || routeId,
    name: String(x.name || '').trim() || 'Climber',
    photo: x.photo || '',
    avatarColor: sanitizeHexColor(x.avatarColor),
    avatarIcon: String(x.avatarIcon || '').slice(0, 24),
    status,
    flash: status === 'top' && Boolean(x.flash),
    recommend: status === 'top' && Boolean(x.recommend),
    feltGrade: status === 'top' && typeof x.feltGrade === 'number' ? x.feltGrade : null,
    videoUrl: status === 'top' ? sanitizeBetaVideoUrl(x.videoUrl) : '',
    betaTip: status === 'top' ? String(x.betaTip || '').slice(0, 140) : '',
    heightCm: sanitizeHeightCm(x.heightCm),
    toppedAtMs: toEpochMs(toppedTs),
    zonedAtMs: toEpochMs(zonedTs),
    atMs: status === 'top' ? toEpochMs(toppedTs || x.at) : toEpochMs(zonedTs || x.at),
    _toppedTs: toppedTs || null,
  };
}

/**
 * Fetch chronological route leaderboard (Tops ordered by toppedAt ASC, Zones by zonedAt ASC)
 */
export async function fetchRouteSends(routeId, { status = 'top', force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !routeId) return [];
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

/** Lazy-loaded Gym Pulse feed: latest 15 topped sends across the gym (5-min cache, IDEA-15) */
export async function fetchGymPulse({ force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk) return [];
  if (!force && gymPulseCache && (Date.now() - gymPulseCache.at) < PULSE_CACHE_TTL_MS) {
    return gymPulseCache.list;
  }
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
    // Graceful fallback while newly deployed composite index finishes building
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

/** Compute exact 1-based completion rank for climbers finishing #51+ using 1 aggregation read */
export async function fetchUserRouteRank(routeId, myToppedAtMs) {
  if (!cloudReady || !fbDb || !sdk || !routeId || !myToppedAtMs || typeof sdk.getCountFromServer !== 'function') {
    return null;
  }
  try {
    const q = sdk.query(
      sdk.collection(fbDb, 'routes', routeId, 'sends'),
      sdk.where('status', '==', 'top'),
      sdk.where('toppedAt', '<', sdk.Timestamp.fromMillis(myToppedAtMs))
    );
    const agg = await sdk.getCountFromServer(q);
    return Number(agg.data().count || 0) + 1;
  } catch (_) {
    return null;
  }
}

/**
 * Self-healing podium reconcile (Path 3 in firestore.rules):
 * Uses a 15-second tolerance on timestamps when UID & name match so client-vs-server clock
 * skew NEVER causes phantom Firestore writes or wipes ROUTES_CACHE_KEY! (FIX-4)
 */
export async function reconcileRouteFirstAscents(routeId, topSends, currentFirstAscents = []) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !routeId || !Array.isArray(topSends)) return null;
  const canonical = topSends.slice(0, 3)
    .filter((s) => s && s.uid && s.name && s._toppedTs)
    .map((s) => ({
      uid: s.uid,
      name: String(s.name).trim().slice(0, 48),
      photo: String(s.photo || '').slice(0, 500),
      avatarColor: sanitizeHexColor(s.avatarColor),
      avatarIcon: String(s.avatarIcon || '').slice(0, 24),
      at: s._toppedTs,
    }));

  const cur = Array.isArray(currentFirstAscents) ? currentFirstAscents : [];
  const same = cur.length === canonical.length && cur.every((e, i) =>
    e.uid === canonical[i].uid &&
    e.name === canonical[i].name &&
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

/** Lazy-fetch a single climber's public profile (/profiles/{uid}, get-only, 10-min cache) */
export async function fetchPublicProfile(uid, { force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !uid) return null;
  const cached = publicProfileCache.get(uid);
  if (!force && cached && (Date.now() - cached.at) < PROFILE_CACHE_TTL_MS) {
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
      const profile = {
        uid,
        displayName: String(d.displayName || '').trim() || 'Climber',
        photoURL: d.photoURL || '',
        avatarColor: sanitizeHexColor(d.avatarColor),
        avatarIcon: String(d.avatarIcon || '').slice(0, 24),
        useGooglePhoto: typeof d.useGooglePhoto === 'boolean' ? d.useGooglePhoto : true,
        heightCm: sanitizeHeightCm(d.heightCm),
        topCount: Number(d.topCount || 0),
        zoneCount: Number(d.zoneCount || 0),
        faCount: Number(d.faCount || 0),
        bestGradeIdx: typeof d.bestGradeIdx === 'number' ? d.bestGradeIdx : -1,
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

/** Read-time hydration for multiple UIDs using the shared 10-min cache (0 send fanout!) */
export async function hydratePublicProfiles(uids = []) {
  const unique = [...new Set((uids || []).filter((u) => typeof u === 'string' && u.length > 0))].slice(0, 30);
  const results = await Promise.all(unique.map((uid) => fetchPublicProfile(uid)));
  const map = new Map();
  unique.forEach((uid, i) => {
    if (results[i]) map.set(uid, results[i]);
  });
  return map;
}

export async function fetchClimberRecentSends(uid, { force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !uid) return [];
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
        uid: x.uid || uid,
        routeId: x.routeId || '',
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

export async function saveCloudRoute(route, fallbackDisplayName = 'Climber', { customDocId = null, isOfficial = null } = {}) {
  if (!cloudReady || !fbDb || !sdk) return null;
  await ensureCloudAuth();
  if (!currentAuthUser) return null;

  const isOwner = Boolean(route.setterUid && route.setterUid === currentAuthUser.uid);
  const isAdmin = Boolean(currentAuthUser.isAdmin);
  const isUpdate = route.source === 'cloud' && Boolean(route.id) && (isOwner || isAdmin);
  const isAdminEditOther = isUpdate && isAdmin && !isOwner && !route.isOfficial;

  const ref = isUpdate
    ? sdk.doc(fbDb, 'routes', route.id)
    : customDocId
      ? sdk.doc(fbDb, 'routes', customDocId)
      : sdk.doc(sdk.collection(fbDb, 'routes'));

  const setterDisplay = String(
    route.setterName || currentAuthUser.displayName || fallbackDisplayName || 'Climber'
  ).trim().slice(0, 48) || 'Climber';

  const effectivePhoto = (isOfficial === true || route.isOfficial)
    ? ''
    : (currentAuthUser.useGooglePhoto !== false && !currentAuthUser.isAnonymous && currentAuthUser.photoURL)
      ? currentAuthUser.photoURL
      : '';

  const setterColor = (isOfficial === true || route.isOfficial)
    ? ''
    : sanitizeHexColor(route.setterAvatarColor || currentAuthUser.avatarColor);
  const setterIcon = (isOfficial === true || route.isOfficial)
    ? 'summit'
    : String(route.setterAvatarIcon || currentAuthUser.avatarIcon || '').slice(0, 24);

  const now = sdk.serverTimestamp();
  const cleanName = String(route.name || '').trim().slice(0, 60) || 'Untitled';
  const basePayload = {
    name: cleanName,
    grade: String(route.grade || '6級').slice(0, 20),
    gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
    category: route.category === 'gym' ? 'gym' : 'custom',
    tapeColor: sanitizeHexColor(route.tapeColor),
    tapeLabel: String(route.tapeLabel || '').slice(0, 24),
    notes: String(route.notes || '').slice(0, 300),
    betaUrl: sanitizeBetaVideoUrl(route.betaUrl),
    focus: String(route.focus || 'wall_D').slice(0, 24),
    holds: route.holds || {},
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
    return ref.id;
  }

  const createPayload = {
    ...basePayload,
    setterName: setterDisplay,
    setterPhoto: effectivePhoto,
    setterAvatarColor: setterColor,
    setterAvatarIcon: setterIcon,
    setterUid: currentAuthUser.uid,
    topCount: 0,
    zoneCount: 0,
    recommendCount: 0,
    feltGradeSum: 0,
    feltGradeCount: 0,
    firstAscents: [],
    createdAt: now,
  };
  if (isOfficial === true && isAdmin) createPayload.isOfficial = true;

  await sdk.setDoc(ref, createPayload);
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  return ref.id;
}

/** Update up to 15 owned non-official cloud routes' author metadata in one atomic writeBatch */
export async function batchUpdateOwnedRoutesAuthor(routes, { setterName, setterPhoto = '', setterAvatarColor = '', setterAvatarIcon = '' } = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !routes?.length) return;
  const targets = routes.filter((r) => r.source === 'cloud' && !r.isOfficial && r.setterUid === currentAuthUser.uid).slice(0, 15);
  if (!targets.length) return;
  try {
    const batch = sdk.writeBatch(fbDb);
    const now = sdk.serverTimestamp();
    const cleanName = String(setterName || '').trim().slice(0, 48) || 'Climber';
    const cleanColor = sanitizeHexColor(setterAvatarColor);
    const cleanIcon = String(setterAvatarIcon || '').slice(0, 24);
    for (const r of targets) {
      batch.update(sdk.doc(fbDb, 'routes', r.id), {
        setterName: cleanName,
        setterPhoto: String(setterPhoto || '').slice(0, 500),
        setterAvatarColor: cleanColor,
        setterAvatarIcon: cleanIcon,
        updatedAt: now,
      });
    }
    await batch.commit();
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  } catch (err) {
    console.warn('Owned routes author batch skipped:', err.message);
  }
}

/** Atomically delete a cloud route AND paginate remaining sends cleanup so zero orphans remain (FIX-11) */
export async function deleteCloudRoute(routeId) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !routeId) {
    throw new Error('NOT_SIGNED_IN');
  }
  const routeRef = sdk.doc(fbDb, 'routes', routeId);
  const sendsCol = sdk.collection(fbDb, 'routes', routeId, 'sends');

  let firstSnapSize = 0;
  try {
    const sendsSnap = await sdk.getDocs(sdk.query(sendsCol, sdk.limit(50)));
    firstSnapSize = sendsSnap.size;
    const batch = sdk.writeBatch(fbDb);
    sendsSnap.forEach((d) => batch.delete(d.ref));
    batch.delete(routeRef);
    await batch.commit();
  } catch (err) {
    // If sends read/batch fails for any reason on a 0-send climb, fall back to direct route delete (still throws on perm error!)
    await sdk.deleteDoc(routeRef);
  }

  // If popular route had >50 sends and caller is admin, mop up orphaned sends in paginated chunks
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
  return true;
}

/**
 * Post-top 1-tap inline claim for unnamed guests:
 * Inherits exact server-committed `toppedAt` / `zonedAt`, creates `/routes/{routeId}/sends/{uid}`,
 * and claims an open podium slot (if <3) atomically!
 */
export async function claimOpenPodiumAfterNaming(route, {
  name,
  photo = '',
  avatarColor = '',
  avatarIcon = '',
  heightCm = null,
  flash = false,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !route?.id || route.source !== 'cloud' || !name) return null;
  await ensureCloudAuth();
  if (!currentAuthUser) return null;

  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  const ascRef = sdk.doc(fbDb, 'users', currentAuthUser.uid, 'ascents', route.id);
  const sendRef = sdk.doc(fbDb, 'routes', route.id, 'sends', currentAuthUser.uid);

  const cleanName = String(name).trim().slice(0, 48);
  if (!cleanName) return null;
  const cleanPhoto = String(photo || '').slice(0, 500);
  const cleanColor = sanitizeHexColor(avatarColor);
  const cleanIcon = String(avatarIcon || '').slice(0, 24);
  const cleanHeight = sanitizeHeightCm(heightCm ?? currentAuthUser.heightCm);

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

      const sendDoc = {
        uid: currentAuthUser.uid,
        routeId: route.id,
        name: cleanName,
        photo: cleanPhoto,
        avatarColor: cleanColor,
        avatarIcon: cleanIcon,
        status: asc.status,
        flash: isTop ? Boolean(asc.flash ?? flash) : false,
        recommend: isTop ? Boolean(asc.recommend) : false,
        feltGrade: isTop && typeof asc.feltGrade === 'number' ? asc.feltGrade : null,
        videoUrl: isTop ? sanitizeBetaVideoUrl(asc.videoUrl) : '',
        betaTip: isTop ? String(asc.betaTip || '').slice(0, 140) : '',
        heightCm: cleanHeight,
        zonedAt: zonedTs,
        toppedAt: toppedTs,
        at: isTop ? toppedTs : zonedTs,
        updatedAt: now,
      };
      tx.set(sendRef, sendDoc);

      const d = routeSnap.data();
      const fas = Array.isArray(d.firstAscents) ? [...d.firstAscents] : [];
      let claimedRank = 0;
      if (isTop && fas.length < 3 && !fas.some((e) => e.uid === currentAuthUser.uid)) {
        fas.push({
          uid: currentAuthUser.uid,
          name: cleanName,
          photo: cleanPhoto,
          avatarColor: cleanColor,
          avatarIcon: cleanIcon,
          at: asc.toppedAt || sdk.Timestamp.now(),
        });
        claimedRank = fas.length;
        tx.update(routeRef, {
          topCount: Number(d.topCount || 0),
          zoneCount: Number(d.zoneCount || 0),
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
    climberSendsCache.delete(currentAuthUser.uid);
    if (res?.firstAscents) {
      patchCachedCloudRoute(route.id, (r) => ({ ...r, firstAscents: res.firstAscents }));
    }
    return res;
  } catch (err) {
    console.warn('Inline claim transaction skipped:', err.message);
    return null;
  }
}

/** Backfill a climber's public send doc inheriting server-verified `ascents` timestamps */
export async function upsertPublicSendDoc(routeId, {
  status,
  name,
  photo = '',
  avatarColor = '',
  avatarIcon = '',
  heightCm = null,
  flash = false,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !routeId || !name) return false;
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

    await sdk.setDoc(sdk.doc(fbDb, 'routes', routeId, 'sends', currentAuthUser.uid), {
      uid: currentAuthUser.uid,
      routeId,
      name: cleanName,
      photo: String(photo || '').slice(0, 500),
      avatarColor: sanitizeHexColor(avatarColor),
      avatarIcon: String(avatarIcon || '').slice(0, 24),
      status,
      flash: isTop ? Boolean(asc.flash ?? flash) : false,
      recommend: isTop ? Boolean(asc.recommend) : false,
      feltGrade: isTop && typeof asc.feltGrade === 'number' ? asc.feltGrade : null,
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
} = {}) {
  if (!cloudReady || !fbDb || !sdk) return null;
  await ensureCloudAuth();
  if (!currentAuthUser) return null;

  const now = sdk.serverTimestamp();
  const ascRef = sdk.doc(fbDb, 'users', currentAuthUser.uid, 'ascents', route.id);

  const snapshotFields = {
    routeName: String(route.name || '').slice(0, 60),
    routeFocus: String(route.focus || 'wall_D').slice(0, 24),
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
        ? (feltGrade !== undefined ? (typeof feltGrade === 'number' ? Math.max(0, Math.min(15, Math.round(feltGrade))) : null) : (typeof prev?.feltGrade === 'number' ? prev.feltGrade : null))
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
        attempts: Math.max(0, Math.min(999, Number(attempts || 1))),
        gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
        grade: String(route.grade || '6級').slice(0, 20),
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

  const publicName = String(
    (!currentAuthUser.isAnonymous && currentAuthUser.displayName)
      ? currentAuthUser.displayName
      : (climberName || '')
  ).trim().slice(0, 48);

  const effectivePhoto = String(
    photo || ((currentAuthUser.useGooglePhoto !== false && !currentAuthUser.isAnonymous) ? (currentAuthUser.photoURL || '') : '')
  ).slice(0, 500);
  const effColor = sanitizeHexColor(avatarColor || currentAuthUser.avatarColor);
  const effIcon = String(avatarIcon || currentAuthUser.avatarIcon || '').slice(0, 24);
  const effHeight = sanitizeHeightCm(heightCm ?? currentAuthUser.heightCm);

  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  const sendRef = sdk.doc(fbDb, 'routes', route.id, 'sends', currentAuthUser.uid);

  let candidateUid = null;
  const isPodiumUnTop = prevStatus === 'top' && nextStatus !== 'top' &&
    Array.isArray(route.firstAscents) &&
    route.firstAscents.length === 3 &&
    route.firstAscents.some((e) => e.uid === currentAuthUser.uid);

  if (isPodiumUnTop) {
    try {
      const existingPodium = new Set(route.firstAscents.map((e) => e.uid));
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
      const prevFelt = actualPrev === 'top' && typeof prevAsc?.feltGrade === 'number' ? prevAsc.feltGrade : null;

      const nextRec = nextStatus === 'top'
        ? Boolean(recommend !== undefined ? recommend : prevRec)
        : false;
      const nextFelt = nextStatus === 'top'
        ? (feltGrade !== undefined
            ? (typeof feltGrade === 'number' ? Math.max(0, Math.min(15, Math.round(feltGrade))) : null)
            : prevFelt)
        : null;
      const nextVid = nextStatus === 'top'
        ? sanitizeBetaVideoUrl(videoUrl !== undefined ? videoUrl : prevAsc?.videoUrl)
        : '';
      const nextTip = nextStatus === 'top'
        ? String(betaTip !== undefined ? betaTip : (prevAsc?.betaTip || '')).trim().slice(0, 140)
        : '';

      const ascPayload = {
        routeId: route.id,
        status: nextStatus,
        attempts: Math.max(0, Math.min(999, Number(attempts || 1))),
        gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
        grade: String(route.grade || '6級').slice(0, 20),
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
      };
      tx.set(ascRef, ascPayload);

      // Maintain public /routes/{routeId}/sends/{uid} atomically inside the same tx!
      let sendPublished = false;
      if (nextStatus === 'none') {
        if (sendSnap.exists()) tx.delete(sendRef);
      } else if (publicName) {
        sendPublished = true;
        tx.set(sendRef, {
          uid: currentAuthUser.uid,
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
        // Prevent stale 'top' doc if an unnamed guest previously had a send doc and downgraded to zone (FIX-19)
        tx.delete(sendRef);
      }

      if (!routeSnap.exists()) return { ok: true, routeMissing: true };
      const d = routeSnap.data();

      let topCount = Number(d.topCount || 0);
      let zoneCount = Number(d.zoneCount || 0);
      let recommendCount = Number(d.recommendCount || 0);
      let feltGradeSum = Number(d.feltGradeSum || 0);
      let feltGradeCount = Number(d.feltGradeCount || 0);
      let fas = Array.isArray(d.firstAscents) ? [...d.firstAscents] : [];

      const wasTop = actualPrev === 'top';
      const nowTop = nextStatus === 'top';
      const wasZone = actualPrev === 'zone' || actualPrev === 'top';
      const nowZone = nextStatus === 'zone' || nextStatus === 'top';

      // Feedback aggregate deltas (IDEA-8)
      const recDelta = (nextRec ? 1 : 0) - (prevRec ? 1 : 0);
      const feltCountDelta = (nextFelt !== null ? 1 : 0) - (prevFelt !== null ? 1 : 0);
      const feltSumDelta = (nextFelt !== null ? nextFelt : 0) - (prevFelt !== null ? prevFelt : 0);

      recommendCount = Math.max(0, recommendCount + recDelta);
      feltGradeCount = Math.max(0, feltGradeCount + feltCountDelta);
      feltGradeSum = Math.max(0, feltGradeSum + feltSumDelta);

      const statusUnchanged = wasTop === nowTop && wasZone === nowZone;
      const feedbackChanged = recDelta !== 0 || feltCountDelta !== 0 || feltSumDelta !== 0;

      // Fast path: pure Flash or betaTip/videoUrl edit skips /routes/{routeId} write completely!
      if (statusUnchanged && !feedbackChanged) {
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

      let claimedRank = 0;
      if (allowFaClaim && publicName && !wasTop && nowTop && fas.length < 3 && !fas.some((e) => e.uid === currentAuthUser.uid)) {
        fas.push({
          uid: currentAuthUser.uid,
          name: publicName,
          photo: effectivePhoto,
          avatarColor: effColor,
          avatarIcon: effIcon,
          at: sdk.Timestamp.now(),
        });
        claimedRank = fas.length;
      } else if (wasTop && !nowTop) {
        const hadFullPodium = fas.length === 3 && fas.some((e) => e.uid === currentAuthUser.uid);
        fas = fas.filter((e) => e.uid !== currentAuthUser.uid);
        if (hadFullPodium && candSnap && candSnap.exists()) {
          const cd = candSnap.data();
          const cTopTs = cd.toppedAt || cd.at;
          if (cd.status === 'top' && cTopTs && !fas.some((e) => e.uid === cd.uid)) {
            fas.push({
              uid: cd.uid || candSnap.id,
              name: String(cd.name || '').trim().slice(0, 48) || 'Climber',
              photo: String(cd.photo || '').slice(0, 500),
              avatarColor: sanitizeHexColor(cd.avatarColor),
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
        routePatch.firstAscents = fas;
      }
      if (recDelta !== 0) routePatch.recommendCount = recommendCount;
      if (feltCountDelta !== 0 || feltSumDelta !== 0) {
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
    climberSendsCache.delete(currentAuthUser.uid);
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
// BROKEN / SPINNING HOLD REPORTS (IDEA-13 — Climber Create, Admin Read/Resolve)
// ============================================================================
export async function submitHoldReport({
  routeId,
  routeName = '',
  wall = 'wall_D',
  reason = 'spinning',
  note = '',
  reporterName = '',
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !routeId) return false;
  await ensureCloudAuth();
  if (!currentAuthUser) return false;
  const ALLOWED = new Set(['spinning', 'broken', 'missing_tape', 'wrong_holds', 'other']);
  const cleanReason = ALLOWED.has(reason) ? reason : 'other';
  try {
    const ref = sdk.doc(sdk.collection(fbDb, 'reports'));
    await sdk.setDoc(ref, {
      routeId: String(routeId).slice(0, 128),
      routeName: String(routeName || '').slice(0, 60),
      wall: String(wall || 'wall_D').slice(0, 24),
      reason: cleanReason,
      note: String(note || '').trim().slice(0, 240),
      reporterUid: currentAuthUser.uid,
      reporterName: String(reporterName || currentAuthUser.displayName || '').trim().slice(0, 48),
      status: 'open',
      createdAt: sdk.serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('Hold report submission failed:', err.message);
    return false;
  }
}

export async function fetchHoldReports() {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser?.isAdmin) return [];
  try {
    const q = sdk.query(
      sdk.collection(fbDb, 'reports'),
      sdk.orderBy('createdAt', 'desc'),
      sdk.limit(50)
    );
    const snap = await sdk.getDocs(q);
    const out = [];
    snap.forEach((d) => {
      const x = d.data();
      out.push({
        id: d.id,
        routeId: x.routeId || '',
        routeName: x.routeName || '',
        wall: x.wall || 'wall_D',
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
  } catch (err) {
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
      resolvedBy: String(currentAuthUser.email || currentAuthUser.uid).slice(0, 80),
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
