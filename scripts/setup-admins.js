/**
 * VYRONIX INTERVIEWOS — Secure Initial Administrator Setup Script
 *
 * Provisions the two pre-authorized administrative accounts:
 *   1. CEO – Vyronix Labs (default: ceo@vyronixlabs.in)
 *   2. Co-Founder – Vyronix Labs (default: cofounder@vyronixlabs.in)
 *
 * Usage (Firebase Emulator):
 *   set FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
 *   set FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
 *   node scripts/setup-admins.js
 *
 * Usage (Production Firebase with Service Account):
 *   set GOOGLE_APPLICATION_CREDENTIALS=C:\path\to\serviceAccountKey.json
 *   node scripts/setup-admins.js
 */
'use strict';

const path = require('path');
const readline = require('readline');

let admin;
try {
  admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
} catch (_err) {
  try {
    admin = require('firebase-admin');
  } catch (err2) {
    console.error('Could not load firebase-admin. Run "npm install" inside the functions/ directory first.');
    process.exit(1);
  }
}

const projectId = process.env.GCLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || 'vyronix-interviewos';

if (!admin.apps.length) {
  admin.initializeApp({ projectId });
}

const db = admin.firestore();

function ask(rl, question) {
  return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

async function provisionAdmin({ email, password, displayName, role, title }) {
  let userRecord;
  try {
    userRecord = await admin.auth().getUserByEmail(email);
    await admin.auth().updateUser(userRecord.uid, {
      displayName,
      password,
      emailVerified: true,
      disabled: false
    });
    console.log(`[Updated] Existing Firebase Auth user: ${email} (${userRecord.uid})`);
  } catch (err) {
    if (err.code === 'auth/user-not-found') {
      userRecord = await admin.auth().createUser({
        email,
        password,
        displayName,
        emailVerified: true,
        disabled: false
      });
      console.log(`[Created] New Firebase Auth user: ${email} (${userRecord.uid})`);
    } else {
      throw err;
    }
  }

  await admin.auth().setCustomUserClaims(userRecord.uid, {
    role: 'admin',
    adminRole: role
  });

  await db.collection('adminUsers').doc(userRecord.uid).set({
    uid: userRecord.uid,
    email,
    displayName,
    role,
    title,
    signatureName: displayName,
    updatedAt: admin.firestore.FieldValue.serverTimestamp()
  }, { merge: true });

  console.log(`[Configured] Role "${role}" + adminUsers/${userRecord.uid} saved.`);
}

async function main() {
  console.log('==========================================================');
  console.log('  VYRONIX INTERVIEWOS — Initial Administrator Provisioning');
  console.log(`  Target Project: ${projectId}`);
  console.log(`  Mode: ${process.env.FIREBASE_AUTH_EMULATOR_HOST ? 'Local Emulator (' + process.env.FIREBASE_AUTH_EMULATOR_HOST + ')' : 'Production Firebase'}`);
  console.log('==========================================================\n');

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const ceoEmail = process.env.CEO_EMAIL || (await ask(rl, 'CEO Email [ceo@vyronixlabs.in]: ')) || 'ceo@vyronixlabs.in';
    const ceoName = process.env.CEO_NAME || (await ask(rl, 'CEO Full Name [CEO – Vyronix Labs]: ')) || 'CEO – Vyronix Labs';
    const ceoPassword = process.env.CEO_PASSWORD || (await ask(rl, 'CEO Password (min 8 chars): '));

    const cofounderEmail = process.env.COFOUNDER_EMAIL || (await ask(rl, 'Co-Founder Email [cofounder@vyronixlabs.in]: ')) || 'cofounder@vyronixlabs.in';
    const cofounderName = process.env.COFOUNDER_NAME || (await ask(rl, 'Co-Founder Full Name [Co-Founder – Vyronix Labs]: ')) || 'Co-Founder – Vyronix Labs';
    const cofounderPassword = process.env.COFOUNDER_PASSWORD || (await ask(rl, 'Co-Founder Password (min 8 chars): '));

    if (!ceoPassword || ceoPassword.length < 8 || !cofounderPassword || cofounderPassword.length < 8) {
      throw new Error('Both administrator passwords must be at least 8 characters long.');
    }

    await provisionAdmin({
      email: ceoEmail,
      password: ceoPassword,
      displayName: ceoName,
      role: 'ceo',
      title: 'CEO – Vyronix Labs'
    });

    await provisionAdmin({
      email: cofounderEmail,
      password: cofounderPassword,
      displayName: cofounderName,
      role: 'cofounder',
      title: 'Co-Founder – Vyronix Labs'
    });

    console.log('\nAdministrator setup complete. Both accounts can now sign in at /pages/login.html.');
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error('\nSetup failed:', err.message);
  process.exit(1);
});
