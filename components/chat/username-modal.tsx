"use client";

import { useState, FormEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";

type UsernameModalProps = {
  onComplete: () => void;
  onClose?: () => void;
  isRequired: boolean;
};

export function UsernameModal({ onComplete, onClose, isRequired }: UsernameModalProps) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const setUsernameMutation = useMutation(api.users.setUsername);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await setUsernameMutation({ username: username.trim() });
      onComplete();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to set username");
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          transition={{ type: "spring", bounce: 0.3, duration: 0.5 }}
          className="relative w-full max-w-md rounded-2xl border border-gray-200 bg-white p-8 shadow-xl"
        >
          {!isRequired && (
            <button
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          )}

          <div className="mb-6 text-center">
            <h2 className="text-2xl font-bold text-black">Welcome to Winku</h2>
            <p className="mt-2 text-gray-600">
              {isRequired ? "Choose a username to get started" : "Change your username"}
            </p>
          </div>

          <form onSubmit={handleSubmit}>
            <div className="mb-4">
              <label htmlFor="username" className="mb-2 block text-sm font-medium text-gray-700">
                Username
              </label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) =>
                  setUsername(
                    e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
                  )
                }
                placeholder="john_doe"
                maxLength={20}
                className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-black placeholder-gray-500 outline-none transition-colors focus:border-sky-400"
                autoFocus
              />
              <p className="mt-2 text-xs text-gray-500">Letters, numbers, underscore only</p>
            </div>

            {error && (
              <p className="mb-4 rounded-lg bg-red-100 px-4 py-2 text-sm text-red-600">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading || username.length < 2}
              className="w-full rounded-lg bg-sky-400 px-4 py-3 font-semibold text-black transition-all hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Saving..." : isRequired ? "Continue" : "Save"}
            </button>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}