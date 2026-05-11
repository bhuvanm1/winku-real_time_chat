import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";

async function requireMembership(
  ctx: QueryCtx | MutationCtx,
  roomId: Id<"rooms">,
  userId: Id<"users">,
) {
  const membership = await ctx.db
    .query("roomMembers")
    .withIndex("by_room_id_user_id", (roomQuery) =>
      roomQuery.eq("roomId", roomId).eq("userId", userId),
    )
    .unique();

  if (!membership) {
    throw new Error("Unauthorized room access");
  }
}

async function upsertReadReceipt(
  ctx: MutationCtx,
  roomId: Id<"rooms">,
  userId: Id<"users">,
  messageId?: Id<"messages">,
) {
  const existing = await ctx.db
    .query("readReceipts")
    .withIndex("by_room_id_user_id", (receiptQuery) =>
      receiptQuery.eq("roomId", roomId).eq("userId", userId),
    )
    .unique();

  const now = Date.now();
  const payload = {
    lastReadAt: now,
    ...(messageId ? { lastReadMessageId: messageId } : {}),
  };

  if (existing) {
    await ctx.db.patch(existing._id, payload);
    return;
  }

  await ctx.db.insert("readReceipts", {
    roomId,
    userId,
    ...payload,
  });
}

async function requireCurrentUser(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"users">> {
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

  return user;
}

export const listByRoom = query({
  args: { roomId: v.id("rooms") },
  handler: async (ctx, args) => {
    let identity;
    try {
      identity = await ctx.auth.getUserIdentity();
    } catch {
      return null;
    }
    
    if (!identity) {
      return null;
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (query) => query.eq("clerkId", identity.subject))
      .unique();

    if (!user) {
      return null;
    }

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_room_id_created_at", (messageQuery) =>
        messageQuery.eq("roomId", args.roomId),
      )
      .order("desc")
      .take(60);

    if (!messages || messages.length === 0) {
      return { viewerUserId: user._id, items: [] };
    }

    const reversedMessages = [...messages].reverse();

    // Get author's for all messages
    const authorLookup = new Map<string, string>();
    for (const msg of reversedMessages) {
      const key = String(msg.authorId);
      if (!authorLookup.has(key)) {
        const author = await ctx.db.get(msg.authorId);
        authorLookup.set(key, author?.username ?? author?.name ?? "Anonymous");
      }
    }

    // Get read receipts for this room
    const allReceipts = await ctx.db
      .query("readReceipts")
      .withIndex("by_room_id_user_id", (receiptQuery) =>
        receiptQuery.eq("roomId", args.roomId),
      )
      .collect();

    // Get last read message ID for each user
    const lastReadByUser = new Map<string, string>();
    for (const receipt of allReceipts) {
      if (receipt.lastReadMessageId) {
        lastReadByUser.set(String(receipt.userId), String(receipt.lastReadMessageId));
      }
    }

    // Get all members in this room (who else is reading)
    const roomMembers = await ctx.db
      .query("roomMembers")
      .withIndex("by_room_id", (memQuery) =>
        memQuery.eq("roomId", args.roomId),
      )
      .collect();

    return {
      viewerUserId: user._id,
      items: reversedMessages.map((msg) => {
        // Check if OTHER users (not the sender) have seen this message
        const otherMembers = roomMembers.filter(m => String(m.userId) !== String(msg.authorId));
        let seenByOthers = false;
        
        for (const member of otherMembers) {
          const lastRead = lastReadByUser.get(String(member.userId));
          if (lastRead && lastRead >= String(msg._id)) {
            seenByOthers = true;
            break;
          }
        }
        
        return {
          _id: msg._id,
          roomId: msg.roomId,
          authorId: msg.authorId,
          authorName: authorLookup.get(String(msg.authorId)) ?? "Anonymous",
          body: msg.body,
          createdAt: msg.createdAt,
          isSeen: seenByOthers,
        };
      }),
    };
  },
});

export const send = mutation({
  args: {
    roomId: v.id("rooms"),
    body: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);
    await requireMembership(ctx, args.roomId, user._id);

    const body = args.body.trim();
    if (body.length === 0) {
      throw new Error("Message cannot be empty");
    }
    if (body.length > 2000) {
      throw new Error("Message is too long");
    }

    const messageId = await ctx.db.insert("messages", {
      roomId: args.roomId,
      authorId: user._id,
      body,
      createdAt: Date.now(),
    });

    await upsertReadReceipt(ctx, args.roomId, user._id, messageId);
    return messageId;
  },
});

export const markRead = mutation({
  args: {
    roomId: v.id("rooms"),
    messageId: v.optional(v.id("messages")),
  },
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx);
    await requireMembership(ctx, args.roomId, user._id);

    if (args.messageId) {
      const message = await ctx.db.get(args.messageId);
      if (!message || message.roomId !== args.roomId) {
        throw new Error("Message does not belong to this room");
      }
    }

    await upsertReadReceipt(ctx, args.roomId, user._id, args.messageId);
  },
});