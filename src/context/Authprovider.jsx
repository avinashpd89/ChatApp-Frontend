import React, { createContext, useContext, useState, useEffect } from "react";
import Cookies from "js-cookie";
import axios from "axios";

export const AuthContext = createContext();

axios.defaults.withCredentials = true;

// Utility to clean up corrupted encryption sessions
const cleanupCorruptedSessions = () => {
  try {
    // Clear old corrupted signal sessions that may be causing Bad MAC errors
    const keysToDelete = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      // Clear BOTH corrupted sessions and the decryption cache to free up space
      if (key && (key.startsWith("sess_") || key.startsWith("dec_msg_"))) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach((key) => localStorage.removeItem(key));
    // console.log("Storage clean! Removed", keysToDelete.length, "items.");
  } catch (error) {
    console.error("Error cleaning up sessions:", error);
  }
};

export const Authprovider = ({ children }) => {
  const initialUserState =
    Cookies.get("jwt") || localStorage.getItem("ChatApp");

  const [authUser, setAuthUser] = useState(
    initialUserState ? JSON.parse(initialUserState) : undefined
  );

  // Keep axios Authorization header synced and clean up corrupted sessions on auth state change
  useEffect(() => {
    if (authUser?.token) {
      axios.defaults.headers.common["Authorization"] = `Bearer ${authUser.token}`;
    } else {
      delete axios.defaults.headers.common["Authorization"];
    }
    if (authUser) {
      cleanupCorruptedSessions();
    }
  }, [authUser]);

  // Auto-logout if the stored token/cookie is invalid or expired (401)
  useEffect(() => {
    const interceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const url = error.config?.url || "";
        const isAuthEndpoint =
          url.includes("/api/user/login") || url.includes("/api/user/signup");
        if (error.response?.status === 401 && !isAuthEndpoint) {
          localStorage.removeItem("ChatApp");
          delete axios.defaults.headers.common["Authorization"];
          setAuthUser(undefined);
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(interceptor);
  }, []);

  // Also set immediately during render so child effects on mount have the token
  if (authUser?.token) {
    axios.defaults.headers.common["Authorization"] = `Bearer ${authUser.token}`;
  }

  return (
    <AuthContext.Provider value={[authUser, setAuthUser]}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
