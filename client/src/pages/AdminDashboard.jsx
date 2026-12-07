import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { API_BASE, formatDate, formatMoney } from "../api";
import "./AdminDashboard.css";

const API = `${API_BASE}/api/admin`;

const sections = [
  { id: "overview", label: "Overview", icon: "📊" },
  { id: "cooks", label: "Cook Verification", icon: "👨‍🍳" },
  { id: "users", label: "Manage Users", icon: "👥" },
  { id: "foods", label: "Manage Food", icon: "🍱" },
  { id: "orders", label: "Manage Orders", icon: "🛵" },
  { id: "subscriptions", label: "Subscriptions", icon: "🔁" },
  { id: "complaints", label: "Complaints", icon: "📨" },
  { id: "categories", label: "Categories & Cuisines", icon: "🏷️" },
  { id: "reviews", label: "Reviews", icon: "⭐" },
];

// Must match the Order / Subscription / Complaint models on the server
const ORDER_STATUSES = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const SUBSCRIPTION_STATUSES = [
  "Pending",
  "Active",
  "Completed",
  "Cancelled",
  "Rejected",
];

const COMPLAINT_STATUSES = ["Open", "In Review", "Resolved", "Rejected"];

const slug = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [active, setActive] = useState("overview");
  const [reloadKey, setReloadKey] = useState(0);
  const [stats, setStats] = useState({});
  const [data, setData] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [newCategory, setNewCategory] = useState({ type: "category", name: "" });
  const [editingComplaint, setEditingComplaint] = useState(null);

  const request = useCallback(
    async (path, options = {}) => {
      let response;

      try {
        response = await fetch(`${API}${path}`, {
          ...options,
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...options.headers,
          },
        });
      } catch {
        throw new Error("Cannot reach the server. Check that the backend is running.");
      }

      const result = await response.json().catch(() => ({}));

      if (response.status === 401) {
        navigate("/login?role=admin");
        throw new Error("Please login as admin.");
      }

      if (response.status === 403) {
        throw new Error("Access denied. Please login with an admin account.");
      }

      if (!response.ok) {
        throw new Error(result.error || result.message || "Request failed");
      }

      return result;
    },
    [navigate]
  );

  // Load the open section whenever it (or the reload counter) changes
  useEffect(() => {
    let current = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        if (active === "overview") {
          const result = await request("/stats");
          if (current) {
            setStats(result);
            setData([]);
          }
        } else {
          const result = await request(`/${active}`);
          if (current) setData(Array.isArray(result) ? result : []);
        }
      } catch (err) {
        if (current) {
          setError(err.message || "Could not load data");
          setData([]);
        }
      } finally {
        if (current) setLoading(false);
      }
    }

    load();
    return () => {
      current = false;
    };
  }, [active, reloadKey, request]);

  const refresh = () => setReloadKey((key) => key + 1);

  async function updateRecord(path, body, message) {
    setNotice("");
    setError("");

    try {
      await request(path, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setNotice(message);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteRecord(path, confirmText, message) {
    if (!window.confirm(confirmText)) return;

    setNotice("");
    setError("");

    try {
      await request(path, { method: "DELETE" });
      setNotice(message);
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function addCategory(event) {
    event.preventDefault();
    setNotice("");
    setError("");

    try {
      const result = await request("/categories", {
        method: "POST",
        body: JSON.stringify(newCategory),
      });
      setNotice(result.message || "Added");
      setNewCategory((previous) => ({ ...previous, name: "" }));
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  function renameCategory(item) {
    const name = window.prompt(`Rename ${item.type}:`, item.name);

    if (name === null || name.trim() === "" || name.trim() === item.name) return;

    updateRecord(`/categories/${item._id}`, { name: name.trim() }, "Name updated");
  }

  async function saveComplaint(event) {
    event.preventDefault();
    if (!editingComplaint) return;

    await updateRecord(
      `/complaints/${editingComplaint._id}`,
      {
        status: editingComplaint.status,
        adminResponse: editingComplaint.adminResponse,
      },
      "Complaint updated"
    );
    setEditingComplaint(null);
  }

  async function logout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: "POST",
        credentials: "include",
      });
    } finally {
      navigate("/login?role=admin");
    }
  }

  const filtered = data.filter((item) => {
    const text = [
      item.name,
      item.email,
      item.role,
      item.type,
      item.kitchenName,
      item.verificationStatus,
      item.status,
      item.category,
      item.title,
      item.subject,
      item._id,
      item.customer?.name,
      item.customer?.email,
      item.user?.name,
      item.user?.email,
      item.cook?.kitchenName,
      item.food?.name,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return text.includes(search.toLowerCase());
  });

  function changeSection(id) {
    setSearch("");
    setNotice("");
    setError("");
    setEditingComplaint(null);
    setActive(id);
  }

  function renderOverview() {
    const kpis = stats.kpis || {};

    const cards = [
      ["Total Users", stats.users ?? 0, "👥"],
      ["Registered Cooks", stats.cooks ?? 0, "👨‍🍳"],
      ["Food Items", stats.foods ?? 0, "🍱"],
      ["Total Orders", stats.orders ?? 0, "🛵"],
      ["Subscriptions", stats.subscriptions ?? 0, "🔁"],
      ["Pending Cooks", stats.pendingCooks ?? 0, "⏳"],
      ["Pending Subscriptions", stats.pendingSubscriptions ?? 0, "📥"],
      ["Open Complaints", stats.openComplaints ?? 0, "📨"],
      ["Delivered Order Revenue", formatMoney(stats.revenue), "💰"],
      ["Subscription Revenue", formatMoney(stats.subscriptionRevenue), "💳"],
    ];

    const kpiCards = [
      ["Registered Users", kpis.registeredUsers ?? 0, "🧑‍🤝‍🧑"],
      ["Active Subscriptions", kpis.activeSubscriptions ?? 0, "✅"],
      ["Order Conversion Rate", `${kpis.orderConversionRate ?? 0}%`, "🛒"],
      ["Cook Onboarding Rate", `${kpis.cookOnboardingRate ?? 0}%`, "👨‍🍳"],
      ["Monthly Active Users", kpis.monthlyActiveUsers ?? 0, "📅"],
      ["Customer Retention Rate", `${kpis.customerRetentionRate ?? 0}%`, "🔄"],
    ];

    return (
      <>
        <div className="admin-welcome">
          <div>
            <span className="admin-eyebrow">HOMEFEAST CONTROL CENTER</span>
            <h1>Admin Overview</h1>
            <p>
              Manage cooks, users, food listings, orders, subscriptions and
              complaints.
            </p>
          </div>
          <button className="admin-refresh" onClick={refresh}>
            ↻ Refresh
          </button>
        </div>

        <h3 className="admin-subheading">Key Performance Indicators</h3>
        <div className="admin-stat-grid">
          {kpiCards.map(([label, value, icon]) => (
            <article className="admin-stat-card admin-kpi-card" key={label}>
              <span className="admin-stat-icon">{icon}</span>
              <p>{label}</p>
              <h2>{value}</h2>
            </article>
          ))}
        </div>
        <p className="admin-kpi-note">
          Conversion = customers who ordered or subscribed. Onboarding =
          approved cooks out of all cook sign-ups. Active users = logged in or
          ordered in the last 30 days. Retention = buyers with 2 or more orders
          / subscriptions.
        </p>

        <h3 className="admin-subheading">Platform Summary</h3>
        <div className="admin-stat-grid">
          {cards.map(([label, value, icon]) => (
            <article className="admin-stat-card" key={label}>
              <span className="admin-stat-icon">{icon}</span>
              <p>{label}</p>
              <h2>{value}</h2>
            </article>
          ))}
        </div>

        <section className="admin-panel-card">
          <h2>Quick Actions</h2>
          <div className="admin-quick-actions">
            {sections.slice(1).map((section) => (
              <button key={section.id} onClick={() => changeSection(section.id)}>
                <span>{section.icon}</span>
                {section.label}
                <span>→</span>
              </button>
            ))}
          </div>
        </section>
      </>
    );
  }

  function renderCooks() {
    return (
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Cook / Kitchen</th>
              <th>Email</th>
              <th>City</th>
              <th>Verification</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((cook) => (
              <tr key={cook._id}>
                <td>
                  <strong>{cook.kitchenName || cook.user?.name || "Cook"}</strong>
                  <small>{cook.user?.name || "—"}</small>
                </td>
                <td>{cook.user?.email || "—"}</td>
                <td>{cook.city || "—"}</td>
                <td>
                  <span className={`admin-status ${cook.verificationStatus}`}>
                    {cook.verificationStatus || "pending"}
                  </span>
                </td>
                <td className="admin-actions">
                  <button
                    className="admin-btn approve"
                    onClick={() =>
                      updateRecord(
                        `/cooks/${cook._id}/verification`,
                        { status: "approved" },
                        "Cook approved"
                      )
                    }
                  >
                    Approve
                  </button>
                  <button
                    className="admin-btn reject"
                    onClick={() =>
                      updateRecord(
                        `/cooks/${cook._id}/verification`,
                        { status: "rejected" },
                        "Cook rejected"
                      )
                    }
                  >
                    Reject
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderUsers() {
    return (
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Account</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((user) => (
              <tr key={user._id}>
                <td>{user.name || "—"}</td>
                <td>{user.email}</td>
                <td>
                  <span className="admin-role">{user.role}</span>
                </td>
                <td>{user.isActive ? "Active" : "Inactive"}</td>
                <td>
                  {user.role === "admin" ? (
                    <span>Protected admin</span>
                  ) : (
                    <button
                      className={`admin-btn ${user.isActive ? "reject" : "approve"}`}
                      onClick={() =>
                        updateRecord(
                          `/users/${user._id}/status`,
                          { isActive: !user.isActive },
                          "User account status updated"
                        )
                      }
                    >
                      {user.isActive ? "Deactivate" : "Activate"}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderFoods() {
    return (
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Food</th>
              <th>Category</th>
              <th>Price</th>
              <th>Cook</th>
              <th>Availability</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((food) => (
              <tr key={food._id}>
                <td>
                  <strong>{food.name}</strong>
                  <small>{food.description || ""}</small>
                </td>
                <td>
                  {food.category || "—"}
                  <small>{food.cuisine || ""}</small>
                </td>
                <td>{formatMoney(food.price)}</td>
                <td>{food.cook?.kitchenName || food.cook?.user?.name || "—"}</td>
                <td>{food.isAvailable ? "Available" : "Unavailable"}</td>
                <td>
                  <button
                    className={`admin-btn ${food.isAvailable ? "reject" : "approve"}`}
                    onClick={() =>
                      updateRecord(
                        `/foods/${food._id}/status`,
                        { isAvailable: !food.isAvailable },
                        "Food availability updated"
                      )
                    }
                  >
                    {food.isAvailable ? "Disable" : "Enable"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderOrders() {
    return (
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Order ID</th>
              <th>Customer</th>
              <th>Cook</th>
              <th>Food</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Update</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((order) => (
              <tr key={order._id}>
                <td>#{String(order._id).slice(-7)}</td>
                <td>{order.customer?.name || order.customer?.email || "—"}</td>
                <td>{order.cook?.kitchenName || order.cook?.user?.name || "—"}</td>
                <td>{order.food?.name || "—"}</td>
                <td>{formatMoney(order.totalAmount)}</td>
                <td>
                  <span className={`admin-status ${slug(order.status)}`}>
                    {order.status}
                  </span>
                </td>
                <td>
                  <select
                    value={order.status}
                    onChange={(e) =>
                      updateRecord(
                        `/orders/${order._id}/status`,
                        { status: e.target.value },
                        "Order status updated"
                      )
                    }
                  >
                    {ORDER_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderSubscriptions() {
    return (
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID</th>
              <th>Customer</th>
              <th>Cook</th>
              <th>Food / Plan</th>
              <th>Period</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Update</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((sub) => (
              <tr key={sub._id}>
                <td>#{String(sub._id).slice(-7)}</td>
                <td>{sub.customer?.name || sub.customer?.email || "—"}</td>
                <td>{sub.cook?.kitchenName || sub.cook?.user?.name || "—"}</td>
                <td>
                  {sub.food?.name || "—"}
                  <small>
                    {sub.plan} · Qty {sub.quantity}
                  </small>
                </td>
                <td>
                  {formatDate(sub.startDate)}
                  <small>to {formatDate(sub.endDate)}</small>
                </td>
                <td>{formatMoney(sub.totalAmount)}</td>
                <td>
                  <span className={`admin-status ${slug(sub.status)}`}>
                    {sub.status}
                  </span>
                </td>
                <td>
                  <select
                    value={sub.status}
                    onChange={(e) =>
                      updateRecord(
                        `/subscriptions/${sub._id}/status`,
                        { status: e.target.value },
                        "Subscription status updated"
                      )
                    }
                  >
                    {SUBSCRIPTION_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  function renderComplaints() {
    return (
      <>
        {editingComplaint && (
          <form className="admin-panel-card admin-complaint-form" onSubmit={saveComplaint}>
            <h2>Handle complaint: {editingComplaint.subject}</h2>
            <p className="admin-complaint-text">{editingComplaint.description}</p>

            <label>
              Status
              <select
                value={editingComplaint.status}
                onChange={(e) =>
                  setEditingComplaint({ ...editingComplaint, status: e.target.value })
                }
              >
                {COMPLAINT_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Response to customer
              <textarea
                rows="4"
                maxLength={2000}
                value={editingComplaint.adminResponse}
                onChange={(e) =>
                  setEditingComplaint({
                    ...editingComplaint,
                    adminResponse: e.target.value,
                  })
                }
                placeholder="Explain the decision or the action taken..."
              />
            </label>

            <div className="admin-actions">
              <button className="admin-btn approve" type="submit">
                Save
              </button>
              <button
                className="admin-btn reject"
                type="button"
                onClick={() => setEditingComplaint(null)}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Customer</th>
                <th>Against</th>
                <th>Complaint</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item._id}>
                  <td>{formatDate(item.createdAt)}</td>
                  <td>
                    {item.customer?.name || "—"}
                    <small>{item.customer?.email || ""}</small>
                  </td>
                  <td>
                    {item.cook?.kitchenName || "—"}
                    <small>
                      {item.order?.food?.name || item.subscription?.food?.name || ""}
                    </small>
                  </td>
                  <td className="admin-complaint-cell">
                    <strong>{item.subject}</strong>
                    <small>{item.description}</small>
                    {item.adminResponse && (
                      <small>
                        <em>Response: {item.adminResponse}</em>
                      </small>
                    )}
                  </td>
                  <td>
                    <span className={`admin-status ${slug(item.status)}`}>
                      {item.status}
                    </span>
                  </td>
                  <td>
                    <button
                      className="admin-btn approve"
                      onClick={() =>
                        setEditingComplaint({
                          _id: item._id,
                          subject: item.subject,
                          description: item.description,
                          status: item.status,
                          adminResponse: item.adminResponse || "",
                        })
                      }
                    >
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  function renderCategories() {
    return (
      <>
        <form className="admin-panel-card admin-category-form" onSubmit={addCategory}>
          <h2>Add new</h2>
          <div className="admin-category-row">
            <select
              value={newCategory.type}
              onChange={(e) =>
                setNewCategory({ ...newCategory, type: e.target.value })
              }
              aria-label="Type"
            >
              <option value="category">Food category</option>
              <option value="cuisine">Cuisine</option>
            </select>
            <input
              value={newCategory.name}
              onChange={(e) =>
                setNewCategory({ ...newCategory, name: e.target.value })
              }
              placeholder={
                newCategory.type === "cuisine"
                  ? "e.g. Gujarati"
                  : "e.g. Brunch"
              }
              minLength={2}
              maxLength={40}
              required
            />
            <button className="admin-btn approve" type="submit">
              Add
            </button>
          </div>
        </form>

        <div className="admin-table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Used by</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item._id}>
                  <td>
                    <strong>{item.name}</strong>
                  </td>
                  <td>
                    <span className="admin-role">{item.type}</span>
                  </td>
                  <td>{item.usageCount} dish(es)</td>
                  <td>{item.isActive ? "Active" : "Inactive"}</td>
                  <td className="admin-actions">
                    <button className="admin-btn approve" onClick={() => renameCategory(item)}>
                      Rename
                    </button>
                    <button
                      className={`admin-btn ${item.isActive ? "reject" : "approve"}`}
                      onClick={() =>
                        updateRecord(
                          `/categories/${item._id}`,
                          { isActive: !item.isActive },
                          item.isActive ? "Deactivated" : "Activated"
                        )
                      }
                    >
                      {item.isActive ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      className="admin-btn reject"
                      onClick={() =>
                        deleteRecord(
                          `/categories/${item._id}`,
                          `Delete "${item.name}"?`,
                          "Deleted"
                        )
                      }
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  }

  function renderReviews() {
    return (
      <div className="admin-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Cook</th>
              <th>Food</th>
              <th>Rating</th>
              <th>Comment</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((review) => (
              <tr key={review._id}>
                <td>{review.customer?.name || "—"}</td>
                <td>{review.cook?.kitchenName || "—"}</td>
                <td>{review.food?.name || "—"}</td>
                <td>⭐ {review.rating ?? "—"}/5</td>
                <td>{review.comment || "—"}</td>
                <td>
                  <button
                    className="admin-btn reject"
                    onClick={() =>
                      deleteRecord(
                        `/reviews/${review._id}`,
                        "Delete this review permanently?",
                        "Review deleted successfully"
                      )
                    }
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const title = sections.find((item) => item.id === active)?.label || "Overview";

  return (
    <main className="admin-layout">
      <aside className="admin-sidebar">
        <div className="admin-brand">
          🍲 <span>HomeFeast</span>
          <small>ADMIN</small>
        </div>

        <p className="admin-menu-label">MANAGEMENT</p>
        {sections.map((section) => (
          <button
            key={section.id}
            className={`admin-nav-item ${active === section.id ? "active" : ""}`}
            onClick={() => changeSection(section.id)}
          >
            <span>{section.icon}</span>
            {section.label}
          </button>
        ))}

        <div className="admin-sidebar-bottom">
          <button className="admin-nav-item" onClick={() => navigate("/")}>
            <span>🏠</span> View Website
          </button>
          <button className="admin-nav-item admin-logout" onClick={logout}>
            <span>↪</span> Logout
          </button>
        </div>
      </aside>

      <section className="admin-main">
        <header className="admin-topbar">
          <div>
            <span>HomeFeast / Admin</span>
            <h2>{title}</h2>
          </div>
          <div className="admin-profile">
            <span className="admin-avatar">A</span>
            <div>
              <strong>Administrator</strong>
              <small>Full access</small>
            </div>
          </div>
        </header>

        <div className="admin-content">
          {error && <div className="admin-alert error">{error}</div>}
          {notice && <div className="admin-alert success">{notice}</div>}

          {active !== "overview" && (
            <div className="admin-list-heading">
              <div>
                <h1>{title}</h1>
                <p>View and manage HomeFeast records.</p>
              </div>
              <input
                className="admin-search"
                placeholder="Search records..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}

          {loading ? (
            <div className="admin-empty">Loading data...</div>
          ) : error && active === "overview" ? (
            <div className="admin-empty">
              Dashboard data could not be loaded. Check the backend logs.
            </div>
          ) : (
            <>
              {active === "overview" && renderOverview()}
              {active === "cooks" && renderCooks()}
              {active === "users" && renderUsers()}
              {active === "foods" && renderFoods()}
              {active === "orders" && renderOrders()}
              {active === "subscriptions" && renderSubscriptions()}
              {active === "complaints" && renderComplaints()}
              {active === "categories" && renderCategories()}
              {active === "reviews" && renderReviews()}

              {active !== "overview" && filtered.length === 0 && (
                <div className="admin-empty">
                  No records found. They will appear here once data is added.
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
