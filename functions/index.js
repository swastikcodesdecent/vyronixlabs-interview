/**
 * VYRONIX INTERVIEWOS — Cloud Functions
 * Server-side authorization, token validation, monitoring integrity,
 * question synchronization, interview termination, and immutable decision approvals.
 */
'use strict';

const crypto = require('crypto');
const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const { FieldValue, Timestamp } = admin.firestore;

const DEFAULT_FINAL_MESSAGE =
  'Thank you for attending your interview with Vyronix Labs.\n\n' +
  'Your interview session has now concluded.\n\n' +
  'Our recruitment team will review your performance and communicate the next steps.';

const DEFAULT_TERMS_TITLE = 'Candidate Interview Participation, Monitoring & Consent Agreement';

const DEFAULT_TERMS_CONTENT =
  'VYRONIX LABS\n' +
  'CANDIDATE INTERVIEW PARTICIPATION, MONITORING & CONSENT AGREEMENT\n\n' +
  'Document Type: Mandatory Candidate Consent Agreement\n' +
  'Applicable Platform: VYRONIX INTERVIEWOS\n' +
  'Organization: Vyronix Labs\n' +
  'Version: 1.0\n\n' +
  '------------------------------------------------------------------------\n\n' +
  '1. INTRODUCTION\n\n' +
  'Welcome to the recruitment and interview process of Vyronix Labs.\n\n' +
  'This agreement establishes the terms, conditions, responsibilities and consent requirements applicable to every candidate participating in an interview conducted through VYRONIX INTERVIEWOS, the official digital interview management platform of Vyronix Labs.\n\n' +
  'By proceeding with the interview, the candidate acknowledges that they have read, understood and agreed to the conditions outlined in this document.\n\n' +
  'Acceptance of this agreement is mandatory before accessing the interview environment.\n\n' +
  '2. CANDIDATE AUTHENTICITY AND IDENTITY\n\n' +
  '2.1. The candidate must provide accurate, complete and truthful personal and professional information during the recruitment process.\n\n' +
  '2.2. The candidate must personally participate in the interview using their own identity.\n\n' +
  '2.3. Impersonation, allowing another individual to participate on their behalf, or providing misleading information may result in immediate termination of the interview.\n\n' +
  '2.4. Vyronix Labs reserves the right to request reasonable identity verification whenever necessary.\n\n' +
  '3. MANDATORY CAMERA AND SCREEN-SHARING PERMISSIONS\n\n' +
  '3.1. Candidates are required to grant camera and screen-sharing permissions before entering the interview environment.\n\n' +
  '3.2. The candidate must maintain an active camera connection and screen-sharing session throughout the interview, unless otherwise instructed by the interviewer.\n\n' +
  '3.3. The camera must remain positioned appropriately to facilitate a clear view of the candidate.\n\n' +
  '3.4. Candidates must not intentionally disable, obstruct or interrupt their camera or screen-sharing connection without informing the interviewer.\n\n' +
  '3.5. If a technical issue occurs, the candidate must immediately communicate the issue through the available interview interface or another authorized communication channel.\n\n' +
  '3.6. The candidate acknowledges that the interviewer may view the shared screen and camera feed during the active interview session.\n\n' +
  '4. INTERVIEW ENVIRONMENT AND BROWSER MONITORING\n\n' +
  '4.1. VYRONIX INTERVIEWOS uses browser-based monitoring mechanisms to maintain the integrity of the interview process.\n\n' +
  '4.2. Candidates are expected to remain within the interview environment throughout the session.\n\n' +
  '4.3. The platform may detect and record certain browser events, including:\n' +
  '- Switching to another browser tab.\n' +
  '- Leaving or changing the active browser window.\n' +
  '- Exiting fullscreen mode.\n' +
  '- Losing browser focus.\n' +
  '- Interrupting camera access.\n' +
  '- Terminating screen sharing.\n' +
  '- Other relevant technical interruptions.\n\n' +
  '4.4. The platform may attempt to activate fullscreen mode when the interview begins. Candidates acknowledge that browser and operating-system restrictions may permit them to exit fullscreen or minimize the browser.\n\n' +
  '4.5. The platform operates a three-warning notification mechanism:\n' +
  '- First Warning: A notification will be displayed advising the candidate to remain within the interview environment.\n' +
  '- Second Warning: A second notification will be displayed, informing the candidate that further interruptions may affect the interview assessment.\n' +
  '- Third Warning: The platform will notify the authorized interviewers that the candidate has reached the warning threshold.\n\n' +
  '4.6. Upon the third warning, the interviewer may review the recorded events and decide whether the interview should continue or be terminated.\n\n' +
  '4.7. Reaching the warning threshold does not automatically constitute rejection. The final decision rests with the authorized interviewer after considering the circumstances.\n\n' +
  '4.8. Candidates acknowledge that certain browser events may occur due to technical issues or operating-system behaviour. Such events may be reviewed in context rather than automatically treated as misconduct.\n\n' +
  '5. INTERVIEW CONDUCT AND PROFESSIONAL ETHICS\n\n' +
  'Candidates are expected to maintain professional behaviour throughout the interview.\n\n' +
  'The following activities are prohibited unless expressly authorized by the interviewer:\n' +
  '- Seeking unauthorized assistance from another individual.\n' +
  '- Using external communication channels to obtain answers.\n' +
  '- Using unauthorized reference materials or tools.\n' +
  '- Having another person participate in the interview.\n' +
  '- Manipulating or interfering with the interview platform.\n' +
  '- Attempting to bypass the platform\'s security or monitoring mechanisms.\n' +
  '- Recording, distributing or publishing interview content without authorization.\n\n' +
  'Candidates must answer questions independently and honestly, in accordance with the instructions provided by the interviewer.\n\n' +
  '6. REAL-TIME QUESTIONS AND INTERVIEW COMMUNICATION\n\n' +
  '6.1. The interviewer may display questions, instructions, announcements or additional information on the candidate\'s screen during the interview.\n\n' +
  '6.2. Candidates are expected to read and respond to the questions as instructed.\n\n' +
  '6.3. Questions may be modified, replaced or withdrawn by the interviewer during the session.\n\n' +
  '6.4. The interviewer retains control over the interview flow, question sequence and session duration.\n\n' +
  '6.5. Candidates must not attempt to manipulate, modify or interfere with questions or instructions delivered through the platform.\n\n' +
  '7. DATA COLLECTION, PRIVACY AND MONITORING CONSENT\n\n' +
  '7.1. By accepting this agreement, the candidate acknowledges that Vyronix Labs may collect and process information necessary to conduct, administer and evaluate the recruitment process.\n\n' +
  '7.2. Such information may include:\n' +
  '- Name and contact information.\n' +
  '- Position applied for.\n' +
  '- Interview details and timestamps.\n' +
  '- Electronic signature and consent records.\n' +
  '- Camera and screen-sharing status.\n' +
  '- Browser monitoring events.\n' +
  '- Warning history.\n' +
  '- Interview questions and responses.\n' +
  '- Interviewer feedback and evaluation records.\n' +
  '- Relevant technical and connection information.\n\n' +
  '7.3. Camera and screen-sharing content may be viewed live by authorized interviewers during the interview.\n\n' +
  '7.4. Interview audio or video recording, if enabled, must be separately disclosed to the candidate before recording begins, including its purpose and applicable retention arrangements. This agreement alone does not authorize undisclosed recording.\n\n' +
  '7.5. Candidate information will be used for legitimate recruitment-related purposes, interview administration, candidate evaluation, platform security and relevant internal recordkeeping.\n\n' +
  '7.6. Access to candidate information will be restricted to authorized personnel who require it for legitimate organizational purposes.\n\n' +
  '7.7. Vyronix Labs will implement reasonable technical and organizational safeguards to protect candidate information against unauthorized access, disclosure, alteration or loss.\n\n' +
  '7.8. Candidate information will be retained only for the applicable recruitment and recordkeeping purposes and periods communicated by Vyronix Labs, subject to applicable legal requirements.\n\n' +
  '7.9. Candidates may submit privacy-related questions or requests through the official communication channels of Vyronix Labs.\n\n' +
  '8. TECHNICAL REQUIREMENTS AND CONNECTIVITY\n\n' +
  '8.1. Candidates are responsible for arranging a suitable device, stable internet connection, working camera and microphone, and a compatible browser.\n\n' +
  '8.2. A desktop computer or laptop is recommended for the interview.\n\n' +
  '8.3. Candidates must ensure that their browser supports the required camera and screen-sharing functionalities.\n\n' +
  '8.4. Vyronix Labs shall not be responsible for interruptions caused by the candidate\'s internet service provider, device malfunction, browser incompatibility, power failure or other circumstances beyond its reasonable control.\n\n' +
  '8.5. Where a technical interruption materially affects the interview, the interviewer may pause, reschedule or terminate the session.\n\n' +
  '8.6. Candidates should immediately report technical difficulties rather than attempting to bypass platform restrictions.\n\n' +
  '9. INTERVIEW TERMINATION AND ADMINISTRATIVE AUTHORITY\n\n' +
  '9.1. The CEO and Co-Founder of Vyronix Labs are authorized to administer, monitor, pause, or terminate the interview session and make final recruitment evaluation decisions.';

// ---------------------------------------------------------------------------
// Security & Validation Helpers
// ---------------------------------------------------------------------------

function sanitizeText(value, maxLen = 500) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sha256(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex');
}

function generateSecureToken() {
  return crypto.randomBytes(24).toString('base64url');
}

function generateInterviewId() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INT-${y}${m}${d}-${rand}`;
}

function generateCandidateId(email) {
  const normalized = sanitizeText(email, 200).toLowerCase();
  return `CAND-${sha256(normalized).slice(0, 12).toUpperCase()}`;
}

async function assertAdmin(context) {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Authentication is required.');
  }
  const token = context.auth.token || {};
  if (token.role !== 'admin' || !['ceo', 'cofounder'].includes(token.adminRole)) {
    throw new functions.https.HttpsError('permission-denied', 'Only authorized Vyronix Labs administrators may perform this action.');
  }
  const adminSnap = await db.collection('adminUsers').doc(context.auth.uid).get();
  if (!adminSnap.exists) {
    throw new functions.https.HttpsError('permission-denied', 'Administrator profile not registered.');
  }
  return adminSnap.data();
}

function assertCandidate(context, interviewId) {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Candidate session authentication is required.');
  }
  const token = context.auth.token || {};
  if (token.role !== 'candidate' || !interviewId || token.interviewId !== interviewId) {
    throw new functions.https.HttpsError('permission-denied', 'Unauthorized interview session access.');
  }
  return {
    uid: context.auth.uid,
    interviewId: token.interviewId,
    candidateId: token.candidateId
  };
}

async function checkRateLimit(key, maxRequests = 20, windowMs = 60000) {
  const ref = db.collection('rateLimits').doc(sha256(key));
  const now = Date.now();
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      tx.set(ref, { count: 1, windowStart: now, updatedAt: FieldValue.serverTimestamp() });
      return;
    }
    const data = snap.data();
    if (now - data.windowStart > windowMs) {
      tx.set(ref, { count: 1, windowStart: now, updatedAt: FieldValue.serverTimestamp() });
      return;
    }
    if (data.count >= maxRequests) {
      throw new functions.https.HttpsError('resource-exhausted', 'Too many requests. Please wait briefly and try again.');
    }
    tx.update(ref, { count: data.count + 1, updatedAt: FieldValue.serverTimestamp() });
  });
}

async function logEvent({
  interviewId,
  candidateId,
  eventType,
  category = 'session',
  severity = 'info',
  source = 'system_detected',
  description = '',
  metadata = {}
}) {
  const ref = db.collection('interviewEvents').doc();
  await ref.set({
    eventId: ref.id,
    interviewId,
    candidateId: candidateId || null,
    eventType,
    category,
    severity,
    source,
    description: sanitizeText(description, 400),
    metadata,
    timestamp: FieldValue.serverTimestamp()
  });
  return ref.id;
}

async function notifyAdmins({ type, title, message, interviewId = null, candidateId = null, severity = 'info' }) {
  const ref = db.collection('adminNotifications').doc();
  await ref.set({
    notificationId: ref.id,
    type,
    title: sanitizeText(title, 120),
    message: sanitizeText(message, 400),
    interviewId,
    candidateId,
    severity,
    readBy: {},
    createdAt: FieldValue.serverTimestamp()
  });
  return ref.id;
}

async function ensureActiveTerms() {
  const snap = await db.collection('termsAndConditions').where('isActive', '==', true).limit(1).get();
  if (!snap.empty) {
    const existing = snap.docs[0].data();
    if (!existing.content || !existing.content.includes('PLACEHOLDER v1.0')) {
      return existing;
    }
  }
  const defaultDoc = {
    version: 'v1.0',
    title: DEFAULT_TERMS_TITLE,
    content: DEFAULT_TERMS_CONTENT,
    isActive: true,
    updatedBy: 'system',
    updatedByName: 'Vyronix Labs System',
    updatedAt: FieldValue.serverTimestamp()
  };
  await db.collection('termsAndConditions').doc('v1.0').set(defaultDoc);
  return { ...defaultDoc, updatedAt: null };
}

const PRE_AUTHORIZED_ADMINS = {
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

// ---------------------------------------------------------------------------
// 0. Pre-Authorized Admin First-Login Password Activation (CEO & Co-Founder)
// ---------------------------------------------------------------------------
exports.checkAdminAccountStatus = functions.region('us-central1').https.onCall(async (data, context) => {
  const email = sanitizeText(data && data.email, 160).toLowerCase();
  const ip = (context.rawRequest && context.rawRequest.ip) || 'unknown';
  await checkRateLimit(`admin_status_${ip}`, 30, 60000);

  const meta = PRE_AUTHORIZED_ADMINS[email];
  if (!meta) {
    return { authorized: false, passwordSet: false };
  }

  const lockSnap = await db.collection('adminSetupLocks').doc(meta.role).get();
  if (lockSnap.exists && lockSnap.data().passwordInitialized === true) {
    return { authorized: true, passwordSet: true, role: meta.role, title: meta.title };
  }

  let passwordSet = false;
  try {
    const userRecord = await admin.auth().getUserByEmail(email);
    if (userRecord && userRecord.passwordHash) {
      passwordSet = true;
    }
  } catch (err) {
    if (err.code !== 'auth/user-not-found') {
      throw err;
    }
  }

  return { authorized: true, passwordSet, role: meta.role, title: meta.title };
});

exports.claimAdminFirstPassword = functions.region('us-central1').https.onCall(async (data, context) => {
  const email = sanitizeText(data && data.email, 160).toLowerCase();
  const password = typeof (data && data.password) === 'string' ? data.password : '';
  const ip = (context.rawRequest && context.rawRequest.ip) || 'unknown';
  await checkRateLimit(`admin_claim_${ip}`, 12, 60000);

  const meta = PRE_AUTHORIZED_ADMINS[email];
  if (!meta) {
    throw new functions.https.HttpsError('permission-denied', 'This email is not an authorized Vyronix Labs administrator account.');
  }
  if (password.length < 8 || password.length > 128) {
    throw new functions.https.HttpsError('invalid-argument', 'Password must be between 8 and 128 characters.');
  }

  const lockRef = db.collection('adminSetupLocks').doc(meta.role);
  await db.runTransaction(async (tx) => {
    const lockSnap = await tx.get(lockRef);
    if (lockSnap.exists && lockSnap.data().passwordInitialized === true) {
      throw new functions.https.HttpsError('already-exists', 'Permanent password has already been set for this account. Please sign in normally.');
    }

    let userRecord;
    try {
      userRecord = await admin.auth().getUserByEmail(email);
      if (userRecord.passwordHash) {
        tx.set(lockRef, {
          role: meta.role,
          email,
          uid: userRecord.uid,
          passwordInitialized: true,
          initializedAt: FieldValue.serverTimestamp()
        });
        throw new functions.https.HttpsError('already-exists', 'Permanent password has already been set for this account.');
      }
      userRecord = await admin.auth().updateUser(userRecord.uid, {
        password,
        displayName: meta.displayName,
        emailVerified: true,
        disabled: false
      });
    } catch (err) {
      if (err.code === 'auth/user-not-found') {
        userRecord = await admin.auth().createUser({
          email,
          password,
          displayName: meta.displayName,
          emailVerified: true,
          disabled: false
        });
      } else {
        throw err;
      }
    }

    await admin.auth().setCustomUserClaims(userRecord.uid, {
      role: 'admin',
      adminRole: meta.role
    });

    tx.set(db.collection('adminUsers').doc(userRecord.uid), {
      uid: userRecord.uid,
      email,
      displayName: meta.displayName,
      role: meta.role,
      title: meta.title,
      signatureName: meta.displayName,
      passwordInitialized: true,
      updatedAt: FieldValue.serverTimestamp()
    }, { merge: true });

    tx.set(lockRef, {
      role: meta.role,
      email,
      uid: userRecord.uid,
      passwordInitialized: true,
      initializedAt: FieldValue.serverTimestamp()
    });
  });

  return { ok: true, role: meta.role };
});

// ---------------------------------------------------------------------------
// 1. Seed Default Data (Admin)
// ---------------------------------------------------------------------------
exports.seedDefaultData = functions.region('us-central1').https.onCall(async (_data, context) => {
  const adminProfile = await assertAdmin(context);
  const terms = await ensureActiveTerms();

  const settingsRef = db.collection('systemSettings').doc('general');
  const settingsSnap = await settingsRef.get();
  if (!settingsSnap.exists) {
    await settingsRef.set({
      defaultExpiryHours: 48,
      defaultDurationMinutes: 45,
      defaultFinalMessage: DEFAULT_FINAL_MESSAGE,
      updatedBy: adminProfile.uid,
      updatedAt: FieldValue.serverTimestamp()
    });
  }

  return { ok: true, termsVersion: terms.version };
});

// ---------------------------------------------------------------------------
// 2. Create Interview Session (Admin)
// ---------------------------------------------------------------------------
exports.createInterview = functions.region('us-central1').https.onCall(async (data, context) => {
  const adminProfile = await assertAdmin(context);

  const candidateName = sanitizeText(data.candidateName, 120);
  const candidateEmail = sanitizeText(data.candidateEmail, 160).toLowerCase();
  const candidatePhone = sanitizeText(data.candidatePhone, 40);
  const position = sanitizeText(data.position, 120);
  const department = sanitizeText(data.department, 100);
  const scheduledDate = sanitizeText(data.scheduledDate, 20);
  const scheduledTime = sanitizeText(data.scheduledTime, 20);
  const durationMinutes = Math.min(Math.max(parseInt(data.durationMinutes, 10) || 45, 10), 240);
  const interviewType = ['Technical', 'HR', 'General', 'Other'].includes(data.interviewType)
    ? data.interviewType
    : 'Technical';
  const instructions = sanitizeText(data.instructions, 2000);
  const expiryHours = Math.min(Math.max(parseInt(data.expiryHours, 10) || 48, 1), 720);

  if (!candidateName || !candidateEmail || !candidatePhone || !position || !department || !scheduledDate || !scheduledTime) {
    throw new functions.https.HttpsError('invalid-argument', 'All required candidate and schedule fields must be provided.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidateEmail)) {
    throw new functions.https.HttpsError('invalid-argument', 'Please provide a valid candidate email address.');
  }

  const scheduledDateObj = new Date(`${scheduledDate}T${scheduledTime}:00`);
  if (Number.isNaN(scheduledDateObj.getTime())) {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid interview date or time.');
  }

  const interviewId = generateInterviewId();
  const candidateId = generateCandidateId(candidateEmail);
  const rawToken = generateSecureToken();
  const tokenHash = sha256(rawToken);
  const tokenExpiry = Timestamp.fromMillis(Date.now() + expiryHours * 3600 * 1000);

  const batch = db.batch();

  const interviewRef = db.collection('interviews').doc(interviewId);
  batch.set(interviewRef, {
    interviewId,
    candidateId,
    candidateName,
    candidateEmail,
    candidatePhone,
    position,
    department,
    scheduledDate,
    scheduledTime,
    scheduledAt: Timestamp.fromDate(scheduledDateObj),
    durationMinutes,
    interviewType,
    instructions,
    status: 'scheduled',
    tokenHash,
    tokenPrefix: rawToken.slice(0, 6),
    tokenExpiry,
    tokenRevoked: false,
    expiryHours,
    createdBy: adminProfile.uid,
    createdByName: adminProfile.displayName,
    createdByRole: adminProfile.role,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  // Protected access subcollection readable only by admins
  batch.set(interviewRef.collection('private').doc('access'), {
    token: rawToken,
    tokenHash,
    updatedAt: FieldValue.serverTimestamp()
  });

  // Token lookup collection (get by exact hash only; listing blocked in rules)
  batch.set(db.collection('interviewTokens').doc(tokenHash), {
    interviewId,
    candidateId,
    candidateName,
    position,
    department,
    scheduledDate,
    scheduledTime,
    durationMinutes,
    interviewType,
    instructions,
    revoked: false,
    tokenExpiry,
    createdAt: FieldValue.serverTimestamp()
  });

  // Candidate profile upsert
  const candidateRef = db.collection('candidates').doc(candidateId);
  const candSnap = await candidateRef.get();
  if (candSnap.exists) {
    batch.update(candidateRef, {
      fullName: candidateName,
      phone: candidatePhone,
      latestPosition: position,
      department,
      latestInterviewId: interviewId,
      latestInterviewDate: scheduledDate,
      latestStatus: 'scheduled',
      interviewIds: FieldValue.arrayUnion(interviewId),
      updatedAt: FieldValue.serverTimestamp()
    });
  } else {
    batch.set(candidateRef, {
      candidateId,
      fullName: candidateName,
      email: candidateEmail,
      phone: candidatePhone,
      latestPosition: position,
      department,
      latestInterviewId: interviewId,
      latestInterviewDate: scheduledDate,
      latestStatus: 'scheduled',
      warningCount: 0,
      evaluationStatus: 'pending',
      finalDecision: 'Pending',
      approvalStatus: 'pending',
      signaturesCount: 0,
      interviewIds: [interviewId],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  }

  // Live session state
  batch.set(db.collection('interviewSessions').doc(interviewId), {
    interviewId,
    candidateId,
    tokenHash,
    candidateAuthUid: null,
    candidateName,
    candidateEmail,
    position,
    department,
    interviewType,
    scheduledDate,
    scheduledTime,
    scheduledAt: Timestamp.fromDate(scheduledDateObj),
    durationMinutes,
    status: 'waiting',
    joinTimestamp: null,
    startedAt: null,
    endTimestamp: null,
    currentQuestionId: null,
    currentQuestionText: null,
    currentQuestionStatus: null,
    currentAnnouncement: null,
    warningCount: 0,
    warningThresholdReached: false,
    lastWarningByType: {},
    cameraStatus: 'unknown',
    screenShareStatus: 'unknown',
    connectionStatus: 'offline',
    fullscreenActive: false,
    tabVisible: true,
    windowFocused: true,
    termsSigned: false,
    termsVersion: null,
    finalMessage: DEFAULT_FINAL_MESSAGE,
    updatedAt: FieldValue.serverTimestamp()
  });

  await batch.commit();

  await logEvent({
    interviewId,
    candidateId,
    eventType: 'interview_created',
    category: 'admin',
    severity: 'info',
    source: 'admin_issued',
    description: `Interview scheduled for ${candidateName} (${position}) by ${adminProfile.displayName}`,
    metadata: { scheduledDate, scheduledTime, interviewType, createdByRole: adminProfile.role }
  });

  await notifyAdmins({
    type: 'interview_created',
    title: 'New Interview Scheduled',
    message: `${adminProfile.displayName} scheduled a ${interviewType} interview with ${candidateName} for ${position}.`,
    interviewId,
    candidateId,
    severity: 'info'
  });

  return {
    interviewId,
    candidateId,
    token: rawToken,
    tokenExpiryMs: tokenExpiry.toMillis()
  };
});

// ---------------------------------------------------------------------------
// 3. Manage Interview Schedule & Tokens (Reschedule / Cancel / Regenerate)
// ---------------------------------------------------------------------------
exports.manageInterviewSchedule = functions.region('us-central1').https.onCall(async (data, context) => {
  const adminProfile = await assertAdmin(context);
  const interviewId = sanitizeText(data.interviewId, 60);
  const action = sanitizeText(data.action, 40);

  if (!interviewId || !action) {
    throw new functions.https.HttpsError('invalid-argument', 'Interview ID and action are required.');
  }

  const interviewRef = db.collection('interviews').doc(interviewId);
  const snap = await interviewRef.get();
  if (!snap.exists) {
    throw new functions.https.HttpsError('not-found', 'Interview not found.');
  }
  const interview = snap.data();

  if (action === 'reschedule') {
    if (interview.status === 'completed' || interview.status === 'cancelled') {
      throw new functions.https.HttpsError('failed-precondition', 'Completed or cancelled interviews cannot be rescheduled.');
    }
    const scheduledDate = sanitizeText(data.scheduledDate, 20);
    const scheduledTime = sanitizeText(data.scheduledTime, 20);
    const durationMinutes = Math.min(Math.max(parseInt(data.durationMinutes, 10) || interview.durationMinutes, 10), 240);
    const expiryHours = Math.min(Math.max(parseInt(data.expiryHours, 10) || interview.expiryHours || 48, 1), 720);
    const scheduledDateObj = new Date(`${scheduledDate}T${scheduledTime}:00`);
    if (Number.isNaN(scheduledDateObj.getTime())) {
      throw new functions.https.HttpsError('invalid-argument', 'Invalid date or time provided.');
    }
    const newExpiry = Timestamp.fromMillis(Date.now() + expiryHours * 3600 * 1000);

    const batch = db.batch();
    batch.update(interviewRef, {
      scheduledDate,
      scheduledTime,
      scheduledAt: Timestamp.fromDate(scheduledDateObj),
      durationMinutes,
      tokenExpiry: newExpiry,
      expiryHours,
      updatedAt: FieldValue.serverTimestamp()
    });
    batch.update(db.collection('interviewTokens').doc(interview.tokenHash), {
      tokenExpiry: newExpiry
    });
    batch.update(db.collection('interviewSessions').doc(interviewId), {
      scheduledDate,
      scheduledTime,
      scheduledAt: Timestamp.fromDate(scheduledDateObj),
      durationMinutes,
      updatedAt: FieldValue.serverTimestamp()
    });
    batch.update(db.collection('candidates').doc(interview.candidateId), {
      latestInterviewDate: scheduledDate,
      updatedAt: FieldValue.serverTimestamp()
    });
    await batch.commit();

    await logEvent({
      interviewId,
      candidateId: interview.candidateId,
      eventType: 'interview_rescheduled',
      category: 'admin',
      severity: 'info',
      source: 'admin_issued',
      description: `Interview rescheduled to ${scheduledDate} ${scheduledTime} by ${adminProfile.displayName}`
    });
    return { ok: true, action: 'rescheduled' };
  }

  if (action === 'cancel') {
    if (interview.status === 'completed') {
      throw new functions.https.HttpsError('failed-precondition', 'Completed interviews cannot be cancelled.');
    }
    const reason = sanitizeText(data.reason, 300) || 'Cancelled by administrator.';
    const batch = db.batch();
    batch.update(interviewRef, {
      status: 'cancelled',
      tokenRevoked: true,
      cancelReason: reason,
      cancelledBy: adminProfile.uid,
      updatedAt: FieldValue.serverTimestamp()
    });
    batch.update(db.collection('interviewTokens').doc(interview.tokenHash), {
      revoked: true
    });
    batch.update(db.collection('interviewSessions').doc(interviewId), {
      status: 'cancelled',
      endTimestamp: FieldValue.serverTimestamp(),
      finalMessage: 'This interview session has been cancelled by Vyronix Labs.',
      updatedAt: FieldValue.serverTimestamp()
    });
    batch.update(db.collection('candidates').doc(interview.candidateId), {
      latestStatus: 'cancelled',
      updatedAt: FieldValue.serverTimestamp()
    });
    await batch.commit();

    await logEvent({
      interviewId,
      candidateId: interview.candidateId,
      eventType: 'interview_cancelled',
      category: 'admin',
      severity: 'warning',
      source: 'admin_issued',
      description: `Interview cancelled by ${adminProfile.displayName}: ${reason}`
    });
    await notifyAdmins({
      type: 'interview_cancelled',
      title: 'Interview Cancelled',
      message: `${adminProfile.displayName} cancelled the interview for ${interview.candidateName}.`,
      interviewId,
      candidateId: interview.candidateId,
      severity: 'warning'
    });
    return { ok: true, action: 'cancelled' };
  }

  if (action === 'revokeAndRegenerate') {
    if (interview.status === 'completed' || interview.status === 'cancelled') {
      throw new functions.https.HttpsError('failed-precondition', 'Cannot regenerate token for a completed or cancelled interview.');
    }
    const expiryHours = Math.min(Math.max(parseInt(data.expiryHours, 10) || interview.expiryHours || 48, 1), 720);
    const newToken = generateSecureToken();
    const newHash = sha256(newToken);
    const newExpiry = Timestamp.fromMillis(Date.now() + expiryHours * 3600 * 1000);

    const batch = db.batch();
    batch.set(db.collection('interviewTokens').doc(interview.tokenHash), {
      revoked: true,
      revokedAt: FieldValue.serverTimestamp()
    }, { merge: true });
    batch.set(db.collection('interviewTokens').doc(newHash), {
      interviewId,
      candidateId: interview.candidateId,
      candidateName: interview.candidateName,
      position: interview.position,
      department: interview.department,
      scheduledDate: interview.scheduledDate,
      scheduledTime: interview.scheduledTime,
      durationMinutes: interview.durationMinutes,
      interviewType: interview.interviewType,
      instructions: interview.instructions || '',
      revoked: false,
      tokenExpiry: newExpiry,
      createdAt: FieldValue.serverTimestamp()
    });
    batch.update(db.collection('interviewSessions').doc(interviewId), {
      tokenHash: newHash,
      updatedAt: FieldValue.serverTimestamp()
    });
    batch.update(interviewRef, {
      tokenHash: newHash,
      tokenPrefix: newToken.slice(0, 6),
      tokenExpiry: newExpiry,
      tokenRevoked: false,
      expiryHours,
      updatedAt: FieldValue.serverTimestamp()
    });
    batch.set(interviewRef.collection('private').doc('access'), {
      token: newToken,
      tokenHash: newHash,
      updatedAt: FieldValue.serverTimestamp()
    });
    await batch.commit();

    await logEvent({
      interviewId,
      candidateId: interview.candidateId,
      eventType: 'token_regenerated',
      category: 'admin',
      severity: 'info',
      source: 'admin_issued',
      description: `Previous candidate link revoked and regenerated by ${adminProfile.displayName}`
    });

    return { ok: true, token: newToken, tokenExpiryMs: newExpiry.toMillis() };
  }

  throw new functions.https.HttpsError('invalid-argument', 'Unsupported schedule action.');
});

// ---------------------------------------------------------------------------
// 4. Validate Candidate Token (Public Entry -> Custom Auth Token)
// ---------------------------------------------------------------------------
exports.validateCandidateToken = functions.region('us-central1').https.onCall(async (data, context) => {
  const rawToken = sanitizeText(data && data.token, 128);
  if (!rawToken || rawToken.length < 16) {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid or missing interview access token.');
  }

  const ip = (context.rawRequest && context.rawRequest.ip) || 'unknown';
  await checkRateLimit(`validate_${ip}_${rawToken.slice(0, 6)}`, 25, 60000);

  const tokenHash = sha256(rawToken);
  const tokenSnap = await db.collection('interviewTokens').doc(tokenHash).get();
  if (!tokenSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'This interview link is invalid or does not exist.');
  }

  const tokenData = tokenSnap.data();
  if (tokenData.revoked) {
    throw new functions.https.HttpsError('permission-denied', 'This interview link has been revoked or already concluded.');
  }

  if (tokenData.tokenExpiry && tokenData.tokenExpiry.toMillis() < Date.now()) {
    throw new functions.https.HttpsError('deadline-exceeded', 'This interview link has expired. Please contact Vyronix Labs recruitment.');
  }

  const interviewId = tokenData.interviewId;
  const [interviewSnap, sessionSnap, sigSnap, terms] = await Promise.all([
    db.collection('interviews').doc(interviewId).get(),
    db.collection('interviewSessions').doc(interviewId).get(),
    db.collection('candidateSignatures').doc(interviewId).get(),
    ensureActiveTerms()
  ]);

  if (!interviewSnap.exists || !sessionSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Interview record could not be located.');
  }

  const interview = interviewSnap.data();
  if (interview.tokenRevoked || interview.status === 'cancelled') {
    throw new functions.https.HttpsError('permission-denied', 'This interview session has been cancelled or its link was revoked.');
  }
  if (interview.status === 'completed') {
    throw new functions.https.HttpsError('failed-precondition', 'This interview session has already been completed.');
  }

  const candidateUid = `candidate_${interviewId}`;
  const customToken = await admin.auth().createCustomToken(candidateUid, {
    role: 'candidate',
    interviewId,
    candidateId: interview.candidateId
  });

  const sessionData = sessionSnap.data();
  if (sessionData.status === 'waiting') {
    await db.collection('interviewSessions').doc(interviewId).update({
      status: 'verified',
      updatedAt: FieldValue.serverTimestamp()
    });
    await logEvent({
      interviewId,
      candidateId: interview.candidateId,
      eventType: 'candidate_verified',
      category: 'session',
      severity: 'info',
      source: 'candidate_action',
      description: `${interview.candidateName} opened and verified the interview portal link.`
    });
  }

  return {
    customToken,
    interview: {
      interviewId: interview.interviewId,
      candidateId: interview.candidateId,
      candidateName: interview.candidateName,
      position: interview.position,
      department: interview.department,
      scheduledDate: interview.scheduledDate,
      scheduledTime: interview.scheduledTime,
      durationMinutes: interview.durationMinutes,
      interviewType: interview.interviewType,
      instructions: interview.instructions,
      status: interview.status
    },
    session: {
      status: sessionData.status === 'waiting' ? 'verified' : sessionData.status,
      termsSigned: !!sessionData.termsSigned,
      termsVersion: sessionData.termsVersion || null,
      warningCount: sessionData.warningCount || 0,
      warningThresholdReached: !!sessionData.warningThresholdReached,
      finalMessage: sessionData.finalMessage || DEFAULT_FINAL_MESSAGE
    },
    terms: {
      version: terms.version,
      title: terms.title,
      content: terms.content
    },
    existingSignature: sigSnap.exists ? {
      legalName: sigSnap.data().legalName,
      termsVersion: sigSnap.data().termsVersion,
      signatureDataUrl: sigSnap.data().signatureDataUrl,
      signedAtMs: sigSnap.data().signedAt ? sigSnap.data().signedAt.toMillis() : Date.now()
    } : null
  };
});

// ---------------------------------------------------------------------------
// 5. Submit Candidate Terms & Electronic Signature
// ---------------------------------------------------------------------------
exports.submitCandidateTerms = functions.region('us-central1').https.onCall(async (data, context) => {
  const interviewId = sanitizeText(data && data.interviewId, 60);
  const candAuth = assertCandidate(context, interviewId);

  const legalName = sanitizeText(data.legalName, 140);
  const termsVersion = sanitizeText(data.termsVersion, 32);
  const signatureDataUrl = typeof data.signatureDataUrl === 'string' ? data.signatureDataUrl : '';
  const agreed = data.agreed === true;
  const scrolledConfirmed = data.scrolledConfirmed === true;

  if (!legalName || !termsVersion || !agreed || !scrolledConfirmed) {
    throw new functions.https.HttpsError('invalid-argument', 'You must scroll through the terms, check agreement, and enter your full legal name.');
  }
  if (!signatureDataUrl.startsWith('data:image/png;base64,') || signatureDataUrl.length > 500000) {
    throw new functions.https.HttpsError('invalid-argument', 'A valid electronic signature from the signature pad is required.');
  }

  const sessionRef = db.collection('interviewSessions').doc(interviewId);
  const sessionSnap = await sessionRef.get();
  if (!sessionSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Session not found.');
  }
  const session = sessionSnap.data();
  if (session.status === 'completed' || session.status === 'cancelled') {
    throw new functions.https.HttpsError('failed-precondition', 'This interview session is closed.');
  }

  const userAgent = sanitizeText((context.rawRequest && context.rawRequest.headers['user-agent']) || '', 240);

  await db.collection('candidateSignatures').doc(interviewId).set({
    interviewId,
    candidateId: candAuth.candidateId,
    legalName,
    signatureDataUrl,
    termsVersion,
    agreed: true,
    userAgent,
    signedAt: FieldValue.serverTimestamp()
  });

  await sessionRef.update({
    termsSigned: true,
    termsVersion,
    status: session.status === 'live' ? 'live' : 'terms_signed',
    updatedAt: FieldValue.serverTimestamp()
  });

  await logEvent({
    interviewId,
    candidateId: candAuth.candidateId,
    eventType: 'terms_signed',
    category: 'session',
    severity: 'info',
    source: 'candidate_action',
    description: `${legalName} signed Terms & Conditions (${termsVersion}).`,
    metadata: { termsVersion, legalName }
  });

  return { ok: true, signedAtMs: Date.now(), termsVersion };
});

// ---------------------------------------------------------------------------
// 6. Candidate Stage Transition (Device Ready / Join Live Interview)
// ---------------------------------------------------------------------------
exports.updateCandidateStage = functions.region('us-central1').https.onCall(async (data, context) => {
  const interviewId = sanitizeText(data && data.interviewId, 60);
  const stage = sanitizeText(data && data.stage, 40);
  const candAuth = assertCandidate(context, interviewId);

  const sessionRef = db.collection('interviewSessions').doc(interviewId);
  const interviewRef = db.collection('interviews').doc(interviewId);

  const [sessionSnap, interviewSnap] = await Promise.all([sessionRef.get(), interviewRef.get()]);
  if (!sessionSnap.exists || !interviewSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Interview session not found.');
  }

  const session = sessionSnap.data();
  const interview = interviewSnap.data();
  if (interview.status === 'completed' || interview.status === 'cancelled') {
    throw new functions.https.HttpsError('failed-precondition', 'Interview session has already ended or been cancelled.');
  }
  if (!session.termsSigned) {
    throw new functions.https.HttpsError('failed-precondition', 'Terms and Conditions must be signed before proceeding.');
  }

  if (stage === 'device_ready') {
    await sessionRef.update({
      status: session.status === 'live' ? 'live' : 'device_ready',
      cameraStatus: 'connected',
      screenShareStatus: 'connected',
      updatedAt: FieldValue.serverTimestamp()
    });
    return { ok: true, status: 'device_ready' };
  }

  if (stage === 'live') {
    const batch = db.batch();
    const sessionUpdate = {
      status: 'live',
      cameraStatus: sanitizeText(data.cameraStatus || 'connected', 24),
      screenShareStatus: sanitizeText(data.screenShareStatus || 'connected', 24),
      connectionStatus: 'connected',
      fullscreenActive: Boolean(data.fullscreenActive),
      tabVisible: true,
      windowFocused: true,
      updatedAt: FieldValue.serverTimestamp()
    };
    if (!session.joinTimestamp) {
      sessionUpdate.joinTimestamp = FieldValue.serverTimestamp();
      sessionUpdate.startedAt = FieldValue.serverTimestamp();
    }
    batch.update(sessionRef, sessionUpdate);
    batch.update(interviewRef, {
      status: 'in_progress',
      updatedAt: FieldValue.serverTimestamp()
    });
    batch.update(db.collection('candidates').doc(candAuth.candidateId), {
      latestStatus: 'in_progress',
      updatedAt: FieldValue.serverTimestamp()
    });
    await batch.commit();

    if (!session.joinTimestamp) {
      await logEvent({
        interviewId,
        candidateId: candAuth.candidateId,
        eventType: 'candidate_joined',
        category: 'session',
        severity: 'info',
        source: 'candidate_action',
        description: `${interview.candidateName} joined the live interview room.`
      });
      await notifyAdmins({
        type: 'candidate_joined',
        title: 'Candidate Joined Live Interview',
        message: `${interview.candidateName} (${interview.position}) is now live and awaiting interviewers.`,
        interviewId,
        candidateId: candAuth.candidateId,
        severity: 'info'
      });
    }

    return { ok: true, status: 'live' };
  }

  throw new functions.https.HttpsError('invalid-argument', 'Invalid candidate stage transition.');
});

// ---------------------------------------------------------------------------
// 7. Monitoring & Integrity Events (Server-Validated Warning Policy)
// ---------------------------------------------------------------------------
const WARNING_TRIGGER_EVENTS = new Set([
  'fullscreen_exit',
  'tab_switch',
  'window_blur',
  'admin_warning'
]);

const ALLOWED_MONITORING_EVENTS = new Set([
  'fullscreen_exit',
  'fullscreen_enter',
  'tab_switch',
  'tab_return',
  'window_blur',
  'window_focus',
  'camera_disconnected',
  'camera_reconnected',
  'screen_share_stopped',
  'screen_share_started',
  'network_disconnected',
  'network_reconnected',
  'admin_warning'
]);

exports.reportMonitoringEvent = functions.region('us-central1').https.onCall(async (data, context) => {
  const interviewId = sanitizeText(data && data.interviewId, 60);
  const eventType = sanitizeText(data && data.eventType, 50);
  const details = sanitizeText(data && data.details, 300);

  if (!interviewId || !ALLOWED_MONITORING_EVENTS.has(eventType)) {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid monitoring event payload.');
  }

  let isAdminActor = false;
  let adminProfile = null;
  if (context.auth && context.auth.token && context.auth.token.role === 'admin') {
    adminProfile = await assertAdmin(context);
    isAdminActor = true;
  } else {
    assertCandidate(context, interviewId);
    if (eventType === 'admin_warning') {
      throw new functions.https.HttpsError('permission-denied', 'Only administrators can issue manual warnings.');
    }
  }

  await checkRateLimit(`evt_${interviewId}_${isAdminActor ? 'admin' : 'cand'}`, 60, 60000);

  const sessionRef = db.collection('interviewSessions').doc(interviewId);
  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(sessionRef);
    if (!snap.exists) {
      throw new functions.https.HttpsError('not-found', 'Interview session not found.');
    }
    const session = snap.data();
    if (session.status !== 'live') {
      return { ignored: true, warningCount: session.warningCount || 0, warningThresholdReached: !!session.warningThresholdReached };
    }

    const nowMs = Date.now();
    const lastWarningByType = Object.assign({}, session.lastWarningByType || {});
    let newWarningCount = session.warningCount || 0;
    let warningIssued = false;
    let deduplicated = false;

    if (WARNING_TRIGGER_EVENTS.has(eventType)) {
      // Deduplicate rapid browser focus/visibility double-fires within 2.5 seconds
      const lastGroupMs = Math.max(
        lastWarningByType.tab_switch || 0,
        lastWarningByType.window_blur || 0
      );
      const isFocusPair = eventType === 'tab_switch' || eventType === 'window_blur';
      const lastSpecificMs = isFocusPair ? lastGroupMs : (lastWarningByType[eventType] || 0);

      if (!isAdminActor && nowMs - lastSpecificMs < 2500) {
        deduplicated = true;
      } else {
        newWarningCount += 1;
        warningIssued = true;
        lastWarningByType[eventType] = nowMs;
      }
    }

    const thresholdReached = newWarningCount >= 3;
    const justReachedThreshold = thresholdReached && !session.warningThresholdReached;

    const updates = {
      warningCount: newWarningCount,
      warningThresholdReached: thresholdReached,
      lastWarningByType,
      updatedAt: FieldValue.serverTimestamp()
    };

    if (eventType === 'fullscreen_exit') updates.fullscreenActive = false;
    if (eventType === 'fullscreen_enter') updates.fullscreenActive = true;
    if (eventType === 'tab_switch') updates.tabVisible = false;
    if (eventType === 'tab_return') updates.tabVisible = true;
    if (eventType === 'window_blur') updates.windowFocused = false;
    if (eventType === 'window_focus') updates.windowFocused = true;
    if (eventType === 'camera_disconnected') updates.cameraStatus = 'disconnected';
    if (eventType === 'camera_reconnected') updates.cameraStatus = 'connected';
    if (eventType === 'screen_share_stopped') updates.screenShareStatus = 'stopped';
    if (eventType === 'screen_share_started') updates.screenShareStatus = 'connected';
    if (eventType === 'network_disconnected') updates.connectionStatus = 'reconnecting';
    if (eventType === 'network_reconnected') updates.connectionStatus = 'connected';

    tx.update(sessionRef, updates);

    if (warningIssued) {
      tx.update(db.collection('candidates').doc(session.candidateId), {
        warningCount: newWarningCount,
        updatedAt: FieldValue.serverTimestamp()
      });
    }

    return {
      ignored: false,
      candidateId: session.candidateId,
      candidateName: session.candidateName,
      warningCount: newWarningCount,
      warningThresholdReached: thresholdReached,
      justReachedThreshold,
      warningIssued,
      deduplicated
    };
  });

  if (result.ignored || result.deduplicated) {
    return result;
  }

  const eventDescriptions = {
    fullscreen_exit: 'Detected event: Candidate exited browser fullscreen mode.',
    fullscreen_enter: 'Candidate re-entered browser fullscreen mode.',
    tab_switch: 'Detected event: Candidate switched away from the interview tab.',
    tab_return: 'Candidate returned to the interview tab.',
    window_blur: 'Detected event: Interview window lost browser focus.',
    window_focus: 'Interview window regained browser focus.',
    camera_disconnected: 'Mandatory media event: Candidate camera feed disconnected.',
    camera_reconnected: 'Candidate camera feed reconnected.',
    screen_share_stopped: 'Mandatory media event: Candidate stopped screen sharing.',
    screen_share_started: 'Candidate resumed screen sharing.',
    network_disconnected: 'Network interruption detected on candidate connection.',
    network_reconnected: 'Candidate network connection restored.',
    admin_warning: `Manual warning issued by ${adminProfile ? adminProfile.displayName : 'Administrator'}${details ? ': ' + details : '.'}`
  };

  const severity =
    result.justReachedThreshold || eventType === 'screen_share_stopped' || eventType === 'camera_disconnected'
      ? 'critical'
      : WARNING_TRIGGER_EVENTS.has(eventType)
        ? 'warning'
        : 'info';

  const category =
    eventType.includes('camera') || eventType.includes('screen') || eventType.includes('network')
      ? 'media'
      : WARNING_TRIGGER_EVENTS.has(eventType) || eventType.includes('fullscreen') || eventType.includes('tab') || eventType.includes('window')
        ? 'integrity'
        : 'session';

  await logEvent({
    interviewId,
    candidateId: result.candidateId,
    eventType,
    category,
    severity,
    source: isAdminActor ? 'admin_issued' : 'system_detected',
    description: details && eventType !== 'admin_warning'
      ? `${eventDescriptions[eventType]} (${details})`
      : eventDescriptions[eventType],
    metadata: {
      warningCountAfter: result.warningCount,
      warningIssued: result.warningIssued,
      verifiedMisconduct: isAdminActor
    }
  });

  if (result.justReachedThreshold) {
    await notifyAdmins({
      type: 'warning_threshold_reached',
      title: 'Maximum Warning Limit Reached (3/3)',
      message: `${result.candidateName} has reached 3 recorded warnings. Review live session to continue or terminate.`,
      interviewId,
      candidateId: result.candidateId,
      severity: 'critical'
    });
  } else if (eventType === 'camera_disconnected' || eventType === 'screen_share_stopped') {
    await notifyAdmins({
      type: eventType,
      title: eventType === 'camera_disconnected' ? 'Candidate Camera Disconnected' : 'Screen Sharing Stopped',
      message: `${result.candidateName}: ${eventDescriptions[eventType]}`,
      interviewId,
      candidateId: result.candidateId,
      severity: 'critical'
    });
  } else if (result.warningIssued && !isAdminActor) {
    await notifyAdmins({
      type: eventType,
      title: `Integrity Alert (${result.warningCount}/3)`,
      message: `${result.candidateName}: ${eventDescriptions[eventType]}`,
      interviewId,
      candidateId: result.candidateId,
      severity: 'warning'
    });
  }

  return result;
});

// ---------------------------------------------------------------------------
// 8. Real-Time Questions & Announcements
// ---------------------------------------------------------------------------
exports.sendQuestionAction = functions.region('us-central1').https.onCall(async (data, context) => {
  const interviewId = sanitizeText(data && data.interviewId, 60);
  const action = sanitizeText(data && data.action, 30);

  if (!interviewId || !action) {
    throw new functions.https.HttpsError('invalid-argument', 'Interview ID and action are required.');
  }

  if (action === 'markSeen') {
    assertCandidate(context, interviewId);
    const questionId = sanitizeText(data.questionId, 80);
    if (!questionId) return { ok: false };
    const qRef = db.collection('interviewQuestions').doc(questionId);
    const qSnap = await qRef.get();
    if (qSnap.exists && qSnap.data().interviewId === interviewId && !qSnap.data().seenByCandidateAt) {
      await qRef.update({
        deliveryStatus: 'seen',
        seenByCandidateAt: FieldValue.serverTimestamp()
      });
      await db.collection('interviewSessions').doc(interviewId).update({
        currentQuestionStatus: 'seen',
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    return { ok: true };
  }

  const adminProfile = await assertAdmin(context);
  const sessionRef = db.collection('interviewSessions').doc(interviewId);
  const sessionSnap = await sessionRef.get();
  if (!sessionSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Interview session not found.');
  }
  const session = sessionSnap.data();

  if (action === 'send') {
    const content = sanitizeText(data.content, 3000);
    if (!content) {
      throw new functions.https.HttpsError('invalid-argument', 'Question text cannot be empty.');
    }
    if (session.status === 'completed' || session.status === 'cancelled') {
      throw new functions.https.HttpsError('failed-precondition', 'Cannot send questions to a closed interview.');
    }

    const qRef = db.collection('interviewQuestions').doc();
    const batch = db.batch();
    batch.set(qRef, {
      questionId: qRef.id,
      interviewId,
      candidateId: session.candidateId,
      content,
      status: 'active',
      deliveryStatus: 'delivered',
      sentBy: adminProfile.uid,
      sentByName: adminProfile.displayName,
      sentByRole: adminProfile.role,
      sentAt: FieldValue.serverTimestamp(),
      withdrawnAt: null,
      seenByCandidateAt: null
    });
    batch.update(sessionRef, {
      currentQuestionId: qRef.id,
      currentQuestionText: content,
      currentQuestionStatus: 'delivered',
      currentQuestionSentBy: adminProfile.displayName,
      updatedAt: FieldValue.serverTimestamp()
    });
    await batch.commit();

    await logEvent({
      interviewId,
      candidateId: session.candidateId,
      eventType: 'question_sent',
      category: 'question',
      severity: 'info',
      source: 'admin_issued',
      description: `${adminProfile.displayName} sent a question to the candidate.`,
      metadata: { questionId: qRef.id, preview: content.slice(0, 120) }
    });

    return { ok: true, questionId: qRef.id };
  }

  if (action === 'withdraw') {
    const questionId = sanitizeText(data.questionId, 80) || session.currentQuestionId;
    if (!questionId) {
      throw new functions.https.HttpsError('invalid-argument', 'No active question specified to withdraw.');
    }
    const qRef = db.collection('interviewQuestions').doc(questionId);
    const batch = db.batch();
    batch.update(qRef, {
      status: 'withdrawn',
      deliveryStatus: 'withdrawn',
      withdrawnBy: adminProfile.uid,
      withdrawnAt: FieldValue.serverTimestamp()
    });
    if (session.currentQuestionId === questionId) {
      batch.update(sessionRef, {
        currentQuestionId: null,
        currentQuestionText: null,
        currentQuestionStatus: 'withdrawn',
        updatedAt: FieldValue.serverTimestamp()
      });
    }
    await batch.commit();

    await logEvent({
      interviewId,
      candidateId: session.candidateId,
      eventType: 'question_withdrawn',
      category: 'question',
      severity: 'info',
      source: 'admin_issued',
      description: `${adminProfile.displayName} withdrew the active question.`,
      metadata: { questionId }
    });

    return { ok: true };
  }

  throw new functions.https.HttpsError('invalid-argument', 'Unsupported question action.');
});

exports.sendAdminAnnouncement = functions.region('us-central1').https.onCall(async (data, context) => {
  const adminProfile = await assertAdmin(context);
  const interviewId = sanitizeText(data && data.interviewId, 60);
  const message = sanitizeText(data && data.message, 500);

  if (!interviewId || !message) {
    throw new functions.https.HttpsError('invalid-argument', 'Interview ID and announcement message are required.');
  }

  const sessionRef = db.collection('interviewSessions').doc(interviewId);
  const sessionSnap = await sessionRef.get();
  if (!sessionSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Interview session not found.');
  }
  const session = sessionSnap.data();
  if (session.status === 'completed' || session.status === 'cancelled') {
    throw new functions.https.HttpsError('failed-precondition', 'Interview session is closed.');
  }

  const announcementId = crypto.randomBytes(6).toString('hex');
  await sessionRef.update({
    currentAnnouncement: {
      id: announcementId,
      text: message,
      sentBy: adminProfile.displayName,
      sentByRole: adminProfile.role,
      sentAtMs: Date.now()
    },
    updatedAt: FieldValue.serverTimestamp()
  });

  await logEvent({
    interviewId,
    candidateId: session.candidateId,
    eventType: 'announcement_sent',
    category: 'admin',
    severity: 'info',
    source: 'admin_issued',
    description: `Announcement by ${adminProfile.displayName}: "${message}"`
  });

  return { ok: true, announcementId };
});

// ---------------------------------------------------------------------------
// 9. End Interview Session (Admin)
// ---------------------------------------------------------------------------
exports.endInterview = functions.region('us-central1').https.onCall(async (data, context) => {
  const adminProfile = await assertAdmin(context);
  const interviewId = sanitizeText(data && data.interviewId, 60);
  const reason = sanitizeText(data && data.reason, 400);
  const finalMessage = sanitizeText(data && data.finalMessage, 1500) || DEFAULT_FINAL_MESSAGE;

  if (!interviewId || !reason) {
    throw new functions.https.HttpsError('invalid-argument', 'Interview ID and reason for ending are required.');
  }

  const interviewRef = db.collection('interviews').doc(interviewId);
  const interviewSnap = await interviewRef.get();
  if (!interviewSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Interview not found.');
  }
  const interview = interviewSnap.data();

  if (interview.status === 'completed') {
    return { ok: true, alreadyCompleted: true };
  }

  const batch = db.batch();
  batch.update(interviewRef, {
    status: 'completed',
    tokenRevoked: true,
    endReason: reason,
    finalMessage,
    endedBy: adminProfile.uid,
    endedByName: adminProfile.displayName,
    endedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  if (interview.tokenHash) {
    batch.set(db.collection('interviewTokens').doc(interview.tokenHash), {
      revoked: true,
      revokedAt: FieldValue.serverTimestamp()
    }, { merge: true });
  }

  batch.update(db.collection('interviewSessions').doc(interviewId), {
    status: 'completed',
    endTimestamp: FieldValue.serverTimestamp(),
    endReason: reason,
    finalMessage,
    endedByName: adminProfile.displayName,
    cameraStatus: 'disconnected',
    screenShareStatus: 'stopped',
    connectionStatus: 'offline',
    updatedAt: FieldValue.serverTimestamp()
  });

  batch.update(db.collection('candidates').doc(interview.candidateId), {
    latestStatus: 'completed',
    updatedAt: FieldValue.serverTimestamp()
  });

  await batch.commit();

  await logEvent({
    interviewId,
    candidateId: interview.candidateId,
    eventType: 'interview_ended',
    category: 'session',
    severity: 'info',
    source: 'admin_issued',
    description: `Interview concluded by ${adminProfile.displayName}. Reason: ${reason}`
  });

  await notifyAdmins({
    type: 'interview_ended',
    title: 'Interview Completed — Pending Evaluation',
    message: `${interview.candidateName}'s interview for ${interview.position} was ended by ${adminProfile.displayName}. Ready for final evaluation.`,
    interviewId,
    candidateId: interview.candidateId,
    severity: 'info'
  });

  return { ok: true };
});

// ---------------------------------------------------------------------------
// 10. Final Evaluation & Electronic Signature (Single or Dual Admin Approval)
// ---------------------------------------------------------------------------
const ALLOWED_DECISIONS = new Set(['Selected', 'On Hold', 'Rejected', 'Further Interview Required']);

exports.submitEvaluationAndSign = functions.region('us-central1').https.onCall(async (data, context) => {
  const adminProfile = await assertAdmin(context);
  const interviewId = sanitizeText(data && data.interviewId, 60);
  const finalDecision = sanitizeText(data && data.finalDecision, 50);
  const approvalMode = data && data.approvalMode === 'dual' ? 'dual' : 'single';
  const notes = sanitizeText(data && data.notes, 4000);
  const finalRemarks = sanitizeText(data && data.finalRemarks, 2000);
  const signatureText = sanitizeText(data && data.signatureText, 140);
  const signatureDataUrl = typeof data.signatureDataUrl === 'string' ? data.signatureDataUrl : '';
  const explicitConsent = data && data.explicitConsent === true;

  if (!interviewId || !ALLOWED_DECISIONS.has(finalDecision)) {
    throw new functions.https.HttpsError('invalid-argument', 'Valid interview ID and recruitment decision are required.');
  }
  if (!explicitConsent || !signatureText) {
    throw new functions.https.HttpsError('invalid-argument', 'Explicit electronic signature confirmation and typed legal name are required.');
  }
  if (signatureDataUrl && (!signatureDataUrl.startsWith('data:image/png;base64,') || signatureDataUrl.length > 500000)) {
    throw new functions.https.HttpsError('invalid-argument', 'Invalid signature image format.');
  }

  const rawRatings = (data && data.ratings) || {};
  const ratingKeys = ['technical', 'communication', 'problemSolving', 'confidence', 'roleSpecific', 'overall'];
  const ratings = {};
  for (const key of ratingKeys) {
    const val = Number(rawRatings[key]);
    if (!Number.isFinite(val) || val < 1 || val > 10) {
      throw new functions.https.HttpsError('invalid-argument', `Rating for "${key}" must be between 1 and 10.`);
    }
    ratings[key] = Math.round(val * 10) / 10;
  }

  const interviewSnap = await db.collection('interviews').doc(interviewId).get();
  if (!interviewSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'Interview record not found.');
  }
  const interview = interviewSnap.data();

  const evalRef = db.collection('evaluations').doc(interviewId);
  const approvalRef = db.collection('finalApprovals').doc();
  const candRef = db.collection('candidates').doc(interview.candidateId);

  const txResult = await db.runTransaction(async (tx) => {
    const existingEvalSnap = await tx.get(evalRef);
    const existing = existingEvalSnap.exists ? existingEvalSnap.data() : null;

    let decisionVersion = 1;
    let signatures = {};

    if (existing) {
      const sameDecisionAndMode =
        existing.finalDecision === finalDecision &&
        existing.approvalMode === approvalMode &&
        existing.approvalStatus !== 'approved';

      if (sameDecisionAndMode) {
        // Second partner signing the pending dual-approval decision on the same version
        decisionVersion = existing.currentVersion || 1;
        signatures = Object.assign({}, existing.signatures || {});
      } else {
        // New decision version — preserves immutable history in finalApprovals
        decisionVersion = (existing.currentVersion || 1) + 1;
        signatures = {};
      }
    }

    const signedAtMs = Date.now();
    signatures[adminProfile.role] = {
      adminUid: adminProfile.uid,
      adminName: adminProfile.displayName,
      adminRole: adminProfile.role,
      adminTitle: adminProfile.title || (adminProfile.role === 'ceo' ? 'CEO – Vyronix Labs' : 'Co-Founder – Vyronix Labs'),
      decision: finalDecision,
      signatureText,
      signatureDataUrl: signatureDataUrl || null,
      signedAtMs
    };

    const sigCount = Object.keys(signatures).length;
    let approvalStatus = 'pending';
    if (approvalMode === 'single') {
      approvalStatus = sigCount >= 1 ? 'approved' : 'pending';
    } else {
      approvalStatus = signatures.ceo && signatures.cofounder ? 'approved' : 'partial';
    }

    const evalDoc = {
      interviewId,
      candidateId: interview.candidateId,
      candidateName: interview.candidateName,
      candidateEmail: interview.candidateEmail,
      position: interview.position,
      department: interview.department,
      ratings,
      notes,
      finalRemarks,
      finalDecision,
      approvalMode,
      approvalStatus,
      currentVersion: decisionVersion,
      signatures,
      signaturesCount: sigCount,
      updatedBy: adminProfile.uid,
      updatedByName: adminProfile.displayName,
      updatedAt: FieldValue.serverTimestamp()
    };

    tx.set(evalRef, evalDoc);

    // Append-only immutable approval record
    tx.set(approvalRef, {
      approvalId: approvalRef.id,
      interviewId,
      candidateId: interview.candidateId,
      decisionVersion,
      adminUid: adminProfile.uid,
      adminName: adminProfile.displayName,
      adminRole: adminProfile.role,
      adminTitle: adminProfile.title || (adminProfile.role === 'ceo' ? 'CEO – Vyronix Labs' : 'Co-Founder – Vyronix Labs'),
      decision: finalDecision,
      approvalMode,
      approvalStatusAfter: approvalStatus,
      signatureText,
      signatureDataUrl: signatureDataUrl || null,
      evaluationSnapshot: {
        ratings,
        notes,
        finalRemarks
      },
      signedAt: FieldValue.serverTimestamp()
    });

    tx.update(candRef, {
      evaluationStatus: approvalStatus === 'approved' ? 'finalized' : 'awaiting_co_signature',
      finalDecision,
      approvalMode,
      approvalStatus,
      signaturesCount: sigCount,
      decisionVersion,
      updatedAt: FieldValue.serverTimestamp()
    });

    return { decisionVersion, approvalStatus, sigCount };
  });

  await logEvent({
    interviewId,
    candidateId: interview.candidateId,
    eventType: 'evaluation_signed',
    category: 'evaluation',
    severity: 'info',
    source: 'admin_issued',
    description: `${adminProfile.displayName} (${adminProfile.role.toUpperCase()}) signed evaluation v${txResult.decisionVersion} with decision: ${finalDecision} (${txResult.approvalStatus}).`,
    metadata: {
      decisionVersion: txResult.decisionVersion,
      finalDecision,
      approvalMode,
      approvalStatus: txResult.approvalStatus
    }
  });

  await notifyAdmins({
    type: 'evaluation_signed',
    title: txResult.approvalStatus === 'approved' ? `Final Decision Approved: ${finalDecision}` : 'Co-Signature Requested',
    message: `${adminProfile.displayName} electronically signed decision "${finalDecision}" for ${interview.candidateName} (v${txResult.decisionVersion}).`,
    interviewId,
    candidateId: interview.candidateId,
    severity: 'info'
  });

  return {
    ok: true,
    approvalId: approvalRef.id,
    decisionVersion: txResult.decisionVersion,
    approvalStatus: txResult.approvalStatus,
    signaturesCount: txResult.sigCount
  };
});
