import React, { useState, useRef, useEffect } from "react";
import { useCall } from "../context/CallProvider";
import { useAuth } from "../context/Authprovider";
import useConversation from "../zustand/useConversation";
import toast from "react-hot-toast";
import {
  MdCallEnd,
  MdCall,
  MdMic,
  MdMicOff,
  MdVideocam,
  MdVideocamOff,
  MdScreenShare,
  MdStopScreenShare,
  MdPersonAdd,
  MdClose,
  MdAdd,
} from "react-icons/md";

const RemotePeerVideo = ({ stream, className }) => {
  const videoRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !stream) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    el.play?.().catch(() => {});
  }, [stream]);

  return (
    <video
      ref={videoRef}
      playsInline
      autoPlay
      className={className}
    />
  );
};

const CallInterface = () => {
  const {
    call,
    callAccepted,
    myVideo,
    userVideo,
    callEnded,
    leaveCall,
    answerCall,
    isCalling,
    rejectCall,
    isCallRejected,
    toggleMic,
    toggleCamera,
    isMuted,
    isCameraOff,
    isScreenSharing,
    remoteScreenSharing,
    remoteSharingUsers,
    startScreenShare,
    incomingVideoSwitch,
    requestVideoSwitch,
    acceptVideoSwitch,
    declineVideoSwitch,
    isGroupCall,
    peers,
    inviteUserToCall,
    participantCount,
    maxCallParticipants,
  } = useCall();
  const [authUser] = useAuth();
  const { users } = useConversation();
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [isLocalMain, setIsLocalMain] = useState(false);

  if (!call?.isReceivingCall && !isCalling && !callAccepted) return null;

  const isCallFull = participantCount >= (maxCallParticipants || 6);
  const existingIds = new Set(
    [
      authUser?.user?._id,
      call?.from,
      ...(peers || []).map((p) => p.userId),
    ].filter(Boolean)
  );
  const availableUsers = (users || []).filter((u) => !existingIds.has(u._id));

  const handleOpenAddUser = () => {
    if (isCallFull) {
      toast.error(`Maximum ${maxCallParticipants || 6} users allowed in a call`);
      return;
    }
    setShowAddUserModal(true);
  };

  const handleInviteUser = (user) => {
    inviteUserToCall(user);
    setShowAddUserModal(false);
  };

  // 🔥 Dynamic Grid Logic
  const totalParticipants = (peers?.length || 0) + 1;
  const columns = Math.ceil(Math.sqrt(totalParticipants));

  return (
    <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-slate-950 text-white">
      
      {/* ================= OUTGOING CALL ================= */}
      {isCalling && !callAccepted && (
        <div className="text-center flex flex-col items-center">
          <div className="w-32 h-32 bg-gray-800 rounded-full flex items-center justify-center mb-4 overflow-hidden">
            {call.profilepic ? (
              <img
                src={call.profilepic}
                alt={call.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-6xl font-bold text-primary">
                {call.name?.charAt(0) || "U"}
              </span>
            )}
          </div>

          <h2 className="text-3xl font-bold mb-2">{call.name}</h2>

          <p className="text-gray-400 mb-8">
            {isCallRejected
              ? "Call Rejected"
              : isGroupCall
              ? "Starting Group Call..."
              : "Calling..."}
          </p>

          {call.callType === "video" && (
            <div className="w-64 h-48 bg-gray-800 rounded-lg overflow-hidden mb-8">
              <video
                playsInline
                muted
                ref={myVideo}
                autoPlay
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <button
            onClick={leaveCall}
            className="btn btn-error btn-circle btn-lg text-white"
          >
            <MdCallEnd className="text-3xl" />
          </button>
        </div>
      )}

      {/* ================= INCOMING CALL ================= */}
      {call.isReceivingCall && !callAccepted && !isCalling && (
        <div className="text-center bg-gray-800 p-10 rounded-2xl shadow-2xl">
          <div className="w-32 h-32 bg-gray-700 rounded-full flex items-center justify-center mb-6 overflow-hidden">
            {call.profilepic ? (
              <img
                src={call.profilepic}
                alt={call.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-6xl font-bold text-primary">
                {call.name?.charAt(0) || "U"}
              </span>
            )}
          </div>

          <h2 className="text-2xl font-bold mb-2">{call.name}</h2>

          <p className="mb-8">
            Incoming {call.isGroupCall ? "Group " : ""}
            {call.callType === "video" ? "Video" : "Audio"} Call
          </p>

          <div className="flex justify-center space-x-8">
            <button
              onClick={answerCall}
              className="btn btn-success btn-circle btn-lg"
            >
              <MdCall className="text-3xl" />
            </button>

            <button
              onClick={rejectCall}
              className="btn btn-error btn-circle btn-lg"
            >
              <MdCallEnd className="text-3xl" />
            </button>
          </div>
        </div>
      )}

      {/* ================= ACTIVE CALL ================= */}
      {callAccepted && !callEnded && (
        <div className="w-full h-full flex flex-col items-center p-4">

          {/* ================= GROUP CALL ================= */}
          {isGroupCall ? (
            <>
              <div
                className="flex-1 grid gap-2 md:gap-4"
                style={{
                  gridTemplateColumns: `repeat(${columns}, 1fr)`,
                }}
              >
                {/* LOCAL VIDEO */}
                <div className="relative bg-gray-900 rounded-lg overflow-hidden aspect-video">
                  {call.callType === "video" || isScreenSharing ? (
                    <video
                      playsInline
                      muted
                      ref={myVideo}
                      autoPlay
                      className={`w-full h-full ${isScreenSharing ? "object-contain" : "object-cover"}`}
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gray-800">
                      <MdMic className="text-5xl text-primary" />
                    </div>
                  )}
                  <div className="absolute bottom-2 left-2 bg-black/70 px-3 py-1 rounded-full text-sm">
                    You {isScreenSharing && "🖥"} {isMuted && "🔇"} {isCameraOff && "📷"}
                  </div>
                </div>

                {/* REMOTE USERS */}
                {peers?.map((peer) => {
                  const isPeerSharing = !!remoteSharingUsers?.[peer.userId];
                  const showPeerVideo = call.callType === "video" || isPeerSharing;
                  return (
                    <div
                      key={peer.peerId}
                      className="relative bg-gray-900 rounded-lg overflow-hidden aspect-video"
                    >
                      <RemotePeerVideo
                        stream={peer.stream}
                        className={`w-full h-full ${
                          isPeerSharing ? "object-contain" : "object-cover"
                        } ${!showPeerVideo ? "hidden" : ""}`}
                      />

                      {!showPeerVideo && (
                        <div className="w-full h-full flex items-center justify-center bg-gray-800">
                          <span className="text-4xl font-bold text-primary">
                            {peer.name?.charAt(0) || "U"}
                          </span>
                        </div>
                      )}

                      <div className="absolute bottom-2 left-2 bg-black/70 px-3 py-1 rounded-full text-sm">
                        {peer.name} {isPeerSharing && "· Sharing"}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* CONTROLS */}
              <div className="mt-6 flex justify-center gap-6">
                <button
                  onClick={toggleMic}
                  className={`btn btn-circle btn-lg ${
                    isMuted ? "btn-error" : "btn-neutral"
                  }`}
                >
                  {isMuted ? (
                    <MdMicOff className="text-2xl" />
                  ) : (
                    <MdMic className="text-2xl" />
                  )}
                </button>

                {call.callType === "video" && (
                  <button
                    onClick={toggleCamera}
                    className={`btn btn-circle btn-lg ${
                      isCameraOff ? "btn-error" : "btn-neutral"
                    }`}
                  >
                    {isCameraOff ? (
                      <MdVideocamOff className="text-2xl" />
                    ) : (
                      <MdVideocam className="text-2xl" />
                    )}
                  </button>
                )}

                <button
                  onClick={startScreenShare}
                  title={isScreenSharing ? "Stop sharing screen" : "Share screen (with audio)"}
                  className={`btn btn-circle btn-lg ${
                    isScreenSharing ? "btn-success" : "btn-neutral"
                  }`}
                >
                  {isScreenSharing ? (
                    <MdStopScreenShare className="text-2xl" />
                  ) : (
                    <MdScreenShare className="text-2xl" />
                  )}
                </button>

                <button
                  onClick={handleOpenAddUser}
                  title={`Add user (${participantCount}/${maxCallParticipants || 6})`}
                  className={`btn btn-circle btn-lg btn-neutral ${
                    isCallFull ? "opacity-50" : ""
                  }`}
                >
                  <MdPersonAdd className="text-2xl" />
                </button>

                <button
                  onClick={leaveCall}
                  className="btn btn-error text-white px-8 rounded-full"
                >
                  <MdCallEnd className="text-xl" /> End Call
                </button>
              </div>
            </>
          ) : (
            /* ================= 1 TO 1 CALL ================= */
            <>
              <div className="relative w-full max-w-5xl h-[75vh] bg-black rounded-lg overflow-hidden">
                <video
                  playsInline
                  ref={userVideo}
                  autoPlay
                  onClick={() => isLocalMain && setIsLocalMain(false)}
                  className={`${
                    isLocalMain
                      ? "absolute top-4 right-4 w-56 h-40 z-20 bg-gray-900 rounded-lg object-cover cursor-pointer border-2 border-green-500 shadow-lg"
                      : "w-full h-full object-contain"
                  } ${
                    call.callType === "audio" && !remoteScreenSharing ? "hidden" : ""
                  }`}
                />

                {remoteScreenSharing && !isLocalMain && (
                  <div className="absolute top-4 left-4 bg-green-600/90 px-3 py-1 rounded-full text-sm font-medium">
                    {call.name} is sharing screen
                  </div>
                )}

                {call.callType === "audio" && !remoteScreenSharing && (
                  <div className="w-full h-full flex flex-col items-center justify-center">
                    <div className="w-48 h-48 bg-gray-800 rounded-full flex items-center justify-center mb-6 overflow-hidden">
                      {call.profilepic ? (
                        <img
                          src={call.profilepic}
                          alt={call.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-8xl font-bold text-primary">
                          {call.name?.charAt(0) || "U"}
                        </span>
                      )}
                    </div>
                    <h3 className="text-3xl">{call.name}</h3>
                  </div>
                )}

                {(call.callType === "video" || isScreenSharing) && (
                  <div
                    onClick={() => setIsLocalMain((prev) => !prev)}
                    title={isLocalMain ? "Show other user" : "Switch to your video"}
                    className={
                      isLocalMain
                        ? "w-full h-full bg-gray-900 overflow-hidden cursor-pointer"
                        : "absolute top-4 right-4 w-56 h-40 z-20 bg-gray-900 rounded-lg overflow-hidden cursor-pointer border-2 border-green-500 shadow-lg"
                    }
                  >
                    <video
                      playsInline
                      muted
                      ref={myVideo}
                      autoPlay
                      className={`w-full h-full ${isScreenSharing ? "object-contain" : "object-cover"}`}
                    />
                  </div>
                )}
              </div>

              {/* CONTROLS */}
              <div className="mt-6 flex justify-center gap-6">
                <button
                  onClick={toggleMic}
                  className={`btn btn-circle btn-lg ${
                    isMuted ? "btn-error" : "btn-neutral"
                  }`}
                >
                  {isMuted ? (
                    <MdMicOff className="text-2xl" />
                  ) : (
                    <MdMic className="text-2xl" />
                  )}
                </button>

                {call.callType === "video" ? (
                  <button
                    onClick={toggleCamera}
                    className={`btn btn-circle btn-lg ${
                      isCameraOff ? "btn-error" : "btn-neutral"
                    }`}
                  >
                    {isCameraOff ? (
                      <MdVideocamOff className="text-2xl" />
                    ) : (
                      <MdVideocam className="text-2xl" />
                    )}
                  </button>
                ) : (
                  <button
                    onClick={requestVideoSwitch}
                    title="Switch to video call"
                    className="btn btn-circle btn-lg btn-neutral"
                  >
                    <MdVideocam className="text-2xl" />
                  </button>
                )}

                <button
                  onClick={startScreenShare}
                  title={isScreenSharing ? "Stop sharing screen" : "Share screen (with audio)"}
                  className={`btn btn-circle btn-lg ${
                    isScreenSharing ? "btn-success" : "btn-neutral"
                  }`}
                >
                  {isScreenSharing ? (
                    <MdStopScreenShare className="text-2xl" />
                  ) : (
                    <MdScreenShare className="text-2xl" />
                  )}
                </button>

                <button
                  onClick={handleOpenAddUser}
                  title={`Add user (${participantCount}/${maxCallParticipants || 6})`}
                  className={`btn btn-circle btn-lg btn-neutral ${
                    isCallFull ? "opacity-50" : ""
                  }`}
                >
                  <MdPersonAdd className="text-2xl" />
                </button>

                <button
                  onClick={leaveCall}
                  className="btn btn-error text-white px-8 rounded-full"
                >
                  <MdCallEnd className="text-xl" /> End Call
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ================= SWITCH TO VIDEO CALL POPUP ================= */}
      {incomingVideoSwitch && (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-[#2d2e32] p-6 text-center shadow-2xl">
            <div className="flex justify-center mb-3">
              <MdVideocam className="text-4xl text-green-500" />
            </div>
            <h3 className="text-xl font-semibold text-white mb-2">
              Switch to video call?
            </h3>
            <p className="text-sm text-gray-300 mb-6">
              {incomingVideoSwitch.fromName || call.name || "User"} wants to switch this audio call to a video call.
            </p>
            <div className="flex gap-3">
              <button
                onClick={declineVideoSwitch}
                className="flex-1 rounded-full border border-gray-500 py-2.5 text-sm font-semibold text-gray-200 hover:bg-white/10 transition"
              >
                DECLINE
              </button>
              <button
                onClick={acceptVideoSwitch}
                className="flex-1 rounded-full bg-green-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-green-400 transition"
              >
                ACCEPT
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= ADD USER MODAL (MAX 6) ================= */}
      {showAddUserModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-700">
              <h3 className="text-lg font-bold">
                Add to call ({participantCount}/{maxCallParticipants || 6})
              </h3>
              <button
                onClick={() => setShowAddUserModal(false)}
                className="btn btn-ghost btn-sm btn-circle"
              >
                <MdClose className="text-xl" />
              </button>
            </div>

            {availableUsers.length === 0 ? (
              <p className="text-center text-gray-400 py-6">
                No more users available to add
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2">
                {availableUsers.map((u) => (
                  <button
                    key={u._id}
                    onClick={() => handleInviteUser(u)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-800 transition text-left"
                  >
                    <div className="w-10 h-10 rounded-full bg-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                      {u.profilepic ? (
                        <img
                          src={u.profilepic}
                          alt={u.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="font-bold text-primary">
                          {u.name?.charAt(0) || "U"}
                        </span>
                      )}
                    </div>
                    <span className="flex-1 font-medium truncate">{u.name}</span>
                    <span className="w-8 h-8 rounded-full bg-green-600 flex items-center justify-center">
                      <MdAdd className="text-lg text-white" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default CallInterface;
