import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import "./MyProjects.css";

const API = "http://localhost:5000";

function MyProjects() {
  const { currentUser } = useAuth();
  const location = useLocation();

  const [projects, setProjects] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [editForm, setEditForm] = useState({});
  const [savingProject, setSavingProject] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function getHeaders() {
    return {
      "Content-Type": "application/json",
      "x-user-id": String(currentUser.id),
      "x-user-role": String(currentUser.role || ""),
    };
  }

  async function getError(response, fallback) {
    try {
      const data = await response.json();
      return data.error || fallback;
    } catch {
      return fallback;
    }
  }

  async function fetchData() {
    if (!currentUser) return;

    const headers = getHeaders();

    const [projectRes, proposalRes] = await Promise.all([
      fetch(`${API}/api/client/projects`, { headers }),
      fetch(`${API}/api/client/proposals`, { headers }),
    ]);

    if (!projectRes.ok) {
      throw new Error(
        await getError(projectRes, "Unable to load your projects."),
      );
    }

    if (!proposalRes.ok) {
      throw new Error(await getError(proposalRes, "Unable to load proposals."));
    }

    const [allProjects, allProposals] = await Promise.all([
      projectRes.json(),
      proposalRes.json(),
    ]);

    setProjects(allProjects);
    setProposals(allProposals);
  }

  useEffect(() => {
    if (!currentUser) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    async function load() {
      try {
        setError("");
        await fetchData();
      } catch (err) {
        if (cancelled) return;

        console.error("MY PROJECTS LOAD ERROR:", err);
        setError(err.message || "Could not load your projects.");
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [currentUser?.id]);

  useEffect(() => {
    if (loading || !location.hash) return;

    const targetId = location.hash.slice(1);
    const element = document.getElementById(targetId);

    if (element) {
      element.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }, [loading, location.hash, projects.length]);

  function startEditing(project) {
    if ((project.status || "open") !== "open") {
      setError("Only open projects can be edited.");
      return;
    }

    setError("");
    setMessage("");
    setEditingProject(project.id);

    setEditForm({
      title: project.title || "",
      description: project.description || "",
      category: project.category || "Web Development",
      budgetMin: project.budgetMin ?? "",
      budgetMax: project.budgetMax ?? "",
      deadline: project.deadline || "",
      skills: (project.skills || []).join(", "),
    });
  }

  async function handleSaveProject(event, project) {
    event.preventDefault();

    if (savingProject) return;

    if ((project.status || "open") !== "open") {
      setError("Only open projects can be edited.");
      return;
    }

    const minBudget = Number(editForm.budgetMin);
    const maxBudget = Number(editForm.budgetMax);

    if (
      !editForm.title.trim() ||
      !editForm.description.trim() ||
      !editForm.category.trim() ||
      !editForm.deadline ||
      !editForm.skills.trim()
    ) {
      setError("Please fill in all project fields.");
      return;
    }

    if (
      !Number.isFinite(minBudget) ||
      !Number.isFinite(maxBudget) ||
      minBudget <= 0 ||
      maxBudget < minBudget
    ) {
      setError("Enter a valid budget range.");
      return;
    }

    const skills = editForm.skills
      .split(",")
      .map((skill) => skill.trim())
      .filter(Boolean);

    if (skills.length === 0) {
      setError("Please enter at least one required skill.");
      return;
    }

    setSavingProject(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API}/api/client/projects/${project.id}`, {
        method: "PATCH",
        headers: getHeaders(),
        body: JSON.stringify({
          title: editForm.title.trim(),
          description: editForm.description.trim(),
          category: editForm.category.trim(),
          budgetMin: minBudget,
          budgetMax: maxBudget,
          deadline: editForm.deadline,
          skills,
        }),
      });

      if (!response.ok) {
        throw new Error(
          await getError(response, "Could not update the project."),
        );
      }

      await fetchData();
      setEditingProject(null);
      setMessage("Project updated successfully.");
    } catch (err) {
      console.error("UPDATE PROJECT ERROR:", err);
      setError(err.message || "Could not update the project.");
    } finally {
      setSavingProject(false);
    }
  }

  async function handleDeleteProject(project) {
    if ((project.status || "open") !== "open") {
      setError("Assigned projects cannot be deleted here.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${project.title}"? This action cannot be undone.`,
    );

    if (!confirmed) return;

    setBusyId(project.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(`${API}/api/client/projects/${project.id}`, {
        method: "DELETE",
        headers: getHeaders(),
      });

      if (!response.ok) {
        throw new Error(
          await getError(response, "Could not delete the project."),
        );
      }

      setProjects((previous) =>
        previous.filter((item) => String(item.id) !== String(project.id)),
      );

      setProposals((previous) =>
        previous.filter(
          (item) => String(item.projectId) !== String(project.id),
        ),
      );

      if (String(editingProject) === String(project.id)) {
        setEditingProject(null);
      }

      setMessage("Project and its proposals deleted successfully.");
    } catch (err) {
      console.error("DELETE PROJECT ERROR:", err);
      setError(err.message || "Could not delete the project.");

      try {
        await fetchData();
      } catch (refreshError) {
        console.error(refreshError);
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleProposalAction(proposal, project, action) {
    if (busyId !== null) return;

    const actionLabel = action === "accepted" ? "accept" : "reject";

    if (
      proposal.status !== "pending" ||
      (project.status || "open") !== "open"
    ) {
      setError("This proposal can no longer be changed.");
      return;
    }

    const confirmed = window.confirm(
      `Are you sure you want to ${actionLabel} ${proposal.freelancerName}'s proposal?`,
    );

    if (!confirmed) return;

    setBusyId(proposal.id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `${API}/api/client/proposals/${proposal.id}`,
        {
          method: "PATCH",
          headers: getHeaders(),
          body: JSON.stringify({ status: action }),
        },
      );

      if (!response.ok) {
        throw new Error(
          await getError(response, "Could not update this proposal."),
        );
      }

      await fetchData();

      setMessage(
        action === "accepted"
          ? "Proposal accepted and project assigned successfully!"
          : "Proposal rejected.",
      );
    } catch (err) {
      console.error("PROPOSAL ACTION ERROR:", err);
      setError(err.message || "Something went wrong.");

      try {
        await fetchData();
      } catch (refreshError) {
        console.error(refreshError);
      }
    } finally {
      setBusyId(null);
    }
  }

  if (!currentUser) {
    return (
      <main className="page my-projects-page">
        <div className="projects-empty">
          <h2>Please log in to view your projects.</h2>
        </div>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="page my-projects-page">
        <p className="projects-notice">Loading your projects...</p>
      </main>
    );
  }

  return (
    <main className="page my-projects-page">
      <section className="projects-hero">
        <div>
          <span className="projects-eyebrow">CLIENT WORKSPACE</span>
          <h1>My Projects</h1>
          <p>
            Track your projects, compare freelancer proposals, and choose the
            right person for your work.
          </p>
        </div>

        <div className="projects-total">
          <span>Projects posted</span>
          <strong>{projects.length}</strong>
        </div>
      </section>

      {error && (
        <div className="projects-alert projects-alert-error" role="alert">
          {error}
        </div>
      )}

      {message && (
        <div className="projects-alert projects-alert-success" role="status">
          {message}
        </div>
      )}

      {projects.length === 0 ? (
        <section className="projects-empty">
          <div className="projects-empty-icon">✦</div>
          <h2>No projects yet</h2>
          <p>
            Projects you post will appear here, along with proposals from
            interested freelancers.
          </p>
        </section>
      ) : (
        <section className="projects-list">
          {projects.map((project) => {
            const projectProposals = proposals.filter(
              (proposal) => String(proposal.projectId) === String(project.id),
            );

            const isOpen = (project.status || "open") === "open";
            const isEditing = String(editingProject) === String(project.id);

            return (
              <article
                className="project-card"
                id={`project-${project.id}`}
                key={project.id}
              >
                <div className="project-card-top">
                  <div className="project-heading">
                    <span className="project-category">
                      {project.category || "General"}
                    </span>
                    <h2>{project.title}</h2>
                    <p>{project.description}</p>
                  </div>

                  <div className="project-management-actions">
                    <span
                      className={`project-status ${
                        isOpen ? "status-open" : "status-assigned"
                      }`}
                    >
                      {(project.status || "open").replaceAll("_", " ")}
                    </span>

                    {isOpen && (
                      <>
                        <button
                          type="button"
                          className="project-edit-btn"
                          onClick={() =>
                            isEditing
                              ? setEditingProject(null)
                              : startEditing(project)
                          }
                        >
                          {isEditing ? "Cancel editing" : "Edit project"}
                        </button>

                        <button
                          type="button"
                          className="project-delete-btn"
                          disabled={busyId !== null}
                          onClick={() => handleDeleteProject(project)}
                        >
                          {busyId === project.id ? "Deleting..." : "Delete"}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isEditing && (
                  <form
                    className="project-edit-form"
                    onSubmit={(event) => handleSaveProject(event, project)}
                  >
                    <h3>Edit project details</h3>

                    <label>
                      Project title
                      <input
                        value={editForm.title}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            title: event.target.value,
                          })
                        }
                        required
                      />
                    </label>

                    <label>
                      Description
                      <textarea
                        value={editForm.description}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            description: event.target.value,
                          })
                        }
                        rows={4}
                        required
                      />
                    </label>

                    <label>
                      Category
                      <select
                        value={editForm.category}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            category: event.target.value,
                          })
                        }
                        required
                      >
                        <option value="Web Development">Web Development</option>
                        <option value="Graphic Design">Graphic Design</option>
                        <option value="Content Writing">Content Writing</option>
                        <option value="Video Editing">Video Editing</option>
                        <option value="Digital Marketing">
                          Digital Marketing
                        </option>
                        <option value="Music & Audio">Music & Audio</option>
                      </select>
                    </label>

                    <div className="project-edit-grid">
                      <label>
                        Minimum budget (₹)
                        <input
                          type="number"
                          min="1"
                          value={editForm.budgetMin}
                          onChange={(event) =>
                            setEditForm({
                              ...editForm,
                              budgetMin: event.target.value,
                            })
                          }
                          required
                        />
                      </label>

                      <label>
                        Maximum budget (₹)
                        <input
                          type="number"
                          min="1"
                          value={editForm.budgetMax}
                          onChange={(event) =>
                            setEditForm({
                              ...editForm,
                              budgetMax: event.target.value,
                            })
                          }
                          required
                        />
                      </label>
                    </div>

                    <label>
                      Deadline
                      <input
                        type="date"
                        value={editForm.deadline}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            deadline: event.target.value,
                          })
                        }
                        required
                      />
                    </label>

                    <label>
                      Required skills (comma-separated)
                      <input
                        value={editForm.skills}
                        onChange={(event) =>
                          setEditForm({
                            ...editForm,
                            skills: event.target.value,
                          })
                        }
                        placeholder="React, HTML, CSS"
                        required
                      />
                    </label>

                    <div className="project-management-actions">
                      <button
                        type="button"
                        className="project-cancel-btn"
                        onClick={() => setEditingProject(null)}
                        disabled={savingProject}
                      >
                        Cancel
                      </button>

                      <button
                        type="submit"
                        className="project-edit-btn"
                        disabled={savingProject}
                      >
                        {savingProject ? "Saving..." : "Save changes"}
                      </button>
                    </div>
                  </form>
                )}

                <div className="project-stats">
                  <div className="project-stat">
                    <span>Budget range</span>
                    <strong>
                      ₹{Number(project.budgetMin || 0).toLocaleString("en-IN")}
                      {" – "}₹
                      {Number(project.budgetMax || 0).toLocaleString("en-IN")}
                    </strong>
                  </div>

                  <div className="project-stat">
                    <span>Deadline</span>
                    <strong>{project.deadline || "Not specified"}</strong>
                  </div>

                  <div className="project-stat">
                    <span>Proposals</span>
                    <strong>{projectProposals.length} received</strong>
                  </div>
                </div>

                <div className="project-skills">
                  <span>Required skills</span>
                  <div className="skill-list">
                    {(project.skills || []).map((skill) => (
                      <span className="skill-chip" key={skill}>
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="proposal-section">
                  <div className="proposal-section-heading">
                    <div>
                      <h3>Freelancer proposals</h3>
                      <p>Review offers and decide who should do the work.</p>
                    </div>

                    <span className="proposal-count">
                      {projectProposals.length}
                    </span>
                  </div>

                  {projectProposals.length === 0 ? (
                    <div className="proposal-empty">
                      No proposals yet. Freelancers' offers will appear here.
                    </div>
                  ) : (
                    <div className="proposal-list">
                      {projectProposals.map((proposal) => {
                        const status = proposal.status || "pending";
                        const pending = status === "pending";

                        return (
                          <article className="proposal-card" key={proposal.id}>
                            <div className="proposal-card-heading">
                              <div className="freelancer-avatar">
                                {(proposal.freelancerName || "F")
                                  .trim()
                                  .charAt(0)
                                  .toUpperCase()}
                              </div>

                              <div className="freelancer-details">
                                <h4>
                                  {proposal.freelancerName || "Freelancer"}
                                </h4>
                                <span>Freelancer proposal</span>
                              </div>

                              <span
                                className={`proposal-status status-${status}`}
                              >
                                {status}
                              </span>
                            </div>

                            <div className="proposal-offer">
                              <div>
                                <span>Proposed price</span>
                                <strong>
                                  ₹
                                  {Number(
                                    proposal.proposedPrice || 0,
                                  ).toLocaleString("en-IN")}
                                </strong>
                              </div>

                              <div>
                                <span>Delivery time</span>
                                <strong>{proposal.deliveryDays} days</strong>
                              </div>
                            </div>

                            <div className="proposal-cover-letter">
                              <span>Cover letter</span>
                              <p>
                                {proposal.coverLetter ||
                                  "No cover letter provided."}
                              </p>
                            </div>

                            {pending && isOpen && (
                              <div className="proposal-actions">
                                <button
                                  className="proposal-btn proposal-btn-reject"
                                  type="button"
                                  disabled={busyId !== null}
                                  onClick={() =>
                                    handleProposalAction(
                                      proposal,
                                      project,
                                      "rejected",
                                    )
                                  }
                                >
                                  {busyId === proposal.id
                                    ? "Please wait..."
                                    : "Reject"}
                                </button>

                                <button
                                  className="proposal-btn proposal-btn-accept"
                                  type="button"
                                  disabled={busyId !== null}
                                  onClick={() =>
                                    handleProposalAction(
                                      proposal,
                                      project,
                                      "accepted",
                                    )
                                  }
                                >
                                  {busyId === proposal.id
                                    ? "Please wait..."
                                    : "Accept proposal"}
                                </button>
                              </div>
                            )}

                            {!isOpen && pending && (
                              <p className="proposal-locked">
                                This project is no longer open for proposals.
                              </p>
                            )}

                            <div className="proposal-actions">
                              <Link
                                to={`/messages?projectId=${encodeURIComponent(
                                  project.id,
                                )}&freelancerId=${encodeURIComponent(
                                  proposal.freelancerId,
                                )}`}
                                className="proposal-btn proposal-btn-accept"
                                style={{ textDecoration: "none" }}
                              >
                                Message Freelancer
                              </Link>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}

export default MyProjects;
