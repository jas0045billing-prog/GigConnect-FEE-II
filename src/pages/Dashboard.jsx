import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import ChatBox from "../components/ChatBox";

function Dashboard() {
  const { currentUser } = useAuth();
  const [sellerGigs, setSellerGigs] = useState([]);
  const [orders, setOrders] = useState([]);
  const [projects, setProjects] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [loading, setLoading] = useState(Boolean(currentUser));

  useEffect(() => {
    if (!currentUser) {
      return;
    }

    const loadDashboardData = async () => {
      try {
        setLoading(true);

        // 1. Fetch gigs, projects, proposals, and assignments from REST API
        const [gigsRes, projectsRes, proposalsRes, assignmentsRes] =
          await Promise.all([
            fetch("http://localhost:5000/gigs"),
            fetch("http://localhost:5000/projects"),
            fetch("http://localhost:5000/proposals"),
            fetch("http://localhost:5000/assignments"),
          ]);

        if (gigsRes.ok) {
          const allGigs = await gigsRes.json();
          // Filter gigs belonging to the current seller
          const matchedGigs = allGigs.filter(
            (g) =>
              Number(g.sellerId) === Number(currentUser?.id) ||
              g.seller === currentUser?.name
          );
          setSellerGigs(matchedGigs);
        }

        if (projectsRes.ok) {
          setProjects(await projectsRes.json());
        }

        if (proposalsRes.ok) {
          setProposals(await proposalsRes.json());
        }

        if (assignmentsRes.ok) {
          setAssignments(await assignmentsRes.json());
        }

        // 2. Fetch orders from localStorage
        const storedOrders =
          JSON.parse(localStorage.getItem("orders")) || [];
        setOrders(storedOrders);
      } catch (err) {
        console.error("Error loading dashboard data:", err);
      } finally {
        setLoading(false);
      }
    };

    loadDashboardData();
  }, [currentUser]);

  const isFreelancer =
    currentUser?.role === "freelancer" || currentUser?.role === "seller";

  // If user is a FREELANCER (Requirement 12)
  if (isFreelancer) {
    const myOrders = orders.filter(
      (o) =>
        Number(o.sellerId) === Number(currentUser?.id) ||
        o.seller === currentUser?.name
    );

    const totalOrders = myOrders.length;
    const pendingOrders = myOrders.filter((o) => o.status === "Pending").length;
    const inProgressOrders = myOrders.filter((o) => o.status === "In Progress").length;
    const completedOrders = myOrders.filter((o) => o.status === "Completed").length;
    const earnings = myOrders
      .filter((o) => o.status === "Completed")
      .reduce((sum, o) => sum + Number(o.price || 0), 0);

    return (
      <div className="page dashboard">
        <div className="section-heading" style={{ marginBottom: "20px" }}>
          <div>
            <h1>Freelancer Dashboard</h1>
            <p className="welcome">
              Welcome back, <strong>{currentUser.name}</strong> 👋 (Freelancer Account)
            </p>
          </div>

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <Link to="/messages" className="view-all-btn" style={{ textDecoration: "none" }}>
              💬 Messages{unreadMessages > 0 ? ` (${unreadMessages})` : ""}
            </Link>
            <Link to="/manage-orders" className="view-all-btn" style={{ textDecoration: "none" }}>
              Manage Orders ({myOrders.length})
            </Link>
            <Link to="/create-gig" className="create-gig-btn" style={{ textDecoration: "none" }}>
              + Create Gig
            </Link>
          </div>
        </div>

        {/* Dynamic Statistics (Requirement 12) */}
        <div className="dashboard-stats">
          <div className="stat-card">
            <h3>Total Gigs</h3>
            <p>{loading ? "..." : sellerGigs.length}</p>
            <span className="stat-subtext">Active listings</span>
          </div>

          <div className="stat-card">
            <h3>Total Orders</h3>
            <p>{totalOrders}</p>
            <span className="stat-subtext">From clients</span>
          </div>

          <div className="stat-card">
            <h3>Pending / Active</h3>
            <p>{pendingOrders + inProgressOrders}</p>
            <span className="stat-subtext">{pendingOrders} pending, {inProgressOrders} in progress</span>
          </div>

          <div className="stat-card">
            <h3>Earnings</h3>
            <p>₹{earnings.toLocaleString()}</p>
            <span className="stat-subtext">{completedOrders} orders fulfilled</span>
          </div>
        </div>

        {/* My Gigs Section */}
        <section className="my-gigs">
          <div className="section-heading" style={{ marginBottom: "16px" }}>
            <h2>My Active Gigs ({sellerGigs.length})</h2>
            <Link to="/create-gig" className="create-gig-btn" style={{ textDecoration: "none" }}>
              + Add New Service
            </Link>
          </div>

          {sellerGigs.length === 0 ? (
            <div className="no-results" style={{ padding: "40px" }}>
              <p>You haven't created any gigs yet.</p>
              <Link to="/create-gig" className="create-gig-btn" style={{ textDecoration: "none", marginTop: "12px" }}>
                Create Your First Gig
              </Link>
            </div>
          ) : (
            sellerGigs.map((gig) => (
              <div className="seller-gig" key={gig.id}>
                <div>
                  <span style={{ fontWeight: 700 }}>{gig.title}</span>
                  <div style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
                    Category: {gig.category} • Price: ₹{gig.price} • Delivery: {gig.delivery}
                  </div>
                </div>

                <div style={{ display: "flex", gap: "8px" }}>
                  <Link
                    to={`/gig/${gig.id}`}
                    className="order-btn"
                    style={{ padding: "6px 14px", fontSize: "12px", textDecoration: "none" }}
                  >
                    Preview
                  </Link>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="my-gigs" style={{ marginTop: "28px" }}>
          <div className="section-heading" style={{ marginBottom: "16px" }}>
            <h2>
              Messages & Project Chat
              {unreadMessages > 0 ? ` (${unreadMessages} unread)` : ""}
            </h2>
            <Link to="/messages" className="view-all-btn" style={{ textDecoration: "none" }}>
              Open Full Chat →
            </Link>
          </div>

          <ChatBox embedded onUnreadChange={setUnreadMessages} />
        </section>
      </div>
    );
  }

  // If user is a CLIENT (Requirement 13)
  const myBuyerOrders = orders.filter(
    (o) =>
      Number(o.buyerId) === Number(currentUser?.id) ||
      o.buyer === currentUser?.name
  );

  // Include assigned client projects from JSON Server without duplicate counting
  const seenProjectIds = new Set();
  const assignedProjectOrders = projects
    .filter((project) => {
      if (String(project.clientId) !== String(currentUser?.id)) {
        return false;
      }

      const key = String(project.id);
      if (seenProjectIds.has(key)) {
        return false;
      }

      const projectStatus = (project.status || "open").toLowerCase();
      const hasAcceptedProposal = proposals.some(
        (proposal) =>
          String(proposal.projectId) === key &&
          (proposal.status || "").toLowerCase() === "accepted"
      );
      const hasAssignment = assignments.some(
        (assignment) => String(assignment.projectId) === key
      );

      const isAssigned =
        projectStatus !== "open" || hasAcceptedProposal || hasAssignment;

      if (isAssigned) {
        seenProjectIds.add(key);
      }

      return isAssigned;
    })
    .map((project) => {
      const acceptedProposal = proposals.find(
        (proposal) =>
          String(proposal.projectId) === String(project.id) &&
          (proposal.status || "").toLowerCase() === "accepted"
      );
      const projectAssignment = assignments.find(
        (assignment) => String(assignment.projectId) === String(project.id)
      );

      const rawStatus = (
        projectAssignment?.status ||
        project.status ||
        "assigned"
      ).toLowerCase();

      const displayStatus =
        rawStatus === "completed"
          ? "Completed"
          : rawStatus === "cancelled"
          ? "Cancelled"
          : "Assigned";

      return {
        id: `project-${project.id}`,
        isProjectOrder: true,
        projectId: project.id,
        title: project.title,
        freelancerName:
          acceptedProposal?.freelancerName ||
          projectAssignment?.freelancerName ||
          project.assignedFreelancerName ||
          "Assigned Freelancer",
        price:
          acceptedProposal?.proposedPrice ??
          projectAssignment?.proposedPrice ??
          project.budgetMax ??
          project.budgetMin ??
          0,
        status: displayStatus,
        createdAt:
          projectAssignment?.createdAt ||
          acceptedProposal?.createdAt ||
          project.createdAt ||
          "",
      };
    });

  const normalizedGigOrders = myBuyerOrders.map((order) => ({
    ...order,
    id: `gig-${order.id}`,
    isProjectOrder: false,
  }));

  const clientOrders = [...assignedProjectOrders, ...normalizedGigOrders].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  const totalOrders = clientOrders.length;
  const pendingOrders = clientOrders.filter(
    (o) =>
      o.status === "Pending" ||
      o.status === "Assigned" ||
      o.status === "In Progress"
  ).length;
  const completedOrders = clientOrders.filter(
    (o) => o.status === "Completed"
  ).length;
  const cancelledOrders = clientOrders.filter(
    (o) => o.status === "Cancelled"
  ).length;

  return (
    <div className="page dashboard">
      <div className="section-heading" style={{ marginBottom: "20px" }}>
        <div>
          <h1>Client Dashboard</h1>
          <p className="welcome">
            Welcome back, <strong>{currentUser?.name || "Client"}</strong> 👋 (Client Account)
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <Link to="/messages" className="view-all-btn" style={{ textDecoration: "none" }}>
            💬 Messages{unreadMessages > 0 ? ` (${unreadMessages})` : ""}
          </Link>
          <Link to="/explore" className="view-all-btn" style={{ textDecoration: "none" }}>
            Find Talent →
          </Link>
        </div>
      </div>

      {/* Dynamic Statistics for Buyer (Requirement 13) */}
      <div className="dashboard-stats">
        <div className="stat-card">
          <h3>Total Orders</h3>
          <p>{loading ? "..." : totalOrders}</p>
          <span className="stat-subtext">Services commissioned</span>
        </div>

        <div className="stat-card">
          <h3>Pending</h3>
          <p>{loading ? "..." : pendingOrders}</p>
          <span className="stat-subtext">Awaiting fulfillment</span>
        </div>

        <div className="stat-card">
          <h3>Completed</h3>
          <p>{loading ? "..." : completedOrders}</p>
          <span className="stat-subtext">Delivered projects</span>
        </div>

        <div className="stat-card">
          <h3>Cancelled</h3>
          <p>{loading ? "..." : cancelledOrders}</p>
          <span className="stat-subtext">Refunded / cancelled</span>
        </div>
      </div>

      {/* Recent Orders Section */}
      <section className="my-gigs">
        <div className="section-heading" style={{ marginBottom: "16px" }}>
          <h2>Recent Orders ({clientOrders.length})</h2>
          <Link to="/orders" className="view-all-btn" style={{ textDecoration: "none" }}>
            View All in My Orders →
          </Link>
        </div>

        {clientOrders.length === 0 ? (
          <div className="no-results" style={{ padding: "40px" }}>
            <p>You haven't ordered any services yet.</p>
            <Link to="/explore" className="order-btn" style={{ textDecoration: "none", marginTop: "12px", display: "inline-block" }}>
              Explore Services
            </Link>
          </div>
        ) : (
          clientOrders.slice(0, 5).map((order) => (
            <div className="seller-gig" key={order.id}>
              <div>
                <span style={{ fontWeight: 700 }}>{order.title}</span>
                <div style={{ fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
                  {order.isProjectOrder
                    ? `Freelancer: ${order.freelancerName}`
                    : `Seller: ${order.seller}`}{" "}
                  • ₹{Number(order.price || 0).toLocaleString()} • Status:{" "}
                  <strong>{order.status}</strong>
                </div>
              </div>

              <Link
                to={order.isProjectOrder ? "/my-projects" : `/gig/${order.gigId}`}
                className="order-btn"
                style={{ padding: "6px 14px", fontSize: "12px", textDecoration: "none" }}
              >
                {order.isProjectOrder ? "View Project" : "View Gig"}
              </Link>
            </div>
          ))
        )}
      </section>

      <section className="my-gigs" style={{ marginTop: "28px" }}>
        <div className="section-heading" style={{ marginBottom: "16px" }}>
          <h2>
            Messages & Project Chat
            {unreadMessages > 0 ? ` (${unreadMessages} unread)` : ""}
          </h2>
          <Link to="/messages" className="view-all-btn" style={{ textDecoration: "none" }}>
            Open Full Chat →
          </Link>
        </div>

        <ChatBox embedded onUnreadChange={setUnreadMessages} />
      </section>
    </div>
  );
}

export default Dashboard;