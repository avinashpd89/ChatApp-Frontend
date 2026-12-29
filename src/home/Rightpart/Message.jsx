import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import useDeleteMessage from "../../context/useDeleteMessage";
import { MdDelete } from "react-icons/md";
import { HiDocumentText } from "react-icons/hi";
import { AiOutlineDownload } from "react-icons/ai";
import { BsChevronDown, BsReply, BsPinAngle, BsPinAngleFill, BsCheckSquare, BsSquare } from "react-icons/bs";
import { RiShareForwardLine } from "react-icons/ri";
import { IoImageOutline, IoVideocamOutline } from "react-icons/io5";
import useConversation from "../../zustand/useConversation.js";
import Avatar from "../../assets/avatar.jpg";
import { downloadImage, downloadVideo } from "../../utils/downloadUtils";
import MediaViewer from "../../components/MediaViewer";
import toast from "react-hot-toast";

function Message({ message }) {
  const [showDropdown, setShowDropdown] = useState(false);
  const [dropdownPos, setDropdownPos] = useState(null);
  const [showDeleteOptions, setShowDeleteOptions] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [mediaToView, setMediaToView] = useState(null);
  const dropdownRef = useRef(null);
  const dropdownMenuRef = useRef(null);
  const chevronBtnRef = useRef(null);
  const authUser = JSON.parse(localStorage.getItem("ChatApp"));
  const {
    selectedConversation,
    setReplyingTo,
    selectedMessageIds,
    toggleSelectMessage,
    setForwardMessages,
    pinnedMessages,
    togglePinMessage,
  } = useConversation();

  const itsMe = message.senderId === authUser?.user?._id;
  const chatName = itsMe ? "chat-end" : "chat-start";
  const chatColor = itsMe
    ? "bg-blue-500 text-white"
    : "bg-base-100 text-base-content border border-base-300";
  const { deleteMessage, loading: isDeleting } = useDeleteMessage();

  const isSelectionMode = (selectedMessageIds || []).length > 0;
  const isSelected = (selectedMessageIds || []).includes(message._id);
  const convIdStr = selectedConversation?._id?.toString();
  const isPinned =
    Boolean(convIdStr) && pinnedMessages?.[convIdStr]?._id === message._id;

  // Find sender info if it's a group chat and not me
  const isGroup = selectedConversation?.isGroup;
  let senderInfo = null;

  if (isGroup && !itsMe) {
    senderInfo = selectedConversation.members.find(
      (member) => member._id.toString() === message.senderId.toString(),
    );
  }

  const createdAt = new Date(message.createdAt);
  const formattedTime = createdAt.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  // Close dropdown menu when clicking outside or scrolling/resizing
  useEffect(() => {
    const handleClickOutside = (event) => {
      const clickedTrigger =
        dropdownRef.current && dropdownRef.current.contains(event.target);
      const clickedMenu =
        dropdownMenuRef.current && dropdownMenuRef.current.contains(event.target);
      if (!clickedTrigger && !clickedMenu) {
        setShowDropdown(false);
      }
    };
    const handleScrollOrResize = () => {
      setShowDropdown(false);
    };
    if (showDropdown) {
      document.addEventListener("mousedown", handleClickOutside);
      window.addEventListener("resize", handleScrollOrResize);
      window.addEventListener("scroll", handleScrollOrResize, true);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [showDropdown]);

  const handleToggleDropdown = () => {
    if (showDropdown) {
      setShowDropdown(false);
      return;
    }
    const btn = chevronBtnRef.current;
    if (!btn) {
      setShowDropdown(true);
      return;
    }
    const rect = btn.getBoundingClientRect();
    const MENU_WIDTH = 176;
    const MENU_HEIGHT = 240;
    const VIEWPORT_PADDING = 10;

    // Flip upward if not enough room below (e.g., last message near input bar)
    const spaceBelow = window.innerHeight - rect.bottom - 76;
    const openUpward = spaceBelow < MENU_HEIGHT && rect.top > MENU_HEIGHT;
    const top = openUpward
      ? Math.max(VIEWPORT_PADDING, rect.top - MENU_HEIGHT - 6)
      : Math.min(
          window.innerHeight - MENU_HEIGHT - VIEWPORT_PADDING,
          rect.bottom + 6,
        );

    let left = itsMe ? rect.right - MENU_WIDTH : rect.left;
    if (left < VIEWPORT_PADDING) left = VIEWPORT_PADDING;
    if (left + MENU_WIDTH > window.innerWidth - VIEWPORT_PADDING) {
      left = window.innerWidth - MENU_WIDTH - VIEWPORT_PADDING;
    }

    setDropdownPos({ top, left });
    setShowDropdown(true);
  };

  const renderMessageContent = (text, isMe) => {
    const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/g;
    return text.split(urlRegex).map((part, index) => {
      if (part.match(urlRegex)) {
        const href = part.startsWith("www.") ? `http://${part}` : part;
        const linkColor = isMe
          ? "text-white underline font-medium"
          : "text-blue-500 hover:underline";
        return (
          <a
            key={index}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkColor}
            onClick={(e) => e.stopPropagation()}
          >
            {part}
          </a>
        );
      }
      return part;
    });
  };

  const parseDocument = (msg) => {
    if (msg.startsWith("filename:")) {
      const parts = msg.split("|");
      const name = parts[0].replace("filename:", "");
      const data = parts.slice(1).join("|");
      return { name, data };
    }
    return { name: "Document", data: msg };
  };

  const isDeleted =
    message.isDeletedForEveryone ||
    message.message === "[Message deleted]" ||
    message.message === "[This message was deleted]";

  const isMedia =
    !isDeleted &&
    (message.messageType === "image" ||
      message.messageType === "video" ||
      message.messageType === "document" ||
      message.message?.startsWith("data:image") ||
      message.message?.startsWith("data:video"));

  // Generate a consistent color for the user name based on their ID
  const getUserColor = (userId) => {
    const colors = [
      "text-red-500",
      "text-green-500",
      "text-yellow-500",
      "text-purple-500",
      "text-pink-500",
      "text-indigo-500",
      "text-teal-500",
      "text-orange-500",
    ];
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
      hash = userId.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  const scrollToMessage = (targetMsgId) => {
    if (!targetMsgId) return;
    const el = document.querySelector(`[data-msg-id="${targetMsgId}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("bg-emerald-500/25");
    setTimeout(() => {
      el.classList.remove("bg-emerald-500/25");
    }, 1500);
  };

  const handleReplyAction = () => {
    setShowDropdown(false);
    setReplyingTo(message);
  };

  const handlePinAction = () => {
    setShowDropdown(false);
    if (!convIdStr) return;
    togglePinMessage(convIdStr, message);
    toast.success(isPinned ? "Message unpinned" : "Message pinned");
  };

  const handleSelectAction = () => {
    setShowDropdown(false);
    toggleSelectMessage(message._id);
  };

  const handleForwardAction = () => {
    setShowDropdown(false);
    setForwardMessages([message]);
  };

  const handleDeleteAction = () => {
    setShowDropdown(false);
    setShowDeleteOptions(true);
  };

  const handleRowClick = () => {
    if (isSelectionMode && !isDeleted) {
      toggleSelectMessage(message._id);
    }
  };

  const renderReplyQuote = () => {
    if (isDeleted || !message.replyTo?.messageId) return null;
    const reply = message.replyTo;
    const isReplyMine = reply.senderId?.toString() === authUser?.user?._id?.toString();
    const senderLabel = isReplyMine ? "You" : reply.senderName || "Message";
    const snippet =
      reply.messageType === "image"
        ? "Photo"
        : reply.messageType === "video"
        ? "Video"
        : reply.messageType === "document"
        ? "Document"
        : reply.message || "";

    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          scrollToMessage(reply.messageId);
        }}
        className={`mb-2 rounded-lg border-l-4 px-2.5 py-1.5 cursor-pointer transition-colors ${
          itsMe
            ? "bg-black/20 hover:bg-black/30 border-emerald-300"
            : "bg-base-300/60 hover:bg-base-300 border-sky-400"
        }`}
      >
        <p
          className={`text-xs font-bold truncate ${
            itsMe ? "text-emerald-200" : "text-sky-400"
          }`}
        >
          {senderLabel}
        </p>
        <p className="text-xs opacity-80 flex items-center gap-1 truncate">
          {reply.messageType === "image" && <IoImageOutline size={13} />}
          {reply.messageType === "video" && <IoVideocamOutline size={13} />}
          <span className="truncate">{snippet}</span>
        </p>
      </div>
    );
  };

  return (
    <div
      data-msg-id={message._id}
      onClick={handleRowClick}
      className={`transition-colors duration-200 ${
        isSelected ? "bg-emerald-500/15" : ""
      } ${isSelectionMode && !isDeleted ? "cursor-pointer" : ""}`}
    >
      <div className="px-4 py-1.5 group flex items-center gap-3">
        {/* Multi-select checkbox when in selection mode */}
        {isSelectionMode && (
          <button
            type="button"
            disabled={isDeleted}
            onClick={(e) => {
              e.stopPropagation();
              if (!isDeleted) toggleSelectMessage(message._id);
            }}
            className={`shrink-0 text-lg transition-colors ${
              isDeleted
                ? "opacity-20 cursor-not-allowed"
                : isSelected
                ? "text-emerald-400"
                : "text-base-content/40 hover:text-base-content/80"
            }`}
          >
            {isSelected ? <BsCheckSquare /> : <BsSquare />}
          </button>
        )}

        <div className={`chat ${chatName} min-w-0 relative flex-1`}>
          {/* Profile Picture for Group Messages (Incoming) */}
          {isGroup && !itsMe && (
            <div className="chat-image avatar">
              <div className="w-10 rounded-full">
                <img alt="Profile" src={senderInfo?.profilepic || Avatar} />
              </div>
            </div>
          )}

          {/* Group Header: Sender Name */}
          {isGroup && !itsMe && (
            <div className="chat-header mb-1 text-xs font-bold">
              <span
                className={senderInfo?._id ? getUserColor(senderInfo._id) : ""}
              >
                {senderInfo?.name || "Unknown"}
              </span>
            </div>
          )}

          <div className="relative inline-flex items-center gap-2 max-w-full">
            {/* Inline forward button for sent media on hover */}
            {itsMe && isMedia && !isSelectionMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setForwardMessages([message]);
                }}
                className="w-8 h-8 rounded-full bg-base-300/90 hover:bg-base-300 text-base-content/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow shrink-0"
                title="Forward"
              >
                <RiShareForwardLine size={16} />
              </button>
            )}

            <div
              className={`chat-bubble ${chatColor} break-words max-w-[90%] md:max-w-[70vw] lg:max-w-[46vw] relative z-10 ${
                isMedia ? "p-1 overflow-visible" : "p-3 pr-8"
              }`}
            >
              {/* Hover Dropdown Chevron Button (top-right inside bubble) */}
              {!isDeleted && !isSelectionMode && (
                <div
                  ref={dropdownRef}
                  className="absolute top-1.5 right-1.5 z-30"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    ref={chevronBtnRef}
                    type="button"
                    onClick={handleToggleDropdown}
                    className={`w-6 h-6 rounded-full flex items-center justify-center transition-all ${
                      showDropdown
                        ? "opacity-100 bg-black/35 text-white"
                        : "opacity-0 group-hover:opacity-100 bg-black/25 hover:bg-black/45 text-white"
                    }`}
                    title="Message options"
                  >
                    <BsChevronDown size={13} />
                  </button>

                  {showDropdown &&
                    dropdownPos &&
                    createPortal(
                      <div
                        ref={dropdownMenuRef}
                        style={{
                          position: "fixed",
                          top: `${dropdownPos.top}px`,
                          left: `${dropdownPos.left}px`,
                        }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-44 rounded-2xl bg-[#232626] border border-white/10 shadow-2xl py-1.5 z-[9999] text-white"
                      >
                        <button
                          type="button"
                          onClick={handleReplyAction}
                          className="w-full px-4 py-2.5 text-sm flex items-center gap-3 hover:bg-white/10 transition-colors text-left"
                        >
                          <BsReply size={18} className="opacity-85" />
                          <span>Reply</span>
                        </button>

                        <button
                          type="button"
                          onClick={handlePinAction}
                          className="w-full px-4 py-2.5 text-sm flex items-center gap-3 hover:bg-white/10 transition-colors text-left"
                        >
                          {isPinned ? (
                            <BsPinAngleFill size={16} className="opacity-85" />
                          ) : (
                            <BsPinAngle size={16} className="opacity-85" />
                          )}
                          <span>{isPinned ? "Unpin" : "Pin"}</span>
                        </button>

                        <div className="h-px bg-white/10 mx-3 my-1" />

                        <button
                          type="button"
                          onClick={handleSelectAction}
                          className="w-full px-4 py-2.5 text-sm flex items-center gap-3 hover:bg-white/10 transition-colors text-left"
                        >
                          <BsCheckSquare size={15} className="opacity-85" />
                          <span>Select</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleForwardAction}
                          className="w-full px-4 py-2.5 text-sm flex items-center gap-3 hover:bg-white/10 transition-colors text-left"
                        >
                          <RiShareForwardLine size={18} className="opacity-85" />
                          <span>Forward</span>
                        </button>

                        <div className="h-px bg-white/10 mx-3 my-1" />

                        <button
                          type="button"
                          onClick={handleDeleteAction}
                          className="w-full px-4 py-2.5 text-sm flex items-center gap-3 hover:bg-red-500/15 text-red-400 transition-colors text-left"
                        >
                          <MdDelete size={17} />
                          <span>Delete</span>
                        </button>
                      </div>,
                      document.body,
                    )}
                </div>
              )}

              {/* Forwarded label */}
              {!isDeleted && message.isForwarded && (
                <div
                  className={`flex items-center gap-1 text-[11px] italic mb-1 opacity-75 ${
                    isMedia ? "px-2 pt-1" : ""
                  }`}
                >
                  <RiShareForwardLine size={13} />
                  <span>Forwarded</span>
                </div>
              )}

              {/* Quoted reply block */}
              {renderReplyQuote()}

              {isDeleted ? (
                <div className="flex items-center gap-2 p-1">
                  <MdDelete className="opacity-50" />
                  <span className="opacity-50 italic text-sm">
                    [Message deleted]
                  </span>
                </div>
              ) : message.messageType === "image" &&
                message.message?.startsWith("data:image") ? (
                <div className="relative group/media inline-block cursor-pointer overflow-hidden rounded-lg">
                  <img
                    src={message.message}
                    alt="sent image"
                    className="max-w-full rounded-lg hover:opacity-90 transition-opacity"
                    onClick={(e) => {
                      if (isSelectionMode) return;
                      e.stopPropagation();
                      setMediaToView({
                        url: message.message,
                        type: "image",
                      });
                      setViewerOpen(true);
                    }}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      downloadImage(message.message);
                    }}
                    className="absolute bottom-2 right-2 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full opacity-0 group-hover/media:opacity-100 transition-opacity"
                    title="Download image"
                  >
                    <AiOutlineDownload size={20} />
                  </button>
                </div>
              ) : message.messageType === "video" &&
                message.message?.startsWith("data:video") ? (
                <div className="relative group/media inline-block cursor-pointer overflow-hidden rounded-lg">
                  <video
                    src={message.message}
                    controls
                    className="max-w-full rounded-lg hover:opacity-90 transition-opacity"
                    onClick={(e) => {
                      if (isSelectionMode) return;
                      e.stopPropagation();
                      setMediaToView({
                        url: message.message,
                        type: "video",
                      });
                      setViewerOpen(true);
                    }}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      downloadVideo(message.message);
                    }}
                    className="absolute bottom-2 right-2 bg-black/50 hover:bg-black/70 text-white p-2 rounded-full opacity-0 group-hover/media:opacity-100 transition-opacity"
                    title="Download video"
                  >
                    <AiOutlineDownload size={20} />
                  </button>
                </div>
              ) : message.messageType === "document" ? (
                (() => {
                  const doc = parseDocument(message.message);
                  return (
                    <div className="p-3 flex items-center gap-3 bg-base-300/20 hover:bg-base-300/40 transition-colors rounded-lg">
                      <div className="p-2 bg-primary/20 rounded-lg text-primary">
                        <HiDocumentText size={24} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate mb-1">
                          {doc.name}
                        </p>
                        <a
                          href={doc.data}
                          download={doc.name}
                          className="text-[10px] uppercase font-bold tracking-wider text-primary hover:underline cursor-pointer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          Download
                        </a>
                      </div>
                    </div>
                  );
                })()
              ) : message.messageType === "text" ? (
                renderMessageContent(message.message, itsMe)
              ) : (
                <div className="p-2 italic text-sm opacity-70">
                  {message.message || "[Empty Message]"}
                </div>
              )}
            </div>

            {/* Inline forward button for received media on hover */}
            {!itsMe && isMedia && !isSelectionMode && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setForwardMessages([message]);
                }}
                className="w-8 h-8 rounded-full bg-base-300/90 hover:bg-base-300 text-base-content/80 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow shrink-0"
                title="Forward"
              >
                <RiShareForwardLine size={16} />
              </button>
            )}
          </div>

          <div className="chat-footer flex items-center gap-1.5 mt-1">
            {isPinned && (
              <BsPinAngleFill
                size={11}
                className="text-emerald-400 opacity-80"
                title="Pinned message"
              />
            )}
            <span className="text-[10px] opacity-50">{formattedTime}</span>
          </div>
        </div>
      </div>

      {/* Delete Confirmation Popup Modal */}
      {showDeleteOptions && (
        <div
          className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={(e) => {
            e.stopPropagation();
            setShowDeleteOptions(false);
          }}
        >
          <div
            className="bg-base-300 w-full max-w-xs rounded-3xl overflow-hidden shadow-2xl border border-white/10 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 text-center border-b border-white/5">
              <h3 className="font-bold text-lg mb-1">Delete Message?</h3>
              <p className="text-sm opacity-60">This action cannot be undone.</p>
            </div>
            <div className="p-2 flex flex-col gap-1">
              {itsMe && !isDeleted && (
                <button
                  onClick={() => {
                    deleteMessage(message._id, "everyone");
                    setShowDeleteOptions(false);
                  }}
                  className="w-full py-3.5 px-4 text-sm font-bold text-red-500 hover:bg-red-500/10 transition-colors rounded-2xl flex items-center justify-center gap-2"
                  disabled={isDeleting}
                >
                  Delete for everyone
                </button>
              )}
              <button
                onClick={() => {
                  deleteMessage(message._id, "me");
                  setShowDeleteOptions(false);
                }}
                className="w-full py-3.5 px-4 text-sm font-bold hover:bg-white/5 transition-colors rounded-2xl"
                disabled={isDeleting}
              >
                Delete for me
              </button>
              <div className="h-[1px] bg-white/5 my-1" />
              <button
                onClick={() => setShowDeleteOptions(false)}
                className="w-full py-3.5 px-4 text-sm font-bold opacity-50 hover:opacity-100 hover:bg-white/5 transition-all rounded-2xl"
                disabled={isDeleting}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media Viewer Modal */}
      {mediaToView && (
        <MediaViewer
          mediaUrl={mediaToView.url}
          mediaType={mediaToView.type}
          isOpen={viewerOpen}
          onClose={() => {
            setViewerOpen(false);
            setMediaToView(null);
          }}
        />
      )}
    </div>
  );
}

export default Message;
