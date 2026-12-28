import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

const MAX_CALL_HISTORY = 50;
const MAX_LAST_MESSAGE_LENGTH = 200;

const stripInlineDataUrl = (value) =>
    typeof value === 'string' && value.startsWith('data:') ? null : value;

const sanitizeCallEntry = (entry) => {
    if (!entry) return entry;
    return {
        ...entry,
        profilepic: stripInlineDataUrl(entry.profilepic),
    };
};

const sanitizeConversation = (conv) => {
    if (!conv) return conv;
    return {
        ...conv,
        profilepic: stripInlineDataUrl(conv.profilepic),
        avatar: stripInlineDataUrl(conv.avatar),
    };
};

const safeLocalStorage = {
    getItem: (name) => {
        try {
            return localStorage.getItem(name);
        } catch (err) {
            console.warn('localStorage.getItem failed:', err);
            return null;
        }
    },
    setItem: (name, value) => {
        try {
            localStorage.setItem(name, value);
        } catch (err) {
            if (
                err?.name === 'QuotaExceededError' ||
                err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
                err?.code === 22 ||
                err?.code === 1014
            ) {
                console.warn(`localStorage quota exceeded for "${name}". Clearing stale cache.`);
                try {
                    localStorage.removeItem(name);
                } catch {
                    // ignore cleanup failure
                }
            } else {
                console.warn('localStorage.setItem failed:', err);
            }
        }
    },
    removeItem: (name) => {
        try {
            localStorage.removeItem(name);
        } catch (err) {
            console.warn('localStorage.removeItem failed:', err);
        }
    },
};

const useConversation = create(
    persist(
        (set) => ({
            selectedConversation: null,
            setSelectedConversation: (selectedConversation) => {
                const idStr = selectedConversation?._id?.toString();
                set((state) => ({
                    selectedConversation,
                    unreadCounts: idStr ? {
                        ...(state.unreadCounts || {}),
                        [idStr]: 0
                    } : (state.unreadCounts || {})
                }));
            },
            isModalOpen: false,
            setIsModalOpen: (isOpen) => set({ isModalOpen: isOpen }),
            callHistory: [],
            addCallHistory: (callData, ownerId) => set((state) => ({
                callHistory: [
                    sanitizeCallEntry({ ...callData, ownerId }),
                    ...(state.callHistory || []),
                ].slice(0, MAX_CALL_HISTORY)
            })),
            deleteCallHistory: (callId) => set((state) => ({
                callHistory: (state.callHistory || []).filter(call => call.id !== callId)
            })),
            clearCallHistory: (ownerId) => set((state) => ({
                callHistory: ownerId
                    ? (state.callHistory || []).filter(call => call.ownerId !== ownerId)
                    : []
            })),
            message: [],
            setMessage: (message) => {
                if (typeof message === 'function') {
                    set((state) => ({ message: message(state.message) }));
                } else {
                    set({ message });
                }
            },
            users: [],
            setUsers: (users) => {
                if (typeof users === 'function') {
                    set((state) => ({ users: users(state.users) }));
                } else {
                    set({ users });
                }
            },
            groups: [],
            setGroups: (groups) => {
                if (typeof groups === 'function') {
                    set((state) => ({ groups: groups(state.groups) }));
                } else {
                    set({ groups });
                }
            },
            unreadCounts: {},
            lastMessages: {},
            setUnreadCounts: (unreadCounts) => set({ unreadCounts }),
            incrementUnreadCount: (userId) => {
                if (!userId) return;
                const idStr = userId.toString();
                set((state) => ({
                    unreadCounts: {
                        ...(state.unreadCounts || {}),
                        [idStr]: ((state.unreadCounts && state.unreadCounts[idStr]) || 0) + 1
                    }
                }));
            },
            updateLastMessage: (userId, text, time, timestamp) => {
                if (!userId) return;
                const idStr = userId.toString();
                const preview = typeof text === 'string' && text.length > MAX_LAST_MESSAGE_LENGTH
                    ? text.slice(0, MAX_LAST_MESSAGE_LENGTH)
                    : text;
                set((state) => ({
                    lastMessages: {
                        ...(state.lastMessages || {}),
                        [idStr]: { text: preview, time, timestamp }
                    }
                }));
            },
            clearLastMessage: (userId) => {
                if (!userId) return;
                const idStr = userId.toString();
                set((state) => {
                    const newLastMessages = { ...(state.lastMessages || {}) };
                    delete newLastMessages[idStr];
                    return { lastMessages: newLastMessages };
                });
            },
            clearAllData: () => set({
                selectedConversation: null,
                unreadCounts: {},
                lastMessages: {},
                users: [],
                groups: [],
                message: []
            }),
        }),
        {
            name: 'chat-metadata',
            storage: createJSONStorage(() => safeLocalStorage),
            partialize: (state) => ({
                selectedConversation: sanitizeConversation(state.selectedConversation),
                unreadCounts: state.unreadCounts,
                lastMessages: state.lastMessages,
                callHistory: (state.callHistory || [])
                    .slice(0, MAX_CALL_HISTORY)
                    .map(sanitizeCallEntry),
            }),
        }
    )
)

export default useConversation;