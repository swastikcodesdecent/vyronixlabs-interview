/**
 * VYRONIX INTERVIEWOS — Real-Time Admin Notification Center
 * Synchronizes critical monitoring alerts, candidate joins, and approvals across CEO & Co-Founder.
 */
(function (global) {
  'use strict';

  function initNotifications({ uid, badgeEl, listEl, dropdownEl, toggleBtn }) {
    const { db, app } = global.VyronixFirebase;
    const { escapeHtml, formatTimestamp, showToast, refreshIcons } = global.VyronixUI;

    let initialLoad = true;
    const seenIds = new Set();

    if (toggleBtn && dropdownEl) {
      toggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dropdownEl.classList.toggle('hidden');
      });
      document.addEventListener('click', (e) => {
        if (!dropdownEl.contains(e.target) && !toggleBtn.contains(e.target)) {
          dropdownEl.classList.add('hidden');
        }
      });
    }

    const unsub = db.collection('adminNotifications')
      .orderBy('createdAt', 'desc')
      .limit(25)
      .onSnapshot((snapshot) => {
        const notifications = [];
        let unreadCount = 0;

        snapshot.forEach((doc) => {
          const data = doc.data();
          const isRead = Boolean(data.readBy && data.readBy[uid]);
          if (!isRead) unreadCount += 1;
          notifications.push({ id: doc.id, ...data, isRead });

          if (!initialLoad && !seenIds.has(doc.id)) {
            const toastType =
              data.severity === 'critical' ? 'danger' :
              data.severity === 'warning' ? 'warning' : 'info';
            showToast({
              title: data.title || 'Live Alert',
              message: data.message || '',
              type: toastType,
              duration: data.severity === 'critical' ? 7500 : 4500
            });
          }
          seenIds.add(doc.id);
        });

        initialLoad = false;

        if (badgeEl) {
          badgeEl.textContent = unreadCount > 9 ? '9+' : String(unreadCount);
          badgeEl.classList.toggle('hidden', unreadCount === 0);
        }

        if (listEl) {
          if (notifications.length === 0) {
            listEl.innerHTML = `<div class="empty-state" style="padding:28px 16px;"><p>No recent notifications.</p></div>`;
            return;
          }

          listEl.innerHTML = notifications.map((n) => {
            const sevClass =
              n.severity === 'critical' ? 'badge-danger' :
              n.severity === 'warning' ? 'badge-warning' : 'badge-primary';
            const targetHref = n.interviewId
              ? (n.type === 'evaluation_signed' || n.type === 'interview_ended'
                ? `/pages/evaluation.html?interviewId=${encodeURIComponent(n.interviewId)}`
                : `/pages/live-interview.html?interviewId=${encodeURIComponent(n.interviewId)}`)
              : '#';

            return `
              <div class="notif-item ${n.isRead ? 'read' : 'unread'}" data-notif-id="${escapeHtml(n.id)}" data-href="${escapeHtml(targetHref)}">
                <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span class="badge ${sevClass}">${escapeHtml(n.severity || 'info')}</span>
                  <span class="text-xs text-muted">${escapeHtml(formatTimestamp(n.createdAt))}</span>
                </div>
                <div style="font-weight:600;font-size:13px;margin-top:5px;">${escapeHtml(n.title)}</div>
                <div class="text-sm text-muted" style="margin-top:2px;">${escapeHtml(n.message)}</div>
              </div>
            `;
          }).join('');

          listEl.querySelectorAll('.notif-item').forEach((item) => {
            item.addEventListener('click', async () => {
              const id = item.getAttribute('data-notif-id');
              const href = item.getAttribute('data-href');
              try {
                await db.collection('adminNotifications').doc(id).update({
                  [`readBy.${uid}`]: true
                });
              } catch (err) { /* ignore */ }
              if (href && href !== '#') {
                global.location.href = href;
              }
            });
          });
          refreshIcons(listEl);
        }
      }, (err) => {
        console.warn('[Notifications] Listener warning:', err.message);
      });

    return unsub;
  }

  global.VyronixNotifications = { initNotifications };
})(window);
