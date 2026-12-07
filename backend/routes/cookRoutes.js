const express = require("express");
const mongoose = require("mongoose");

const Food = require("../models/Food");
const Order = require("../models/Order");
const Subscription = require("../models/Subscription");
const User = require("../models/User");

const requireCook = require("../middleware/requireCook");
const { getActiveTaxonomy, findCanonical } = require("../utils/taxonomy");
const { completeExpiredSubscriptions } = require("../utils/subscriptions");

// Mounted at /dashboard/cook. Every route needs a logged-in cook.
const router = express.Router();
router.use(requireCook);

const VALID_MEAL_TYPES = ["Veg", "Non-Veg", "Vegan"];
const VALID_PLANS = ["Daily", "Weekly", "Monthly"];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

function badRequest(res, message) {
  return res.status(400).json({ success: false, message });
}

// Trim, remove blanks / duplicates, and limit the size of a list of strings
function cleanStringList(value, maxItems, maxLength) {
  if (!Array.isArray(value)) return [];

  const seen = new Set();
  const result = [];

  for (const item of value) {
    if (typeof item !== "string") continue;

    const text = item.trim().slice(0, maxLength);
    const key = text.toLowerCase();

    if (!text || seen.has(key)) continue;

    seen.add(key);
    result.push(text);

    if (result.length >= maxItems) break;
  }

  return result;
}

// A cook who adds a catering / chef dish should show up on that service page
async function ensureCookService(cook, serviceType) {
  if (!serviceType) return;

  const current = cook.serviceTypes && cook.serviceTypes.length ? cook.serviceTypes : ["tiffin"];

  if (!current.includes(serviceType)) {
    cook.serviceTypes = [...current, serviceType];
    await cook.save();
  }
}

function buildProfile(cook, user) {
  return {
    _id: cook._id,
    kitchenName: cook.kitchenName,
    description: cook.description || "",
    address: cook.address,
    city: cook.city,
    cuisines: cook.cuisines || [],
    serviceTypes: cook.serviceTypes && cook.serviceTypes.length ? cook.serviceTypes : ["tiffin"],
    serviceAreas: cook.serviceAreas || [],
    deliveryTimings: (cook.deliveryTimings || []).map((slot) => ({
      meal: slot.meal,
      from: slot.from,
      to: slot.to,
    })),
    isAvailable: cook.isAvailable,
    verificationStatus: cook.verificationStatus,
    ownerName: user.name,
    email: user.email,
    phone: user.phone || "",
  };
}

// Validates the add / edit food form. `existing` is the saved food when
// editing, so values that were saved earlier stay valid.
async function parseFoodBody(body, existing = null) {
  const {
    name,
    description,
    category,
    mealType,
    cuisine,
    availablePlans,
    price,
    image,
    deliveryTime,
    nutrition,
    customizationOptions,
    serviceType,
    minQuantity,
  } = body || {};

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof description !== "string" ||
    !description.trim() ||
    typeof category !== "string" ||
    !category.trim() ||
    typeof mealType !== "string" ||
    !mealType.trim() ||
    price === undefined ||
    price === null ||
    price === ""
  ) {
    return { error: "Please fill all required fields." };
  }

  if (name.trim().length > 100) {
    return { error: "Food name cannot exceed 100 characters." };
  }

  if (description.trim().length > 1000) {
    return { error: "Description cannot exceed 1000 characters." };
  }

  const numericPrice = Number(price);

  if (!Number.isFinite(numericPrice) || numericPrice < 1) {
    return { error: "Price must be at least ₹1." };
  }

  if (numericPrice > 100000) {
    return { error: "Price is too high." };
  }

  const taxonomy = await getActiveTaxonomy();

  const allowedCategories = existing?.category
    ? [...taxonomy.categories, existing.category]
    : taxonomy.categories;

  const canonicalCategory = findCanonical(allowedCategories, category);

  if (!canonicalCategory) {
    return { error: "Invalid food category." };
  }

  if (!VALID_MEAL_TYPES.includes(mealType)) {
    return { error: "Invalid meal type." };
  }

  let canonicalCuisine = "Indian";

  if (typeof cuisine === "string" && cuisine.trim()) {
    const allowedCuisines = existing?.cuisine
      ? [...taxonomy.cuisines, existing.cuisine]
      : taxonomy.cuisines;

    canonicalCuisine = findCanonical(allowedCuisines, cuisine);

    if (!canonicalCuisine) {
      return { error: "Invalid cuisine." };
    }
  }

  const cleanService = ["catering", "tiffin", "chef"].includes(serviceType)
    ? serviceType
    : "tiffin";

  let plans = Array.isArray(availablePlans)
    ? [...new Set(availablePlans.filter((plan) => VALID_PLANS.includes(plan)))]
    : [];

  // Meal plans only matter for tiffin; catering and chef are one-time bookings
  if (cleanService !== "tiffin") {
    plans = ["Daily"];
  } else if (!plans.length) {
    return { error: "Select at least one meal plan." };
  }

  let cleanMinQuantity = 1;

  if (cleanService === "catering") {
    cleanMinQuantity = Math.round(Number(minQuantity) || 1);

    if (cleanMinQuantity < 1 || cleanMinQuantity > 1000) {
      return { error: "Minimum order must be between 1 and 1000 plates." };
    }
  }

  const cleanImage = typeof image === "string" ? image.trim() : "";

  if (cleanImage && !/^https?:\/\//i.test(cleanImage)) {
    return { error: "Image URL must start with http:// or https://" };
  }

  const cleanDeliveryTime =
    typeof deliveryTime === "string" ? deliveryTime.trim() : "";

  if (cleanDeliveryTime.length > 60) {
    return { error: "Delivery time cannot exceed 60 characters." };
  }

  // Nutrition (optional)
  const readNumber = (value, max) => {
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(Math.round(n * 10) / 10, max);
  };

  const cleanNutrition = {
    calories: readNumber(nutrition?.calories, 5000),
    protein: readNumber(nutrition?.protein, 500),
    carbs: readNumber(nutrition?.carbs, 1000),
    fat: readNumber(nutrition?.fat, 500),
  };

  // Customization add-ons (optional, max 10)
  const cleanOptions = (Array.isArray(customizationOptions)
    ? customizationOptions
    : []
  )
    .map((option) => ({
      name: String(option?.name || "").trim().slice(0, 40),
      extraPrice: readNumber(option?.extraPrice, 5000),
    }))
    .filter((option) => option.name)
    .slice(0, 10);

  return {
    data: {
      nutrition: cleanNutrition,
      customizationOptions: cleanOptions,
      name: name.trim(),
      description: description.trim(),
      category: canonicalCategory,
      mealType,
      cuisine: canonicalCuisine,
      availablePlans: plans,
      serviceType: cleanService,
      minQuantity: cleanMinQuantity,
      price: numericPrice,
      image: cleanImage,
      deliveryTime: cleanDeliveryTime,
    },
  };
}

// ========================================
// GET /dashboard/cook/profile
// ========================================
router.get("/profile", (req, res) => {
  return res.json({
    success: true,
    profile: buildProfile(req.cook, req.currentUser),
  });
});

// ========================================
// PUT /dashboard/cook/profile
// Kitchen profile, service area and delivery timings
// ========================================
router.put("/profile", async (req, res, next) => {
  try {
    const body = req.body || {};

    const kitchenName =
      typeof body.kitchenName === "string" ? body.kitchenName.trim() : "";
    const address = typeof body.address === "string" ? body.address.trim() : "";
    const city = typeof body.city === "string" ? body.city.trim() : "";
    const description =
      typeof body.description === "string" ? body.description.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";

    if (!kitchenName || !address || !city) {
      return badRequest(res, "Kitchen name, address and city are required.");
    }

    if (kitchenName.length > 100) {
      return badRequest(res, "Kitchen name cannot exceed 100 characters.");
    }

    if (description.length > 1000) {
      return badRequest(res, "Description cannot exceed 1000 characters.");
    }

    if (phone && !PHONE_PATTERN.test(phone)) {
      return badRequest(res, "Enter a valid phone number.");
    }

    if (
      body.isAvailable !== undefined &&
      typeof body.isAvailable !== "boolean"
    ) {
      return badRequest(res, "Invalid availability value.");
    }

    const slots = Array.isArray(body.deliveryTimings)
      ? body.deliveryTimings
      : [];

    if (slots.length > 6) {
      return badRequest(res, "You can add up to 6 delivery time slots.");
    }

    const deliveryTimings = [];

    for (const slot of slots) {
      const meal = typeof slot?.meal === "string" ? slot.meal.trim() : "";
      const from = typeof slot?.from === "string" ? slot.from : "";
      const to = typeof slot?.to === "string" ? slot.to : "";

      if (!meal || meal.length > 30) {
        return badRequest(
          res,
          "Each delivery slot needs a name (max 30 characters)."
        );
      }

      if (!TIME_PATTERN.test(from) || !TIME_PATTERN.test(to)) {
        return badRequest(res, "Delivery times must be valid (HH:MM).");
      }

      if (from >= to) {
        return badRequest(
          res,
          `Delivery slot "${meal}": end time must be after start time.`
        );
      }

      deliveryTimings.push({ meal, from, to });
    }

    req.cook.kitchenName = kitchenName;
    req.cook.address = address;
    req.cook.city = city;
    req.cook.description = description;
    req.cook.cuisines = cleanStringList(body.cuisines, 10, 40);

    const allowedServices = ["catering", "tiffin", "chef"];
    const chosenServices = Array.isArray(body.serviceTypes)
      ? [...new Set(body.serviceTypes.filter((t) => allowedServices.includes(t)))]
      : req.cook.serviceTypes;
    req.cook.serviceTypes = chosenServices.length ? chosenServices : ["tiffin"];
    req.cook.serviceAreas = cleanStringList(body.serviceAreas, 20, 60);
    req.cook.deliveryTimings = deliveryTimings;

    if (typeof body.isAvailable === "boolean") {
      req.cook.isAvailable = body.isAvailable;
    }

    await req.cook.save();

    req.currentUser.phone = phone;
    await User.updateOne({ _id: req.currentUser._id }, { $set: { phone } });

    return res.json({
      success: true,
      message: "Kitchen profile saved.",
      profile: buildProfile(req.cook, req.currentUser),
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// GET /dashboard/cook/foods
// ========================================
router.get("/foods", async (req, res, next) => {
  try {
    const foods = await Food.find({ cook: req.cook._id })
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      count: foods.length,
      foods,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// POST /dashboard/cook/foods
// ========================================
router.post("/foods", async (req, res, next) => {
  try {
    const { data, error } = await parseFoodBody(req.body);

    if (error) return badRequest(res, error);

    const food = await Food.create({
      ...data,
      cook: req.cook._id,
      isAvailable: true,
    });

    await ensureCookService(req.cook, data.serviceType);

    return res.status(201).json({
      success: true,
      message: "Food added successfully.",
      food,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// PUT /dashboard/cook/foods/:id
// Edit menu item (price, plans, details)
// ========================================
router.put("/foods/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return badRequest(res, "Invalid food ID.");
    }

    const food = await Food.findOne({
      _id: req.params.id,
      cook: req.cook._id,
    });

    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food not found in your menu.",
      });
    }

    const { data, error } = await parseFoodBody(req.body, food);

    if (error) return badRequest(res, error);

    food.set(data);
    await food.save();

    await ensureCookService(req.cook, data.serviceType);

    return res.json({
      success: true,
      message: "Food updated successfully.",
      food,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// DELETE /dashboard/cook/foods/:id
// ========================================
router.delete("/foods/:id", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return badRequest(res, "Invalid food ID.");
    }

    const food = await Food.findOne({
      _id: req.params.id,
      cook: req.cook._id,
    });

    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food not found in your menu.",
      });
    }

    const [hasOrders, hasSubscriptions] = await Promise.all([
      Order.exists({ food: food._id }),
      Subscription.exists({ food: food._id }),
    ]);

    if (hasOrders || hasSubscriptions) {
      return res.status(409).json({
        success: false,
        message:
          "This dish has order history, so it cannot be deleted. Mark it as unavailable instead.",
      });
    }

    await food.deleteOne();

    return res.json({
      success: true,
      message: "Food deleted.",
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// PATCH /dashboard/cook/foods/:id/availability
// ========================================
router.patch("/foods/:id/availability", async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return badRequest(res, "Invalid food ID.");
    }

    if (typeof req.body?.isAvailable !== "boolean") {
      return badRequest(res, "Invalid availability value.");
    }

    const food = await Food.findOneAndUpdate(
      { _id: req.params.id, cook: req.cook._id },
      { $set: { isAvailable: req.body.isAvailable } },
      { returnDocument: "after", runValidators: true }
    );

    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food not found in your menu.",
      });
    }

    return res.json({
      success: true,
      message: "Food availability updated.",
      food,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// GET /dashboard/cook/orders
// ========================================
router.get("/orders", async (req, res, next) => {
  try {
    const orders = await Order.find({ cook: req.cook._id })
      .populate("customer", "name email phone")
      .populate("food", "name image price mealType cuisine")
      .populate("items.food", "name image price mealType cuisine")
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// PATCH /dashboard/cook/orders/:id/status
// Accept / reject / move an order forward
// ========================================
router.patch("/orders/:id/status", async (req, res, next) => {
  try {
    const { id } = req.params;
    const status = req.body?.status;

    if (!mongoose.isValidObjectId(id)) {
      return badRequest(res, "Invalid order ID.");
    }

    const allowedTransitions = {
      Placed: ["Accepted", "Cancelled"],
      Accepted: ["Preparing", "Cancelled"],
      Preparing: ["Out for Delivery"],
      "Out for Delivery": ["Delivered"],
      Delivered: [],
      Cancelled: [],
    };

    const order = await Order.findOne({ _id: id, cook: req.cook._id });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found in your kitchen.",
      });
    }

    if (!allowedTransitions[order.status]?.includes(status)) {
      return badRequest(
        res,
        `Invalid status change: ${order.status} to ${status}.`
      );
    }

    order.status = status;
    await order.save();

    return res.status(200).json({
      success: true,
      message: `Order ${status} successfully.`,
      order,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// GET /dashboard/cook/subscriptions
// Subscription requests from customers
// ========================================
router.get("/subscriptions", async (req, res, next) => {
  try {
    await completeExpiredSubscriptions();

    const subscriptions = await Subscription.find({ cook: req.cook._id })
      .populate("customer", "name email phone")
      .populate("food", "name image price mealType cuisine")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      count: subscriptions.length,
      subscriptions,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// PATCH /dashboard/cook/subscriptions/:id/status
// Accept ("Active") or reject ("Rejected") a pending request
// ========================================
router.patch("/subscriptions/:id/status", async (req, res, next) => {
  try {
    const { id } = req.params;
    const status = req.body?.status;

    if (!mongoose.isValidObjectId(id)) {
      return badRequest(res, "Invalid subscription ID.");
    }

    if (!["Active", "Rejected"].includes(status)) {
      return badRequest(res, "Status must be Active (accept) or Rejected.");
    }

    const subscription = await Subscription.findOne({
      _id: id,
      cook: req.cook._id,
    });

    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: "Subscription request not found in your kitchen.",
      });
    }

    if (subscription.status !== "Pending") {
      return badRequest(
        res,
        "Only pending requests can be accepted or rejected."
      );
    }

    if (status === "Active") {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      if (subscription.endDate < startOfToday) {
        return badRequest(
          res,
          "The dates of this request are already in the past. Please reject it."
        );
      }
    }

    subscription.status = status;
    subscription.respondedAt = new Date();
    await subscription.save();

    return res.json({
      success: true,
      message:
        status === "Active"
          ? "Subscription request accepted."
          : "Subscription request rejected.",
      subscription,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// GET /dashboard/cook/earnings
// ========================================
router.get("/earnings", async (req, res, next) => {
  try {
    await completeExpiredSubscriptions();

    const cookId = req.cook._id;
    const now = new Date();

    const rangeStart = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1)
    );

    const byStatus = {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        total: { $sum: "$totalAmount" },
      },
    };

    const byMonth = {
      $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
        count: { $sum: 1 },
        total: { $sum: "$totalAmount" },
      },
    };

    const [orderStatus, subscriptionStatus, orderMonths, subMonths, recent] =
      await Promise.all([
        Order.aggregate([{ $match: { cook: cookId } }, byStatus]),
        Subscription.aggregate([{ $match: { cook: cookId } }, byStatus]),
        Order.aggregate([
          {
            $match: {
              cook: cookId,
              status: "Delivered",
              createdAt: { $gte: rangeStart },
            },
          },
          byMonth,
        ]),
        Subscription.aggregate([
          {
            $match: {
              cook: cookId,
              status: { $in: ["Active", "Completed"] },
              createdAt: { $gte: rangeStart },
            },
          },
          byMonth,
        ]),
        Order.find({ cook: cookId, status: "Delivered" })
          .sort({ updatedAt: -1 })
          .limit(10)
          .populate("customer", "name")
          .populate("food", "name")
          .lean(),
      ]);

    const pick = (rows, statuses) =>
      rows
        .filter((row) => statuses.includes(row._id))
        .reduce(
          (sum, row) => ({
            count: sum.count + row.count,
            total: sum.total + row.total,
          }),
          { count: 0, total: 0 }
        );

    const delivered = pick(orderStatus, ["Delivered"]);
    const ordersInProgress = pick(orderStatus, [
      "Placed",
      "Accepted",
      "Preparing",
      "Out for Delivery",
    ]);
    const subscriptionsEarned = pick(subscriptionStatus, [
      "Active",
      "Completed",
    ]);
    const subscriptionsPending = pick(subscriptionStatus, ["Pending"]);

    // Last 6 months, oldest first
    const monthly = [];

    for (let i = 5; i >= 0; i -= 1) {
      const date = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)
      );
      const month = date.toISOString().slice(0, 7);

      const orderRow = orderMonths.find((row) => row._id === month);
      const subRow = subMonths.find((row) => row._id === month);

      monthly.push({
        month,
        orders: orderRow?.total || 0,
        subscriptions: subRow?.total || 0,
        total: (orderRow?.total || 0) + (subRow?.total || 0),
      });
    }

    return res.json({
      success: true,
      earnings: {
        totalEarnings: delivered.total + subscriptionsEarned.total,
        orderEarnings: delivered.total,
        deliveredOrders: delivered.count,
        subscriptionEarnings: subscriptionsEarned.total,
        acceptedSubscriptions: subscriptionsEarned.count,
        pendingOrderAmount: ordersInProgress.total,
        pendingSubscriptionAmount: subscriptionsPending.total,
        monthly,
        recentDelivered: recent,
      },
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
