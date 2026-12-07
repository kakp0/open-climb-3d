/**
 * Optional Google Cloud / Firebase Spark Free-Tier Sync Layer (v11).
 *
 * Key upgrades in v11:
 *  - Chronological order-of-completion Leaderboards (`status == 'top'`, `toppedAt ASC`, limit 50)
 *    with lazy unranked `Zones` tab + `getCountFromServer` exact rank for #51+ finishers.
 *  - Dedicated immutable server `toppedAt` / `zonedAt` timestamps on `/users/{uid}/ascents` and
 *    `/routes/{routeId}/sends` (blocking Zone->Top backdating and keeping Flash toggles rank-safe!).
 *  - Two-layer self-healing Podium (`firstAscents[0..2]`): verified `#4` atomic promotion on
 *    podium un-top + strictly-improving `reconcileRouteFirstAscents()` on leaderboard open.
 *  - Post-top 1-tap unnamed-guest claim (`claimOpenPodiumAfterNaming`) inheriting server `toppedAt`.
 *  - Read-time `/profiles/{uid}` badge & nickname hydration (10-min cache, 0 send fanout writes).
 *  - Incremental personal ascent delta sync (`updatedAt > sinceMs`), route metadata snapshots for
 *    archived climbs, pre-switch `mode === 'merged'` cleanup hook, and atomic route+sends batch delete.
 *  - Backend `/admins/{email}` verification + author-preserving Admin edits & official route flags.
 */

import { FIREBASE_CONFIG } from './firebase-config.js?v=10';

const RUNTIME_CFG_KEY = 'open_climb_firebase_cfg_v6';
const ROUTES_CACHE_KEY = 'open_climb_cloud_routes_cache_v11';
const ROUTES_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const PROFILE_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const SDK_VER = '11.6.1';

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let sdk = null;
let currentAuthUser = null;
let cloudReady = false;
let anonAttempted = false;

// In-session caches to stay well inside Spark 50k reads/day
const routeSendsCache = new Map();     // `${routeId}:${status}` -> { at, list }
const publicProfileCache = new Map();  // uid -> { at, profile }
const profileInflight = new Map();     // uid -> Promise
const climberSendsCache = new Map();   // uid -> { at, list }

export function toEpochMs(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (!v) return 0;
  if (typeof v.toMillis === 'function') return v.toMillis();
  if (typeof v.seconds === 'number') return v.seconds * 1000 + Math.floor((v.nanoseconds || 0) / 1e6);
  const parsed = Date.parse(v);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getActiveFirebaseConfig() {
  if (FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId) {
    return FIREBASE_CONFIG;
  }
  try {
    const raw = localStorage.getItem(RUNTIME_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.apiKey && parsed.projectId) return parsed;
    }
  } catch (_) {}
  return null;
}

export function saveRuntimeFirebaseConfig(cfgObj) {
  if (!cfgObj || !cfgObj.apiKey || !cfgObj.projectId) {
    throw new Error('Config must include at least apiKey and projectId.');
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
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
}

function invalidateRouteSendsCache(routeId) {
  routeSendsCache.delete(`${routeId}:top`);
  routeSendsCache.delete(`${routeId}:zone`);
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
    avatarColor: String(stored.avatarColor || ''),
    avatarIcon: String(stored.avatarIcon || ''),
    useGooglePhoto: typeof stored.useGooglePhoto === 'boolean' ? stored.useGooglePhoto : true,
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

/** Read stored custom nickname, badge & admin status; create initial doc only if missing! */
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
    const finalName = (existingName || preferred.displayName || user.displayName || 'Climber').slice(0, 48);
    const avatarColor = String(d.avatarColor || preferred.avatarColor || '');
    const avatarIcon = String(d.avatarIcon || preferred.avatarIcon || '');
    const useGooglePhoto = typeof d.useGooglePhoto === 'boolean'
      ? d.useGooglePhoto
      : (typeof preferred.useGooglePhoto === 'boolean' ? preferred.useGooglePhoto : true);

    if (!snap.exists() || (!existingName && finalName)) {
      const payload = {
        displayName: finalName,
        photoURL: user.photoURL || '',
        updatedAt: sdk.serverTimestamp(),
      };
      if (avatarColor) payload.avatarColor = avatarColor;
      if (avatarIcon) payload.avatarIcon = avatarIcon;
      payload.useGooglePhoto = useGooglePhoto;
      await sdk.setDoc(ref, payload, { merge: true });
    }
    return serializeAuthUser(user, { displayName: finalName, avatarColor, avatarIcon, useGooglePhoto, isAdmin });
  } catch (_) {
    const isAdmin = await checkIsAdmin(user);
    return serializeAuthUser(user, { ...preferred, isAdmin });
  }
}

/** Persist Display Name & Custom Climber Badge to /users/{uid} AND public /profiles/{uid}! */
export async function saveUserProfileToCloud({
  displayName,
  avatarColor = '',
  avatarIcon = '',
  useGooglePhoto = true,
  stats = null,
} = {}) {
  const clean = String(displayName || '').trim().slice(0, 48);
  if (!clean) return false;
  const cleanColor = String(avatarColor || '').slice(0, 16);
  const cleanIcon = String(avatarIcon || '').slice(0, 24);
  const usePhoto = Boolean(useGooglePhoto);

  if (currentAuthUser) {
    currentAuthUser = {
      ...currentAuthUser,
      displayName: clean,
      avatarColor: cleanColor,
      avatarIcon: cleanIcon,
      useGooglePhoto: usePhoto,
    };
  }
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return true;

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
      updatedAt: now,
    };
    const publicPayload = {
      displayName: clean,
      photoURL: effectivePhoto,
      avatarColor: cleanColor,
      avatarIcon: cleanIcon,
      useGooglePhoto: usePhoto,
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
        topCount: publicPayload.topCount || 0,
        zoneCount: publicPayload.zoneCount || 0,
        faCount: publicPayload.faCount || 0,
        bestGradeIdx: typeof publicPayload.bestGradeIdx === 'number' ? publicPayload.bestGradeIdx : -1,
      },
    });
    return true;
  } catch (err) {
    console.warn('Could not save profile to cloud:', err.message);
    return false;
  }
}

export async function saveUserDisplayName(newName, extra = {}) {
  return saveUserProfileToCloud({ displayName: newName, ...extra });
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
    fbDb = s.getFirestore(fbApp);
    cloudReady = true;

    try {
      await s.getRedirectResult(fbAuth);
    } catch (_) {}

    s.onAuthStateChanged(fbAuth, async (user) => {
      if (!user && !anonAttempted) {
        anonAttempted = true;
        try {
          await s.signInAnonymously(fbAuth);
          return;
        } catch (err) {
          console.info('Anonymous auth unavailable, using local device cache:', err.code || err.message);
        }
      }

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
 * or cleanly clean up anonymous sends/routes BEFORE switching into a returning Google account!
 */
export async function linkOrSignInWithGoogle({
  preferredNickname = '',
  avatarColor = '',
  avatarIcon = '',
  useGooglePhoto = true,
  beforeMergedSwitch = null,
} = {}) {
  if (!cloudReady || !fbAuth || !sdk) {
    throw new Error('Cloud sync is not configured.');
  }
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cur = fbAuth.currentUser;
  const prevAnonUid = cur && cur.isAnonymous ? cur.uid : null;
  const pref = { displayName: preferredNickname, avatarColor, avatarIcon, useGooglePhoto };

  if (cur && cur.isAnonymous) {
    try {
      const res = await sdk.linkWithPopup(cur, provider);
      try { await res.user.getIdToken(true); } catch (_) {}
      currentAuthUser = await syncOrReadUserProfile(res.user, pref);
      return { user: currentAuthUser, mode: 'linked', prevAnonUid };
    } catch (err) {
      if (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use') {
        const cred = sdk.GoogleAuthProvider.credentialFromError(err);
        // Run cleanup hook WHILE still authenticated as prevAnonUid so zero double-counts occur!
        if (typeof beforeMergedSwitch === 'function' && prevAnonUid) {
          try { await beforeMergedSwitch(prevAnonUid); } catch (_) {}
        }
        const res = cred
          ? await sdk.signInWithCredential(fbAuth, cred)
          : await sdk.signInWithPopup(fbAuth, provider);
        try { await res.user.getIdToken(true); } catch (_) {}
        currentAuthUser = await syncOrReadUserProfile(res.user, pref);
        return { user: currentAuthUser, mode: 'merged', prevAnonUid };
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
  try {
    await sdk.signInAnonymously(fbAuth);
  } catch (_) {}
}

function hydrateCloudRouteDoc(id, d) {
  return {
    id,
    name: d.name || 'Untitled',
    grade: d.grade || '6級',
    gradeIndex: typeof d.gradeIndex === 'number' ? d.gradeIndex : 2,
    category: d.category === 'gym' ? 'gym' : 'custom',
    tapeColor: d.tapeColor || '',
    tapeLabel: d.tapeLabel || '',
    notes: d.notes || '',
    focus: d.focus || 'wall_D',
    holds: d.holds || {},
    setterUid: d.setterUid || null,
    setterName: d.setterName || 'Climber',
    setterPhoto: d.setterPhoto || '',
    setterAvatarColor: d.setterAvatarColor || '',
    setterAvatarIcon: d.setterAvatarIcon || '',
    isOfficial: Boolean(d.isOfficial),
    topCount: Number(d.topCount || 0),
    zoneCount: Number(d.zoneCount || 0),
    firstAscents: Array.isArray(d.firstAscents)
      ? d.firstAscents.map((f) => ({
          uid: f.uid || '',
          name: f.name || 'Climber',
          photo: f.photo || '',
          avatarColor: f.avatarColor || '',
          avatarIcon: f.avatarIcon || '',
          at: toEpochMs(f.at),
        }))
      : [],
    createdAtMs: toEpochMs(d.createdAt),
    updatedAtMs: toEpochMs(d.updatedAt),
    source: 'cloud',
  };
}

/**
 * Fetch public community routes with a 10-min client TTL cache (protects Spark 50k reads/day!).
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

  const q = sdk.query(
    sdk.collection(fbDb, 'routes'),
    sdk.orderBy('gradeIndex', 'asc'),
    sdk.limit(200)
  );
  const snap = await sdk.getDocs(q);
  const out = [];
  snap.forEach((docSnap) => {
    out.push(hydrateCloudRouteDoc(docSnap.id, docSnap.data()));
  });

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

/**
 * Fetch personal ascents (supports 1-read incremental delta sync via sinceMs!).
 */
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
      zonedAt: toEpochMs(raw.zonedAt) || null,
      toppedAt: toEpochMs(raw.toppedAt) || null,
      updatedAt: toEpochMs(raw.updatedAt) || null,
      routeName: raw.routeName || '',
      routeFocus: raw.routeFocus || '',
      routeSetterName: raw.routeSetterName || '',
      tapeColor: raw.tapeColor || '',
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
    name: x.name || 'Climber',
    photo: x.photo || '',
    avatarColor: x.avatarColor || '',
    avatarIcon: x.avatarIcon || '',
    status,
    flash: status === 'top' && Boolean(x.flash),
    toppedAtMs: toEpochMs(toppedTs),
    zonedAtMs: toEpochMs(zonedTs),
    atMs: status === 'top' ? toEpochMs(toppedTs || x.at) : toEpochMs(zonedTs || x.at),
    _toppedTs: toppedTs || null,
  };
}

/**
 * Fetch chronological route leaderboard:
 *  - status='top': `where('status', '==', 'top'), orderBy('toppedAt', 'asc'), limit(50)` (1st, 2nd, 3rd, 4th...)
 *  - status='zone': lazy-fetched ONLY when user switches to Zones tab (`orderBy('zonedAt', 'asc')`)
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
    // Graceful fallback while newly deployed composite indexes finish building (or for legacy docs without toppedAt)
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
 * When chronological sends reveal an earlier finisher or ghost slot in `route.firstAscents`,
 * silently updates `/routes/{routeId}.firstAscents` to the exact canonical top 3!
 */
export async function reconcileRouteFirstAscents(routeId, topSends, currentFirstAscents = []) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !routeId || !Array.isArray(topSends)) return null;
  const canonical = topSends.slice(0, 3)
    .filter((s) => s && s.uid && s.name && s._toppedTs)
    .map((s) => ({
      uid: s.uid,
      name: String(s.name).slice(0, 48),
      photo: String(s.photo || '').slice(0, 500),
      avatarColor: String(s.avatarColor || '').slice(0, 16),
      avatarIcon: String(s.avatarIcon || '').slice(0, 24),
      at: s._toppedTs,
    }));

  const cur = Array.isArray(currentFirstAscents) ? currentFirstAscents : [];
  const same = cur.length === canonical.length && cur.every((e, i) =>
    e.uid === canonical[i].uid &&
    e.name === canonical[i].name &&
    toEpochMs(e.at) === toEpochMs(canonical[i].at)
  );
  if (same) return null;

  try {
    await sdk.updateDoc(sdk.doc(fbDb, 'routes', routeId), {
      firstAscents: canonical,
      updatedAt: sdk.serverTimestamp(),
    });
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
    return canonical.map((e) => ({ ...e, at: toEpochMs(e.at) }));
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
        return null;
      }
      const d = snap.data();
      const profile = {
        uid,
        displayName: d.displayName || 'Climber',
        photoURL: d.photoURL || '',
        avatarColor: d.avatarColor || '',
        avatarIcon: d.avatarIcon || '',
        useGooglePhoto: typeof d.useGooglePhoto === 'boolean' ? d.useGooglePhoto : true,
        topCount: Number(d.topCount || 0),
        zoneCount: Number(d.zoneCount || 0),
        faCount: Number(d.faCount || 0),
        bestGradeIdx: typeof d.bestGradeIdx === 'number' ? d.bestGradeIdx : -1,
      };
      publicProfileCache.set(uid, { at: Date.now(), profile });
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

/** Read-time hydration for multiple UIDs using the shared 10-min session cache (0 send fanout!) */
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
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return null;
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
  ).slice(0, 48);

  const effectivePhoto = (isOfficial === true || route.isOfficial)
    ? ''
    : (currentAuthUser.useGooglePhoto !== false && !currentAuthUser.isAnonymous && currentAuthUser.photoURL)
      ? currentAuthUser.photoURL
      : '';

  const setterColor = (isOfficial === true || route.isOfficial)
    ? ''
    : String(route.setterAvatarColor || currentAuthUser.avatarColor || '').slice(0, 16);
  const setterIcon = (isOfficial === true || route.isOfficial)
    ? 'summit'
    : String(route.setterAvatarIcon || currentAuthUser.avatarIcon || '').slice(0, 24);

  const now = sdk.serverTimestamp();
  const basePayload = {
    name: String(route.name || 'Untitled').slice(0, 60),
    grade: String(route.grade || '6級').slice(0, 20),
    gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
    category: route.category === 'gym' ? 'gym' : 'custom',
    tapeColor: String(route.tapeColor || '').slice(0, 32),
    tapeLabel: String(route.tapeLabel || '').slice(0, 24),
    notes: String(route.notes || '').slice(0, 300),
    focus: String(route.focus || 'wall_D').slice(0, 24),
    holds: route.holds || {},
    updatedAt: now,
  };

  // Preserve original community author credit when an admin edits someone else's climb!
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
    for (const r of targets) {
      batch.update(sdk.doc(fbDb, 'routes', r.id), {
        setterName: String(setterName || 'Climber').slice(0, 48),
        setterPhoto: String(setterPhoto || '').slice(0, 500),
        setterAvatarColor: String(setterAvatarColor || '').slice(0, 16),
        setterAvatarIcon: String(setterAvatarIcon || '').slice(0, 24),
        updatedAt: now,
      });
    }
    await batch.commit();
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  } catch (err) {
    console.warn('Owned routes author batch skipped:', err.message);
  }
}

/** Atomically delete a cloud route AND its public sends docs (leaving zero orphans!) */
export async function deleteCloudRoute(routeId, { hasSends = true } = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !routeId) return;
  const routeRef = sdk.doc(fbDb, 'routes', routeId);
  if (hasSends) {
    try {
      const sendsSnap = await sdk.getDocs(sdk.query(sdk.collection(fbDb, 'routes', routeId, 'sends'), sdk.limit(50)));
      const batch = sdk.writeBatch(fbDb);
      sendsSnap.forEach((d) => batch.delete(d.ref));
      batch.delete(routeRef);
      await batch.commit();
    } catch (_) {
      await sdk.deleteDoc(routeRef);
    }
  } else {
    await sdk.deleteDoc(routeRef);
  }
  invalidateRouteSendsCache(routeId);
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
}

/**
 * Post-top 1-tap inline claim for unnamed guests:
 * Inherits exact server-committed `toppedAt` / `zonedAt` from `/users/{uid}/ascents/{routeId}`,
 * creates `/routes/{routeId}/sends/{uid}`, and claims an open podium slot (if <3) atomically!
 */
export async function claimOpenPodiumAfterNaming(route, {
  name,
  photo = '',
  avatarColor = '',
  avatarIcon = '',
  flash = false,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !route?.id || route.source !== 'cloud' || !name) return null;
  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  const ascRef = sdk.doc(fbDb, 'users', currentAuthUser.uid, 'ascents', route.id);
  const sendRef = sdk.doc(fbDb, 'routes', route.id, 'sends', currentAuthUser.uid);

  const cleanName = String(name).trim().slice(0, 48);
  const cleanPhoto = String(photo || '').slice(0, 500);
  const cleanColor = String(avatarColor || '').slice(0, 16);
  const cleanIcon = String(avatarIcon || '').slice(0, 24);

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
        uid: currentAuthUser.uid,
        routeId: route.id,
        name: cleanName,
        photo: cleanPhoto,
        avatarColor: cleanColor,
        avatarIcon: cleanIcon,
        status: asc.status,
        flash: isTop ? Boolean(asc.flash ?? flash) : false,
        zonedAt: zonedTs,
        toppedAt: toppedTs,
        at: isTop ? toppedTs : zonedTs,
        updatedAt: now,
      });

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
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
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
  flash = false,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser || !routeId || !name) return false;
  if (status !== 'top' && status !== 'zone') return false;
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
      name: String(name).trim().slice(0, 48),
      photo: String(photo || '').slice(0, 500),
      avatarColor: String(avatarColor || '').slice(0, 16),
      avatarIcon: String(avatarIcon || '').slice(0, 24),
      status,
      flash: isTop ? Boolean(flash) : false,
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
  flash = false,
  allowFaClaim = true,
} = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return null;
  const now = sdk.serverTimestamp();
  const ascRef = sdk.doc(fbDb, 'users', currentAuthUser.uid, 'ascents', route.id);

  const snapshotFields = {
    routeName: String(route.name || '').slice(0, 60),
    routeFocus: String(route.focus || 'wall_D').slice(0, 24),
    routeSetterName: String(route.setterName || '').slice(0, 48),
    tapeColor: String(route.tapeColor || '').slice(0, 32),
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
      await sdk.setDoc(ascRef, {
        routeId: route.id,
        status: nextStatus,
        attempts: Math.max(0, Math.min(999, Number(attempts || 1))),
        gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
        grade: String(route.grade || '6級').slice(0, 20),
        category: route.category === 'gym' ? 'gym' : 'custom',
        flash: nextStatus === 'top' ? Boolean(flash) : false,
        zonedAt,
        toppedAt,
        ...snapshotFields,
        updatedAt: now,
      });
    } catch (_) {}
    return null;
  }

  const publicName = String(
    (!currentAuthUser.isAnonymous && currentAuthUser.displayName)
      ? currentAuthUser.displayName
      : (climberName || '')
  ).trim().slice(0, 48);

  const effectivePhoto = String(
    photo || ((currentAuthUser.useGooglePhoto !== false && !currentAuthUser.isAnonymous) ? (currentAuthUser.photoURL || '') : '')
  ).slice(0, 500);
  const effColor = String(avatarColor || currentAuthUser.avatarColor || '').slice(0, 16);
  const effIcon = String(avatarIcon || currentAuthUser.avatarIcon || '').slice(0, 24);

  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  const sendRef = sdk.doc(fbDb, 'routes', route.id, 'sends', currentAuthUser.uid);

  // Pre-query #4 promotion candidate ONLY when a podium holder on a 3-slot route un-tops!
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

      // Strict server-verified timestamp conservation (matches firestore.rules!)
      const nextZonedAt = (nextStatus === 'zone' || nextStatus === 'top')
        ? ((actualPrev === 'zone' || actualPrev === 'top') && prevAsc?.zonedAt ? prevAsc.zonedAt : now)
        : null;
      const nextToppedAt = nextStatus === 'top'
        ? (actualPrev === 'top' && prevAsc?.toppedAt ? prevAsc.toppedAt : now)
        : null;

      const ascPayload = {
        routeId: route.id,
        status: nextStatus,
        attempts: Math.max(0, Math.min(999, Number(attempts || 1))),
        gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
        grade: String(route.grade || '6級').slice(0, 20),
        category: route.category === 'gym' ? 'gym' : 'custom',
        flash: nextStatus === 'top' ? Boolean(flash) : false,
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
          zonedAt: nextZonedAt,
          toppedAt: nextToppedAt,
          at: nextStatus === 'top' ? nextToppedAt : nextZonedAt,
          updatedAt: now,
        });
      }

      if (!routeSnap.exists()) return null;
      const d = routeSnap.data();

      let topCount = Number(d.topCount || 0);
      let zoneCount = Number(d.zoneCount || 0);
      let fas = Array.isArray(d.firstAscents) ? [...d.firstAscents] : [];

      const wasTop = actualPrev === 'top';
      const nowTop = nextStatus === 'top';
      const wasZone = actualPrev === 'zone' || actualPrev === 'top';
      const nowZone = nextStatus === 'zone' || nextStatus === 'top';

      // Fast path: top -> top (e.g. Flash toggle) skips /routes/{routeId} write completely!
      if (wasTop === nowTop && wasZone === nowZone) {
        return {
          topCount,
          zoneCount,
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
        // Atomically promote verified #4 finisher into slot #3!
        if (hadFullPodium && candSnap && candSnap.exists()) {
          const cd = candSnap.data();
          const cTopTs = cd.toppedAt || cd.at;
          if (cd.status === 'top' && cTopTs && !fas.some((e) => e.uid === cd.uid)) {
            fas.push({
              uid: cd.uid || candSnap.id,
              name: String(cd.name || 'Climber').slice(0, 48),
              photo: String(cd.photo || '').slice(0, 500),
              avatarColor: String(cd.avatarColor || '').slice(0, 16),
              avatarIcon: String(cd.avatarIcon || '').slice(0, 24),
              at: cTopTs,
            });
          }
        }
      }

      tx.update(routeRef, {
        topCount,
        zoneCount,
        firstAscents: fas,
        updatedAt: now,
      });

      return {
        topCount,
        zoneCount,
        firstAscents: fas.map((e) => ({ ...e, at: toEpochMs(e.at) })),
        claimedRank,
        sendPublished,
      };
    });

    invalidateRouteSendsCache(route.id);
    climberSendsCache.delete(currentAuthUser.uid);
    if (!result?.skippedRouteWrite) {
      try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
    }
    return result;
  } catch (err) {
    console.warn('Cloud ascent counter tx skipped:', err.message);
    return null;
  }
}
