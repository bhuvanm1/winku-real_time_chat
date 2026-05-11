import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

type UserIdentity = {
  subject: string;
  name?: string;
  email?: string;
  picture?: string;
};

function profileFromIdentity(identity: UserIdentity) {
  const name = identity.name ?? "User";
  const email = identity.email;

  return {
    name,
    email,
    imageUrl: identity.picture ?? "",
  };
}

export const upsertCurrentUser = mutation({
  args: {},
  handler: async (ctx) => {
    let identity;
    try {
      identity = await ctx.auth.getUserIdentity();
    } catch {
      throw new Error("Not authenticated");
    }
    if (!identity) {
      throw new Error("Not authenticated");
    }

    const existing = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (query) => query.eq("clerkId", identity.subject))
      .unique();

    const profile = profileFromIdentity(identity);
    const now = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        name: profile.name,
        email: profile.email,
        imageUrl: profile.imageUrl,
        updatedAt: now,
      });

      const updated = await ctx.db.get(existing._id);
      if (updated) {
        return updated;
      }

      return existing;
    }

    const userId = await ctx.db.insert("users", {
      clerkId: identity.subject,
      name: profile.name,
      email: profile.email,
      imageUrl: profile.imageUrl,
      createdAt: now,
      updatedAt: now,
    });

    const created = await ctx.db.get(userId);
    if (!created) {
      throw new Error("Unable to create user record");
    }

    return created;
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    let identity;
    try {
      identity = await ctx.auth.getUserIdentity();
    } catch {
      return null;
    }
    if (!identity) {
      return null;
    }

    return await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (userQuery) =>
        userQuery.eq("clerkId", identity.subject),
      )
      .unique();
  },
});

export const setUsername = mutation({
  args: {
    username: v.string(),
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
      throw new Error("User not found");
    }

    const username = args.username.trim().toLowerCase();
    if (username.length < 2 || username.length > 20) {
      throw new Error("Username must be 2-20 characters");
    }
    if (!/^[a-z0-9_]+$/.test(username)) {
      throw new Error("Only letters, numbers, and underscores allowed");
    }
    if (username.startsWith("_") || username.endsWith("_")) {
      throw new Error("Username cannot start or end with underscore");
    }

    // Check if username is taken by another user
    const existing = await ctx.db
      .query("users")
      .withIndex("by_username", (userQuery) =>
        userQuery.eq("username", username),
      )
      .first();

    if (existing && String(existing._id) !== String(user._id)) {
      throw new Error("Username already taken");
    }

    await ctx.db.patch(user._id, {
      username,
      updatedAt: Date.now(),
    });

    return user._id;
  },
});

export const searchUsers = mutation({
  args: {
    query: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    let identity;
    try {
      identity = await ctx.auth.getUserIdentity();
    } catch {
      throw new Error("Not authenticated");
    }

    if (!identity) {
      throw new Error("Not authenticated");
    }

    const currentUser = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (userQuery) =>
        userQuery.eq("clerkId", identity.subject),
      )
      .unique();

    if (!currentUser) {
      throw new Error("User not found");
    }

    const allUsers = await ctx.db.query("users").collect();
    const searchTerm = (args.query || "").toLowerCase().trim();
    
    const results = allUsers
      .filter(u => String(u._id) !== String(currentUser._id))
      .filter(u => {
        if (!searchTerm) return true;
        const name = (u.name || "").toLowerCase();
        const username = (u.username || "").toLowerCase();
        const email = (u.email || "").toLowerCase();
        return name.includes(searchTerm) || username.includes(searchTerm) || email.includes(searchTerm);
      })
      .slice(0, 10)
      .map(u => ({
        _id: u._id,
        name: u.name,
        username: u.username,
        email: u.email,
        imageUrl: u.imageUrl,
      }));

    return results;
  },
});

export const sendFriendRequest = mutation({
  args: {
    toUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated");
    }

    const fromUser = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (userQuery) =>
        userQuery.eq("clerkId", identity.subject),
      )
      .unique();

    if (!fromUser) {
      throw new Error("User not found");
    }

    if (String(fromUser._id) === String(args.toUserId)) {
      throw new Error("Cannot send friend request to yourself");
    }

    // Check if request already exists
    const existing = await ctx.db
      .query("friendRequests")
      .withIndex("by_from_user_id", (reqQuery) =>
        reqQuery.eq("fromUserId", fromUser._id),
      )
      .filter((req) => req.eq(req.field("toUserId"), args.toUserId))
      .first();

    if (existing) {
      if (existing.status === "pending") {
        throw new Error("Friend request already sent");
      }
      if (existing.status === "accepted") {
        throw new Error("Already friends");
      }
    }

    await ctx.db.insert("friendRequests", {
      fromUserId: fromUser._id,
      toUserId: args.toUserId,
      status: "pending",
      createdAt: Date.now(),
    });

    return true;
  },
});

export const getFriendRequests = query({
  args: {},
  handler: async (ctx) => {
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
      throw new Error("User not found");
    }

    const requests = await ctx.db
      .query("friendRequests")
      .withIndex("by_to_user_status", (reqQuery) =>
        reqQuery.eq("toUserId", user._id).eq("status", "pending"),
      )
      .collect();

    const requestDetails = await Promise.all(
      requests.map(async (req) => {
        const fromUser = await ctx.db.get(req.fromUserId);
        return {
          _id: req._id,
          fromUserId: req.fromUserId,
          fromUserName: fromUser?.username ?? fromUser?.name ?? "Unknown",
          fromUserImage: fromUser?.imageUrl ?? "",
          createdAt: req.createdAt,
        };
      }),
    );

    return requestDetails;
  },
});

export const respondToFriendRequest = mutation({
  args: {
    requestId: v.id("friendRequests"),
    action: v.union(v.literal("accept"), v.literal("decline")),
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
      throw new Error("User not found");
    }

    const request = await ctx.db.get(args.requestId);
    if (!request || String(request.toUserId) !== String(user._id)) {
      throw new Error("Request not found");
    }

    if (request.status !== "pending") {
      throw new Error("Request already responded to");
    }

    if (args.action === "decline") {
      await ctx.db.patch(request._id, { status: "declined" });
      return { success: true };
    }

    // Accept - create a room for both users
    await ctx.db.patch(request._id, { status: "accepted" });

    // Get the user who sent the request
    const fromUser = await ctx.db.get(request.fromUserId);
    const friendName = fromUser?.username || fromUser?.name || "Friend";
    
    // Create a direct message room with friend's name
    const roomId = await ctx.db.insert("rooms", {
      name: friendName,
      slug: `dm-${friendName.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`,
      createdBy: user._id,
      createdAt: Date.now(),
    });

    // Add both users to the room
    await ctx.db.insert("roomMembers", {
      roomId,
      userId: user._id,
      joinedAt: Date.now(),
    });

    await ctx.db.insert("roomMembers", {
      roomId,
      userId: request.fromUserId,
      joinedAt: Date.now(),
    });

    return { success: true, roomId, roomName: friendName };
  },
});
