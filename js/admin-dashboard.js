/**
 * VYRONIX INTERVIEWOS — Real-Time Admin Dashboard Controller
 * Handles Overview KPIs, All Interviews + Calendar, Live Interviews, Activity Logs, and Settings.
 */
(function (global) {
  'use strict';

  const { db, callFunction } = global.VyronixFirebase;
  const { escapeHtml, formatTimestamp, statusBadge, showToast, showConfirm, copyText, refreshIcons } = global.VyronixUI;

  let currentProfile = null;
  let interviewsCache = [];
  let candidatesCache = [];
  let sessionsCache = [];
  let evaluationsCache = [];
  let eventsCache = [];
  let calendarDate = new Date();
  let interviewsViewMode = 'table';

  const SECTION_META = {
    overview: { nav: 'overview', title: 'Executive Overview', subtitle: 'Real-time recruitment operations and live session metrics' },
    interviews: { nav: 'interviews', title: 'All Interviews & Calendar', subtitle: 'Manage schedules, candidate links, rescheduling, and cancellations' },
    live: { nav: 'live', title: 'Live Interviews', subtitle: 'Active candidate sessions requiring monitoring or interviewer control' },
    logs: { nav: 'logs', title: 'Activity & Integrity Logs', subtitle: 'Real-time audit trail of session, media, and integrity events' },
    settings: { nav: 'settings', title: 'Platform Settings', subtitle: 'Terms & Conditions management, administrator profile, and system defaults' }
  };

  function getActiveSection() {
    const hash = (global.location.hash || '#overview').replace('#', '');
    return SECTION_META[hash] ? hash : 'overview';
  }

  function switchSection(sectionId) {
    const meta = SECTION_META[sectionId] || SECTION_META.overview;
    document.querySelectorAll('.dash-section').forEach((el) => {
      el.classList.toggle('hidden', el.id !== `section-${sectionId}`);
    });
    global.VyronixShell.setActiveNav(meta.nav);
    global.VyronixShell.setPageHeader(meta.title, meta.subtitle);
    if (sectionId === 'settings') {
      loadSettingsSection();
    }
    refreshIcons();
  }

  let overviewRenderTimer = null;
  function scheduleOverviewRender() {
    if (overviewRenderTimer) return;
    overviewRenderTimer = setTimeout(() => {
      overviewRenderTimer = null;
      computeAndRenderOverview();
    }, 50);
  }

  function computeAndRenderOverview() {
    const totalCandidates = candidatesCache.length;
    const scheduledCount = interviewsCache.filter((i) => i.status === 'scheduled').length;
    const inProgressCount = interviewsCache.filter((i) => i.status === 'in_progress').length;
    const completedCount = interviewsCache.filter((i) => i.status === 'completed').length;

    const selectedCount = candidatesCache.filter((c) => c.finalDecision === 'Selected').length;
    const onHoldCount = candidatesCache.filter((c) => c.finalDecision === 'On Hold').length;
    const rejectedCount = candidatesCache.filter((c) => c.finalDecision === 'Rejected').length;

    const setKpi = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    setKpi('kpi-total-candidates', totalCandidates);
    setKpi('kpi-scheduled', scheduledCount);
    setKpi('kpi-in-progress', inProgressCount);
    setKpi('kpi-completed', completedCount);
    setKpi('kpi-selected', selectedCount);
    setKpi('kpi-on-hold', onHoldCount);
    setKpi('kpi-rejected', rejectedCount);

    // Live Snapshot on Overview
    const liveContainer = document.getElementById('overview-live-sessions');
    const liveSessions = sessionsCache.filter((s) => ['live', 'verified', 'terms_signed', 'device_ready'].includes(s.status));
    if (liveContainer) {
      if (liveSessions.length === 0) {
        liveContainer.innerHTML = `
          <div class="empty-state" style="padding:28px 16px;">
            <div class="empty-state-icon"><i data-lucide="radio"></i></div>
            <h4>No Active Live Sessions</h4>
            <p>When an invited candidate opens their interview link or joins, their session appears here automatically.</p>
          </div>
        `;
      } else {
        liveContainer.innerHTML = liveSessions.map((s) => `
          <div style="padding:14px;border:1px solid ${s.warningThresholdReached ? 'var(--danger)' : 'var(--border-color)'};border-radius:var(--radius-md);margin-bottom:10px;background:${s.warningThresholdReached ? 'var(--danger-bg)' : 'var(--bg-surface-alt)'};">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <div>
                <strong>${escapeHtml(s.candidateName)}</strong>
                <span class="text-sm text-muted"> &bull; ${escapeHtml(s.position)}</span>
                <div style="margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;">
                  ${statusBadge(s.status)}
                  <span class="badge ${s.warningCount >= 3 ? 'badge-danger' : s.warningCount > 0 ? 'badge-warning' : 'badge-neutral'}">
                    Warnings: ${s.warningCount || 0}/3
                  </span>
                  ${s.warningThresholdReached ? '<span class="badge badge-danger">Threshold Reached</span>' : ''}
                </div>
              </div>
              <a href="/pages/live-interview.html?interviewId=${encodeURIComponent(s.interviewId)}" class="btn btn-primary btn-sm">
                <i data-lucide="monitor-play"></i>
                <span>Open Control Panel</span>
              </a>
            </div>
          </div>
        `).join('');
      }
    }

    // Pending Final Decisions
    const pendingContainer = document.getElementById('overview-pending-decisions');
    if (pendingContainer) {
      const evalByInterview = new Map(evaluationsCache.map((e) => [e.interviewId, e]));
      const pending = interviewsCache.filter((i) => {
        if (i.status !== 'completed') return false;
        const ev = evalByInterview.get(i.interviewId);
        return !ev || ev.approvalStatus !== 'approved';
      });

      if (pending.length === 0) {
        pendingContainer.innerHTML = `
          <div class="empty-state" style="padding:28px 16px;">
            <div class="empty-state-icon"><i data-lucide="check-circle-2"></i></div>
            <h4>All Completed Interviews Evaluated</h4>
            <p>Every concluded interview has an approved final decision.</p>
          </div>
        `;
      } else {
        pendingContainer.innerHTML = pending.slice(0, 6).map((i) => {
          const ev = evalByInterview.get(i.interviewId);
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid var(--border-color);">
              <div>
                <strong style="font-size:13.5px;">${escapeHtml(i.candidateName)}</strong>
                <div class="text-xs text-muted">${escapeHtml(i.position)} &bull; ${escapeHtml(i.interviewId)}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                ${ev ? statusBadge(ev.approvalStatus) : '<span class="badge badge-neutral">Pending Review</span>'}
                <a href="/pages/evaluation.html?interviewId=${encodeURIComponent(i.interviewId)}" class="btn btn-secondary btn-sm">Evaluate</a>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Recent Activity Feed on Overview
    const recentContainer = document.getElementById('overview-recent-activity');
    if (recentContainer) {
      if (eventsCache.length === 0) {
        recentContainer.innerHTML = `<div class="empty-state" style="padding:24px;"><p>No recorded activity yet.</p></div>`;
      } else {
        recentContainer.innerHTML = `<div class="timeline-list">` + eventsCache.slice(0, 12).map((ev) => {
          const dotCls = ev.severity === 'critical' ? 'critical' : ev.severity === 'warning' ? 'warning' : ev.eventType === 'interview_ended' ? 'success' : '';
          return `
            <div class="timeline-item">
              <div class="timeline-dot ${dotCls}"></div>
              <div style="flex:1;min-width:0;">
                <div style="font-size:13px;font-weight:500;">${escapeHtml(ev.description)}</div>
                <div class="text-xs text-muted" style="margin-top:2px;">
                  ${escapeHtml(ev.interviewId || '')} &bull; ${escapeHtml(formatTimestamp(ev.timestamp))}
                </div>
              </div>
            </div>
          `;
        }).join('') + `</div>`;
      }
    }

    refreshIcons();
  }

  function renderAllInterviews() {
    const searchVal = (document.getElementById('int-filter-search')?.value || '').trim().toLowerCase();
    const statusFilter = document.getElementById('int-filter-status')?.value || 'all';
    const typeFilter = document.getElementById('int-filter-type')?.value || 'all';

    const filtered = interviewsCache.filter((i) => {
      if (statusFilter !== 'all' && i.status !== statusFilter) return false;
      if (typeFilter !== 'all' && i.interviewType !== typeFilter) return false;
      if (searchVal) {
        const hay = `${i.interviewId} ${i.candidateName} ${i.candidateEmail} ${i.position} ${i.department}`.toLowerCase();
        if (!hay.includes(searchVal)) return false;
      }
      return true;
    });

    const tableWrap = document.getElementById('interviews-table-view');
    const calWrap = document.getElementById('interviews-calendar-view');

    if (interviewsViewMode === 'calendar') {
      tableWrap.classList.add('hidden');
      calWrap.classList.remove('hidden');
      renderCalendar(filtered);
      return;
    }

    tableWrap.classList.remove('hidden');
    calWrap.classList.add('hidden');

    const tbody = document.getElementById('interviews-tbody');
    if (!tbody) return;

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7">
            <div class="empty-state">
              <div class="empty-state-icon"><i data-lucide="calendar-x"></i></div>
              <h4>No Interviews Match Filter</h4>
              <p>Adjust your search filters or schedule a new interview session.</p>
              <a href="/pages/create-interview.html" class="btn btn-primary btn-sm">Create Interview</a>
            </div>
          </td>
        </tr>
      `;
      refreshIcons(tbody);
      return;
    }

    tbody.innerHTML = filtered.map((i) => `
      <tr>
        <td>
          <span class="font-mono text-xs" style="font-weight:700;">${escapeHtml(i.interviewId)}</span>
          <div class="text-xs text-muted">${escapeHtml(i.interviewType)}</div>
        </td>
        <td>
          <strong>${escapeHtml(i.candidateName)}</strong>
          <div class="text-xs text-muted">${escapeHtml(i.candidateEmail)}</div>
        </td>
        <td>
          <strong>${escapeHtml(i.position)}</strong>
          <div class="text-xs text-muted">${escapeHtml(i.department)}</div>
        </td>
        <td>
          <div>${escapeHtml(i.scheduledDate)} &bull; ${escapeHtml(i.scheduledTime)}</div>
          <div class="text-xs text-muted">${escapeHtml(i.durationMinutes)} mins</div>
        </td>
        <td>${statusBadge(i.status)}</td>
        <td class="text-xs text-muted">${escapeHtml(i.createdByName || 'Admin')}</td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${i.status !== 'completed' && i.status !== 'cancelled' ? `
              <button type="button" class="btn btn-secondary btn-sm" data-action="copy-link" data-id="${escapeHtml(i.interviewId)}" title="Copy Candidate Link">
                <i data-lucide="link"></i>
              </button>
              <a href="/pages/live-interview.html?interviewId=${encodeURIComponent(i.interviewId)}" class="btn btn-primary btn-sm" title="Live Control Panel">
                <i data-lucide="monitor-play"></i>
                <span>Live</span>
              </a>
              <button type="button" class="btn btn-secondary btn-sm" data-action="reschedule" data-id="${escapeHtml(i.interviewId)}" title="Reschedule">
                <i data-lucide="calendar-clock"></i>
              </button>
              <button type="button" class="btn btn-secondary btn-sm" data-action="regenerate" data-id="${escapeHtml(i.interviewId)}" title="Revoke & Regenerate Link">
                <i data-lucide="refresh-cw"></i>
              </button>
              <button type="button" class="btn btn-outline-danger btn-sm" data-action="cancel" data-id="${escapeHtml(i.interviewId)}" title="Cancel Interview">
                <i data-lucide="x-circle"></i>
              </button>
            ` : `
              <a href="/pages/evaluation.html?interviewId=${encodeURIComponent(i.interviewId)}" class="btn btn-navy btn-sm">
                <i data-lucide="clipboard-check"></i>
                <span>Evaluation</span>
              </a>
            `}
          </div>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => handleInterviewRowAction(btn.getAttribute('data-action'), btn.getAttribute('data-id')));
    });
    refreshIcons(tbody);
  }

  async function handleInterviewRowAction(action, interviewId) {
    const interview = interviewsCache.find((i) => i.interviewId === interviewId);
    if (!interview) return;

    if (action === 'copy-link') {
      try {
        const accessSnap = await db.collection('interviews').doc(interviewId).collection('private').doc('access').get();
        if (!accessSnap.exists || !accessSnap.data().token) {
          showToast({ title: 'Link Unavailable', message: 'Regenerate a fresh token for this interview.', type: 'warning' });
          return;
        }
        const url = global.VyronixFirebase.buildCandidateJoinUrl(accessSnap.data().token);
        await copyText(url, 'Candidate interview link copied');
      } catch (err) {
        showToast({ title: 'Copy Failed', message: err.message, type: 'danger' });
      }
      return;
    }

    if (action === 'regenerate') {
      const ok = await showConfirm({
        title: 'Revoke & Regenerate Link',
        message: `Invalidate the previous access link for ${interview.candidateName} and generate a new unpredictable token?`,
        confirmLabel: 'Regenerate Token',
        variant: 'warning'
      });
      if (!ok) return;
      try {
        const res = await callFunction('manageInterviewSchedule', {
          interviewId,
          action: 'revokeAndRegenerate'
        });
        const newUrl = global.VyronixFirebase.buildCandidateJoinUrl(res.token);
        await copyText(newUrl, 'New link generated and copied to clipboard');
      } catch (err) {
        showToast({ title: 'Regeneration Failed', message: err.message, type: 'danger' });
      }
      return;
    }

    if (action === 'cancel') {
      const res = await showConfirm({
        title: 'Cancel Interview Session',
        message: `Cancelling ${interview.interviewId} (${interview.candidateName}) immediately revokes the candidate's join link.`,
        confirmLabel: 'Cancel Interview',
        variant: 'danger',
        requireReason: true,
        reasonLabel: 'Cancellation Reason',
        reasonPlaceholder: 'e.g., Position filled or candidate requested withdrawal'
      });
      if (!res || !res.confirmed) return;
      try {
        await callFunction('manageInterviewSchedule', {
          interviewId,
          action: 'cancel',
          reason: res.reason
        });
        showToast({ title: 'Interview Cancelled', message: `${interview.interviewId} has been cancelled.`, type: 'success' });
      } catch (err) {
        showToast({ title: 'Cancel Failed', message: err.message, type: 'danger' });
      }
      return;
    }

    if (action === 'reschedule') {
      openRescheduleModal(interview);
    }
  }

  function openRescheduleModal(interview) {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-dialog">
        <div class="modal-header">
          <h3>Reschedule ${escapeHtml(interview.interviewId)}</h3>
          <button type="button" class="btn btn-ghost btn-icon" data-close><i data-lucide="x"></i></button>
        </div>
        <form id="reschedule-form">
          <div class="modal-body">
            <p class="text-sm text-muted" style="margin-top:0;">Candidate: <strong>${escapeHtml(interview.candidateName)}</strong> (${escapeHtml(interview.position)})</p>
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">New Date <span class="req">*</span></label>
                <input type="date" class="form-control" id="resched-date" value="${escapeHtml(interview.scheduledDate)}" required>
              </div>
              <div class="form-group">
                <label class="form-label">New Time <span class="req">*</span></label>
                <input type="time" class="form-control" id="resched-time" value="${escapeHtml(interview.scheduledTime)}" required>
              </div>
              <div class="form-group">
                <label class="form-label">Duration (minutes)</label>
                <input type="number" class="form-control" id="resched-duration" min="15" max="240" value="${escapeHtml(interview.durationMinutes)}">
              </div>
              <div class="form-group">
                <label class="form-label">Reset Link Expiry (hours from now)</label>
                <input type="number" class="form-control" id="resched-expiry" min="1" max="720" value="${escapeHtml(interview.expiryHours || 48)}">
              </div>
            </div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-close>Cancel</button>
            <button type="submit" class="btn btn-primary">Save Schedule</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(backdrop);
    refreshIcons(backdrop);

    backdrop.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => backdrop.remove()));
    backdrop.querySelector('#reschedule-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await callFunction('manageInterviewSchedule', {
          interviewId: interview.interviewId,
          action: 'reschedule',
          scheduledDate: backdrop.querySelector('#resched-date').value,
          scheduledTime: backdrop.querySelector('#resched-time').value,
          durationMinutes: backdrop.querySelector('#resched-duration').value,
          expiryHours: backdrop.querySelector('#resched-expiry').value
        });
        showToast({ title: 'Interview Rescheduled', type: 'success' });
        backdrop.remove();
      } catch (err) {
        showToast({ title: 'Reschedule Failed', message: err.message, type: 'danger' });
      }
    });
  }

  function renderCalendar(interviews) {
    const label = document.getElementById('calendar-month-label');
    const grid = document.getElementById('calendar-days-grid');
    if (!label || !grid) return;

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    label.textContent = new Date(year, month, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });

    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = new Date().toISOString().slice(0, 10);

    const byDate = new Map();
    interviews.forEach((i) => {
      const list = byDate.get(i.scheduledDate) || [];
      list.push(i);
      byDate.set(i.scheduledDate, list);
    });

    const cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      .map((d) => `<div class="calendar-weekday">${d}</div>`);

    for (let i = 0; i < firstDay; i++) {
      cells.push(`<div class="calendar-day other-month"></div>`);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayEvents = byDate.get(dateStr) || [];
      cells.push(`
        <div class="calendar-day ${dateStr === todayStr ? 'today' : ''}">
          <div class="calendar-day-num">${day}</div>
          ${dayEvents.map((ev) => `
            <a class="calendar-event-pill" href="/pages/live-interview.html?interviewId=${encodeURIComponent(ev.interviewId)}" title="${escapeHtml(ev.candidateName)} (${escapeHtml(ev.scheduledTime)})">
              ${escapeHtml(ev.scheduledTime)} ${escapeHtml(ev.candidateName)}
            </a>
          `).join('')}
        </div>
      `);
    }

    grid.innerHTML = cells.join('');
  }

  function renderLiveInterviews() {
    const container = document.getElementById('live-interviews-grid');
    if (!container) return;

    const active = sessionsCache.filter((s) => ['live', 'verified', 'terms_signed', 'device_ready'].includes(s.status));
    if (active.length === 0) {
      container.innerHTML = `
        <div class="card">
          <div class="empty-state">
            <div class="empty-state-icon"><i data-lucide="video-off"></i></div>
            <h4>No Live Interviews Right Now</h4>
            <p>Both the CEO and Co-Founder will automatically see candidates appear here in real time the moment they enter a session.</p>
            <a href="/pages/create-interview.html" class="btn btn-primary btn-sm">Schedule an Interview</a>
          </div>
        </div>
      `;
      refreshIcons(container);
      return;
    }

    container.innerHTML = active.map((s) => `
      <div class="card" style="${s.warningThresholdReached ? 'border:2px solid var(--danger);' : ''}">
        <div class="card-body">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:14px;">
            <div>
              <span class="font-mono text-xs text-muted">${escapeHtml(s.interviewId)}</span>
              <h3 style="font-size:17px;margin-top:2px;">${escapeHtml(s.candidateName)}</h3>
              <div class="text-sm text-muted">${escapeHtml(s.position)} &bull; ${escapeHtml(s.department)}</div>
            </div>
            ${statusBadge(s.status)}
          </div>

          ${s.warningThresholdReached ? `
            <div class="alert alert-danger" style="margin-bottom:14px;padding:10px 12px;">
              <i data-lucide="shield-alert" style="width:18px;height:18px;color:var(--danger);flex-shrink:0;"></i>
              <div><strong>Warning Threshold Reached (3/3):</strong> Review session integrity and decide whether to continue or terminate.</div>
            </div>
          ` : ''}

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:16px;">
            <div style="padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-surface-alt);">
              <div class="text-xs text-muted">Camera</div>
              <strong class="text-sm" style="color:${s.cameraStatus === 'connected' ? 'var(--success)' : 'var(--danger)'};">${escapeHtml(s.cameraStatus || 'unknown')}</strong>
            </div>
            <div style="padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-surface-alt);">
              <div class="text-xs text-muted">Screen Share</div>
              <strong class="text-sm" style="color:${s.screenShareStatus === 'connected' ? 'var(--success)' : 'var(--danger)'};">${escapeHtml(s.screenShareStatus || 'unknown')}</strong>
            </div>
            <div style="padding:8px 10px;border-radius:var(--radius-sm);background:var(--bg-surface-alt);">
              <div class="text-xs text-muted">Warnings</div>
              <strong class="text-sm" style="color:${s.warningCount >= 3 ? 'var(--danger)' : 'var(--text-main)'};">${s.warningCount || 0} / 3</strong>
            </div>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <span class="text-xs text-muted">Joined: ${escapeHtml(formatTimestamp(s.joinTimestamp))}</span>
            <a href="/pages/live-interview.html?interviewId=${encodeURIComponent(s.interviewId)}" class="btn btn-primary">
              <i data-lucide="monitor-play"></i>
              <span>Enter Control Room</span>
            </a>
          </div>
        </div>
      </div>
    `).join('');
    refreshIcons(container);
  }

  function renderActivityLogs() {
    const cat = document.getElementById('logs-filter-category')?.value || 'all';
    const tbody = document.getElementById('activity-logs-tbody');
    if (!tbody) return;

    const filtered = eventsCache.filter((ev) => cat === 'all' || ev.category === cat);
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5"><div class="empty-state"><p>No activity logs match this category.</p></div></td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((ev) => {
      const sevCls = ev.severity === 'critical' ? 'badge-danger' : ev.severity === 'warning' ? 'badge-warning' : 'badge-primary';
      const srcLabel = ev.source === 'admin_issued' ? 'Admin Action' : ev.source === 'candidate_action' ? 'Candidate Action' : 'System Detected';
      return `
        <tr class="${ev.severity === 'critical' ? 'row-alert' : ''}">
          <td class="text-xs text-muted" style="white-space:nowrap;">${escapeHtml(formatTimestamp(ev.timestamp))}</td>
          <td class="font-mono text-xs">${escapeHtml(ev.interviewId || '—')}</td>
          <td><span class="badge ${sevCls}">${escapeHtml(ev.eventType)}</span></td>
          <td><span class="badge badge-neutral">${escapeHtml(srcLabel)}</span></td>
          <td>${escapeHtml(ev.description)}</td>
        </tr>
      `;
    }).join('');
  }

  async function loadSettingsSection() {
    try {
      const termsSnap = await db.collection('termsAndConditions').where('isActive', '==', true).limit(1).get();
      if (!termsSnap.empty) {
        const t = termsSnap.docs[0].data();
        document.getElementById('terms-version-input').value = t.version || 'v1.0';
        document.getElementById('terms-title-input').value = t.title || '';
        document.getElementById('terms-content-input').value = t.content || '';
      }

      document.getElementById('admin-profile-name').value = currentProfile.displayName || '';
      document.getElementById('admin-profile-sig').value = currentProfile.signatureName || currentProfile.displayName || '';
      document.getElementById('admin-profile-role').value = currentProfile.title || '';

      const settingsSnap = await db.collection('systemSettings').doc('general').get();
      if (settingsSnap.exists) {
        const st = settingsSnap.data();
        document.getElementById('setting-expiry-hours').value = st.defaultExpiryHours || 48;
        document.getElementById('setting-duration-mins').value = st.defaultDurationMinutes || 45;
        document.getElementById('setting-final-message').value = st.defaultFinalMessage || '';
      }
    } catch (err) {
      console.warn('[Settings] Load error:', err.message);
    }
  }

  function bindSettingsForms() {
    document.getElementById('terms-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const version = document.getElementById('terms-version-input').value.trim();
      const title = document.getElementById('terms-title-input').value.trim();
      const content = document.getElementById('terms-content-input').value.trim();
      if (!version || !title || !content) {
        showToast({ title: 'Validation Error', message: 'Version, title, and content are required.', type: 'warning' });
        return;
      }
      try {
        const existingActive = await db.collection('termsAndConditions').where('isActive', '==', true).get();
        const batch = db.batch();
        existingActive.forEach((d) => batch.update(d.ref, { isActive: false }));
        batch.set(db.collection('termsAndConditions').doc(version), {
          version,
          title,
          content,
          isActive: true,
          updatedBy: currentProfile.uid,
          updatedByName: currentProfile.displayName,
          updatedAt: global.VyronixFirebase.serverTimestamp()
        });
        await batch.commit();
        showToast({ title: 'Terms Published', message: `Version ${version} is now active for incoming candidates.`, type: 'success' });
      } catch (err) {
        showToast({ title: 'Save Failed', message: err.message, type: 'danger' });
      }
    });

    document.getElementById('admin-profile-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const displayName = document.getElementById('admin-profile-name').value.trim();
      const signatureName = document.getElementById('admin-profile-sig').value.trim();
      const title = document.getElementById('admin-profile-role').value.trim();
      if (!displayName) return;
      try {
        await db.collection('adminUsers').doc(currentProfile.uid).update({
          displayName,
          signatureName: signatureName || displayName,
          title,
          updatedAt: global.VyronixFirebase.serverTimestamp()
        });
        currentProfile.displayName = displayName;
        currentProfile.signatureName = signatureName || displayName;
        currentProfile.title = title;
        showToast({ title: 'Profile Updated', type: 'success' });
      } catch (err) {
        showToast({ title: 'Update Failed', message: err.message, type: 'danger' });
      }
    });

    document.getElementById('admin-change-password-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const currentPwd = document.getElementById('pwd-current').value;
      const newPwd = document.getElementById('pwd-new').value;
      const confirmPwd = document.getElementById('pwd-confirm').value;
      if (newPwd.length < 8) {
        showToast({ title: 'Weak Password', message: 'New password must be at least 8 characters.', type: 'warning' });
        return;
      }
      if (newPwd !== confirmPwd) {
        showToast({ title: 'Mismatch', message: 'New passwords do not match.', type: 'warning' });
        return;
      }
      const btn = document.getElementById('pwd-submit-btn');
      btn.disabled = true;
      try {
        await global.VyronixAuth.changeAdminPassword(currentPwd, newPwd);
        e.target.reset();
        showToast({ title: 'Password Updated', message: 'Your permanent login password has been changed.', type: 'success' });
      } catch (err) {
        showToast({ title: 'Password Change Failed', message: err.message, type: 'danger' });
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('system-settings-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await db.collection('systemSettings').doc('general').set({
          defaultExpiryHours: parseInt(document.getElementById('setting-expiry-hours').value, 10) || 48,
          defaultDurationMinutes: parseInt(document.getElementById('setting-duration-mins').value, 10) || 45,
          defaultFinalMessage: document.getElementById('setting-final-message').value.trim(),
          updatedBy: currentProfile.uid,
          updatedAt: global.VyronixFirebase.serverTimestamp()
        }, { merge: true });
        showToast({ title: 'System Defaults Saved', type: 'success' });
      } catch (err) {
        showToast({ title: 'Save Failed', message: err.message, type: 'danger' });
      }
    });
  }

  async function init() {
    try {
      const { profile } = await global.VyronixAuth.requireAdminAuth();
      currentProfile = profile;

      const initialSec = getActiveSection();
      global.VyronixShell.renderAdminShell({
        activeNav: SECTION_META[initialSec].nav,
        pageTitle: SECTION_META[initialSec].title,
        pageSubtitle: SECTION_META[initialSec].subtitle,
        profile
      });

      // Seed default Terms & Settings once per browser session
      try {
        if (!global.sessionStorage.getItem('vyronix_seeded_v2')) {
          callFunction('seedDefaultData')
            .then(() => { try { global.sessionStorage.setItem('vyronix_seeded_v2', '1'); } catch (e) {} })
            .catch(() => {});
        }
      } catch (e) { /* ignore */ }

      switchSection(initialSec);
      global.addEventListener('hashchange', () => switchSection(getActiveSection()));

      // Render initial empty/zero state cleanly without waiting for all 5 listeners
      computeAndRenderOverview();

      // Filter & Calendar controls
      ['int-filter-search', 'int-filter-status', 'int-filter-type'].forEach((id) => {
        document.getElementById(id)?.addEventListener('input', renderAllInterviews);
        document.getElementById(id)?.addEventListener('change', renderAllInterviews);
      });

      document.getElementById('view-table-btn')?.addEventListener('click', () => {
        interviewsViewMode = 'table';
        renderAllInterviews();
      });
      document.getElementById('view-calendar-btn')?.addEventListener('click', () => {
        interviewsViewMode = 'calendar';
        renderAllInterviews();
      });
      document.getElementById('cal-prev-btn')?.addEventListener('click', () => {
        calendarDate.setMonth(calendarDate.getMonth() - 1);
        renderAllInterviews();
      });
      document.getElementById('cal-next-btn')?.addEventListener('click', () => {
        calendarDate.setMonth(calendarDate.getMonth() + 1);
        renderAllInterviews();
      });
      document.getElementById('logs-filter-category')?.addEventListener('change', renderActivityLogs);

      bindSettingsForms();

      // Real-time Firestore listeners (batched overview updates)
      db.collection('interviews').orderBy('createdAt', 'desc').onSnapshot((snap) => {
        interviewsCache = snap.docs.map((d) => d.data());
        scheduleOverviewRender();
        renderAllInterviews();
      }, (err) => console.warn('[Dashboard interviews]', err.message));

      db.collection('candidates').onSnapshot((snap) => {
        candidatesCache = snap.docs.map((d) => d.data());
        scheduleOverviewRender();
      }, (err) => console.warn('[Dashboard candidates]', err.message));

      db.collection('interviewSessions').onSnapshot((snap) => {
        sessionsCache = snap.docs.map((d) => d.data());
        scheduleOverviewRender();
        renderLiveInterviews();
      }, (err) => console.warn('[Dashboard sessions]', err.message));

      db.collection('evaluations').onSnapshot((snap) => {
        evaluationsCache = snap.docs.map((d) => d.data());
        scheduleOverviewRender();
      }, (err) => console.warn('[Dashboard evaluations]', err.message));

      db.collection('interviewEvents').orderBy('timestamp', 'desc').limit(100).onSnapshot((snap) => {
        eventsCache = snap.docs.map((d) => d.data());
        scheduleOverviewRender();
        renderActivityLogs();
      }, (err) => console.warn('[Dashboard events]', err.message));
    } catch (err) {
      console.error('[Dashboard] Init failed:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})(window);
