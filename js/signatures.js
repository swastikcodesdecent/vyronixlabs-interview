/**
 * VYRONIX INTERVIEWOS — Electronic Signature Pad Controller
 * Explicit approval action for CEO & Co-Founder decisions.
 */
(function (global) {
  'use strict';

  function initSignaturePad({ canvasEl, clearBtn }) {
    if (!canvasEl) return null;
    const ctx = canvasEl.getContext('2d');
    let drawing = false;
    let hasInk = false;

    function configure() {
      const rect = canvasEl.getBoundingClientRect();
      if (rect.width === 0) return;
      canvasEl.width = rect.width;
      canvasEl.height = 140;
      ctx.strokeStyle = '#3987F5';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    configure();
    global.addEventListener('resize', () => {
      if (!hasInk) configure();
    });

    function getPos(e) {
      const rect = canvasEl.getBoundingClientRect();
      const pt = e.touches ? e.touches[0] : e;
      return { x: pt.clientX - rect.left, y: pt.clientY - rect.top };
    }

    function onStart(e) {
      e.preventDefault();
      if (canvasEl.width === 0) configure();
      ctx.strokeStyle = '#3987F5';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      drawing = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    }

    function onMove(e) {
      if (!drawing) return;
      e.preventDefault();
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      hasInk = true;
    }

    function onEnd() {
      drawing = false;
    }

    canvasEl.addEventListener('mousedown', onStart);
    canvasEl.addEventListener('mousemove', onMove);
    global.addEventListener('mouseup', onEnd);
    canvasEl.addEventListener('touchstart', onStart, { passive: false });
    canvasEl.addEventListener('touchmove', onMove, { passive: false });
    canvasEl.addEventListener('touchend', onEnd);

    function clear() {
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      hasInk = false;
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', clear);
    }

    return {
      hasSignature: () => hasInk,
      toDataUrl: () => (hasInk ? canvasEl.toDataURL('image/png') : ''),
      clear,
      refreshSize: configure
    };
  }

  global.VyronixSignatures = { initSignaturePad };
})(window);
