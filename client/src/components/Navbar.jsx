import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE } from "../api";
import { CITIES, SERVICE_LIST } from "../services";
import "./Navbar.css";

function useInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState(null);

  useEffect(() => {
    function onPrompt(event) {
      event.preventDefault();
      setPromptEvent(event);
    }
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => setPromptEvent(null));
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function install() {
    if (!promptEvent) return;
    promptEvent.prompt();
    await promptEvent.userChoice;
    setPromptEvent(null);
  }

  return promptEvent ? install : null;
}

export default function Navbar() {
  const navigate = useNavigate();
  const install = useInstallPrompt();
  const [city, setCity] = useState(() => localStorage.getItem("hf_city") || "");
  const [user, setUser] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/auth/me`, { credentials: "include" })
      .then((r) => r.json())
      .then((d) => active && setUser(d.success ? d.user : null))
      .catch(() => active && setUser(null));
    return () => {
      active = false;
    };
  }, []);

  function changeCity(value) {
    setCity(value);
    localStorage.setItem("hf_city", value);
  }

  function goToService(type) {
    if (!type) return;
    const query = city.trim() ? `?city=${encodeURIComponent(city.trim())}` : "";
    navigate(`/services/${type}${query}`);
    setMenuOpen(false);
  }

  async function logout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, { method: "POST", credentials: "include" });
    } finally {
      setUser(null);
      navigate("/", { replace: true });
    }
  }

  const dashboardPath = user ? `/${user.role}` : "/login";

  return (
    <header className="hf-header">
      <div className="hf-header-inner">
        <Link to="/" className="hf-brand" onClick={() => setMenuOpen(false)}>
          <img src="/images.jpg" alt="" className="hf-brand-img" />
          <span>
            Home<b>Feast</b>
          </span>
        </Link>

        <button
          type="button"
          className="hf-burger"
          aria-label="Menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          ☰
        </button>

        <div className={`hf-header-body ${menuOpen ? "open" : ""}`}>
          <div className="hf-search">
            <label className="hf-field">
              <span aria-hidden="true">📍</span>
              <input
                list="hf-cities"
                value={city}
                onChange={(e) => changeCity(e.target.value)}
                placeholder="Search area or location"
                aria-label="Area or location"
              />
              <datalist id="hf-cities">
                {CITIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>

            <label className="hf-field">
              <select
                value=""
                onChange={(e) => goToService(e.target.value)}
                aria-label="Search for services"
              >
                <option value="">Search for tiffin services</option>
                {SERVICE_LIST.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="hf-actions">
            {install && (
              <button type="button" className="hf-btn hf-btn-ghost" onClick={install}>
                Install app
              </button>
            )}

            {user ? (
              <>
                <Link to={dashboardPath} className="hf-btn" onClick={() => setMenuOpen(false)}>
                  ➜ My Dashboard
                </Link>
                <button type="button" className="hf-btn" onClick={logout}>
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login?role=customer" className="hf-btn" onClick={() => setMenuOpen(false)}>
                  ➜ Customer Sign in
                </Link>
                <Link to="/register?role=cook" className="hf-btn" onClick={() => setMenuOpen(false)}>
                  ➜ Vendor Signup
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
