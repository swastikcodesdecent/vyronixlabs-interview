/**
 * VYRONIX INTERVIEWOS — Create Interview Manager
 */
(function (global) {
  'use strict';

  const { db, callFunction, buildCandidateJoinUrl } = global.VyronixFirebase;
  const { showToast, copyText, formatTimestamp, refreshIcons } = global.VyronixUI;

  async function init() {
    try {
      const { profile } = await global.VyronixAuth.requireAdminAuth();
      global.VyronixShell.renderAdminShell({
        activeNav: 'create',
        pageTitle: 'Create Interview Session',
        pageSubtitle: 'Schedule a candidate session and generate a secure one-time access link',
        profile
      });

      // Set default date to today & load system defaults
      const dateInput = document.getElementById('ci-date');
      const timeInput = document.getElementById('ci-time');
      if (dateInput && !dateInput.value) {
        dateInput.value = new Date().toISOString().slice(0, 10);
      }
      if (timeInput && !timeInput.value) {
        timeInput.value = '11:00';
      }

      try {
        const settingsSnap = await db.collection('systemSettings').doc('general').get();
        if (settingsSnap.exists) {
          const st = settingsSnap.data();
          if (st.defaultDurationMinutes) document.getElementById('ci-duration').value = st.defaultDurationMinutes;
          if (st.defaultExpiryHours) document.getElementById('ci-expiry').value = st.defaultExpiryHours;
        }
      } catch (e) { /* use defaults */ }

      const form = document.getElementById('create-interview-form');
      const submitBtn = document.getElementById('ci-submit-btn');
      const resultCard = document.getElementById('generated-link-card');
      const urlInput = document.getElementById('generated-join-url');

      let latestGeneratedUrl = '';

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const payload = {
          candidateName: document.getElementById('ci-name').value.trim(),
          candidateEmail: document.getElementById('ci-email').value.trim(),
          candidatePhone: document.getElementById('ci-phone').value.trim(),
          position: document.getElementById('ci-position').value.trim(),
          department: document.getElementById('ci-department').value.trim(),
          scheduledDate: document.getElementById('ci-date').value,
          scheduledTime: document.getElementById('ci-time').value,
          durationMinutes: parseInt(document.getElementById('ci-duration').value, 10) || 45,
          interviewType: document.getElementById('ci-type').value,
          expiryHours: parseInt(document.getElementById('ci-expiry').value, 10) || 48,
          instructions: document.getElementById('ci-instructions').value.trim()
        };

        if (!payload.candidateName || !payload.candidateEmail || !payload.candidatePhone || !payload.position || !payload.department) {
          showToast({ title: 'Missing Required Fields', message: 'Please complete all candidate and role details.', type: 'warning' });
          return;
        }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>Generating Secure Session...</span>';

        try {
          const res = await callFunction('createInterview', payload);
          latestGeneratedUrl = buildCandidateJoinUrl(res.token);

          document.getElementById('res-interview-id').textContent = res.interviewId;
          document.getElementById('res-candidate-id').textContent = res.candidateId;
          document.getElementById('res-expiry').textContent = formatTimestamp(res.tokenExpiryMs);
          urlInput.value = latestGeneratedUrl;
          document.getElementById('res-open-live').href = `/pages/live-interview.html?interviewId=${encodeURIComponent(res.interviewId)}`;

          resultCard.classList.remove('hidden');
          resultCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

          showToast({ title: 'Interview Created', message: `Session ${res.interviewId} is ready.`, type: 'success' });
        } catch (err) {
          showToast({ title: 'Creation Failed', message: err.message, type: 'danger' });
        } finally {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<i data-lucide="sparkles"></i><span>Generate Interview &amp; Access Link</span>';
          refreshIcons(submitBtn);
        }
      });

      document.getElementById('copy-generated-link-btn').addEventListener('click', () => {
        if (latestGeneratedUrl) copyText(latestGeneratedUrl, 'Candidate join link copied to clipboard');
      });

      document.getElementById('create-another-btn').addEventListener('click', () => {
        form.reset();
        document.getElementById('ci-date').value = new Date().toISOString().slice(0, 10);
        document.getElementById('ci-time').value = '11:00';
        resultCard.classList.add('hidden');
      });
    } catch (err) {
      console.error('[CreateInterview] Init failed:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
