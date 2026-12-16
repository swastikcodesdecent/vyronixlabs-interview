/**
 * VYRONIX INTERVIEWOS — Shared UI Utilities
 * Toasts, confirmation modals, XSS sanitization, CSV export, PDF generation, theme toggle, formatting.
 */
(function (global) {
  'use strict';

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function refreshIcons(root) {
    if (global.lucide && typeof global.lucide.createIcons === 'function') {
      global.lucide.createIcons(root ? { root } : undefined);
    }
  }

  function ensureToastContainer() {
    let el = document.getElementById('vyronix-toast-container');
    if (!el) {
      el = document.createElement('div');
      el.id = 'vyronix-toast-container';
      el.className = 'toast-container';
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast({ title, message = '', type = 'info', duration = 4500 }) {
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    const iconName =
      type === 'success' ? 'check-circle-2' :
      type === 'warning' ? 'alert-triangle' :
      type === 'danger' ? 'alert-octagon' : 'info';

    const iconColor =
      type === 'success' ? 'var(--success)' :
      type === 'warning' ? 'var(--warning)' :
      type === 'danger' ? 'var(--danger)' : 'var(--primary-blue)';

    toast.innerHTML = `
      <i data-lucide="${iconName}" style="width:18px;height:18px;color:${iconColor};flex-shrink:0;margin-top:2px;"></i>
      <div class="toast-body">
        <div class="toast-title">${escapeHtml(title)}</div>
        ${message ? `<div class="toast-message">${escapeHtml(message)}</div>` : ''}
      </div>
      <button type="button" class="btn btn-ghost btn-sm" aria-label="Dismiss" style="padding:2px 4px;">
        <i data-lucide="x" style="width:14px;height:14px;"></i>
      </button>
    `;

    const dismiss = () => {
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    };

    toast.querySelector('button').addEventListener('click', dismiss);
    container.appendChild(toast);
    refreshIcons(toast);

    if (duration > 0) {
      setTimeout(dismiss, duration);
    }
  }

  function showConfirm({
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    variant = 'primary',
    requireReason = false,
    reasonLabel = 'Reason',
    reasonPlaceholder = 'Enter details...'
  }) {
    return new Promise((resolve) => {
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal-dialog" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3 style="font-size:16px;">${escapeHtml(title)}</h3>
            <button type="button" class="btn btn-ghost btn-icon" data-action="close">
              <i data-lucide="x"></i>
            </button>
          </div>
          <div class="modal-body">
            <p style="margin:0;color:var(--text-secondary);line-height:1.6;">${escapeHtml(message)}</p>
            ${requireReason ? `
              <div class="form-group" style="margin-top:16px;">
                <label class="form-label">${escapeHtml(reasonLabel)} <span class="req">*</span></label>
                <textarea class="form-textarea" id="confirm-reason-input" placeholder="${escapeHtml(reasonPlaceholder)}" style="min-height:80px;"></textarea>
                <div class="form-error hidden" id="confirm-reason-error">Please enter a reason to continue.</div>
              </div>
            ` : ''}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-action="cancel">${escapeHtml(cancelLabel)}</button>
            <button type="button" class="btn btn-${escapeHtml(variant)}" data-action="confirm">${escapeHtml(confirmLabel)}</button>
          </div>
        </div>
      `;

      document.body.appendChild(backdrop);
      refreshIcons(backdrop);

      const close = (result) => {
        backdrop.remove();
        resolve(result);
      };

      backdrop.querySelector('[data-action="close"]').addEventListener('click', () => close(requireReason ? null : false));
      backdrop.querySelector('[data-action="cancel"]').addEventListener('click', () => close(requireReason ? null : false));
      backdrop.querySelector('[data-action="confirm"]').addEventListener('click', () => {
        if (requireReason) {
          const val = backdrop.querySelector('#confirm-reason-input').value.trim();
          if (!val) {
            backdrop.querySelector('#confirm-reason-error').classList.remove('hidden');
            return;
          }
          close({ confirmed: true, reason: val });
        } else {
          close(true);
        }
      });
    });
  }

  function formatTimestamp(ts, includeTime = true) {
    if (!ts) return '—';
    let date;
    if (typeof ts.toDate === 'function') {
      date = ts.toDate();
    } else if (typeof ts === 'number') {
      date = new Date(ts);
    } else if (ts instanceof Date) {
      date = ts;
    } else if (ts.seconds) {
      date = new Date(ts.seconds * 1000);
    } else {
      date = new Date(ts);
    }
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('en-US', includeTime
      ? { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }
      : { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatDurationSeconds(totalSec) {
    const s = Math.max(0, Math.floor(totalSec || 0));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  }

  function statusBadge(status) {
    const map = {
      scheduled: { cls: 'badge-primary', label: 'Scheduled' },
      verified: { cls: 'badge-primary', label: 'Portal Opened' },
      terms_signed: { cls: 'badge-primary', label: 'Terms Signed' },
      device_ready: { cls: 'badge-primary', label: 'Devices Ready' },
      in_progress: { cls: 'badge-warning badge-dot', label: 'In Progress' },
      live: { cls: 'badge-warning badge-dot', label: 'Live' },
      completed: { cls: 'badge-success', label: 'Completed' },
      cancelled: { cls: 'badge-neutral', label: 'Cancelled' },
      Selected: { cls: 'badge-success', label: 'Selected' },
      'On Hold': { cls: 'badge-warning', label: 'On Hold' },
      Rejected: { cls: 'badge-danger', label: 'Rejected' },
      'Further Interview Required': { cls: 'badge-primary', label: 'Further Interview' },
      Pending: { cls: 'badge-neutral', label: 'Pending' },
      approved: { cls: 'badge-success', label: 'Approved' },
      partial: { cls: 'badge-warning', label: '1 of 2 Signed' },
      pending: { cls: 'badge-neutral', label: 'Pending' }
    };
    const item = map[status] || { cls: 'badge-neutral', label: status || 'Unknown' };
    return `<span class="badge ${item.cls}">${escapeHtml(item.label)}</span>`;
  }

  function exportCsv(filename, headers, rows) {
    const escapeCell = (val) => {
      const str = val === null || val === undefined ? '' : String(val);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const lines = [headers.map(escapeCell).join(',')];
    rows.forEach((row) => {
      lines.push(row.map(escapeCell).join(','));
    });
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function initTheme() {
    document.documentElement.setAttribute('data-theme', 'dark');
    try {
      global.localStorage.setItem('vyronix_theme', 'dark');
    } catch (e) { /* ignore */ }
    return 'dark';
  }

  function toggleTheme() {
    document.documentElement.setAttribute('data-theme', 'dark');
    return 'dark';
  }

  async function copyText(text, successMsg = 'Copied to clipboard') {
    try {
      await navigator.clipboard.writeText(text);
      showToast({ title: successMsg, type: 'success' });
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast({ title: successMsg, type: 'success' });
      return true;
    }
  }

  /**
   * Generate a professional PDF using jsPDF (loaded from CDN).
   */
  function generateSignedAgreementPdf({ candidateName, position, interviewId, termsVersion, termsContent, legalName, signatureDataUrl, signedAtText }) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      showToast({ title: 'PDF Library Loading', message: 'Please try again in a moment.', type: 'warning' });
      return;
    }
    const { jsPDF } = global.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    doc.setFillColor(16, 43, 80);
    doc.rect(0, 0, 595, 76, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('VYRONIX LABS — SIGNED INTERVIEW AGREEMENT', 40, 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Interview ID: ${interviewId}   |   Terms Version: ${termsVersion}`, 40, 56);

    doc.setTextColor(23, 43, 77);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('Candidate Details', 40, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Candidate Name: ${candidateName}`, 40, 124);
    doc.text(`Applied Position: ${position}`, 40, 140);
    doc.text(`Full Legal Name Signed: ${legalName}`, 40, 156);
    doc.text(`Signed Timestamp: ${signedAtText}`, 40, 172);

    doc.setDrawColor(226, 232, 240);
    doc.line(40, 186, 555, 186);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Terms & Conditions Accepted', 40, 206);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(termsContent || '', 515);
    let y = 224;
    for (let i = 0; i < lines.length; i++) {
      if (y > 700) {
        doc.addPage();
        y = 50;
      }
      doc.text(lines[i], 40, y);
      y += 13;
    }

    if (y > 640) {
      doc.addPage();
      y = 50;
    }
    y += 18;
    doc.setDrawColor(226, 232, 240);
    doc.line(40, y, 555, y);
    y += 22;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Electronic Signature', 40, y);
    y += 10;

    if (signatureDataUrl) {
      try {
        doc.addImage(signatureDataUrl, 'PNG', 40, y, 200, 68);
      } catch (e) { /* ignore image failure */ }
    }
    y += 82;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`Electronically signed by ${legalName} on ${signedAtText}`, 40, y);

    doc.save(`Vyronix-Agreement-${interviewId}.pdf`);
  }

  function generateEvaluationReportPdf({ interview, evaluation, approvals, events }) {
    if (!global.jspdf || !global.jspdf.jsPDF) {
      showToast({ title: 'PDF Library Loading', message: 'Please try again in a moment.', type: 'warning' });
      return;
    }
    const { jsPDF } = global.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });

    doc.setFillColor(16, 43, 80);
    doc.rect(0, 0, 595, 80, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text('VYRONIX INTERVIEWOS — EVALUATION REPORT', 40, 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Interview ID: ${interview.interviewId}  |  Generated: ${new Date().toLocaleString()}`, 40, 56);

    let y = 108;
    doc.setTextColor(23, 43, 77);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('Candidate Summary', 40, y);
    y += 18;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(`Name: ${interview.candidateName}    Email: ${interview.candidateEmail}`, 40, y);
    y += 16;
    doc.text(`Position: ${interview.position} (${interview.department})    Type: ${interview.interviewType}`, 40, y);
    y += 16;
    doc.text(`Scheduled: ${interview.scheduledDate} ${interview.scheduledTime}    Status: ${interview.status}`, 40, y);
    y += 24;

    if (evaluation) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text(`Final Decision: ${evaluation.finalDecision} (${evaluation.approvalStatus.toUpperCase()})`, 40, y);
      y += 20;

      const r = evaluation.ratings || {};
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text(`Technical: ${r.technical || '-'}/10   Communication: ${r.communication || '-'}/10   Problem-Solving: ${r.problemSolving || '-'}/10`, 40, y);
      y += 15;
      doc.text(`Confidence: ${r.confidence || '-'}/10   Role-Specific: ${r.roleSpecific || '-'}/10   Overall: ${r.overall || '-'}/10`, 40, y);
      y += 22;

      if (evaluation.notes) {
        doc.setFont('helvetica', 'bold');
        doc.text('Interviewer Notes:', 40, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        const noteLines = doc.splitTextToSize(evaluation.notes, 515);
        doc.text(noteLines, 40, y);
        y += noteLines.length * 13 + 10;
      }

      if (evaluation.finalRemarks) {
        doc.setFont('helvetica', 'bold');
        doc.text('Final Remarks:', 40, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        const remLines = doc.splitTextToSize(evaluation.finalRemarks, 515);
        doc.text(remLines, 40, y);
        y += remLines.length * 13 + 14;
      }
    }

    if (approvals && approvals.length) {
      if (y > 680) { doc.addPage(); y = 50; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Electronic Approval Audit Trail', 40, y);
      y += 16;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      approvals.forEach((ap) => {
        if (y > 740) { doc.addPage(); y = 50; }
        doc.text(`v${ap.decisionVersion} | ${ap.adminTitle} (${ap.adminName}) | Decision: ${ap.decision} | Signed: ${ap.signatureText} @ ${formatTimestamp(ap.signedAt)}`, 40, y);
        y += 14;
      });
      y += 12;
    }

    if (events && events.length) {
      if (y > 660) { doc.addPage(); y = 50; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('Session Activity & Integrity Log (Latest 25)', 40, y);
      y += 16;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      events.slice(0, 25).forEach((ev) => {
        if (y > 750) { doc.addPage(); y = 50; }
        const line = `[${formatTimestamp(ev.timestamp)}] (${ev.source}) ${ev.description}`;
        const wrapped = doc.splitTextToSize(line, 515);
        doc.text(wrapped, 40, y);
        y += wrapped.length * 12 + 3;
      });
    }

    doc.save(`Vyronix-Evaluation-${interview.interviewId}.pdf`);
  }

  global.VyronixUI = {
    escapeHtml,
    refreshIcons,
    showToast,
    showConfirm,
    formatTimestamp,
    formatDurationSeconds,
    statusBadge,
    exportCsv,
    initTheme,
    toggleTheme,
    copyText,
    generateSignedAgreementPdf,
    generateEvaluationReportPdf
  };
})(window);
