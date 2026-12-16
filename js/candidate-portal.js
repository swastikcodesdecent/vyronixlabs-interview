/**
 * VYRONIX INTERVIEWOS — Candidate Interview Portal Controller
 * Stages: Token Verification -> Terms & Signature -> Device/Screen Check -> Live Interview -> Concluded
 */
(function (global) {
  'use strict';

  const { auth, db, callFunction } = global.VyronixFirebase;
  const { escapeHtml, formatDurationSeconds, showToast, generateSignedAgreementPdf, refreshIcons, initTheme } = global.VyronixUI;

  let interviewData = null;
  let termsData = null;
  let signatureRecord = null;
  let cameraStream = null;
  let screenStream = null;
  let broadcaster = null;
  let monitor = null;
  let timerInterval = null;
  let lastAnnounceId = null;
  let lastKnownWarningCount = 0;

  function extractToken() {
    const params = new URLSearchParams(global.location.search);
    if (params.get('token')) return params.get('token').trim();
    const match = global.location.pathname.match(/\/join\/([^/?#]+)/);
    return match ? decodeURIComponent(match[1]).trim() : '';
  }

  function showStage(stageNum) {
    ['loading', 'error', '1', '2', '3', '4', 'concluded'].forEach((id) => {
      const el = document.getElementById(`stage-${id}`);
      if (el) el.classList.toggle('hidden', id !== String(stageNum));
    });

    const stepper = document.getElementById('candidate-stepper');
    const mainEl = document.getElementById('candidate-main-container');
    if (stepper) stepper.classList.toggle('hidden', stageNum === 'error' || stageNum === 'concluded');
    if (mainEl) mainEl.classList.toggle('live-wide', String(stageNum) === '4');

    const numeric = parseInt(stageNum, 10);
    if (!Number.isNaN(numeric)) {
      document.querySelectorAll('.step-pill').forEach((pill) => {
        const step = parseInt(pill.getAttribute('data-step'), 10);
        pill.classList.toggle('active', step === numeric);
        pill.classList.toggle('done', step < numeric);
      });
    }
    refreshIcons();
  }

  function showFatalError(title, message) {
    document.getElementById('fatal-error-title').textContent = title;
    document.getElementById('fatal-error-message').textContent = message;
    showStage('error');
  }

  function checkDeviceEnvironmentBanner() {
    const isSmallOrTouch = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || global.innerWidth < 768;
    const banner = document.getElementById('mobile-device-notice');
    if (banner) banner.classList.toggle('hidden', !isSmallOrTouch);
  }

  // -------------------------------------------------------------------------
  // Stage 2: Terms Scroll & Signature Pad
  // -------------------------------------------------------------------------
  function setupTermsStage() {
    const scrollBox = document.getElementById('terms-scroll-box');
    const scrollHint = document.getElementById('terms-scroll-status');
    const agreeCheck = document.getElementById('terms-agree-checkbox');
    const legalInput = document.getElementById('terms-legal-name');
    const canvas = document.getElementById('signature-pad');
    const clearBtn = document.getElementById('clear-signature-btn');
    const submitBtn = document.getElementById('submit-terms-btn');
    const downloadPdfBtn = document.getElementById('download-agreement-pdf-btn');

    document.getElementById('terms-title-display').textContent = termsData.title || 'Terms & Conditions';
    document.getElementById('terms-version-badge').textContent = termsData.version || 'v1.0';
    scrollBox.textContent = termsData.content || '';
    legalInput.value = interviewData.candidateName || '';

    let scrolledToBottom = false;
    function verifyScrolled() {
      if (scrollBox.scrollHeight <= scrollBox.clientHeight + 24 ||
          scrollBox.scrollTop + scrollBox.clientHeight >= scrollBox.scrollHeight - 20) {
        scrolledToBottom = true;
        agreeCheck.disabled = false;
        scrollHint.textContent = 'Terms reviewed. You may now accept and sign below.';
        scrollHint.style.color = 'var(--success)';
      }
    }
    scrollBox.addEventListener('scroll', verifyScrolled);
    setTimeout(verifyScrolled, 150);

    // Signature Pad Drawing
    const ctx = canvas.getContext('2d');
    let drawing = false;
    let hasInk = false;

    function resizeCanvas() {
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      canvas.width = rect.width;
      canvas.height = 150;
      ctx.strokeStyle = '#3987F5';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
    resizeCanvas();
    global.addEventListener('resize', () => { if (!hasInk) resizeCanvas(); });

    function getPos(evt) {
      const rect = canvas.getBoundingClientRect();
      const point = evt.touches ? evt.touches[0] : evt;
      return { x: point.clientX - rect.left, y: point.clientY - rect.top };
    }

    function startDraw(e) {
      e.preventDefault();
      if (!hasInk) resizeCanvas();
      ctx.strokeStyle = '#3987F5';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawing = true;
      const pos = getPos(e);
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    }

    function moveDraw(e) {
      if (!drawing) return;
      e.preventDefault();
      const pos = getPos(e);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
      hasInk = true;
    }

    function endDraw() { drawing = false; }

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', moveDraw);
    global.addEventListener('mouseup', endDraw);
    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', moveDraw, { passive: false });
    canvas.addEventListener('touchend', endDraw);

    clearBtn.addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      hasInk = false;
    });

    if (signatureRecord) {
      downloadPdfBtn.classList.remove('hidden');
      document.getElementById('terms-already-signed-banner').classList.remove('hidden');
    }

    downloadPdfBtn.addEventListener('click', () => {
      if (!signatureRecord) return;
      generateSignedAgreementPdf({
        candidateName: interviewData.candidateName,
        position: interviewData.position,
        interviewId: interviewData.interviewId,
        termsVersion: signatureRecord.termsVersion,
        termsContent: termsData.content,
        legalName: signatureRecord.legalName,
        signatureDataUrl: signatureRecord.signatureDataUrl,
        signedAtText: new Date(signatureRecord.signedAtMs || Date.now()).toLocaleString()
      });
    });

    submitBtn.addEventListener('click', async () => {
      if (!scrolledToBottom) {
        showToast({ title: 'Scroll Required', message: 'Please scroll through the complete Terms & Conditions first.', type: 'warning' });
        return;
      }
      if (!agreeCheck.checked) {
        showToast({ title: 'Agreement Required', message: 'Please check the acceptance box to continue.', type: 'warning' });
        return;
      }
      const legalName = legalInput.value.trim();
      if (!legalName) {
        showToast({ title: 'Full Legal Name Required', message: 'Enter your full legal name.', type: 'warning' });
        return;
      }
      if (!hasInk) {
        showToast({ title: 'Signature Required', message: 'Please sign in the electronic signature pad.', type: 'warning' });
        return;
      }

      const dataUrl = canvas.toDataURL('image/png');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Recording Signature...';

      try {
        const res = await callFunction('submitCandidateTerms', {
          interviewId: interviewData.interviewId,
          legalName,
          termsVersion: termsData.version,
          signatureDataUrl: dataUrl,
          agreed: true,
          scrolledConfirmed: true
        });
        signatureRecord = {
          legalName,
          termsVersion: termsData.version,
          signatureDataUrl: dataUrl,
          signedAtMs: res.signedAtMs
        };
        downloadPdfBtn.classList.remove('hidden');
        showToast({ title: 'Agreement Signed', message: 'You can download a PDF copy or proceed to device verification.', type: 'success' });
        setupDeviceStage();
        showStage(3);
      } catch (err) {
        showToast({ title: 'Submission Failed', message: err.message, type: 'danger' });
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i data-lucide="file-check"></i><span>Accept, Sign &amp; Continue</span>';
        refreshIcons(submitBtn);
      }
    });

    document.getElementById('skip-to-devices-btn')?.addEventListener('click', () => {
      setupDeviceStage();
      showStage(3);
    });
  }

  // -------------------------------------------------------------------------
  // Stage 3: 7-Point Device, Permission & Screen-Share Check
  // -------------------------------------------------------------------------
  function setCheckBadge(id, ok, okLabel = 'Ready', failLabel = 'Pending') {
    const el = document.getElementById(id);
    if (!el) return;
    el.className = `badge ${ok ? 'badge-success' : 'badge-warning'}`;
    el.textContent = ok ? okLabel : failLabel;
  }

  async function setupDeviceStage() {
    const camBtn = document.getElementById('grant-camera-mic-btn');
    const scrBtn = document.getElementById('grant-screen-btn');
    const startBtn = document.getElementById('start-interview-btn');
    const camPreview = document.getElementById('stage3-cam-preview');
    const scrPreview = document.getElementById('stage3-screen-preview');

    const state = {
      camAvailable: false,
      micAvailable: false,
      camPermission: false,
      micPermission: false,
      screenSupported: Boolean(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia),
      screenActive: false,
      online: navigator.onLine,
      browserCompat: Boolean(global.RTCPeerConnection && navigator.mediaDevices)
    };

    function refreshAllChecks() {
      setCheckBadge('chk-cam-avail', state.camAvailable, 'Detected', 'Checking/None');
      setCheckBadge('chk-mic-avail', state.micAvailable, 'Detected', 'Checking/None');
      setCheckBadge('chk-cam-perm', state.camPermission, 'Granted', 'Required');
      setCheckBadge('chk-mic-perm', state.micPermission, 'Granted', 'Required');
      setCheckBadge('chk-screen-cap', state.screenSupported && state.screenActive, state.screenActive ? 'Sharing Active' : 'Supported', state.screenSupported ? 'Action Needed' : 'Unsupported');
      setCheckBadge('chk-internet', state.online, 'Online', 'Offline');
      setCheckBadge('chk-browser', state.browserCompat, 'Compatible', 'Unsupported');

      const allReady = state.camPermission && state.micPermission && state.screenActive && state.online && state.browserCompat;
      startBtn.disabled = !allReady;
    }

    // Enumerate initial devices
    if (navigator.mediaDevices && navigator.mediaDevices.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        state.camAvailable = devices.some((d) => d.kind === 'videoinput');
        state.micAvailable = devices.some((d) => d.kind === 'audioinput');
      } catch (e) { /* ignore */ }
    }
    refreshAllChecks();

    global.addEventListener('online', () => { state.online = true; refreshAllChecks(); });
    global.addEventListener('offline', () => { state.online = false; refreshAllChecks(); });

    camBtn.addEventListener('click', async () => {
      try {
        if (cameraStream) {
          cameraStream.getTracks().forEach((t) => t.stop());
        }
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
        camPreview.srcObject = cameraStream;
        state.camAvailable = cameraStream.getVideoTracks().length > 0;
        state.micAvailable = cameraStream.getAudioTracks().length > 0;
        state.camPermission = state.camAvailable;
        state.micPermission = state.micAvailable;
        document.getElementById('stage3-cam-label').textContent = 'Camera & Mic Active';

        cameraStream.getVideoTracks().forEach((track) => {
          track.onended = () => {
            state.camPermission = false;
            refreshAllChecks();
            if (monitor) monitor.sendEvent('camera_disconnected', 'Camera track ended');
            db.collection('interviewSessions').doc(interviewData.interviewId).update({
              cameraStatus: 'disconnected',
              updatedAt: global.VyronixFirebase.serverTimestamp()
            }).catch(() => {});
            document.getElementById('live-media-recovery-banner')?.classList.remove('hidden');
          };
        });

        refreshAllChecks();
        if (broadcaster) broadcaster.setStream('camera', cameraStream);
        showToast({ title: 'Camera & Microphone Ready', type: 'success' });
      } catch (err) {
        showToast({ title: 'Permission Denied', message: err.message || 'Please allow camera and microphone access.', type: 'danger' });
      }
    });

    scrBtn.addEventListener('click', async () => {
      if (!state.screenSupported) {
        showToast({ title: 'Screen Sharing Unsupported', message: 'Please join using a desktop or laptop browser (Chrome, Edge, Firefox).', type: 'danger' });
        return;
      }
      try {
        if (screenStream) {
          screenStream.getTracks().forEach((t) => t.stop());
        }
        screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        scrPreview.srcObject = screenStream;
        state.screenActive = screenStream.getVideoTracks().length > 0;
        document.getElementById('stage3-screen-label').textContent = 'Screen Sharing Active';

        screenStream.getVideoTracks().forEach((track) => {
          track.onended = () => {
            state.screenActive = false;
            refreshAllChecks();
            if (monitor) monitor.sendEvent('screen_share_stopped', 'Candidate stopped screen sharing');
            db.collection('interviewSessions').doc(interviewData.interviewId).update({
              screenShareStatus: 'stopped',
              updatedAt: global.VyronixFirebase.serverTimestamp()
            }).catch(() => {});
            document.getElementById('live-media-recovery-banner')?.classList.remove('hidden');
          };
        });

        refreshAllChecks();
        if (broadcaster) broadcaster.setStream('screen', screenStream);
        showToast({ title: 'Screen Sharing Ready', type: 'success' });
      } catch (err) {
        showToast({ title: 'Screen Share Cancelled', message: err.message || 'Screen sharing is mandatory for this interview.', type: 'warning' });
      }
    });

    startBtn.addEventListener('click', async () => {
      startBtn.disabled = true;
      startBtn.textContent = 'Entering Interview Room...';
      try {
        await enterLiveInterviewEnvironment();
      } catch (err) {
        showToast({ title: 'Could Not Start Interview', message: err.message, type: 'danger' });
        startBtn.disabled = false;
        startBtn.innerHTML = '<i data-lucide="play"></i><span>Start Interview</span>';
        refreshIcons(startBtn);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Stage 4: Live Interview Environment
  // -------------------------------------------------------------------------
  async function enterLiveInterviewEnvironment() {
    const interviewId = interviewData.interviewId;

    monitor = global.VyronixMonitoring.createIntegrityMonitor({
      interviewId,
      onWarningUpdate: ({ warningCount, message }) => {
        showWarningOverlay(warningCount, message);
      },
      onFullscreenChange: (isFs) => {
        document.getElementById('fullscreen-alert-bar').classList.toggle('hidden', isFs);
        const fsBadge = document.getElementById('live-cand-fs-badge');
        if (fsBadge) {
          fsBadge.textContent = isFs ? 'Fullscreen Active' : 'Fullscreen Exited';
          fsBadge.className = `badge ${isFs ? 'badge-success' : 'badge-warning'}`;
        }
      }
    });

    const isFs = await monitor.requestFullscreen();
    document.getElementById('fullscreen-alert-bar').classList.toggle('hidden', isFs);

    broadcaster = global.VyronixMedia.createCandidateBroadcaster({
      interviewId,
      onAdminCountChange: (count) => {
        const el = document.getElementById('live-interviewer-presence');
        if (el) {
          el.textContent = count > 0 ? `${count} Interviewer(s) Connected` : 'Waiting for Interviewer';
          el.className = `badge ${count > 0 ? 'badge-success badge-dot' : 'badge-primary'}`;
        }
      }
    });

    broadcaster.setStream('camera', cameraStream);
    broadcaster.setStream('screen', screenStream);

    document.getElementById('stage4-cam-preview').srcObject = cameraStream;
    document.getElementById('live-cand-header-info').textContent = `${interviewData.candidateName} • ${interviewData.position}`;

    await callFunction('updateCandidateStage', {
      interviewId,
      stage: 'live',
      cameraStatus: 'connected',
      screenShareStatus: 'connected',
      fullscreenActive: isFs
    });

    showStage(4);
    monitor.start();

    document.getElementById('reenter-fullscreen-btn').addEventListener('click', () => {
      monitor.requestFullscreen();
    });

    document.getElementById('dismiss-warning-overlay-btn').addEventListener('click', () => {
      document.getElementById('warning-overlay').classList.add('hidden');
      monitor.requestFullscreen();
    });

    // Re-share recovery buttons inside Stage 4
    document.getElementById('live-restore-camera-btn').addEventListener('click', async () => {
      try {
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        document.getElementById('stage4-cam-preview').srcObject = cameraStream;
        broadcaster.setStream('camera', cameraStream);
        monitor.sendEvent('camera_reconnected', 'Candidate restored camera');
        document.getElementById('live-media-recovery-banner').classList.add('hidden');
      } catch (e) {
        showToast({ title: 'Camera Error', message: e.message, type: 'danger' });
      }
    });

    document.getElementById('live-restore-screen-btn').addEventListener('click', async () => {
      try {
        screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
        broadcaster.setStream('screen', screenStream);
        screenStream.getVideoTracks().forEach((track) => {
          track.onended = () => {
            monitor.sendEvent('screen_share_stopped', 'Candidate stopped screen sharing');
            document.getElementById('live-media-recovery-banner').classList.remove('hidden');
          };
        });
        monitor.sendEvent('screen_share_started', 'Candidate resumed screen sharing');
        document.getElementById('live-media-recovery-banner').classList.add('hidden');
      } catch (e) {
        showToast({ title: 'Screen Share Error', message: e.message, type: 'warning' });
      }
    });

    // Real-time Session Subscription
    let startedMs = Date.now();
    db.collection('interviewSessions').doc(interviewId).onSnapshot((snap) => {
      if (!snap.exists) return;
      const s = snap.data();

      if (s.startedAt && typeof s.startedAt.toMillis === 'function') {
        startedMs = s.startedAt.toMillis();
      }

      // Status & Warning sync (including admin-issued warnings)
      const wCount = s.warningCount || 0;
      const warnBadge = document.getElementById('live-cand-warning-badge');
      warnBadge.textContent = `Warnings: ${wCount}/3`;
      warnBadge.className = `badge ${wCount >= 3 ? 'badge-danger' : wCount > 0 ? 'badge-warning' : 'badge-neutral'}`;

      if (wCount > lastKnownWarningCount) {
        lastKnownWarningCount = wCount;
        const msg = global.VyronixMonitoring.WARNING_MESSAGES[Math.min(wCount, 3)];
        showWarningOverlay(wCount, msg);
      }

      // Screen sharing & camera indicators
      const scrPill = document.getElementById('live-cand-screen-badge');
      scrPill.textContent = s.screenShareStatus === 'connected' ? 'Screen Sharing Active' : 'Screen Sharing Stopped';
      scrPill.className = `badge ${s.screenShareStatus === 'connected' ? 'badge-success' : 'badge-danger'}`;

      // Real-time Question Display
      const qEl = document.getElementById('live-question-display');
      const qMeta = document.getElementById('live-question-meta');
      if (s.currentQuestionId && s.currentQuestionText) {
        qMeta.textContent = `Sent by ${s.currentQuestionSentBy || 'Interviewer'}`;
        qEl.textContent = s.currentQuestionText;
        qEl.classList.remove('text-muted');
        if (s.currentQuestionStatus !== 'seen') {
          callFunction('sendQuestionAction', {
            interviewId,
            action: 'markSeen',
            questionId: s.currentQuestionId
          }).catch(() => {});
        }
      } else {
        qMeta.textContent = 'Awaiting Interviewer Prompt';
        qEl.textContent = 'Please remain attentive. Your interviewer will send the next question or instruction shortly.';
        qEl.classList.add('text-muted');
      }

      // Real-time Announcement Banner
      if (s.currentAnnouncement && s.currentAnnouncement.id !== lastAnnounceId) {
        lastAnnounceId = s.currentAnnouncement.id;
        document.getElementById('announcement-text').textContent = s.currentAnnouncement.text;
        document.getElementById('announcement-sender').textContent = `${s.currentAnnouncement.sentBy || 'Interviewer'}:`;
        document.getElementById('live-announcement-banner').classList.remove('hidden');
      }

      // Interview Concluded / Cancelled
      if (s.status === 'completed' || s.status === 'cancelled') {
        concludeCandidateSession(s.finalMessage);
      }
    });

    // Interview Timer
    const timerEl = document.getElementById('live-cand-timer');
    timerInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedMs) / 1000);
      timerEl.textContent = formatDurationSeconds(elapsed);
    }, 1000);
  }

  function showWarningOverlay(count, message) {
    const overlay = document.getElementById('warning-overlay');
    const card = overlay.querySelector('.warning-overlay-card');
    document.getElementById('warning-overlay-title').textContent =
      count >= 3 ? 'Maximum Warning Limit Reached (3/3)' : `Integrity Warning (${count}/3)`;
    document.getElementById('warning-overlay-text').textContent = message;
    card.classList.toggle('level-3', count >= 3);
    overlay.classList.remove('hidden');
  }

  function concludeCandidateSession(finalMessage) {
    if (monitor) monitor.stop();
    if (broadcaster) broadcaster.destroy();
    if (timerInterval) clearInterval(timerInterval);
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      cameraStream = null;
    }
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      screenStream = null;
    }
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    document.getElementById('warning-overlay').classList.add('hidden');
    document.getElementById('concluded-final-message').textContent =
      finalMessage ||
      'Thank you for attending your interview with Vyronix Labs.\n\nYour interview session has now concluded.\n\nOur recruitment team will review your performance and communicate the next steps.';
    showStage('concluded');
  }

  // -------------------------------------------------------------------------
  // Initial Entry & Token Verification
  // -------------------------------------------------------------------------
  async function init() {
    initTheme();
    refreshIcons();
    checkDeviceEnvironmentBanner();
    global.addEventListener('resize', checkDeviceEnvironmentBanner);

    const token = extractToken();
    if (!token) {
      showFatalError('Missing Interview Access Token', 'Please open the complete unique interview link provided by Vyronix Labs.');
      return;
    }

    try {
      const res = await callFunction('validateCandidateToken', { token });
      if (res.customToken) {
        await auth.signInWithCustomToken(res.customToken);
      }

      interviewData = res.interview;
      termsData = res.terms;
      signatureRecord = res.existingSignature;
      lastKnownWarningCount = (res.session && res.session.warningCount) || 0;

      // Populate Stage 1 Verification
      document.getElementById('s1-candidate-name').textContent = interviewData.candidateName;
      document.getElementById('s1-position').textContent = interviewData.position;
      document.getElementById('s1-department').textContent = interviewData.department;
      document.getElementById('s1-type').textContent = interviewData.interviewType;
      document.getElementById('s1-datetime').textContent = `${interviewData.scheduledDate} at ${interviewData.scheduledTime} (${interviewData.durationMinutes} mins)`;
      document.getElementById('s1-instructions').textContent =
        interviewData.instructions || 'Please ensure a quiet, well-lit workspace, keep your camera and microphone active, and follow on-screen prompts.';

      setupTermsStage();

      document.getElementById('s1-proceed-btn').addEventListener('click', () => {
        showStage(2);
      });

      document.getElementById('dismiss-announcement-btn')?.addEventListener('click', () => {
        document.getElementById('live-announcement-banner').classList.add('hidden');
      });

      showStage(1);
    } catch (err) {
      showFatalError('Unable to Access Interview Session', err.message || 'This interview link is invalid, expired, revoked, or already completed.');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
