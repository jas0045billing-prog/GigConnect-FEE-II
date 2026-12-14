"use strict";

const MAX_MESSAGE_LENGTH = 2000;
const ONLINE_WINDOW_MS = 25000;
const ALLOWED_ROLES = new Set(["client","freelancer"]);

const onlineUsers = new Map();
const sseClients = new Map();

function normalizeRole(role) {
  const lower = String(role || "").trim().toLowerCase();
  if (lower === "client") return "client";
  if (lower === "freelancer") return "freelancer";
  return "";
}

function getAuthenticatedUser(req, { allowQuery = false } = {}) {
  const rawId = req.get("x-user-id") || (allowQuery ? req.query.userId : "");
  const rawRole =
    req.get("x-user-role") || (allowQuery ? req.query.role : "");
  const rawName = req.get("x-user-name") || "";

  const userId = String(rawId || "").trim();
  const rawRoleLower = String(rawRole || "").trim().toLowerCase();

  if (!userId || !ALLOWED_ROLES.has(rawRoleLower)) {
    return null;
  }

  return {
    id: userId,
    role: normalizeRole(rawRoleLower),
    name: String(rawName || "").trim(),
  };
}

function recordPresence(userId) {
  if (!userId) return;
  onlineUsers.set(String(userId), Date.now());
}

function isUserOnline(userId) {
  const key = String(userId);
  const sockets = sseClients.get(key);
  if (sockets && sockets.size > 0) {
    return true;
  }
  const lastSeen = onlineUsers.get(key);
  return Boolean(lastSeen && Date.now() - lastSeen <= ONLINE_WINDOW_MS);
}

function ensureChatCollections(db) {
  if (!db.has("conversations").value()) {
    db.set("conversations", []).write();
  }
  if (!db.has("messages").value()) {
    db.set("messages", []).write();
  }
}

function nextNumericId(collection) {
  const items = collection.value() || [];
  let maxId = 0;
  for (const item of items) {
    const num = Number(item.id);
    if (Number.isFinite(num) && num > maxId) {
      maxId = num;
    }
  }
  return maxId + 1;
}

function isConversationMember(conversation, userId) {
  if (!conversation) return false;
  const uid = String(userId);
  return (
    String(conversation.clientId) === uid ||
    String(conversation.freelancerId) === uid
  );
}

function emitToParticipants(participantIds, eventName, payload) {
  const uniqueIds = new Set(participantIds.map((id) => String(id)));
  const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;

  for (const userId of uniqueIds) {
    const clients = sseClients.get(userId);
    if (!clients) continue;
    for (const res of clients) {
      try {
        res.write(frame);
        if (typeof res.flush === "function") {
          res.flush();
        }
      } catch {
        clients.delete(res);
      }
    }
  }
}

function getUserAvatar(db, userId) {
  const user = db
    .get("users")
    .find((u) => String(u.id) === String(userId))
    .value();
  return user?.avatar || "";
}

function enrichConversation(db, conversation, currentUserId) {
  const messages = db
    .get("messages")
    .filter((m) => String(m.conversationId) === String(conversation.id))
    .value();

  const sorted = [...messages].sort(
    (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
  );
  const latest = sorted[sorted.length - 1] || null;
  const unreadCount = sorted.filter(
    (m) => String(m.receiverId) === String(currentUserId) && !m.read
  ).length;

  const project = db
    .get("projects")
    .find((p) => String(p.id) === String(conversation.projectId))
    .value();

  const otherUserId =
    String(conversation.clientId) === String(currentUserId)
      ? conversation.freelancerId
      : conversation.clientId;

  return {
    ...conversation,
    projectTitle: project?.title || conversation.projectTitle,
    projectStatus: project?.status || conversation.projectStatus || "open",
    clientAvatar: conversation.clientAvatar || getUserAvatar(db, conversation.clientId),
    freelancerAvatar:
      conversation.freelancerAvatar || getUserAvatar(db, conversation.freelancerId),
    lastMessage: latest ? latest.content : conversation.lastMessage || "",
    lastMessageAt: latest
      ? latest.createdAt
      : conversation.lastMessageAt || conversation.createdAt,
    lastMessageSenderId: latest ? latest.senderId : null,
    unreadCount,
    otherUserOnline: isUserOnline(otherUserId),
  };
}

module.exports = function chatMiddleware(req, res, next) {
  const path = req.path;
  const isChatRoute =
    path === "/conversations" ||
    path.startsWith("/conversations/") ||
    path === "/messages" ||
    path.startsWith("/messages/") ||
    path.startsWith("/chat/");

  if (!isChatRoute || req.method === "OPTIONS") {
    return next();
  }

  const db = req.app && req.app.db;
  if (!db) {
    return res.status(500).json({ error: "Database instance unavailable." });
  }

  ensureChatCollections(db);

  // Real-time Server-Sent Events stream
  if (req.method === "GET" && path === "/chat/stream") {
    const user = getAuthenticatedUser(req, { allowQuery: true });
    if (!user) {
      return res
        .status(401)
        .json({ error: "Authentication required for messaging stream." });
    }

    recordPresence(user.id);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    if (typeof res.flushHeaders === "function") {
      res.flushHeaders();
    }

    if (!sseClients.has(user.id)) {
      sseClients.set(user.id, new Set());
    }
    sseClients.get(user.id).add(res);

    res.write(`event: connected\ndata: ${JSON.stringify({ userId: user.id })}\n\n`);
    if (typeof res.flush === "function") {
      res.flush();
    }

    const keepAlive = setInterval(() => {
      recordPresence(user.id);
      try {
        res.write(": ping\n\n");
        if (typeof res.flush === "function") {
          res.flush();
        }
      } catch {
        clearInterval(keepAlive);
      }
    }, 18000);

    req.on("close", () => {
      clearInterval(keepAlive);
      const set = sseClients.get(user.id);
      if (set) {
        set.delete(res);
        if (set.size === 0) {
          sseClients.delete(user.id);
        }
      }
    });
    return;
  }

  const user = getAuthenticatedUser(req);
  if (!user) {
    return res
      .status(401)
      .json({ error: "Authentication required for messaging." });
  }

  // Offline presence notification (e.g. on logout)
  if (req.method === "POST" && path === "/chat/offline") {
    onlineUsers.delete(user.id);
    const sockets = sseClients.get(user.id);
    if (sockets) {
      for (const clientRes of sockets) {
        try {
          clientRes.end();
        } catch {
          // Ignore closed stream
        }
      }
      sseClients.delete(user.id);
    }
    return res.status(200).json({ ok: true, userId: user.id });
  }

  recordPresence(user.id);

  // Heartbeat
  if (req.method === "POST" && path === "/chat/heartbeat") {
    return res.status(200).json({ ok: true, userId: user.id });
  }

  // Presence lookup
  if (req.method === "GET" && path === "/chat/presence") {
    const idsParam = String(req.query.ids || "");
    const ids = idsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const presence = {};
    for (const id of ids) {
      presence[id] = isUserOnline(id);
    }
    return res.status(200).json({ presence });
  }

  // Mark conversation messages as read
  const readMatch = path.match(/^\/chat\/conversations\/([^/]+)\/read$/);
  if (req.method === "POST" && readMatch) {
    const conversationId = readMatch[1];
    const conversation = db
      .get("conversations")
      .find((c) => String(c.id) === String(conversationId))
      .value();

    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found." });
    }

    if (!isConversationMember(conversation, user.id)) {
      return res.status(403).json({
        error: "Access denied. You do not belong to this conversation.",
      });
    }

    const now = new Date().toISOString();
    let updatedCount = 0;

    db.get("messages")
      .filter(
        (m) =>
          String(m.conversationId) === String(conversation.id) &&
          String(m.receiverId) === user.id &&
          !m.read
      )
      .each((m) => {
        m.read = true;
        m.readAt = now;
        updatedCount += 1;
      })
      .write();

    if (updatedCount > 0) {
      emitToParticipants(
        [conversation.clientId, conversation.freelancerId],
        "messages_read",
        {
          conversationId: conversation.id,
          readerId: user.id,
          readAt: now,
        }
      );
    }

    return res.status(200).json({
      conversationId: conversation.id,
      updatedCount,
    });
  }

  // Conversations endpoints
  if (path === "/conversations") {
    if (req.method === "GET") {
      const projectIdFilter = req.query.projectId
        ? String(req.query.projectId)
        : null;

      const userConversations = db
        .get("conversations")
        .filter((c) => {
          if (!isConversationMember(c, user.id)) return false;
          if (projectIdFilter && String(c.projectId) !== projectIdFilter) {
            return false;
          }
          return true;
        })
        .value()
        .map((c) => enrichConversation(db, c, user.id))
        .sort(
          (a, b) =>
            new Date(b.lastMessageAt || b.createdAt || 0) -
            new Date(a.lastMessageAt || a.createdAt || 0)
        );

      return res.status(200).json(userConversations);
    }

    if (req.method === "POST") {
      const { projectId, freelancerId } = req.body || {};

      if (!projectId || !freelancerId) {
        return res.status(400).json({
          error: "projectId and freelancerId are required.",
        });
      }

      const project = db
        .get("projects")
        .find((p) => String(p.id) === String(projectId))
        .value();

      if (!project) {
        return res.status(404).json({ error: "Project not found." });
      }

      const proposal = db
        .get("proposals")
        .find(
          (p) =>
            String(p.projectId) === String(project.id) &&
            String(p.freelancerId) === String(freelancerId)
        )
        .value();

      if (!proposal) {
        return res.status(403).json({
          error:
            "A conversation can only be created when the freelancer has submitted a proposal for this project.",
        });
      }

      const isProjectClient =
        user.role === "client" && String(project.clientId) === user.id;
      const isProposalFreelancer =
        user.role === "freelancer" &&
        String(proposal.freelancerId) === user.id;

      if (!isProjectClient && !isProposalFreelancer) {
        return res.status(403).json({
          error:
            "Access denied. Only the project client or proposing freelancer can start this conversation.",
        });
      }

      const existing = db
        .get("conversations")
        .find(
          (c) =>
            String(c.projectId) === String(project.id) &&
            String(c.clientId) === String(project.clientId) &&
            String(c.freelancerId) === String(proposal.freelancerId)
        )
        .value();

      if (existing) {
        return res.status(200).json(enrichConversation(db, existing, user.id));
      }

      const now = new Date().toISOString();
      const newConversation = {
        id: nextNumericId(db.get("conversations")),
        projectId: project.id,
        proposalId: proposal.id,
        projectTitle: project.title,
        clientId: project.clientId,
        clientName: project.clientName || (isProjectClient ? user.name : "Client"),
        clientAvatar: getUserAvatar(db, project.clientId),
        freelancerId: proposal.freelancerId,
        freelancerName:
          proposal.freelancerName ||
          (isProposalFreelancer ? user.name : "Freelancer"),
        freelancerAvatar: getUserAvatar(db, proposal.freelancerId),
        lastMessage: "",
        lastMessageAt: now,
        createdAt: now,
      };

      db.get("conversations").push(newConversation).write();

      emitToParticipants(
        [newConversation.clientId, newConversation.freelancerId],
        "conversation_created",
        { conversation: newConversation }
      );

      return res
        .status(201)
        .json(enrichConversation(db, newConversation, user.id));
    }

    return res.status(405).json({ error: "Method not allowed." });
  }

  const singleConvMatch = path.match(/^\/conversations\/([^/]+)$/);
  if (singleConvMatch) {
    const convId = singleConvMatch[1];
    const conversation = db
      .get("conversations")
      .find((c) => String(c.id) === String(convId))
      .value();

    if (!conversation) {
      return res.status(404).json({ error: "Conversation not found." });
    }

    if (!isConversationMember(conversation, user.id)) {
      return res.status(403).json({
        error: "Access denied. You do not belong to this conversation.",
      });
    }

    if (req.method === "GET") {
      return res
        .status(200)
        .json(enrichConversation(db, conversation, user.id));
    }

    return res.status(405).json({ error: "Method not allowed." });
  }

  // Messages endpoints
  if (path === "/messages") {
    if (req.method === "GET") {
      const conversationId = req.query.conversationId
        ? String(req.query.conversationId)
        : null;

      if (conversationId) {
        const conversation = db
          .get("conversations")
          .find((c) => String(c.id) === conversationId)
          .value();

        if (!conversation) {
          return res.status(404).json({ error: "Conversation not found." });
        }

        if (!isConversationMember(conversation, user.id)) {
          return res.status(403).json({
            error: "Access denied. You cannot view messages in this conversation.",
          });
        }

        const messages = db
          .get("messages")
          .filter((m) => String(m.conversationId) === conversationId)
          .value()
          .sort(
            (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
          );

        return res.status(200).json(messages);
      }

      const memberConvIds = new Set(
        db
          .get("conversations")
          .filter((c) => isConversationMember(c, user.id))
          .value()
          .map((c) => String(c.id))
      );

      const messages = db
        .get("messages")
        .filter((m) => memberConvIds.has(String(m.conversationId)))
        .value()
        .sort(
          (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
        );

      return res.status(200).json(messages);
    }

    if (req.method === "POST") {
      const { conversationId, content, senderId } = req.body || {};

      if (!conversationId) {
        return res.status(400).json({ error: "conversationId is required." });
      }

      if (
        senderId !== undefined &&
        senderId !== null &&
        String(senderId) !== user.id
      ) {
        return res.status(403).json({
          error: "Sender identity mismatch.",
        });
      }

      const conversation = db
        .get("conversations")
        .find((c) => String(c.id) === String(conversationId))
        .value();

      if (!conversation) {
        return res.status(404).json({ error: "Conversation not found." });
      }

      if (!isConversationMember(conversation, user.id)) {
        return res.status(403).json({
          error:
            "Access denied. You cannot send messages in a conversation you do not belong to.",
        });
      }

      if (typeof content !== "string" || content.trim().length === 0) {
        return res.status(400).json({
          error: "Message cannot be empty.",
        });
      }

      const trimmedContent = content.trim();
      if (trimmedContent.length > MAX_MESSAGE_LENGTH) {
        return res.status(400).json({
          error: `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`,
        });
      }

      const isClientSender = String(conversation.clientId) === user.id;
      const receiverId = isClientSender
        ? conversation.freelancerId
        : conversation.clientId;

      const senderName =
        user.name ||
        (isClientSender ? conversation.clientName : conversation.freelancerName);

      const now = new Date().toISOString();
      const newMessage = {
        id: nextNumericId(db.get("messages")),
        conversationId: conversation.id,
        projectId: conversation.projectId,
        senderId: isClientSender
          ? conversation.clientId
          : conversation.freelancerId,
        senderName,
        senderRole: isClientSender ? "client" : "freelancer",
        receiverId,
        content: trimmedContent,
        createdAt: now,
        read: false,
        readAt: null,
      };

      db.get("messages").push(newMessage).write();
      db.get("conversations")
        .find((c) => String(c.id) === String(conversation.id))
        .assign({
          lastMessage: trimmedContent,
          lastMessageAt: now,
        })
        .write();

      emitToParticipants(
        [conversation.clientId, conversation.freelancerId],
        "message_created",
        { message: newMessage }
      );

      return res.status(201).json(newMessage);
    }

    return res.status(405).json({ error: "Method not allowed." });
  }

  const singleMsgMatch = path.match(/^\/messages\/([^/]+)$/);
  if (singleMsgMatch) {
    const msgId = singleMsgMatch[1];
    const message = db
      .get("messages")
      .find((m) => String(m.id) === String(msgId))
      .value();

    if (!message) {
      return res.status(404).json({ error: "Message not found." });
    }

    const conversation = db
      .get("conversations")
      .find((c) => String(c.id) === String(message.conversationId))
      .value();

    if (!conversation || !isConversationMember(conversation, user.id)) {
      return res.status(403).json({
        error: "Access denied. You do not belong to this conversation.",
      });
    }

    if (req.method === "GET") {
      return res.status(200).json(message);
    }

    if (req.method === "PATCH") {
      if (String(message.receiverId) !== user.id) {
        return res.status(403).json({
          error: "Only the message recipient can update read status.",
        });
      }

      const read = Boolean(req.body?.read);
      const readAt = read ? new Date().toISOString() : null;

      db.get("messages")
        .find((m) => String(m.id) === String(msgId))
        .assign({ read, readAt })
        .write();

      const updated = db
        .get("messages")
        .find((m) => String(m.id) === String(msgId))
        .value();

      if (read) {
        emitToParticipants(
          [conversation.clientId, conversation.freelancerId],
          "messages_read",
          {
            conversationId: conversation.id,
            readerId: user.id,
            readAt,
          }
        );
      }

      return res.status(200).json(updated);
    }

    return res.status(405).json({ error: "Method not allowed." });
  }

  return res.status(404).json({ error: "Chat endpoint not found." });
};
