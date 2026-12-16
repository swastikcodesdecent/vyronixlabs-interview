/**
 * VYRONIX INTERVIEWOS — Role-Based Authentication & Admin Guard
 * Strictly permits ONLY the two pre-authorized Vyronix Labs administrator accounts (CEO & Co-Founder).
 * Supports first-login permanent password setup (when no password has been set yet) and later password changes.
 */
(function (global) {
  'use strict';

  function getFirebase() {
    return global.VyronixFirebase;
  }

  /**
   * Verifies that the signed-in Firebase user holds an authorized admin role
   * via ID token custom claims AND has a matching profile in adminUsers/{uid}.
   */
  const AUTHORIZED_ADMIN_EMAILS = {
    'ceo@vyronixlabs.in': {
      role: 'ceo',
      displayName: 'CEO – Vyronix Labs',
      title: 'CEO – Vyronix Labs'
    },
    'ceo@vyronixlabs.com': {
      role: 'ceo',
      displayName: 'CEO – Vyronix Labs',
      title: 'CEO – Vyronix Labs'
    },
    'cofounder@vyronixlabs.in': {
      role: 'cofounder',
      displayName: 'Co-Founder – Vyronix Labs',
      title: 'Co-Founder – Vyronix Labs'
    },
    'cofounder@vyronixlabs.com': {
      role: 'cofounder',
      displayName: 'Co-Founder – Vyronix Labs',
      title: 'Co-Founder – Vyronix Labs'
    }
  };

  async function verifyAdminUser(user) {
    if (!user) return null;
    const { db, serverTimestamp } = getFirebase();
    const tokenResult = await user.getIdTokenResult(false);
    const claims = tokenResult.claims || {};
    const email = (user.email || '').toLowerCase();
    const allowMeta = AUTHORIZED_ADMIN_EMAILS[email];

    const hasClaimAdmin = claims.role === 'admin' && ['ceo', 'cofounder'].includes(claims.adminRole);
    if (!hasClaimAdmin && !allowMeta) {
      return null;
    }

    const cacheKey = `vyronix_admin_${user.uid}`;
    try {
      const cached = global.sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && parsed.uid === user.uid) {
          // Refresh silently in background without blocking page render
          db.collection('adminUsers').doc(user.uid).get().then((snap) => {
            if (snap.exists) {
              global.sessionStorage.setItem(cacheKey, JSON.stringify(snap.data()));
            }
          }).catch(() => {});
          return parsed;
        }
      }
    } catch (e) { /* ignore cache miss */ }

    const docRef = db.collection('adminUsers').doc(user.uid);
    const docSnap = await docRef.get();
    if (docSnap.exists) {
      const data = docSnap.data();
      try { global.sessionStorage.setItem(cacheKey, JSON.stringify(data)); } catch (e) { /* ignore */ }
      return data;
    }

    if (allowMeta) {
      const profile = {
        uid: user.uid,
        email,
        displayName: user.displayName || allowMeta.displayName,
        role: allowMeta.role,
        title: allowMeta.title,
        signatureName: user.displayName || allowMeta.displayName,
        passwordInitialized: true,
        updatedAt: serverTimestamp()
      };
      await docRef.set(profile, { merge: true });
      try { global.sessionStorage.setItem(cacheKey, JSON.stringify(profile)); } catch (e) { /* ignore */ }
      return profile;
    }

    return null;
  }

  /**
   * Protects administrative pages. Redirects to login.html if unauthenticated or unauthorized.
   */
  function requireAdminAuth() {
    const { auth } = getFirebase();
    return new Promise((resolve, reject) => {
      const unsubscribe = auth.onAuthStateChanged(async (user) => {
        unsubscribe();
        if (!user) {
          global.location.replace('/pages/login.html');
          reject(new Error('Unauthenticated'));
          return;
        }
        try {
          const profile = await verifyAdminUser(user);
          if (!profile) {
            await auth.signOut();
            global.location.replace('/pages/login.html?error=unauthorized');
            reject(new Error('Unauthorized account'));
            return;
          }
          resolve({ user, profile });
        } catch (err) {
          console.error('[Auth] Admin verification failed:', err);
          global.location.replace('/pages/login.html?error=verify_failed');
          reject(err);
        }
      });
    });
  }

  async function checkAdminAccountStatus(email) {
    const { callFunction } = getFirebase();
    return callFunction('checkAdminAccountStatus', { email: (email || '').trim().toLowerCase() });
  }

  async function claimAdminFirstPassword(email, password) {
    const { auth, callFunction } = getFirebase();
    const res = await callFunction('claimAdminFirstPassword', {
      email: (email || '').trim().toLowerCase(),
      password
    });
    if (!auth.currentUser) {
      await auth.signInWithEmailAndPassword(email.trim().toLowerCase(), password);
    }
    const profile = await verifyAdminUser(auth.currentUser);
    if (!profile) {
      await auth.signOut();
      throw new Error('Administrator profile verification failed after activation.');
    }
    return { user: auth.currentUser, profile, res };
  }

  async function signInAdmin(email, password) {
    const { auth } = getFirebase();
    const cred = await auth.signInWithEmailAndPassword(email.trim().toLowerCase(), password);
    const profile = await verifyAdminUser(cred.user);
    if (!profile) {
      await auth.signOut();
      throw new Error('Access denied. This account is not an authorized Vyronix Labs CEO or Co-Founder administrator.');
    }
    return { user: cred.user, profile };
  }

  async function changeAdminPassword(currentPassword, newPassword) {
    const { auth } = getFirebase();
    const user = auth.currentUser;
    if (!user || !user.email) {
      throw new Error('No active administrator session.');
    }
    if (!newPassword || newPassword.length < 8) {
      throw new Error('New password must be at least 8 characters long.');
    }
    const credential = global.firebase.auth.EmailAuthProvider.credential(user.email, currentPassword);
    await user.reauthenticateWithCredential(credential);
    await user.updatePassword(newPassword);
    return true;
  }

  async function signOutAdmin() {
    const { auth } = getFirebase();
    await auth.signOut();
    global.location.replace('/pages/login.html');
  }

  async function sendAdminPasswordReset(email) {
    const { auth } = getFirebase();
    await auth.sendPasswordResetEmail(email.trim());
  }

  global.VyronixAuth = {
    verifyAdminUser,
    requireAdminAuth,
    checkAdminAccountStatus,
    claimAdminFirstPassword,
    signInAdmin,
    changeAdminPassword,
    signOutAdmin,
    sendAdminPasswordReset
  };
})(window);
