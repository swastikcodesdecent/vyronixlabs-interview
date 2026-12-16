/**
 * VYRONIX INTERVIEWOS — Direct Firebase SDK Fallback Handler
 * Automatically activates if Cloud Functions are not yet deployed on the Firebase project
 * (e.g., before `firebase deploy --only functions` or on Spark plan), enforcing identical
 * workflows via Firestore Security Rules and Firebase Auth.
 */
(function (global) {
  'use strict';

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

  function sanitizeText(value, maxLen = 500) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  }

  async function sha256Hex(str) {
    const data = new TextEncoder().encode(String(str));
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  function generateSecureToken() {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function generateInterviewId() {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const bytes = new Uint8Array(3);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    return `INT-${y}${m}${d}-${hex}`;
  }

  async function getCurrentAdminProfile() {
    const { auth, db } = global.VyronixFirebase;
    const user = auth.currentUser;
    if (!user || !user.email) throw new Error('Administrator authentication required.');
    const meta = PRE_AUTHORIZED_ADMINS[user.email.toLowerCase()];
    if (!meta) throw new Error('Unauthorized account.');
    const docRef = db.collection('adminUsers').doc(user.uid);
    const snap = await docRef.get();
    if (snap.exists) return snap.data();
    const profile = {
      uid: user.uid,
      email: user.email.toLowerCase(),
      displayName: user.displayName || meta.displayName,
      role: meta.role,
      title: meta.title,
      signatureName: user.displayName || meta.displayName,
      passwordInitialized: true,
      updatedAt: global.VyronixFirebase.serverTimestamp()
    };
    await docRef.set(profile, { merge: true });
    return profile;
  }

  async function ensureActiveTerms() {
    const { db, serverTimestamp } = global.VyronixFirebase;
    const snap = await db.collection('termsAndConditions').where('isActive', '==', true).limit(1).get();
    if (!snap.empty) {
      const existing = snap.docs[0].data();
      if (!existing.content || !existing.content.includes('PLACEHOLDER v1.0')) {
        return existing;
      }
    }
    const doc = {
      version: 'v1.0',
      title: DEFAULT_TERMS_TITLE,
      content: DEFAULT_TERMS_CONTENT,
      isActive: true,
      updatedBy: 'system',
      updatedByName: 'Vyronix Labs System',
      updatedAt: serverTimestamp()
    };
    try {
      await db.collection('termsAndConditions').doc('v1.0').set(doc);
    } catch (e) { /* candidate read-only fallback */ }
    return doc;
  }

  async function logEvent({ interviewId, candidateId, eventType, category = 'session', severity = 'info', source = 'system_detected', description = '', metadata = {} }) {
    const { db, serverTimestamp } = global.VyronixFirebase;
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
      timestamp: serverTimestamp()
    });
    return ref.id;
  }

  async function notifyAdmins({ type, title, message, interviewId = null, candidateId = null, severity = 'info' }) {
    const { db, serverTimestamp } = global.VyronixFirebase;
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
      createdAt: serverTimestamp()
    });
  }

  const handlers = {
    async checkAdminAccountStatus(data) {
      const { db } = global.VyronixFirebase;
      const email = sanitizeText(data && data.email, 160).toLowerCase();
      const meta = PRE_AUTHORIZED_ADMINS[email];
      if (!meta) return { authorized: false, passwordSet: false };
      try {
        const snap = await db.collection('adminActivationStatus').doc(meta.role).get();
        return {
          authorized: true,
          passwordSet: snap.exists && snap.data().activated === true,
          role: meta.role,
          title: meta.title
        };
      } catch (err) {
        return { authorized: true, passwordSet: false, role: meta.role, title: meta.title };
      }
    },

    async claimAdminFirstPassword(data) {
      const { auth, db, serverTimestamp } = global.VyronixFirebase;
      const email = sanitizeText(data && data.email, 160).toLowerCase();
      const password = typeof (data && data.password) === 'string' ? data.password : '';
      const meta = PRE_AUTHORIZED_ADMINS[email];
      if (!meta) throw new Error('This email is not an authorized Vyronix Labs administrator account.');
      if (password.length < 8) throw new Error('Password must be at least 8 characters long.');

      let alreadyActivated = false;
      try {
        const statusSnap = await db.collection('adminActivationStatus').doc(meta.role).get();
        alreadyActivated = statusSnap.exists && statusSnap.data().activated === true;
      } catch (err) {
        if (err && err.code === 'permission-denied') {
          throw new Error('Firestore permission denied on adminActivationStatus. Please publish the latest firestore.rules in Firebase Console -> Firestore Database -> Rules.');
        }
      }

      if (alreadyActivated) {
        throw new Error('Permanent password has already been set for this account. Please sign in normally.');
      }

      let cred;
      try {
        cred = await auth.createUserWithEmailAndPassword(email, password);
      } catch (err) {
        if (err.code === 'auth/email-already-in-use') {
          try {
            cred = await auth.signInWithEmailAndPassword(email, password);
          } catch (signInErr) {
            throw new Error('This account already has a password set. Enter the correct password or click Reset password.');
          }
        } else {
          throw err;
        }
      }

      await cred.user.updateProfile({ displayName: meta.displayName });
      // Ensure Firestore SDK attaches the fresh auth token immediately
      await cred.user.getIdToken(true);

      try {
        const adminRef = db.collection('adminUsers').doc(cred.user.uid);
        const existingAdmin = await adminRef.get();
        if (!existingAdmin.exists) {
          await adminRef.set({
            uid: cred.user.uid,
            email,
            displayName: meta.displayName,
            role: meta.role,
            title: meta.title,
            signatureName: meta.displayName,
            passwordInitialized: true,
            updatedAt: serverTimestamp()
          });
        }

        const lockRef = db.collection('adminActivationStatus').doc(meta.role);
        const lockSnap = await lockRef.get();
        if (!lockSnap.exists) {
          await lockRef.set({
            activated: true,
            role: meta.role,
            activatedAt: serverTimestamp()
          });
        }
      } catch (err) {
        if (err && err.code === 'permission-denied') {
          throw new Error('Firestore permission denied. Please publish the updated firestore.rules in Firebase Console -> Firestore Database -> Rules.');
        }
        throw err;
      }

      return { ok: true, role: meta.role, alreadySignedIn: true };
    },

    async seedDefaultData() {
      const adminProfile = await getCurrentAdminProfile();
      const terms = await ensureActiveTerms();
      const { db, serverTimestamp } = global.VyronixFirebase;
      const settingsRef = db.collection('systemSettings').doc('general');
      const snap = await settingsRef.get();
      if (!snap.exists) {
        await settingsRef.set({
          defaultExpiryHours: 48,
          defaultDurationMinutes: 45,
          defaultFinalMessage: DEFAULT_FINAL_MESSAGE,
          updatedBy: adminProfile.uid,
          updatedAt: serverTimestamp()
        });
      }
      return { ok: true, termsVersion: terms.version };
    },

    async createInterview(data) {
      const adminProfile = await getCurrentAdminProfile();
      const { db, serverTimestamp } = global.VyronixFirebase;
      const { Timestamp, FieldValue } = global.firebase.firestore;

      const candidateName = sanitizeText(data.candidateName, 120);
      const candidateEmail = sanitizeText(data.candidateEmail, 160).toLowerCase();
      const candidatePhone = sanitizeText(data.candidatePhone, 40);
      const position = sanitizeText(data.position, 120);
      const department = sanitizeText(data.department, 100);
      const scheduledDate = sanitizeText(data.scheduledDate, 20);
      const scheduledTime = sanitizeText(data.scheduledTime, 20);
      const durationMinutes = Math.min(Math.max(parseInt(data.durationMinutes, 10) || 45, 10), 240);
      const interviewType = ['Technical', 'HR', 'General', 'Other'].includes(data.interviewType) ? data.interviewType : 'Technical';
      const instructions = sanitizeText(data.instructions, 2000);
      const expiryHours = Math.min(Math.max(parseInt(data.expiryHours, 10) || 48, 1), 720);

      if (!candidateName || !candidateEmail || !candidatePhone || !position || !department || !scheduledDate || !scheduledTime) {
        throw new Error('All required candidate and schedule fields must be provided.');
      }

      const scheduledDateObj = new Date(`${scheduledDate}T${scheduledTime}:00`);
      if (Number.isNaN(scheduledDateObj.getTime())) throw new Error('Invalid interview date or time.');

      const interviewId = generateInterviewId();
      const candidateId = `CAND-${(await sha256Hex(candidateEmail)).slice(0, 12).toUpperCase()}`;
      const rawToken = generateSecureToken();
      const tokenHash = await sha256Hex(rawToken);
      const tokenExpiryMs = Date.now() + expiryHours * 3600 * 1000;
      const tokenExpiry = Timestamp.fromMillis(tokenExpiryMs);

      const batch = db.batch();
      const intRef = db.collection('interviews').doc(interviewId);
      batch.set(intRef, {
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      batch.set(intRef.collection('private').doc('access'), {
        token: rawToken,
        tokenHash,
        updatedAt: serverTimestamp()
      });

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
        createdAt: serverTimestamp()
      });

      const candRef = db.collection('candidates').doc(candidateId);
      const candSnap = await candRef.get();
      if (candSnap.exists) {
        batch.update(candRef, {
          fullName: candidateName,
          phone: candidatePhone,
          latestPosition: position,
          department,
          latestInterviewId: interviewId,
          latestInterviewDate: scheduledDate,
          latestStatus: 'scheduled',
          interviewIds: FieldValue.arrayUnion(interviewId),
          updatedAt: serverTimestamp()
        });
      } else {
        batch.set(candRef, {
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
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }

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
        updatedAt: serverTimestamp()
      });

      await batch.commit();

      await logEvent({
        interviewId,
        candidateId,
        eventType: 'interview_created',
        category: 'admin',
        severity: 'info',
        source: 'admin_issued',
        description: `Interview scheduled for ${candidateName} (${position}) by ${adminProfile.displayName}`
      });

      await notifyAdmins({
        type: 'interview_created',
        title: 'New Interview Scheduled',
        message: `${adminProfile.displayName} scheduled a ${interviewType} interview with ${candidateName} for ${position}.`,
        interviewId,
        candidateId,
        severity: 'info'
      });

      return { interviewId, candidateId, token: rawToken, tokenExpiryMs };
    },

    async manageInterviewSchedule(data) {
      const adminProfile = await getCurrentAdminProfile();
      const { db, serverTimestamp } = global.VyronixFirebase;
      const { Timestamp } = global.firebase.firestore;
      const interviewId = sanitizeText(data.interviewId, 60);
      const action = sanitizeText(data.action, 40);

      const intRef = db.collection('interviews').doc(interviewId);
      const snap = await intRef.get();
      if (!snap.exists) throw new Error('Interview not found.');
      const interview = snap.data();

      if (action === 'reschedule') {
        const scheduledDate = sanitizeText(data.scheduledDate, 20);
        const scheduledTime = sanitizeText(data.scheduledTime, 20);
        const durationMinutes = Math.min(Math.max(parseInt(data.durationMinutes, 10) || interview.durationMinutes, 10), 240);
        const expiryHours = Math.min(Math.max(parseInt(data.expiryHours, 10) || interview.expiryHours || 48, 1), 720);
        const scheduledDateObj = new Date(`${scheduledDate}T${scheduledTime}:00`);
        const newExpiry = Timestamp.fromMillis(Date.now() + expiryHours * 3600 * 1000);

        const batch = db.batch();
        batch.update(intRef, {
          scheduledDate, scheduledTime, scheduledAt: Timestamp.fromDate(scheduledDateObj),
          durationMinutes, tokenExpiry: newExpiry, expiryHours, updatedAt: serverTimestamp()
        });
        batch.update(db.collection('interviewTokens').doc(interview.tokenHash), {
          scheduledDate, scheduledTime, durationMinutes, tokenExpiry: newExpiry
        });
        batch.update(db.collection('interviewSessions').doc(interviewId), {
          scheduledDate, scheduledTime, scheduledAt: Timestamp.fromDate(scheduledDateObj),
          durationMinutes, updatedAt: serverTimestamp()
        });
        batch.update(db.collection('candidates').doc(interview.candidateId), {
          latestInterviewDate: scheduledDate, updatedAt: serverTimestamp()
        });
        await batch.commit();
        return { ok: true, action: 'rescheduled' };
      }

      if (action === 'cancel') {
        const reason = sanitizeText(data.reason, 300) || 'Cancelled by administrator.';
        const batch = db.batch();
        batch.update(intRef, {
          status: 'cancelled', tokenRevoked: true, cancelReason: reason,
          cancelledBy: adminProfile.uid, updatedAt: serverTimestamp()
        });
        batch.update(db.collection('interviewTokens').doc(interview.tokenHash), { revoked: true });
        batch.update(db.collection('interviewSessions').doc(interviewId), {
          status: 'cancelled', endTimestamp: serverTimestamp(),
          finalMessage: 'This interview session has been cancelled by Vyronix Labs.', updatedAt: serverTimestamp()
        });
        batch.update(db.collection('candidates').doc(interview.candidateId), {
          latestStatus: 'cancelled', updatedAt: serverTimestamp()
        });
        await batch.commit();
        return { ok: true, action: 'cancelled' };
      }

      if (action === 'revokeAndRegenerate') {
        const expiryHours = Math.min(Math.max(parseInt(data.expiryHours, 10) || interview.expiryHours || 48, 1), 720);
        const newToken = generateSecureToken();
        const newHash = await sha256Hex(newToken);
        const newExpiryMs = Date.now() + expiryHours * 3600 * 1000;
        const newExpiry = Timestamp.fromMillis(newExpiryMs);

        const batch = db.batch();
        batch.update(db.collection('interviewTokens').doc(interview.tokenHash), { revoked: true });
        batch.set(db.collection('interviewTokens').doc(newHash), {
          interviewId, candidateId: interview.candidateId, candidateName: interview.candidateName,
          position: interview.position, department: interview.department,
          scheduledDate: interview.scheduledDate, scheduledTime: interview.scheduledTime,
          durationMinutes: interview.durationMinutes, interviewType: interview.interviewType,
          instructions: interview.instructions || '', revoked: false, tokenExpiry: newExpiry, createdAt: serverTimestamp()
        });
        batch.update(intRef, {
          tokenHash: newHash, tokenPrefix: newToken.slice(0, 6), tokenExpiry: newExpiry,
          tokenRevoked: false, expiryHours, updatedAt: serverTimestamp()
        });
        batch.set(intRef.collection('private').doc('access'), { token: newToken, tokenHash: newHash, updatedAt: serverTimestamp() });
        batch.update(db.collection('interviewSessions').doc(interviewId), { tokenHash: newHash, updatedAt: serverTimestamp() });
        await batch.commit();
        return { ok: true, token: newToken, tokenExpiryMs: newExpiryMs };
      }

      throw new Error('Unsupported schedule action.');
    },

    async validateCandidateToken(data) {
      const { auth, db, serverTimestamp } = global.VyronixFirebase;
      const rawToken = sanitizeText(data && data.token, 128);
      if (!rawToken || rawToken.length < 16) throw new Error('Invalid or missing interview access token.');

      // Ensure authenticated session for Firestore rules (Anonymous Auth if not signed in)
      if (!auth.currentUser) {
        try {
          await auth.signInAnonymously();
        } catch (err) {
          throw new Error('Enable Anonymous sign-in in Firebase Console -> Authentication -> Sign-in method (or deploy Cloud Functions) for candidate portal access.');
        }
      }

      const tokenHash = await sha256Hex(rawToken);
      const tokenSnap = await db.collection('interviewTokens').doc(tokenHash).get();
      if (!tokenSnap.exists) throw new Error('This interview link is invalid or does not exist.');

      const tokenData = tokenSnap.data();
      if (tokenData.revoked) throw new Error('This interview link has been revoked or already concluded.');
      if (tokenData.tokenExpiry && tokenData.tokenExpiry.toMillis() < Date.now()) {
        throw new Error('This interview link has expired. Please contact Vyronix Labs recruitment.');
      }

      const interviewId = tokenData.interviewId;
      const sessionRef = db.collection('interviewSessions').doc(interviewId);

      // Bind this candidate's auth.uid to the session using tokenHash proof
      try {
        await sessionRef.update({
          candidateAuthUid: auth.currentUser.uid,
          tokenHashProof: tokenHash,
          updatedAt: serverTimestamp()
        });
      } catch (e) {
        // Ignore only if this user already has read access (e.g. admin testing or already bound)
      }

      const [sessionSnap, sigSnap, terms] = await Promise.all([
        sessionRef.get(),
        db.collection('candidateSignatures').doc(interviewId).get(),
        ensureActiveTerms()
      ]);

      if (!sessionSnap.exists) throw new Error('Interview session not found.');
      const sessionData = sessionSnap.data();
      if (sessionData.status === 'cancelled') throw new Error('This interview session has been cancelled.');
      if (sessionData.status === 'completed') throw new Error('This interview session has already been completed.');

      if (sessionData.status === 'waiting') {
        await sessionRef.update({ status: 'verified', updatedAt: serverTimestamp() }).catch(() => {});
        sessionData.status = 'verified';
      }

      return {
        customToken: null,
        interview: {
          interviewId,
          candidateId: tokenData.candidateId,
          candidateName: tokenData.candidateName,
          position: tokenData.position,
          department: tokenData.department,
          scheduledDate: tokenData.scheduledDate,
          scheduledTime: tokenData.scheduledTime,
          durationMinutes: tokenData.durationMinutes,
          interviewType: tokenData.interviewType,
          instructions: tokenData.instructions || '',
          status: sessionData.status
        },
        session: {
          status: sessionData.status,
          termsSigned: !!sessionData.termsSigned,
          termsVersion: sessionData.termsVersion || null,
          warningCount: sessionData.warningCount || 0,
          warningThresholdReached: !!sessionData.warningThresholdReached,
          finalMessage: sessionData.finalMessage || DEFAULT_FINAL_MESSAGE
        },
        terms: { version: terms.version, title: terms.title, content: terms.content },
        existingSignature: sigSnap.exists ? {
          legalName: sigSnap.data().legalName,
          termsVersion: sigSnap.data().termsVersion,
          signatureDataUrl: sigSnap.data().signatureDataUrl,
          signedAtMs: sigSnap.data().signedAt ? sigSnap.data().signedAt.toMillis() : Date.now()
        } : null
      };
    },

    async submitCandidateTerms(data) {
      const { db, serverTimestamp } = global.VyronixFirebase;
      const interviewId = sanitizeText(data && data.interviewId, 60);
      const legalName = sanitizeText(data.legalName, 140);
      const termsVersion = sanitizeText(data.termsVersion, 32);
      const signatureDataUrl = typeof data.signatureDataUrl === 'string' ? data.signatureDataUrl : '';
      if (!legalName || !termsVersion || !data.agreed || !data.scrolledConfirmed || !signatureDataUrl.startsWith('data:image/png;base64,')) {
        throw new Error('Complete all Terms & Conditions signature requirements.');
      }

      const sessionRef = db.collection('interviewSessions').doc(interviewId);
      const sessSnap = await sessionRef.get();
      if (!sessSnap.exists) throw new Error('Session not found.');
      const sess = sessSnap.data();

      await db.collection('candidateSignatures').doc(interviewId).set({
        interviewId,
        candidateId: sess.candidateId,
        legalName,
        signatureDataUrl,
        termsVersion,
        agreed: true,
        userAgent: navigator.userAgent.slice(0, 240),
        signedAt: serverTimestamp()
      });

      await sessionRef.update({
        termsSigned: true,
        termsVersion,
        status: sess.status === 'live' ? 'live' : 'terms_signed',
        updatedAt: serverTimestamp()
      });

      await logEvent({
        interviewId,
        candidateId: sess.candidateId,
        eventType: 'terms_signed',
        category: 'session',
        severity: 'info',
        source: 'candidate_action',
        description: `${legalName} signed Terms & Conditions (${termsVersion}).`
      });

      return { ok: true, signedAtMs: Date.now(), termsVersion };
    },

    async updateCandidateStage(data) {
      const { db, serverTimestamp } = global.VyronixFirebase;
      const interviewId = sanitizeText(data && data.interviewId, 60);
      const stage = sanitizeText(data && data.stage, 40);
      const sessionRef = db.collection('interviewSessions').doc(interviewId);
      const snap = await sessionRef.get();
      if (!snap.exists) throw new Error('Session not found.');
      const sess = snap.data();

      if (stage === 'live') {
        const updatePayload = {
          status: 'live',
          cameraStatus: sanitizeText(data.cameraStatus || 'connected', 24),
          screenShareStatus: sanitizeText(data.screenShareStatus || 'connected', 24),
          connectionStatus: 'connected',
          fullscreenActive: Boolean(data.fullscreenActive),
          tabVisible: true,
          windowFocused: true,
          updatedAt: serverTimestamp()
        };
        if (!sess.joinTimestamp) {
          updatePayload.joinTimestamp = serverTimestamp();
          updatePayload.startedAt = serverTimestamp();
        }
        await sessionRef.update(updatePayload);

        if (!sess.joinTimestamp) {
          await logEvent({
            interviewId,
            candidateId: sess.candidateId,
            eventType: 'candidate_joined',
            category: 'session',
            severity: 'info',
            source: 'candidate_action',
            description: `${sess.candidateName} joined the live interview room.`
          });
          await notifyAdmins({
            type: 'candidate_joined',
            title: 'Candidate Joined Live Interview',
            message: `${sess.candidateName} (${sess.position}) is now live and awaiting interviewers.`,
            interviewId,
            candidateId: sess.candidateId,
            severity: 'info'
          });
        }
        return { ok: true, status: 'live' };
      }
      return { ok: true, status: stage };
    },

    async reportMonitoringEvent(data) {
      const { auth, db, serverTimestamp } = global.VyronixFirebase;
      const interviewId = sanitizeText(data && data.interviewId, 60);
      const eventType = sanitizeText(data && data.eventType, 50);
      const details = sanitizeText(data && data.details, 300);

      const isAdminActor = auth.currentUser && auth.currentUser.email && PRE_AUTHORIZED_ADMINS[auth.currentUser.email.toLowerCase()];
      const warningTriggers = new Set(['fullscreen_exit', 'tab_switch', 'window_blur', 'admin_warning']);

      const sessionRef = db.collection('interviewSessions').doc(interviewId);
      const result = await db.runTransaction(async (tx) => {
        const snap = await tx.get(sessionRef);
        if (!snap.exists) throw new Error('Session not found.');
        const sess = snap.data();
        if (sess.status !== 'live') return { ignored: true, warningCount: sess.warningCount || 0, warningThresholdReached: !!sess.warningThresholdReached };

        const nowMs = Date.now();
        const lastMap = Object.assign({}, sess.lastWarningByType || {});
        let newCount = sess.warningCount || 0;
        let warningIssued = false;
        let deduplicated = false;

        if (warningTriggers.has(eventType)) {
          const lastGroup = Math.max(lastMap.tab_switch || 0, lastMap.window_blur || 0);
          const lastSpecific = (eventType === 'tab_switch' || eventType === 'window_blur') ? lastGroup : (lastMap[eventType] || 0);
          if (!isAdminActor && nowMs - lastSpecific < 2500) {
            deduplicated = true;
          } else {
            newCount += 1;
            warningIssued = true;
            lastMap[eventType] = nowMs;
          }
        }

        const thresholdReached = newCount >= 3;
        const justReachedThreshold = thresholdReached && !sess.warningThresholdReached;
        const updates = {
          warningCount: newCount,
          warningThresholdReached: thresholdReached,
          lastWarningByType: lastMap,
          updatedAt: serverTimestamp()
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
        return {
          ignored: false, deduplicated, warningIssued, warningCount: newCount,
          warningThresholdReached: thresholdReached, justReachedThreshold,
          candidateId: sess.candidateId, candidateName: sess.candidateName
        };
      });

      if (result.ignored || result.deduplicated) return result;

      const severity = result.justReachedThreshold || eventType === 'screen_share_stopped' || eventType === 'camera_disconnected'
        ? 'critical' : warningTriggers.has(eventType) ? 'warning' : 'info';

      await logEvent({
        interviewId,
        candidateId: result.candidateId,
        eventType,
        category: eventType.includes('camera') || eventType.includes('screen') || eventType.includes('network') ? 'media' : 'integrity',
        severity,
        source: isAdminActor ? 'admin_issued' : 'system_detected',
        description: details || `Event: ${eventType}`
      });

      if (result.justReachedThreshold || result.warningIssued || severity === 'critical') {
        await notifyAdmins({
          type: eventType,
          title: result.justReachedThreshold ? 'Maximum Warning Limit Reached (3/3)' : `Session Alert (${result.warningCount}/3)`,
          message: `${result.candidateName}: ${details || eventType}`,
          interviewId,
          candidateId: result.candidateId,
          severity
        });
      }

      return result;
    },

    async sendQuestionAction(data) {
      const { db, serverTimestamp } = global.VyronixFirebase;
      const interviewId = sanitizeText(data && data.interviewId, 60);
      const action = sanitizeText(data && data.action, 30);

      if (action === 'markSeen') {
        const questionId = sanitizeText(data.questionId, 80);
        if (!questionId) return { ok: false };
        await db.collection('interviewQuestions').doc(questionId).update({
          deliveryStatus: 'seen',
          seenByCandidateAt: serverTimestamp()
        });
        return { ok: true };
      }

      const adminProfile = await getCurrentAdminProfile();
      const sessionRef = db.collection('interviewSessions').doc(interviewId);
      const sessSnap = await sessionRef.get();
      if (!sessSnap.exists) throw new Error('Session not found.');
      const sess = sessSnap.data();

      if (action === 'send') {
        const content = sanitizeText(data.content, 3000);
        if (!content) throw new Error('Question text cannot be empty.');
        const qRef = db.collection('interviewQuestions').doc();
        const batch = db.batch();
        batch.set(qRef, {
          questionId: qRef.id, interviewId, candidateId: sess.candidateId, content,
          status: 'active', deliveryStatus: 'delivered', sentBy: adminProfile.uid,
          sentByName: adminProfile.displayName, sentByRole: adminProfile.role,
          sentAt: serverTimestamp(), withdrawnAt: null, seenByCandidateAt: null
        });
        batch.update(sessionRef, {
          currentQuestionId: qRef.id, currentQuestionText: content,
          currentQuestionStatus: 'delivered', currentQuestionSentBy: adminProfile.displayName,
          updatedAt: serverTimestamp()
        });
        await batch.commit();
        return { ok: true, questionId: qRef.id };
      }

      if (action === 'withdraw') {
        const questionId = sanitizeText(data.questionId, 80) || sess.currentQuestionId;
        if (!questionId) throw new Error('No active question to withdraw.');
        const batch = db.batch();
        batch.update(db.collection('interviewQuestions').doc(questionId), {
          status: 'withdrawn', deliveryStatus: 'withdrawn', withdrawnBy: adminProfile.uid, withdrawnAt: serverTimestamp()
        });
        if (sess.currentQuestionId === questionId) {
          batch.update(sessionRef, {
            currentQuestionId: null, currentQuestionText: null,
            currentQuestionStatus: 'withdrawn', updatedAt: serverTimestamp()
          });
        }
        await batch.commit();
        return { ok: true };
      }
      throw new Error('Unsupported question action.');
    },

    async sendAdminAnnouncement(data) {
      const adminProfile = await getCurrentAdminProfile();
      const { db, serverTimestamp } = global.VyronixFirebase;
      const interviewId = sanitizeText(data && data.interviewId, 60);
      const message = sanitizeText(data && data.message, 500);
      if (!interviewId || !message) throw new Error('Interview ID and announcement message are required.');

      const announcementId = String(Date.now());
      await db.collection('interviewSessions').doc(interviewId).update({
        currentAnnouncement: {
          id: announcementId, text: message, sentBy: adminProfile.displayName,
          sentByRole: adminProfile.role, sentAtMs: Date.now()
        },
        updatedAt: serverTimestamp()
      });
      return { ok: true, announcementId };
    },

    async endInterview(data) {
      const adminProfile = await getCurrentAdminProfile();
      const { db, serverTimestamp } = global.VyronixFirebase;
      const interviewId = sanitizeText(data && data.interviewId, 60);
      const reason = sanitizeText(data && data.reason, 400);
      const finalMessage = sanitizeText(data && data.finalMessage, 1500) || DEFAULT_FINAL_MESSAGE;

      const intRef = db.collection('interviews').doc(interviewId);
      const intSnap = await intRef.get();
      if (!intSnap.exists) throw new Error('Interview not found.');
      const interview = intSnap.data();

      const sessSnap = await db.collection('interviewSessions').doc(interviewId).get();
      const warnCount = sessSnap.exists ? (sessSnap.data().warningCount || 0) : 0;

      const batch = db.batch();
      batch.update(intRef, {
        status: 'completed', tokenRevoked: true, endReason: reason, finalMessage,
        endedBy: adminProfile.uid, endedByName: adminProfile.displayName,
        endedAt: serverTimestamp(), updatedAt: serverTimestamp()
      });
      if (interview.tokenHash) {
        batch.update(db.collection('interviewTokens').doc(interview.tokenHash), { revoked: true });
      }
      batch.update(db.collection('interviewSessions').doc(interviewId), {
        status: 'completed', endTimestamp: serverTimestamp(), endReason: reason,
        finalMessage, endedByName: adminProfile.displayName,
        cameraStatus: 'disconnected', screenShareStatus: 'stopped',
        connectionStatus: 'offline', updatedAt: serverTimestamp()
      });
      batch.update(db.collection('candidates').doc(interview.candidateId), {
        latestStatus: 'completed', warningCount: warnCount, updatedAt: serverTimestamp()
      });
      await batch.commit();

      await logEvent({
        interviewId, candidateId: interview.candidateId, eventType: 'interview_ended',
        category: 'session', severity: 'info', source: 'admin_issued',
        description: `Interview concluded by ${adminProfile.displayName}. Reason: ${reason}`
      });
      return { ok: true };
    },

    async submitEvaluationAndSign(data) {
      const adminProfile = await getCurrentAdminProfile();
      const { db, serverTimestamp } = global.VyronixFirebase;
      const interviewId = sanitizeText(data && data.interviewId, 60);
      const finalDecision = sanitizeText(data && data.finalDecision, 50);
      const approvalMode = data && data.approvalMode === 'dual' ? 'dual' : 'single';
      const notes = sanitizeText(data && data.notes, 4000);
      const finalRemarks = sanitizeText(data && data.finalRemarks, 2000);
      const signatureText = sanitizeText(data && data.signatureText, 140);
      const signatureDataUrl = typeof data.signatureDataUrl === 'string' ? data.signatureDataUrl : '';

      const intSnap = await db.collection('interviews').doc(interviewId).get();
      if (!intSnap.exists) throw new Error('Interview not found.');
      const interview = intSnap.data();

      const evalRef = db.collection('evaluations').doc(interviewId);
      const approvalRef = db.collection('finalApprovals').doc();
      const candRef = db.collection('candidates').doc(interview.candidateId);

      const txResult = await db.runTransaction(async (tx) => {
        const existingSnap = await tx.get(evalRef);
        const existing = existingSnap.exists ? existingSnap.data() : null;

        let decisionVersion = 1;
        let signatures = {};
        if (existing) {
          const samePending = existing.finalDecision === finalDecision && existing.approvalMode === approvalMode && existing.approvalStatus !== 'approved';
          if (samePending) {
            decisionVersion = existing.currentVersion || 1;
            signatures = Object.assign({}, existing.signatures || {});
          } else {
            decisionVersion = (existing.currentVersion || 1) + 1;
          }
        }

        signatures[adminProfile.role] = {
          adminUid: adminProfile.uid, adminName: adminProfile.displayName,
          adminRole: adminProfile.role, adminTitle: adminProfile.title,
          decision: finalDecision, signatureText, signatureDataUrl: signatureDataUrl || null,
          signedAtMs: Date.now()
        };

        const sigCount = Object.keys(signatures).length;
        const approvalStatus = approvalMode === 'single'
          ? (sigCount >= 1 ? 'approved' : 'pending')
          : (signatures.ceo && signatures.cofounder ? 'approved' : 'partial');

        tx.set(evalRef, {
          interviewId, candidateId: interview.candidateId, candidateName: interview.candidateName,
          candidateEmail: interview.candidateEmail, position: interview.position,
          department: interview.department, ratings: data.ratings, notes, finalRemarks,
          finalDecision, approvalMode, approvalStatus, currentVersion: decisionVersion,
          signatures, signaturesCount: sigCount, updatedBy: adminProfile.uid,
          updatedByName: adminProfile.displayName, updatedAt: serverTimestamp()
        });

        tx.set(approvalRef, {
          approvalId: approvalRef.id, interviewId, candidateId: interview.candidateId,
          decisionVersion, adminUid: adminProfile.uid, adminName: adminProfile.displayName,
          adminRole: adminProfile.role, adminTitle: adminProfile.title, decision: finalDecision,
          approvalMode, approvalStatusAfter: approvalStatus, signatureText,
          signatureDataUrl: signatureDataUrl || null,
          evaluationSnapshot: { ratings: data.ratings, notes, finalRemarks },
          signedAt: serverTimestamp()
        });

        tx.update(candRef, {
          evaluationStatus: approvalStatus === 'approved' ? 'finalized' : 'awaiting_co_signature',
          finalDecision, approvalMode, approvalStatus, signaturesCount: sigCount,
          decisionVersion, updatedAt: serverTimestamp()
        });

        return { decisionVersion, approvalStatus, sigCount };
      });

      return { ok: true, approvalId: approvalRef.id, ...txResult };
    }
  };

  global.VyronixFallback = {
    async handle(name, payload) {
      if (!handlers[name]) throw new Error(`Unsupported operation: ${name}`);
      return handlers[name](payload || {});
    }
  };
})(window);
