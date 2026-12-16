/**
 * VYRONIX INTERVIEWOS — Central Candidate Database & Profile Viewer
 */
(function (global) {
  'use strict';

  const { db } = global.VyronixFirebase;
  const { escapeHtml, formatTimestamp, statusBadge, exportCsv, refreshIcons } = global.VyronixUI;

  let candidatesCache = [];
  let filteredCache = [];

  function signatureLabel(c) {
    if (!c.signaturesCount) return '0 Signatures';
    if (c.approvalMode === 'dual') {
      return c.signaturesCount >= 2 ? '2/2 Signed (Dual)' : '1/2 Signed (Partial)';
    }
    return '1/1 Signed';
  }

  function applyFiltersAndRender() {
    const q = (document.getElementById('cand-search-input')?.value || '').trim().toLowerCase();
    const statusF = document.getElementById('cand-status-filter')?.value || 'all';
    const decF = document.getElementById('cand-decision-filter')?.value || 'all';
    const sortBy = document.getElementById('cand-sort-select')?.value || 'date_desc';

    filteredCache = candidatesCache.filter((c) => {
      if (statusF !== 'all' && c.latestStatus !== statusF) return false;
      if (decF !== 'all' && (c.finalDecision || 'Pending') !== decF) return false;
      if (q) {
        const hay = `${c.fullName} ${c.email} ${c.phone} ${c.latestPosition} ${c.department} ${c.candidateId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filteredCache.sort((a, b) => {
      if (sortBy === 'name_asc') return (a.fullName || '').localeCompare(b.fullName || '');
      if (sortBy === 'warnings_desc') return (b.warningCount || 0) - (a.warningCount || 0);
      if (sortBy === 'decision_asc') return (a.finalDecision || 'Pending').localeCompare(b.finalDecision || 'Pending');
      return (b.latestInterviewDate || '').localeCompare(a.latestInterviewDate || '');
    });

    const tbody = document.getElementById('candidates-tbody');
    if (!tbody) return;

    if (filteredCache.length === 0) {
      tbody.innerHTML = `
        <tr><td colspan="8">
          <div class="empty-state">
            <div class="empty-state-icon"><i data-lucide="users"></i></div>
            <h4>No Candidate Records Found</h4>
            <p>Candidates are automatically added when interviews are scheduled.</p>
          </div>
        </td></tr>
      `;
      refreshIcons(tbody);
      return;
    }

    tbody.innerHTML = filteredCache.map((c) => `
      <tr>
        <td>
          <strong>${escapeHtml(c.fullName)}</strong>
          <div class="text-xs text-muted">${escapeHtml(c.email)} &bull; ${escapeHtml(c.phone)}</div>
        </td>
        <td>
          <strong>${escapeHtml(c.latestPosition)}</strong>
          <div class="text-xs text-muted">${escapeHtml(c.department)}</div>
        </td>
        <td>${escapeHtml(c.latestInterviewDate || '—')}</td>
        <td>${statusBadge(c.latestStatus)}</td>
        <td>
          <span class="badge ${(c.warningCount || 0) >= 3 ? 'badge-danger' : (c.warningCount || 0) > 0 ? 'badge-warning' : 'badge-neutral'}">
            ${c.warningCount || 0} / 3
          </span>
        </td>
        <td>${statusBadge(c.finalDecision || 'Pending')}</td>
        <td class="text-xs">${escapeHtml(signatureLabel(c))}</td>
        <td>
          <button type="button" class="btn btn-secondary btn-sm" data-view-cand="${escapeHtml(c.candidateId)}">
            <i data-lucide="user"></i><span>Profile</span>
          </button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-view-cand]').forEach((btn) => {
      btn.addEventListener('click', () => openCandidateProfile(btn.getAttribute('data-view-cand')));
    });
    refreshIcons(tbody);
  }

  async function openCandidateProfile(candidateId) {
    const candidate = candidatesCache.find((c) => c.candidateId === candidateId);
    if (!candidate) return;

    const modal = document.getElementById('candidate-profile-modal');
    const body = document.getElementById('candidate-profile-body');
    document.getElementById('cp-modal-title').textContent = candidate.fullName;
    modal.classList.remove('hidden');
    body.innerHTML = `<div class="skeleton" style="height:120px;"></div>`;

    try {
      const [intSnap, evtSnap, appSnap] = await Promise.all([
        db.collection('interviews').where('candidateId', '==', candidateId).get(),
        db.collection('interviewEvents').where('candidateId', '==', candidateId).get(),
        db.collection('finalApprovals').where('candidateId', '==', candidateId).get()
      ]);

      const { tsToMillis } = global.VyronixUI;
      const interviews = intSnap.docs.map((d) => d.data())
        .sort((a, b) => tsToMillis(b.createdAt) - tsToMillis(a.createdAt));
      const events = evtSnap.docs.map((d) => d.data())
        .sort((a, b) => tsToMillis(b.timestamp) - tsToMillis(a.timestamp))
        .slice(0, 40);
      const approvals = appSnap.docs.map((d) => d.data())
        .sort((a, b) => tsToMillis(b.signedAt) - tsToMillis(a.signedAt));

      body.innerHTML = `
        <div class="form-grid" style="margin-bottom:20px;padding:14px;border-radius:var(--radius-md);background:var(--bg-surface-alt);">
          <div><span class="text-xs text-muted">Email</span><div>${escapeHtml(candidate.email)}</div></div>
          <div><span class="text-xs text-muted">Phone</span><div>${escapeHtml(candidate.phone)}</div></div>
          <div><span class="text-xs text-muted">Applied Position</span><div><strong>${escapeHtml(candidate.latestPosition)}</strong> (${escapeHtml(candidate.department)})</div></div>
          <div><span class="text-xs text-muted">Final Decision &amp; Signatures</span><div>${statusBadge(candidate.finalDecision || 'Pending')} &bull; ${escapeHtml(signatureLabel(candidate))}</div></div>
        </div>

        <h4 style="font-size:14.5px;margin-bottom:10px;">Interview History (${interviews.length})</h4>
        <div style="display:grid;gap:8px;margin-bottom:20px;">
          ${interviews.map((i) => `
            <div style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-md);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong class="font-mono text-xs">${escapeHtml(i.interviewId)}</strong> &bull; ${escapeHtml(i.position)} (${escapeHtml(i.interviewType)})
                <div class="text-xs text-muted">${escapeHtml(i.scheduledDate)} ${escapeHtml(i.scheduledTime)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                ${statusBadge(i.status)}
                <a href="/pages/evaluation.html?interviewId=${encodeURIComponent(i.interviewId)}" class="btn btn-primary btn-sm">Evaluation</a>
              </div>
            </div>
          `).join('') || '<p class="text-sm text-muted">No interviews recorded.</p>'}
        </div>

        <h4 style="font-size:14.5px;margin-bottom:10px;">Administrator Electronic Approvals (${approvals.length})</h4>
        <div style="display:grid;gap:8px;margin-bottom:20px;">
          ${approvals.map((ap) => `
            <div style="padding:10px 12px;border:1px solid var(--border-color);border-radius:var(--radius-md);">
              <strong>v${escapeHtml(ap.decisionVersion)} &bull; ${escapeHtml(ap.decision)}</strong> — ${escapeHtml(ap.adminName)} (${escapeHtml(ap.adminTitle)})
              <div class="text-xs text-muted">Signed "${escapeHtml(ap.signatureText)}" on ${escapeHtml(formatTimestamp(ap.signedAt))}</div>
            </div>
          `).join('') || '<p class="text-sm text-muted">No administrator signatures recorded yet.</p>'}
        </div>

        <h4 style="font-size:14.5px;margin-bottom:10px;">Candidate Activity Timeline</h4>
        <div class="timeline-list" style="max-height:240px;overflow-y:auto;">
          ${events.map((ev) => `
            <div class="timeline-item">
              <div class="timeline-dot ${ev.severity === 'critical' ? 'critical' : ev.severity === 'warning' ? 'warning' : ''}"></div>
              <div>
                <div class="text-sm">${escapeHtml(ev.description)}</div>
                <div class="text-xs text-muted">${escapeHtml(ev.interviewId)} &bull; ${escapeHtml(formatTimestamp(ev.timestamp))}</div>
              </div>
            </div>
          `).join('') || '<p class="text-sm text-muted">No events logged.</p>'}
        </div>
      `;
    } catch (err) {
      body.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  async function init() {
    try {
      const { profile } = await global.VyronixAuth.requireAdminAuth();
      global.VyronixShell.renderAdminShell({
        activeNav: 'candidates',
        pageTitle: 'Candidate Directory',
        pageSubtitle: 'Centralized candidate profiles, interview histories, warnings, and signed decisions',
        profile
      });

      ['cand-search-input', 'cand-status-filter', 'cand-decision-filter', 'cand-sort-select'].forEach((id) => {
        document.getElementById(id)?.addEventListener('input', applyFiltersAndRender);
        document.getElementById(id)?.addEventListener('change', applyFiltersAndRender);
      });

      document.getElementById('export-candidates-csv-btn')?.addEventListener('click', () => {
        const headers = ['Candidate ID', 'Full Name', 'Email', 'Phone', 'Position', 'Department', 'Interview Date', 'Status', 'Warnings', 'Final Decision', 'Signatures'];
        const rows = filteredCache.map((c) => [
          c.candidateId,
          c.fullName,
          c.email,
          c.phone,
          c.latestPosition,
          c.department,
          c.latestInterviewDate,
          c.latestStatus,
          c.warningCount || 0,
          c.finalDecision || 'Pending',
          signatureLabel(c)
        ]);
        exportCsv(`vyronix-candidates-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
      });

      document.querySelectorAll('[data-close-cp-modal]').forEach((btn) => {
        btn.addEventListener('click', () => document.getElementById('candidate-profile-modal').classList.add('hidden'));
      });

      const params = new URLSearchParams(global.location.search);
      const targetCandId = params.get('candidateId');
      let openedInitial = false;

      db.collection('candidates').onSnapshot((snap) => {
        candidatesCache = snap.docs.map((d) => d.data());
        applyFiltersAndRender();
        if (targetCandId && !openedInitial) {
          openedInitial = true;
          openCandidateProfile(targetCandId);
        }
      });
    } catch (err) {
      console.error('[Candidates] Init failed:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
