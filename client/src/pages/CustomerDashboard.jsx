
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { apiRequest, formatDate, formatMoney, formatTime12 } from "../api";
import { addToCart, unitPrice, useCart } from "../cart";
import CartDrawer from "../components/CartDrawer";
import { NutritionTracker, Recommendations } from "../components/SmartTabs";
import "./CustomerDashboard.css";

const EMPTY_FILTERS = {
  search: "",
  category: "",
  mealType: "",
  cuisine: "",
  city: "",
  minPrice: "",
  maxPrice: "",
  plan: "",
  serviceType: "",
};

const SERVICE_TABS = [
  ["", "All Services"],
  ["tiffin", "🍱 Tiffin"],
  ["catering", "🍛 Catering"],
  ["chef", "👩‍🍳 Chef"],
];

const SERVICE_NAMES = { tiffin: "Tiffin", catering: "Catering", chef: "Home Chef" };

const EMPTY_COOK_FILTERS = {
  search: "",
  city: "",
  area: "",
  cuisine: "",
  mealType: "",
  plan: "",
};

const DEFAULT_CATEGORIES = ["Breakfast", "Lunch", "Dinner", "Snacks", "Dessert"];


const ORDER_NOTES = {
  Placed: "⏳ Request sent. Waiting for the cook to accept.",
  Accepted: "✅ Confirmed by the cook.",
  Preparing: "👨‍🍳 Your meal is being prepared.",
  "Out for Delivery": "🛵 Your meal is on the way.",
  Delivered: "🎉 Delivered. Enjoy your meal!",
  Cancelled: "❌ This order was cancelled.",
};

const SUBSCRIPTION_NOTES = {
  Pending: "⏳ Request sent. Waiting for the cook to accept.",
  Active: "✅ Confirmed by the cook. Your subscription is active.",
  Completed: "🎉 Subscription period completed.",
  Cancelled: "❌ This subscription was cancelled.",
  Rejected: "The cook could not accept this request. You can try another cook.",
};

function todayLocal() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function Stars({ value }) {
  const filled = Math.round(value || 0);

  return (
    <span aria-label={`${value || 0} out of 5`}>
      {"★".repeat(filled)}
      {"☆".repeat(5 - filled)}
    </span>
  );
}

function shortId(id) {
  return String(id || "").slice(-7).toUpperCase();
}

export default function CustomerDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const cookId = searchParams.get("cook") || "";

  const [tab, setTab] = useState("foods");

  const [taxonomy, setTaxonomy] = useState({
    categories: DEFAULT_CATEGORIES,
    cuisines: [],
  });

  const [foods, setFoods] = useState([]);
  const [filters, setFilters] = useState(() => {
    const wanted = searchParams.get("service") || "";
    return {
      ...EMPTY_FILTERS,
      serviceType: ["tiffin", "catering", "chef"].includes(wanted) ? wanted : "",
    };
  });

  const [cooks, setCooks] = useState([]);
  const [cookFilters, setCookFilters] = useState(EMPTY_COOK_FILTERS);
  const [cooksLoading, setCooksLoading] = useState(false);

  const [orders, setOrders] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [reloadKey, setReloadKey] = useState(0);

  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState("order");
  const [quantity, setQuantity] = useState(1);
  const [plan, setPlan] = useState("Daily");
  const [startDate, setStartDate] = useState(todayLocal());
  const [address, setAddress] = useState("");

  // Payment method
  const [chosenOptions, setChosenOptions] = useState([]);
  const [customNote, setCustomNote] = useState("");
  const [cartOpen, setCartOpen] = useState(false);
  const cart = useCart();

  const [reviewTarget, setReviewTarget] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const [complaintTarget, setComplaintTarget] = useState(null);
  const [complaintSubject, setComplaintSubject] = useState("");
  const [complaintText, setComplaintText] = useState("");

  const [confirmation, setConfirmation] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  function showError(err) {
    setError(err.message || "Something went wrong.");
    setNeedsLogin(err.status === 401);
  }

  function clearAlerts() {
    setError("");
    setMessage("");
    setNeedsLogin(false);
  }

  // ========================================
  // LOAD CATEGORIES AND CUISINES
  // ========================================

  useEffect(() => {
    let active = true;

    apiRequest("/api/categories")
      .then((data) => {
        if (!active) return;

        setTaxonomy({
          categories: data.categories?.length
            ? data.categories
            : DEFAULT_CATEGORIES,
          cuisines: data.cuisines || [],
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // ========================================
  // LOAD FOODS
  // ========================================

  useEffect(() => {
    if (tab !== "foods") return undefined;

    const controller = new AbortController();

    async function loadFoods() {
      setLoading(true);
      setError("");
      setNeedsLogin(false);

      try {
        const params = new URLSearchParams();

        Object.entries(filters).forEach(([key, value]) => {
          if (value.trim() !== "") {
            params.set(key, value.trim());
          }
        });

        if (cookId) params.set("cook", cookId);

        const data = await apiRequest(
          `/api/foods?${params.toString()}`,
          { signal: controller.signal }
        );

        setFoods(Array.isArray(data.foods) ? data.foods : []);
      } catch (err) {
        if (err.name !== "AbortError") {
          setFoods([]);
          setError(err.message || "Meals could not be loaded.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadFoods();

    return () => controller.abort();
  }, [filters, cookId, tab]);

  // ========================================
  // LOAD COOKS
  // ========================================

  useEffect(() => {
    if (tab !== "cooks") return undefined;

    const controller = new AbortController();

    async function loadCooks() {
      setCooksLoading(true);
      setError("");
      setNeedsLogin(false);

      try {
        const params = new URLSearchParams();

        Object.entries(cookFilters).forEach(([key, value]) => {
          if (value.trim() !== "") {
            params.set(key, value.trim());
          }
        });

        const data = await apiRequest(
          `/api/cooks?${params.toString()}`,
          { signal: controller.signal }
        );

        setCooks(Array.isArray(data.cooks) ? data.cooks : []);
      } catch (err) {
        if (err.name !== "AbortError") {
          setCooks([]);
          setError(err.message || "Cooks could not be loaded.");
        }
      } finally {
        if (!controller.signal.aborted) setCooksLoading(false);
      }
    }

    loadCooks();

    return () => controller.abort();
  }, [cookFilters, tab]);

  // ========================================
  // LOAD ORDER / SUBSCRIPTION / COMPLAINTS
  // ========================================

  useEffect(() => {
    if (!["orders", "subscriptions", "complaints"].includes(tab)) {
      return undefined;
    }

    let active = true;

    async function loadHistory() {
      setHistoryLoading(true);
      setError("");
      setNeedsLogin(false);

      try {
        if (tab === "orders") {
          const data = await apiRequest("/api/orders/my");

          if (active) setOrders(data.orders || []);
        } else if (tab === "subscriptions") {
          const data = await apiRequest("/api/subscriptions/my");

          if (active) setSubscriptions(data.subscriptions || []);
        } else {
          const data = await apiRequest("/api/complaints/my");

          if (active) setComplaints(data.complaints || []);
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Could not load your history.");
          setNeedsLogin(err.status === 401);
        }
      } finally {
        if (active) setHistoryLoading(false);
      }
    }

    loadHistory();

    return () => {
      active = false;
    };
  }, [tab, reloadKey]);

  // ========================================
  // FILTER FUNCTIONS
  // ========================================

  function changeFilter(key, value) {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function changeCookFilter(key, value) {
    setCookFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function changeTab(next) {
    clearAlerts();
    setTab(next);
  }

  // ========================================
  // OPEN ORDER / SUBSCRIPTION FORM
  // ========================================

  function openForm(food, action) {
    setSelected(food);
    setMode(action);
    setQuantity(food.serviceType === "catering" ? food.minQuantity || 1 : 1);
    setPlan(food.availablePlans?.[0] || "Daily");
    setAddress("");
    setChosenOptions([]);
    setCustomNote("");
    setStartDate(todayLocal());
    clearAlerts();
  }

  // ========================================
  // ADD TO CART / SUBSCRIBE
  // ========================================

  async function submitAction(event) {
    event.preventDefault();

    if (!selected) return;

    // ORDERS GO TO THE CART (cash on delivery at checkout)
    if (mode === "order") {
      const minQty = selected.serviceType === "catering" ? selected.minQuantity || 1 : 1;

      if ((Number(quantity) || 0) < minQty) {
        setError(`Minimum order for this item is ${minQty}.`);
        return;
      }

      const options = (selected.customizationOptions || []).filter((option) =>
        chosenOptions.includes(option.name)
      );

      addToCart({
        foodId: selected._id,
        name: selected.name,
        image: selected.image || "",
        cookName: selected.cook?.kitchenName || "Home Kitchen",
        price: selected.price,
        quantity: Number(quantity) || 1,
        serviceType: selected.serviceType || "tiffin",
        minQuantity: minQty,
        plan: (selected.serviceType || "tiffin") === "tiffin" ? plan : "Daily",
        options,
        note: customNote.trim(),
        calories: selected.nutrition?.calories || 0,
      });

      setSelected(null);
      setCartOpen(true);
      return;
    }

    // SUBSCRIPTION REQUEST
    setSaving(true);
    clearAlerts();

    try {
      const data = await apiRequest("/api/subscriptions", {
        method: "POST",
        body: JSON.stringify({
          foodId: selected._id,
          quantity: Number(quantity),
          plan,
          deliveryAddress: address.trim(),
          paymentMethod: "COD",
          startDate,
        }),
      });

      const record = data.subscription;

      setConfirmation({
        type: "Subscription request",
        id: record?._id,
        food: selected.name,
        cook: selected.cook?.kitchenName || "the cook",
        total: record?.totalAmount,
        status: record?.status,
      });

      setMessage(data.message || "Request successful.");
      setSelected(null);
      setReloadKey((key) => key + 1);
      setTab("subscriptions");
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  }

  function handleOrderPlaced(info) {
    setCartOpen(false);
    setConfirmation(info);
    setMessage(info.message || "Order placed.");
    setReloadKey((key) => key + 1);
    setTab("orders");
  }

  // ========================================
  // CANCEL ORDER / SUBSCRIPTION
  // ========================================

  async function cancelItem(path, id) {
    if (!window.confirm("Are you sure you want to cancel this?")) return;

    clearAlerts();

    try {
      const data = await apiRequest(`${path}/${id}/cancel`, {
        method: "PATCH",
      });

      setMessage(data.message || "Cancelled successfully.");
      setReloadKey((key) => key + 1);
    } catch (err) {
      showError(err);
    }
  }

  // ========================================
  // REVIEWS
  // ========================================

  function openReview(type, item) {
    setReviewTarget({
      type,
      id: item._id,
      title: item.food?.name || "your meal",
    });

    setRating(5);
    setComment("");
    clearAlerts();
  }

  async function submitReview(event) {
    event.preventDefault();

    if (!reviewTarget) return;

    setSaving(true);
    clearAlerts();

    try {
      const data = await apiRequest("/api/reviews", {
        method: "POST",
        body: JSON.stringify({
          ...(reviewTarget.type === "order"
            ? { orderId: reviewTarget.id }
            : { subscriptionId: reviewTarget.id }),
          rating,
          comment: comment.trim(),
        }),
      });

      setMessage(data.message || "Review submitted.");
      setReviewTarget(null);
      setReloadKey((key) => key + 1);
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  }

  // ========================================
  // COMPLAINTS
  // ========================================

  function openComplaint(type, item) {
    setComplaintTarget({
      type,
      id: item?._id || null,
      title: item ? item.food?.name || "your booking" : "",
    });

    setComplaintSubject("");
    setComplaintText("");
    clearAlerts();
  }

  async function submitComplaint(event) {
    event.preventDefault();

    if (!complaintTarget) return;

    setSaving(true);
    clearAlerts();

    try {
      const data = await apiRequest("/api/complaints", {
        method: "POST",
        body: JSON.stringify({
          subject: complaintSubject.trim(),
          description: complaintText.trim(),

          ...(complaintTarget.type === "order"
            ? { orderId: complaintTarget.id }
            : {}),

          ...(complaintTarget.type === "subscription"
            ? { subscriptionId: complaintTarget.id }
            : {}),
        }),
      });

      setMessage(data.message || "Complaint submitted.");
      setComplaintTarget(null);
      setTab("complaints");
      setReloadKey((key) => key + 1);
    } catch (err) {
      showError(err);
    } finally {
      setSaving(false);
    }
  }

  // ========================================
  // COOK FILTERS
  // ========================================

  function viewCookMeals(id) {
    setFilters({ ...EMPTY_FILTERS });
    setSearchParams({ cook: id });
    changeTab("foods");
  }

  function clearCookFilter() {
    setSearchParams({});
  }

  function clearFilters() {
    setFilters({ ...EMPTY_FILTERS });

    if (cookId) setSearchParams({});
  }

  const categories = taxonomy.categories;
  const cookName = foods[0]?.cook?.kitchenName;

  // ========================================
  // MAIN UI
  // ========================================

  return (
    <main className="customer-page">

      {/* HERO */}

      <section className="customer-hero">
        <p className="eyebrow">HOMEMADE WITH CARE</p>

        <h1>
          Find your everyday <span>homemade meals</span>
        </h1>

        <p>
          Discover homemade food from local cooks. Choose your meal,
          favourite cuisine, and the plan that works for you.
        </p>

        <button
          type="button"
          onClick={() => {
            changeTab("foods");
            document.getElementById("food-explorer")?.scrollIntoView({
              behavior: "smooth",
            });
          }}
        >
          Explore meals ↓
        </button>
      </section>

      <section className="food-explorer" id="food-explorer">

        {message && (
          <p className="success-message" role="status">
            {message}
          </p>
        )}

        {error && (
          <p className="error-message" role="alert">
            {error}{" "}
            {needsLogin && (
              <Link to="/login?role=customer">
                Login as customer →
              </Link>
            )}
          </p>
        )}

        {/* TABS */}

        <div className="customer-tabs">
          {[
            ["foods", "Explore Food"],
            ["recommend", "For You"],
            ["nutrition", "Nutrition"],
            ["cooks", "Find Cooks"],
            ["orders", "Order History"],
            ["subscriptions", "Subscription History"],
            ["complaints", "My Complaints"],
          ].map(([id, label]) => (
            <button
              type="button"
              key={id}
              onClick={() => changeTab(id)}
              aria-pressed={tab === id}
            >
              {label}
            </button>
          ))}
        </div>

        {/* =====================================
            FOOD EXPLORER
        ====================================== */}

        {tab === "foods" && (
          <>
            <h2>Explore Homemade Food</h2>

            <p>
              Browse all available meals and filter by your preference.
            </p>

            {cookId && (
              <p className="cook-filter-chip">
                Showing meals from{" "}
                <strong>{cookName || "one cook"}</strong>{" "}
                <button type="button" onClick={clearCookFilter}>
                  Show all cooks ✕
                </button>
              </p>
            )}

            <div className="service-filter-tabs" role="tablist" aria-label="Service">
              {SERVICE_TABS.map(([value, label]) => (
                <button
                  type="button"
                  key={value || "all"}
                  className={filters.serviceType === value ? "active" : ""}
                  onClick={() => changeFilter("serviceType", value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="food-category-buttons">
              <button
                type="button"
                onClick={() => changeFilter("category", "")}
              >
                All Foods
              </button>

              {categories.map((category) => (
                <button
                  type="button"
                  key={category}
                  onClick={() => changeFilter("category", category)}
                >
                  {category}
                </button>
              ))}
            </div>

            {/* FOOD FILTERS */}

            <div className="food-filters">
              <input
                aria-label="Search food"
                placeholder="Search food..."
                value={filters.search}
                onChange={(e) =>
                  changeFilter("search", e.target.value)
                }
              />

              <select
                aria-label="Meal type"
                value={filters.mealType}
                onChange={(e) =>
                  changeFilter("mealType", e.target.value)
                }
              >
                <option value="">All Meal Types</option>
                <option value="Veg">Veg</option>
                <option value="Non-Veg">Non-Veg</option>
              </select>

              <select
                aria-label="Cuisine"
                value={filters.cuisine}
                onChange={(e) =>
                  changeFilter("cuisine", e.target.value)
                }
              >
                <option value="">All cuisines</option>

                {taxonomy.cuisines.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <input
                aria-label="City"
                placeholder="City"
                value={filters.city}
                onChange={(e) =>
                  changeFilter("city", e.target.value)
                }
              />

              <input
                aria-label="Minimum price"
                type="number"
                min="0"
                placeholder="Min ₹"
                value={filters.minPrice}
                onChange={(e) =>
                  changeFilter("minPrice", e.target.value)
                }
              />

              <input
                aria-label="Maximum price"
                type="number"
                min="0"
                placeholder="Max ₹"
                value={filters.maxPrice}
                onChange={(e) =>
                  changeFilter("maxPrice", e.target.value)
                }
              />

              <select
                aria-label="Meal plan"
                value={filters.plan}
                onChange={(e) =>
                  changeFilter("plan", e.target.value)
                }
              >
                <option value="">All Plans</option>
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>

              <button type="button" onClick={clearFilters}>
                Clear Filters
              </button>
            </div>

            {loading && <p>Loading meals...</p>}

            {!loading && !error && foods.length === 0 && (
              <div className="empty-food-state">
                <h3>No meals available yet</h3>

                <p>
                  Try clearing your filters. If no meals appear, a cook may
                  need approval or available food items may not have been
                  added.
                </p>

                <button type="button" onClick={clearFilters}>
                  Show All Foods
                </button>
              </div>
            )}

            <div className="food-grid">
              {foods.map((food) => (
                <article className="food-card" key={food._id}>

                  {food.image ? (
                    <img
                      src={food.image}
                      alt={food.name}
                      className="food-image"
                      loading="lazy"
                    />
                  ) : (
                    <div className="food-image food-image-placeholder">
                      🍲
                    </div>
                  )}

                  <div className="food-card-content">

                    <span className="food-type-label">
                      {SERVICE_NAMES[food.serviceType || "tiffin"]} ·{" "}
                      {food.mealType || "Meal"} ·{" "}
                      {food.category || "Homemade"}
                    </span>

                    <h3>{food.name}</h3>

                    <p>
                      {food.description || "Fresh homemade food."}
                    </p>

                    <p>
                      👨‍🍳 {food.cook?.kitchenName || "Home Kitchen"}
                    </p>

                    <p>
                      📍{" "}
                      {food.cook?.city ||
                        food.cook?.address ||
                        "Location unavailable"}
                    </p>

                    <p>
                      ⭐{" "}
                      {food.rating?.reviewCount
                        ? food.rating.averageRating
                        : "New"}{" "}
                      ({food.rating?.reviewCount ?? 0} reviews)
                    </p>

                    <strong>
                      {formatMoney(food.price)}
                      {food.serviceType === "catering" ? " / plate" : ""}
                    </strong>

                    {food.serviceType === "catering" && (
                      <p className="food-custom-tag">
                        Min order: {food.minQuantity || 1} plates
                      </p>
                    )}

                    <p>{food.cuisine || "Indian cuisine"}</p>

                    {(food.serviceType || "tiffin") === "tiffin" && (
                      <p>
                        Plans:{" "}
                        {(food.availablePlans || ["Daily"]).join(", ")}
                      </p>
                    )}

                    {food.deliveryTime && (
                      <p>🕒 {food.deliveryTime}</p>
                    )}

                    {food.cook?._id && (
                      <Link to={`/cooks/${food.cook._id}`}>
                        View Cook Profile
                      </Link>
                    )}

                    {food.nutrition?.calories > 0 && (
                      <p className="food-nutrition">
                        <span>🔥 {food.nutrition.calories} kcal</span>
                        <span>P {food.nutrition.protein}g</span>
                        <span>C {food.nutrition.carbs}g</span>
                        <span>F {food.nutrition.fat}g</span>
                      </p>
                    )}

                    {food.customizationOptions?.length > 0 && (
                      <p className="food-custom-tag">✨ Customizable</p>
                    )}

                    <button
                      type="button"
                      onClick={() => openForm(food, "order")}
                    >
                      {(food.serviceType || "tiffin") === "tiffin"
                        ? "Add to Cart"
                        : "Book & Add to Cart"}
                    </button>

                    {(food.serviceType || "tiffin") === "tiffin" && (
                      <button
                        type="button"
                        onClick={() => openForm(food, "subscription")}
                      >
                        Subscribe
                      </button>
                    )}

                  </div>
                </article>
              ))}
            </div>
          </>
        )}

        {tab === "recommend" && (
          <Recommendations onPick={(food) => openForm(food, "order")} />
        )}

        {tab === "nutrition" && <NutritionTracker />}

        {/* =====================================
            FIND COOKS
        ====================================== */}

        {tab === "cooks" && (
          <section>
            <h2>Find Tiffin Providers Near You</h2>

            <p>
              Search by your city or locality, then open a cook to see the
              menu, ratings and delivery timings.
            </p>

            <div className="food-filters">

              <input
                aria-label="Search cooks"
                placeholder="Search kitchen name..."
                value={cookFilters.search}
                onChange={(e) =>
                  changeCookFilter("search", e.target.value)
                }
              />

              <input
                aria-label="Cook city"
                placeholder="City"
                value={cookFilters.city}
                onChange={(e) =>
                  changeCookFilter("city", e.target.value)
                }
              />

              <input
                aria-label="Locality or area"
                placeholder="Your area / locality"
                value={cookFilters.area}
                onChange={(e) =>
                  changeCookFilter("area", e.target.value)
                }
              />

              <select
                aria-label="Cook cuisine"
                value={cookFilters.cuisine}
                onChange={(e) =>
                  changeCookFilter("cuisine", e.target.value)
                }
              >
                <option value="">All cuisines</option>

                {taxonomy.cuisines.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>

              <select
                aria-label="Cook meal type"
                value={cookFilters.mealType}
                onChange={(e) =>
                  changeCookFilter("mealType", e.target.value)
                }
              >
                <option value="">All Meal Types</option>
                <option value="Veg">Veg</option>
                <option value="Non-Veg">Non-Veg</option>
              </select>

              <select
                aria-label="Cook meal plan"
                value={cookFilters.plan}
                onChange={(e) =>
                  changeCookFilter("plan", e.target.value)
                }
              >
                <option value="">All Plans</option>
                <option value="Daily">Daily</option>
                <option value="Weekly">Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>

              <button
                type="button"
                onClick={() =>
                  setCookFilters({ ...EMPTY_COOK_FILTERS })
                }
              >
                Clear Filters
              </button>

            </div>

            {cooksLoading && <p>Loading cooks...</p>}

            {!cooksLoading && !error && cooks.length === 0 && (
              <div className="empty-food-state">
                <h3>No cooks found</h3>
                <p>
                  Try a different city or area, or clear your filters.
                </p>
              </div>
            )}

            <div className="food-grid">
              {cooks.map((cook) => (
                <article className="food-card" key={cook._id}>
                  <div className="food-card-content">

                    <span className="food-type-label">
                      HOME COOK
                    </span>

                    <h3>{cook.kitchenName}</h3>

                    <p>
                      <Stars value={cook.rating?.averageRating} />{" "}
                      {cook.rating?.reviewCount
                        ? `${cook.rating.averageRating} (${cook.rating.reviewCount} reviews)`
                        : "New kitchen"}
                    </p>

                    <p>📍 {cook.city}</p>

                    {cook.serviceAreas?.length > 0 && (
                      <p>
                        🛵 Delivers to: {cook.serviceAreas.join(", ")}
                      </p>
                    )}

                    {cook.deliveryTimings?.length > 0 && (
                      <p>
                        🕒{" "}
                        {cook.deliveryTimings
                          .map(
                            (slot) =>
                              `${slot.meal} ${formatTime12(slot.from)}–${formatTime12(slot.to)}`
                          )
                          .join(" · ")}
                      </p>
                    )}

                    <p>
                      🍽️ {cook.foodCount} meal
                      {cook.foodCount === 1 ? "" : "s"}
                      {cook.minPrice !== null &&
                        ` · from ${formatMoney(cook.minPrice)}`}
                    </p>

                    {cook.cuisines?.length > 0 && (
                      <p>{cook.cuisines.join(", ")}</p>
                    )}

                    <Link to={`/cooks/${cook._id}`}>
                      View Profile &amp; Reviews
                    </Link>

                    <button
                      type="button"
                      onClick={() => viewCookMeals(cook._id)}
                    >
                      View Meals &amp; Order
                    </button>

                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* =====================================
            ORDER HISTORY
        ====================================== */}

        {tab === "orders" && (
          <section>
            <h2>My Order History</h2>

            {confirmation?.type === "Order" && (
              <div className="confirmation-card" role="status">
                <h3>✅ Order placed</h3>

                <p>
                  Reference <strong>#{shortId(confirmation.id)}</strong> ·{" "}
                  {confirmation.food} from {confirmation.cook} ·{" "}
                  {formatMoney(confirmation.total)}
                </p>

                <p>
                  The cook has been notified. The status below updates once
                  the cook accepts your order.
                </p>

                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                >
                  Dismiss
                </button>
              </div>
            )}

            {historyLoading && <p>Loading orders...</p>}

            {!historyLoading && !error && orders.length === 0 && (
              <p>No orders found.</p>
            )}

            {orders.map((order) => (
              <article className="history-card" key={order._id}>

                <h3>
                  {order.items?.length
                    ? order.items.map((item) => item.food?.name).filter(Boolean).join(", ") || "Food Order"
                    : order.food?.name || "Food Order"}
                </h3>

                {order.items?.some((item) => item.customization?.options?.length || item.customization?.note) && (
                  <ul className="order-custom">
                    {order.items.map((item) =>
                      item.customization?.options?.length || item.customization?.note ? (
                        <li key={item._id}>
                          {item.food?.name}: {item.customization.options.map((o) => o.name).join(", ")}
                          {item.customization.note ? ` — “${item.customization.note}”` : ""}
                        </li>
                      ) : null
                    )}
                  </ul>
                )}

                <p>
                  Order <strong>#{shortId(order._id)}</strong> ·{" "}
                  {formatDate(order.createdAt)}
                </p>

                <p>
                  Cook: {order.cook?.kitchenName || "Home Kitchen"}
                </p>

                <p>Quantity: {order.quantity}</p>
                {order.eventDate ? (
                  <p>Event date: {formatDate(order.eventDate)}</p>
                ) : (
                  <p>Plan: {order.plan}</p>
                )}
                <p>Total: {formatMoney(order.totalAmount)}</p>

                <p>
                  Payment Method:{" "}
                  <strong>
                    {order.paymentMethod || "COD"}
                  </strong>
                </p>

                <p>
                  Payment Status:{" "}
                  <strong>
                    {order.paymentStatus || "Pending"}
                  </strong>
                </p>

                <p>
                  Status: <strong>{order.status}</strong>
                </p>

                <p className="status-note">
                  {ORDER_NOTES[order.status]}
                </p>

                <p>Address: {order.deliveryAddress}</p>

                <div className="history-actions">

                  {["Placed", "Accepted"].includes(order.status) && (
                    <button
                      type="button"
                      onClick={() =>
                        cancelItem("/api/orders", order._id)
                      }
                    >
                      Cancel Order
                    </button>
                  )}

                  {order.status === "Delivered" && !order.myReview && (
                    <button
                      type="button"
                      onClick={() => openReview("order", order)}
                    >
                      ⭐ Rate this order
                    </button>
                  )}

                  {order.myReview && (
                    <span className="my-review">
                      You rated:{" "}
                      <Stars value={order.myReview.rating} />
                    </span>
                  )}

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => openComplaint("order", order)}
                  >
                    Report a problem
                  </button>

                </div>
              </article>
            ))}
          </section>
        )}

        {/* =====================================
            SUBSCRIPTION HISTORY
        ====================================== */}

        {tab === "subscriptions" && (
          <section>
            <h2>My Subscriptions</h2>

            {confirmation?.type === "Subscription request" && (
              <div className="confirmation-card" role="status">
                <h3>✅ Subscription request sent</h3>

                <p>
                  Reference <strong>#{shortId(confirmation.id)}</strong> ·{" "}
                  {confirmation.food} from {confirmation.cook} ·{" "}
                  {formatMoney(confirmation.total)}
                </p>

                <p>
                  The cook will accept or reject your request. You will see
                  the result here as <strong>Active</strong> or{" "}
                  <strong>Rejected</strong>.
                </p>

                <button
                  type="button"
                  onClick={() => setConfirmation(null)}
                >
                  Dismiss
                </button>
              </div>
            )}

            {historyLoading && <p>Loading subscriptions...</p>}

            {!historyLoading && !error && subscriptions.length === 0 && (
              <p>No subscriptions found.</p>
            )}

            {subscriptions.map((sub) => (
              <article className="history-card" key={sub._id}>

                <h3>{sub.food?.name || "Meal Subscription"}</h3>

                <p>
                  Cook: {sub.cook?.kitchenName || "Home Kitchen"}
                </p>

                <p>Plan: {sub.plan}</p>
                <p>Quantity: {sub.quantity}</p>
                <p>Total: {formatMoney(sub.totalAmount)}</p>
                <p>Start: {formatDate(sub.startDate)}</p>
                <p>End: {formatDate(sub.endDate)}</p>

                <p>
                  Status: <strong>{sub.status}</strong>
                </p>

                <p className="status-note">
                  {SUBSCRIPTION_NOTES[sub.status]}
                </p>

                <div className="history-actions">

                  {["Pending", "Active"].includes(sub.status) && (
                    <button
                      type="button"
                      onClick={() =>
                        cancelItem("/api/subscriptions", sub._id)
                      }
                    >
                      Cancel Subscription
                    </button>
                  )}

                  {["Active", "Completed"].includes(sub.status) &&
                    !sub.myReview && (
                      <button
                        type="button"
                        onClick={() => openReview("subscription", sub)}
                      >
                        ⭐ Rate this subscription
                      </button>
                    )}

                  {sub.myReview && (
                    <span className="my-review">
                      You rated: <Stars value={sub.myReview.rating} />
                    </span>
                  )}

                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() => openComplaint("subscription", sub)}
                  >
                    Report a problem
                  </button>

                </div>
              </article>
            ))}
          </section>
        )}

        {/* =====================================
            COMPLAINTS
        ====================================== */}

        {tab === "complaints" && (
          <section>
            <h2>My Complaints</h2>

            <p>
              Had a problem with an order, a cook or the service? Tell us
              and our team will look into it.
            </p>

            <button
              type="button"
              onClick={() => openComplaint("general", null)}
            >
              + File a complaint
            </button>

            {historyLoading && <p>Loading complaints...</p>}

            {!historyLoading && !error && complaints.length === 0 && (
              <p>You have not filed any complaints.</p>
            )}

            {complaints.map((item) => (
              <article className="history-card" key={item._id}>

                <h3>{item.subject}</h3>

                <p>
                  Status: <strong>{item.status}</strong> ·{" "}
                  {formatDate(item.createdAt)}
                </p>

                {(item.order?.food?.name ||
                  item.subscription?.food?.name) && (
                  <p>
                    About:{" "}
                    {item.order?.food?.name ||
                      item.subscription?.food?.name}
                    {item.cook?.kitchenName
                      ? ` (${item.cook.kitchenName})`
                      : ""}
                  </p>
                )}

                <p>{item.description}</p>

                {item.adminResponse && (
                  <p className="admin-response">
                    <strong>HomeFeast team:</strong>{" "}
                    {item.adminResponse}
                  </p>
                )}

              </article>
            ))}
          </section>
        )}
      </section>

      {/* =====================================
          ORDER / SUBSCRIPTION MODAL
      ====================================== */}

      {selected && (
        <div
          className="customer-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelected(null);
            }
          }}
        >
          <section
            className="customer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-modal-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setSelected(null)}
            >
              Close ✕
            </button>

            <h2 id="order-modal-title">
              {mode === "order"
                ? "Add to your cart"
                : "Start a Subscription"}
            </h2>

            <h3>{selected.name}</h3>

            <p>
              Price per serving: {formatMoney(selected.price)}
              {selected.nutrition?.calories > 0 &&
                ` · ${selected.nutrition.calories} kcal`}
            </p>

            {mode === "subscription" && (
              <p className="modal-hint">
                The cook must accept your request before the subscription
                becomes active.
              </p>
            )}

            <form onSubmit={submitAction}>

              {(selected.serviceType || "tiffin") === "tiffin" && (
              <>
              <label htmlFor="meal-plan">
                Meal Plan
              </label>

              <select
                id="meal-plan"
                value={plan}
                onChange={(e) => setPlan(e.target.value)}
                required
              >
                {(selected.availablePlans?.length
                  ? selected.availablePlans
                  : ["Daily"]
                ).map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              </>
              )}

              <label htmlFor="meal-quantity">
                {selected.serviceType === "catering" ? "Number of plates" : "Quantity"}
                {selected.serviceType === "catering" &&
                  ` (minimum ${selected.minQuantity || 1})`}
              </label>

              <input
                id="meal-quantity"
                type="number"
                min={selected.serviceType === "catering" ? selected.minQuantity || 1 : 1}
                max={selected.serviceType === "catering" ? 1000 : 50}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />

              {mode === "subscription" && (
                <>
                  <label htmlFor="start-date">
                    Subscription Start Date
                  </label>

                  <input
                    id="start-date"
                    type="date"
                    min={todayLocal()}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                </>
              )}

              {mode === "order" && selected.customizationOptions?.length > 0 && (
                <fieldset className="custom-options">
                  <legend>Customize your meal</legend>

                  {selected.customizationOptions.map((option) => (
                    <label className="custom-option" key={option.name}>
                      <input
                        type="checkbox"
                        checked={chosenOptions.includes(option.name)}
                        onChange={(e) =>
                          setChosenOptions((previous) =>
                            e.target.checked
                              ? [...previous, option.name]
                              : previous.filter((name) => name !== option.name)
                          )
                        }
                      />
                      <span>{option.name}</span>
                      <small>
                        {option.extraPrice ? `+${formatMoney(option.extraPrice)}` : "Free"}
                      </small>
                    </label>
                  ))}
                </fieldset>
              )}

              {mode === "order" && (
                <>
                  <label htmlFor="custom-note">Special request (optional)</label>
                  <input
                    id="custom-note"
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    maxLength={200}
                    placeholder="e.g. less oil, no coriander"
                  />
                </>
              )}

              {/* DELIVERY ADDRESS (subscriptions; orders use the cart) */}

              {mode === "subscription" && (
                <>
                  <label htmlFor="delivery-address">
                    Delivery Address
                  </label>

                  <textarea
                    id="delivery-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    maxLength={500}
                    placeholder="Enter your complete delivery address"
                    required
                  />
                </>
              )}

              {/* SUBMIT BUTTON */}

              <button
                type="submit"
                disabled={saving}
              >
                {saving
                  ? "Please Wait..."
                  : mode === "order"
                    ? `Add to cart · ${formatMoney(
                        unitPrice({
                          price: selected.price,
                          options: (selected.customizationOptions || []).filter((o) =>
                            chosenOptions.includes(o.name)
                          ),
                        }) * (Number(quantity) || 1)
                      )}`
                    : "Send Subscription Request"}
              </button>

            </form>
          </section>
        </div>
      )}

      {/* =====================================
          REVIEW MODAL
      ====================================== */}

      {reviewTarget && (
        <div
          className="customer-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setReviewTarget(null);
            }
          }}
        >
          <section
            className="customer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-modal-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setReviewTarget(null)}
            >
              Close ✕
            </button>

            <h2 id="review-modal-title">Rate your meal</h2>

            <h3>{reviewTarget.title}</h3>

            <form onSubmit={submitReview}>

              <label>Your rating</label>

              <div
                className="star-picker"
                role="radiogroup"
                aria-label="Rating"
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    type="button"
                    key={value}
                    role="radio"
                    aria-checked={rating === value}
                    aria-label={`${value} star${value === 1 ? "" : "s"}`}
                    className={value <= rating ? "star-on" : "star-off"}
                    onClick={() => setRating(value)}
                  >
                    ★
                  </button>
                ))}
              </div>

              <label htmlFor="review-comment">
                Comment (optional)
              </label>

              <textarea
                id="review-comment"
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                placeholder="How was the food and delivery?"
              />

              <button type="submit" disabled={saving}>
                {saving ? "Submitting..." : "Submit Review"}
              </button>

            </form>
          </section>
        </div>
      )}

      {/* =====================================
          COMPLAINT MODAL
      ====================================== */}

      {complaintTarget && (
        <div
          className="customer-modal-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setComplaintTarget(null);
            }
          }}
        >
          <section
            className="customer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="complaint-modal-title"
          >
            <button
              type="button"
              className="modal-close"
              onClick={() => setComplaintTarget(null)}
            >
              Close ✕
            </button>

            <h2 id="complaint-modal-title">
              File a complaint
            </h2>

            {complaintTarget.id && (
              <h3>About: {complaintTarget.title}</h3>
            )}

            <form onSubmit={submitComplaint}>

              <label htmlFor="complaint-subject">
                Subject
              </label>

              <input
                id="complaint-subject"
                value={complaintSubject}
                onChange={(e) => setComplaintSubject(e.target.value)}
                minLength={3}
                maxLength={120}
                placeholder="e.g. Food arrived cold"
                required
              />

              <label htmlFor="complaint-text">
                What went wrong?
              </label>

              <textarea
                id="complaint-text"
                value={complaintText}
                onChange={(e) => setComplaintText(e.target.value)}
                minLength={10}
                maxLength={2000}
                placeholder="Please describe the problem (at least 10 characters)"
                required
              />

              <button type="submit" disabled={saving}>
                {saving ? "Submitting..." : "Submit Complaint"}
              </button>

             
            </form>
          </section>
        </div>
      )}


      <button
        type="button"
        className="cart-fab"
        onClick={() => setCartOpen(true)}
        aria-label={`Open cart, ${cart.count} items`}
      >
        <span aria-hidden="true">🧺</span>
        {cart.count > 0 && <b>{cart.count}</b>}
      </button>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onPlaced={handleOrderPlaced}
      />
    </main>
  );
}
