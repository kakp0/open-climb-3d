/**
 * Optional Google Cloud / Firebase Spark (100% Free Tier) Configuration.
 *
 * Leave these blank to run in 100% local/guest cache mode with zero cloud setup.
 * To enable optional Google Sign-In + shared Firestore routes & First Ascents
 * (all within the $0/month Spark free tier — no credit card required):
 *   1. Create a free project at https://console.firebase.google.com
 *   2. Enable Authentication -> Google Sign-In
 *   3. Create Cloud Firestore (Standard edition, Spark plan) & deploy firestore.rules
 *   4. Paste your Web App config values below!
 *
 * See FIREBASE_SETUP.md for the complete 3-minute free-tier guide.
 */
export const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: "",
};
