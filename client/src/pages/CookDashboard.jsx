import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, formatMoney } from "../api";
import KitchenProfileForm from "./cook/KitchenProfileForm";
import SubscriptionRequests from "./cook/SubscriptionRequests";
import Earnings from "./cook/Earnings";
import "./CookDashboard.css";

const DEFAULT_CATEGORIES = ["Breakfast", "Lunch", "Dinner", "Snacks", "Dessert"];

const SERVICE_OPTIONS = [
  ["tiffin", "🍱 Tiffin / Home Service"],
  ["catering", "🍛 Catering Service"],
  ["chef", "👩‍🍳 Home Chef Service"],
];

const SERVICE_LABELS = {
  tiffin: "Tiffin",
  catering: "Catering",
  chef: "Home Chef",
};

const EMPTY_FORM = {
  serviceType: "tiffin",
  minQuantity: "1",
  name: "",
  description: "",
  category: "Lunch",
  mealType: "Veg",
  cuisine: "Indian",
  price: "",
  image: "",
  deliveryTime: "",
  availablePlans: ["Daily"],
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
  addOns: "",
};

// "Extra roti +10" -> { name: "Extra roti", extraPrice: 10 }
function parseAddOns(text) {
  return String(text || "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^(.*?)\s*(?:[+=:]\s*₹?\s*(\d+(?:\.\d+)?))?$/);
      return {
        name: (match?.[1] || line).trim(),
        extraPrice: Number(match?.[2] || 0),
      };
    })
    .filter((option) => option.name);
}

const TABS = [
  ["orders", "Orders & Bookings"],
  ["subscriptions", "Subscription Requests"],
  ["menu", "My Menu"],
  ["profile", "Kitchen Profile"],
  ["earnings", "Earnings"],
];

const VERIFICATION_NOTES = {
  pending:
    "Your kitchen is waiting for admin approval. Customers cannot see your meals until you are approved.",
  rejected:
    "Your kitchen registration was rejected by the admin. Contact support for help.",
};

function formatDateTime(date) {
  if (!date) return "Date unavailable";

  return new Date(date).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function CookDashboard() {
  const [tab, setTab] = useState("orders");
  const [reloadKey, setReloadKey] = useState(0);

  const [profile, setProfile] = useState(null);
  const [foods, setFoods] = useState([]);
  const [orders, setOrders] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [taxonomy, setTaxonomy] = useState({
    categories: DEFAULT_CATEGORIES,
    cuisines: ["Indian"],
  });

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [showFoodForm, setShowFoodForm] = useState(false);
  const [menuService, setMenuService] = useState("all");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  // Categories and cuisines managed by the admin
  useEffect(() => {
    let active = true;

    apiRequest("/api/categories")
      .then((data) => {
        if (!active) return;
        setTaxonomy({
          categories: data.categories?.length
            ? data.categories
            : DEFAULT_CATEGORIES,
          cuisines: data.cuisines?.length ? data.cuisines : ["Indian"],
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Profile, menu, orders and subscription requests
  useEffect(() => {
    let active = true;

    async function loadAll() {
      try {
        const [profileData, foodData, orderData, subData] = await Promise.all([
          apiRequest("/dashboard/cook/profile"),
          apiRequest("/dashboard/cook/foods"),
          apiRequest("/dashboard/cook/orders"),
          apiRequest("/dashboard/cook/subscriptions"),
        ]);

        if (!active) return;

        setProfile(profileData.profile);
        setFoods(foodData.foods || []);
        setOrders(orderData.orders || []);
        setSubscriptions(subData.subscriptions || []);
        setError("");
        setNeedsLogin(false);
      } catch (err) {
        if (!active) return;
        setError(err.message || "Dashboard could not be loaded.");
        setNeedsLogin(err.status === 401 || err.status === 403);
      } finally {
        if (active) setLoading(false);
      }
    }

    loadAll();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const refresh = () => setReloadKey((key) => key + 1);

  function clearAlerts() {
    setMessage("");
    setError("");
    setNeedsLogin(false);
  }

  function changeTab(next) {
    clearAlerts();
    setTab(next);
  }

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function handleServiceChange(event) {
    const serviceType = event.target.value;

    setForm((previous) => ({
      ...previous,
      serviceType,
      minQuantity:
        serviceType === "catering"
          ? previous.minQuantity === "1" ? "20" : previous.minQuantity
          : "1",
    }));
  }

  function handlePlanChange(event) {
    const { value, checked } = event.target;

    setForm((previous) => ({
      ...previous,
      availablePlans: checked
        ? [...previous.availablePlans, value]
        : previous.availablePlans.filter((plan) => plan !== value),
    }));
  }

  function openAddForm(service) {
    const picked = ["tiffin", "catering", "chef"].includes(service) ? service : null;
    clearAlerts();
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      serviceType: picked || (menuService !== "all" ? menuService : "tiffin"),
      minQuantity: (picked || menuService) === "catering" ? "20" : "1",
      category: taxonomy.categories[0] || "Lunch",
      cuisine: taxonomy.cuisines.includes("Indian")
        ? "Indian"
        : taxonomy.cuisines[0] || "Indian",
      availablePlans: ["Daily"],
    });
    setShowFoodForm(true);
  }

  function openEditForm(food) {
    clearAlerts();
    setEditingId(food._id);
    setForm({
      serviceType: food.serviceType || "tiffin",
      minQuantity: String(food.minQuantity || 1),
      name: food.name || "",
      description: food.description || "",
      category: food.category || "Lunch",
      mealType: food.mealType || "Veg",
      cuisine: food.cuisine || "Indian",
      price: String(food.price ?? ""),
      image: food.image || "",
      deliveryTime: food.deliveryTime || "",
      availablePlans: food.availablePlans?.length
        ? [...food.availablePlans]
        : ["Daily"],
      calories: food.nutrition?.calories ? String(food.nutrition.calories) : "",
      protein: food.nutrition?.protein ? String(food.nutrition.protein) : "",
      carbs: food.nutrition?.carbs ? String(food.nutrition.carbs) : "",
      fat: food.nutrition?.fat ? String(food.nutrition.fat) : "",
      addOns: (food.customizationOptions || [])
        .map((option) =>
          option.extraPrice ? `${option.name} +${option.extraPrice}` : option.name
        )
        .join("\n"),
    });
    setShowFoodForm(true);
    document.getElementById("cook-food-form")?.scrollIntoView({
      behavior: "smooth",
    });
  }

  function closeFoodForm() {
    setShowFoodForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSaveFood(event) {
    event.preventDefault();
    clearAlerts();

    if (form.serviceType === "tiffin" && form.availablePlans.length === 0) {
      setError("Select at least one meal plan.");
      return;
    }

    setSaving(true);

    try {
      const data = await apiRequest(
        editingId
          ? `/dashboard/cook/foods/${editingId}`
          : "/dashboard/cook/foods",
        {
          method: editingId ? "PUT" : "POST",
          body: JSON.stringify({
            ...form,
            price: Number(form.price),
            minQuantity: Number(form.minQuantity) || 1,
            nutrition: {
              calories: Number(form.calories) || 0,
              protein: Number(form.protein) || 0,
              carbs: Number(form.carbs) || 0,
              fat: Number(form.fat) || 0,
            },
            customizationOptions: parseAddOns(form.addOns),
          }),
        }
      );

      setMessage(data.message || "Food saved.");
      closeFoodForm();
      refresh();
    } catch (err) {
      setError(err.message || "Food could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(food) {
    clearAlerts();

    try {
      const data = await apiRequest(
        `/dashboard/cook/foods/${food._id}/availability`,
        {
          method: "PATCH",
          body: JSON.stringify({ isAvailable: !food.isAvailable }),
        }
      );

      setMessage(data.message || "Food availability updated.");
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteFood(food) {
    if (!window.confirm(`Delete "${food.name}" from your menu?`)) return;

    clearAlerts();

    try {
      const data = await apiRequest(`/dashboard/cook/foods/${food._id}`, {
        method: "DELETE",
      });

      setMessage(data.message || "Food deleted.");
      if (editingId === food._id) closeFoodForm();
      refresh();
    } catch (err) {
      setError(err.message);
    }
  }

  async function updateOrderStatus(orderId, status) {
    clearAlerts();
    setUpdatingId(orderId);

    try {
      const data = await apiRequest(`/dashboard/cook/orders/${orderId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });

      setMessage(data.message || "Order updated.");
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId("");
    }
  }

  async function respondToSubscription(id, status) {
    clearAlerts();
    setUpdatingId(id);

    try {
      const data = await apiRequest(
        `/dashboard/cook/subscriptions/${id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status }),
        }
      );

      setMessage(data.message || "Request updated.");
      refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId("");
    }
  }

  const pendingSubscriptions = subscriptions.filter(
    (sub) => sub.status === "Pending"
  ).length;

  // Keep a saved category / cuisine selectable while editing an older dish
  const categoryOptions = [
    ...new Set([...taxonomy.categories, form.category].filter(Boolean)),
  ];
  const cuisineOptions = [
    ...new Set([...taxonomy.cuisines, form.cuisine].filter(Boolean)),
  ];

  return (
    <main className="cook-dashboard">
      <header className="cook-dashboard-header">
        <div>
          <p className="cook-eyebrow">HOMEFEAST PARTNER</p>
          <h1>{profile?.kitchenName || "My Kitchen Dashboard"}</h1>
          <p>
            Manage your profile, menu, orders, subscription requests and
            earnings.
          </p>
        </div>

        <button
          type="button"
          className="cook-refresh-button"
          onClick={refresh}
        >
          Refresh Dashboard
        </button>
      </header>

      {profile && VERIFICATION_NOTES[profile.verificationStatus] && (
        <div className="cook-alert cook-alert-warning">
          {VERIFICATION_NOTES[profile.verificationStatus]}
        </div>
      )}

      {profile && profile.isAvailable === false && (
        <div className="cook-alert cook-alert-warning">
          Your kitchen is paused, so customers cannot order. Turn it on in
          Kitchen Profile.
        </div>
      )}

      {message && <div className="cook-alert cook-alert-success">{message}</div>}

      {error && (
        <div className="cook-alert cook-alert-error">
          {error}{" "}
          {needsLogin && <Link to="/login?role=cook">Login as cook →</Link>}
        </div>
      )}

      <section className="cook-stats">
        <article className="cook-stat-card">
          <span>Total Food Items</span>
          <strong>{foods.length}</strong>
        </article>

        <article className="cook-stat-card">
          <span>New Orders</span>
          <strong>
            {orders.filter((order) => order.status === "Placed").length}
          </strong>
        </article>

        <article className="cook-stat-card">
          <span>Subscription Requests</span>
          <strong>{pendingSubscriptions}</strong>
        </article>

        <article className="cook-stat-card">
          <span>Total Orders</span>
          <strong>{orders.length}</strong>
        </article>
      </section>

      <nav className="cook-tabs" aria-label="Cook dashboard sections">
        {TABS.map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-pressed={tab === id}
            onClick={() => changeTab(id)}
          >
            {label}
            {id === "subscriptions" && pendingSubscriptions > 0
              ? ` (${pendingSubscriptions})`
              : ""}
          </button>
        ))}
      </nav>

      {/* CUSTOMER ORDERS */}
      {tab === "orders" && (
        <section className="cook-section">
          <div className="cook-section-heading">
            <div>
              <h2>Customer Orders</h2>
              <p>Check new orders and update their status.</p>
            </div>
          </div>

          {loading ? (
            <p className="cook-empty-state">Loading orders...</p>
          ) : orders.length === 0 ? (
            <div className="cook-empty-state">
              <h3>No orders found</h3>
              <p>When a customer places an order, it will appear here.</p>
            </div>
          ) : (
            <div className="cook-orders-grid">
              {orders.map((order) => (
                <article className="cook-order-card" key={order._id}>
                  <div className="cook-order-top">
                    <div>
                      <span className="cook-order-label">ORDER ID</span>
                      <strong>{order._id}</strong>
                    </div>

                    <span
                      className={`cook-order-status cook-status-${String(
                        order.status || "Placed"
                      )
                        .toLowerCase()
                        .replace(/\s+/g, "-")}`}
                    >
                      {order.status || "Placed"}
                    </span>
                  </div>

                  <div className="cook-order-details">
                    {order.items?.some((item) => (item.serviceType || "tiffin") !== "tiffin") && (
                      <p>
                        <strong>Booking:</strong>{" "}
                        {order.items.some((item) => item.serviceType === "catering")
                          ? "Catering"
                          : "Home Chef"}
                      </p>
                    )}
                    <p>
                      <strong>Food:</strong>{" "}
                      {order.items?.length
                        ? order.items
                            .map((item) => `${item.food?.name || "Food item"} × ${item.quantity}`)
                            .join(", ")
                        : order.food?.name || "Food item"}
                    </p>
                    <p>
                      <strong>Customer:</strong>{" "}
                      {order.customer?.name || order.customer?.email || "Customer"}
                    </p>
                    {order.customer?.phone && (
                      <p>
                        <strong>Phone:</strong> {order.customer.phone}
                      </p>
                    )}
                    {order.customer?.email && (
                      <p>
                        <strong>Email:</strong> {order.customer.email}
                      </p>
                    )}
                    <p>
                      <strong>Quantity:</strong> {order.quantity}
                    </p>
                    {order.eventDate ? (
                      <p>
                        <strong>Event date:</strong>{" "}
                        {new Date(order.eventDate).toLocaleDateString("en-IN", { dateStyle: "medium" })}
                      </p>
                    ) : (
                      <p>
                        <strong>Plan:</strong> {order.plan || "Daily"}
                      </p>
                    )}
                    <p>
                      <strong>Total:</strong> {formatMoney(order.totalAmount)}
                    </p>
                    <p>
                      <strong>Delivery Address:</strong>{" "}
                      {order.deliveryAddress || "Not provided"}
                    </p>
                    <p>
                      <strong>Ordered On:</strong> {formatDateTime(order.createdAt)}
                    </p>
                  </div>

                  {order.status === "Placed" && (
                    <div className="cook-order-actions">
                      <button
                        type="button"
                        className="cook-accept-button"
                        disabled={updatingId === order._id}
                        onClick={() => updateOrderStatus(order._id, "Accepted")}
                      >
                        {updatingId === order._id ? "Updating..." : "Accept Order"}
                      </button>

                      <button
                        type="button"
                        className="cook-reject-button"
                        disabled={updatingId === order._id}
                        onClick={() => updateOrderStatus(order._id, "Cancelled")}
                      >
                        Reject Order
                      </button>
                    </div>
                  )}

                  {order.status === "Accepted" && (
                    <button
                      type="button"
                      className="cook-accept-button"
                      disabled={updatingId === order._id}
                      onClick={() => updateOrderStatus(order._id, "Preparing")}
                    >
                      {updatingId === order._id ? "Updating..." : "Start Preparing"}
                    </button>
                  )}

                  {order.status === "Preparing" && (
                    <button
                      type="button"
                      className="cook-accept-button"
                      disabled={updatingId === order._id}
                      onClick={() =>
                        updateOrderStatus(order._id, "Out for Delivery")
                      }
                    >
                      {updatingId === order._id ? "Updating..." : "Out for Delivery"}
                    </button>
                  )}

                  {order.status === "Out for Delivery" && (
                    <button
                      type="button"
                      className="cook-accept-button"
                      disabled={updatingId === order._id}
                      onClick={() => updateOrderStatus(order._id, "Delivered")}
                    >
                      {updatingId === order._id ? "Updating..." : "Mark Delivered"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SUBSCRIPTION REQUESTS */}
      {tab === "subscriptions" && (
        <section className="cook-section">
          <div className="cook-section-heading">
            <div>
              <h2>Subscription Requests</h2>
              <p>Accept or reject daily, weekly and monthly meal plans.</p>
            </div>
          </div>

          <SubscriptionRequests
            subscriptions={subscriptions}
            loading={loading}
            updatingId={updatingId}
            onRespond={respondToSubscription}
          />
        </section>
      )}

      {/* MENU */}
      {tab === "menu" && (
        <>
          <section className="cook-section" id="cook-food-form">
            <div className="cook-section-heading">
              <div>
                <h2>{editingId ? "Edit Food Item" : "Add Food Item"}</h2>
                <p>
                  {editingId
                    ? "Update the price, plans and details of this dish."
                    : "Add a new dish with its price and meal plans."}
                </p>
              </div>

              <button
                type="button"
                className="add-food-toggle-button"
                onClick={() => (showFoodForm ? closeFoodForm() : openAddForm())}
              >
                {showFoodForm ? "✕ Close Form" : "+ Add Food Item"}
              </button>
            </div>

            <div className="cook-quick-add">
              <span>Quick add:</span>
              <button type="button" onClick={() => openAddForm("catering")}>
                🍛 Catering Menu
              </button>
              <button type="button" onClick={() => openAddForm("chef")}>
                👩‍🍳 Chef Menu
              </button>
              <button type="button" onClick={() => openAddForm("tiffin")}>
                🍱 Tiffin Menu
              </button>
            </div>

            {showFoodForm && (
              <form className="cook-food-form" onSubmit={handleSaveFood}>
                <div className="cook-form-grid">
                  <label>
                    Service *
                    <select
                      name="serviceType"
                      value={form.serviceType}
                      onChange={handleServiceChange}
                    >
                      {SERVICE_OPTIONS.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Food Name *
                    <input
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      placeholder="e.g. Chicken Tandoori"
                      maxLength={100}
                      required
                    />
                  </label>

                  <label>
                    {form.serviceType === "catering"
                      ? "Price per plate (₹) *"
                      : form.serviceType === "chef"
                        ? "Price per dish / serving (₹) *"
                        : "Price per serving (₹) *"}
                    <input
                      name="price"
                      type="number"
                      min="1"
                      value={form.price}
                      onChange={handleChange}
                      placeholder="Enter price"
                      required
                    />
                  </label>

                  {form.serviceType === "catering" && (
                    <label>
                      Minimum order (plates) *
                      <input
                        name="minQuantity"
                        type="number"
                        min="1"
                        max="1000"
                        value={form.minQuantity}
                        onChange={handleChange}
                        required
                      />
                    </label>
                  )}

                  <label>
                    Category *
                    <select
                      name="category"
                      value={form.category}
                      onChange={handleChange}
                    >
                      {categoryOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Meal Type *
                    <select
                      name="mealType"
                      value={form.mealType}
                      onChange={handleChange}
                    >
                      <option value="Veg">Veg</option>
                      <option value="Non-Veg">Non-Veg</option>
                      <option value="Vegan">Vegan</option>
                    </select>
                  </label>

                  <label>
                    Cuisine
                    <select
                      name="cuisine"
                      value={form.cuisine}
                      onChange={handleChange}
                    >
                      {cuisineOptions.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Delivery Time
                    <input
                      name="deliveryTime"
                      value={form.deliveryTime}
                      onChange={handleChange}
                      placeholder="e.g. 12:30 PM - 1:30 PM"
                      maxLength={60}
                    />
                  </label>

                  <label>
                    Food Image URL
                    <input
                      name="image"
                      type="url"
                      value={form.image}
                      onChange={handleChange}
                      placeholder="https://example.com/food.jpg"
                    />
                  </label>
                </div>

                <h4 className="cook-form-subtitle">Nutrition per serving</h4>
                <div className="cook-form-grid">
                  {[
                    ["calories", "Calories (kcal)"],
                    ["protein", "Protein (g)"],
                    ["carbs", "Carbs (g)"],
                    ["fat", "Fat (g)"],
                  ].map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        name={key}
                        type="number"
                        min="0"
                        step="any"
                        value={form[key]}
                        onChange={handleChange}
                        placeholder="0"
                      />
                    </label>
                  ))}
                </div>

                <label className="cook-description-label">
                  Meal customization add-ons
                  <textarea
                    name="addOns"
                    value={form.addOns}
                    onChange={handleChange}
                    placeholder={"One per line, e.g.\nExtra roti +10\nLess spicy\nNo onion"}
                    rows="3"
                  />
                </label>

                <label className="cook-description-label">
                  Description *
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    placeholder="Describe your food item..."
                    rows="3"
                    maxLength={1000}
                    required
                  />
                </label>

                {form.serviceType !== "tiffin" && (
                  <p className="cook-hint">
                    {form.serviceType === "catering"
                      ? "Catering is a one-time bulk booking. The customer picks the number of plates (at least the minimum) and the event date."
                      : "Chef service is a one-time booking. The customer picks the quantity and the date."}
                  </p>
                )}

                {form.serviceType === "tiffin" && (
                <fieldset className="cook-plans-fieldset">
                  <legend>Available Plans *</legend>

                  {["Daily", "Weekly", "Monthly"].map((plan) => (
                    <label className="cook-plan-option" key={plan}>
                      <input
                        type="checkbox"
                        value={plan}
                        checked={form.availablePlans.includes(plan)}
                        onChange={handlePlanChange}
                      />
                      {plan}
                    </label>
                  ))}
                </fieldset>
                )}

                <button className="add-food-button" type="submit" disabled={saving}>
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Food Item"
                      : "Save Food Item"}
                </button>
              </form>
            )}
          </section>

          <section className="cook-section">
            <div className="cook-section-heading">
              <div>
                <h2>My Food Menu</h2>
                <p>Edit, hide or remove your existing food items.</p>
              </div>
            </div>

            <div className="cook-service-tabs" role="tablist" aria-label="Menu service">
              {[["all", "All"], ...Object.entries(SERVICE_LABELS)].map(([key, label]) => (
                <button
                  type="button"
                  key={key}
                  className={menuService === key ? "active" : ""}
                  onClick={() => setMenuService(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {loading ? (
              <p className="cook-empty-state">Loading food menu...</p>
            ) : foods.length === 0 ? (
              <div className="cook-empty-state">
                <h3>No food items yet</h3>
                <p>Click Add Food Item to add your first dish.</p>
              </div>
            ) : (
              <div className="cook-food-grid">
                {foods
                  .filter(
                    (food) =>
                      menuService === "all" ||
                      (food.serviceType || "tiffin") === menuService
                  )
                  .map((food) => (
                  <article className="cook-food-card" key={food._id}>
                    {food.image ? (
                      <img
                        className="cook-food-image"
                        src={food.image}
                        alt={food.name}
                      />
                    ) : (
                      <div className="cook-food-image cook-food-image-placeholder">
                        No Image
                      </div>
                    )}

                    <div className="cook-food-content">
                      <div className="cook-food-title-row">
                        <h3>{food.name}</h3>
                        <span className="cook-food-price">
                          {formatMoney(food.price)}
                        </span>
                      </div>

                      <p className="cook-food-description">
                        {food.description || "No description available."}
                      </p>

                      <p className="cook-food-meta">
                        {food.category} · {food.mealType} · {food.cuisine}
                      </p>

                      <p className="cook-food-meta">
                        <strong>{SERVICE_LABELS[food.serviceType || "tiffin"]}</strong>
                        {food.serviceType === "catering"
                          ? ` · Min ${food.minQuantity || 1} plates`
                          : ""}
                      </p>

                      {(food.serviceType || "tiffin") === "tiffin" && (
                        <p className="cook-food-meta">
                          Plans: {(food.availablePlans || []).join(", ") || "Daily"}
                        </p>
                      )}

                      {food.nutrition?.calories > 0 && (
                        <p className="cook-food-meta">
                          🔥 {food.nutrition.calories} kcal · P {food.nutrition.protein}g · C {food.nutrition.carbs}g · F {food.nutrition.fat}g
                        </p>
                      )}

                      {food.deliveryTime && (
                        <p className="cook-food-meta">🕒 {food.deliveryTime}</p>
                      )}

                      <span
                        className={`food-status ${
                          food.isAvailable
                            ? "food-status-available"
                            : "food-status-unavailable"
                        }`}
                      >
                        {food.isAvailable ? "Available" : "Unavailable"}
                      </span>

                      <div className="cook-food-actions">
                        <button
                          type="button"
                          className="cook-availability-button"
                          onClick={() => openEditForm(food)}
                        >
                          ✏️ Edit
                        </button>
                        <button
                          type="button"
                          className="cook-availability-button"
                          onClick={() => toggleAvailability(food)}
                        >
                          {food.isAvailable ? "Make Unavailable" : "Make Available"}
                        </button>
                        <button
                          type="button"
                          className="cook-reject-button cook-delete-button"
                          onClick={() => deleteFood(food)}
                        >
                          🗑 Delete
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* KITCHEN PROFILE */}
      {tab === "profile" && (
        <section className="cook-section">
          <div className="cook-section-heading">
            <div>
              <h2>Kitchen Profile</h2>
              <p>
                Your profile, service area and delivery timings are shown to
                customers.
              </p>
            </div>
          </div>

          {profile ? (
            <KitchenProfileForm
              profile={profile}
              cuisineOptions={taxonomy.cuisines}
              onSaved={setProfile}
              onMessage={setMessage}
              onError={setError}
            />
          ) : (
            <p className="cook-empty-state">
              {loading ? "Loading profile..." : "Profile could not be loaded."}
            </p>
          )}
        </section>
      )}

      {/* EARNINGS */}
      {tab === "earnings" && (
        <section className="cook-section">
          <div className="cook-section-heading">
            <div>
              <h2>Orders &amp; Earnings</h2>
              <p>Track what you have earned from orders and subscriptions.</p>
            </div>
          </div>

          <Earnings reloadKey={reloadKey} />
        </section>
      )}
    </main>
  );
}

export default CookDashboard;
