import { useState } from "react";
import { apiRequest, formatMoney } from "../api";
import {
  clearCart,
  removeFromCart,
  setQuantity,
  unitPrice,
  useCart,
} from "../cart";
import "./CartDrawer.css";

function todayLocal() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

export default function CartDrawer({ open, onClose, onPlaced }) {
  const cart = useCart();
  const [address, setAddress] = useState("");
  const [eventDate, setEventDate] = useState("");
  const needsDate = cart.items.some((line) => (line.serviceType || "tiffin") !== "tiffin");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function checkout(event) {
    event.preventDefault();
    if (!cart.items.length) return;

    setSaving(true);
    setError("");

    try {
      const data = await apiRequest("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          deliveryAddress: address.trim(),
          ...(needsDate ? { eventDate } : {}),
          paymentMethod: "COD",
          items: cart.items.map((line) => ({
            foodId: line.foodId,
            quantity: line.quantity,
            plan: line.plan,
            customization: {
              options: line.options.map((o) => ({ name: o.name })),
              note: line.note || "",
            },
          })),
        }),
      });

      const summary = cart.items
        .map((line) => `${line.name} × ${line.quantity}`)
        .join(", ");

      clearCart();
      setAddress("");
      setEventDate("");
      onPlaced({
        type: "Order",
        id: data.order?._id,
        food: summary,
        cook: cart.items.length > 1 ? "your cooks" : cart.items[0].cookName,
        total: data.totalAmount,
        message: data.message,
      });
    } catch (err) {
      setError(err.message || "Order could not be placed.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className={`cart-backdrop ${open ? "is-open" : ""}`}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      aria-hidden={!open}
    >
      <aside className="cart-drawer" role="dialog" aria-label="Your cart">
        <header className="cart-head">
          <h2>Your cart</h2>
          <button type="button" className="cart-x" onClick={onClose}>
            ✕
          </button>
        </header>

        {cart.items.length === 0 ? (
          <div className="cart-empty">
            <span>🧺</span>
            <p>Your cart is empty.</p>
            <small>Add a few meals and they will show up here.</small>
          </div>
        ) : (
          <form className="cart-body" onSubmit={checkout}>
            <ul className="cart-lines">
              {cart.items.map((line) => (
                <li key={line.key}>
                  <div className="cart-line-main">
                    <strong>{line.name}</strong>
                    <small>
                      {line.cookName} ·{" "}
                      {(line.serviceType || "tiffin") === "tiffin"
                        ? line.plan
                        : `${line.serviceType === "catering" ? "Catering" : "Home Chef"}${line.minQuantity > 1 ? ` · min ${line.minQuantity}` : ""}`}
                    </small>
                    {line.options.length > 0 && (
                      <small className="cart-opts">
                        {line.options.map((o) => o.name).join(", ")}
                      </small>
                    )}
                    {line.note && <small>“{line.note}”</small>}
                  </div>

                  <div className="cart-line-side">
                    <div className="cart-qty">
                      <button
                        type="button"
                        aria-label="Decrease"
                        onClick={() => setQuantity(line.key, line.quantity - 1)}
                      >
                        −
                      </button>
                      <span>{line.quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase"
                        onClick={() => setQuantity(line.key, line.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <b>{formatMoney(unitPrice(line) * line.quantity)}</b>
                    <button
                      type="button"
                      className="cart-remove"
                      onClick={() => removeFromCart(line.key)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            {needsDate && (
              <>
                <label className="cart-label" htmlFor="cart-event-date">
                  Event / service date
                </label>
                <input
                  id="cart-event-date"
                  type="date"
                  min={todayLocal()}
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  required
                />
              </>
            )}

            <label className="cart-label" htmlFor="cart-address">
              Delivery address
            </label>
            <textarea
              id="cart-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              maxLength={500}
              placeholder="House no., street, area, city"
              required
            />

            <div className="cart-pay">
              <span>💵</span>
              <div>
                <strong>Cash on Delivery</strong>
                <small>Pay in cash when your meal arrives.</small>
              </div>
            </div>

            {cart.calories > 0 && (
              <p className="cart-kcal">🔥 About {cart.calories} kcal in this order</p>
            )}

            {error && <p className="cart-error">{error}</p>}

            <footer className="cart-foot">
              <div>
                <small>Total</small>
                <strong>{formatMoney(cart.total)}</strong>
              </div>
              <button type="submit" disabled={saving}>
                {saving ? "Placing…" : "Confirm order"}
              </button>
            </footer>
          </form>
        )}
      </aside>
    </div>
  );
}
