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

// CREATE AVATAR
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

// UNREAD COUNT EVENT
export function emitUnreadCount(count) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(UNREAD_EVENT_NAME, {
        detail: { count },
      }),
    );
  }
}

// AUTH HEADERS
function getAuthHeaders(currentUser) {
  if (!currentUser) return {};

  return {
    "Content-Type": "application/json",
    "x-user-id": String(currentUser.id),
    "x-user-role": String(currentUser.role || ""),
    "x-user-name": String(currentUser.name || ""),
  };
}

// ERROR HANDLING
async function parseErrorMessage(response, fallback) {
  try {
    const data = await response.json();

    if (data && typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
  } catch {}

  return fallback;
}

// USER ROLES
export function isClientUser(user) {
  return user?.role === "client";
}

export function isFreelancerUser(user) {
  return user?.role === "freelancer";
}

// FETCH CONVERSATIONS, PROJECTS, PROPOSALS AND USERS
export async function fetchConversationsAndEligible(currentUser) {
  const headers = getAuthHeaders(currentUser);

  const [convRes, projectsRes, proposalsRes, usersRes] = await Promise.all([
    fetch(`${API_BASE}/api/chat/conversations`, { headers }),
    fetch(`${API_BASE}/api/chat/projects`),
    fetch(`${API_BASE}/api/chat/proposals`),
    fetch(`${API_BASE}/api/chat/users`),
  ]);

  if (!convRes.ok) {
    throw new Error(
      await parseErrorMessage(convRes, "Unable to load conversations."),
    );
  }

  if (!projectsRes.ok || !proposalsRes.ok || !usersRes.ok) {
    throw new Error("Unable to load project, proposal and user data.");
  }

  const [conversations, projects, proposals, users] = await Promise.all([
    convRes.json(),
    projectsRes.json(),
    proposalsRes.json(),
    usersRes.json(),
  ]);

  const userMap = new Map(users.map((user) => [String(user.id), user]));

  const userId = String(currentUser.id);

  // ADD USER AVATARS AND CONVERSATION DETAILS
  const enrichedConversations = conversations.map((conv) => {
    const clientRecord = userMap.get(String(conv.clientId));
    const freelancerRecord = userMap.get(String(conv.freelancerId));

    return {
      ...conv,

      clientAvatar:
        clientRecord?.avatar ||
        buildAvatarDataUri(conv.clientName, conv.clientId),

      freelancerAvatar:
        freelancerRecord?.avatar ||
        buildAvatarDataUri(conv.freelancerName, conv.freelancerId),

      lastMessage: conv.lastMessage || "",
      unreadCount: Number(conv.unreadCount || 0),
    };
  });

  const existingKeys = new Set(
    enrichedConversations.map(
      (conv) => `${String(conv.projectId)}::${String(conv.freelancerId)}`,
    ),
  );

  const eligibleContacts = [];
  const seenEligible = new Set();

  // CLIENT: FREELANCERS WHO SUBMITTED PROPOSALS
  if (isClientUser(currentUser)) {
    const clientProjectMap = new Map(
      projects
        .filter((project) => String(project.clientId) === userId)
        .map((project) => [String(project.id), project]),
    );

    for (const proposal of proposals) {
      const project = clientProjectMap.get(String(proposal.projectId));

      if (!project) continue;

      const pairKey = `${String(project.id)}::${String(proposal.freelancerId)}`;

      if (existingKeys.has(pairKey) || seenEligible.has(pairKey)) {
        continue;
      }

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
  }

  // FREELANCER: PROJECTS WHERE THEY SUBMITTED PROPOSALS
  else if (isFreelancerUser(currentUser)) {
    const projectMap = new Map(
      projects.map((project) => [String(project.id), project]),
    );

    for (const proposal of proposals) {
      if (String(proposal.freelancerId) !== userId) {
        continue;
      }

      const project = projectMap.get(String(proposal.projectId));

      if (!project) continue;

      const pairKey = `${String(project.id)}::${userId}`;

      if (existingKeys.has(pairKey) || seenEligible.has(pairKey)) {
        continue;
      }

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

// CREATE OR GET CONVERSATION
export async function ensureConversation(
  currentUser,
  { projectId, freelancerId, proposal },
) {
  const headers = getAuthHeaders(currentUser);

  const response = await fetch(`${API_BASE}/api/chat/conversations`, {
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
      await parseErrorMessage(response, "Unable to open conversation."),
    );
  }

  return response.json();
}

// FETCH MESSAGES FOR A CONVERSATION
export async function fetchConversationMessages(currentUser, conversationId) {
  const headers = getAuthHeaders(currentUser);

  const response = await fetch(
    `${API_BASE}/api/chat/messages?conversationId=${encodeURIComponent(conversationId)}`,
    { headers },
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Unable to load messages."),
    );
  }

  const messages = await response.json();

  return [...messages].sort(
    (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0),
  );
}

// VALIDATE MESSAGE
export function validateMessageContent(content) {
  if (typeof content !== "string" || content.trim().length === 0) {
    return "Please enter a message before sending.";
  }

  if (content.trim().length > MAX_MESSAGE_LENGTH) {
    return `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`;
  }

  return "";
}

// SEND MESSAGE
export async function sendChatMessage(currentUser, conversation, content) {
  const validationError = validateMessageContent(content);

  if (validationError) {
    throw new Error(validationError);
  }

  const headers = getAuthHeaders(currentUser);

  const response = await fetch(`${API_BASE}/api/chat/messages`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      conversationId: conversation.id,
      content: content.trim(),
    }),
  });

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(response, "Could not send message."),
    );
  }

  return response.json();
}

// MARK CONVERSATION MESSAGES AS READ
export async function markConversationMessagesRead(
  currentUser,
  conversationId,
) {
  const headers = getAuthHeaders(currentUser);

  const response = await fetch(
    `${API_BASE}/api/chat/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: "POST",
      headers,
    },
  );

  if (!response.ok) {
    throw new Error(
      await parseErrorMessage(
        response,
        "Unable to update message read status.",
      ),
    );
  }

  return response.json();
}

// PRESENCE: DISABLED FOR NOW
// Basic chat works without online/offline status.
export async function sendPresenceHeartbeat() {
  return;
}

export async function notifyUserOffline() {
  return;
}

export async function fetchPresenceMap() {
  return {};
}

// REAL-TIME STREAM: DISABLED FOR NOW
// ChatBox polling will refresh messages and conversations.
export function subscribeChatStream() {
  return () => {};
}

// FETCH UNREAD COUNT
export async function fetchUnreadCount(currentUser) {
  if (!currentUser) return 0;

  try {
    const response = await fetch(`${API_BASE}/api/chat/conversations`, {
      headers: getAuthHeaders(currentUser),
    });

    if (!response.ok) return 0;

    const conversations = await response.json();

    if (!Array.isArray(conversations)) return 0;

    return conversations.reduce(
      (sum, conv) => sum + Number(conv.unreadCount || 0),
      0,
    );
  } catch {
    return 0;
  }
}
