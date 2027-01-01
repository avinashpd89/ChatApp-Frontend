import React, {
  createContext,
  useState,
  useRef,
  useEffect,
  useContext,
} from "react";
import { useSocketContext } from "./SocketContext";
import Peer from "simple-peer";
import { useAuth } from "./Authprovider";

import toast from "react-hot-toast";
import RingingSound from "../assets/Ringing.mp3";
import useConversation from "../zustand/useConversation";

const CallContext = createContext();

export const MAX_CALL_PARTICIPANTS = 6;
const UNANSWERED_CALL_TIMEOUT_MS = 60 * 1000;
export const useCall = () => useContext(CallContext);

export const CallProvider = ({ children }) => {
  const { addCallHistory } = useConversation();
  const [callAccepted, setCallAccepted] = useState(false);
  const [callEnded, setCallEnded] = useState(false);
  const [stream, setStream] = useState(null);
  const [call, setCall] = useState({});
  const [isCalling, setIsCalling] = useState(false);
  const [isCallRejected, setIsCallRejected] = useState(false);
  const [remoteStream, setRemoteStream] = useState(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOff, setIsCameraOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteScreenSharing, setRemoteScreenSharing] = useState(false);
  const [remoteSharingUsers, setRemoteSharingUsers] = useState({}); // { [userId]: boolean }
  const [incomingVideoSwitch, setIncomingVideoSwitch] = useState(null); // { from, fromName }

  // Group call state
  const [isGroupCall, setIsGroupCall] = useState(false);
  const [groupCallRoom, setGroupCallRoom] = useState(null);
  const [peers, setPeers] = useState([]); // Array of { peerId, stream, name, userId }

  // Auth info for caller name
  const [authUser] = useAuth();
  const [targetUser, setTargetUser] = useState(null);

  const { socket } = useSocketContext();
  const myVideo = useRef();
  const userVideo = useRef();
  const connectionRef = useRef();
  const audioRef = useRef();
  const rejectTimeoutRef = useRef(null);
  const callTimeoutRef = useRef(null);
  const targetUserRef = useRef(null);
  const targetNameRef = useRef("User");
  const timeoutHandledRef = useRef(false);
  const isGroupCallRef = useRef(false);
  const callAcceptedRef = useRef(false);
  const peersCountRef = useRef(0);
  const callRef = useRef({});
  const screenStreamRef = useRef(null);
  const audioContextRef = useRef(null);
  const mixedAudioTrackRef = useRef(null);
  const isScreenSharingRef = useRef(false);
  const groupCallRoomRef = useRef(null);

  // Refs for checking state inside socket listeners (fixing stale closures)
  const streamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const authUserRef = useRef(authUser);
  const peersRef = useRef({}); // Map of socketId -> Peer Object
  const peerUserIdsRef = useRef({}); // Map of userId -> socketId (or temp key)
  const pendingPeerSignalsRef = useRef({}); // Map of socketId -> queued signals[]

  const clearRejectTimeout = () => {
    if (rejectTimeoutRef.current) {
      clearTimeout(rejectTimeoutRef.current);
      rejectTimeoutRef.current = null;
    }
  };

  const clearCallTimeout = () => {
    if (callTimeoutRef.current) {
      clearTimeout(callTimeoutRef.current);
      callTimeoutRef.current = null;
    }
  };

  useEffect(() => {
    targetUserRef.current = targetUser;
  }, [targetUser]);

  useEffect(() => {
    isGroupCallRef.current = isGroupCall;
  }, [isGroupCall]);

  useEffect(() => {
    callAcceptedRef.current = callAccepted;
  }, [callAccepted]);

  useEffect(() => {
    peersCountRef.current = peers.length;
  }, [peers.length]);

  useEffect(() => {
    callRef.current = call;
  }, [call]);

  useEffect(() => {
    isScreenSharingRef.current = isScreenSharing;
  }, [isScreenSharing]);

  useEffect(() => {
    groupCallRoomRef.current = groupCallRoom;
  }, [groupCallRoom]);

  useEffect(() => {
    authUserRef.current = authUser;
  }, [authUser]);

  useEffect(() => {
    remoteStreamRef.current = remoteStream;
  }, [remoteStream]);

  useEffect(() => {
    if (isCalling && call?.name) {
      targetNameRef.current = call.name;
    }
  }, [isCalling, call?.name]);

  // Auto-cut unanswered calls after 60 seconds on both calling and receiving sides
  useEffect(() => {
    clearCallTimeout();
    const isOutgoingWaiting = isCalling && !callAccepted;
    const isIncomingWaiting = !!call.isReceivingCall && !callAccepted;

    if (isOutgoingWaiting || isIncomingWaiting) {
      timeoutHandledRef.current = false;
      callTimeoutRef.current = setTimeout(() => {
        if (timeoutHandledRef.current) return;
        timeoutHandledRef.current = true;
        if (isOutgoingWaiting) {
          const targetName = targetNameRef.current || "User";
          const targetId = targetUserRef.current;
          if (socket && targetId) {
            socket.emit("endCall", { to: targetId });
          }
          toast.error(`Call not picked up by ${targetName}`, { duration: 5000 });
        } else {
          toast(`Missed call from ${call?.name || "Unknown"}`);
        }
        handleCallEnded();
      }, UNANSWERED_CALL_TIMEOUT_MS);
    }

    return () => {
      clearCallTimeout();
    };
  }, [isCalling, call.isReceivingCall, callAccepted]);

  useEffect(() => {
    audioRef.current = new Audio(RingingSound);
    audioRef.current.loop = true;
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    };
  }, []);

  useEffect(() => {
    if (call.isReceivingCall && !callAccepted && !isCallRejected) {
      audioRef.current.play().catch((error) => {
        console.log("Audio play failed:", error);
      });
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    }
  }, [call.isReceivingCall, callAccepted, isCallRejected]);

  // Main Socket Listeners - Defined once to avoid re-binding issues
  useEffect(() => {
    if (!socket) return;

    const onCallUser = ({ from, name: callerName, signal, callType, profilepic }) => {
      console.log(
        "Client received incoming call from:",
        callerName,
        from,
        "Type:",
        callType,
      );
      addCallHistory({
        id: Date.now().toString(),
        contactId: from,
        name: callerName,
        profilepic: profilepic,
        type: callType,
        direction: "incoming",
        timestamp: new Date().toISOString()
      }, authUser?.user?._id);
      setCall({
        isReceivingCall: true,
        from,
        name: callerName,
        signal,
        callType,
        profilepic,
      });
      setIsCallRejected(false);
      setCallAccepted(false);
      setCallEnded(false);
      setTargetUser(null);
    };

    const onCallAccepted = (signal) => {
      console.log("Call accepted signal received from peer");
      clearCallTimeout();
      setCallAccepted(true);
      if (connectionRef.current && signal) {
        console.log("Signaling peer with acceptance data");
        const cleanSignal =
          signal.type && signal.sdp
            ? { type: signal.type, sdp: signal.sdp }
            : signal;
        try {
          connectionRef.current.signal(cleanSignal);
        } catch (err) {
          console.error("Error applying callAccepted signal:", err);
        }
      }
    };

    const onCallRejected = () => {
      if (isGroupCallRef.current || callAcceptedRef.current) {
        console.log("Ignoring callRejected during active/group call");
        return;
      }
      console.log("Call was rejected by receiver");
      clearCallTimeout();
      clearRejectTimeout();
      setIsCallRejected(true);
      toast.error("Call was rejected");
      rejectTimeoutRef.current = setTimeout(() => {
        rejectTimeoutRef.current = null;
        handleCallEnded();
      }, 1500);
    };

    const onGroupCallDeclined = ({ name: declinedName }) => {
      toast(`${declinedName || "User"} declined the call`);
    };

    const onCallEndedEvent = () => {
      if (isGroupCallRef.current && peersCountRef.current > 1) {
        console.log("Ignoring endCall during active multi-user group call");
        toast("A participant left the call");
        return;
      }
      console.log("Call ended event received from server");
      clearCallTimeout();
      handleCallEnded();
    };

    const onCallTimeout = ({ reason } = {}) => {
      console.log("Call timed out:", reason);
      clearCallTimeout();
      if (timeoutHandledRef.current) return;
      timeoutHandledRef.current = true;
      if (reason === "missed") {
        toast("Missed call");
      } else {
        const targetName = targetNameRef.current || "User";
        toast.error(`Call not picked up by ${targetName}`, { duration: 5000 });
      }
      handleCallEnded();
    };

    // GROUP CALL LISTENERS
    const onGroupCallInvitation = ({
      roomId,
      callType,
      callerName,
      callerId,
      participants,
    }) => {
      console.log(
        `Received group call invitation from ${callerName} for room ${roomId}`,
      );
      addCallHistory({
        id: Date.now().toString(),
        contactId: roomId,
        name: callerName,
        profilepic: null,
        type: callType,
        direction: "incoming",
        timestamp: new Date().toISOString(),
        isGroup: true
      }, authUserRef.current?.user?._id);
      setCall({
        isReceivingCall: true,
        isGroupCall: true,
        roomId,
        callType,
        name: callerName,
        from: callerId,
        participants,
      });
      setIsCallRejected(false);
      setCallAccepted(false);
      setCallEnded(false);
    };

    const onCallUpgradedToGroup = ({ roomId, callType, fromUserId, fromSocketId, fromName }) => {
      if (!roomId) return;
      console.log(`1-on-1 call upgraded to group room ${roomId} by ${fromName} (${fromUserId})`);
      promoteOneToOneToGroup(roomId, fromUserId, fromName, fromSocketId);
      if (callType && !callRef.current?.callType) {
        setCall((prev) => ({ ...prev, callType }));
      }
      socket.emit("join-group-call", {
        roomId,
        userId: authUserRef.current?.user?._id,
        name: authUserRef.current?.user?.name || "Unknown",
      });
    };

    const onExistingParticipants = ({ participants }) => {
      console.log("Received existing participants:", participants);
      // Create peer connections to all existing participants we aren't already connected to
      (participants || []).forEach((participant) => {
        if (registerOrRekeyPeerForUser(participant.userId, participant.socketId, participant.name)) {
          return;
        }
        createPeerConnection(
          participant.socketId,
          participant.userId,
          participant.name,
          true, // initiator
        );
      });
    };

    const onUserJoinedCall = ({ socketId, userId, name }) => {
      console.log(`User ${name} joined the call`);
      if (registerOrRekeyPeerForUser(userId, socketId, name)) {
        return;
      }
      createPeerConnection(socketId, userId, name, false);
    };

    const onPeerSignal = ({ signal, callerId, callerName, socketId }) => {
      // console.log(`Received signal from peer ${callerName} (${socketId})`);
      const peer = peersRef.current[socketId];
      if (peer && !peer.destroyed) {
        try {
          peer.signal(signal);
        } catch (err) {
          console.error(`Error applying peer signal from ${callerName}:`, err);
        }
      } else {
        // Buffer signal in case local stream or peer isn't ready yet
        if (!pendingPeerSignalsRef.current[socketId]) {
          pendingPeerSignalsRef.current[socketId] = [];
        }
        pendingPeerSignalsRef.current[socketId].push(signal);

        if (streamRef.current) {
          console.log(
            "Peer not found for signal, creating non-initiator peer",
            socketId,
          );
          createPeerConnection(socketId, callerId, callerName, false);
        }
      }
    };

    const onUserLeftCall = ({ socketId, userId }) => {
      console.log(`User left the call: ${socketId}`);
      // Remove peer connection
      if (peersRef.current[socketId]) {
        peersRef.current[socketId].destroy();
        delete peersRef.current[socketId];
      }
      if (userId && peerUserIdsRef.current[userId] === socketId) {
        delete peerUserIdsRef.current[userId];
      }
      delete pendingPeerSignalsRef.current[socketId];
      setPeers((prev) => prev.filter((p) => p.peerId !== socketId && (!userId || p.userId !== userId)));
      if (userId) {
        setRemoteSharingUsers((prev) => {
          if (!prev[userId]) return prev;
          const next = { ...prev };
          delete next[userId];
          return next;
        });
      }
    };

    const onGroupCallFull = ({ maxParticipants }) => {
      toast.error(`Maximum ${maxParticipants || MAX_CALL_PARTICIPANTS} users allowed in a call`);
    };

    const onScreenShareStatus = ({ userId: sharingUserId, isSharing }) => {
      if (isGroupCallRef.current && sharingUserId) {
        setRemoteSharingUsers((prev) => ({
          ...prev,
          [sharingUserId]: !!isSharing,
        }));
      } else {
        setRemoteScreenSharing(!!isSharing);
      }
    };

    const onRenegotiateOffer = async ({ from, fromSocketId, offer }) => {
      const pc =
        (isGroupCallRef.current && fromSocketId && peersRef.current[fromSocketId]?._pc) ||
        connectionRef.current?._pc;
      if (!pc || !offer?.sdp) return;
      try {
        await pc.setRemoteDescription(
          new RTCSessionDescription({ type: offer.type || "offer", sdp: offer.sdp })
        );
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        const completeAnswer = await waitForCompleteSdp(pc, 4000);
        if (completeAnswer?.sdp) {
          socket.emit("renegotiate-answer", {
            to: from,
            targetSocketId: isGroupCallRef.current ? fromSocketId : undefined,
            answer: completeAnswer,
          });
        }
      } catch (err) {
        console.error("Error handling renegotiate-offer:", err);
      }
    };

    const onRenegotiateAnswer = async ({ fromSocketId, answer }) => {
      const pc =
        (isGroupCallRef.current && fromSocketId && peersRef.current[fromSocketId]?._pc) ||
        connectionRef.current?._pc;
      if (!pc || !answer?.sdp) return;
      try {
        if (pc.signalingState === "have-local-offer") {
          await pc.setRemoteDescription(
            new RTCSessionDescription({ type: answer.type || "answer", sdp: answer.sdp })
          );
        }
      } catch (err) {
        console.error("Error handling renegotiate-answer:", err);
      }
    };

    const onVideoSwitchRequest = ({ from, fromName }) => {
      if (!from) return;
      setIncomingVideoSwitch({ from, fromName: fromName || "User" });
    };

    const onVideoSwitchResponse = async ({ from, accepted }) => {
      if (!accepted) {
        toast("The other user stayed on audio call");
        return;
      }
      await upgradeCallToVideo(from, true);
    };

    socket.on("callUser", onCallUser);
    socket.on("callAccepted", onCallAccepted);
    socket.on("callRejected", onCallRejected);
    socket.on("group-call-declined", onGroupCallDeclined);
    socket.on("callEnded", onCallEndedEvent);
    socket.on("callTimeout", onCallTimeout);
    socket.on("group-call-invitation", onGroupCallInvitation);
    socket.on("call-upgraded-to-group", onCallUpgradedToGroup);
    socket.on("group-call-full", onGroupCallFull);
    socket.on("existing-participants", onExistingParticipants);
    socket.on("user-joined-call", onUserJoinedCall);
    socket.on("peer-signal", onPeerSignal);
    socket.on("user-left-call", onUserLeftCall);
    socket.on("screen-share-status", onScreenShareStatus);
    socket.on("renegotiate-offer", onRenegotiateOffer);
    socket.on("renegotiate-answer", onRenegotiateAnswer);
    socket.on("video-switch-request", onVideoSwitchRequest);
    socket.on("video-switch-response", onVideoSwitchResponse);

    return () => {
      socket.off("callUser", onCallUser);
      socket.off("callAccepted", onCallAccepted);
      socket.off("callRejected", onCallRejected);
      socket.off("group-call-declined", onGroupCallDeclined);
      socket.off("callEnded", onCallEndedEvent);
      socket.off("callTimeout", onCallTimeout);
      socket.off("group-call-invitation", onGroupCallInvitation);
      socket.off("call-upgraded-to-group", onCallUpgradedToGroup);
      socket.off("group-call-full", onGroupCallFull);
      socket.off("existing-participants", onExistingParticipants);
      socket.off("user-joined-call", onUserJoinedCall);
      socket.off("peer-signal", onPeerSignal);
      socket.off("user-left-call", onUserLeftCall);
      socket.off("screen-share-status", onScreenShareStatus);
      socket.off("renegotiate-offer", onRenegotiateOffer);
      socket.off("renegotiate-answer", onRenegotiateAnswer);
      socket.off("video-switch-request", onVideoSwitchRequest);
      socket.off("video-switch-response", onVideoSwitchResponse);
    };
  }, [socket]);

  // Re-key an existing peer connection when a promoted 1-on-1 user joins the room with their socketId
  const registerOrRekeyPeerForUser = (userId, newSocketId, name) => {
    if (!userId || !newSocketId) return false;
    const existingKey = peerUserIdsRef.current[userId];
    if (!existingKey) return false;
    const existingPeer = peersRef.current[existingKey];
    if (!existingPeer || existingPeer.destroyed) {
      delete peerUserIdsRef.current[userId];
      delete peersRef.current[existingKey];
      return false;
    }
    if (existingKey !== newSocketId) {
      peersRef.current[newSocketId] = existingPeer;
      delete peersRef.current[existingKey];
      peerUserIdsRef.current[userId] = newSocketId;
      setPeers((prev) =>
        prev.map((p) =>
          p.userId === userId || p.peerId === existingKey
            ? { ...p, peerId: newSocketId, name: name || p.name }
            : p
        )
      );
    }
    // Flush any queued signals for this socketId
    const queued = pendingPeerSignalsRef.current[newSocketId];
    if (queued?.length) {
      delete pendingPeerSignalsRef.current[newSocketId];
      queued.forEach((sig) => {
        try {
          existingPeer.signal(sig);
        } catch (err) {
          console.error("Error flushing queued peer signal:", err);
        }
      });
    }
    return true;
  };

  // Promote an active 1-on-1 PeerConnection into the group call mesh without dropping audio/video
  const promoteOneToOneToGroup = (roomId, otherUserId, otherName, otherSocketId = null) => {
    if (roomId) {
      setGroupCallRoom(roomId);
      groupCallRoomRef.current = roomId;
    }
    if (!isGroupCallRef.current) {
      setIsGroupCall(true);
      isGroupCallRef.current = true;
    }
    setCall((prev) => ({ ...prev, isGroupCall: true, roomId: roomId || prev.roomId }));

    if (otherUserId && connectionRef.current && !connectionRef.current.destroyed) {
      const peerKey = otherSocketId || `user-${otherUserId}`;
      const existingConn = connectionRef.current;
      const existingStream = remoteStreamRef.current;
      connectionRef.current = null;

      peersRef.current[peerKey] = existingConn;
      peerUserIdsRef.current[otherUserId] = peerKey;

      // Keep updating the peer's stream/error handlers if needed
      existingConn.on("stream", (remStream) => {
        setPeers((prev) =>
          prev.some((p) => p.userId === otherUserId)
            ? prev.map((p) => (p.userId === otherUserId ? { ...p, stream: remStream } : p))
            : [...prev, { peerId: peerKey, userId: otherUserId, name: otherName || "User", stream: remStream }]
        );
      });

      setPeers((prev) => {
        if (prev.some((p) => p.userId === otherUserId)) {
          return prev.map((p) =>
            p.userId === otherUserId
              ? { ...p, peerId: peerKey, stream: existingStream || p.stream }
              : p
          );
        }
        return [
          ...prev,
          {
            peerId: peerKey,
            userId: otherUserId,
            name: otherName || callRef.current?.name || "User",
            stream: existingStream || null,
          },
        ];
      });
    }
  };

  // Helper to create peer connection using REF for stream
  const createPeerConnection = (socketId, userId, name, initiator) => {
    if (!streamRef.current) {
      console.warn("No local stream available for peer connection to", name);
      return;
    }

    if (userId && registerOrRekeyPeerForUser(userId, socketId, name)) {
      return;
    }

    if (peersRef.current[socketId] && !peersRef.current[socketId].destroyed) {
      console.log(`Peer connection to ${name} (${socketId}) already exists.`);
      return;
    }

    console.log(`Creating peer connection to ${name}, initiator: ${initiator}`);

    const peer = new Peer({
      initiator,
      trickle: false,
      stream: streamRef.current, // USE REF HERE
      config: iceConfig,
    });

    // If we are already sharing screen when a new participant joins, send them the screen share
    if (isScreenSharingRef.current && screenStreamRef.current && peer._pc) {
      const screenVideoTrack = screenStreamRef.current.getVideoTracks?.()[0];
      if (screenVideoTrack) {
        const videoSender = peer._pc.getSenders().find((s) => s.track?.kind === "video");
        if (videoSender) {
          videoSender.replaceTrack(screenVideoTrack).catch(() => {});
        } else {
          peer._pc.addTrack(screenVideoTrack, screenStreamRef.current);
        }
      }
      if (mixedAudioTrackRef.current) {
        const audioSender = peer._pc.getSenders().find((s) => s.track?.kind === "audio");
        if (audioSender) {
          audioSender.replaceTrack(mixedAudioTrackRef.current).catch(() => {});
        }
      }
      if (groupCallRoomRef.current) {
        socket.emit("screen-share-status", {
          roomId: groupCallRoomRef.current,
          isSharing: true,
        });
      }
    }

    peer.on("signal", (signal) => {
      socket.emit("signal-to-peer", {
        targetSocketId: socketId,
        signal,
        callerId: authUserRef.current?.user?._id,
        callerName: authUserRef.current?.user?.name || "Unknown",
      });
    });

    peer.on("stream", (remoteStream) => {
      console.log(`Received stream from ${name}`);
      setPeers((prev) => {
        if (prev.some((p) => p.peerId === socketId || (userId && p.userId === userId))) {
          return prev.map((p) =>
            p.peerId === socketId || (userId && p.userId === userId)
              ? { ...p, peerId: socketId, stream: remoteStream }
              : p,
          );
        }
        return [
          ...prev,
          { peerId: socketId, userId, name, stream: remoteStream },
        ];
      });
    });

    peer.on("connect", () => {
      console.log(`Peer connected: ${name}`);
    });

    peer.on("error", (err) => {
      console.error(`Peer error with ${name}:`, err);
    });

    peersRef.current[socketId] = peer;
    if (userId) {
      peerUserIdsRef.current[userId] = socketId;
    }

    // Flush any signals that arrived while local stream/peer was initializing
    const queuedSignals = pendingPeerSignalsRef.current[socketId];
    if (queuedSignals?.length) {
      delete pendingPeerSignalsRef.current[socketId];
      queuedSignals.forEach((sig) => {
        try {
          peer.signal(sig);
        } catch (err) {
          console.error(`Error flushing buffered signal for ${name}:`, err);
        }
      });
    }
  };

  const cleanupScreenShareMedia = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        try {
          t.onended = null;
          t.stop();
        } catch (_) {}
      });
      screenStreamRef.current = null;
    }
    if (mixedAudioTrackRef.current) {
      try {
        mixedAudioTrackRef.current.stop();
      } catch (_) {}
      mixedAudioTrackRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch (_) {}
      audioContextRef.current = null;
    }
  };

  const handleCallEnded = () => {
    console.log("Call ended handler triggered");
    clearCallTimeout();
    clearRejectTimeout();
    timeoutHandledRef.current = false;
    cleanupScreenShareMedia();
    setIsScreenSharing(false);
    isScreenSharingRef.current = false;
    setRemoteScreenSharing(false);
    setRemoteSharingUsers({});
    setIncomingVideoSwitch(null);
    setCallEnded(false);
    setIsCalling(false);
    setCallAccepted(false);
    setCall({});
    setIsCallRejected(false);
    setRemoteStream(null);
    setTargetUser(null);
    setIsGroupCall(false);
    setGroupCallRoom(null);
    setPeers([]);
    setIsMuted(false);
    setIsCameraOff(false);

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }

    // Destroy all peer connections
    Object.values(peersRef.current).forEach((peer) => {
      if (peer) peer.destroy();
    });
    peersRef.current = {};
    peerUserIdsRef.current = {};
    pendingPeerSignalsRef.current = {};
    remoteStreamRef.current = null;

    if (connectionRef.current) {
      connectionRef.current.destroy();
      connectionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    }
  };

  // Effect to safely attach remote stream when video element is ready
  useEffect(() => {
    if (remoteStream && userVideo.current) {
      userVideo.current.srcObject = remoteStream;
      userVideo.current.play?.().catch((e) => console.log("Remote video play:", e));
    }
  }, [remoteStream, callAccepted, callEnded]);

  // Effect to safely attach local stream when video element is ready
  useEffect(() => {
    if (stream && myVideo.current) {
      myVideo.current.srcObject = isScreenSharingRef.current && screenStreamRef.current
        ? screenStreamRef.current
        : stream;
      myVideo.current.play?.().catch((e) => console.log("Local video play:", e));
    }
  }, [stream, callAccepted, isCalling, isGroupCall, isScreenSharing]);

  const iceConfig = {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:stun2.l.google.com:19302" },
    ],
  };

  const startLocalStream = async (video = true) => {
    try {
      const currentStream = await navigator.mediaDevices.getUserMedia({
        video,
        audio: true,
      });
      setStream(currentStream);
      streamRef.current = currentStream; // UPDATE REF

      if (myVideo.current) {
        myVideo.current.srcObject = currentStream;
      }
      return currentStream;
    } catch (error) {
      console.error("Error accessing media devices:", error);
      toast.error("Could not access camera/microphone");
    }
  };

  const callUser = async (
    id,
    name,
    profilepic,
    video = true,
    members = null,
  ) => {
    // If members array is provided, this is a group call
    if (members && members.length > 0) {
      await startGroupCall(id, name, profilepic, members, video);
      return;
    }

    addCallHistory({
      id: Date.now().toString(),
      contactId: id,
      name,
      profilepic,
      type: video ? "video" : "audio",
      direction: "outgoing",
      timestamp: new Date().toISOString()
    }, authUser?.user?._id);

    // Regular 1-to-1 call
    clearRejectTimeout();
    if (connectionRef.current) {
      connectionRef.current.destroy();
      connectionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setStream(null);
    }

    console.log(
      "Initiating call to:",
      id,
      "Name:",
      name,
      "Type:",
      video ? "video" : "audio",
    );
    setCallEnded(false);
    setIsCallRejected(false);
    setCallAccepted(false);
    setRemoteStream(null);
    setIsCalling(true);
    setTargetUser(id);
    targetUserRef.current = id;
    targetNameRef.current = name || "User";
    timeoutHandledRef.current = false;
    setCall({ name, profilepic, callType: video ? "video" : "audio" });
    const currentStream = await startLocalStream(video);
    if (!currentStream) {
      setIsCalling(false);
      return;
    }

    const peer = new Peer({
      initiator: true,
      trickle: false,
      stream: currentStream,
      config: iceConfig,
    });

    peer.on("signal", (data) => {
      console.log("Emitting callUser signal to server");
      socket.emit("callUser", {
        userToCall: id,
        signalData: data,
        from: authUser?.user?._id || socket.id,
        name: authUser?.user?.name || "Unknown",
        callType: video ? "video" : "audio",
        profilepic: authUser?.user?.profilepic,
      });
    });

    peer.on("stream", (remoteStream) => {
      console.log("Received remote stream (initiator side)", remoteStream);
      setRemoteStream(remoteStream);
    });

    peer.on("connect", () => {
      console.log("PEER CONNECTED (initiator)");
    });

    peer.on("error", (err) => {
      console.error("Peer error (initiator):", err);
    });

    connectionRef.current = peer;
  };

  const startGroupCall = async (groupId, groupName, profilepic, members, video = true) => {
    console.log(
      `Starting group call for ${groupName}, type: ${video ? "video" : "audio"}`,
    );
    addCallHistory({
      id: Date.now().toString(),
      contactId: groupId,
      name: groupName,
      profilepic,
      type: video ? "video" : "audio",
      direction: "outgoing",
      timestamp: new Date().toISOString(),
      isGroup: true
    }, authUser?.user?._id);
    setIsCalling(true);
    setIsGroupCall(true);
    setGroupCallRoom(groupId);
    setCall({
      name: groupName,
      callType: video ? "video" : "audio",
      isGroupCall: true,
      roomId: groupId,
    });

    const currentStream = await startLocalStream(video);
    if (!currentStream) {
      setIsCalling(false);
      setIsGroupCall(false);
      return;
    }

    // Emit start-group-call event
    socket.emit("start-group-call", {
      roomId: groupId,
      userId: authUser?.user?._id,
      name: authUser?.user?.name || "Unknown",
      callType: video ? "video" : "audio",
      members: members.map((m) => m._id),
    });

    setCallAccepted(true); // For the initiator, call is "accepted" immediately
  };

  const joinGroupCall = async (roomId, callType) => {
    console.log(`Joining group call room ${roomId}`);
    setIsGroupCall(true);
    setGroupCallRoom(roomId);

    const isVideo = callType === "video";
    const currentStream = await startLocalStream(isVideo);
    if (!currentStream) {
      return;
    }

    setCallAccepted(true);

    // Emit join-group-call event
    socket.emit("join-group-call", {
      roomId,
      userId: authUser?.user?._id,
      name: authUser?.user?.name || "Unknown",
    });
  };

  const answerCall = async () => {
    if (call.isGroupCall) {
      // Join group call
      await joinGroupCall(call.roomId, call.callType);
      return;
    }

    // Regular 1-to-1 call
    clearRejectTimeout();
    if (connectionRef.current) {
      connectionRef.current.destroy();
      connectionRef.current = null;
    }

    const isVideo = call.callType === "video";
    console.log(
      "Answering call from:",
      call.from,
      "Type:",
      call.callType,
      "isVideo:",
      isVideo,
    );

    if (!call.signal?.sdp) {
      toast.error("Incoming call signal missing");
      handleCallEnded();
      return;
    }

    const currentStream = await startLocalStream(isVideo);
    if (!currentStream) {
      handleCallEnded();
      return;
    }

    setCallEnded(false);
    setCallAccepted(true);

    const peer = new Peer({
      initiator: false,
      trickle: false,
      stream: currentStream,
      config: iceConfig,
    });

    peer.on("signal", (data) => {
      console.log("Emitting answerCall signal to server");
      socket.emit("answerCall", { signal: data, to: call.from });
    });

    peer.on("stream", (remoteStream) => {
      console.log("Received remote stream (receiver side)", remoteStream);
      setRemoteStream(remoteStream);
    });

    peer.on("connect", () => {
      console.log("PEER CONNECTED (receiver)");
    });

    peer.on("error", (err) => {
      console.error("Peer error (receiver):", err);
    });

    const cleanOffer = {
      type: call.signal.type || "offer",
      sdp: call.signal.sdp,
    };
    peer.signal(cleanOffer);
    connectionRef.current = peer;
  };

  const rejectCall = () => {
    if (call.from) {
      socket.emit("rejectCall", {
        to: call.from,
        roomId: call.roomId,
        isGroup: !!(call.isGroupCall || call.roomId),
        name: authUserRef.current?.user?.name || "User",
      });
    }
    handleCallEnded();
  };

  const leaveCall = () => {
    if (isGroupCall && groupCallRoom) {
      // Leave group call
      socket.emit("leave-group-call", {
        roomId: groupCallRoom,
        userId: authUser?.user?._id,
      });
    } else {
      // Leave 1-to-1 call
      const endCallTarget = call.from || targetUser;
      if (endCallTarget) {
        socket.emit("endCall", { to: endCallTarget });
      }
    }

    handleCallEnded();
  };

  const toggleMic = () => {
    if (stream) {
      const audioTrack = stream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        setIsMuted(!audioTrack.enabled);
      }
    }
  };

  const toggleCamera = () => {
    if (stream) {
      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        setIsCameraOff(!videoTrack.enabled);
      }
    }
  };

  const waitForCompleteSdp = (pc, timeoutMs = 4000) => {
    return new Promise((resolve) => {
      const toPlain = () => {
        const desc = pc.localDescription;
        if (!desc) return null;
        return { type: desc.type, sdp: desc.sdp };
      };
      if (pc.iceGatheringState === "complete") {
        resolve(toPlain());
        return;
      }
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        pc.removeEventListener?.("icegatheringstatechange", onStateChange);
        resolve(toPlain());
      };
      const onStateChange = () => {
        if (pc.iceGatheringState === "complete") finish();
      };
      const timer = setTimeout(finish, timeoutMs);
      pc.addEventListener?.("icegatheringstatechange", onStateChange);
    });
  };

  const getActivePeerConnections = () => {
    if (isGroupCallRef.current) {
      return Object.values(peersRef.current)
        .map((p) => p?._pc)
        .filter(Boolean);
    }
    return connectionRef.current?._pc ? [connectionRef.current._pc] : [];
  };

  const renegotiatePeerConnection = async (pc, remoteId, targetSocketId = null) => {
    if (!pc || (!remoteId && !targetSocketId) || !socket) return;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    const completeOffer = await waitForCompleteSdp(pc, 4000);
    if (completeOffer?.sdp) {
      socket.emit("renegotiate-offer", {
        to: remoteId,
        targetSocketId: targetSocketId || undefined,
        offer: completeOffer,
      });
    }
  };

  const emitScreenShareStatus = (isSharing) => {
    if (!socket) return;
    if (isGroupCallRef.current && groupCallRoomRef.current) {
      socket.emit("screen-share-status", {
        roomId: groupCallRoomRef.current,
        isSharing,
      });
    } else {
      const remoteId = callRef.current?.from || targetUserRef.current;
      if (remoteId) {
        socket.emit("screen-share-status", { to: remoteId, isSharing });
      }
    }
  };

  const stopScreenShare = async () => {
    cleanupScreenShareMedia();
    setIsScreenSharing(false);
    isScreenSharingRef.current = false;

    const pcs = getActivePeerConnections();
    const camTrack = streamRef.current?.getVideoTracks?.()[0] || null;
    const micTrack = streamRef.current?.getAudioTracks?.()[0] || null;

    for (const pc of pcs) {
      try {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (videoSender) {
          await videoSender.replaceTrack(camTrack);
        }
        const audioSender = pc.getSenders().find((s) => s.track?.kind === "audio");
        if (audioSender && micTrack) {
          await audioSender.replaceTrack(micTrack);
        }
      } catch (err) {
        console.error("Error restoring camera/mic after screen share:", err);
      }
    }

    if (myVideo.current && streamRef.current) {
      myVideo.current.srcObject = streamRef.current;
    }

    emitScreenShareStatus(false);
  };

  const startScreenShare = async () => {
    if (isScreenSharingRef.current) {
      await stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Screen sharing is not supported in this browser");
      return;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 30 } },
        audio: true,
      });
      screenStreamRef.current = screenStream;

      const screenVideoTrack = screenStream.getVideoTracks()[0];
      const screenAudioTrack = screenStream.getAudioTracks()[0] || null;
      if (!screenVideoTrack) {
        cleanupScreenShareMedia();
        toast.error("No video track available for screen share");
        return;
      }

      // Mix microphone + shared screen/tab audio into one track for seamless cross-platform playback
      let outgoingAudioTrack = null;
      if (screenAudioTrack && streamRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const destination = audioCtx.createMediaStreamDestination();
          const micTrack = streamRef.current.getAudioTracks()[0];
          if (micTrack) {
            audioCtx.createMediaStreamSource(new MediaStream([micTrack])).connect(destination);
          }
          audioCtx.createMediaStreamSource(new MediaStream([screenAudioTrack])).connect(destination);
          outgoingAudioTrack = destination.stream.getAudioTracks()[0] || null;
          mixedAudioTrackRef.current = outgoingAudioTrack;
        }
      }

      const targets = isGroupCallRef.current
        ? Object.entries(peersRef.current)
            .filter(([, p]) => p?._pc)
            .map(([socketId, p]) => ({ pc: p._pc, socketId, remoteId: null }))
        : connectionRef.current?._pc
        ? [{ pc: connectionRef.current._pc, socketId: null, remoteId: callRef.current?.from || targetUserRef.current }]
        : [];

      for (const { pc, socketId, remoteId } of targets) {
        const videoSender = pc.getSenders().find((s) => s.track?.kind === "video");
        if (videoSender) {
          await videoSender.replaceTrack(screenVideoTrack);
        } else {
          // Audio-only call (1-on-1 or group): add screen video track and renegotiate
          pc.addTrack(screenVideoTrack, screenStream);
          if (socketId || remoteId) {
            await renegotiatePeerConnection(pc, remoteId, socketId);
          }
        }

        if (outgoingAudioTrack) {
          const audioSender = pc.getSenders().find((s) => s.track?.kind === "audio");
          if (audioSender) {
            await audioSender.replaceTrack(outgoingAudioTrack);
          }
        }
      }

      // Preview shared screen locally
      if (myVideo.current) {
        myVideo.current.srcObject = screenStream;
      }

      screenVideoTrack.onended = () => {
        stopScreenShare();
      };

      setIsScreenSharing(true);
      isScreenSharingRef.current = true;
      emitScreenShareStatus(true);
    } catch (err) {
      cleanupScreenShareMedia();
      if (err?.name !== "NotAllowedError") {
        console.error("Error starting screen share:", err);
        toast.error("Could not start screen sharing");
      }
    }
  };

  const upgradeCallToVideo = async (remoteId, shouldSendOffer = false) => {
    const pc = connectionRef.current?._pc;
    if (!pc) return false;
    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false,
      });
      const videoTrack = camStream.getVideoTracks()[0];
      if (!videoTrack) return false;

      if (streamRef.current) {
        streamRef.current.addTrack(videoTrack);
        setStream(new MediaStream(streamRef.current.getTracks()));
      } else {
        streamRef.current = camStream;
        setStream(camStream);
      }

      if (myVideo.current && streamRef.current) {
        myVideo.current.srcObject = streamRef.current;
      }

      const existingVideoSender = pc.getSenders().find((s) => s.track?.kind === "video");
      if (existingVideoSender) {
        await existingVideoSender.replaceTrack(videoTrack);
      } else {
        pc.addTrack(videoTrack, streamRef.current);
      }

      setCall((prev) => ({ ...prev, callType: "video" }));
      setIsCameraOff(false);

      if (shouldSendOffer && remoteId && socket) {
        await renegotiatePeerConnection(pc, remoteId);
      }
      return true;
    } catch (err) {
      console.error("Error upgrading call to video:", err);
      toast.error("Could not access camera");
      return false;
    }
  };

  const requestVideoSwitch = () => {
    const remoteId = callRef.current?.from || targetUserRef.current;
    if (!socket || !remoteId) return;
    socket.emit("video-switch-request", {
      to: remoteId,
      fromName: authUser?.user?.name || "User",
    });
    toast("Video call request sent");
  };

  const acceptVideoSwitch = async () => {
    const req = incomingVideoSwitch;
    setIncomingVideoSwitch(null);
    if (!req?.from) return;
    const ok = await upgradeCallToVideo(req.from, false);
    if (socket) {
      socket.emit("video-switch-response", { to: req.from, accepted: ok });
    }
  };

  const declineVideoSwitch = () => {
    const req = incomingVideoSwitch;
    setIncomingVideoSwitch(null);
    if (req?.from && socket) {
      socket.emit("video-switch-response", { to: req.from, accepted: false });
    }
  };

  const inviteUserToCall = (userToInvite) => {
    if (!socket || !userToInvite?._id) return;

    const myId = authUser?.user?._id;
    if (userToInvite._id === myId) return;

    const activeIds = new Set(peers.map((p) => p.userId).filter(Boolean));
    if (myId) activeIds.add(myId);
    if (targetUser) activeIds.add(targetUser);
    if (call?.from) activeIds.add(call.from);

    if (activeIds.has(userToInvite._id)) {
      toast("User is already in this call");
      return;
    }

    if (activeIds.size >= MAX_CALL_PARTICIPANTS) {
      toast.error(`Maximum ${MAX_CALL_PARTICIPANTS} users allowed in a call`);
      return;
    }

    const roomId = groupCallRoomRef.current || groupCallRoom || `call-${myId}-${Date.now()}`;
    const existingPeerId = !isGroupCallRef.current
      ? targetUserRef.current || callRef.current?.from || null
      : null;

    // If upgrading from a 1-on-1 call, move the live connection into peers so video/audio stays alive
    if (existingPeerId) {
      promoteOneToOneToGroup(
        roomId,
        existingPeerId,
        callRef.current?.name || targetNameRef.current || "User",
      );
    } else {
      if (!groupCallRoomRef.current) {
        setGroupCallRoom(roomId);
        groupCallRoomRef.current = roomId;
      }
      if (!isGroupCallRef.current) {
        setIsGroupCall(true);
        isGroupCallRef.current = true;
      }
    }

    socket.emit("invite-to-call", {
      roomId,
      userId: myId,
      name: authUser?.user?.name || "Unknown",
      callType: call?.callType || "audio",
      inviteeId: userToInvite._id,
      existingPeerId,
    });

    toast.success(`Invited ${userToInvite.name || "user"} to the call`);
  };

  const participantIds = new Set(peers.map((p) => p.userId).filter(Boolean));
  if (authUser?.user?._id) participantIds.add(authUser.user._id);
  if (targetUser) participantIds.add(targetUser);
  const participantCount = Math.max(participantIds.size, callAccepted ? 2 : 1);

  return (
    <CallContext.Provider
      value={{
        call,
        callAccepted,
        myVideo,
        userVideo,
        stream,
        callEnded,
        isCalling,
        callUser,
        leaveCall,
        answerCall,
        rejectCall,
        isCallRejected,
        toggleMic,
        toggleCamera,
        isMuted,
        isCameraOff,
        // Screen share
        isScreenSharing,
        remoteScreenSharing,
        remoteSharingUsers,
        startScreenShare,
        stopScreenShare,
        // Audio -> Video switch
        incomingVideoSwitch,
        requestVideoSwitch,
        acceptVideoSwitch,
        declineVideoSwitch,
        // Group call additions
        isGroupCall,
        peers,
        startGroupCall,
        inviteUserToCall,
        participantCount,
        maxCallParticipants: MAX_CALL_PARTICIPANTS,
      }}>
      {children}
    </CallContext.Provider>
  );
};
