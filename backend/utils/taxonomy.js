const Category = require("../models/Category");

const DEFAULT_CATEGORIES = ["Breakfast", "Lunch", "Dinner", "Snacks", "Dessert"];

const DEFAULT_CUISINES = [
  "Indian",
  "North Indian",
  "South Indian",
  "Punjabi",
  "Maharashtrian",
  "Gujarati",
  "Bengali",
  "Rajasthani",
  "Chinese",
  "Continental",
];

const keyOf = (name) => String(name || "").trim().toLowerCase();

// Create the default categories / cuisines the first time the app starts.
// Only runs for a type that has no records at all, so admin changes are kept.
async function ensureDefaultTaxonomy() {
  const groups = [
    ["category", DEFAULT_CATEGORIES],
    ["cuisine", DEFAULT_CUISINES],
  ];

  for (const [type, names] of groups) {
    const existing = await Category.countDocuments({ type });

    if (existing > 0) continue;

    try {
      await Category.insertMany(
        names.map((name) => ({ type, name, key: keyOf(name) })),
        { ordered: false }
      );
    } catch (error) {
      // Another server instance may have inserted them at the same time
      if (error.code !== 11000 && !error.writeErrors) throw error;
    }
  }
}

// Active names used by the food forms and filters.
// Falls back to the defaults if the collection is empty.
async function getActiveTaxonomy() {
  const items = await Category.find({ isActive: true })
    .sort({ name: 1 })
    .select("name type")
    .lean();

  const categories = items
    .filter((item) => item.type === "category")
    .map((item) => item.name);

  const cuisines = items
    .filter((item) => item.type === "cuisine")
    .map((item) => item.name);

  return {
    categories: categories.length ? categories : [...DEFAULT_CATEGORIES],
    cuisines: cuisines.length ? cuisines : [...DEFAULT_CUISINES],
  };
}

// Case-insensitive match. Returns the stored spelling or null.
function findCanonical(list, value) {
  const wanted = keyOf(value);
  return list.find((item) => keyOf(item) === wanted) || null;
}

module.exports = {
  DEFAULT_CATEGORIES,
  DEFAULT_CUISINES,
  keyOf,
  ensureDefaultTaxonomy,
  getActiveTaxonomy,
  findCanonical,
};
