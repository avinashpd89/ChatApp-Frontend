import React, { useEffect, useState } from "react";
import Cookies from "js-cookie";
import axios from "axios";
import useConversation from "../zustand/useConversation.js";
import { useAuth } from "./Authprovider.jsx";

function userGetAllUsers() {
  const [loading, setLoading] = useState(false);
  const { users, setUsers } = useConversation();
  const [authUser] = useAuth();

  useEffect(() => {
    const getUsers = async () => {
      if (!authUser?.user?._id) return;
      if (!users || users.length === 0) setLoading(true);
      try {
        const token = Cookies.get("jwt") || authUser?.token;
        const response = await axios.get("/api/user/allusers", {
          withCredentials: true,
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        setUsers(response.data);
        setLoading(false);
      } catch (error) {
        console.log("Error in userGetAllUsers: " + error);
        setLoading(false);
      }
    };
    getUsers();
  }, [setUsers, authUser?.user?._id, authUser?.token]);
  return [users, loading];
}

export default userGetAllUsers;
