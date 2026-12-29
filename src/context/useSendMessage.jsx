import React, { useState } from "react";
import useConversation from "../zustand/useConversation.js";
import axios from "axios";
import { useAuth } from "./Authprovider.jsx";
import sound from "../assets/sound.mp3";

import { SignalManager } from "../utils/SignalManager.js";
import { E2EValidator } from "../utils/E2EValidator.js";
import toast from "react-hot-toast";

function useSendMessage() {
  const [loading, setLoading] = useState(false);
  const { setMessage, selectedConversation } = useConversation();
  const [authUser] = useAuth();

  const sendMessages = async (newMessage, messageType = "text", options = {}) => {
    const conversation = options.targetConversation || selectedConversation;
    const replyTo = options.replyTo || null;
    const isForwarded = Boolean(options.isForwarded);

    if (!newMessage || !conversation?._id || !authUser?.user?._id) {
      console.log("Message, selected conversation, or auth user is missing");
      return null;
    }

    const conversationId = conversation._id;
    const conversationIdStr = conversationId.toString();
    const isActiveConversation =
      selectedConversation?._id?.toString() === conversationIdStr;

    setLoading(true);
    try {
      // Pre-validation: Ensure both users have encryption keys
      // Skip for groups because Group ID doesn't have keys (members do)
      let isValid = true;
      if (!conversation.isGroup) {
        isValid = await E2EValidator.validateBeforeSend(
          authUser.user._id,
          conversationId,
        );
      } else {
        isValid = true;
      }

      if (!isValid) {
        console.error("E2E encryption validation failed");
      }

      const authConfig = authUser?.token
        ? { headers: { Authorization: `Bearer ${authUser.token}` } }
        : {};

      const encryptedPayload = await SignalManager.encryptMessage(
        conversationId,
        newMessage,
        authUser?.user?._id,
        async (userId) => {
          const res = await axios.get(`/api/user/keys/fetch/${userId}`, authConfig);
          return res.data;
        },
        conversation.isGroup
          ? (conversation.members || []).map((m) =>
              typeof m === "object" ? m._id : m,
            )
          : null,
      );

      const requestBody = {
        message: encryptedPayload,
        messageType,
        ...(isForwarded ? { isForwarded: true } : {}),
        ...(replyTo ? { replyTo } : {}),
      };

      const res = await axios.post(
        `/api/message/send/${conversationId}`,
        requestBody,
        authConfig,
      );

      const decryptedResMessage = {
        ...res.data.newMessage,
        message: newMessage,
        isForwarded: res.data.newMessage?.isForwarded ?? isForwarded,
        ...(replyTo && !res.data.newMessage?.replyTo ? { replyTo } : {}),
      };

      // Update last message preview for the sidebar
      const { updateLastMessage } = useConversation.getState();
      const messageTime = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      const previewText =
        messageType === "text" ? newMessage : `[${messageType}]`;
      updateLastMessage(
        conversationIdStr,
        previewText,
        messageTime,
        Date.now(),
      );

      if (isActiveConversation) {
        setMessage((prev) =>
          (prev || []).some((m) => m._id === decryptedResMessage._id)
            ? prev
            : [...(prev || []), decryptedResMessage],
        );
      }

      setLoading(false);
      return decryptedResMessage;
    } catch (error) {
      console.log("Error in send messages", error);
      if (!options.suppressErrorToast) {
        toast.error(
          error.response?.data?.error || "Failed to send message. Please try again.",
        );
      }
      setLoading(false);
      throw error;
    }
  };

  return { loading, sendMessages };
}

export default useSendMessage;
