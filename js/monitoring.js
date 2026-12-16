/**
 * VYRONIX INTERVIEWOS — Candidate Browser Integrity Monitoring
 * Uses Fullscreen API, Page Visibility API, focus/blur events, and network events.
 * Warning policy (1/2/3) is enforced and persisted server-side via Cloud Functions.
 */
(function (global) {
  'use strict';

  const { callFunction } = global.VyronixFirebase;

  const WARNING_MESSAGES = {
    1: 'You have left the interview environment. Please remain on the interview screen. This activity has been recorded.',
    2: 'This is your second warning. Further interruptions may affect your interview evaluation.',
    3: 'You have reached the maximum warning limit. The interviewers have been notified.'
  };

  function createIntegrityMonitor({ interviewId, onWarningUpdate, onFullscreenChange }) {
    let active = false;
    let lastEventTs = 0;

    async function sendEvent(eventType, details = '') {
      if (!active) return null;
      try {
        const res = await callFunction('reportMonitoringEvent', {
          interviewId,
          eventType,
          details
        });
        if (res && !res.ignored && !res.deduplicated && res.warningIssued && onWarningUpdate) {
          onWarningUpdate({
            warningCount: res.warningCount,
            warningThresholdReached: res.warningThresholdReached,
            message: WARNING_MESSAGES[Math.min(res.warningCount, 3)] || WARNING_MESSAGES[3]
          });
        }
        return res;
      } catch (err) {
        console.warn('[Monitoring] Event report notice:', err.message);
        return null;
      }
    }

    function handleVisibilityChange() {
      if (!active) return;
      if (document.hidden) {
        lastEventTs = Date.now();
        sendEvent('tab_switch', 'Document visibility became hidden');
      } else {
        sendEvent('tab_return', 'Candidate returned to interview tab');
      }
    }

    function handleWindowBlur() {
      if (!active) return;
      // Avoid duplicate call if visibilitychange just fired
      if (Date.now() - lastEventTs < 800 || document.hidden) return;
      lastEventTs = Date.now();
      sendEvent('window_blur', 'Interview window lost focus');
    }

    function handleWindowFocus() {
      if (!active) return;
      sendEvent('window_focus', 'Interview window regained focus');
    }

    function handleFullscreenChange() {
      const isFs = Boolean(document.fullscreenElement);
      if (onFullscreenChange) onFullscreenChange(isFs);
      if (!active) return;
      if (isFs) {
        sendEvent('fullscreen_enter', 'Candidate entered fullscreen');
      } else {
        sendEvent('fullscreen_exit', 'Candidate exited fullscreen');
      }
    }

    function handleOffline() {
      if (!active) return;
      sendEvent('network_disconnected', 'Browser went offline');
    }

    function handleOnline() {
      if (!active) return;
      sendEvent('network_reconnected', 'Browser connectivity restored');
    }

    async function requestFullscreen() {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
          return true;
        }
      } catch (err) {
        console.warn('[Monitoring] Fullscreen request declined or unsupported:', err.message);
      }
      return Boolean(document.fullscreenElement);
    }

    function start() {
      if (active) return;
      active = true;
      document.addEventListener('visibilitychange', handleVisibilityChange);
      global.addEventListener('blur', handleWindowBlur);
      global.addEventListener('focus', handleWindowFocus);
      document.addEventListener('fullscreenchange', handleFullscreenChange);
      global.addEventListener('offline', handleOffline);
      global.addEventListener('online', handleOnline);
    }

    function stop() {
      active = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      global.removeEventListener('blur', handleWindowBlur);
      global.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      global.removeEventListener('offline', handleOffline);
      global.removeEventListener('online', handleOnline);
    }

    return {
      start,
      stop,
      sendEvent,
      requestFullscreen,
      WARNING_MESSAGES
    };
  }

  global.VyronixMonitoring = { createIntegrityMonitor, WARNING_MESSAGES };
})(window);
