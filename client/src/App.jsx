
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  Navigate,
} from "react-router-dom";

import { useEffect, useState } from "react";

import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import CustomerDashboard from "./pages/CustomerDashboard";
import AdminDashboard from "./pages/AdminDashboard";
import CookDashboard from "./pages/CookDashboard";
import CookProfile from "./pages/CookProfile";
import Services from "./pages/Services";
import Navbar from "./components/Navbar";

import "./App.css";

// ========================================
// API URL
// ========================================

const API_URL =
  (import.meta.env.VITE_API_URL ??
    (import.meta.env.PROD ? "" : "http://localhost:7000"));

// ========================================
// PROTECTED ROUTE
// Check Existing Login Session
// ========================================

function ProtectedRoute({ allowedRole, children }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);

  useEffect(() => {
    let active = true;

    async function checkLogin() {
      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          method: "GET",
          credentials: "include",
        });

        const data = await response.json();

        if (active && response.ok && data.success) {
          setUser(data.user);
        } else if (active) {
          setUser(null);
        }
      } catch (error) {
        console.error("Session verification error:", error);

        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    checkLogin();

    return () => {
      active = false;
    };
  }, []);

  // Wait until session verification completes
  if (loading) {
    return (
      <div className="auth-loading">
        <h3>🍲 HomeFeast</h3>
        <p>Checking your login session...</p>
      </div>
    );
  }

  // User not logged in
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Wrong role dashboard access
  if (user.role !== allowedRole) {
    if (user.role === "customer") {
      return <Navigate to="/customer" replace />;
    }

    if (user.role === "cook") {
      return <Navigate to="/cook" replace />;
    }

    if (user.role === "admin") {
      return <Navigate to="/admin" replace />;
    }

    return <Navigate to="/" replace />;
  }

  return children;
}

// ========================================
// FOOTER
// ========================================

function Footer() {
  return (
    <footer className="site-footer">
      <Link to="/" className="site-logo">
        🍲 HomeFeast
      </Link>

      <p>Homemade Tiffin &amp; Food Service Platform</p>

      <p>© 2026 HomeFeast. All rights reserved.</p>
    </footer>
  );
}

// ========================================
// MAIN APP
// ========================================

export default function App() {
  return (
    <BrowserRouter>
      <div className="app-layout">

        <Navbar />

        <Routes>
          {/* Public Routes */}

          <Route path="/" element={<Home />} />

          <Route path="/login" element={<Login />} />

          <Route path="/register" element={<Register />} />

          <Route path="/services/:type" element={<Services />} />

          <Route
            path="/cooks/:id"
            element={<CookProfile />}
          />

          {/* Customer Protected Route */}

          <Route
            path="/customer"
            element={
              <ProtectedRoute allowedRole="customer">
                <CustomerDashboard />
              </ProtectedRoute>
            }
          />

          {/* Cook Protected Route */}

          <Route
            path="/cook"
            element={
              <ProtectedRoute allowedRole="cook">
                <CookDashboard />
              </ProtectedRoute>
            }
          />

          {/* Admin Protected Route */}

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRole="admin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* Unknown Route */}

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />
        </Routes>

        <Footer />

      </div>
    </BrowserRouter>
  );
}
