
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const db = require("./db");

const app = express();

app.use(cors());
app.use(express.json());

// HOME
app.get("/", (req, res) => {
  res.send("GigConnect Backend is Running!");
});

// DATABASE HEALTH CHECK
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

// GET ALL ACTIVE GIGS
app.get("/api/gigs", (req, res) => {
  db.query("SELECT * FROM view_active_gigs", (err, result) => {
    if (err) {
      console.log("GIGS ERROR:", err.message);
      return res.status(500).json({ error: err.message });
    }

    res.json(result);
  });
});

// GET ALL OPEN PROJECTS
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
      skills: project.skills
        ? project.skills.split(",")
        : [],
    }));

    res.json(projects);
  });
});

// GET FREELANCER PROPOSALS WITH PROJECT DETAILS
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

// GET FREELANCER ASSIGNMENTS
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

// START SERVER
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
