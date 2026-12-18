require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();

app.use(cors());
app.use(express.json());

// ==========================================
// HOME
// ==========================================

app.get("/", (req, res) => {
  res.send("GigConnect Backend is Running!");
});

// ==========================================
// DATABASE HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
  db.query("SELECT DATABASE() AS database_name", (err, result) => {
    if (err) {
      console.log("MYSQL ERROR:", err.message);

      return res.status(500).json({
        success: false,
        message: err.message,
      });
    }

    res.json({
      success: true,
      message: "Database connected successfully!",
      database: result[0].database_name,
    });
  });
});

// ==========================================
// GET ALL ACTIVE GIGS
// ==========================================

app.get("/api/gigs", (req, res) => {
  db.query("SELECT * FROM view_active_gigs", (err, result) => {
    if (err) {
      console.log("GIGS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// GET ALL OPEN PROJECTS
// ==========================================

app.get("/api/projects", (req, res) => {
  const sql = `
    SELECT
      p.project_id,
      p.title AS project_title,
      p.description,
      p.requirements,
      p.status,
      p.budget_min,
      p.budget_max,
      p.deadline,
      v.client_name,
      v.category_name,
      GROUP_CONCAT(DISTINCT s.skill_name) AS skills
    FROM projects p
    JOIN view_open_projects v
      ON v.project_id = p.project_id
    LEFT JOIN project_skills ps
      ON ps.project_id = p.project_id
    LEFT JOIN skills s
      ON s.skill_id = ps.skill_id
    GROUP BY p.project_id
  `;

  db.query(sql, (err, result) => {
    if (err) {
      console.log("PROJECTS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    const projects = result.map((project) => ({
      ...project,
      skills: project.skills ? project.skills.split(",") : [],
    }));

    res.json(projects);
  });
});

// ==========================================
// GET FREELANCER PROPOSALS
// ==========================================

app.get("/api/proposals", (req, res) => {
  const freelancerId = req.query.freelancerId;

  if (!freelancerId) {
    return res.status(400).json({
      error: "Freelancer ID is required",
    });
  }

  const sql = `
    SELECT
      p.proposal_id AS id,
      p.project_id AS projectId,
      p.freelancer_id AS freelancerId,
      p.proposed_price AS proposedPrice,
      p.delivery_days AS deliveryDays,
      p.cover_letter AS coverLetter,
      p.status,
      p.created_at AS createdAt,
      pr.title AS projectTitle,
      pr.description AS projectDescription,
      pr.status AS projectStatus,
      c.name AS clientName
    FROM proposals p
    JOIN projects pr
      ON p.project_id = pr.project_id
    JOIN users c
      ON pr.client_id = c.user_id
    WHERE p.freelancer_id = ?
    ORDER BY p.created_at DESC
  `;

  db.query(sql, [freelancerId], (err, result) => {
    if (err) {
      console.log("PROPOSALS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// GET FREELANCER ASSIGNMENTS
// ==========================================

app.get("/api/assignments", (req, res) => {
  const freelancerId = req.query.freelancerId;

  if (!freelancerId) {
    return res.status(400).json({
      error: "Freelancer ID is required",
    });
  }

  const sql = `
    SELECT
      a.assignment_id AS id,
      a.project_id AS projectId,
      a.proposal_id AS proposalId,
      a.status,
      a.created_at AS createdAt
    FROM assignments a
    JOIN proposals p
      ON a.proposal_id = p.proposal_id
    WHERE p.freelancer_id = ?
  `;

  db.query(sql, [freelancerId], (err, result) => {
    if (err) {
      console.log("ASSIGNMENTS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// CHAT: GET ALL USERS
// ==========================================

app.get("/api/chat/users", (req, res) => {
  const sql = `
    SELECT
      user_id AS id,
      name,
      avatar,
      role
    FROM users
  `;

  db.query(sql, (err, result) => {
    if (err) {
      console.log("CHAT USERS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// CHAT: GET ALL PROJECTS
// ==========================================

app.get("/api/chat/projects", (req, res) => {
  const sql = `
    SELECT
      p.project_id AS id,
      p.title,
      p.client_id AS clientId,
      u.name AS clientName,
      p.status
    FROM projects p
    JOIN users u
      ON p.client_id = u.user_id
  `;

  db.query(sql, (err, result) => {
    if (err) {
      console.log("CHAT PROJECTS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// CHAT: GET ALL PROPOSALS
// ==========================================

app.get("/api/chat/proposals", (req, res) => {
  const sql = `
    SELECT
      p.proposal_id AS id,
      p.project_id AS projectId,
      p.freelancer_id AS freelancerId,
      u.name AS freelancerName,
      p.proposed_price AS proposedPrice,
      p.delivery_days AS deliveryDays,
      p.cover_letter AS coverLetter,
      p.status,
      p.created_at AS createdAt
    FROM proposals p
    JOIN users u
      ON p.freelancer_id = u.user_id
  `;

  db.query(sql, (err, result) => {
    if (err) {
      console.log("CHAT PROPOSALS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// CHAT: GET USER CONVERSATIONS
// ==========================================

app.get("/api/chat/conversations", (req, res) => {
  const userId = req.headers["x-user-id"];

  if (!userId) {
    return res.status(401).json({
      error: "User ID is required",
    });
  }

  const sql = `
    SELECT
      c.conversation_id AS id,
      c.project_id AS projectId,
      c.proposal_id AS proposalId,
      c.client_id AS clientId,
      c.freelancer_id AS freelancerId,
      p.title AS projectTitle,
      client.name AS clientName,
      freelancer.name AS freelancerName,

      (
        SELECT COUNT(*)
        FROM messages unread
        WHERE unread.conversation_id = c.conversation_id
          AND unread.receiver_id = ?
          AND unread.is_read = 0
      ) AS unreadCount,

      (
        SELECT m.content
        FROM messages m
        WHERE m.conversation_id = c.conversation_id
        ORDER BY m.created_at DESC, m.message_id DESC
        LIMIT 1
      ) AS lastMessage,

      (
        SELECT m.created_at
        FROM messages m
        WHERE m.conversation_id = c.conversation_id
        ORDER BY m.created_at DESC, m.message_id DESC
        LIMIT 1
      ) AS lastMessageAt,

      (
        SELECT m.sender_id
        FROM messages m
        WHERE m.conversation_id = c.conversation_id
        ORDER BY m.created_at DESC, m.message_id DESC
        LIMIT 1
      ) AS lastMessageSenderId

    FROM conversations c
    JOIN projects p
      ON c.project_id = p.project_id
    JOIN users client
      ON c.client_id = client.user_id
    JOIN users freelancer
      ON c.freelancer_id = freelancer.user_id

    WHERE c.client_id = ?
       OR c.freelancer_id = ?

    ORDER BY COALESCE(lastMessageAt, c.created_at) DESC
  `;

  db.query(sql, [userId, userId, userId], (err, result) => {
    if (err) {
      console.log("CHAT CONVERSATIONS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// CHAT: CREATE OR GET CONVERSATION
// ==========================================

app.post("/api/chat/conversations", (req, res) => {
  const userId = req.headers["x-user-id"];
  const { projectId, freelancerId, proposalId } = req.body;

  if (!userId) {
    return res.status(401).json({
      error: "User ID is required",
    });
  }

  if (!projectId || !freelancerId || !proposalId) {
    return res.status(400).json({
      error: "Project, freelancer and proposal IDs are required",
    });
  }

  const detailsSql = `
    SELECT
      p.project_id AS projectId,
      p.title AS projectTitle,
      p.status AS projectStatus,
      p.client_id AS clientId,
      client.name AS clientName,
      proposal.proposal_id AS proposalId,
      proposal.freelancer_id AS freelancerId,
      freelancer.name AS freelancerName
    FROM projects p
    JOIN users client
      ON p.client_id = client.user_id
    JOIN proposals proposal
      ON proposal.project_id = p.project_id
    JOIN users freelancer
      ON proposal.freelancer_id = freelancer.user_id
    WHERE p.project_id = ?
      AND proposal.proposal_id = ?
      AND proposal.freelancer_id = ?
  `;

  db.query(
    detailsSql,
    [projectId, proposalId, freelancerId],
    (err, detailsResult) => {
      if (err) {
        console.log("CHAT CONVERSATION VALIDATION ERROR:", err.message);
        return res.status(500).json({ error: err.message });
      }

      if (detailsResult.length === 0) {
        return res.status(404).json({
          error: "Valid project or proposal not found",
        });
      }

      const details = detailsResult[0];

      if (
        String(userId) !== String(details.clientId) &&
        String(userId) !== String(details.freelancerId)
      ) {
        return res.status(403).json({
          error: "You are not allowed to create this conversation",
        });
      }

      const findSql = `
        SELECT conversation_id AS id
        FROM conversations
        WHERE project_id = ?
          AND freelancer_id = ?
        LIMIT 1
      `;

      db.query(findSql, [projectId, freelancerId], (findErr, existing) => {
        if (findErr) {
          console.log("CHAT FIND CONVERSATION ERROR:", findErr.message);
          return res.status(500).json({ error: findErr.message });
        }

        if (existing.length > 0) {
          return res.json({
            ...existing[0],
            ...details,
          });
        }

        const insertSql = `
            INSERT INTO conversations
              (project_id, proposal_id, client_id, freelancer_id)
            VALUES (?, ?, ?, ?)
          `;

        db.query(
          insertSql,
          [projectId, proposalId, details.clientId, freelancerId],
          (insertErr, insertResult) => {
            if (insertErr) {
              console.log("CHAT CREATE CONVERSATION ERROR:", insertErr.message);
              return res.status(500).json({ error: insertErr.message });
            }

            res.status(201).json({
              id: insertResult.insertId,
              ...details,
            });
          },
        );
      });
    },
  );
});

// ==========================================
// CHAT: GET MESSAGES
// ==========================================

app.get("/api/chat/messages", (req, res) => {
  const userId = req.headers["x-user-id"];
  const conversationId = req.query.conversationId;

  if (!userId) {
    return res.status(401).json({
      error: "User ID is required",
    });
  }

  if (!conversationId) {
    return res.status(400).json({
      error: "Conversation ID is required",
    });
  }

  const sql = `
    SELECT
      m.message_id AS id,
      m.conversation_id AS conversationId,
      m.sender_id AS senderId,
      m.receiver_id AS receiverId,
      m.content,
      m.is_read AS \`read\`,
      m.created_at AS createdAt,
      m.read_at AS readAt
    FROM messages m
    JOIN conversations c
      ON m.conversation_id = c.conversation_id
    WHERE m.conversation_id = ?
      AND (
        c.client_id = ?
        OR c.freelancer_id = ?
      )
    ORDER BY m.created_at ASC, m.message_id ASC
  `;

  db.query(sql, [conversationId, userId, userId], (err, result) => {
    if (err) {
      console.log("CHAT MESSAGES ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// ==========================================
// CHAT: SEND MESSAGE
// ==========================================

app.post("/api/chat/messages", (req, res) => {
  const userId = req.headers["x-user-id"];
  const { conversationId, content } = req.body;

  if (!userId) {
    return res.status(401).json({
      error: "User ID is required",
    });
  }

  if (!conversationId || !content || !content.trim()) {
    return res.status(400).json({
      error: "Conversation ID and message content are required",
    });
  }

  if (content.trim().length > 2000) {
    return res.status(400).json({
      error: "Message cannot exceed 2000 characters",
    });
  }

  const conversationSql = `
    SELECT client_id, freelancer_id
    FROM conversations
    WHERE conversation_id = ?
      AND (client_id = ? OR freelancer_id = ?)
  `;

  db.query(conversationSql, [conversationId, userId, userId], (err, result) => {
    if (err) {
      console.log("CHAT SEND VALIDATION ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    if (result.length === 0) {
      return res.status(403).json({
        error: "Conversation not found or access denied",
      });
    }

    const conversation = result[0];

    const receiverId =
      String(conversation.client_id) === String(userId)
        ? conversation.freelancer_id
        : conversation.client_id;

    const insertSql = `
        INSERT INTO messages
          (conversation_id, sender_id, receiver_id, content, is_read)
        VALUES (?, ?, ?, ?, 0)
      `;

    db.query(
      insertSql,
      [conversationId, userId, receiverId, content.trim()],
      (insertErr, insertResult) => {
        if (insertErr) {
          console.log("CHAT SEND MESSAGE ERROR:", insertErr.message);
          return res.status(500).json({ error: insertErr.message });
        }

        const messageSql = `
            SELECT
              message_id AS id,
              conversation_id AS conversationId,
              sender_id AS senderId,
              receiver_id AS receiverId,
              content,
              is_read AS \`read\`,
              created_at AS createdAt,
              read_at AS readAt
            FROM messages
            WHERE message_id = ?
          `;

        db.query(
          messageSql,
          [insertResult.insertId],
          (messageErr, messageResult) => {
            if (messageErr) {
              console.log("CHAT MESSAGE FETCH ERROR:", messageErr.message);
              return res.status(500).json({ error: messageErr.message });
            }

            res.status(201).json(messageResult[0]);
          },
        );
      },
    );
  });
});

// ==========================================
// CHAT: MARK MESSAGES AS READ
// ==========================================

app.post("/api/chat/conversations/:id/read", (req, res) => {
  const userId = req.headers["x-user-id"];
  const conversationId = req.params.id;

  if (!userId) {
    return res.status(401).json({
      error: "User ID is required",
    });
  }

  const sql = `
    UPDATE messages m
    JOIN conversations c
      ON m.conversation_id = c.conversation_id
    SET
      m.is_read = 1,
      m.read_at = CURRENT_TIMESTAMP
    WHERE m.conversation_id = ?
      AND m.receiver_id = ?
      AND (c.client_id = ? OR c.freelancer_id = ?)
      AND m.is_read = 0
  `;

  db.query(sql, [conversationId, userId, userId, userId], (err, result) => {
    if (err) {
      console.log("CHAT READ STATUS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json({
      success: true,
      message: "Messages marked as read",
      affectedRows: result.affectedRows,
    });
  });
});

// ==========================================
// MY PROJECTS: VERIFY CLIENT
// ==========================================

function requireClient(req, res, next) {
  const userId = req.headers["x-user-id"];

  if (!userId) {
    return res.status(401).json({ error: "User ID is required." });
  }

  db.query(
    "SELECT user_id FROM users WHERE user_id = ? AND role = 'client'",
    [userId],
    (err, rows) => {
      if (err) {
        console.log("CLIENT AUTH ERROR:", err.message);
        return res.status(500).json({ error: err.message });
      }

      if (rows.length === 0) {
        return res.status(403).json({
          error: "Only a client can manage projects.",
        });
      }

      req.clientId = rows[0].user_id;
      next();
    },
  );
}

// ==========================================
// MY PROJECTS: GET CLIENT PROJECTS
// ==========================================

app.get("/api/client/projects", requireClient, (req, res) => {
  const sql = `
    SELECT
      p.project_id AS id,
      p.title,
      p.description,
      cat.name AS category,
      p.budget_min AS budgetMin,
      p.budget_max AS budgetMax,
      DATE_FORMAT(p.deadline, '%Y-%m-%d') AS deadline,
      p.status,
      GROUP_CONCAT(
        DISTINCT s.skill_name
        ORDER BY s.skill_name
        SEPARATOR ','
      ) AS skillNames
    FROM projects p
    JOIN categories cat
      ON p.category_id = cat.category_id
    LEFT JOIN project_skills ps
      ON p.project_id = ps.project_id
    LEFT JOIN skills s
      ON ps.skill_id = s.skill_id
    WHERE p.client_id = ?
    GROUP BY p.project_id
    ORDER BY p.created_at DESC
  `;

  db.query(sql, [req.clientId], (err, rows) => {
    if (err) {
      console.log("MY PROJECTS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(
      rows.map((project) => ({
        ...project,
        skills: project.skillNames ? project.skillNames.split(",") : [],
      })),
    );
  });
});

// ==========================================
// MY PROJECTS: GET CLIENT PROPOSALS
// ==========================================

app.get("/api/client/proposals", requireClient, (req, res) => {
  const sql = `
    SELECT
      pr.proposal_id AS id,
      pr.project_id AS projectId,
      pr.freelancer_id AS freelancerId,
      u.name AS freelancerName,
      pr.proposed_price AS proposedPrice,
      pr.delivery_days AS deliveryDays,
      pr.cover_letter AS coverLetter,
      pr.status,
      pr.created_at AS createdAt
    FROM proposals pr
    JOIN projects p
      ON pr.project_id = p.project_id
    JOIN users u
      ON pr.freelancer_id = u.user_id
    WHERE p.client_id = ?
    ORDER BY pr.created_at DESC
  `;

  db.query(sql, [req.clientId], (err, rows) => {
    if (err) {
      console.log("MY PROJECT PROPOSALS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(rows);
  });
});

// ==========================================
// MY PROJECTS: EDIT PROJECT
// ==========================================

app.patch("/api/client/projects/:id", requireClient, async (req, res) => {
  const projectId = req.params.id;
  const {
    title,
    description,
    category,
    budgetMin,
    budgetMax,
    deadline,
    skills,
  } = req.body;

  const minBudget = Number(budgetMin);
  const maxBudget = Number(budgetMax);

  if (
    !title?.trim() ||
    !description?.trim() ||
    !category?.trim() ||
    !deadline ||
    !Array.isArray(skills) ||
    skills.length === 0 ||
    !Number.isFinite(minBudget) ||
    !Number.isFinite(maxBudget) ||
    minBudget <= 0 ||
    maxBudget < minBudget
  ) {
    return res.status(400).json({
      error: "Please provide valid project details.",
    });
  }

  const cleanSkills = [
    ...new Set(skills.map((skill) => String(skill).trim()).filter(Boolean)),
  ];

  if (cleanSkills.length === 0) {
    return res.status(400).json({
      error: "At least one skill is required.",
    });
  }

  let connection;

  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [projectRows] = await connection.execute(
      `SELECT project_id, status
       FROM projects
       WHERE project_id = ? AND client_id = ?
       FOR UPDATE`,
      [projectId, req.clientId],
    );

    if (projectRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Project not found." });
    }

    if (projectRows[0].status !== "open") {
      await connection.rollback();
      return res.status(400).json({
        error: "Only open projects can be edited.",
      });
    }

    const [categoryRows] = await connection.execute(
      "SELECT category_id FROM categories WHERE name = ?",
      [category.trim()],
    );

    if (categoryRows.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        error: "Selected category does not exist.",
      });
    }

    await connection.execute(
      `UPDATE projects
       SET title = ?,
           description = ?,
           category_id = ?,
           budget_min = ?,
           budget_max = ?,
           deadline = ?
       WHERE project_id = ? AND client_id = ?`,
      [
        title.trim(),
        description.trim(),
        categoryRows[0].category_id,
        minBudget,
        maxBudget,
        deadline,
        projectId,
        req.clientId,
      ],
    );

    await connection.execute(
      "DELETE FROM project_skills WHERE project_id = ?",
      [projectId],
    );

    for (const skill of cleanSkills) {
      await connection.execute(
        `INSERT INTO skills (skill_name)
         VALUES (?)
         ON DUPLICATE KEY UPDATE skill_id = LAST_INSERT_ID(skill_id)`,
        [skill],
      );

      const [skillRows] = await connection.execute(
        "SELECT skill_id FROM skills WHERE skill_name = ?",
        [skill],
      );

      await connection.execute(
        `INSERT INTO project_skills (project_id, skill_id)
         VALUES (?, ?)`,
        [projectId, skillRows[0].skill_id],
      );
    }

    await connection.commit();

    res.json({
      success: true,
      message: "Project updated successfully.",
    });
  } catch (err) {
    if (connection) await connection.rollback();

    console.log("UPDATE PROJECT ERROR:", err.message);
    res.status(500).json({ error: err.message });
  } finally {
    if (connection) connection.release();
  }
});

// ==========================================
// MY PROJECTS: DELETE PROJECT
// ==========================================

app.delete("/api/client/projects/:id", requireClient, async (req, res) => {
  const projectId = req.params.id;
  let connection;

  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [projectRows] = await connection.execute(
      `SELECT project_id, status
       FROM projects
       WHERE project_id = ? AND client_id = ?
       FOR UPDATE`,
      [projectId, req.clientId],
    );

    if (projectRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Project not found." });
    }

    if (projectRows[0].status !== "open") {
      await connection.rollback();
      return res.status(400).json({
        error: "Assigned projects cannot be deleted.",
      });
    }

    // Remove conversations first; their messages are deleted by cascade.
    await connection.execute("DELETE FROM conversations WHERE project_id = ?", [
      projectId,
    ]);

    await connection.execute("DELETE FROM assignments WHERE project_id = ?", [
      projectId,
    ]);

    await connection.execute("DELETE FROM proposals WHERE project_id = ?", [
      projectId,
    ]);

    // project_skills are deleted automatically by ON DELETE CASCADE.
    await connection.execute(
      "DELETE FROM projects WHERE project_id = ? AND client_id = ?",
      [projectId, req.clientId],
    );

    await connection.commit();

    res.json({
      success: true,
      message: "Project and related proposals deleted successfully.",
    });
  } catch (err) {
    if (connection) await connection.rollback();

    console.log("DELETE PROJECT ERROR:", err.message);
    res.status(500).json({ error: err.message });
  } finally {
    if (connection) connection.release();
  }
});

// ==========================================
// MY PROJECTS: ACCEPT OR REJECT PROPOSAL
// ==========================================

app.patch("/api/client/proposals/:id", requireClient, async (req, res) => {
  const proposalId = req.params.id;
  const { status } = req.body;

  if (!["accepted", "rejected"].includes(status)) {
    return res.status(400).json({
      error: "Status must be accepted or rejected.",
    });
  }

  let connection;

  try {
    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [proposalRows] = await connection.execute(
      `SELECT
         pr.proposal_id,
         pr.project_id,
         pr.freelancer_id,
         pr.proposed_price,
         pr.delivery_days,
         pr.status AS proposalStatus,
         p.client_id,
         p.status AS projectStatus
       FROM proposals pr
       JOIN projects p
         ON pr.project_id = p.project_id
       WHERE pr.proposal_id = ?
         AND p.client_id = ?
       FOR UPDATE`,
      [proposalId, req.clientId],
    );

    if (proposalRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ error: "Proposal not found." });
    }

    const proposal = proposalRows[0];

    if (
      proposal.proposalStatus !== "pending" ||
      proposal.projectStatus !== "open"
    ) {
      await connection.rollback();
      return res.status(400).json({
        error: "This proposal can no longer be changed.",
      });
    }

    if (status === "rejected") {
      await connection.execute(
        `UPDATE proposals
         SET status = 'rejected'
         WHERE proposal_id = ? AND status = 'pending'`,
        [proposalId],
      );

      await connection.commit();

      return res.json({
        success: true,
        message: "Proposal rejected.",
      });
    }

    // Accept the selected proposal.
    await connection.execute(
      `UPDATE proposals
       SET status = 'accepted'
       WHERE proposal_id = ?`,
      [proposalId],
    );

    // Reject all other pending proposals for this project.
    await connection.execute(
      `UPDATE proposals
       SET status = 'rejected'
       WHERE project_id = ?
         AND proposal_id <> ?
         AND status = 'pending'`,
      [proposal.project_id, proposalId],
    );

    // Save the complete assignment record required by the schema.
    await connection.execute(
      `INSERT INTO assignments
         (project_id, proposal_id, client_id, freelancer_id,
          proposed_price, delivery_days, status)
       VALUES (?, ?, ?, ?, ?, ?, 'assigned')`,
      [
        proposal.project_id,
        proposal.proposal_id,
        proposal.client_id,
        proposal.freelancer_id,
        proposal.proposed_price,
        proposal.delivery_days,
      ],
    );

    await connection.execute(
      `UPDATE projects
       SET status = 'assigned',
           assigned_freelancer_id = ?,
           accepted_proposal_id = ?
       WHERE project_id = ?`,
      [proposal.freelancer_id, proposal.proposal_id, proposal.project_id],
    );

    await connection.commit();

    res.json({
      success: true,
      message: "Proposal accepted and project assigned successfully.",
    });
  } catch (err) {
    if (connection) await connection.rollback();

    console.log("PROPOSAL ACTION ERROR:", err.message);
    res.status(500).json({ error: err.message });
  } finally {
    if (connection) connection.release();
  }
});


app.post("/api/client/projects", requireClient, async (req, res) => {
  let connection;

  try {
    const clientId = Number(req.headers["x-user-id"]);
    const {
      title,
      description,
      category,
      skills,
      budgetMin,
      budgetMax,
      deadline,
    } = req.body;

    if (
      !title?.trim() ||
      !description?.trim() ||
      !category ||
      !Array.isArray(skills) ||
      skills.length === 0 ||
      !budgetMin ||
      !budgetMax ||
      !deadline
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required project details.",
      });
    }

    if (
      !Number.isFinite(Number(budgetMin)) ||
      !Number.isFinite(Number(budgetMax)) ||
      Number(budgetMin) <= 0 ||
      Number(budgetMax) < Number(budgetMin)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid project budget.",
      });
    }

    connection = await db.promise().getConnection();
    await connection.beginTransaction();

    const [categories] = await connection.query(
      "SELECT category_id FROM categories WHERE name = ? LIMIT 1",
      [category]
    );

    if (categories.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Selected category was not found in the database.",
      });
    }

    const categoryId = categories[0].category_id;

    const [projectResult] = await connection.query(
      `INSERT INTO projects
       (client_id, category_id, title, description, requirements,
        budget_min, budget_max, deadline, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
      [
        clientId,
        categoryId,
        title.trim(),
        description.trim(),
        description.trim(),
        Number(budgetMin),
        Number(budgetMax),
        deadline,
      ]
    );

    const projectId = projectResult.insertId;

    for (const skill of skills) {
      const skillName = skill.trim();

      if (!skillName) continue;

      const [existingSkills] = await connection.query(
        "SELECT skill_id FROM skills WHERE skill_name = ? LIMIT 1",
        [skillName]
      );

      let skillId;

      if (existingSkills.length > 0) {
        skillId = existingSkills[0].skill_id;
      } else {
        const [skillResult] = await connection.query(
          "INSERT INTO skills (skill_name) VALUES (?)",
          [skillName]
        );

        skillId = skillResult.insertId;
      }

      await connection.query(
        "INSERT INTO project_skills (project_id, skill_id) VALUES (?, ?)",
        [projectId, skillId]
      );
    }

    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Project posted successfully.",
      projectId,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Error posting project:", error);

    res.status(500).json({
      success: false,
      message: "Could not post project. Please try again.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// ==========================================
// FREELANCER: GET PROJECT DETAILS
// ==========================================

app.get("/api/projects/:id", (req, res) => {
  const projectId = req.params.id;

  const sql = `
    SELECT
      p.project_id AS id,
      p.title,
      p.description,
      p.requirements,
      p.status,
      p.budget_min AS budgetMin,
      p.budget_max AS budgetMax,
      DATE_FORMAT(p.deadline, '%Y-%m-%d') AS deadline,
      u.name AS clientName,
      cat.name AS category,
      GROUP_CONCAT(DISTINCT s.skill_name) AS skillNames
    FROM projects p
    JOIN users u
      ON p.client_id = u.user_id
    JOIN categories cat
      ON p.category_id = cat.category_id
    LEFT JOIN project_skills ps
      ON p.project_id = ps.project_id
    LEFT JOIN skills s
      ON ps.skill_id = s.skill_id
    WHERE p.project_id = ?
    GROUP BY p.project_id
  `;

  db.query(sql, [projectId], (err, rows) => {
    if (err) {
      console.log("PROJECT DETAILS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    if (rows.length === 0) {
      return res.status(404).json({ error: "Project not found." });
    }

    const project = rows[0];

    res.json({
      ...project,
      skills: project.skillNames ? project.skillNames.split(",") : [],
    });
  });
});

// ==========================================
// FREELANCER: SUBMIT PROJECT PROPOSAL
// ==========================================

app.post("/api/freelancer/proposals", async (req, res) => {
  const freelancerId = Number(req.headers["x-user-id"]);
  const { projectId, proposedPrice, deliveryDays, coverLetter } = req.body;

  if (!freelancerId) {
    return res.status(401).json({ error: "Freelancer ID is required." });
  }

  if (
    !projectId ||
    !Number.isFinite(Number(proposedPrice)) ||
    Number(proposedPrice) <= 0 ||
    !Number.isInteger(Number(deliveryDays)) ||
    Number(deliveryDays) < 1 ||
    !coverLetter?.trim() ||
    coverLetter.trim().length < 20
  ) {
    return res.status(400).json({
      error: "Please provide valid proposal details.",
    });
  }

  try {
    const [users] = await db.promise().query(
      "SELECT user_id FROM users WHERE user_id = ? AND role = 'freelancer'",
      [freelancerId]
    );

    if (users.length === 0) {
      return res.status(403).json({
        error: "Only freelancers can submit proposals.",
      });
    }

    const [projects] = await db.promise().query(
      `SELECT project_id, status, budget_min, budget_max
       FROM projects
       WHERE project_id = ?`,
      [projectId]
    );

    if (projects.length === 0) {
      return res.status(404).json({ error: "Project not found." });
    }

    const project = projects[0];

    if (project.status !== "open") {
      return res.status(400).json({
        error: "This project is no longer accepting proposals.",
      });
    }

    if (
      Number(proposedPrice) < Number(project.budget_min) ||
      Number(proposedPrice) > Number(project.budget_max)
    ) {
      return res.status(400).json({
        error: "Proposed price must be within the project budget.",
      });
    }

    const [existing] = await db.promise().query(
      `SELECT proposal_id
       FROM proposals
       WHERE project_id = ? AND freelancer_id = ?`,
      [projectId, freelancerId]
    );

    if (existing.length > 0) {
      return res.status(409).json({
        error: "You have already submitted a proposal for this project.",
      });
    }

    const [result] = await db.promise().query(
      `INSERT INTO proposals
        (project_id, freelancer_id, proposed_price, delivery_days,
         cover_letter, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [
        projectId,
        freelancerId,
        Number(proposedPrice),
        Number(deliveryDays),
        coverLetter.trim(),
      ]
    );

    res.status(201).json({
      id: result.insertId,
      projectId: Number(projectId),
      freelancerId,
      proposedPrice: Number(proposedPrice),
      deliveryDays: Number(deliveryDays),
      coverLetter: coverLetter.trim(),
      status: "pending",
    });
  } catch (err) {
    console.log("SUBMIT PROPOSAL ERROR:", err.message);
    res.status(500).json({ error: err.message });
  }
});
// ==========================================
// START SERVER
// ==========================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
