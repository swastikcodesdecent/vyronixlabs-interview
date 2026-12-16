/**
 * VYRONIX INTERVIEWOS — Real-Time Questions & Announcements Controller
 */
(function (global) {
  'use strict';

  const { db, callFunction } = global.VyronixFirebase;
  const { escapeHtml, formatTimestamp, showToast, refreshIcons } = global.VyronixUI;

  function initQuestionPanel({ interviewId }) {
    const inputEl = document.getElementById('question-composer-input');
    const sendBtn = document.getElementById('send-question-btn');
    const withdrawBtn = document.getElementById('withdraw-question-btn');
    const stageBtn = document.getElementById('stage-question-btn');
    const nextBtn = document.getElementById('send-next-question-btn');
    const activePreviewEl = document.getElementById('active-question-status-box');
    const historyListEl = document.getElementById('question-history-list');
    const queueListEl = document.getElementById('staged-questions-list');

    const announceInput = document.getElementById('announcement-custom-input');
    const announceBtn = document.getElementById('send-announcement-btn');

    let currentActiveQuestionId = null;
    const stagedQueue = [];

    function renderStagedQueue() {
      if (!queueListEl) return;
      if (stagedQueue.length === 0) {
        queueListEl.innerHTML = `<div class="text-xs text-muted">No staged questions queued.</div>`;
        if (nextBtn) nextBtn.disabled = true;
        return;
      }
      if (nextBtn) nextBtn.disabled = false;
      queueListEl.innerHTML = stagedQueue.map((q, idx) => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:var(--radius-sm);border:1px solid var(--border-color);background:var(--bg-surface);">
          <span class="text-xs" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${idx + 1}. ${escapeHtml(q)}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-edit-idx="${idx}" title="Load into editor"><i data-lucide="pencil" style="width:13px;height:13px;"></i></button>
          <button type="button" class="btn btn-ghost btn-sm" data-del-idx="${idx}" title="Remove"><i data-lucide="trash-2" style="width:13px;height:13px;"></i></button>
        </div>
      `).join('');

      queueListEl.querySelectorAll('[data-edit-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-edit-idx'), 10);
          inputEl.value = stagedQueue.splice(idx, 1)[0];
          renderStagedQueue();
          inputEl.focus();
        });
      });
      queueListEl.querySelectorAll('[data-del-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-del-idx'), 10);
          stagedQueue.splice(idx, 1);
          renderStagedQueue();
        });
      });
      refreshIcons(queueListEl);
    }

    async function sendQuestionText(text) {
      if (!text) {
        showToast({ title: 'Empty Question', message: 'Type a question before sending.', type: 'warning' });
        return;
      }
      sendBtn.disabled = true;
      try {
        await callFunction('sendQuestionAction', {
          interviewId,
          action: 'send',
          content: text
        });
        showToast({ title: 'Question Sent', message: 'Delivered in real time to candidate screen.', type: 'success' });
      } catch (err) {
        showToast({ title: 'Send Failed', message: err.message, type: 'danger' });
      } finally {
        sendBtn.disabled = false;
      }
    }

    sendBtn?.addEventListener('click', async () => {
      const text = inputEl.value.trim();
      await sendQuestionText(text);
      if (text) inputEl.value = '';
    });

    stageBtn?.addEventListener('click', () => {
      const text = inputEl.value.trim();
      if (!text) return;
      stagedQueue.push(text);
      inputEl.value = '';
      renderStagedQueue();
      showToast({ title: 'Question Staged', message: 'Added to your Next Question queue.', type: 'info' });
    });

    nextBtn?.addEventListener('click', async () => {
      if (stagedQueue.length === 0) return;
      const nextText = stagedQueue.shift();
      renderStagedQueue();
      await sendQuestionText(nextText);
    });

    withdrawBtn?.addEventListener('click', async () => {
      if (!currentActiveQuestionId) return;
      withdrawBtn.disabled = true;
      try {
        await callFunction('sendQuestionAction', {
          interviewId,
          action: 'withdraw',
          questionId: currentActiveQuestionId
        });
        showToast({ title: 'Question Withdrawn', message: 'Removed from candidate screen.', type: 'info' });
      } catch (err) {
        showToast({ title: 'Withdraw Failed', message: err.message, type: 'danger' });
      } finally {
        withdrawBtn.disabled = false;
      }
    });

    async function sendAnnouncement(msg) {
      if (!msg) return;
      try {
        await callFunction('sendAdminAnnouncement', { interviewId, message: msg });
        showToast({ title: 'Announcement Delivered', message: msg, type: 'success' });
      } catch (err) {
        showToast({ title: 'Announcement Failed', message: err.message, type: 'danger' });
      }
    }

    document.querySelectorAll('.preset-chip[data-announce]').forEach((btn) => {
      btn.addEventListener('click', () => sendAnnouncement(btn.getAttribute('data-announce')));
    });

    announceBtn?.addEventListener('click', async () => {
      const msg = announceInput.value.trim();
      if (!msg) return;
      await sendAnnouncement(msg);
      announceInput.value = '';
    });

    // Real-time questions history & delivery status
    const unsubQuestions = db.collection('interviewQuestions')
      .where('interviewId', '==', interviewId)
      .onSnapshot((snap) => {
        const items = snap.docs.map((d) => d.data())
          .sort((a, b) => global.VyronixUI.tsToMillis(a.sentAt) - global.VyronixUI.tsToMillis(b.sentAt));
        const activeQ = [...items].reverse().find((q) => q.status === 'active');
        currentActiveQuestionId = activeQ ? activeQ.questionId : null;

        if (withdrawBtn) withdrawBtn.disabled = !currentActiveQuestionId;

        if (activePreviewEl) {
          if (activeQ) {
            const statusLabel = activeQ.deliveryStatus === 'seen'
              ? '<span class="badge badge-success">Seen by Candidate</span>'
              : '<span class="badge badge-primary">Delivered</span>';
            activePreviewEl.innerHTML = `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                <span class="text-xs text-muted">Active Prompt &bull; Sent by ${escapeHtml(activeQ.sentByName)}</span>
                ${statusLabel}
              </div>
              <div style="font-size:13.5px;font-weight:600;white-space:pre-wrap;">${escapeHtml(activeQ.content)}</div>
            `;
          } else {
            activePreviewEl.innerHTML = `<span class="text-sm text-muted">No active question currently displayed to the candidate.</span>`;
          }
        }

        if (historyListEl) {
          if (items.length === 0) {
            historyListEl.innerHTML = `<div class="text-sm text-muted">No questions sent in this session yet.</div>`;
          } else {
            historyListEl.innerHTML = [...items].reverse().map((q) => `
              <div class="question-item-card ${q.status === 'active' && q.questionId === currentActiveQuestionId ? 'active-q' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                  <span class="text-xs text-muted">${escapeHtml(q.sentByName)} &bull; ${escapeHtml(formatTimestamp(q.sentAt))}</span>
                  <span class="badge ${q.status === 'withdrawn' ? 'badge-neutral' : q.deliveryStatus === 'seen' ? 'badge-success' : 'badge-primary'}">
                    ${escapeHtml(q.status === 'withdrawn' ? 'Withdrawn' : q.deliveryStatus === 'seen' ? 'Seen' : 'Delivered')}
                  </span>
                </div>
                <div class="text-sm" style="white-space:pre-wrap;">${escapeHtml(q.content)}</div>
              </div>
            `).join('');
          }
        }
      });

    renderStagedQueue();
    return { destroy: unsubQuestions };
  }

  global.VyronixQuestions = { initQuestionPanel };
})(window);
