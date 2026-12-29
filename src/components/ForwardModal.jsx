import React, { useMemo, useState } from "react";
import { IoClose, IoSearch, IoSend, IoCheckmark } from "react-icons/io5";
import { RiShareForwardLine } from "react-icons/ri";
import useConversation from "../zustand/useConversation.js";
import { useAuth } from "../context/Authprovider.jsx";
import useSendMessage from "../context/useSendMessage.jsx";
import Avatar from "../assets/avatar.jpg";
import toast from "react-hot-toast";

function ForwardModal() {
  const {
    users,
    groups,
    lastMessages,
    forwardMessages,
    clearForwardMessages,
    clearSelectedMessages,
  } = useConversation();
  const [authUser] = useAuth();
  const { sendMessages } = useSendMessage();

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [sending, setSending] = useState(false);

  const isOpen = (forwardMessages || []).length > 0;
  const currentUserId = authUser?.user?._id?.toString();

  const contacts = useMemo(() => {
    const combined = [...(groups || []), ...(users || [])].filter((item) => {
      if (!item?._id) return false;
      if (!item.isGroup && item._id.toString() === currentUserId) return false;
      return true;
    });

    const filtered = combined.filter((item) => {
      const name = item.isGroup ? item.groupName : item.name;
      return (name || "")
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());
    });

    return filtered.sort((a, b) => {
      const tA = new Date(lastMessages?.[a._id]?.timestamp || 0).getTime();
      const tB = new Date(lastMessages?.[b._id]?.timestamp || 0).getTime();
      return tB - tA;
    });
  }, [users, groups, currentUserId, searchQuery, lastMessages]);

  if (!isOpen) return null;

  const toggleTarget = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleClose = () => {
    if (sending) return;
    setSearchQuery("");
    setSelectedIds([]);
    clearForwardMessages();
  };

  const previewText = (() => {
    if (forwardMessages.length === 1) {
      const msg = forwardMessages[0];
      if (msg.messageType === "image") return "Photo";
      if (msg.messageType === "video") return "Video";
      if (msg.messageType === "document") return "Document";
      return msg.message || "Message";
    }
    return `${forwardMessages.length} messages`;
  })();

  const selectedNames = selectedIds
    .map((id) => {
      const found = [...(groups || []), ...(users || [])].find(
        (item) => item._id === id,
      );
      return found ? (found.isGroup ? found.groupName : found.name) : null;
    })
    .filter(Boolean)
    .join(", ");

  const handleSendForward = async () => {
    if (selectedIds.length === 0 || sending) return;
    setSending(true);

    try {
      const allTargets = [...(groups || []), ...(users || [])];
      const targets = selectedIds
        .map((id) => allTargets.find((item) => item._id === id))
        .filter(Boolean);

      let successCount = 0;
      let failCount = 0;

      for (const target of targets) {
        for (const msg of forwardMessages) {
          try {
            await sendMessages(msg.message, msg.messageType || "text", {
              isForwarded: true,
              targetConversation: target,
              suppressErrorToast: true,
            });
            successCount += 1;
          } catch {
            failCount += 1;
          }
        }
      }

      if (successCount > 0) {
        toast.success(
          failCount > 0
            ? `Forwarded ${successCount}, ${failCount} failed`
            : targets.length === 1
            ? `Forwarded to ${targets[0].isGroup ? targets[0].groupName : targets[0].name}`
            : `Forwarded to ${targets.length} chats`,
        );
      } else {
        toast.error("Failed to forward message");
      }

      setSearchQuery("");
      setSelectedIds([]);
      clearSelectedMessages();
      clearForwardMessages();
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-base-300 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl border border-white/10 flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-base-200 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={handleClose}
              className="p-1.5 rounded-full hover:bg-white/10 transition-colors"
              title="Close"
            >
              <IoClose size={22} />
            </button>
            <div className="min-w-0">
              <h3 className="font-semibold text-base">Forward message to</h3>
              <p className="text-xs opacity-60 truncate">
                {selectedIds.length > 0
                  ? `${selectedIds.length} selected`
                  : previewText}
              </p>
            </div>
          </div>
          <RiShareForwardLine className="text-xl opacity-60 shrink-0" />
        </div>

        {/* Search */}
        <div className="px-3 py-2.5 border-b border-white/5 bg-base-200/60">
          <div className="flex items-center gap-2 bg-base-100 px-3 py-2 rounded-xl border border-white/5">
            <IoSearch className="opacity-50 shrink-0" size={16} />
            <input
              type="text"
              placeholder="Search contacts or groups..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent outline-none text-sm"
              autoFocus
            />
          </div>
        </div>

        {/* Contact list */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {contacts.length === 0 ? (
            <p className="text-center text-sm opacity-50 py-10">
              No contacts found
            </p>
          ) : (
            contacts.map((item) => {
              const isSelected = selectedIds.includes(item._id);
              const name = item.isGroup ? item.groupName : item.name;
              const pic = item.isGroup ? item.groupProfilePic : item.profilepic;
              const subtitle = item.isGroup
                ? `${item.members?.length || 1} members`
                : item.about || item.email || "Available";

              return (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => toggleTarget(item._id)}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${
                    isSelected
                      ? "bg-emerald-500/15 hover:bg-emerald-500/20"
                      : "hover:bg-white/5"
                  }`}
                >
                  <div className="relative shrink-0">
                    <img
                      src={pic || Avatar}
                      alt={name}
                      className="w-11 h-11 rounded-full object-cover"
                    />
                    {isSelected && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-emerald-500 text-black flex items-center justify-center ring-2 ring-base-300">
                        <IoCheckmark size={13} />
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sm truncate">{name}</p>
                    <p className="text-xs opacity-60 truncate">{subtitle}</p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Bottom send bar */}
        {selectedIds.length > 0 && (
          <div className="px-4 py-3 bg-base-200 border-t border-white/10 flex items-center gap-3">
            <p className="flex-1 text-sm truncate opacity-90">{selectedNames}</p>
            <button
              type="button"
              onClick={handleSendForward}
              disabled={sending}
              className="w-11 h-11 rounded-full bg-emerald-500 hover:bg-emerald-400 text-black flex items-center justify-center shadow-lg transition-all active:scale-95 disabled:opacity-60"
              title="Forward"
            >
              {sending ? (
                <span className="loading loading-spinner loading-xs" />
              ) : (
                <IoSend size={18} />
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default ForwardModal;
