
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE } from "../api";
import "./Auth.css";

const API_URL = `${API_BASE}/auth`;

const ROLE_NAMES = {
  customer: "Customer",
  cook: "Cook",
  admin: "Admin",
};

export default function Login() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedRole = searchParams.get("role") || "customer";
  const validRole = Object.hasOwn(ROLE_NAMES, selectedRole);

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  function switchRole(role) {
    setError("");
    setSearchParams({ role }, { replace: true });
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // ========================================
  // LOGIN
  // ========================================

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (!validRole) {
      setError("Invalid login type. Please return to Home Page.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        credentials: "include",
        body: JSON.stringify({
          email: form.email.trim().toLowerCase(),
          password: form.password,
        }),
      });

      const contentType = response.headers.get("content-type") || "";

      if (!contentType.includes("application/json")) {
        throw new Error(
          "Backend JSON response nahi de raha. Backend server check karo."
        );
      }

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Invalid email or password.");
      }

      const actualRole = data.user?.role;

      // ========================================
      // CHECK SELECTED ROLE
      // ========================================

      if (actualRole !== selectedRole) {
        try {
          await fetch(`${API_URL}/logout`, {
            method: "POST",
            credentials: "include",
          });
        } catch (logoutError) {
          console.error("Logout error:", logoutError);
        }

        throw new Error(
          `Ye ${ROLE_NAMES[actualRole] || "different role"} account hai. Please ${ROLE_NAMES[selectedRole]} Login option select karo.`
        );
      }

      // ========================================
      // REDIRECT TO DASHBOARD
      // ========================================

      const dashboardRoutes = {
        customer: "/customer",
        cook: "/cook",
        admin: "/admin",
      };

      navigate(dashboardRoutes[actualRole], {
        replace: true,
      });

    } catch (err) {
      console.error("Login error:", err);

      if (err instanceof TypeError) {
        setError(
          "Backend connect nahi ho raha. backend server status check karo."
        );
      } else {
        setError(err.message || "Login failed.");
      }
    } finally {
      setLoading(false);
    }
  }

  // ========================================
  // INVALID ROLE
  // ========================================

  if (!validRole) {
    return (
      <main className="auth-page">
        <section className="auth-form-side">
          <div className="auth-card">
            <h2>Invalid login type</h2>

            <p>
              Please select Customer, Cook, or Admin Login.
            </p>

            <Link to="/">Back to Home</Link>
          </div>
        </section>
      </main>
    );
  }

  // ========================================
  // LOGIN PAGE UI
  // ========================================

  return (
    <main className="auth-page">

      {/* LEFT SIDE */}

      <section className="auth-visual">

        <Link to="/" className="auth-brand">
          <span className="brand-icon">🍲</span>
          <span>HomeFeast</span>
        </Link>

        <div className="auth-visual-content">

          <span className="auth-eyebrow">
            HOMEMADE WITH LOVE
          </span>

          <h1>
            Good food.
            <br />
            Good mood.
          </h1>

          <p>
            Welcome to HomeFeast. Login to access your{" "}
            {ROLE_NAMES[selectedRole]} account.
          </p>

          <div className="auth-food-art">
            🥗 🍛 🥘
          </div>

        </div>
      </section>

      {/* RIGHT SIDE */}

      <section className="auth-form-side">

        <div className="auth-card">

          <Link to="/" className="auth-mobile-brand">
            🍲 HomeFeast
          </Link>

          <div className="role-tabs" role="tablist" aria-label="Login type">
            {Object.entries(ROLE_NAMES).map(([role, label]) => (
              <button
                type="button"
                role="tab"
                key={role}
                aria-selected={selectedRole === role}
                className={selectedRole === role ? "active" : ""}
                onClick={() => switchRole(role)}
              >
                <span aria-hidden="true">
                  {role === "customer" ? "🍽️" : role === "cook" ? "👨‍🍳" : "🛡️"}
                </span>{" "}
                {label}
              </button>
            ))}
          </div>

          <h2>
            Login as {ROLE_NAMES[selectedRole]}
          </h2>

          <p className="auth-subtitle">
            Enter your account details to continue.
          </p>

          {/* ERROR MESSAGE */}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          {/* LOGIN FORM */}

          <form onSubmit={handleSubmit} className="auth-form">

            <label htmlFor="email">
              Email address
            </label>

            <input
              id="email"
              type="email"
              name="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={handleChange}
              autoComplete="email"
              required
              disabled={loading}
            />

            <label htmlFor="password">
              Password
            </label>

            <input
              id="password"
              type="password"
              name="password"
              placeholder="Enter your password"
              value={form.password}
              onChange={handleChange}
              autoComplete="current-password"
              required
              disabled={loading}
            />

            <button type="submit" disabled={loading}>
              {loading
                ? "Signing in..."
                : `Login as ${ROLE_NAMES[selectedRole]} →`}
            </button>

          </form>

          {/* REGISTER LINK */}

          {selectedRole !== "admin" && (
            <p className="auth-switch">
              Don't have an account?{" "}
              <Link to={`/register?role=${selectedRole}`}>
                Create account
              </Link>
            </p>
          )}

          <Link to="/" className="auth-back">
            ← Back to Home
          </Link>

        </div>
      </section>
    </main>
  );
}
