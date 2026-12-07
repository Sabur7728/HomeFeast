import { useState } from "react";
import { apiRequest } from "../../api";

const SLOT_LABELS = ["Breakfast", "Lunch", "Dinner", "Snacks"];

function toForm(profile) {
  return {
    kitchenName: profile.kitchenName || "",
    description: profile.description || "",
    address: profile.address || "",
    city: profile.city || "",
    phone: profile.phone || "",
    isAvailable: profile.isAvailable !== false,
    cuisines: profile.cuisines || [],
    serviceTypes: profile.serviceTypes?.length ? profile.serviceTypes : ["tiffin"],
    serviceAreasText: (profile.serviceAreas || []).join(", "),
    deliveryTimings: (profile.deliveryTimings || []).map((slot) => ({
      meal: slot.meal,
      from: slot.from,
      to: slot.to,
    })),
  };
}

export default function KitchenProfileForm({
  profile,
  cuisineOptions,
  onSaved,
  onMessage,
  onError,
}) {
  const [form, setForm] = useState(() => toForm(profile));
  const [saving, setSaving] = useState(false);

  // Cuisines saved earlier stay visible even if the admin later removed them
  const allCuisines = [...new Set([...cuisineOptions, ...form.cuisines])];

  function setField(name, value) {
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  function toggleCuisine(name) {
    setForm((previous) => ({
      ...previous,
      cuisines: previous.cuisines.includes(name)
        ? previous.cuisines.filter((item) => item !== name)
        : [...previous.cuisines, name],
    }));
  }

  function toggleService(name) {
    setForm((previous) => {
      const has = previous.serviceTypes.includes(name);
      const next = has
        ? previous.serviceTypes.filter((item) => item !== name)
        : [...previous.serviceTypes, name];
      return { ...previous, serviceTypes: next.length ? next : previous.serviceTypes };
    });
  }

  function updateSlot(index, field, value) {
    setForm((previous) => ({
      ...previous,
      deliveryTimings: previous.deliveryTimings.map((slot, i) =>
        i === index ? { ...slot, [field]: value } : slot
      ),
    }));
  }

  function addSlot() {
    setForm((previous) => ({
      ...previous,
      deliveryTimings: [
        ...previous.deliveryTimings,
        { meal: "Lunch", from: "12:00", to: "14:00" },
      ],
    }));
  }

  function removeSlot(index) {
    setForm((previous) => ({
      ...previous,
      deliveryTimings: previous.deliveryTimings.filter((_, i) => i !== index),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    onMessage("");
    onError("");
    setSaving(true);

    try {
      const data = await apiRequest("/dashboard/cook/profile", {
        method: "PUT",
        body: JSON.stringify({
          kitchenName: form.kitchenName,
          description: form.description,
          address: form.address,
          city: form.city,
          phone: form.phone,
          isAvailable: form.isAvailable,
          cuisines: form.cuisines,
          serviceTypes: form.serviceTypes,
          serviceAreas: form.serviceAreasText
            .split(/[,\n]/)
            .map((item) => item.trim())
            .filter(Boolean),
          deliveryTimings: form.deliveryTimings,
        }),
      });

      onSaved(data.profile);
      onMessage(data.message || "Kitchen profile saved.");
    } catch (err) {
      onError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="cook-food-form" onSubmit={handleSubmit}>
      <div className="cook-form-grid">
        <label>
          Kitchen Name *
          <input
            value={form.kitchenName}
            onChange={(e) => setField("kitchenName", e.target.value)}
            maxLength={100}
            required
          />
        </label>

        <label>
          Contact Phone
          <input
            type="tel"
            value={form.phone}
            onChange={(e) => setField("phone", e.target.value)}
            placeholder="e.g. 9876543210"
          />
        </label>

        <label>
          Kitchen Address *
          <input
            value={form.address}
            onChange={(e) => setField("address", e.target.value)}
            required
          />
        </label>

        <label>
          City *
          <input
            value={form.city}
            onChange={(e) => setField("city", e.target.value)}
            required
          />
        </label>
      </div>

      <label className="cook-description-label">
        About your kitchen
        <textarea
          rows="3"
          value={form.description}
          onChange={(e) => setField("description", e.target.value)}
          maxLength={1000}
          placeholder="Tell customers about your cooking..."
        />
      </label>

      <label className="cook-description-label">
        Service area (localities / pincodes you deliver to)
        <textarea
          rows="2"
          value={form.serviceAreasText}
          onChange={(e) => setField("serviceAreasText", e.target.value)}
          placeholder="e.g. Shivaji Nagar, Gandhi Chowk, 413512"
        />
        <small>Separate with commas.</small>
      </label>

      <fieldset className="cook-plans-fieldset">
        <legend>Services you offer</legend>
        {[
          ["tiffin", "Tiffin / Home Service"],
          ["catering", "Catering Service"],
          ["chef", "Home Chef Service"],
        ].map(([key, label]) => (
          <label className="cook-plan-option" key={key}>
            <input
              type="checkbox"
              checked={form.serviceTypes.includes(key)}
              onChange={() => toggleService(key)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset className="cook-plans-fieldset">
        <legend>Cuisines you cook</legend>
        {allCuisines.length === 0 && <span>No cuisines available.</span>}
        {allCuisines.map((name) => (
          <label className="cook-plan-option" key={name}>
            <input
              type="checkbox"
              checked={form.cuisines.includes(name)}
              onChange={() => toggleCuisine(name)}
            />
            {name}
          </label>
        ))}
      </fieldset>

      <fieldset className="cook-timings-fieldset">
        <legend>Delivery timings</legend>

        {form.deliveryTimings.length === 0 && (
          <p className="cook-hint">
            No delivery slots yet. Add the times you deliver each meal.
          </p>
        )}

        {form.deliveryTimings.map((slot, index) => (
          <div className="cook-slot-row" key={index}>
            <input
              list="cook-slot-labels"
              value={slot.meal}
              onChange={(e) => updateSlot(index, "meal", e.target.value)}
              aria-label="Meal name"
              maxLength={30}
              required
            />
            <input
              type="time"
              value={slot.from}
              onChange={(e) => updateSlot(index, "from", e.target.value)}
              aria-label="From time"
              required
            />
            <span>to</span>
            <input
              type="time"
              value={slot.to}
              onChange={(e) => updateSlot(index, "to", e.target.value)}
              aria-label="To time"
              required
            />
            <button
              type="button"
              className="cook-reject-button"
              onClick={() => removeSlot(index)}
            >
              Remove
            </button>
          </div>
        ))}

        <datalist id="cook-slot-labels">
          {SLOT_LABELS.map((label) => (
            <option key={label} value={label} />
          ))}
        </datalist>

        {form.deliveryTimings.length < 6 && (
          <button
            type="button"
            className="cook-secondary-button"
            onClick={addSlot}
          >
            + Add delivery slot
          </button>
        )}
      </fieldset>

      <label className="cook-plan-option">
        <input
          type="checkbox"
          checked={form.isAvailable}
          onChange={(e) => setField("isAvailable", e.target.checked)}
        />
        Accepting new orders (untick to pause your kitchen)
      </label>

      <button className="add-food-button" type="submit" disabled={saving}>
        {saving ? "Saving..." : "Save Kitchen Profile"}
      </button>
    </form>
  );
}
