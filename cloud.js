/**
 * Optional Google Cloud / Firebase Spark Free-Tier Sync Layer (v7.1).
 *
 * Design principles:
 *  - 100% OPTIONAL: Guests browse & climb immediately with zero login walls.
 *  - ANONYMOUS GUEST UPGRADE: Silently establishes a Firebase Anonymous Auth session when enabled,
 *    then upgrades that exact UID in-place via linkWithPopup() when the climber links Google
 *    (with automatic credential-already-in-use merge fallback for returning Google accounts).
 *  - QUOTA FRUGAL: Single batch route read on boot, atomic transactions for Top/Zone & FA podium.
 */

import { FIREBASE_CONFIG } from './firebase-config.js?v=9';

const RUNTIME_CFG_KEY = 'open_climb_firebase_cfg_v6';
const SDK_VER = '11.6.1';

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let sdk = null;
let currentAuthUser = null; // { uid, displayName, photoURL, isAnonymous }
let cloudReady = false;
let anonAttempted = false;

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

export async function clearRuntimeFirebaseConfig() {
  try {
    if (fbAuth && sdk && currentAuthUser) {
      await sdk.signOut(fbAuth);
    }
  } catch (_) {}
  localStorage.removeItem(RUNTIME_CFG_KEY);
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

function serializeAuthUser(user) {
  if (!user) return null;
  return {
    uid: user.uid,
    isAnonymous: Boolean(user.isAnonymous),
    displayName: (user.displayName || '').slice(0, 48),
    photoURL: user.photoURL || '',
  };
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

    // Complete redirect-based Google sign-in / linking if returning from strict mobile browsers
    try {
      await s.getRedirectResult(fbAuth);
    } catch (_) {}

    s.onAuthStateChanged(fbAuth, async (user) => {
      // Silently create an Anonymous guest session on first visit (zero popup, zero login wall!)
      if (!user && !anonAttempted) {
        anonAttempted = true;
        try {
          await s.signInAnonymously(fbAuth);
          return; // onAuthStateChanged will fire immediately with the anonymous user
        } catch (err) {
          // Anonymous auth disabled or offline — continue seamlessly in local guest mode
          console.info('Anonymous auth unavailable, continuing with local guest cache:', err.code || err.message);
        }
      }

      currentAuthUser = serializeAuthUser(user);

      // Sync minimal public-safe user doc for permanent Google users (skip write for idle anon visitors!)
      if (currentAuthUser && !currentAuthUser.isAnonymous) {
        try {
          await s.setDoc(
            s.doc(fbDb, 'users', currentAuthUser.uid),
            {
              displayName: currentAuthUser.displayName || 'Climber',
              photoURL: currentAuthUser.photoURL,
              updatedAt: s.serverTimestamp(),
            },
            { merge: true }
          );
        } catch (_) {}
      }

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
 * Link an anonymous guest session to Google in-place (preserving exact UID, climbs & sends!),
 * OR cleanly sign into / merge with an existing Google account if already registered.
 */
export async function linkOrSignInWithGoogle() {
  if (!cloudReady || !fbAuth || !sdk) {
    throw new Error('Cloud sync is not configured.');
  }
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const cur = fbAuth.currentUser;

  // Case 1: Upgrade active Anonymous Guest UID in-place via linkWithPopup!
  if (cur && cur.isAnonymous) {
    try {
      const res = await sdk.linkWithPopup(cur, provider);
      currentAuthUser = serializeAuthUser(res.user);
      if (currentAuthUser && !currentAuthUser.isAnonymous) {
        try {
          await sdk.setDoc(
            sdk.doc(fbDb, 'users', currentAuthUser.uid),
            {
              displayName: currentAuthUser.displayName || 'Climber',
              photoURL: currentAuthUser.photoURL,
              updatedAt: sdk.serverTimestamp(),
            },
            { merge: true }
          );
        } catch (_) {}
      }
      return { user: currentAuthUser, mode: 'linked' };
    } catch (err) {
      // Returning climber whose Google account already exists -> sign in & merge guest progress!
      if (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use') {
        const cred = sdk.GoogleAuthProvider.credentialFromError(err);
        if (cred) {
          const res = await sdk.signInWithCredential(fbAuth, cred);
          currentAuthUser = serializeAuthUser(res.user);
          return { user: currentAuthUser, mode: 'merged' };
        }
        const res = await sdk.signInWithPopup(fbAuth, provider);
        currentAuthUser = serializeAuthUser(res.user);
        return { user: currentAuthUser, mode: 'merged' };
      }
      if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
        await sdk.linkWithRedirect(cur, provider);
        return { user: null, mode: 'redirect' };
      }
      throw err;
    }
  }

  // Case 2: Standard Google Sign-In
  try {
    const res = await sdk.signInWithPopup(fbAuth, provider);
    currentAuthUser = serializeAuthUser(res.user);
    return { user: currentAuthUser, mode: 'signed-in' };
  } catch (err) {
    if (err.code === 'auth/popup-blocked' || err.code === 'auth/cancelled-popup-request') {
      await sdk.signInWithRedirect(fbAuth, provider);
      return { user: null, mode: 'redirect' };
    }
    throw err;
  }
}

export async function signOutGoogle() {
  if (!cloudReady || !fbAuth || !sdk) return;
  await sdk.signOut(fbAuth);
  // Start a fresh anonymous guest session cleanly after signing out
  try {
    await sdk.signInAnonymously(fbAuth);
  } catch (_) {}
}

/** Fetch public routes once (frugal on daily read quota). */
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

/** Fetch signed-in (Google or Anonymous) user's personal Zone/Top ascent logbook. */
export async function fetchUserAscents(uid) {
  if (!cloudReady || !fbDb || !sdk || !uid) return {};
  const snap = await sdk.getDocs(sdk.collection(fbDb, 'users', uid, 'ascents'));
  const map = {};
  snap.forEach((d) => {
    map[d.id] = d.data();
  });
  return map;
}

/** Create or update a route document owned by the active Firebase user (Google or Anonymous). */
export async function saveCloudRoute(route, fallbackDisplayName = 'Climber') {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return null;
  const isUpdate = route.source === 'cloud' && route.setterUid === currentAuthUser.uid;
  const ref = isUpdate
    ? sdk.doc(fbDb, 'routes', route.id)
    : sdk.doc(sdk.collection(fbDb, 'routes'));

  const setterDisplay = (!currentAuthUser.isAnonymous && currentAuthUser.displayName)
    ? currentAuthUser.displayName
    : String(route.setterName || fallbackDisplayName || 'Climber').slice(0, 48);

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
    setterPhoto: currentAuthUser.photoURL || '',
    updatedAt: now,
  };

  if (isUpdate) {
    await sdk.updateDoc(ref, basePayload);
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
  return ref.id;
}

export async function deleteCloudRoute(routeId) {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return;
  await sdk.deleteDoc(sdk.doc(fbDb, 'routes', routeId));
}

/**
 * Record personal Zone / Top status + atomically claim or revoke First Ascent podium (top 3)
 * and update community counts on cloud routes inside ONE single Firestore transaction.
 */
export async function syncAscentToCloud(route, prevStatus, nextStatus, { attempts = 1, climberName = '', allowFaClaim = true } = {}) {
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
    zonedAt: nextStatus === 'zone' || nextStatus === 'top' ? now : null,
    toppedAt: nextStatus === 'top' ? now : null,
    updatedAt: now,
  };

  if (route.source !== 'cloud') {
    await sdk.setDoc(ascRef, ascPayload, { merge: true });
    return null;
  }

  const faName = (!currentAuthUser.isAnonymous && currentAuthUser.displayName)
    ? currentAuthUser.displayName
    : String(climberName || '').trim().slice(0, 48);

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
      if (allowFaClaim && faName && !wasTop && nowTop && fas.length < 3 && !fas.some((e) => e.uid === currentAuthUser.uid)) {
        fas.push({
          uid: currentAuthUser.uid,
          name: faName,
          photo: currentAuthUser.photoURL || '',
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

      return { topCount, zoneCount, firstAscents: fas, claimedRank };
    });
  } catch (err) {
    console.warn('Cloud ascent counter tx skipped:', err.message);
    return null;
  }
}
