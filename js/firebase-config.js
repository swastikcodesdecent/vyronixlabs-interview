/**
 * VYRONIX INTERVIEWOS — Central Firebase Configuration
 */
(function (global) {
  'use strict';

  const firebaseConfig = {
    apiKey: "AIzaSyBBSOIgVJ2jULlQodnUEyyvtQzxMk3EcDE",
    authDomain: "vyronix-labs-interview.firebaseapp.com",
    projectId: "vyronix-labs-interview",
    storageBucket: "vyronix-labs-interview.firebasestorage.app",
    messagingSenderId: "755411103104",
    appId: "1:755411103104:web:658245077eccf1101a2565"
  };

  let iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  try {
    const storedTurn = global.localStorage.getItem('vyronix_turn_servers');
    if (storedTurn) {
      const parsedTurn = JSON.parse(storedTurn);
      if (Array.isArray(parsedTurn) && parsedTurn.length > 0) {
        iceServers = iceServers.concat(parsedTurn);
      }
    }
  } catch (e) {
    // Ignore malformed localStorage TURN overrides
  }

  function shouldUseEmulators() {
    const host = global.location && global.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (!isLocal) return false;
    const params = new URLSearchParams(global.location.search || '');
    if (params.get('emulator') === '1') return true;
    try {
      return global.localStorage.getItem('vyronix_use_emulators') === 'true';
    } catch (e) {
      return false;
    }
  }

  if (typeof global.firebase === 'undefined') {
    console.error('Firebase SDK scripts must be loaded before firebase-config.js');
    return;
  }

  const useEmulators = shouldUseEmulators();

  const app = global.firebase.apps.length
    ? global.firebase.app()
    : global.firebase.initializeApp(firebaseConfig);

  const auth = global.firebase.auth();
  const db = global.firebase.firestore();
  const functions = app.functions('us-central1');

  let rtdb;
  try {
    rtdb = app.database(`https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`);
  } catch (err) {
    rtdb = global.firebase.database();
  }

  if (useEmulators) {
    try {
      auth.useEmulator('http://127.0.0.1:9099', { disableWarnings: true });
      db.useEmulator('127.0.0.1', 8080);
      rtdb.useEmulator('127.0.0.1', 9000);
      functions.useEmulator('127.0.0.1', 5001);
      console.info('[VYRONIX] Connected to Firebase Local Emulator Suite');
    } catch (err) {
      console.warn('[VYRONIX] Emulator connection notice:', err.message);
    }
  }

  let functionsUnavailable = false;
  try {
    functionsUnavailable = global.sessionStorage.getItem('vyronix_fn_fallback') === '1';
  } catch (e) { /* ignore */ }

  async function callFunction(name, payload = {}) {
    if (functionsUnavailable && global.VyronixFallback) {
      return global.VyronixFallback.handle(name, payload);
    }
    try {
      const fn = functions.httpsCallable(name);
      const result = await fn(payload);
      return result.data;
    } catch (error) {
      const code = (error && error.code) ? String(error.code) : 'unknown';
      const message = (error && error.message) ? String(error.message) : 'Server operation failed.';
      const isFnUnreachable =
        code.includes('internal') ||
        code.includes('unavailable') ||
        code.includes('not-found') ||
        code.includes('unimplemented') ||
        message.toLowerCase().includes('internal') ||
        message.toLowerCase().includes('failed to fetch');

      if (isFnUnreachable && global.VyronixFallback) {
        functionsUnavailable = true;
        try {
          global.sessionStorage.setItem('vyronix_fn_fallback', '1');
        } catch (e) { /* ignore */ }
        return global.VyronixFallback.handle(name, payload);
      }

      const normalized = new Error(message);
      normalized.code = code;
      normalized.details = error && error.details ? error.details : null;
      throw normalized;
    }
  }

  function buildCandidateJoinUrl(token) {
    const loc = global.location;
    const origin = loc && loc.origin && loc.origin !== 'null'
      ? loc.origin
      : 'https://vyronix-labs-interview.web.app';
    const host = loc && loc.hostname;
    const port = loc && loc.port;
    // Static dev servers (e.g., VS Code Live Server on :5500) don't run firebase.json rewrites,
    // so use /pages/candidate-join.html?token=... locally unless on Firebase Hosting (:5000 or live domain).
    if ((host === '127.0.0.1' || host === 'localhost') && port !== '5000') {
      return `${origin}/pages/candidate-join.html?token=${encodeURIComponent(token)}`;
    }
    return `${origin}/join/${encodeURIComponent(token)}`;
  }

  global.VyronixFirebase = {
    config: { firebaseConfig, iceServers },
    app,
    auth,
    db,
    rtdb,
    functions,
    callFunction,
    buildCandidateJoinUrl,
    useEmulators,
    isConfigured: true,
    serverTimestamp: () => global.firebase.firestore.FieldValue.serverTimestamp(),
    rtdbTimestamp: () => global.firebase.database.ServerValue.TIMESTAMP
  };
})(window);
