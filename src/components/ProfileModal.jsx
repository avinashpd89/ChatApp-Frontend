import React, { useState, useRef, useEffect } from "react";
import { FaCamera, FaEye, FaTrash } from "react-icons/fa";
import axios from "axios";
import toast from "react-hot-toast";
import Avatar from "../assets/avatar.jpg";

const ProfileModal = ({ isOpen, onClose, user, onUpdate, onDeleteAccount }) => {
  const [name, setName] = useState(user.name);
  const [profilePic, setProfilePic] = useState(user.profilepic);
  const [file, setFile] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const fileInputRef = useRef(null);

  const [isViewingProfilePic, setIsViewingProfilePic] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loadingBlocked, setLoadingBlocked] = useState(false);
  const [unblockingId, setUnblockingId] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(user.name);
    setProfilePic(user.profilepic || "");
    setFile(null);
    setRemovePhoto(false);
  }, [isOpen, user.name, user.profilepic]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const fetchBlocked = async () => {
      setLoadingBlocked(true);
      try {
        const res = await axios.get("/api/user/blocked");
        if (!cancelled && Array.isArray(res.data)) {
          setBlockedUsers(res.data);
        }
      } catch (err) {
        console.error("Failed to fetch blocked users", err);
      } finally {
        if (!cancelled) setLoadingBlocked(false);
      }
    };
    fetchBlocked();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleUnblock = async (blockedUser) => {
    setUnblockingId(blockedUser._id);
    try {
      await axios.post("/api/user/unblock", { unblockId: blockedUser._id });
      setBlockedUsers((prev) =>
        prev.filter((u) => u._id?.toString() !== blockedUser._id?.toString())
      );
      toast.success(`${blockedUser.name || "User"} unblocked`);
    } catch (err) {
      toast.error(err.response?.data?.error || "Failed to unblock user");
    } finally {
      setUnblockingId(null);
    }
  };

  if (!isOpen) return null;

  const handleImageChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setRemovePhoto(false);
      const reader = new FileReader();
      reader.onloadend = () => {
        setProfilePic(reader.result);
      };
      reader.readAsDataURL(selectedFile);
    }
  };

  const handleRemovePhoto = () => {
    setFile(null);
    setProfilePic("");
    setRemovePhoto(true);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSave = () => {
    onUpdate(name, file, removePhoto);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 backdrop-blur-sm p-4">
        <div className="bg-base-100 rounded-lg shadow-xl w-full max-w-md p-6 relative animate-fade-in-up">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 text-gray-500 hover:text-gray-300">
            ✕
          </button>

          <h2 className="text-2xl font-bold text-center mb-6 text-base-content">
            Edit Profile
          </h2>

          <div className="flex flex-col items-center mb-6">
            <div className="relative">
              <div
                className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-primary cursor-pointer transition-transform hover:scale-105"
                onClick={() => setIsViewingProfilePic(true)}>
                <img
                  src={profilePic || Avatar}
                  alt="Profile"
                  className="w-full h-full object-cover"
                />
              </div>
              <button
                onClick={() => fileInputRef.current.click()}
                className="absolute bottom-0 right-0 bg-primary text-primary-content rounded-full p-2 shadow-lg hover:brightness-110 transition-all cursor-pointer z-10"
                title="Change Photo">
                <FaCamera className="text-sm" />
              </button>
            </div>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleImageChange}
              accept="image/*"
              className="hidden"
            />
            <div className="flex items-center gap-3 mt-3">
              <button
                type="button"
                onClick={() => setIsViewingProfilePic(true)}
                className="btn btn-xs btn-ghost gap-1.5 text-base-content">
                <FaEye className="text-xs" />
                View
              </button>
              {profilePic && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="btn btn-xs btn-ghost gap-1.5 text-error">
                  <FaTrash className="text-xs" />
                  Remove
                </button>
              )}
            </div>
            {file && (
              <p className="text-xs text-primary mt-1">
                Previewing new photo — click Save Changes to apply
              </p>
            )}
            {removePhoto && (
              <p className="text-xs text-error mt-1">
                Photo will be removed — click Save Changes to apply
              </p>
            )}
          </div>

        <div className="space-y-4">
          <div>
            <label className="label">
              <span className="label-text">Name</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input input-bordered w-full bg-base-200 focus:outline-none focus:border-primary"
            />
          </div>

          <div>
            <label className="label">
              <span className="label-text">Email</span>
            </label>
            <input
              type="email"
              value={user.email}
              disabled
              className="input input-bordered w-full bg-base-200 text-gray-900 dark:text-gray-100 focus:outline-none focus:border-primary cursor-not-allowed"
            />
          </div>

          <button
            onClick={handleSave}
            className="btn btn-primary w-full text-white mt-4">
            Save Changes
          </button>

          <div className="divider">BLOCKED USERS ({blockedUsers.length})</div>

          <div className="max-h-40 overflow-y-auto space-y-2">
            {loadingBlocked ? (
              <p className="text-center text-sm text-gray-400 py-2">Loading...</p>
            ) : blockedUsers.length === 0 ? (
              <p className="text-center text-sm text-gray-400 py-2">
                No blocked users
              </p>
            ) : (
              blockedUsers.map((bUser) => (
                <div
                  key={bUser._id}
                  className="flex items-center justify-between bg-base-200 px-3 py-2 rounded-lg">
                  <div className="min-w-0 mr-2">
                    <p className="text-sm font-medium text-base-content truncate">
                      {bUser.name || "User"}
                    </p>
                    <p className="text-xs text-gray-400 truncate">
                      {bUser.email}
                    </p>
                  </div>
                  <button
                    onClick={() => handleUnblock(bUser)}
                    disabled={unblockingId === bUser._id}
                    className="btn btn-xs btn-outline btn-success">
                    {unblockingId === bUser._id ? "..." : "Unblock"}
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="divider">DANGER ZONE</div>

          <button
            onClick={onDeleteAccount}
            className="btn btn-outline btn-error w-full">
            Delete Account Permanent
          </button>
        </div>
      </div>
    </div>

      {isViewingProfilePic && (
        <div
          className="fixed inset-0 z-[100] bg-black bg-opacity-80 backdrop-blur-sm flex items-center justify-center cursor-pointer"
          onClick={() => setIsViewingProfilePic(false)}>
          <div className="relative max-w-lg w-full p-4 flex justify-center">
            <img
              src={profilePic || Avatar}
              alt="My Profile"
              className="max-w-full h-auto max-h-[80vh] object-contain rounded-lg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </>
  );
};

export default ProfileModal;
