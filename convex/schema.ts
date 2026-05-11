import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    username: v.optional(v.string()),
    imageUrl: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_email", ["email"])
    .index("by_username", ["username"]),

  rooms: defineTable({
    name: v.string(),
    slug: v.string(),
    createdBy: v.id("users"),
    createdAt: v.number(),
  }).index("by_slug", ["slug"]),

  roomMembers: defineTable({
    roomId: v.id("rooms"),
    userId: v.id("users"),
    joinedAt: v.number(),
  })
    .index("by_user_id", ["userId"])
    .index("by_room_id", ["roomId"])
    .index("by_room_id_user_id", ["roomId", "userId"]),

  messages: defineTable({
    roomId: v.id("rooms"),
    authorId: v.id("users"),
    body: v.string(),
    createdAt: v.number(),
    editedAt: v.optional(v.number()),
  })
    .index("by_room_id_created_at", ["roomId", "createdAt"])
    .index("by_author_id", ["authorId"]),

  messageReactions: defineTable({
    messageId: v.id("messages"),
    userId: v.id("users"),
    emoji: v.string(),
    createdAt: v.number(),
  })
    .index("by_message_id", ["messageId"])
    .index("by_message_user_emoji", ["messageId", "userId", "emoji"]),

  readReceipts: defineTable({
    roomId: v.id("rooms"),
    userId: v.id("users"),
    lastReadMessageId: v.optional(v.id("messages")),
    lastReadAt: v.number(),
  }).index("by_room_id_user_id", ["roomId", "userId"]),

  friendRequests: defineTable({
    fromUserId: v.id("users"),
    toUserId: v.id("users"),
    status: v.union(v.literal("pending"), v.literal("accepted"), v.literal("declined")),
    createdAt: v.number(),
  })
    .index("by_to_user_id", ["toUserId"])
    .index("by_from_user_id", ["fromUserId"])
    .index("by_to_user_status", ["toUserId", "status"]),

  presence: defineTable({
    roomId: v.id("rooms"),
    userId: v.id("users"),
    lastSeenAt: v.number(),
    typingUntil: v.number(),
  })
    .index("by_room_id", ["roomId"])
    .index("by_room_id_user_id", ["roomId", "userId"]),
});
