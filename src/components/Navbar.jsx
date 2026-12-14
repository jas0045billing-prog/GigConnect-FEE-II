import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import { UNREAD_EVENT_NAME, fetchUnreadCount } from "../utils/chatApi";
import ThemeToggle from "./ThemeToggle";

function Navbar() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!currentUser) return undefined;

    let cancelled = false;

    const refreshUnread = async () => {
      const count = await fetchUnreadCount(currentUser);
      if (!cancelled) {
        setUnreadCount(count);
      }
    };

    refreshUnread();

    const onUnreadEvent = (event) => {
      if (!cancelled && typeof event?.detail?.count === "number") {
        setUnreadCount(event.detail.count);
      }
    };

    window.addEventListener(UNREAD_EVENT_NAME, onUnreadEvent);
    const timer = setInterval(refreshUnread, 10000);

    return () => {
      cancelled = true;
      window.removeEventListener(UNREAD_EVENT_NAME, onUnreadEvent);
      clearInterval(timer);
    };
  }, [currentUser]);

  const displayedUnread = currentUser ? unreadCount : 0;

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const isClient =
    currentUser?.role === "client";

  const isFreelancer =
    currentUser?.role === "freelancer";

  return (
    <nav className="navbar">
      <div className="nav-container">
        {/* Logo */}
        <Link to="/" className="logo">
          Gig<span>Connect</span>
        </Link>

        {/* Navigation Links */}
        <div className="nav-links">
          <Link to="/">Home</Link>
          {!isClient && <Link to="/projects">Explore Projects</Link>}

          {/* Guest Links */}
          {!currentUser && (
            <>
              <ThemeToggle />

              <Link to="/login" className="login-btn">
                Login
              </Link>

              <Link to="/register" className="signup-nav-btn">
                Signup
              </Link>
            </>
          )}

          {/* Client Links */}
          {currentUser && isClient && (
            <>
              <Link to="/create-gig">Post a Project</Link>
              <Link to="/my-projects">My Projects</Link>
              <Link to="/messages" className="nav-messages-link">
                Messages
                {displayedUnread > 0 && (
                  <span className="nav-unread-badge">{displayedUnread}</span>
                )}
              </Link>
              <Link to="/dashboard">Dashboard</Link>

              <ThemeToggle />

              <div className="nav-user-badge">
                <span className="user-icon">👤</span>
                <span className="user-name">{currentUser.name}</span>
                <span className="role-tag buyer">Client</span>
              </div>

              <button
                onClick={handleLogout}
                className="logout-btn"
                title="Logout"
              >
                Logout
              </button>
            </>
          )}

          {/* Freelancer Links */}
          {currentUser && isFreelancer && (
            <>
              <Link to="/my-proposals">My Proposals</Link>
              <Link to="/messages" className="nav-messages-link">
                Messages
                {displayedUnread > 0 && (
                  <span className="nav-unread-badge">{displayedUnread}</span>
                )}
              </Link>
              <Link to="/dashboard">Dashboard</Link>

              <ThemeToggle />

              <div className="nav-user-badge">
                <span className="user-icon">👤</span>
                <span className="user-name">{currentUser.name}</span>
                <span className="role-tag seller">Freelancer</span>
              </div>

              <button
                onClick={handleLogout}
                className="logout-btn"
                title="Logout"
              >
                Logout
              </button>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Navbar;