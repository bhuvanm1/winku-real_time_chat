import { mutation, query } from "./_generated/server";

const GENERAL_ROOM = {
  name: "General",
  slug: "general",
};

export const ensureGeneralRoomMembership = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw new Error("Not authenticated");
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (query) => query.eq("clerkId", identity.subject))
      .unique();

    if (!user) {
      throw new Error("User record missing. Run users.upsertCurrentUser first.");
    }

    let room = await ctx.db
      .query("rooms")
      .withIndex("by_slug", (query) => query.eq("slug", GENERAL_ROOM.slug))
      .unique();

    if (!room) {
      const roomId = await ctx.db.insert("rooms", {
        name: GENERAL_ROOM.name,
        slug: GENERAL_ROOM.slug,
        createdBy: user._id,
        createdAt: Date.now(),
      });

      room = await ctx.db.get(roomId);
      if (!room) {
        throw new Error("Could not create default room");
      }
    }

    const membership = await ctx.db
      .query("roomMembers")
      .withIndex("by_room_id_user_id", (query) =>
        query.eq("roomId", room._id).eq("userId", user._id),
      )
      .unique();

    if (!membership) {
      await ctx.db.insert("roomMembers", {
        roomId: room._id,
        userId: user._id,
        joinedAt: Date.now(),
      });
    }

    return room;
  },
});

export const listForCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    let identity;
    try {
      identity = await ctx.auth.getUserIdentity();
    } catch {
      return [];
    }
    
    if (!identity) {
      return [];
    }

    const user = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (query) => query.eq("clerkId", identity.subject))
      .unique();

    if (!user) {
      return [];
    }

    const memberships = await ctx.db
      .query("roomMembers")
      .withIndex("by_user_id", (query) => query.eq("userId", user._id))
      .collect();

    const rooms = await Promise.all(
      memberships.map(async (membership) => {
        const room = await ctx.db.get(membership.roomId);
        if (!room) {
          return null;
        }

        const [latestMessage] = await ctx.db
          .query("messages")
          .withIndex("by_room_id_created_at", (query) =>
            query.eq("roomId", room._id),
          )
          .order("desc")
          .take(1);

        const readReceipt = await ctx.db
          .query("readReceipts")
          .withIndex("by_room_id_user_id", (query) =>
            query.eq("roomId", room._id).eq("userId", user._id),
          )
          .unique();

        const members = await ctx.db
          .query("roomMembers")
          .withIndex("by_room_id", (query) => query.eq("roomId", room._id))
          .collect();

        const latestAt = latestMessage?.createdAt ?? room.createdAt;

        return {
          _id: room._id,
          name: room.name,
          slug: room.slug,
          memberCount: members.length,
          lastMessageAt: latestAt,
          lastMessageBody: latestMessage?.body ?? null,
          hasUnread:
            latestMessage !== undefined &&
            (readReceipt === null || latestAt > readReceipt.lastReadAt),
        };
      }),
    );

    return rooms
      .filter((room): room is NonNullable<typeof room> => room !== null)
      .sort(
        (a, b) => b.lastMessageAt - a.lastMessageAt || a.name.localeCompare(b.name),
      );
  },
});

export const fixDMRooms = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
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

    // Get all rooms that start with "dm-"
    const allRooms = await ctx.db.query("rooms").collect();
    const dmRooms = allRooms.filter(r => r.slug.startsWith("dm-"));

    let fixed = 0;
    for (const room of dmRooms) {
      // Get members of this room
      const members = await ctx.db
        .query("roomMembers")
        .withIndex("by_room_id", (memQuery) =>
          memQuery.eq("roomId", room._id),
        )
        .collect();

      // Find the other user (not current user)
      const otherMember = members.find(m => String(m.userId) !== String(currentUser._id));
      if (otherMember) {
        const otherUser = await ctx.db.get(otherMember.userId);
        if (otherUser) {
          const friendName = otherUser.username || otherUser.name || "Friend";
          await ctx.db.patch(room._id, {
            name: friendName,
            slug: `dm-${friendName.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`,
          });
          fixed++;
        }
      }
    }

    return { fixed };
  },
});
