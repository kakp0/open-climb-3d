/**
 * Optional Google Cloud / Firebase Spark Free-Tier Sync Layer (v8).
 *
 * Key upgrades in v8:
 *  - Preserves custom climbing nicknames stored in /users/{uid}.displayName (never blindly
 *    overwriting them with the raw Google account name on reload!).
 *  - Exposes saveUserDisplayName() so BOTH Guests and Google-linked climbers can edit their
 *    nickname and propagate it cleanly to their profile & owned cloud routes.
 *  - Handles returning Google sign-in (auth/credential-already-in-use) by preserving anonymous
 *    guest routes before switching credentials so climbers never lose ownership.
 */

import { FIREBASE_CONFIG } from './firebase-config.js?v=10';

const RUNTIME_CFG_KEY = 'open_climb_firebase_cfg_v6';
const SDK_VER = '11.6.1';

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let sdk = null;
let currentAuthUser = null; // { uid, displayName, googleName, photoURL, isAnonymous }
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

function serializeAuthUser(user, storedDisplayName = '') {
  if (!user) return null;
  const googleName = (user.displayName || '').slice(0, 48);
  const effectiveName = (storedDisplayName || googleName || '').slice(0, 48);
  return {
    uid: user.uid,
    isAnonymous: Boolean(user.isAnonymous),
    displayName: effectiveName,
    googleName,
    photoURL: user.photoURL || '',
  };
}

/** Read stored custom nickname from /users/{uid}; create initial doc only if missing! */
async function syncOrReadUserProfile(user, preferredNickname = '') {
  if (!user || !fbDb || !sdk) return serializeAuthUser(user, preferredNickname);
  if (user.isAnonymous) {
    // Don't burn Firestore writes on idle anonymous visitors; read stored name only if present
    try {
      const snap = await sdk.getDoc(sdk.doc(fbDb, 'users', user.uid));
      const stored = snap.exists() ? String(snap.data().displayName || '').trim() : '';
      return serializeAuthUser(user, stored || preferredNickname);
    } catch (_) {
      return serializeAuthUser(user, preferredNickname);
    }
  }

  try {
    const ref = sdk.doc(fbDb, 'users', user.uid);
    const snap = await sdk.getDoc(ref);
    const existingName = snap.exists() ? String(snap.data().displayName || '').trim() : '';
    const finalName = (existingName || preferredNickname || user.displayName || 'Climber').slice(0, 48);
    if (!snap.exists() || (!existingName && finalName)) {
      await sdk.setDoc(
        ref,
        {
          displayName: finalName,
          photoURL: user.photoURL || '',
          updatedAt: sdk.serverTimestamp(),
        },
        { merge: true }
      );
    }
    return serializeAuthUser(user, finalName);
  } catch (_) {
    return serializeAuthUser(user, preferredNickname);
  }
}

/** Persist an explicit Display Name / Climbing Nickname for BOTH Guests and Google users! */
export async function saveUserDisplayName(newName) {
  const clean = String(newName || '').trim().slice(0, 48);
  if (!clean) return false;
  if (currentAuthUser) {
    currentAuthUser = { ...currentAuthUser, displayName: clean };
  }
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return true;
  try {
    await sdk.setDoc(
      sdk.doc(fbDb, 'users', currentAuthUser.uid),
      {
        displayName: clean,
        photoURL: currentAuthUser.photoURL || '',
        updatedAt: sdk.serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn('Could not save profile nickname to cloud:', err.message);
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
 * preserving any chosen guest nickname and handling returning Google accounts cleanly!
 */
export async function linkOrSignInWithGoogle({ preferredNickname = '' } = {}) {
  if (!cloudReady || !fbAuth || !sdk) {
    throw new Error('Cloud sync is not configured.');
  }
  const provider = new sdk.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cur = fbAuth.currentUser;
  const prevAnonUid = cur && cur.isAnonymous ? cur.uid : null;

  if (cur && cur.isAnonymous) {
    try {
      const res = await sdk.linkWithPopup(cur, provider);
      currentAuthUser = await syncOrReadUserProfile(res.user, preferredNickname);
      return { user: currentAuthUser, mode: 'linked', prevAnonUid };
    } catch (err) {
      if (err.code === 'auth/credential-already-in-use' || err.code === 'auth/email-already-in-use') {
        const cred = sdk.GoogleAuthProvider.credentialFromError(err);
        const res = cred
          ? await sdk.signInWithCredential(fbAuth, cred)
          : await sdk.signInWithPopup(fbAuth, provider);
        currentAuthUser = await syncOrReadUserProfile(res.user, preferredNickname);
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
    currentAuthUser = await syncOrReadUserProfile(res.user, preferredNickname);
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
  await sdk.signOut(fbAuth);
  try {
    await sdk.signInAnonymously(fbAuth);
  } catch (_) {}
}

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

export async function fetchUserAscents(uid) {
  if (!cloudReady || !fbDb || !sdk || !uid) return {};
  const snap = await sdk.getDocs(sdk.collection(fbDb, 'users', uid, 'ascents'));
  const map = {};
  snap.forEach((d) => {
    map[d.id] = d.data();
  });
  return map;
}

export async function saveCloudRoute(route, fallbackDisplayName = 'Climber') {
  if (!cloudReady || !fbDb || !sdk || !currentAuthUser) return null;
  const isUpdate = route.source === 'cloud' && route.setterUid === currentAuthUser.uid;
  const ref = isUpdate
    ? sdk.doc(fbDb, 'routes', route.id)
    : sdk.doc(sdk.collection(fbDb, 'routes'));

  const setterDisplay = String(
    currentAuthUser.displayName || route.setterName || fallbackDisplayName || 'Climber'
  ).slice(0, 48);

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

  const faName = String(
    (!currentAuthUser.isAnonymous && currentAuthUser.displayName)
      ? currentAuthUser.displayName
      : (climberName || '')
  ).trim().slice(0, 48);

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
