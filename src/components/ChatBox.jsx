import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import {
  MAX_MESSAGE_LENGTH,
  buildAvatarDataUri,
  emitUnreadCount,
  ensureConversation,
  fetchConversationMessages,
  fetchConversationsAndEligible,
  fetchPresenceMap,
  isClientUser,
  markConversationMessagesRead,
  sendChatMessage,
  sendPresenceHeartbeat,
  subscribeChatStream,
  validateMessageContent,
} from "../utils/chatApi";
import "./ChatBox.css";

function getInitials(name) {
  const parts = String(name || "U")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[1].charAt(0)).toUpperCase();
}

function formatMessageTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatShortListTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

function getDateSeparatorLabel(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";

  return date.toLocaleDateString([], {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ChatAvatar({ name, avatar, userId, online }) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedSrc = !imgFailed
    ? avatar || buildAvatarDataUri(name, userId)
    : "";

  return (
    <div className="chat-avatar">
      {resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={name || "User avatar"}
          className="chat-avatar-img"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span>{getInitials(name)}</span>
      )}
      <span
        className={`chat-online-dot ${online ? "online" : ""}`}
        title={online ? "Online" : "Offline"}
      />
    </div>
  );
}

function ChatBox({
  initialProjectId = null,
  initialFreelancerId = null,
  embedded = false,
  onUnreadChange,
}) {
  const { currentUser } = useAuth();
  const isClient = isClientUser(currentUser);
  const currentUserId = currentUser?.id ?? null;

  const [conversations, setConversations] = useState([]);
  const [eligibleContacts, setEligibleContacts] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [presenceMap, setPresenceMap] = useState({});
  const [searchQuery, setSearchQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [composerError, setComposerError] = useState("");

  const messagesAreaRef = useRef(null);
  const autoOpenedRef = useRef("");
  const activeConversationIdRef = useRef(null);
  const lastScrollTriggerRef = useRef("");

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  const totalUnread = useMemo(
    () =>
      conversations.reduce(
        (sum, conv) => sum + Number(conv.unreadCount || 0),
        0
      ),
    [conversations]
  );

  useEffect(() => {
    onUnreadChange?.(totalUnread);
    emitUnreadCount(totalUnread);
  }, [totalUnread, onUnreadChange]);

  const activeConversation = useMemo(
    () =>
      conversations.find(
        (c) => String(c.id) === String(activeConversationId)
      ) || null,
    [conversations, activeConversationId]
  );

  const loadConversations = useCallback(
    async ({ silent = false } = {}) => {
      if (!currentUser) return;
      try {
        const data = await fetchConversationsAndEligible(currentUser);
        setConversations(data.conversations);
        setEligibleContacts(data.eligibleContacts);
        setProposals(data.proposals);

        const participantIds = [
          ...new Set(
            [
              ...data.conversations.map((c) =>
                String(c.clientId) === String(currentUser.id)
                  ? c.freelancerId
                  : c.clientId
              ),
              ...data.eligibleContacts.map((e) => e.otherUserId),
            ]
              .filter(Boolean)
              .map(String)
          ),
        ];

        if (participantIds.length > 0) {
          const presence = await fetchPresenceMap(currentUser, participantIds);
          if (Object.keys(presence).length > 0) {
            setPresenceMap(presence);
          }
        }
        if (!silent) setError("");
      } catch (err) {
        if (!silent) {
          setError(err.message || "Could not load conversations.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [currentUser]
  );

  const loadMessagesForConversation = useCallback(
    async (conversationId, { silent = false } = {}) => {
      if (!currentUser || !conversationId) return;
      try {
        const list = await fetchConversationMessages(currentUser, conversationId);
        if (String(activeConversationIdRef.current) !== String(conversationId)) {
          return;
        }
        setMessages((prev) => {
          if (
            prev.length === list.length &&
            prev.every(
              (m, idx) =>
                String(m.id) === String(list[idx].id) &&
                Boolean(m.read) === Boolean(list[idx].read)
            )
          ) {
            return prev;
          }
          return list;
        });

        const unreadIncoming = list.filter(
          (m) =>
            String(m.receiverId) === String(currentUser.id) && !m.read
        );

        if (unreadIncoming.length > 0) {
          await markConversationMessagesRead(
            currentUser,
            conversationId,
            unreadIncoming
          );
          setMessages((prev) =>
            prev.map((m) =>
              String(m.receiverId) === String(currentUser.id) && !m.read
                ? { ...m, read: true, readAt: new Date().toISOString() }
                : m
            )
          );
          setConversations((prev) =>
            prev.map((c) =>
              String(c.id) === String(conversationId)
                ? { ...c, unreadCount: 0 }
                : c
            )
          );
        }
      } catch (err) {
        if (!silent) {
          setError(err.message || "Could not load chat history.");
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [currentUser]
  );

  // Initial load & reset when authenticated user changes
  useEffect(() => {
    let cancelled = false;

    Promise.resolve().then(() => {
      if (cancelled) return;
      autoOpenedRef.current = "";
      setActiveConversationId(null);
      setMessages([]);
      setError("");
      setComposerError("");
      if (currentUserId) {
        setLoading(true);
        loadConversations();
      } else {
        setConversations([]);
        setEligibleContacts([]);
        setProposals([]);
        setLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentUserId, loadConversations]);

  // Auto-open a specific project conversation if linked from MyProjects / MyProposals / ProjectDetails
  useEffect(() => {
    if (!currentUser || loading || !initialProjectId) return;

    const targetFreelancerId = isClient
      ? initialFreelancerId
      : currentUser.id;
    if (!targetFreelancerId) return;

    const targetKey = `${String(initialProjectId)}::${String(targetFreelancerId)}`;
    if (autoOpenedRef.current === targetKey) return;

    const existing = conversations.find(
      (c) =>
        String(c.projectId) === String(initialProjectId) &&
        String(c.freelancerId) === String(targetFreelancerId)
    );

    if (existing) {
      autoOpenedRef.current = targetKey;
      Promise.resolve().then(() => {
        setLoadingMessages(true);
        setActiveConversationId(existing.id);
      });
      return;
    }

    const matchingProposal = proposals.find(
      (p) =>
        String(p.projectId) === String(initialProjectId) &&
        String(p.freelancerId) === String(targetFreelancerId)
    );

    if (!matchingProposal) return;

    autoOpenedRef.current = targetKey;
    ensureConversation(currentUser, {
      projectId: initialProjectId,
      freelancerId: targetFreelancerId,
      proposal: matchingProposal,
    })
      .then((conv) => {
        setConversations((prev) => {
          const exists = prev.some((c) => String(c.id) === String(conv.id));
          return exists ? prev : [conv, ...prev];
        });
        setEligibleContacts((prev) =>
          prev.filter(
            (item) =>
              `${String(item.projectId)}::${String(item.freelancerId)}` !==
              targetKey
          )
        );
        setLoadingMessages(true);
        setActiveConversationId(conv.id);
      })
      .catch((err) => {
        setError(err.message || "Unable to open this project conversation.");
      });
  }, [
    currentUser,
    loading,
    initialProjectId,
    initialFreelancerId,
    isClient,
    conversations,
    proposals,
  ]);

  // Load messages whenever active conversation changes
  useEffect(() => {
    if (!activeConversationId) return;

    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      loadMessagesForConversation(activeConversationId);
    });

    return () => {
      cancelled = true;
    };
  }, [activeConversationId, loadMessagesForConversation]);

  // Real-time SSE + heartbeat + polling fallback
  useEffect(() => {
    if (!currentUser) return undefined;

    sendPresenceHeartbeat(currentUser);

    const unsubscribe = subscribeChatStream(currentUser, {
      onMessageCreated: ({ message }) => {
        if (!message) return;

        const isActive =
          String(message.conversationId) ===
          String(activeConversationIdRef.current);

        if (isActive) {
          setMessages((prev) => {
            if (prev.some((m) => String(m.id) === String(message.id))) {
              return prev;
            }
            return [...prev, message];
          });

          if (String(message.receiverId) === String(currentUser.id)) {
            markConversationMessagesRead(
              currentUser,
              message.conversationId,
              [message]
            );
          }
        }

        loadConversations({ silent: true });
      },
      onMessagesRead: ({ conversationId, readAt }) => {
        if (
          String(conversationId) === String(activeConversationIdRef.current)
        ) {
          setMessages((prev) =>
            prev.map((m) =>
              String(m.senderId) === String(currentUser.id) && !m.read
                ? { ...m, read: true, readAt: readAt || m.readAt }
                : m
            )
          );
        }
        loadConversations({ silent: true });
      },
      onConversationCreated: () => {
        loadConversations({ silent: true });
      },
    });

    const heartbeatTimer = setInterval(() => {
      sendPresenceHeartbeat(currentUser);
      loadConversations({ silent: true });
      if (activeConversationIdRef.current) {
        loadMessagesForConversation(activeConversationIdRef.current, {
          silent: true,
        });
      }
    }, 4000);

    return () => {
      unsubscribe();
      clearInterval(heartbeatTimer);
    };
  }, [currentUser, loadConversations, loadMessagesForConversation]);

  // Scroll only inside the chat message container when opening a thread or receiving a new message
  useEffect(() => {
    const container = messagesAreaRef.current;
    if (!container || !activeConversationId) return;

    const lastMessageId = messages.length
      ? messages[messages.length - 1].id
      : "empty";
    const scrollKey = `${activeConversationId}:${messages.length}:${lastMessageId}`;

    if (lastScrollTriggerRef.current !== scrollKey) {
      lastScrollTriggerRef.current = scrollKey;
      container.scrollTop = container.scrollHeight;
    }
  }, [messages, activeConversationId]);

  const handleSelectConversation = (conversationId) => {
    if (String(conversationId) === String(activeConversationId)) return;
    setError("");
    setComposerError("");
    setMessages([]);
    setLoadingMessages(true);
    setActiveConversationId(conversationId);
  };

  const handleBackToThreads = () => {
    setActiveConversationId(null);
    setMessages([]);
    setLoadingMessages(false);
    setComposerError("");
  };

  const handleOpenEligibleContact = async (contact) => {
    try {
      setError("");
      setComposerError("");
      setLoadingMessages(true);
      const conv = await ensureConversation(currentUser, {
        projectId: contact.projectId,
        freelancerId: contact.freelancerId,
        proposal: { id: contact.proposalId },
      });
      await loadConversations({ silent: true });
      setActiveConversationId(conv.id);
    } catch (err) {
      setLoadingMessages(false);
      setError(err.message || "Could not start conversation.");
    }
  };

  const handleDraftChange = (e) => {
    const nextValue = e.target.value;
    setDraft(nextValue);
    if (nextValue.trim().length > MAX_MESSAGE_LENGTH) {
      setComposerError(
        `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters.`
      );
    } else if (composerError) {
      setComposerError("");
    }
  };

  const handleSendMessage = async (e) => {
    if (e) e.preventDefault();
    if (!activeConversation || sending) return;

    const validationError = validateMessageContent(draft);
    if (validationError) {
      setComposerError(validationError);
      return;
    }

    try {
      setSending(true);
      setComposerError("");
      const created = await sendChatMessage(
        currentUser,
        activeConversation,
        draft
      );

      setDraft("");
      setMessages((prev) => {
        if (prev.some((m) => String(m.id) === String(created.id))) {
          return prev;
        }
        return [...prev, created];
      });
      await loadConversations({ silent: true });
    } catch (err) {
      setComposerError(err.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredConversations = conversations.filter((conv) => {
    if (!normalizedQuery) return true;
    const otherName = isClient ? conv.freelancerName : conv.clientName;
    return (
      String(otherName || "")
        .toLowerCase()
        .includes(normalizedQuery) ||
      String(conv.projectTitle || "")
        .toLowerCase()
        .includes(normalizedQuery) ||
      String(conv.lastMessage || "")
        .toLowerCase()
        .includes(normalizedQuery)
    );
  });

  const filteredEligible = eligibleContacts.filter((contact) => {
    if (!normalizedQuery) return true;
    return (
      String(contact.otherUserName || "")
        .toLowerCase()
        .includes(normalizedQuery) ||
      String(contact.projectTitle || "")
        .toLowerCase()
        .includes(normalizedQuery)
    );
  });

  const getOtherParticipant = (conv) => {
    if (!conv) {
      return { id: "", name: "", avatar: "", role: "", online: false };
    }
    const amClient = String(conv.clientId) === String(currentUser?.id);
    const otherId = amClient ? conv.freelancerId : conv.clientId;
    const otherName = amClient ? conv.freelancerName : conv.clientName;
    const otherAvatar = amClient ? conv.freelancerAvatar : conv.clientAvatar;
    const otherRole = amClient ? "Freelancer" : "Client";
    const key = String(otherId);
    const online =
      key in presenceMap
        ? Boolean(presenceMap[key])
        : Boolean(conv.otherUserOnline);
    return {
      id: otherId,
      name: otherName,
      avatar: otherAvatar,
      role: otherRole,
      online,
    };
  };

  const getProjectDestination = (projectId) =>
    isClient ? `/my-projects#project-${projectId}` : `/projects/${projectId}`;

  const activeOther = getOtherParticipant(activeConversation);

  return (
    <div
      className={`chatbox-shell ${embedded ? "embedded" : ""} ${
        activeConversation ? "has-active" : ""
      }`}
    >
      {/* Left Sidebar: Active Conversations & Eligible Project Contacts */}
      <aside className="chat-sidebar" aria-label="Conversations">
        <div className="chat-sidebar-header">
          <div className="chat-sidebar-title-row">
            <h3>Conversations</h3>
            {totalUnread > 0 && (
              <span className="chat-unread-pill" title="Unread messages">
                {totalUnread}
              </span>
            )}
          </div>

          <input
            type="search"
            className="chat-search-input"
            placeholder="Search by user or project..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search conversations"
          />
        </div>

        <div className="chat-sidebar-list">
          {loading ? (
            <p className="chat-section-heading">Loading chats...</p>
          ) : (
            <>
              {filteredConversations.length > 0 && (
                <>
                  <div className="chat-section-heading">Active Chats</div>
                  {filteredConversations.map((conv) => {
                    const other = getOtherParticipant(conv);
                    const isSelected =
                      String(conv.id) === String(activeConversationId);
                    const sentLast =
                      conv.lastMessageSenderId &&
                      String(conv.lastMessageSenderId) ===
                        String(currentUser?.id);
                    const previewText = conv.lastMessage
                      ? `${sentLast ? "You: " : ""}${conv.lastMessage}`
                      : "Start discussing project details";

                    return (
                      <button
                        type="button"
                        key={conv.id}
                        className={`chat-thread-item ${
                          isSelected ? "active" : ""
                        } ${conv.unreadCount > 0 ? "has-unread" : ""}`}
                        onClick={() => handleSelectConversation(conv.id)}
                      >
                        <ChatAvatar
                          name={other.name}
                          avatar={other.avatar}
                          userId={other.id}
                          online={other.online}
                        />

                        <div className="chat-thread-meta">
                          <div className="chat-thread-top">
                            <span className="chat-thread-name">
                              {other.name}
                            </span>
                            <span className="chat-thread-time">
                              {formatShortListTime(conv.lastMessageAt)}
                            </span>
                          </div>

                          <div className="chat-thread-project">
                            {conv.projectTitle}
                          </div>

                          <div className="chat-thread-bottom">
                            <span className="chat-thread-preview">
                              {previewText}
                            </span>
                            {conv.unreadCount > 0 && (
                              <span className="chat-unread-pill">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </>
              )}

              {filteredEligible.length > 0 && (
                <>
                  <div className="chat-section-heading">
                    {isClient
                      ? "Freelancers With Proposals"
                      : "Applied Projects"}
                  </div>
                  {filteredEligible.map((contact) => {
                    const isOnline = Boolean(
                      presenceMap[String(contact.otherUserId)]
                    );

                    return (
                      <button
                        type="button"
                        key={contact.key}
                        className="chat-thread-item"
                        onClick={() => handleOpenEligibleContact(contact)}
                      >
                        <ChatAvatar
                          name={contact.otherUserName}
                          avatar={contact.otherUserAvatar}
                          userId={contact.otherUserId}
                          online={isOnline}
                        />

                        <div className="chat-thread-meta">
                          <div className="chat-thread-top">
                            <span className="chat-thread-name">
                              {contact.otherUserName}
                            </span>
                            <span className="chat-thread-time">New</span>
                          </div>
                          <div className="chat-thread-project">
                            {contact.projectTitle}
                          </div>
                          <div className="chat-thread-bottom">
                            <span className="chat-thread-preview">
                              Click to message about this project
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </>
              )}

              {filteredConversations.length === 0 &&
                filteredEligible.length === 0 && (
                  <div className="chat-empty-state" style={{ padding: "24px" }}>
                    <p>
                      {isClient
                        ? "No conversations yet. Once freelancers submit proposals to your projects, you can message them here."
                        : "No conversations yet. Submit a proposal on an open project to message its client."}
                    </p>
                  </div>
                )}
            </>
          )}
        </div>
      </aside>

      {/* Right Pane: Active Conversation */}
      <section className="chat-main" aria-label="Active chat">
        {error && (
          <div className="chat-inline-error" style={{ margin: "12px 16px 0" }}>
            ⚠️ {error}
          </div>
        )}

        {!activeConversation ? (
          <div className="chat-empty-state">
            <div style={{ fontSize: "38px" }}>💬</div>
            <h3>Select a Project Conversation</h3>
            <p>
              Choose an existing conversation or click a proposal contact on the
              left to discuss project requirements, timelines, and budgets.
            </p>
          </div>
        ) : (
          <>
            <header className="chat-main-header">
              <div className="chat-header-user">
                <button
                  type="button"
                  className="chat-back-btn"
                  onClick={handleBackToThreads}
                >
                  ← Chats
                </button>

                <ChatAvatar
                  name={activeOther.name}
                  avatar={activeOther.avatar}
                  userId={activeOther.id}
                  online={activeOther.online}
                />

                <div className="chat-header-details">
                  <div className="chat-header-name-row">
                    <span className="chat-header-name">
                      {activeOther.name}
                    </span>
                    <span className="chat-role-badge">
                      {activeOther.role}
                    </span>
                    <span
                      className={`chat-presence-label ${
                        activeOther.online ? "online" : ""
                      }`}
                    >
                      {activeOther.online ? "● Online" : "Offline"}
                    </span>
                  </div>
                  <div
                    className="chat-header-project"
                    title={activeConversation.projectTitle}
                  >
                    Project: {activeConversation.projectTitle}
                  </div>
                </div>
              </div>

              <Link
                to={getProjectDestination(activeConversation.projectId)}
                className="chat-project-link"
                title={`View project: ${activeConversation.projectTitle}`}
              >
                📁 <span>View Project</span> →
              </Link>
            </header>

            <div className="chat-messages-area" ref={messagesAreaRef}>
              {loadingMessages ? (
                <div className="chat-empty-state">
                  <p>Loading messages...</p>
                </div>
              ) : messages.length === 0 ? (
                <div className="chat-empty-state">
                  <p>
                    No messages yet for{" "}
                    <strong>{activeConversation.projectTitle}</strong>. Say
                    hello to get started!
                  </p>
                </div>
              ) : (
                messages.map((msg, index) => {
                  const isMine =
                    String(msg.senderId) === String(currentUser?.id);
                  const currentDateLabel = getDateSeparatorLabel(msg.createdAt);
                  const prevDateLabel =
                    index > 0
                      ? getDateSeparatorLabel(messages[index - 1].createdAt)
                      : "";
                  const showDateSeparator =
                    currentDateLabel && currentDateLabel !== prevDateLabel;

                  return (
                    <Fragment key={msg.id}>
                      {showDateSeparator && (
                        <div className="chat-date-separator">
                          <span>{currentDateLabel}</span>
                        </div>
                      )}

                      <div
                        className={`chat-bubble-row ${
                          isMine ? "sent" : "received"
                        }`}
                      >
                        <div className="chat-bubble">{msg.content}</div>
                        <div className="chat-bubble-meta">
                          <span>{formatMessageTime(msg.createdAt)}</span>
                          {isMine && (
                            <span
                              className={`chat-read-status ${
                                msg.read ? "read" : ""
                              }`}
                              title={
                                msg.read && msg.readAt
                                  ? `Read at ${formatMessageTime(msg.readAt)}`
                                  : "Delivered"
                              }
                            >
                              {msg.read ? "✓✓ Read" : "✓ Sent"}
                            </span>
                          )}
                        </div>
                      </div>
                    </Fragment>
                  );
                })
              )}
            </div>

            <div className="chat-composer-wrapper">
              {composerError && (
                <div className="chat-inline-error" role="alert">
                  ⚠️ {composerError}
                </div>
              )}

              <form className="chat-composer" onSubmit={handleSendMessage}>
                <textarea
                  rows={1}
                  placeholder={`Message ${activeOther.name} about ${activeConversation.projectTitle}... (Enter to send)`}
                  value={draft}
                  onChange={handleDraftChange}
                  onKeyDown={handleKeyDown}
                  aria-label="Message input"
                />
                <button
                  type="submit"
                  className="chat-send-btn"
                  disabled={
                    sending ||
                    !draft.trim() ||
                    draft.trim().length > MAX_MESSAGE_LENGTH
                  }
                >
                  {sending ? "Sending..." : "Send"}
                </button>
              </form>

              <div className="chat-composer-footer">
                <span>Press Enter to send • Shift+Enter for new line</span>
                <span
                  className={`chat-char-count ${
                    draft.trim().length > MAX_MESSAGE_LENGTH ? "over" : ""
                  }`}
                >
                  {draft.trim().length}/{MAX_MESSAGE_LENGTH}
                </span>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

export default ChatBox;
