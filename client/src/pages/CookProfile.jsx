import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest, formatDate, formatMoney, formatTime12 } from "../api";
import "./CookProfile.css";

function Stars({ value }) {
  const filled = Math.round(value || 0);
  return (
    <span aria-label={`${value || 0} out of 5`}>
      {"★".repeat(filled)}
      {"☆".repeat(5 - filled)}
    </span>
  );
}

export default function CookProfile() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError("");

      try {
        const result = await apiRequest(`/api/cooks/${id}`, {
          signal: controller.signal,
        });
        setData(result);
      } catch (err) {
        if (err.name !== "AbortError") setError(err.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [id]);

  if (loading) {
    return <main className="cook-profile">Loading cook profile...</main>;
  }

  if (error) {
    return (
      <main className="cook-profile">
        <p>{error}</p>
        <Link to="/customer">Back to meals</Link>
      </main>
    );
  }

  if (!data) return null;

  const { cook, rating, foods, reviews } = data;

  return (
    <main className="cook-profile">
      <Link to="/customer">← Back to meals</Link>

      <section className="cook-profile-card">
        <p className="cook-label">HOMEFEAST HOME COOK</p>
        <h1>{cook.kitchenName}</h1>

        <p className="cook-rating-line">
          <Stars value={rating.averageRating} />{" "}
          {rating.reviewCount > 0
            ? `${rating.averageRating} (${rating.reviewCount} review${
                rating.reviewCount === 1 ? "" : "s"
              })`
            : "No reviews yet"}
        </p>

        <p>{cook.description || "Fresh homemade meals prepared with care."}</p>
        <p>📍 {cook.city}</p>
        <p>{cook.address}</p>
        <p>
          Cuisines: {(cook.cuisines || []).join(", ") || "Indian"}
        </p>

        {cook.serviceAreas?.length > 0 && (
          <p>
            🛵 Delivers to: <strong>{cook.serviceAreas.join(", ")}</strong>
          </p>
        )}

        {cook.deliveryTimings?.length > 0 && (
          <div className="cook-timings">
            <strong>Delivery timings</strong>
            <ul>
              {cook.deliveryTimings.map((slot, index) => (
                <li key={`${slot.meal}-${slot.from}-${index}`}>
                  {slot.meal}: {formatTime12(slot.from)} –{" "}
                  {formatTime12(slot.to)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {!cook.isAvailable && (
          <p className="cook-unavailable-note">
            This kitchen is not accepting orders right now.
          </p>
        )}

        {cook.isAvailable && foods.length > 0 && (
          <Link className="cook-order-link" to={`/customer?cook=${cook._id}`}>
            View meals &amp; order →
          </Link>
        )}
      </section>

      <h2>Available menu</h2>
      <div className="cook-menu">
        {foods.map((food) => (
          <article className="cook-menu-card" key={food._id}>
            {food.image && <img src={food.image} alt={food.name} />}
            <h3>{food.name}</h3>
            <p>{food.description}</p>
            <p>
              {food.mealType} · {food.cuisine}
            </p>
            <p>
              <Stars value={food.rating?.averageRating} />{" "}
              {food.rating?.reviewCount
                ? `${food.rating.averageRating} (${food.rating.reviewCount})`
                : "New"}
            </p>
            <strong>{formatMoney(food.price)}</strong>
            <p>Plans: {(food.availablePlans || []).join(", ")}</p>
            {food.deliveryTime && <p>🕒 {food.deliveryTime}</p>}
          </article>
        ))}
        {foods.length === 0 && <p>No available meals at the moment.</p>}
      </div>

      <h2>Customer reviews</h2>
      <div className="cook-reviews">
        {reviews.length === 0 && <p>No reviews yet.</p>}
        {reviews.map((review) => (
          <article className="cook-review-card" key={review._id}>
            <p>
              <Stars value={review.rating} /> <strong>{review.customerName}</strong>
              {review.foodName ? ` · ${review.foodName}` : ""}
            </p>
            {review.comment && <p>{review.comment}</p>}
            <small>{formatDate(review.createdAt)}</small>
          </article>
        ))}
      </div>
    </main>
  );
}
