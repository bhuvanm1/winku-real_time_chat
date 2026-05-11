"use client";

import { useAuth, useUser, SignOutButton, UserButton } from "@clerk/nextjs";
import { useMutation, useQuery } from "convex/react";
import { motion, AnimatePresence } from "motion/react";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { UsernameModal } from "./username-modal";
import { FriendModal } from "./friend-modal";

type Room = {
  _id: Id<"rooms">;
  name: string;
  slug: string;
  memberCount: number;
  lastMessageAt: number;
  lastMessageBody: string | null;
  hasUnread: boolean;
};

type Message = {
  _id: Id<"messages">;
  roomId: Id<"rooms">;
  authorId: Id<"users">;
  authorName: string;
  body: string;
  createdAt: number;
  isSeen: boolean;
};

export function ChatWorkspace() {
  const { isLoaded: clerkLoaded, userId } = useAuth();
  const { user: clerkUser } = useUser();
  
  const [selectedRoomId, setSelectedRoomId] = useState<Id<"rooms"> | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [showUsernameModal, setShowUsernameModal] = useState(false);
  const [showFriendModal, setShowFriendModal] = useState(false);
  const [usernameRequired, setUsernameRequired] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Mutations
  const upsertCurrentUser = useMutation(api.users.upsertCurrentUser);
  const ensureGeneralRoomMembership = useMutation(api.rooms.ensureGeneralRoomMembership);
  const sendMessage = useMutation(api.messages.send);
  const markRead = useMutation(api.messages.markRead);
  const fixDMRooms = useMutation(api.rooms.fixDMRooms);

  // Queries
  const currentUser = useQuery(api.users.current);
  const rooms = useQuery(api.rooms.listForCurrentUser);
  const messages = useQuery(
    api.messages.listByRoom,
    selectedRoomId ? { roomId: selectedRoomId } : "skip"
  );

  // Initialize user on first load
  useEffect(() => {
    if (clerkLoaded && userId) {
      upsertCurrentUser({}).then(() => {
        ensureGeneralRoomMembership({});
      });
    }
  }, [clerkLoaded, userId, upsertCurrentUser, ensureGeneralRoomMembership]);

  // Check if username is required
  useEffect(() => {
    if (currentUser && !currentUser.username) {
      setUsernameRequired(true);
      setShowUsernameModal(true);
    }
  }, [currentUser]);

  // Select first room by default
  useEffect(() => {
    if (rooms && rooms.length > 0 && !selectedRoomId) {
      setSelectedRoomId(rooms[0]._id);
    }
  }, [rooms, selectedRoomId]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Mark messages as read
  useEffect(() => {
    if (!selectedRoomId || !messages) return;
    const msgs = messages as any;
    const items = msgs?.items;
    if (!items || items.length === 0) return;
    const latestMessage = items[items.length - 1];
    markRead({ roomId: selectedRoomId, messageId: latestMessage._id });
  }, [selectedRoomId, messages, markRead]);

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim() || !selectedRoomId) return;

    try {
      await sendMessage({ roomId: selectedRoomId, body: messageInput.trim() });
      setMessageInput("");
      inputRef.current?.focus();
    } catch (error) {
      console.error("Failed to send message:", error);
    }
  };

  const handleUsernameComplete = () => {
    setShowUsernameModal(false);
    setUsernameRequired(false);
  };

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const isToday = date.toDateString() === now.toDateString();
    
    if (isToday) {
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    }
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  };

  const formatMessageTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  };

  // Group messages by date
  const groupedMessages = useMemo(() => {
    const msgs = messages as any;
    if (!msgs?.items) return [];
    
    const groups: { date: string; messages: Message[] }[] = [];
    let currentDate = "";
    
    msgs.items.forEach((msg: Message) => {
      const msgDate = new Date(msg.createdAt).toDateString();
      if (msgDate !== currentDate) {
        currentDate = msgDate;
        groups.push({ date: currentDate, messages: [msg] });
      } else {
        groups[groups.length - 1].messages.push(msg);
      }
    });
    
    return groups;
  }, [messages]);

  if (!clerkLoaded) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-100">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-sky-500"></div>
      </div>
    );
  }

  if (!userId) {
    return (
      <div className="flex h-screen items-center justify-center bg-gray-100">
        <p className="text-gray-600">Please sign in to access chat</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-gray-100">
      {/* Sidebar */}
      <AnimatePresence>
        {sidebarOpen && (
          <motion.aside
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 280, opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="flex flex-col border-r border-gray-200 bg-white"
          >
            {/* User header */}
            <div className="flex items-center justify-between border-b border-gray-200 p-4">
              <div className="flex items-center gap-3">
                <UserButton />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-black">
                    {currentUser?.username || currentUser?.name || "User"}
                  </p>
                  <p className="truncate text-xs text-gray-500">
                    {clerkUser?.primaryEmailAddress?.emailAddress}
                  </p>
                </div>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex gap-2 border-b border-gray-200 p-3">
              <button
                onClick={() => setShowFriendModal(true)}
                className="flex-1 rounded-lg bg-sky-100 px-3 py-2 text-sm font-medium text-sky-700 transition-colors hover:bg-sky-200"
              >
                + Add Friend
              </button>
              <button
                onClick={() => setShowUsernameModal(true)}
                className="flex-1 rounded-lg bg-gray-100 px-3 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200"
              >
                Edit Name
              </button>
              <button
                onClick={() => fixDMRooms({})}
                className="rounded-lg bg-gray-100 px-2 py-2 text-xs font-medium text-gray-500 hover:bg-gray-200"
                title="Fix DM room names"
              >
                🔧
              </button>
            </div>

            {/* Rooms list */}
            <div className="flex-1 overflow-y-auto p-2">
              <h3 className="mb-2 px-2 text-xs font-semibold uppercase text-gray-500">Rooms</h3>
              {rooms?.length === 0 ? (
                <p className="px-2 text-sm text-gray-500">No rooms yet</p>
              ) : (
                <div className="space-y-1">
                  {rooms?.map((room) => (
                    <button
                      key={String(room._id)}
                      onClick={() => setSelectedRoomId(room._id)}
                      className={`w-full rounded-lg p-3 text-left transition-colors ${
                        String(selectedRoomId) === String(room._id)
                          ? "bg-sky-100"
                          : "hover:bg-gray-100"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-black"># {room.name}</span>
                        {room.hasUnread && (
                          <span className="h-2 w-2 rounded-full bg-sky-500"></span>
                        )}
                      </div>
                      {room.lastMessageBody && (
                        <p className="mt-1 truncate text-xs text-gray-500">
                          {room.lastMessageBody}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-gray-400">
                        {room.memberCount} member{room.memberCount !== 1 ? "s" : ""}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Sign out */}
            <div className="border-t border-gray-200 p-3">
              <SignOutButton>
                <button className="w-full rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-200">
                  Sign Out
                </button>
              </SignOutButton>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Main chat area */}
      <main className="flex flex-1 flex-col">
        {/* Chat header */}
        <header className="flex items-center gap-4 border-b border-gray-200 bg-white px-6 py-4">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
          >
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          {selectedRoomId && (
            <h1 className="text-xl font-bold text-black">
              # {rooms?.find((r) => String(r._id) === String(selectedRoomId))?.name || "Chat"}
            </h1>
          )}
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto bg-gray-50 p-6">
          {!selectedRoomId ? (
            <div className="flex h-full items-center justify-center">
              <p className="text-gray-500">Select a room to start chatting</p>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl">
              {groupedMessages.map((group) => (
                <div key={group.date}>
                  <div className="my-4 flex items-center gap-4">
                    <div className="h-px flex-1 bg-gray-200"></div>
                    <span className="text-xs text-gray-500">
                      {new Date(group.date).toLocaleDateString(undefined, {
                        weekday: "long",
                        month: "long",
                        day: "numeric",
                      })}
                    </span>
                    <div className="h-px flex-1 bg-gray-200"></div>
                  </div>
                  {group.messages.map((msg) => {
                    const isOwnMessage = String(msg.authorId) === String(currentUser?._id);
                    return (
                      <motion.div
                        key={String(msg._id)}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={`mb-4 flex ${isOwnMessage ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                            isOwnMessage
                              ? "bg-sky-500 text-white"
                              : "bg-white text-black shadow-sm"
                          }`}
                        >
                          {!isOwnMessage && (
                            <p className="mb-1 text-xs font-semibold text-sky-600">
                              {msg.authorName}
                            </p>
                          )}
                          <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                          <div
                            className={`mt-1 flex items-center justify-end gap-2 text-xs ${
                              isOwnMessage ? "text-sky-100" : "text-gray-400"
                            }`}
                          >
                            <span>{formatMessageTime(msg.createdAt)}</span>
                            {isOwnMessage && msg.isSeen && (
                              <span>✓✓</span>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Message input */}
        <div className="border-t border-gray-200 bg-white p-4">
          <form
            onSubmit={handleSendMessage}
            className="mx-auto flex max-w-3xl gap-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              placeholder={selectedRoomId ? "Type a message..." : "Select a room first"}
              disabled={!selectedRoomId}
              className="flex-1 rounded-full border border-gray-300 bg-gray-50 px-5 py-3 text-black placeholder-gray-500 outline-none transition-all focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!selectedRoomId || !messageInput.trim()}
              className="rounded-full bg-sky-500 px-6 py-3 font-semibold text-white transition-all hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      </main>

      {/* Modals */}
      <AnimatePresence>
        {showUsernameModal && (
          <UsernameModal
            onComplete={handleUsernameComplete}
            onClose={() => setShowUsernameModal(false)}
            isRequired={usernameRequired}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showFriendModal && (
          <FriendModal onClose={() => setShowFriendModal(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
