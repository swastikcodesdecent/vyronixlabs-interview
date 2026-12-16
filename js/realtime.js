/**
 * VYRONIX INTERVIEWOS — Live Interview Control Room Orchestrator
 */
(function (global) {
  'use strict';

  const { db, rtdb, callFunction } = global.VyronixFirebase;
  const { escapeHtml, formatTimestamp, formatDurationSeconds, statusBadge, showToast, showConfirm, refreshIcons } = global.VyronixUI;

  let mediaViewer = null;
  let questionPanel = null;
  let timerInterval = null;

  function toggleFeedFullscreen(containerEl) {
    if (!containerEl) return;
    if (document.fullscreenElement === containerEl) {
      document.exitFullscreen().catch(() => {});
    } else if (containerEl.requestFullscreen) {
      containerEl.requestFullscreen().catch(() => {});
    }
  }

  async function init() {
    try {
      const { profile } = await global.VyronixAuth.requireAdminAuth();
      global.VyronixShell.renderAdminShell({
        activeNav: 'live',
        pageTitle: 'Live Interview Control Room',
        pageSubtitle: 'Real-time video, screen sharing, integrity monitoring, and interviewer controls',
        profile
      });

      const params = new URLSearchParams(global.location.search);
      const interviewId = params.get('interviewId');

      if (!interviewId) {
        global.location.replace('/pages/dashboard.html#live');
        return;
      }

      const [intSnap, sigSnap] = await Promise.all([
        db.collection('interviews').doc(interviewId).get(),
        db.collection('candidateSignatures').doc(interviewId).get()
      ]);

      if (!intSnap.exists) {
        showToast({ title: 'Interview Not Found', message: `No interview exists for ID ${interviewId}`, type: 'danger' });
        setTimeout(() => { global.location.href = '/pages/dashboard.html'; }, 1500);
        return;
      }

      const interview = intSnap.data();
      document.getElementById('live-cand-name').textContent = interview.candidateName;
      document.getElementById('live-cand-meta').textContent = `${interview.position} • ${interview.department} • ${interview.interviewType} (${interview.interviewId})`;

      // Candidate Info Tab
      document.getElementById('info-panel-content').innerHTML = `
        <div style="display:grid;gap:10px;font-size:13px;">
          <div><span class="text-xs text-muted">Full Name</span><div style="font-weight:600;">${escapeHtml(interview.candidateName)}</div></div>
          <div><span class="text-xs text-muted">Email</span><div>${escapeHtml(interview.candidateEmail)}</div></div>
          <div><span class="text-xs text-muted">Phone</span><div>${escapeHtml(interview.candidatePhone)}</div></div>
          <div><span class="text-xs text-muted">Scheduled</span><div>${escapeHtml(interview.scheduledDate)} at ${escapeHtml(interview.scheduledTime)} (${escapeHtml(interview.durationMinutes)} mins)</div></div>
          <div><span class="text-xs text-muted">Instructions</span><div style="white-space:pre-wrap;">${escapeHtml(interview.instructions || 'Standard Vyronix interview guidelines.')}</div></div>
          <div><span class="text-xs text-muted">Terms &amp; Signature</span>
            <div>${sigSnap.exists ? `Signed (${escapeHtml(sigSnap.data().termsVersion)}) by ${escapeHtml(sigSnap.data().legalName)}` : 'Not signed yet'}</div>
          </div>
        </div>
      `;

      // Control Tabs
      document.querySelectorAll('.control-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.getAttribute('data-tab');
          document.querySelectorAll('.control-tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
          document.querySelectorAll('.control-tab-pane').forEach((p) => p.classList.toggle('hidden', p.id !== `tab-${target}`));
        });
      });

      // Initialize Questions Panel
      questionPanel = global.VyronixQuestions.initQuestionPanel({ interviewId });

      // Initialize WebRTC Viewer
      const camVideo = document.getElementById('remote-camera-video');
      const scrVideo = document.getElementById('remote-screen-video');
      const camPlaceholder = document.getElementById('cam-placeholder');
      const scrPlaceholder = document.getElementById('screen-placeholder');

      mediaViewer = global.VyronixMedia.createAdminViewer({
        interviewId,
        adminUid: profile.uid,
        adminRole: profile.role,
        cameraVideoEl: camVideo,
        screenVideoEl: scrVideo,
        onStatus: (feedType, state) => {
          const pill = document.getElementById(feedType === 'camera' ? 'webrtc-cam-state' : 'webrtc-screen-state');
          const placeholder = feedType === 'camera' ? camPlaceholder : scrPlaceholder;
          if (pill) {
            pill.textContent = state === 'connected' ? 'Stream Active' : state;
            pill.className = `badge ${state === 'connected' ? 'badge-success' : state === 'failed' || state === 'disconnected' ? 'badge-danger' : 'badge-neutral'}`;
          }
          if (placeholder) {
            placeholder.classList.toggle('hidden', state === 'connected');
          }
        }
      });

      document.getElementById('reconnect-camera-btn').addEventListener('click', () => {
        mediaViewer.requestReconnect('camera');
        showToast({ title: 'Camera Feed Requested', message: 'Requesting fresh camera stream from candidate...', type: 'info' });
      });

      document.getElementById('reconnect-screen-btn').addEventListener('click', () => {
        mediaViewer.requestReconnect('screen');
        showToast({ title: 'Screen Feed Requested', message: 'Requesting fresh screen-share stream from candidate...', type: 'info' });
      });

      document.getElementById('fullscreen-camera-btn').addEventListener('click', () => {
        toggleFeedFullscreen(document.getElementById('camera-feed-card'));
      });

      document.getElementById('fullscreen-screen-btn').addEventListener('click', () => {
        toggleFeedFullscreen(document.getElementById('screen-feed-card'));
      });

      const muteBtn = document.getElementById('toggle-audio-btn');
      muteBtn.addEventListener('click', () => {
        camVideo.muted = !camVideo.muted;
        muteBtn.innerHTML = camVideo.muted
          ? '<i data-lucide="volume-x"></i><span>Unmute</span>'
          : '<i data-lucide="volume-2"></i><span>Mute</span>';
        refreshIcons(muteBtn);
      });

      // Issue Manual Warning
      document.getElementById('issue-warning-btn').addEventListener('click', async () => {
        const res = await showConfirm({
          title: 'Issue Official Warning',
          message: `Issue a formal warning to ${interview.candidateName}? This increments their warning count and notifies the candidate.`,
          confirmLabel: 'Issue Warning',
          variant: 'warning',
          requireReason: true,
          reasonLabel: 'Warning Reason',
          reasonPlaceholder: 'e.g., Multiple unapproved background voices or external device observed'
        });
        if (!res || !res.confirmed) return;
        try {
          const out = await callFunction('reportMonitoringEvent', {
            interviewId,
            eventType: 'admin_warning',
            details: res.reason
          });
          showToast({ title: 'Warning Issued', message: `Candidate warning count is now ${out.warningCount}/3.`, type: 'warning' });
        } catch (err) {
          showToast({ title: 'Failed to Issue Warning', message: err.message, type: 'danger' });
        }
      });

      // End Interview Flow
      const endModal = document.getElementById('end-interview-modal');
      let defaultFinalMsg =
        'Thank you for attending your interview with Vyronix Labs.\n\n' +
        'Your interview session has now concluded.\n\n' +
        'Our recruitment team will review your performance and communicate the next steps.';

      try {
        const st = await db.collection('systemSettings').doc('general').get();
        if (st.exists && st.data().defaultFinalMessage) {
          defaultFinalMsg = st.data().defaultFinalMessage;
        }
      } catch (e) { /* use default */ }

      document.getElementById('end-interview-open-btn').addEventListener('click', () => {
        document.getElementById('end-final-message').value = defaultFinalMsg;
        endModal.classList.remove('hidden');
      });

      document.querySelectorAll('[data-close-end-modal]').forEach((b) => {
        b.addEventListener('click', () => endModal.classList.add('hidden'));
      });

      document.getElementById('end-interview-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const reason = document.getElementById('end-reason-input').value.trim();
        const finalMessage = document.getElementById('end-final-message').value.trim();
        if (!reason) return;

        const btn = document.getElementById('confirm-end-interview-btn');
        btn.disabled = true;
        btn.textContent = 'Concluding Session...';

        try {
          await callFunction('endInterview', { interviewId, reason, finalMessage });
          endModal.classList.add('hidden');
          if (mediaViewer) mediaViewer.destroy();
          showToast({ title: 'Interview Concluded', message: 'Candidate session terminated and final message displayed.', type: 'success' });
          global.location.href = `/pages/evaluation.html?interviewId=${encodeURIComponent(interviewId)}`;
        } catch (err) {
          showToast({ title: 'End Interview Failed', message: err.message, type: 'danger' });
          btn.disabled = false;
          btn.textContent = 'Confirm & End Interview';
        }
      });

      // Real-time Firestore Session Listener
      let sessionStartedMs = null;
      db.collection('interviewSessions').doc(interviewId).onSnapshot((snap) => {
        if (!snap.exists) return;
        const s = snap.data();

        document.getElementById('live-status-badge').innerHTML = statusBadge(s.status);

        const warnBadge = document.getElementById('live-warning-badge');
        warnBadge.textContent = `Warnings: ${s.warningCount || 0}/3`;
        warnBadge.className = `badge ${s.warningCount >= 3 ? 'badge-danger' : s.warningCount > 0 ? 'badge-warning' : 'badge-neutral'}`;

        document.getElementById('threshold-alert-banner').classList.toggle('hidden', !s.warningThresholdReached);

        const camPill = document.getElementById('session-cam-status');
        camPill.textContent = `Camera: ${s.cameraStatus || 'unknown'}`;
        camPill.className = `badge ${s.cameraStatus === 'connected' ? 'badge-success' : 'badge-danger'}`;

        const scrPill = document.getElementById('session-screen-status');
        scrPill.textContent = `Screen: ${s.screenShareStatus || 'unknown'}`;
        scrPill.className = `badge ${s.screenShareStatus === 'connected' ? 'badge-success' : 'badge-danger'}`;

        const connPill = document.getElementById('session-conn-status');
        connPill.textContent = `Network: ${s.connectionStatus || 'offline'}`;
        connPill.className = `badge ${s.connectionStatus === 'connected' ? 'badge-success' : 'badge-warning'}`;

        if (s.startedAt && typeof s.startedAt.toMillis === 'function') {
          sessionStartedMs = s.startedAt.toMillis();
        }

        if (s.status === 'completed' || s.status === 'cancelled') {
          document.getElementById('session-closed-banner').classList.remove('hidden');
          document.getElementById('go-to-evaluation-link').href = `/pages/evaluation.html?interviewId=${encodeURIComponent(interviewId)}`;
          if (timerInterval) clearInterval(timerInterval);
        }
      });

      // RTDB instant presence indicator
      rtdb.ref(`presence/${interviewId}/candidate`).on('value', (snap) => {
        const val = snap.val();
        const pill = document.getElementById('rtdb-presence-badge');
        if (val && val.online) {
          pill.textContent = 'Candidate Online';
          pill.className = 'badge badge-success badge-dot';
        } else {
          pill.textContent = 'Candidate Offline';
          pill.className = 'badge badge-neutral';
        }
      });

      // Live Timer
      const timerEl = document.getElementById('live-interview-timer');
      timerInterval = setInterval(() => {
        if (!sessionStartedMs) {
          timerEl.textContent = '00:00';
          return;
        }
        const elapsed = Math.floor((Date.now() - sessionStartedMs) / 1000);
        timerEl.textContent = formatDurationSeconds(elapsed);
      }, 1000);

      // Real-time Warning History & Activity Timeline
      db.collection('interviewEvents')
        .where('interviewId', '==', interviewId)
        .onSnapshot((snap) => {
          const events = snap.docs.map((d) => d.data())
            .sort((a, b) => global.VyronixUI.tsToMillis(b.timestamp) - global.VyronixUI.tsToMillis(a.timestamp));
          const warnings = events.filter((e) => e.category === 'integrity' || e.eventType === 'admin_warning' || e.severity === 'critical');

          const warnList = document.getElementById('warning-history-list');
          if (warnings.length === 0) {
            warnList.innerHTML = `<div class="text-sm text-muted">No integrity alerts or warnings recorded.</div>`;
          } else {
            warnList.innerHTML = warnings.map((w) => `
              <div style="padding:10px 12px;border-radius:var(--radius-md);border:1px solid ${w.severity === 'critical' ? 'var(--danger)' : 'var(--border-color)'};background:${w.severity === 'critical' ? 'var(--danger-bg)' : 'var(--bg-surface-alt)'};">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span class="badge ${w.source === 'admin_issued' ? 'badge-navy' : 'badge-warning'}">${w.source === 'admin_issued' ? 'Admin Issued' : 'Detected Event'}</span>
                  <span class="text-xs text-muted">${escapeHtml(formatTimestamp(w.timestamp))}</span>
                </div>
                <div class="text-sm" style="margin-top:5px;font-weight:500;">${escapeHtml(w.description)}</div>
              </div>
            `).join('');
          }

          const actList = document.getElementById('live-activity-timeline');
          if (events.length === 0) {
            actList.innerHTML = `<div class="text-sm text-muted">No activity recorded yet.</div>`;
          } else {
            actList.innerHTML = `<div class="timeline-list">` + events.map((ev) => `
              <div class="timeline-item">
                <div class="timeline-dot ${ev.severity === 'critical' ? 'critical' : ev.severity === 'warning' ? 'warning' : ''}"></div>
                <div>
                  <div class="text-sm">${escapeHtml(ev.description)}</div>
                  <div class="text-xs text-muted">${escapeHtml(ev.eventType)} &bull; ${escapeHtml(formatTimestamp(ev.timestamp))}</div>
                </div>
              </div>
            `).join('') + `</div>`;
          }
        });

      global.addEventListener('beforeunload', () => {
        if (mediaViewer) mediaViewer.destroy();
        if (questionPanel) questionPanel.destroy();
      });
    } catch (err) {
      console.error('[LiveControl] Init error:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
