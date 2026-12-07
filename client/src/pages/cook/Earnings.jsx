import { useEffect, useState } from "react";
import { apiRequest, formatDate, formatMoney } from "../../api";

function monthLabel(month) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1, 1)).toLocaleString("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function Earnings({ reloadKey }) {
  const [earnings, setEarnings] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const data = await apiRequest("/dashboard/cook/earnings");
        if (active) {
          setEarnings(data.earnings);
          setError("");
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  if (error) return <div className="cook-alert cook-alert-error">{error}</div>;
  if (!earnings) return <p className="cook-empty-state">Loading earnings...</p>;

  const maxMonth = Math.max(1, ...earnings.monthly.map((row) => row.total));

  return (
    <>
      <div className="cook-stats">
        <article className="cook-stat-card">
          <span>Total Earnings</span>
          <strong>{formatMoney(earnings.totalEarnings)}</strong>
        </article>
        <article className="cook-stat-card">
          <span>From Delivered Orders ({earnings.deliveredOrders})</span>
          <strong>{formatMoney(earnings.orderEarnings)}</strong>
        </article>
        <article className="cook-stat-card">
          <span>
            From Subscriptions ({earnings.acceptedSubscriptions})
          </span>
          <strong>{formatMoney(earnings.subscriptionEarnings)}</strong>
        </article>
        <article className="cook-stat-card">
          <span>Pending (not yet earned)</span>
          <strong>
            {formatMoney(
              earnings.pendingOrderAmount + earnings.pendingSubscriptionAmount
            )}
          </strong>
        </article>
      </div>

      <h3>Last 6 months</h3>
      <div className="cook-month-chart">
        {earnings.monthly.map((row) => (
          <div className="cook-month-row" key={row.month}>
            <span>{monthLabel(row.month)}</span>
            <div className="cook-month-bar-track">
              <div
                className="cook-month-bar"
                style={{ width: `${(row.total / maxMonth) * 100}%` }}
              />
            </div>
            <strong>{formatMoney(row.total)}</strong>
          </div>
        ))}
      </div>

      <h3>Recently delivered orders</h3>
      {earnings.recentDelivered.length === 0 ? (
        <p className="cook-empty-state">No delivered orders yet.</p>
      ) : (
        <div className="cook-table-wrap">
          <table className="cook-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Food</th>
                <th>Customer</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {earnings.recentDelivered.map((order) => (
                <tr key={order._id}>
                  <td>{formatDate(order.updatedAt)}</td>
                  <td>{order.food?.name || "Food item"}</td>
                  <td>{order.customer?.name || "Customer"}</td>
                  <td>{formatMoney(order.totalAmount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="cook-hint">
        Subscription amounts are counted once you accept the request. Order
        amounts are counted when the order is marked Delivered.
      </p>
    </>
  );
}
