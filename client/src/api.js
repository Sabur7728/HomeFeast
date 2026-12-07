// Backend URL. For deployment set VITE_API_URL in client/.env.production
export const API_BASE = (
  (import.meta.env.VITE_API_URL ??
    (import.meta.env.PROD ? "" : "http://localhost:7000"))
).replace(/\/+$/, "");

// JSON request helper. Throws an Error (with .status) on failure.
export async function apiRequest(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: "include",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch (networkError) {
    if (networkError.name === "AbortError") throw networkError;

    const error = new Error(
      "Cannot reach the server. Check that the backend is running."
    );
    error.status = 0;
    throw error;
  }

  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    const error = new Error(
      "Backend did not return JSON. Check the backend server and API route."
    );
    error.status = response.status;
    throw error;
  }

  const data = await response.json();

  if (!response.ok || data.success === false) {
    const error = new Error(data.message || data.error || "Request failed.");
    error.status = response.status;
    throw error;
  }

  return data;
}

export function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", { dateStyle: "medium" });
}

export function formatTime12(value) {
  if (!/^\d{2}:\d{2}$/.test(value || "")) return value || "";
  const [h, m] = value.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${suffix}`;
}
