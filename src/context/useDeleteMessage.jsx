import React, { useState } from "react";
import axios from "axios";
import useConversation from "../zustand/useConversation";
import toast from "react-hot-toast";
import { useAuth } from "./Authprovider.jsx";

const useDeleteMessage = () => {
  const [loading, setLoading] = useState(false);
  const { setMessage, selectedConversation } = useConversation();

  const deleteMessages = async (messageIds, type = "me") => {
    const ids = (Array.isArray(messageIds) ? messageIds : [messageIds]).filter(Boolean);
    if (ids.length === 0) return;

    const idSet = new Set(ids);
    setLoading(true);
    try {
      await Promise.all(
        ids.map((messageId) =>
          axios.delete(`/api/message/deleteMessage/${messageId}?type=${type}`),
        ),
      );

      const targetId = selectedConversation?._id?.toString();

      if (type === "everyone") {
        setMessage((prev) => {
          const list = prev || [];
          const updatedMessages = list.map((msg) =>
            idSet.has(msg._id)
              ? {
                  ...msg,
                  message: "[Message deleted]",
                  isDeletedForEveryone: true,
                }
              : msg,
          );

          if (
            targetId &&
            updatedMessages.length > 0 &&
            idSet.has(updatedMessages[updatedMessages.length - 1]._id)
          ) {
            const time = new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            });
            useConversation
              .getState()
              .updateLastMessage(targetId, "[Message deleted]", time, Date.now());
          }
          return updatedMessages;
        });
      } else {
        setMessage((prev) => {
          const list = prev || [];
          const lastBefore = list[list.length - 1];
          const filteredMessages = list.filter((msg) => !idSet.has(msg._id));

          if (targetId) {
            if (filteredMessages.length === 0) {
              useConversation.getState().clearLastMessage(targetId);
            } else if (lastBefore && idSet.has(lastBefore._id)) {
              const newLast = filteredMessages[filteredMessages.length - 1];
              const time = new Date(newLast.createdAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              });
              const previewText =
                newLast.messageType === "text"
                  ? newLast.message
                  : `[${newLast.messageType}]`;
              useConversation
                .getState()
                .updateLastMessage(targetId, previewText, time, Date.now());
            }
          }
          return filteredMessages;
        });
      }

      const plural = ids.length > 1 ? `${ids.length} messages` : "Message";
      toast.success(
        type === "everyone"
          ? `${plural} deleted for everyone`
          : `${plural} deleted for you`,
      );
    } catch (error) {
      console.log("Error deleting message", error);
      toast.error("Failed to delete message");
    } finally {
      setLoading(false);
    }
  };

  const deleteMessage = (messageId, type = "me") => deleteMessages([messageId], type);

  return { loading, deleteMessage, deleteMessages };
};

export default useDeleteMessage;
