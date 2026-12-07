import { formatDate, formatMoney } from "../../api";

const ORDER = { Pending: 0, Active: 1, Completed: 2, Rejected: 3, Cancelled: 4 };

export default function SubscriptionRequests({
  subscriptions,
  loading,
  updatingId,
  onRespond,
}) {
  if (loading && subscriptions.length === 0) {
    return <p className="cook-empty-state">Loading subscription requests...</p>;
  }

  if (subscriptions.length === 0) {
    return (
      <div className="cook-empty-state">
        <h3>No subscription requests</h3>
        <p>When a customer subscribes to one of your meals, it appears here.</p>
      </div>
    );
  }

  const sorted = [...subscriptions].sort(
    (a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9)
  );

  return (
    <div className="cook-orders-grid">
      {sorted.map((sub) => (
        <article className="cook-order-card" key={sub._id}>
          <div className="cook-order-top">
            <div>
              <span className="cook-order-label">SUBSCRIPTION</span>
              <strong>{sub._id}</strong>
            </div>
            <span
              className={`cook-order-status cook-status-${String(sub.status)
                .toLowerCase()
                .replace(/\s+/g, "-")}`}
            >
              {sub.status}
            </span>
          </div>

          <div className="cook-order-details">
            <p>
              <strong>Food:</strong> {sub.food?.name || "Food item"}
            </p>
            <p>
              <strong>Customer:</strong>{" "}
              {sub.customer?.name || sub.customer?.email || "Customer"}
            </p>
            {sub.customer?.phone && (
              <p>
                <strong>Phone:</strong> {sub.customer.phone}
              </p>
            )}
            <p>
              <strong>Plan:</strong> {sub.plan} · Qty {sub.quantity}
            </p>
            <p>
              <strong>Period:</strong> {formatDate(sub.startDate)} –{" "}
              {formatDate(sub.endDate)}
            </p>
            <p>
              <strong>Total:</strong> {formatMoney(sub.totalAmount)}
            </p>
            <p>
              <strong>Delivery Address:</strong> {sub.deliveryAddress}
            </p>
            <p>
              <strong>Requested:</strong> {formatDate(sub.createdAt)}
            </p>
          </div>

          {sub.status === "Pending" && (
            <div className="cook-order-actions">
              <button
                type="button"
                className="cook-accept-button"
                disabled={updatingId === sub._id}
                onClick={() => onRespond(sub._id, "Active")}
              >
                {updatingId === sub._id ? "Updating..." : "Accept Request"}
              </button>
              <button
                type="button"
                className="cook-reject-button"
                disabled={updatingId === sub._id}
                onClick={() => onRespond(sub._id, "Rejected")}
              >
                Reject Request
              </button>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
