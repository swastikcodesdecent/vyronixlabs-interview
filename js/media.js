/**
 * VYRONIX INTERVIEWOS — WebRTC Media & Firebase RTDB Signaling Engine
 * Supports simultaneous multi-admin viewing (CEO & Co-Founder) of both
 * Candidate Camera and Candidate Screen-Sharing streams with STUN/TURN support.
 */
(function (global) {
  'use strict';

  const { rtdb, config } = global.VyronixFirebase;

  function createPeerConnection(onIceCandidate, onTrack, onStateChange) {
    const pc = new RTCPeerConnection({ iceServers: config.iceServers });
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        onIceCandidate(event.candidate.toJSON());
      }
    };
    pc.ontrack = (event) => {
      if (onTrack) onTrack(event);
    };
    pc.onconnectionstatechange = () => {
      if (onStateChange) onStateChange(pc.connectionState);
    };
    return pc;
  }

  /**
   * Candidate Side Broadcaster:
   * Watches presence/{interviewId}/admins for connected CEO/Co-Founder viewers and
   * establishes independent WebRTC peer connections per viewer and per feedType ('camera' | 'screen').
   */
  function createCandidateBroadcaster({ interviewId, onAdminCountChange, onFeedConnectionState }) {
    const streams = { camera: null, screen: null };
    const peers = new Map(); // key: `${feedType}:${adminUid}` -> { pc, unsubs }
    const activeAdmins = new Set();

    const adminsRef = rtdb.ref(`presence/${interviewId}/admins`);
    const candPresenceRef = rtdb.ref(`presence/${interviewId}/candidate`);

    candPresenceRef.set({
      online: true,
      lastSeen: global.VyronixFirebase.rtdbTimestamp(),
      cameraActive: false,
      screenActive: false
    });
    candPresenceRef.onDisconnect().update({
      online: false,
      lastSeen: global.VyronixFirebase.rtdbTimestamp()
    });

    function cleanupPeer(key) {
      const entry = peers.get(key);
      if (!entry) return;
      entry.unsubs.forEach((fn) => fn());
      try { entry.pc.close(); } catch (e) { /* ignore */ }
      peers.delete(key);
    }

    async function startOfferFor(feedType, adminUid) {
      const stream = streams[feedType];
      if (!stream || stream.getTracks().length === 0) return;

      const key = `${feedType}:${adminUid}`;
      cleanupPeer(key);

      const basePath = `webrtc/${interviewId}/${feedType}/${adminUid}`;
      const roomRef = rtdb.ref(basePath);
      const candIceRef = roomRef.child('candidateCandidates');
      const adminIceRef = roomRef.child('adminCandidates');
      const answerRef = roomRef.child('answer');

      await roomRef.remove();

      const pc = createPeerConnection(
        (candJson) => candIceRef.push(candJson).catch(() => {}),
        null,
        (state) => {
          if (onFeedConnectionState) onFeedConnectionState(feedType, adminUid, state);
        }
      );

      stream.getTracks().forEach((track) => {
        if (track.readyState === 'live') {
          pc.addTrack(track, stream);
        }
      });

      const unsubs = [];
      let remoteDescSet = false;
      const pendingIce = [];

      const onAnswer = (snap) => {
        const answer = snap.val();
        if (!answer || pc.signalingState === 'closed' || remoteDescSet) return;
        pc.setRemoteDescription(new RTCSessionDescription(answer))
          .then(() => {
            remoteDescSet = true;
            while (pendingIce.length) {
              pc.addIceCandidate(new RTCIceCandidate(pendingIce.shift())).catch(() => {});
            }
          })
          .catch((err) => console.warn('[WebRTC Candidate] setRemoteDescription:', err.message));
      };
      answerRef.on('value', onAnswer);
      unsubs.push(() => answerRef.off('value', onAnswer));

      const onAdminIce = (snap) => {
        const c = snap.val();
        if (!c || pc.signalingState === 'closed') return;
        if (remoteDescSet) {
          pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
        } else {
          pendingIce.push(c);
        }
      };
      adminIceRef.on('child_added', onAdminIce);
      unsubs.push(() => adminIceRef.off('child_added', onAdminIce));

      // Listen for explicit renegotiate request from admin
      const reqRef = rtdb.ref(`presence/${interviewId}/admins/${adminUid}/renegotiate_${feedType}`);
      let firstReq = true;
      const onReq = (snap) => {
        if (firstReq) { firstReq = false; return; }
        if (snap.val()) startOfferFor(feedType, adminUid);
      };
      reqRef.on('value', onReq);
      unsubs.push(() => reqRef.off('value', onReq));

      peers.set(key, { pc, unsubs });

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await roomRef.child('offer').set({
        type: offer.type,
        sdp: offer.sdp,
        createdAt: Date.now()
      });
    }

    function setStream(feedType, stream) {
      streams[feedType] = stream;
      const active = Boolean(stream && stream.getTracks().some((t) => t.readyState === 'live'));
      candPresenceRef.update({
        [feedType === 'camera' ? 'cameraActive' : 'screenActive']: active,
        lastSeen: global.VyronixFirebase.rtdbTimestamp()
      }).catch(() => {});

      if (active) {
        activeAdmins.forEach((adminUid) => startOfferFor(feedType, adminUid));
      } else {
        activeAdmins.forEach((adminUid) => cleanupPeer(`${feedType}:${adminUid}`));
      }
    }

    const onAdminAdded = (snap) => {
      const adminUid = snap.key;
      activeAdmins.add(adminUid);
      if (onAdminCountChange) onAdminCountChange(activeAdmins.size);
      if (streams.camera) startOfferFor('camera', adminUid);
      if (streams.screen) startOfferFor('screen', adminUid);
    };

    const onAdminRemoved = (snap) => {
      const adminUid = snap.key;
      activeAdmins.delete(adminUid);
      cleanupPeer(`camera:${adminUid}`);
      cleanupPeer(`screen:${adminUid}`);
      if (onAdminCountChange) onAdminCountChange(activeAdmins.size);
    };

    adminsRef.on('child_added', onAdminAdded);
    adminsRef.on('child_removed', onAdminRemoved);

    function destroy() {
      adminsRef.off('child_added', onAdminAdded);
      adminsRef.off('child_removed', onAdminRemoved);
      Array.from(peers.keys()).forEach(cleanupPeer);
      candPresenceRef.update({
        online: false,
        cameraActive: false,
        screenActive: false,
        lastSeen: global.VyronixFirebase.rtdbTimestamp()
      }).catch(() => {});
    }

    return { setStream, destroy };
  }

  /**
   * Admin Side Viewer:
   * Registers presence for CEO or Co-Founder and subscribes to both camera & screen offers.
   */
  function createAdminViewer({ interviewId, adminUid, adminRole, cameraVideoEl, screenVideoEl, onStatus }) {
    const presenceRef = rtdb.ref(`presence/${interviewId}/admins/${adminUid}`);
    presenceRef.set({
      online: true,
      role: adminRole,
      lastSeen: global.VyronixFirebase.rtdbTimestamp()
    });
    presenceRef.onDisconnect().remove();

    const feedStates = { camera: null, screen: null };

    function attachFeed(feedType, videoEl) {
      const roomRef = rtdb.ref(`webrtc/${interviewId}/${feedType}/${adminUid}`);
      const offerRef = roomRef.child('offer');
      const candIceRef = roomRef.child('candidateCandidates');
      const adminIceRef = roomRef.child('adminCandidates');

      let pc = null;
      let iceUnsub = null;

      function teardownPc() {
        if (iceUnsub) { candIceRef.off('child_added', iceUnsub); iceUnsub = null; }
        if (pc) { try { pc.close(); } catch (e) { /* ignore */ } pc = null; }
      }

      const onOffer = async (snap) => {
        const offer = snap.val();
        if (!offer || !offer.sdp) {
          teardownPc();
          if (videoEl) videoEl.srcObject = null;
          if (onStatus) onStatus(feedType, 'waiting');
          return;
        }

        teardownPc();
        if (onStatus) onStatus(feedType, 'connecting');

        pc = createPeerConnection(
          (candJson) => adminIceRef.push(candJson).catch(() => {}),
          (event) => {
            if (videoEl && event.streams && event.streams[0]) {
              videoEl.srcObject = event.streams[0];
              videoEl.play().catch(() => {});
              if (onStatus) onStatus(feedType, 'connected');
            }
          },
          (state) => {
            if (onStatus) onStatus(feedType, state);
          }
        );

        const pendingIce = [];
        let remoteSet = false;

        iceUnsub = (iceSnap) => {
          const c = iceSnap.val();
          if (!c || !pc || pc.signalingState === 'closed') return;
          if (remoteSet) {
            pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          } else {
            pendingIce.push(c);
          }
        };
        candIceRef.on('child_added', iceUnsub);

        try {
          await pc.setRemoteDescription(new RTCSessionDescription({ type: offer.type, sdp: offer.sdp }));
          remoteSet = true;
          while (pendingIce.length) {
            await pc.addIceCandidate(new RTCIceCandidate(pendingIce.shift())).catch(() => {});
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await roomRef.child('answer').set({ type: answer.type, sdp: answer.sdp });
        } catch (err) {
          console.warn(`[WebRTC Admin ${feedType}] Offer handling error:`, err.message);
          if (onStatus) onStatus(feedType, 'failed');
        }
      };

      offerRef.on('value', onOffer);
      feedStates[feedType] = () => {
        offerRef.off('value', onOffer);
        teardownPc();
      };
    }

    attachFeed('camera', cameraVideoEl);
    attachFeed('screen', screenVideoEl);

    function requestReconnect(feedType) {
      presenceRef.update({
        [`renegotiate_${feedType}`]: Date.now()
      }).catch(() => {});
    }

    function destroy() {
      if (feedStates.camera) feedStates.camera();
      if (feedStates.screen) feedStates.screen();
      presenceRef.remove().catch(() => {});
    }

    return { requestReconnect, destroy };
  }

  global.VyronixMedia = {
    createCandidateBroadcaster,
    createAdminViewer
  };
})(window);
