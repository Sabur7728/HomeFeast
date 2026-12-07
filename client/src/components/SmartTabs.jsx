import { useEffect, useState } from "react";
import { apiRequest, formatMoney } from "../api";
import "./SmartTabs.css";

const GOALS = [
  ["balanced", "Balanced"],
  ["light", "Light & low calorie"],
  ["protein", "High protein"],
  ["budget", "Budget friendly"],
];

// =====================================================
// AI-BASED MEAL RECOMMENDATIONS
// =====================================================
export function Recommendations({ onPick }) {
  const [goal, setGoal] = useState("balanced");
  const [mealType, setMealType] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const key = `${goal}|${mealType}`;
  const loading = !error && data?.key !== key;

  useEffect(() => {
    let active = true;

    const query = new URLSearchParams({ goal });
    if (mealType) query.set("mealType", mealType);

    apiRequest(`/api/smart/recommendations?${query}`)
      .then((result) => {
        if (!active) return;
        setError("");
        setData({ ...result, key: `${goal}|${mealType}` });
      })
      .catch((err) => active && setError(err.message));

    return () => {
      active = false;
    };
  }, [goal, mealType]);

  return (
    <section className="smart">
      <h2>Picked for you</h2>
      <p className="smart-sub">
        {data?.personalised
          ? `Based on what you order${data.favouriteCuisine ? ` — you lean towards ${data.favouriteCuisine}` : ""}. Tell us your goal and we will re-rank.`
          : "Order a few meals and these picks get personal. For now, here are the best-rated meals."}
      </p>

      <div className="smart-chips" role="group" aria-label="Goal">
        {GOALS.map(([id, label]) => (
          <button
            type="button"
            key={id}
            aria-pressed={goal === id}
            onClick={() => setGoal(id)}
          >
            {label}
          </button>
        ))}
        <select
          aria-label="Meal type"
          value={mealType}
          onChange={(e) => setMealType(e.target.value)}
        >
          <option value="">Any meal type</option>
          <option value="Veg">Veg</option>
          <option value="Non-Veg">Non-Veg</option>
          <option value="Vegan">Vegan</option>
        </select>
      </div>

      {loading && <p className="smart-note">Finding meals you will like…</p>}
      {error && <p className="error-message">{error}</p>}
      {!loading && !error && data?.foods?.length === 0 && (
        <p className="smart-note">No meals to recommend yet. Check back soon.</p>
      )}

      <div className="reco-grid">
        {(data?.foods || []).map((food) => (
          <article className="reco-card" key={food._id}>
            <div className="reco-top">
              {food.image ? (
                <img src={food.image} alt={food.name} loading="lazy" />
              ) : (
                <div className="reco-ph">🍲</div>
              )}
              <span className="reco-score" title="How well this fits you">
                {food.matchScore}% match
              </span>
            </div>
            <div className="reco-body">
              <h3>{food.name}</h3>
              <small>
                {food.cook?.kitchenName || "Home Kitchen"} · {food.mealType}
              </small>
              <ul className="reco-why">
                {food.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
              <div className="reco-foot">
                <strong>{formatMoney(food.price)}</strong>
                {food.nutrition?.calories > 0 && (
                  <small>{food.nutrition.calories} kcal</small>
                )}
                <button type="button" onClick={() => onPick(food)}>
                  Add to cart
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

// =====================================================
// NUTRITION & CALORIE TRACKING
// =====================================================
export function NutritionTracker() {
  const [data, setData] = useState(null);
  const [goalInput, setGoalInput] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const loading = !data && !error;

  useEffect(() => {
    let active = true;

    apiRequest("/api/smart/nutrition?days=7")
      .then((result) => {
        if (!active) return;
        setData(result);
        setGoalInput(String(result.goal));
      })
      .catch((err) => active && setError(err.message));

    return () => {
      active = false;
    };
  }, [reload]);

  async function saveGoal(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    try {
      const result = await apiRequest("/api/smart/nutrition/goal", {
        method: "PUT",
        body: JSON.stringify({ calorieGoal: Number(goalInput) }),
      });
      setMessage(result.message);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading && !data) return <p className="smart-note">Loading your nutrition…</p>;

  const today = data?.today;
  const goal = data?.goal || 2000;
  const pct = Math.min(100, Math.round(((today?.calories || 0) / goal) * 100));
  const over = (today?.calories || 0) > goal;
  const maxDay = Math.max(goal, ...(data?.days || []).map((d) => d.calories), 1);

  const macros = [
    ["Protein", today?.protein || 0],
    ["Carbs", today?.carbs || 0],
    ["Fat", today?.fat || 0],
  ];
  const macroTotal = macros.reduce((s, [, v]) => s + v, 0) || 1;

  return (
    <section className="smart">
      <h2>Nutrition &amp; calories</h2>
      <p className="smart-sub">
        Counted from the meals you order (cancelled orders are left out).
        Calories appear only for meals where the cook added nutrition details.
      </p>

      {error && <p className="error-message">{error}</p>}
      {message && <p className="success-message">{message}</p>}

      <div className="nut-top">
        <div className="nut-ring-card">
          <div
            className={`nut-ring ${over ? "is-over" : ""}`}
            style={{ "--pct": `${pct * 3.6}deg` }}
          >
            <div>
              <strong>{today?.calories || 0}</strong>
              <small>of {goal} kcal</small>
            </div>
          </div>
          <p>
            {over
              ? `${(today.calories - goal)} kcal over today's goal`
              : `${goal - (today?.calories || 0)} kcal left today`}
          </p>
        </div>

        <div className="nut-macros">
          {macros.map(([label, value]) => (
            <div key={label}>
              <span>
                {label} <b>{value} g</b>
              </span>
              <i>
                <em style={{ width: `${Math.round((value / macroTotal) * 100)}%` }} />
              </i>
            </div>
          ))}

          <form className="nut-goal" onSubmit={saveGoal}>
            <label htmlFor="calorie-goal">Daily calorie goal</label>
            <div>
              <input
                id="calorie-goal"
                type="number"
                min="800"
                max="6000"
                step="50"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
              />
              <button type="submit">Save</button>
            </div>
          </form>
        </div>
      </div>

      <h3 className="nut-h3">Last 7 days</h3>
      <div className="nut-bars">
        {(data?.days || []).map((day) => (
          <div key={day.date} className="nut-bar" title={`${day.calories} kcal`}>
            <span className="nut-bar-val">{day.calories || ""}</span>
            <i
              className={day.calories > goal ? "is-over" : ""}
              style={{ height: `${Math.max(4, (day.calories / maxDay) * 100)}%` }}
            />
            <small>
              {new Date(`${day.date}T00:00:00`).toLocaleDateString("en-IN", {
                weekday: "short",
              })}
            </small>
          </div>
        ))}
      </div>
      <p className="smart-note">
        7-day average: <strong>{data?.averageCalories || 0} kcal</strong> on days you ordered.
      </p>

      {today?.meals?.length > 0 && (
        <>
          <h3 className="nut-h3">Today's meals</h3>
          <ul className="nut-meals">
            {today.meals.map((meal, index) => (
              <li key={`${meal.name}-${index}`}>
                <span>
                  {meal.name} × {meal.quantity}
                </span>
                <b>{meal.calories} kcal</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
