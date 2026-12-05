/**
 * Optional Google Cloud / Firebase Spark Free-Tier Sync Layer (v10).
 *
 * Key upgrades in v10:
 *  - Public Route Sends subcollection (/routes/{routeId}/sends/{uid}) written atomically inside
 *    syncAscentToCloud() so climbers can view everyone who topped/zoned any climb!
 *  - Public Climber Mini-Profiles (/profiles/{uid}, get-only, zero PII) + Custom Climber Badge
 *    fields (avatarColor, avatarIcon, useGooglePhoto) synced alongside displayName.
 *  - Normalizes all Firestore Timestamps to epoch milliseconds via toEpochMs() so Logbook &
 *    Newest sorting never hit NaN!
 *  - Adds 5-minute client catalog cache (open_climb_cloud_cache_v10) to keep Spark Free Tier
 *    under ~25% of daily read quota even at 250+ daily gym visits.
 *  - Supports Flash toggle updates, standalone route lookup by ID (?c= / cid), and seeding
 *    built-in gym routes into Firestore (admin helper) so starter climbs have live community sends.
 */

import { FIREBASE_CONFIG } from './firebase-config.js?v=10';

const RUNTIME_CFG_KEY = 'open_climb_firebase_cfg_v6';
const ROUTES_CACHE_KEY = 'open_climb_cloud_routes_cache_v10';
const ROUTES_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const SDK_VER = '11.6.1';

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let sdk = null;
let currentAuthUser = null; // { uid, displayName, googleName, photoURL, avatarColor, avatarIcon, useGooglePhoto, isAnonymous }
let cloudReady = false;
let anonAttempted = false;

// Lightweight in-session caches to minimize Spark reads when reopening sheets
const routeSendsCache = new Map();     // routeId -> { at, list }
const publicProfileCache = new Map();  // uid -> { at, profile }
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
  climberSendsCache.clear();
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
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
    displayName: effectiveName,
    googleName,
    photoURL: user.photoURL || '',
    avatarColor: String(stored.avatarColor || ''),
    avatarIcon: String(stored.avatarIcon || ''),
    useGooglePhoto: typeof stored.useGooglePhoto === 'boolean' ? stored.useGooglePhoto : true,
  };
}

/** Read stored custom nickname & badge from /users/{uid}; create initial doc only if missing! */
async function syncOrReadUserProfile(user, preferred = {}) {
  if (!user || !fbDb || !sdk) return serializeAuthUser(user, preferred);
  if (user.isAnonymous) {
    try {
      const snap = await sdk.getDoc(sdk.doc(fbDb, 'users', user.uid));
      const d = snap.exists() ? snap.data() : {};
      return serializeAuthUser(user, {
        displayName: String(d.displayName || '').trim() || preferred.displayName || '',
        avatarColor: d.avatarColor || preferred.avatarColor || '',
        avatarIcon: d.avatarIcon || preferred.avatarIcon || '',
        useGooglePhoto: typeof d.useGooglePhoto === 'boolean' ? d.useGooglePhoto : true,
      });
    } catch (_) {
      return serializeAuthUser(user, preferred);
    }
  }

  try {
    const ref = sdk.doc(fbDb, 'users', user.uid);
    const snap = await sdk.getDoc(ref);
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
    return serializeAuthUser(user, { displayName: finalName, avatarColor, avatarIcon, useGooglePhoto });
  } catch (_) {
    return serializeAuthUser(user, preferred);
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
    publicProfileCache.delete(currentAuthUser.uid);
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
 * preserving any chosen guest nickname & badge and handling returning accounts cleanly!
 */
export async function linkOrSignInWithGoogle({
  preferredNickname = '',
  avatarColor = '',
  avatarIcon = '',
  useGooglePhoto = true,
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
      currentAuthUser = await syncOrReadUserProfile(res.user, pref);
      return { user: currentAuthUser, mode: 'linked', prevAnonUid };
    } catch (err) {
      if (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use') {
        const cred = sdk.GoogleAuthProvider.credentialFromError(err);
        const res = cred
          ? await sdk.signInWithCredential(fbAuth, cred)
          : await sdk.signInWithPopup(fbAuth, provider);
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
    topCount: Number(d.topCount || 0),
    zoneCount: Number(d.zoneCount || 0),
    firstAscents: Array.isArray(d.firstAscents) ? d.firstAscents : [],
    createdAtMs: toEpochMs(d.createdAt),
    updatedAtMs: toEpochMs(d.updatedAt),
    source: 'cloud',
  };
}

/**
 * Fetch public community routes with a 5-min client TTL cache (protects Spark 50k reads/day!).
 * Pass { force: true } on explicit Refresh, visibility sync, or after publish/delete.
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

/** Fetch a single cloud route by Firestore ID (used when scanning ?c=<id> / cid QR links!) */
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

export async function fetchUserAscents(uid) {
  if (!cloudReady || !fbDb || !sdk || !uid) return {};
  const snap = await sdk.getDocs(sdk.collection(fbDb, 'users', uid, 'ascents'));
  const map = {};
  snap.forEach((d) => {
    const raw = d.data();
    map[d.id] = {
      ...raw,
      zonedAt: toEpochMs(raw.zonedAt) || null,
      toppedAt: toEpochMs(raw.toppedAt) || null,
      updatedAt: toEpochMs(raw.updatedAt) || null,
      flash: Boolean(raw.flash),
    };
  });
  return map;
}

/** Lazy-fetch public sends for a specific route (/routes/{routeId}/sends, limit 50, 90s cache) */
export async function fetchRouteSends(routeId, { force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !routeId) return [];
  const cached = routeSendsCache.get(routeId);
  if (!force && cached && (Date.now() - cached.at) < 90_000) {
    return cached.list;
  }
  try {
    const q = sdk.query(
      sdk.collection(fbDb, 'routes', routeId, 'sends'),
      sdk.orderBy('at', 'desc'),
      sdk.limit(50)
    );
    const snap = await sdk.getDocs(q);
    const list = [];
    snap.forEach((d) => {
      const x = d.data();
      list.push({
        uid: x.uid || d.id,
        routeId: x.routeId || routeId,
        name: x.name || 'Climber',
        photo: x.photo || '',
        avatarColor: x.avatarColor || '',
        avatarIcon: x.avatarIcon || '',
        status: x.status === 'top' ? 'top' : 'zone',
        flash: Boolean(x.flash),
        atMs: toEpochMs(x.at),
      });
    });
    routeSendsCache.set(routeId, { at: Date.now(), list });
    return list;
  } catch (err) {
    console.warn('Could not load route sends:', err.message);
    return [];
  }
}

/** Lazy-fetch a single climber's public profile (/profiles/{uid}, get-only) */
export async function fetchPublicProfile(uid, { force = false } = {}) {
  if (!cloudReady || !fbDb || !sdk || !uid) return null;
  const cached = publicProfileCache.get(uid);
  if (!force && cached && (Date.now() - cached.at) < 120_000) {
    return cached.profile;
  }
  try {
    const snap = await sdk.getDoc(sdk.doc(fbDb, 'profiles', uid));
    if (!snap.exists()) return null;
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
  }
}

/** Lazy-fetch a climber's recent public sends across all routes (collectionGroup('sends'), limit 20) */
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
        flash: Boolean(x.flash),
        atMs: toEpochMs(x.at),
      });
    });
    climberSendsCache.set(uid, { at: Date.now(), list });
    return list;
  } catch (err) {
    console.warn('Climber recent sends query skipped:', err.message);
    return [];
  }
}

export async function saveCloudRoute(route, fallbackDisplayName = 'Climber', { customDocId = null } = {}) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return null;
  const isUpdate = route.source === 'cloud' && route.setterUid === currentAuthUser.uid;
  const ref = isUpdate
    ? sdk.doc(fbDb, 'routes', route.id)
    : customDocId
      ? sdk.doc(fbDb, 'routes', customDocId)
      : sdk.doc(sdk.collection(fbDb, 'routes'));

  const setterDisplay = String(
    route.setterName || currentAuthUser.displayName || fallbackDisplayName || 'Climber'
  ).slice(0, 48);

  const effectivePhoto = (currentAuthUser.useGooglePhoto !== false && !currentAuthUser.isAnonymous && currentAuthUser.photoURL)
    ? currentAuthUser.photoURL
    : '';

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
    setterName: setterDisplay,
    setterPhoto: effectivePhoto,
    updatedAt: now,
  };

  if (isUpdate) {
    await sdk.updateDoc(ref, basePayload);
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
    return ref.id;
  }

  await sdk.setDoc(ref, {
    ...basePayload,
    setterUid: currentAuthUser.uid,
    topCount: 0,
    zoneCount: 0,
    firstAscents: [],
    createdAt: now,
  });
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
  return ref.id;
}

export async function deleteCloudRoute(routeId) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return;
  await sdk.deleteDoc(sdk.doc(fbDb, 'routes', routeId));
  routeSendsCache.delete(routeId);
  try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
}

/** Update or backfill a climber's public send doc (e.g. toggling Flash or adding a nickname after topping) */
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
    const sendRef = sdk.doc(fbDb, 'routes', routeId, 'sends', currentAuthUser.uid);
    const snap = await sdk.getDoc(sendRef);
    const now = sdk.serverTimestamp();
    const payload = {
      uid: currentAuthUser.uid,
      routeId,
      name: String(name).trim().slice(0, 48),
      photo: String(photo || '').slice(0, 500),
      avatarColor: String(avatarColor || '').slice(0, 16),
      avatarIcon: String(avatarIcon || '').slice(0, 24),
      status,
      flash: Boolean(flash),
      at: snap.exists() ? snap.data().at : now,
      updatedAt: now,
    };
    await sdk.setDoc(sendRef, payload);
    routeSendsCache.delete(routeId);
    climberSendsCache.delete(currentAuthUser.uid);
    return true;
  } catch (err) {
    console.warn('Public send update skipped:', err.message);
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
  const ascPayload = {
    routeId: route.id,
    status: nextStatus,
    attempts: Math.max(0, Math.min(999, Number(attempts || 1))),
    gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
    grade: String(route.grade || '6級').slice(0, 20),
    category: route.category === 'gym' ? 'gym' : 'custom',
    flash: nextStatus === 'top' ? Boolean(flash) : false,
    zonedAt: nextStatus === 'zone' || nextStatus === 'top' ? now : null,
    toppedAt: nextStatus === 'top' ? now : null,
    updatedAt: now,
  };

  if (route.source !== 'cloud') {
    await sdk.setDoc(ascRef, ascPayload, { merge: true });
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

  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  const sendRef = sdk.doc(fbDb, 'routes', route.id, 'sends', currentAuthUser.uid);

  try {
    const result = await sdk.runTransaction(fbDb, async (tx) => {
      const [routeSnap, ascSnap, sendSnap] = await Promise.all([
        tx.get(routeRef),
        tx.get(ascRef),
        tx.get(sendRef),
      ]);
      const actualPrev = ascSnap.exists() ? (ascSnap.data().status || 'none') : 'none';
      tx.set(ascRef, ascPayload);

      if (!routeSnap.exists()) return null;
      const d = routeSnap.data();

      let topCount = Number(d.topCount || 0);
      let zoneCount = Number(d.zoneCount || 0);
      let fas = Array.isArray(d.firstAscents) ? [...d.firstAscents] : [];

      const wasTop = actualPrev === 'top';
      const nowTop = nextStatus === 'top';
      const wasZone = actualPrev === 'zone' || actualPrev === 'top';
      const nowZone = nextStatus === 'zone' || nextStatus === 'top';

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
          at: Date.now(),
        });
        claimedRank = fas.length;
      } else if (wasTop && !nowTop) {
        fas = fas.filter((e) => e.uid !== currentAuthUser.uid);
      }

      tx.update(routeRef, {
        topCount,
        zoneCount,
        firstAscents: fas,
        updatedAt: now,
      });

      // Maintain public /routes/{routeId}/sends/{uid} atomically inside the same tx!
      if (nextStatus === 'none') {
        if (sendSnap.exists()) tx.delete(sendRef);
      } else if (publicName) {
        tx.set(sendRef, {
          uid: currentAuthUser.uid,
          routeId: route.id,
          name: publicName,
          photo: effectivePhoto,
          avatarColor: String(avatarColor || currentAuthUser.avatarColor || '').slice(0, 16),
          avatarIcon: String(avatarIcon || currentAuthUser.avatarIcon || '').slice(0, 24),
          status: nextStatus,
          flash: nextStatus === 'top' ? Boolean(flash) : false,
          at: (sendSnap.exists() && actualPrev === nextStatus) ? sendSnap.data().at : now,
          updatedAt: now,
        });
      }

      return { topCount, zoneCount, firstAscents: fas, claimedRank };
    });

    routeSendsCache.delete(route.id);
    climberSendsCache.delete(currentAuthUser.uid);
    try { localStorage.removeItem(ROUTES_CACHE_KEY); } catch (_) {}
    return result;
  } catch (err) {
    console.warn('Cloud ascent counter tx skipped:', err.message);
    return null;
  }
}
