/**
 * Optional Google Cloud / Firebase Spark Free-Tier Sync Layer.
 *
 * Design principles:
 *  - 100% OPTIONAL: Guests use the entire app offline via localStorage with zero login walls.
 *  - ZERO BILLING RISK: Uses Firebase Auth (Google Sign-In, 50K free MAU) + Cloud Firestore
 *    Standard Edition on Spark (50K reads/day, 20K writes/day, 1 GiB free — no credit card).
 *  - QUOTA FRUGAL: Single batch route read on boot (not noisy persistent listeners for casual
 *    QR scanners), atomic transactions for Top/Zone & First Ascent (top-3 podium) credit.
 *  - GRACEFUL FALLBACK: Dynamically loads Firebase v11 Modular SDK from Google's gstatic CDN
 *    only when a valid Firebase config is present (in firebase-config.js or localStorage override).
 */

import { FIREBASE_CONFIG } from './firebase-config.js';

const RUNTIME_CFG_KEY = 'open_climb_firebase_cfg_v6';
const SDK_VER = '11.6.1';

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let sdk = null;
let currentUser = null;
let cloudReady = false;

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
    appId: String(cfgObj.appId || '').trim(),
  };
  localStorage.setItem(RUNTIME_CFG_KEY, JSON.stringify(clean));
  return clean;
}

export function clearRuntimeFirebaseConfig() {
  localStorage.removeItem(RUNTIME_CFG_KEY);
}

export function isCloudConfigured() {
  return Boolean(getActiveFirebaseConfig());
}

export function isCloudReady() {
  return cloudReady;
}

export function getSignedInUser() {
  return currentUser;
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

    // Handle redirect return cleanly on strict mobile browsers
    try {
      await s.getRedirectResult(fbAuth);
    } catch (_) {}

    s.onAuthStateChanged(fbAuth, async (user) => {
      currentUser = user
        ? {
            uid: user.uid,
            displayName: (user.displayName || 'Climber').slice(0, 48),
            photoURL: user.photoURL || '',
          }
        : null;
      if (currentUser) {
        // Keep minimal public-safe user doc in sync (never write email)
        try {
          await s.setDoc(
            s.doc(fbDb, 'users', currentUser.uid),
            {
              displayName: currentUser.displayName,
              photoURL: currentUser.photoURL,
              updatedAt: s.serverTimestamp(),
            },
            { merge: true }
          );
        } catch (_) {}
      }
      onAuthChange?.(currentUser);
    });

    return { configured: true, connected: true, projectId: cfg.projectId };
  } catch (err) {
    console.warn('Firebase init skipped/failed (continuing in local guest mode):', err);
    cloudReady = false;
    onAuthChange?.(null);
    return { configured: true, connected: false, error: err.message };
  }
}

export async function signInWithGoogle() {
  if (!cloudReady || !fbAuth || !sdk) {
    throw new Error('Google Cloud sync is not configured yet.');
  }
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const res = await sdk.signInWithPopup(fbAuth, provider);
    return res.user;
  } catch (err) {
    if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
      await sdk.signInWithRedirect(fbAuth, provider);
      return null;
    }
    throw err;
  }
}

export async function signOutGoogle() {
  if (!cloudReady || !fbAuth || !sdk) return;
  await sdk.signOut(fbAuth);
}

/** Fetch public routes once (frugal on Spark 50K/day read quota). */
export async function fetchCloudRoutes() {
  if (!cloudReady || !fbDb || !sdk) return [];
  const q = sdk.query(
    sdk.collection(fbDb, 'routes'),
    sdk.orderBy('gradeIndex', 'asc'),
    sdk.limit(200)
  );
  const snap = await sdk.getDocs(q);
  const out = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    out.push({
      id: docSnap.id,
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
      source: 'cloud',
    });
  });
  return out;
}

/** Fetch signed-in user's personal Zone/Top ascent logbook. */
export async function fetchUserAscents(uid) {
  if (!cloudReady || !fbDb || !sdk || !uid) return {};
  const snap = await sdk.getDocs(sdk.collection(fbDb, 'users', uid, 'ascents'));
  const map = {};
  snap.forEach((d) => {
    map[d.id] = d.data();
  });
  return map;
}

/** Create or update a route document owned by the signed-in user. */
export async function saveCloudRoute(route) {
  if (!cloudReady || !fbDb || !sdk || !currentUser) return null;
  const isUpdate = route.source === 'cloud' && route.setterUid === currentUser.uid;
  const ref = isUpdate
    ? sdk.doc(fbDb, 'routes', route.id)
    : sdk.doc(sdk.collection(fbDb, 'routes'));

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
    setterName: currentUser.displayName,
    setterPhoto: currentUser.photoURL,
    updatedAt: now,
  };

  if (isUpdate) {
    await sdk.updateDoc(ref, basePayload);
    return ref.id;
  }

  await sdk.setDoc(ref, {
    ...basePayload,
    setterUid: currentUser.uid,
    topCount: 0,
    zoneCount: 0,
    firstAscents: [],
    createdAt: now,
  });
  return ref.id;
}

export async function deleteCloudRoute(routeId) {
  if (!cloudReady || !fbDb || !sdk || !currentUser) return;
  await sdk.deleteDoc(sdk.doc(fbDb, 'routes', routeId));
}

/**
 * Record personal Zone / Top status + atomically claim First Ascent podium (top 3)
 * and update community counts on cloud routes inside ONE single Firestore transaction!
 */
export async function syncAscentToCloud(route, prevStatus, nextStatus, attempts = 1) {
  if (!cloudReady || !fbDb || !sdk || !currentUser) return null;
  const now = sdk.serverTimestamp();
  const ascRef = sdk.doc(fbDb, 'users', currentUser.uid, 'ascents', route.id);
  const ascPayload = {
    routeId: route.id,
    status: nextStatus, // 'none' | 'zone' | 'top'
    attempts: Math.max(0, Math.min(999, Number(attempts || 1))),
    gradeIndex: Math.max(0, Math.min(15, Number(route.gradeIndex || 0))),
    grade: String(route.grade || '6級').slice(0, 20),
    category: route.category === 'gym' ? 'gym' : 'custom',
    zonedAt: nextStatus === 'zone' || nextStatus === 'top' ? now : null,
    toppedAt: nextStatus === 'top' ? now : null,
    updatedAt: now,
  };

  // Built-in / local routes only update the user's private ascent logbook
  if (route.source !== 'cloud') {
    await sdk.setDoc(ascRef, ascPayload, { merge: true });
    return null;
  }

  // Cloud routes execute ascent log + counter + First Ascent claim in ONE atomic transaction
  const routeRef = sdk.doc(fbDb, 'routes', route.id);
  try {
    return await sdk.runTransaction(fbDb, async (tx) => {
      const [routeSnap, ascSnap] = await Promise.all([tx.get(routeRef), tx.get(ascRef)]);
      const actualPrev = ascSnap.exists() ? (ascSnap.data().status || 'none') : 'none';
      tx.set(ascRef, ascPayload);

      if (!routeSnap.exists()) return null;
      const d = routeSnap.data();

      let topCount = Number(d.topCount || 0);
      let zoneCount = Number(d.zoneCount || 0);
      const fas = Array.isArray(d.firstAscents) ? [...d.firstAscents] : [];

      const wasTop = actualPrev === 'top';
      const nowTop = nextStatus === 'top';
      const wasZone = actualPrev === 'zone' || actualPrev === 'top';
      const nowZone = nextStatus === 'zone' || nextStatus === 'top';

      if (!wasTop && nowTop) topCount += 1;
      else if (wasTop && !nowTop) topCount = Math.max(0, topCount - 1);

      if (!wasZone && nowZone) zoneCount += 1;
      else if (wasZone && !nowZone) zoneCount = Math.max(0, zoneCount - 1);

      let claimedRank = 0;
      if (!wasTop && nowTop && fas.length < 3 && !fas.some((e) => e.uid === currentUser.uid)) {
        fas.push({
          uid: currentUser.uid,
          name: currentUser.displayName,
          photo: currentUser.photoURL,
          at: Date.now(),
        });
        claimedRank = fas.length;
      }

      tx.update(routeRef, {
        topCount,
        zoneCount,
        firstAscents: fas,
        updatedAt: now,
      });

      return { topCount, zoneCount, firstAscents: fas, claimedRank };
    });
  } catch (err) {
    console.warn('Cloud ascent counter tx skipped:', err.message);
    return null;
  }
}
