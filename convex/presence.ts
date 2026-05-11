import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

const ACTIVE_WINDOW_MS = 30000;
const TYPING_WINDOW_MS = 2500;

export const heartbeat = mutation({
  args: {
    roomId: v.id("rooms"),
    isTyping: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    let identity;
    try {
      identity = await ctx.auth.getUserIdentity();
    } catch {
      return;
    }
    if (!identity) {
      return;
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (userQuery) =>
        userQuery.eq("clerkId", identity.subject),
      )
      .unique();

    if (!user) {
      return;
    }

    const membership = await ctx.db
      .query("roomMembers")
      .withIndex("by_room_id_user_id", (roomQuery) =>
        roomQuery.eq("roomId", args.roomId).eq("userId", user._id),
      )
      .unique();

    if (!membership) {
      throw new Error("Unauthorized room access");
    }

    const now = Date.now();
    const existing = await ctx.db
      .query("presence")
      .withIndex("by_room_id_user_id", (presenceQuery) =>
        presenceQuery.eq("roomId", args.roomId).eq("userId", user._id),
      )
      .unique();

    const payload = {
      lastSeenAt: now,
      typingUntil: args.isTyping ? now + TYPING_WINDOW_MS : now,
    };

    if (existing) {
      await ctx.db.patch(existing._id, payload);
      return;
    }

    await ctx.db.insert("presence", {
      roomId: args.roomId,
      userId: user._id,
      ...payload,
    });
  },
});

export const listByRoom = query({
  args: {
    roomId: v.id("rooms"),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (userQuery) =>
        userQuery.eq("clerkId", identity.subject),
      )
      .unique();

    if (!user) {
      throw new Error("User record missing. Run users.upsertCurrentUser first.");
    }

    const membership = await ctx.db
      .query("roomMembers")
      .withIndex("by_room_id_user_id", (roomQuery) =>
        roomQuery.eq("roomId", args.roomId).eq("userId", user._id),
      )
      .unique();

    if (!membership) {
      throw new Error("Unauthorized room access");
    }

    const now = Date.now();
    const rows = await ctx.db
      .query("presence")
      .withIndex("by_room_id", (presenceQuery) =>
        presenceQuery.eq("roomId", args.roomId),
      )
      .collect();

    const activeRows = rows.filter((row) => now - row.lastSeenAt <= ACTIVE_WINDOW_MS);
    const typingRows = activeRows.filter(
      (row) => row.userId !== user._id && row.typingUntil > now,
    );

    const typingUsers = await Promise.all(
      typingRows.map((typingRow) => ctx.db.get(typingRow.userId)),
    );

    const typingNames = typingUsers
      .map((typingUser) => typingUser?.name)
      .filter((name): name is string => Boolean(name))
      .slice(0, 3);

    return {
      onlineCount: activeRows.length,
      typingNames,
    };
  },
});
