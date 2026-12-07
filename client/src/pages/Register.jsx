
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE } from "../api";
import "./Auth.css";

export default function Register() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const startRole = searchParams.get("role") === "cook" ? "cook" : "customer";

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    role: startRole,
    serviceType: "tiffin",
    kitchenName: "",
    address: "",
    city: "",
  });

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(form),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || data.message || "Registration failed.");
      }

      navigate("/login", {
        state: { message: data.message || "Account created. Please login." },
      });
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Server connect nahi ho raha. Backend port 7000 check karo."
          : err.message
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="auth-page register-page">
      <section className="auth-visual">
        <Link to="/" className="auth-brand">
          <span className="brand-icon">🍲</span>
          <span>Home<span>Feast</span></span>
        </Link>

        <div className="auth-visual-content">
          <span className="auth-eyebrow">JOIN OUR COMMUNITY</span>
          <h1>Share food.<br />Spread happiness.</h1>
          <p>
            Join HomeFeast to discover fresh homemade meals or share
            your cooking with your local community.
          </p>
          <div className="auth-food-art">👨‍🍳 🥗 🍱</div>
          <div className="auth-trust">
            <span>✓ Simple registration</span>
            <span>✓ Flexible meal plans</span>
          </div>
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card register-card">
          <div className="auth-mobile-brand">🍲 HomeFeast</div>

          <span className="auth-card-eyebrow">GET STARTED</span>
          <h2>Create your account</h2>
          <p className="auth-subtitle">
            Join the HomeFeast family today.
          </p>

          {error && <div className="auth-error">{error}</div>}

          <form onSubmit={handleSubmit} className="auth-form">
            <label htmlFor="name">Full name</label>
            <input
              id="name"
              type="text"
              name="name"
              placeholder="Enter your full name"
              value={form.name}
              onChange={handleChange}
              autoComplete="name"
              required
            />

            <label htmlFor="email">Email address</label>
            <input
              id="email"
              type="email"
              name="email"
              placeholder="you@example.com"
              value={form.email}
              onChange={handleChange}
              autoComplete="email"
              required
            />

            <label htmlFor="phone">Phone number (optional)</label>
            <input
              id="phone"
              type="tel"
              name="phone"
              placeholder="e.g. 9876543210"
              value={form.phone}
              onChange={handleChange}
              autoComplete="tel"
            />

            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              name="password"
              placeholder="At least 8 characters"
              value={form.password}
              onChange={handleChange}
              autoComplete="new-password"
              minLength={8}
              required
            />

            <label htmlFor="role">Account type</label>
            <select
              id="role"
              name="role"
              value={form.role}
              onChange={handleChange}
            >
              <option value="customer">Customer — Order food</option>
              <option value="cook">Home Cook — Sell food</option>
            </select>

            {form.role === "cook" && (
              <div className="cook-fields">
                <label htmlFor="serviceType">Service you offer</label>
                <select
                  id="serviceType"
                  name="serviceType"
                  value={form.serviceType}
                  onChange={handleChange}
                >
                  <option value="tiffin">Tiffin / Home Service</option>
                  <option value="catering">Catering Service</option>
                  <option value="chef">Home Chef Service</option>
                </select>

                <label htmlFor="kitchenName">Kitchen name</label>
                <input
                  id="kitchenName"
                  name="kitchenName"
                  placeholder="Your kitchen name"
                  value={form.kitchenName}
                  onChange={handleChange}
                  required
                />

                <label htmlFor="address">Kitchen address</label>
                <input
                  id="address"
                  name="address"
                  placeholder="Full kitchen address"
                  value={form.address}
                  onChange={handleChange}
                  required
                />

                <label htmlFor="city">City</label>
                <input
                  id="city"
                  name="city"
                  placeholder="Your city"
                  value={form.city}
                  onChange={handleChange}
                  required
                />
              </div>
            )}

            <button type="submit" disabled={loading}>
              {loading ? "Creating account..." : "Create account →"}
            </button>
          </form>

          <p className="auth-switch">
            Already registered? <Link to="/login">Login</Link>
          </p>

          <Link to="/" className="auth-back">← Back to home</Link>
        </div>
      </section>
    </main>
  );
}
