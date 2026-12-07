import { useEffect, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { apiRequest, formatMoney } from "../api";
import { SERVICE_LIST, SERVICES, serviceImageProps } from "../services";
import "./Services.css";

function Stars({ value }) {
  const filled = Math.round(value || 0);
  return <span className="sv-stars">{"★".repeat(filled)}{"☆".repeat(5 - filled)}</span>;
}

function phoneDigits(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  return digits.length === 10 ? `91${digits}` : digits;
}

function EnquiryModal({ cook, service, onClose }) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState(
    `Hi, I found ${cook.kitchenName} on HomeFeast and need ${service.title.toLowerCase()}.`
  );
  const number = phoneDigits(cook.phone);

  function send(event) {
    event.preventDefault();
    const text = `${message}${name ? `\n\n- ${name}` : ""}`;
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    onClose();
  }

  return (
    <div className="sv-modal-back" onClick={onClose}>
      <form className="sv-modal" onClick={(e) => e.stopPropagation()} onSubmit={send}>
        <h3>Send enquiry to {cook.kitchenName}</h3>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
        <textarea rows="4" value={message} onChange={(e) => setMessage(e.target.value)} required />
        <div>
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={!number}>
            {number ? "Send on WhatsApp" : "No phone number"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function Services() {
  const { type } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const service = SERVICES[type];

  const [cityDraft, setCityDraft] = useState(null);
  const [search, setSearch] = useState("");
  const [mealType, setMealType] = useState("");
  const [cooks, setCooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [enquiry, setEnquiry] = useState(null);
  const [toast, setToast] = useState("");

  const urlCity = searchParams.get("city") || "";
  const city = cityDraft ?? urlCity;

  useEffect(() => {
    if (!service) return undefined;
    const controller = new AbortController();
    const params = new URLSearchParams({ service: type });
    if (urlCity) params.set("city", urlCity);
    if (search.trim()) params.set("search", search.trim());
    if (mealType) params.set("mealType", mealType);

    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const data = await apiRequest(`/api/cooks?${params}`, { signal: controller.signal });
        setCooks(data.cooks || []);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [type, urlCity, search, mealType, service]);

  if (!service) return <Navigate to="/" replace />;

  async function share(cook) {
    const url = `${window.location.origin}/cooks/${cook._id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: cook.kitchenName, url });
      } else {
        await navigator.clipboard.writeText(url);
        setToast("Link copied");
        setTimeout(() => setToast(""), 2000);
      }
    } catch {
      /* share cancelled */
    }
  }

  function applyCity(event) {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    setCityDraft(null);
    if (city.trim()) next.set("city", city.trim());
    else next.delete("city");
    setSearchParams(next);
  }

  return (
    <main className="sv-page">
      <section className={`sv-head tone-${service.tone}`}>
        <div>
          <span className="sv-icon" aria-hidden="true">{service.icon}</span>
          <h1>{service.page}</h1>
          <p>{service.pageIntro}</p>
        </div>

        <nav className="sv-switch" aria-label="Service type">
          {SERVICE_LIST.map((s) => (
            <Link
              key={s.key}
              to={`/services/${s.key}${urlCity ? `?city=${encodeURIComponent(urlCity)}` : ""}`}
              className={s.key === type ? "active" : ""}
            >
              {s.icon} {s.title.replace(" Services", "").replace(" & Home", "")}
            </Link>
          ))}
        </nav>
      </section>

      <section className="sv-body">
        <form className="sv-filters" onSubmit={applyCity}>
          <input
            value={city}
            onChange={(e) => setCityDraft(e.target.value)}
            placeholder="📍 City or area"
            aria-label="City or area"
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by kitchen or cuisine"
            aria-label="Search vendors"
          />
          <select value={mealType} onChange={(e) => setMealType(e.target.value)} aria-label="Meal type">
            <option value="">Veg & Non-Veg</option>
            <option value="Veg">Veg</option>
            <option value="Non-Veg">Non-Veg</option>
            <option value="Vegan">Vegan</option>
          </select>
          <button type="submit">Search</button>
        </form>

        {error && <p className="sv-error">{error}</p>}
        {loading && <p className="sv-note">Finding vendors...</p>}

        {!loading && !error && cooks.length === 0 && (
          <div className="sv-empty">
            <span aria-hidden="true">{service.icon}</span>
            <h3>No vendors found yet</h3>
            <p>Try another city or clear the filters. Are you a cook? Join as a vendor.</p>
            <Link to="/register?role=cook" className="sv-join">Vendor Signup</Link>
          </div>
        )}

        {cooks.length > 0 && <h2 className="sv-heading">{service.listHeading}</h2>}

        <div className="sv-list">
          {cooks.map((cook) => {
            const number = phoneDigits(cook.phone);
            const mapQuery = encodeURIComponent(`${cook.address}, ${cook.city}`);
            const hasVeg = (cook.mealTypes || []).some((m) => m === "Veg" || m === "Vegan");
            const hasNonVeg = (cook.mealTypes || []).includes("Non-Veg");

            return (
              <article className="sv-card" key={cook._id}>
                <Link to={`/cooks/${cook._id}`} className="sv-card-img">
                  <img {...serviceImageProps(service)} alt="" />
                </Link>

                <div className="sv-card-main">
                  <div className="sv-card-title">
                    <h3>
                      <Link to={`/cooks/${cook._id}`}>{cook.kitchenName}</Link>
                      <span className="sv-verified" title="Verified by HomeFeast">✔</span>
                    </h3>
                    <div className="sv-diet">
                      {hasVeg && <b className="veg">Veg</b>}
                      {hasNonVeg && <b className="nonveg">Non-Veg</b>}
                    </div>
                  </div>

                  <div className="sv-chips">
                    {(cook.cuisines || []).slice(0, 4).map((c) => <span key={c}>{c}</span>)}
                  </div>

                  <p className="sv-address">
                    {cook.address}, {cook.city}
                    {cook.serviceAreas?.length ? ` · Delivers to ${cook.serviceAreas.slice(0, 3).join(", ")}` : ""}
                  </p>

                  <div className="sv-meta">
                    <Stars value={cook.rating?.averageRating} />
                    <small>
                      {cook.rating?.reviewCount
                        ? `${cook.rating.averageRating} (${cook.rating.reviewCount} reviews)`
                        : "New vendor"}
                    </small>
                    {cook.minPrice !== null && cook.minPrice !== undefined && (
                      <strong>From {formatMoney(cook.minPrice)}</strong>
                    )}
                    <Link className="sv-order" to={`/customer?cook=${cook._id}&service=${type}`}>
                      Order from menu →
                    </Link>
                  </div>

                  <div className="sv-actions">
                    <a
                      className={`b-call ${number ? "" : "off"}`}
                      href={number ? `tel:+${number}` : undefined}
                    >
                      📞 Call Now
                    </a>
                    <a
                      className={`b-talk ${number ? "" : "off"}`}
                      href={number ? `https://wa.me/${number}` : undefined}
                      target="_blank"
                      rel="noreferrer"
                    >
                      💬 Talk
                    </a>
                    <button type="button" className="b-enq" onClick={() => setEnquiry(cook)}>
                      ✉ Send Enquiry
                    </button>
                    <a
                      className="b-dir"
                      href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      📍 Direction
                    </a>
                    <button type="button" className="b-share" onClick={() => share(cook)}>
                      ⤴ Share
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {enquiry && (
          <EnquiryModal cook={enquiry} service={service} onClose={() => setEnquiry(null)} />
        )}
        {toast && <div className="sv-toast">{toast}</div>}
      </section>
    </main>
  );
}
