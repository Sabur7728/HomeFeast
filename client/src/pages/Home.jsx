import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../api";
import { SERVICE_LIST, serviceImageProps } from "../services";
import "./Home.css";

function useVendorCounts() {
  const [counts, setCounts] = useState({});

  useEffect(() => {
    let active = true;
    Promise.all(
      SERVICE_LIST.map((s) =>
        apiRequest(`/api/cooks?service=${s.key}`)
          .then((d) => [s.key, d.count || 0])
          .catch(() => [s.key, null])
      )
    ).then((rows) => active && setCounts(Object.fromEntries(rows)));
    return () => {
      active = false;
    };
  }, []);

  return counts;
}

function countLabel(value) {
  if (value === undefined || value === null) return "Explore vendors";
  if (value === 0) return "New vendors joining";
  return `${value.toLocaleString("en-IN")}+ vendors`;
}

export default function Home() {
  const counts = useVendorCounts();

  return (
    <main className="homefeast-home">
      {/* ---------- HERO ---------- */}
      <section className="hf-hero">
        <h1>Connect Directly with Trusted Food Suppliers</h1>

        <div className="hf-hero-cards">
          {SERVICE_LIST.map((s) => (
            <Link
              to={`/services/${s.key}`}
              className={`hf-hero-card tone-${s.tone}`}
              key={s.key}
            >
              <span className="hf-hero-thumb">
                <img {...serviceImageProps(s)} alt="" />
              </span>
              <span className="hf-hero-text">
                <strong>{s.short}</strong>
                <small>{s.tagline}</small>
                <em>{countLabel(counts[s.key])}</em>
              </span>
              <span className="hf-hero-go">
                <i>›</i>
                <u>Explore</u>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------- SERVICE SECTIONS ---------- */}
      {SERVICE_LIST.map((s, index) => (
        <section
          className={`hf-service ${index % 2 ? "alt" : ""}`}
          key={s.key}
          id={s.key}
        >
          <div className={`hf-service-visual tone-${s.tone}`}>
            <img {...serviceImageProps(s)} />
          </div>

          <div className="hf-service-copy">
            <h2>{s.title}</h2>
            <h3>{s.label}</h3>
            <p className="lead">{s.lead}</p>
            <p>{s.body}</p>
            <ul>
              {s.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <Link to={`/services/${s.key}`} className="hf-cta">
              {s.find}
            </Link>
          </div>
        </section>
      ))}

      {/* ---------- VENDOR CTA ---------- */}
      <section className="hf-join">
        <div>
          <h2>Cook at home? Become a HomeFeast vendor.</h2>
          <p>
            List your catering, tiffin or home chef service, set your menu and
            delivery times, and reach customers in your city.
          </p>
        </div>
        <div className="hf-join-actions">
          <Link to="/register?role=cook" className="hf-cta">Vendor Signup</Link>
          <Link to="/login?role=cook" className="hf-cta ghost">Vendor Login</Link>
        </div>
      </section>
    </main>
  );
}
