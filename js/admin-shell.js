/**
 * VYRONIX INTERVIEWOS — Shared Administrative Shell (Sidebar, Topbar, Global Search, Notifications)
 */
(function (global) {
  'use strict';

  const NAV_ITEMS = [
    { id: 'overview', label: 'Overview', icon: 'layout-dashboard', href: '/pages/dashboard.html#overview' },
    { id: 'create', label: 'Create Interview', icon: 'calendar-plus', href: '/pages/create-interview.html' },
    { id: 'interviews', label: 'All Interviews', icon: 'calendar-days', href: '/pages/dashboard.html#interviews' },
    { id: 'live', label: 'Live Interviews', icon: 'radio', href: '/pages/dashboard.html#live', hasLivePill: true },
    { id: 'candidates', label: 'Candidates', icon: 'users', href: '/pages/candidates.html' },
    { id: 'evaluations', label: 'Evaluation Records', icon: 'clipboard-check', href: '/pages/evaluation.html' },
    { id: 'logs', label: 'Activity Logs', icon: 'activity', href: '/pages/dashboard.html#logs' },
    { id: 'settings', label: 'Settings', icon: 'settings', href: '/pages/dashboard.html#settings' }
  ];

  function renderAdminShell({ activeNav = 'overview', pageTitle = 'Dashboard', pageSubtitle = 'Vyronix Labs Recruitment Control', profile }) {
    const { escapeHtml, initTheme, refreshIcons } = global.VyronixUI;
    const { signOutAdmin } = global.VyronixAuth;
    const { db } = global.VyronixFirebase;

    initTheme();

    const initials = (profile.displayName || profile.email || 'VL')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join('');

    const sidebarEl = document.getElementById('app-sidebar');
    const topbarEl = document.getElementById('app-topbar');

    if (sidebarEl) {
      sidebarEl.innerHTML = `
        <div class="sidebar-brand">
          <div class="sidebar-brand-title">
            <img src="/assets/images/vyronix-logo.jpg" alt="Vyronix Labs" class="sidebar-logo-icon" style="object-fit:cover;border:1px solid rgba(255,255,255,0.18);">
            <div class="sidebar-brand-text">
              <strong>VYRONIX LABS</strong>
              <span>INTERVIEWOS</span>
            </div>
          </div>
        </div>
        <nav class="sidebar-nav" aria-label="Primary Administration">
          <div class="sidebar-section-label">Recruitment Operations</div>
          ${NAV_ITEMS.map((item) => `
            <a class="nav-item ${item.id === activeNav ? 'active' : ''}" href="${item.href}" data-nav-id="${item.id}">
              <span class="nav-item-left">
                <i data-lucide="${item.icon}"></i>
                <span>${escapeHtml(item.label)}</span>
              </span>
              ${item.hasLivePill ? `<span id="sidebar-live-count" class="nav-live-pill hidden">0</span>` : ''}
            </a>
          `).join('')}
        </nav>
        <div class="sidebar-footer">
          <div class="admin-profile-chip">
            <div class="admin-avatar">${escapeHtml(initials)}</div>
            <div class="admin-profile-meta">
              <strong>${escapeHtml(profile.displayName || profile.email)}</strong>
              <span>${escapeHtml(profile.title || (profile.role === 'ceo' ? 'CEO – Vyronix Labs' : 'Co-Founder – Vyronix Labs'))}</span>
            </div>
          </div>
          <button type="button" id="admin-signout-btn" class="btn btn-secondary btn-sm" style="width:100%;justify-content:center;">
            <i data-lucide="log-out"></i>
            <span>Sign Out</span>
          </button>
        </div>
      `;

      document.getElementById('admin-signout-btn').addEventListener('click', async () => {
        const ok = await global.VyronixUI.showConfirm({
          title: 'Sign Out',
          message: 'Sign out of VYRONIX INTERVIEWOS administrator session?',
          confirmLabel: 'Sign Out'
        });
        if (ok) signOutAdmin();
      });
    }

    if (topbarEl) {
      topbarEl.innerHTML = `
        <div class="topbar-left">
          <button type="button" id="mobile-menu-btn" class="btn btn-secondary btn-icon mobile-menu-btn" aria-label="Open navigation">
            <i data-lucide="menu"></i>
          </button>
          <div class="topbar-title-group">
            <h1 id="topbar-page-title">${escapeHtml(pageTitle)}</h1>
            <p id="topbar-page-subtitle">${escapeHtml(pageSubtitle)}</p>
          </div>
        </div>
        <div class="topbar-right">
          <div class="global-search-box">
            <i data-lucide="search"></i>
            <input type="search" id="global-search-input" placeholder="Search candidates or IDs..." autocomplete="off">
            <div id="global-search-results" class="search-results-dropdown hidden"></div>
          </div>
          <div class="notif-wrapper">
            <button type="button" id="notif-toggle-btn" class="btn btn-secondary btn-icon" aria-label="Notifications">
              <i data-lucide="bell"></i>
              <span id="notif-unread-badge" class="notif-badge hidden">0</span>
            </button>
            <div id="notif-dropdown" class="notif-dropdown hidden">
              <div class="notif-dropdown-header">
                <strong style="font-size:13.5px;">Live Activity & Alerts</strong>
                <span class="badge badge-primary">Real-Time</span>
              </div>
              <div id="notif-list" class="notif-list"></div>
            </div>
          </div>
        </div>
      `;

      // Mobile drawer controls
      const backdrop = document.getElementById('sidebar-backdrop');
      const mobileBtn = document.getElementById('mobile-menu-btn');
      const toggleDrawer = (open) => {
        if (sidebarEl) sidebarEl.classList.toggle('open', open);
        if (backdrop) backdrop.classList.toggle('open', open);
      };
      if (mobileBtn) mobileBtn.addEventListener('click', () => toggleDrawer(true));
      if (backdrop) backdrop.addEventListener('click', () => toggleDrawer(false));

      // Global Search across candidates & interviews
      const searchInput = document.getElementById('global-search-input');
      const searchDropdown = document.getElementById('global-search-results');
      let searchTimer = null;
      searchInput.addEventListener('input', () => {
        clearTimeout(searchTimer);
        const q = searchInput.value.trim().toLowerCase();
        if (q.length < 2) {
          searchDropdown.classList.add('hidden');
          return;
        }
        searchTimer = setTimeout(async () => {
          try {
            const [candSnap, intSnap] = await Promise.all([
              db.collection('candidates').limit(60).get(),
              db.collection('interviews').orderBy('createdAt', 'desc').limit(60).get()
            ]);
            const matches = [];
            candSnap.forEach((doc) => {
              const d = doc.data();
              if (
                (d.fullName || '').toLowerCase().includes(q) ||
                (d.email || '').toLowerCase().includes(q) ||
                (d.latestPosition || '').toLowerCase().includes(q) ||
                (d.candidateId || '').toLowerCase().includes(q)
              ) {
                matches.push({
                  kind: 'Candidate',
                  title: d.fullName,
                  sub: `${d.latestPosition} • ${d.email}`,
                  href: `/pages/candidates.html?candidateId=${encodeURIComponent(d.candidateId)}`
                });
              }
            });
            intSnap.forEach((doc) => {
              const d = doc.data();
              if (
                (d.interviewId || '').toLowerCase().includes(q) ||
                (d.candidateName || '').toLowerCase().includes(q) ||
                (d.position || '').toLowerCase().includes(q)
              ) {
                matches.push({
                  kind: d.status === 'in_progress' ? 'Live Interview' : 'Interview',
                  title: `${d.interviewId} — ${d.candidateName}`,
                  sub: `${d.position} • ${d.scheduledDate} (${d.status})`,
                  href: d.status === 'in_progress'
                    ? `/pages/live-interview.html?interviewId=${encodeURIComponent(d.interviewId)}`
                    : `/pages/evaluation.html?interviewId=${encodeURIComponent(d.interviewId)}`
                });
              }
            });

            if (matches.length === 0) {
              searchDropdown.innerHTML = `<div style="padding:14px;color:var(--text-secondary);font-size:12.5px;">No matching records found.</div>`;
            } else {
              searchDropdown.innerHTML = matches.slice(0, 10).map((m) => `
                <a href="${m.href}" style="display:block;padding:10px 14px;border-bottom:1px solid var(--border-color);text-decoration:none;color:var(--text-main);">
                  <div style="display:flex;justify-content:space-between;align-items:center;">
                    <strong style="font-size:13px;">${escapeHtml(m.title)}</strong>
                    <span class="badge badge-primary">${escapeHtml(m.kind)}</span>
                  </div>
                  <div class="text-xs text-muted" style="margin-top:2px;">${escapeHtml(m.sub)}</div>
                </a>
              `).join('');
            }
            searchDropdown.classList.remove('hidden');
          } catch (err) {
            console.warn('[GlobalSearch]', err.message);
          }
        }, 220);
      });
      document.addEventListener('click', (e) => {
        if (!searchDropdown.contains(e.target) && e.target !== searchInput) {
          searchDropdown.classList.add('hidden');
        }
      });

      // Initialize Real-Time Notifications
      if (global.VyronixNotifications) {
        global.VyronixNotifications.initNotifications({
          uid: profile.uid,
          badgeEl: document.getElementById('notif-unread-badge'),
          listEl: document.getElementById('notif-list'),
          dropdownEl: document.getElementById('notif-dropdown'),
          toggleBtn: document.getElementById('notif-toggle-btn')
        });
      }
    }

    // Live Interviews counter pill across all pages
    const liveUnsub = db.collection('interviewSessions')
      .where('status', '==', 'live')
      .onSnapshot((snap) => {
        const pill = document.getElementById('sidebar-live-count');
        if (pill) {
          pill.textContent = String(snap.size);
          pill.classList.toggle('hidden', snap.empty);
        }
      }, () => {});

    refreshIcons();
    return { liveUnsub };
  }

  function setActiveNav(navId) {
    document.querySelectorAll('.sidebar-nav .nav-item').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-nav-id') === navId);
    });
  }

  function setPageHeader(title, subtitle) {
    const t = document.getElementById('topbar-page-title');
    const s = document.getElementById('topbar-page-subtitle');
    if (t) t.textContent = title;
    if (s) s.textContent = subtitle;
  }

  global.VyronixShell = {
    renderAdminShell,
    setActiveNav,
    setPageHeader
  };
})(window);
