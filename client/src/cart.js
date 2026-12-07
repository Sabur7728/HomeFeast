// Tiny cart store (localStorage + useSyncExternalStore). No extra packages.
import { useSyncExternalStore } from "react";

const KEY = "homefeast-cart-v1";
const listeners = new Set();

function read() {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let items = read();

function commit(next) {
  items = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(items));
  } catch {
    /* storage may be unavailable; cart still works in memory */
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Same meal + plan + add-ons + note = same cart line
function lineKey(line) {
  const opts = (line.options || []).map((o) => o.name).sort().join("|");
  return [line.foodId, line.plan, opts, (line.note || "").trim()].join("::");
}

export function addToCart(line) {
  const key = lineKey(line);
  const existing = items.find((item) => item.key === key);

  if (existing) {
    commit(
      items.map((item) =>
        item.key === key
          ? { ...item, quantity: Math.min(1000, item.quantity + line.quantity) }
          : item
      )
    );
  } else {
    commit([...items, { ...line, key }]);
  }
}

export function setQuantity(key, quantity) {
  const current = items.find((item) => item.key === key);
  const min = current?.minQuantity || 1;
  let q = Math.max(0, Math.min(1000, Number(quantity) || 0));
  // Catering has a minimum order; going below it removes the line instead
  if (q > 0 && q < min) q = 0;
  commit(
    q === 0
      ? items.filter((item) => item.key !== key)
      : items.map((item) => (item.key === key ? { ...item, quantity: q } : item))
  );
}

export function removeFromCart(key) {
  commit(items.filter((item) => item.key !== key));
}

export function clearCart() {
  commit([]);
}

export function unitPrice(line) {
  return (
    Number(line.price) +
    (line.options || []).reduce((sum, o) => sum + Number(o.extraPrice || 0), 0)
  );
}

export function useCart() {
  const list = useSyncExternalStore(subscribe, () => items);
  const count = list.reduce((sum, item) => sum + item.quantity, 0);
  const total = list.reduce((sum, item) => sum + unitPrice(item) * item.quantity, 0);
  const calories = list.reduce(
    (sum, item) => sum + (Number(item.calories) || 0) * item.quantity,
    0
  );
  return { items: list, count, total, calories };
}
