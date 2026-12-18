import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/useAuth";
import {
  getSafeRedirectPath,
  validateEmail,
  validatePassword,
} from "../utils/validation";

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [error, setError] = useState("");

  const { login, quickLogin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const flashMessage = location.state?.message;
  const redirectTo = location.state?.redirectTo || "/";

  const handleEmailChange = (e) => {
    const value = e.target.value;
    setEmail(value);
    setEmailError(validateEmail(value));
    if (error) setError("");
  };

  const handlePasswordChange = (e) => {
    const value = e.target.value;
    setPassword(value);
    setPasswordError(validatePassword(value));
    if (error) setError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");

    const nextEmailError = validateEmail(email);
    const nextPasswordError = validatePassword(password);

    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError || nextPasswordError) {
      setError(nextEmailError || nextPasswordError);
      return;
    }

    try {
      const result = login(email, password);

      if (result && result.success) {
        alert(`Welcome back, ${result.user.name}!`);

        navigate(getSafeRedirectPath(result.user.role, redirectTo, "/"), {
          replace: true,
        });
      } else {
        setError(result?.message || "Invalid email or password.");
      }
    } catch (err) {
      console.error(err);
      setError("An unexpected error occurred during login.");
    }
  };

  // Demo Freelancer is mapped to MySQL freelancer ID 2.
  const handleQuickDemo = (role) => {
    const user =
      role === "client"
        ? {
            id: 3,
            name: "Demo Client",
            email: "client@demo.com",
            role: "client",
          }
        : {
            id: 2,
            name: "Riya Verma",
            email: "freelancer@demo.com",
            role: "freelancer",
          };

    quickLogin(user);

    navigate(getSafeRedirectPath(user.role, redirectTo, "/"), {
      replace: true,
    });
  };

  return (
    <div className="page auth-page">
      <div className="auth-box">
        <h1>Login</h1>
        <p>Access your GigConnect marketplace account</p>

        {flashMessage && (
          <div
            className="alert-banner warning"
            style={{ marginBottom: "20px" }}
          >
            ℹ️ {flashMessage}
          </div>
        )}

        {error && (
          <div className="alert-banner danger" style={{ marginBottom: "20px" }}>
            ⚠️ {error}
          </div>
        )}

        <div className="quick-demo-box">
          <span
            style={{
              fontSize: "12px",
              fontWeight: 700,
              textTransform: "uppercase",
              color: "var(--text-muted)",
            }}
          >
            Quick Demo Login
          </span>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "10px",
              marginTop: "8px",
            }}
          >
            <button
              type="button"
              className="quick-demo-btn buyer"
              onClick={() => handleQuickDemo("client")}
            >
              👤 Demo Client
            </button>

            <button
              type="button"
              className="quick-demo-btn seller"
              onClick={() => handleQuickDemo("freelancer")}
            >
              💼 Demo Freelancer
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ marginTop: "20px" }}>
          <label>Email Address</label>

          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={handleEmailChange}
            aria-invalid={Boolean(emailError)}
            required
          />

          {emailError && (
            <p
              role="alert"
              style={{
                color: "#ef4444",
                fontSize: "13px",
                marginTop: "6px",
                marginBottom: "0",
              }}
            >
              {emailError}
            </p>
          )}

          <label>Password</label>

          <input
            type="password"
            placeholder="Enter password"
            value={password}
            onChange={handlePasswordChange}
            aria-invalid={Boolean(passwordError)}
            required
          />

          {passwordError && (
            <p
              role="alert"
              style={{
                color: "#ef4444",
                fontSize: "13px",
                marginTop: "6px",
                marginBottom: "0",
              }}
            >
              {passwordError}
            </p>
          )}

          <button type="submit" id="login-submit-btn">
            Login to Account
          </button>
        </form>

        <p className="auth-link">
          Don't have an account?{" "}
          <Link to="/register" state={location.state}>
            Register Here
          </Link>
        </p>
      </div>
    </div>
  );
}

export default Login;
