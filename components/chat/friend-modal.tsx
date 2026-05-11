"use client";

import { useState, FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { motion, AnimatePresence } from "motion/react";
import { api } from "@/convex/_generated/api";

type FriendModalProps = {
  onClose: () => void;
};

type UserResult = {
  _id: string;
  name: string;
  username?: string;
  email?: string;
  imageUrl: string;
};

export function FriendModal({ onClose }: FriendModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sentToId, setSentToId] = useState<string | null>(null);

  const searchUsers = useMutation(api.users.searchUsers);
  const sendFriendRequest = useMutation(api.users.sendFriendRequest);
  const friendRequests = useQuery(api.users.getFriendRequests);
  const respondToFriendRequest = useMutation(api.users.respondToFriendRequest);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setSentToId(null);
    
    try {
      console.log("Searching with query:", searchQuery);
      const results = await searchUsers({ query: searchQuery.trim() });
      console.log("Search results:", results);
      setSearchResults(results || []);
    } catch (err) {
      console.error("Search error:", err);
      setSearchError(err instanceof Error ? err.message : "Search failed");
    }
  };

  const handleSendRequest = async (userId: string) => {
    setSending(true);
    try {
      await sendFriendRequest({ toUserId: userId as any });
      setSentToId(userId);
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Failed to send request");
    } finally {
      setSending(false);
    }
  };

  const handleRespond = async (requestId: string, action: "accept" | "decline") => {
    try {
      const result = await respondToFriendRequest({ requestId: requestId as any, action });
      if (action === "accept" && result) {
        // Close modal after accepting - user can find the new DM in sidebar
        onClose();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      >
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: "spring", bounce: 0.25, duration: 0.5 }}
          className="relative w-full max-w-md rounded-2xl border-2 border-gray-300 bg-white p-6 shadow-2xl max-h-[80vh] overflow-y-auto"
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-500 transition-all hover:bg-gray-200 hover:text-gray-700"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>

          <h2 className="text-2xl font-bold text-black mb-5">Add Friend</h2>

          <form onSubmit={handleSearch} className="mb-5">
            <label className="mb-2 block text-sm font-semibold text-gray-700">Search users</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchError(null);
                  setSentToId(null);
                }}
                placeholder="name, email, or username"
                className="flex-1 rounded-xl border-2 border-gray-300 bg-white px-4 py-3 text-black placeholder-gray-400 outline-none transition-all focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
              />
              <button
                type="submit"
                className="rounded-xl bg-sky-400 px-5 py-3 font-bold text-black transition-all hover:bg-sky-500"
              >
                Search
              </button>
            </div>
          </form>

          {searchError && (
            <p className="mb-4 text-sm font-medium text-red-500 bg-red-50 px-4 py-2 rounded-lg">{searchError}</p>
          )}

          {searchResults.length > 0 && (
            <div className="mb-5 space-y-2">
              <p className="text-sm font-semibold text-gray-600 mb-2">Results:</p>
              {searchResults.map((user) => (
                <div key={user._id} className="flex items-center justify-between rounded-xl border-2 border-gray-200 p-3 bg-gray-50">
                  <div className="flex items-center gap-3">
                    {user.imageUrl ? (
                      <img src={user.imageUrl} alt="" className="h-10 w-10 rounded-full border border-gray-300" />
                    ) : (
                      <div className="h-10 w-10 rounded-full bg-gray-300 flex items-center justify-center text-lg">👤</div>
                    )}
                    <div>
                      <p className="font-bold text-black">{user.name}</p>
                      <p className="text-sm text-gray-500">@{user.username || "no username"} {user.email && `• ${user.email}`}</p>
                    </div>
                  </div>
                  {sentToId === user._id ? (
                    <span className="text-green-600 font-bold">Sent ✓</span>
                  ) : (
                    <button
                      onClick={() => handleSendRequest(user._id)}
                      disabled={sending}
                      className="rounded-lg bg-sky-400 px-4 py-2 font-bold text-black hover:bg-sky-500 disabled:opacity-50"
                    >
                      Add
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {searchQuery && searchResults.length === 0 && !searchError && (
            <p className="mb-4 text-gray-500">No users found</p>
          )}

          <div className="border-t-2 border-gray-200 pt-4">
            <h3 className="font-bold text-black mb-3 flex items-center gap-2">
              Friend Requests 
              {friendRequests && friendRequests.length > 0 && (
                <span className="bg-green-500 text-white text-xs px-2 py-0.5 rounded-full">{friendRequests.length}</span>
              )}
            </h3>
            {!friendRequests || friendRequests.length === 0 ? (
              <p className="text-sm text-gray-500 py-2">No pending requests</p>
            ) : (
              <div className="space-y-2">
                {friendRequests.map((req) => (
                  <div key={req._id} className="flex items-center justify-between rounded-xl border border-gray-200 p-3 bg-gray-50">
                    <div className="flex items-center gap-2">
                      {req.fromUserImage ? (
                        <img src={req.fromUserImage} alt="" className="h-9 w-9 rounded-full" />
                      ) : (
                        <div className="h-9 w-9 rounded-full bg-gray-300" />
                      )}
                      <span className="font-semibold text-black">{req.fromUserName}</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleRespond(req._id, "accept")}
                        className="rounded-lg bg-green-500 px-4 py-2 font-bold text-white hover:bg-green-600 transition-all"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => handleRespond(req._id, "decline")}
                        className="rounded-lg bg-gray-200 px-4 py-2 font-semibold text-gray-700 hover:bg-gray-300 transition-all"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}