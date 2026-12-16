/**
 * VYRONIX INTERVIEWOS — Candidate Evaluation & Electronic Approval System
 */
(function (global) {
  'use strict';

  const { db, callFunction } = global.VyronixFirebase;
  const { escapeHtml, formatTimestamp, statusBadge, showToast, generateEvaluationReportPdf, refreshIcons } = global.VyronixUI;

  let currentProfile = null;
  let interviewsCache = [];
  let evaluationsMap = new Map();
  let selectedInterviewId = null;
  let sigPad = null;

  function approvalSummaryBadge(ev) {
    if (!ev) return '<span class="badge badge-neutral">Pending Approval</span>';
    if (ev.approvalMode === 'dual') {
      if (ev.signaturesCount >= 2 && ev.approvalStatus === 'approved') {
        return '<span class="badge badge-success">Two Signatures (2/2 Approved)</span>';
      }
      if (ev.signaturesCount === 1) {
        return '<span class="badge badge-warning">One Signature (1/2 Pending Co-Sign)</span>';
      }
      return '<span class="badge badge-neutral">Pending Approval</span>';
    }
    return ev.approvalStatus === 'approved'
      ? '<span class="badge badge-success">One Signature (Approved)</span>'
      : '<span class="badge badge-neutral">Pending Approval</span>';
  }

  function renderQueueList() {
    const filter = document.getElementById('eval-list-filter')?.value || 'all';
    const container = document.getElementById('eval-records-tbody');
    if (!container) return;

    const list = interviewsCache.filter((i) => {
      if (i.status === 'cancelled') return false;
      const ev = evaluationsMap.get(i.interviewId);
      if (filter === 'pending') return i.status === 'completed' && (!ev || ev.approvalStatus !== 'approved');
      if (filter === 'approved') return ev && ev.approvalStatus === 'approved';
      if (filter === 'partial') return ev && ev.approvalStatus === 'partial';
      return true;
    });

    if (list.length === 0) {
      container.innerHTML = `<tr><td colspan="6"><div class="empty-state"><p>No evaluation records match this filter.</p></div></td></tr>`;
      return;
    }

    container.innerHTML = list.map((i) => {
      const ev = evaluationsMap.get(i.interviewId);
      return `
        <tr>
          <td>
            <span class="font-mono text-xs" style="font-weight:700;">${escapeHtml(i.interviewId)}</span>
            <div class="text-xs text-muted">${escapeHtml(i.scheduledDate)}</div>
          </td>
          <td>
            <strong>${escapeHtml(i.candidateName)}</strong>
            <div class="text-xs text-muted">${escapeHtml(i.position)}</div>
          </td>
          <td>${statusBadge(i.status)}</td>
          <td>${ev ? statusBadge(ev.finalDecision) : '<span class="badge badge-neutral">Not Evaluated</span>'}</td>
          <td>${approvalSummaryBadge(ev)}</td>
          <td>
            <button type="button" class="btn btn-primary btn-sm" data-open-eval="${escapeHtml(i.interviewId)}">
              <i data-lucide="file-pen-line"></i>
              <span>${ev ? 'Review / Sign' : 'Evaluate'}</span>
            </button>
          </td>
        </tr>
      `;
    }).join('');

    container.querySelectorAll('[data-open-eval]').forEach((btn) => {
      btn.addEventListener('click', () => openEvaluationDetail(btn.getAttribute('data-open-eval')));
    });
    refreshIcons(container);
  }

  async function openEvaluationDetail(interviewId) {
    selectedInterviewId = interviewId;
    const listView = document.getElementById('eval-list-view');
    const detailView = document.getElementById('eval-detail-view');
    listView.classList.add('hidden');
    detailView.classList.remove('hidden');

    const [intSnap, sessSnap, evalSnap, appSnap, evtSnap] = await Promise.all([
      db.collection('interviews').doc(interviewId).get(),
      db.collection('interviewSessions').doc(interviewId).get(),
      db.collection('evaluations').doc(interviewId).get(),
      db.collection('finalApprovals').where('interviewId', '==', interviewId).get(),
      db.collection('interviewEvents').where('interviewId', '==', interviewId).get()
    ]);

    if (!intSnap.exists) {
      showToast({ title: 'Record Not Found', type: 'danger' });
      return;
    }

    const { tsToMillis } = global.VyronixUI;
    const interview = intSnap.data();
    const session = sessSnap.exists ? sessSnap.data() : {};
    const evaluation = evalSnap.exists ? evalSnap.data() : null;
    const approvals = appSnap.docs.map((d) => d.data())
      .sort((a, b) => (b.decisionVersion || 0) - (a.decisionVersion || 0) || tsToMillis(b.signedAt) - tsToMillis(a.signedAt));
    const events = evtSnap.docs.map((d) => d.data())
      .sort((a, b) => tsToMillis(b.timestamp) - tsToMillis(a.timestamp));

    document.getElementById('ed-title').textContent = `${interview.candidateName} — ${interview.position}`;
    document.getElementById('ed-subtitle').textContent = `${interview.interviewId} • ${interview.department} • ${interview.scheduledDate} ${interview.scheduledTime} • Warnings: ${session.warningCount || 0}/3`;
    document.getElementById('ed-approval-badge-slot').innerHTML = approvalSummaryBadge(evaluation);

    // Pre-fill form if evaluation exists
    const r = (evaluation && evaluation.ratings) || {};
    document.getElementById('rate-technical').value = r.technical || 7;
    document.getElementById('rate-communication').value = r.communication || 7;
    document.getElementById('rate-problem').value = r.problemSolving || 7;
    document.getElementById('rate-confidence').value = r.confidence || 7;
    document.getElementById('rate-role').value = r.roleSpecific || 7;
    document.getElementById('rate-overall').value = r.overall || 7;
    document.getElementById('eval-notes').value = (evaluation && evaluation.notes) || '';
    document.getElementById('eval-remarks').value = (evaluation && evaluation.finalRemarks) || '';
    document.getElementById('eval-decision').value = (evaluation && evaluation.finalDecision) || 'Selected';
    document.getElementById('eval-approval-mode').value = (evaluation && evaluation.approvalMode) || 'single';
    document.getElementById('eval-sig-name').value = currentProfile.signatureName || currentProfile.displayName || '';
    document.getElementById('eval-consent-check').checked = false;

    if (sigPad) {
      sigPad.clear();
      setTimeout(() => sigPad.refreshSize(), 60);
    }

    // Current Signatures Summary
    const sigBox = document.getElementById('current-signatures-summary');
    if (evaluation && evaluation.signatures) {
      const entries = Object.values(evaluation.signatures);
      sigBox.innerHTML = entries.map((s) => `
        <div style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-md);background:var(--bg-surface-alt);">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>${escapeHtml(s.adminTitle)} (${escapeHtml(s.adminName)})</strong>
            <span class="badge badge-success">Signed</span>
          </div>
          <div class="text-xs text-muted" style="margin-top:3px;">
            Decision: <strong>${escapeHtml(s.decision)}</strong> &bull; Signature: "${escapeHtml(s.signatureText)}" &bull; ${escapeHtml(formatTimestamp(s.signedAtMs))}
          </div>
        </div>
      `).join('');
    } else {
      sigBox.innerHTML = `<div class="text-sm text-muted">No administrator signatures recorded yet.</div>`;
    }

    // Immutable Approval Audit History
    const auditList = document.getElementById('approval-audit-history');
    if (approvals.length === 0) {
      auditList.innerHTML = `<div class="text-sm text-muted">No signed decision versions on record yet.</div>`;
    } else {
      auditList.innerHTML = approvals.map((ap) => `
        <div style="padding:12px;border:1px solid var(--border-color);border-radius:var(--radius-md);margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
            <span class="badge badge-navy">Version v${escapeHtml(ap.decisionVersion)}</span>
            <span class="text-xs text-muted">${escapeHtml(formatTimestamp(ap.signedAt))}</span>
          </div>
          <div style="margin-top:6px;font-size:13px;">
            <strong>${escapeHtml(ap.adminName)}</strong> (${escapeHtml(ap.adminTitle)}) signed <strong>${escapeHtml(ap.decision)}</strong>
            <span class="text-xs text-muted">(${escapeHtml(ap.approvalMode)} approval &rarr; ${escapeHtml(ap.approvalStatusAfter)})</span>
          </div>
          <div class="text-xs text-muted" style="margin-top:4px;">Electronic Signature: "${escapeHtml(ap.signatureText)}"</div>
        </div>
      `).join('');
    }

    // PDF Report Download button
    const pdfBtn = document.getElementById('download-eval-pdf-btn');
    pdfBtn.onclick = () => {
      generateEvaluationReportPdf({ interview, evaluation, approvals, events });
    };

    refreshIcons();
  }

  async function init() {
    try {
      const { profile } = await global.VyronixAuth.requireAdminAuth();
      currentProfile = profile;

      global.VyronixShell.renderAdminShell({
        activeNav: 'evaluations',
        pageTitle: 'Evaluation & Electronic Approvals',
        pageSubtitle: 'Score candidate interviews and issue immutable signed recruitment decisions',
        profile
      });

      sigPad = global.VyronixSignatures.initSignaturePad({
        canvasEl: document.getElementById('eval-signature-canvas'),
        clearBtn: document.getElementById('eval-clear-sig-btn')
      });

      document.getElementById('eval-list-filter')?.addEventListener('change', renderQueueList);
      document.getElementById('back-to-eval-list-btn')?.addEventListener('click', () => {
        selectedInterviewId = null;
        document.getElementById('eval-detail-view').classList.add('hidden');
        document.getElementById('eval-list-view').classList.remove('hidden');
      });

      document.getElementById('evaluation-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!selectedInterviewId) return;

        const explicitConsent = document.getElementById('eval-consent-check').checked;
        const signatureText = document.getElementById('eval-sig-name').value.trim();
        if (!explicitConsent || !signatureText) {
          showToast({ title: 'Signature Required', message: 'Check the explicit approval confirmation and enter your legal signature name.', type: 'warning' });
          return;
        }
        if (sigPad && !sigPad.hasSignature()) {
          showToast({ title: 'Draw Signature', message: 'Please draw your electronic signature in the signature pad.', type: 'warning' });
          return;
        }

        const btn = document.getElementById('submit-eval-btn');
        btn.disabled = true;
        btn.textContent = 'Recording Signed Decision...';

        try {
          const res = await callFunction('submitEvaluationAndSign', {
            interviewId: selectedInterviewId,
            ratings: {
              technical: Number(document.getElementById('rate-technical').value),
              communication: Number(document.getElementById('rate-communication').value),
              problemSolving: Number(document.getElementById('rate-problem').value),
              confidence: Number(document.getElementById('rate-confidence').value),
              roleSpecific: Number(document.getElementById('rate-role').value),
              overall: Number(document.getElementById('rate-overall').value)
            },
            notes: document.getElementById('eval-notes').value.trim(),
            finalRemarks: document.getElementById('eval-remarks').value.trim(),
            finalDecision: document.getElementById('eval-decision').value,
            approvalMode: document.getElementById('eval-approval-mode').value,
            signatureText,
            signatureDataUrl: sigPad ? sigPad.toDataUrl() : '',
            explicitConsent: true
          });

          showToast({
            title: `Decision Signed (v${res.decisionVersion})`,
            message: res.approvalStatus === 'approved' ? 'Decision finalized and locked in audit trail.' : 'Signed! Awaiting co-signature from partner administrator.',
            type: 'success'
          });
          await openEvaluationDetail(selectedInterviewId);
        } catch (err) {
          showToast({ title: 'Submission Failed', message: err.message, type: 'danger' });
        } finally {
          btn.disabled = false;
          btn.innerHTML = '<i data-lucide="file-signature"></i><span>Sign &amp; Submit Evaluation</span>';
          refreshIcons(btn);
        }
      });

      // Live listeners
      db.collection('interviews').orderBy('createdAt', 'desc').onSnapshot((snap) => {
        interviewsCache = snap.docs.map((d) => d.data());
        renderQueueList();
      });

      db.collection('evaluations').onSnapshot((snap) => {
        evaluationsMap = new Map(snap.docs.map((d) => [d.id, d.data()]));
        renderQueueList();
      });

      const params = new URLSearchParams(global.location.search);
      const targetId = params.get('interviewId');
      if (targetId) {
        openEvaluationDetail(targetId);
      }
    } catch (err) {
      console.error('[Evaluation] Init failed:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
