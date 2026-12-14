export const API_BASE = "http://localhost:5000";
export const MAX_MESSAGE_LENGTH = 2000;
export const UNREAD_EVENT_NAME = "gigconnect-chat-unread";

const AVATAR_PALETTE = [
  "#16a34a",
  "#0ea5e9",
  "#6366f1",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#14b8a6",
];

export function buildAvatarDataUri(name, seed = "") {
  const parts = String(name || "U")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    parts.length === 0
      ? "U"
      : parts.length === 1
      ? parts[0].charAt(0).toUpperCase()
      : (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();

  const key = `${seed}-${name || ""}`;
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const bg = AVATAR_PALETTE[hash % AVATAR_PALETTE.length];

  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><rect width='80' height='80' rx='40' fill='${bg}'/><text x='40' y='48' text-anchor='middle' font-family='system-ui,-apple-system,sans-serif' font-size='28' font-weight='700' fill='%23ffffff'>${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function emitUnreadCount(count) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(UNREAD_EVENT_NAME, { detail: { count } })
    );
  }
}

function getAuthHeaders(currentUser) {
  if (!currentUser) {
    return {};
  }

  return {
    "Content-Type": "application/json",
    "x-user-id": String(currentUser.id),
    "x-user-role": String(currentUser.role || ""),
    "x-user-name": String(currentUser.name || ""),
  };
}

async function parseErrorMessage(response, fallback) {
  try {
    const data = await response.json();
    if (data && typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  } catch {
    // Ignore non-JSON error responses
  }
  return fallback;
}

export function isClientUser(user) {
  return user?.role === "client";
}

export function isFreelancerUser(user) {
  return user?.role === "freelancer";
}

export async function fetchConversationsAndEligible(currentUser) {
  const headers = getAuthHeaders(currentUser);

  const [convRes, projectsRes, proposalsRes, messagesRes, usersRes] =
    await Promise.all([
      fetch(`${API_BASE}/conversations`, { headers }),
      fetch(`${API_BASE}/projects`),
      fetch(`${API_BASE}/proposals`),
      fetch(`${API_BASE}/messages`, { headers }),
      fetch(`${API_BASE}/users`),
    ]);

  if (!convRes.ok) {
    throw new Error(
      await parseErrorMessage(convRes, "Unable to load conversations.")
    );
  }
  if (!projectsRes.ok || !proposalsRes.ok) {
    throw new Error("Unable to load project and proposal data.");
  }

  const [rawConversations, projects, proposals, rawMessages, users] =
    await Promise.all([
      convRes.json(),
      projectsRes.json(),
      proposalsRes.json(),
      messagesRes.ok ? messagesRes.json() : Promise.resolve([]),
      usersRes.ok ? usersRes.json() : Promise.resolve([]),
    ]);

  const userMap = new Map(users.map((u) => [String(u.id), u]));

  const userId = String(currentUser.id);

  // Defense-in-depth membership filter on client as well as backend
  const memberConversations = rawConversations.filter(
    (c) =>
      String(c.clientId) === userId || String(c.freelancerId) === userId
  );

  // Enrich with unread counts and latest message if running against plain json-server
  const enrichedConversations = memberConversations
    .map((conv) => {
      const convMessages = rawMessages
        .filter((m) => String(m.conversationId) === String(conv.id))
        .sort(
          (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
        );
      const latest = convMessages[convMessages.length - 1] || null;
      const computedUnread = convMessages.filter(
        (m) => String(m.receiverId) === userId && !m.read
      ).length;

      const clientRecord = userMap.get(String(conv.clientId));
      const freelancerRecord = userMap.get(String(conv.freelancerId));

      return {
        ...conv,
        clientAvatar:
          conv.clientAvatar ||
          clientRecord?.avatar ||
          buildAvatarDataUri(conv.clientName, conv.clientId),
        freelancerAvatar:
          conv.freelancerAvatar ||
          freelancerRecord?.avatar ||
          buildAvatarDataUri(conv.freelancerName, conv.freelancerId),
        lastMessage: latest ? latest.content : conv.lastMessage || "",
        lastMessageAt: latest
          ? latest.createdAt
          : conv.lastMessageAt || conv.createdAt,
        lastMessageSenderId:
          conv.lastMessageSenderId ?? (latest ? latest.senderId : null),
        unreadCount:
          typeof conv.unreadCount === "number"
            ? conv.unreadCount
            : computedUnread,
      };
    })
    .sort(
      (a, b) =>
        new Date(b.lastMessageAt || b.createdAt || 0) -
        new Date(a.lastMessageAt || a.createdAt || 0)
    );

  // Build eligible contacts from real projects + proposals
  const existingKeys = new Set(
    enrichedConversations.map(
      (c) => `${String(c.projectId)}::${String(c.freelancerId)}`
    )
  );

  const eligibleContacts = [];
  const seenEligible = new Set();

  if (isClientUser(currentUser)) {
    const clientProjectMap = new Map(
      projects
        .filter((p) => String(p.clientId) === userId)
        .map((p) => [String(p.id), p])
    );

    for (const proposal of proposals) {
      const project = clientProjectMap.get(String(proposal.projectId));
      if (!project) continue;

      const pairKey = `${String(project.id)}::${String(proposal.freelancerId)}`;
      if (existingKeys.has(pairKey) || seenEligible.has(pairKey)) continue;
      seenEligible.add(pairKey);

      const freelancerUser = userMap.get(String(proposal.freelancerId));
      const freelancerName = proposal.freelancerName || "Freelancer";

      eligibleContacts.push({
        key: pairKey,
        projectId: project.id,
        projectTitle: project.title,
        projectStatus: project.status || "open",
        proposalId: proposal.id,
        proposalStatus: proposal.status || "pending",
        clientId: project.clientId,
        clientName: project.clientName || currentUser.name,
        freelancerId: proposal.freelancerId,
        freelancerName,
        otherUserId: proposal.freelancerId,
        otherUserName: freelancerName,
        otherUserAvatar:
          freelancerUser?.avatar ||
          buildAvatarDataUri(freelancerName, proposal.freelancerId),
        otherUserRole: "Freelancer",
      });
    }
  } else if (isFreelancerUser(currentUser)) {
    const projectMap = new Map(projects.map((p) => [String(p.id), p]));

    for (const proposal of proposals) {
      if (String(proposal.freelancerId) !== userId) continue;

      const project = projectMap.get(String(proposal.projectId));
      if (!project) continue;

      const pairKey = `${String(project.id)}::${userId}`;
      if (existingKeys.has(pairKey) || seenEligible.has(pairKey)) continue;
      seenEligible.add(pairKey);

      const clientUser = userMap.get(String(project.clientId));
      const clientName = project.clientName || "Client";

      eligibleContacts.push({
        key: pairKey,
        projectId: project.id,
        projectTitle: project.title,
        projectStatus: project.status || "open",
        proposalId: proposal.id,
        proposalStatus: proposal.status || "pending",
        clientId: project.clientId,
        clientName,
        freelancerId: proposal.freelancerId,
        freelancerName: proposal.freelancerName || currentUser.name,
        otherUserId: project.clientId,
        otherUserName: clientName,
        otherUserAvatar:
          clientUser?.avatar ||
          buildAvatarDataUri(clientName, project.clientId),
        otherUserRole: "Client",
      });
    }
  }

  return {
    conversations: enrichedConversations,
    eligibleContacts,
    projects,
    proposals,
  };
}

export async function ensureConversation(
  currentUser,
  { projectId, freelancerId, proposal }
) {
  const headers = getAuthHeaders(currentUser);

  const response = await fetch(`${API_BASE}/conversations`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      projectId,
      freelancerId,
      proposalId: proposal?.id,
    }),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Unable to open conversation.")
    );
  }

  return response.json();
}

export async function fetchConversationMessages(currentUser, conversationId) {
  const headers = getAuthHeaders(currentUser);
  const response = await fetch(
    `${API_BASE}/messages?conversationId=${encodeURIComponent(conversationId)}`,
    { headers }
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Unable to load messages.")
    );
  }

  const messages = await response.json();
  return [...messages].sort(
    (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
  );
}

export function validateMessageContent(content) {
  if (typeof content !== "string" || content.trim().length === 0) {
    return "Please enter a message before sending.";
  }

  if (content.trim().length > MAX_MESSAGE_LENGTH) {
    return `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`;
  }

  return "";
}

export async function sendChatMessage(currentUser, conversation, content) {
  const validationError = validateMessageContent(content);
  if (validationError) {
    throw new Error(validationError);
  }

  const headers = getAuthHeaders(currentUser);
  const trimmed = content.trim();
  const isClientSender =
    String(conversation.clientId) === String(currentUser.id);
  const receiverId = isClientSender
    ? conversation.freelancerId
    : conversation.clientId;

  const response = await fetch(`${API_BASE}/messages`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      conversationId: conversation.id,
      projectId: conversation.projectId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      senderRole: isClientSender ? "client" : "freelancer",
      receiverId,
      content: trimmed,
      createdAt: new Date().toISOString(),
      read: false,
      readAt: null,
    }),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Could not send message.")
    );
  }

  return response.json();
}

export async function markConversationMessagesRead(
  currentUser,
  conversationId,
  unreadMessages = []
) {
  const headers = getAuthHeaders(currentUser);
  const response = await fetch(
    `${API_BASE}/chat/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: "POST",
      headers,
    }
  );

  if (response.ok) {
    return response.json();
  }

  // Graceful fallback if plain json-server without middleware is active
  if (response.status === 404 && unreadMessages.length > 0) {
    const now = new Date().toISOString();
    await Promise.all(
      unreadMessages.map((msg) =>
        fetch(`${API_BASE}/messages/${msg.id}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({ read: true, readAt: now }),
        })
      )
    );
    return { conversationId, updatedCount: unreadMessages.length };
  }

  return { conversationId, updatedCount: 0 };
}

export async function sendPresenceHeartbeat(currentUser) {
  if (!currentUser) return;
  try {
    await fetch(`${API_BASE}/chat/heartbeat`, {
      method: "POST",
      headers: getAuthHeaders(currentUser),
    });
  } catch {
    // Ignore presence failures silently
  }
}

export async function notifyUserOffline(currentUser) {
  if (!currentUser) return;
  try {
    await fetch(`${API_BASE}/chat/offline`, {
      method: "POST",
      headers: getAuthHeaders(currentUser),
      keepalive: true,
    });
  } catch {
    // Ignore offline notification errors
  }
}

export async function fetchUnreadCount(currentUser) {
  if (!currentUser) return 0;
  try {
    const response = await fetch(`${API_BASE}/conversations`, {
      headers: getAuthHeaders(currentUser),
    });
    if (!response.ok) return 0;
    const conversations = await response.json();
    if (!Array.isArray(conversations)) return 0;
    return conversations.reduce(
      (sum, c) => sum + Number(c.unreadCount || 0),
      0
    );
  } catch {
    return 0;
  }
}

export async function fetchPresenceMap(currentUser, userIds) {
  if (!currentUser || !userIds.length) return {};
  try {
    const response = await fetch(
      `${API_BASE}/chat/presence?ids=${encodeURIComponent(userIds.join(","))}`,
      { headers: getAuthHeaders(currentUser) }
    );
    if (!response.ok) return {};
    const data = await response.json();
    return data.presence || {};
  } catch {
    return {};
  }
}

export function subscribeChatStream(currentUser, handlers) {
  if (!currentUser || typeof EventSource === "undefined") {
    return () => {};
  }

  const url = `${API_BASE}/chat/stream?userId=${encodeURIComponent(
    currentUser.id
  )}&role=${encodeURIComponent(currentUser.role)}`;

  const source = new EventSource(url);

  const onMessageCreated = (event) => {
    try {
      const payload = JSON.parse(event.data);
      handlers.onMessageCreated?.(payload);
    } catch {
      // Ignore malformed event
    }
  };

  const onMessagesRead = (event) => {
    try {
      const payload = JSON.parse(event.data);
      handlers.onMessagesRead?.(payload);
    } catch {
      // Ignore malformed event
    }
  };

  const onConversationCreated = (event) => {
    try {
      const payload = JSON.parse(event.data);
      handlers.onConversationCreated?.(payload);
    } catch {
      // Ignore malformed event
    }
  };

  const onConnected = () => {
    handlers.onConnected?.();
  };

  source.addEventListener("connected", onConnected);
  source.addEventListener("message_created", onMessageCreated);
  source.addEventListener("messages_read", onMessagesRead);
  source.addEventListener("conversation_created", onConversationCreated);

  source.onerror = () => {
    handlers.onError?.();
  };

  return () => {
    source.removeEventListener("connected", onConnected);
    source.removeEventListener("message_created", onMessageCreated);
    source.removeEventListener("messages_read", onMessagesRead);
    source.removeEventListener("conversation_created", onConversationCreated);
    source.close();
  };
}
