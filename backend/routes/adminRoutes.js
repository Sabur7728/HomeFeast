const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const User = require("../models/User");
const Cook = require("../models/Cook");
const Food = require("../models/Food");
const Order = require("../models/Order");
const Review = require("../models/Review");
const Subscription = require("../models/Subscription");
const Complaint = require("../models/Complaint");
const Category = require("../models/Category");

const { isLoggedIn, isAdmin } = require("../middleware/auth");
const { keyOf } = require("../utils/taxonomy");
const { completeExpiredSubscriptions } = require("../utils/subscriptions");

// These must match the enums in the Order / Subscription / Complaint models
const ORDER_STATUSES = [
  "Placed",
  "Accepted",
  "Preparing",
  "Out for Delivery",
  "Delivered",
  "Cancelled",
];

const SUBSCRIPTION_STATUSES = [
  "Pending",
  "Active",
  "Completed",
  "Cancelled",
  "Rejected",
];

const COMPLAINT_STATUSES = ["Open", "In Review", "Resolved", "Rejected"];

// Har admin API ke liye login aur admin role zaroori hai
router.use(isLoggedIn, isAdmin);

const percent = (part, total) =>
  total > 0 ? Math.round((part / total) * 1000) / 10 : 0;

// Dashboard statistics + business KPIs
router.get("/stats", async (req, res) => {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [
      users,
      roleRows,
      cooks,
      approvedCooks,
      pendingCooks,
      foods,
      orders,
      subscriptions,
      activeSubscriptions,
      pendingSubscriptions,
      openComplaints,
      orderRevenue,
      subscriptionRevenue,
      orderCustomerCounts,
      subscriptionCustomerCounts,
      recentOrderUsers,
      recentSubscriptionUsers,
      recentLoginUsers,
    ] = await Promise.all([
      User.countDocuments(),
      User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
      Cook.countDocuments(),
      Cook.countDocuments({ verificationStatus: "approved" }),
      Cook.countDocuments({ verificationStatus: "pending" }),
      Food.countDocuments(),
      Order.countDocuments(),
      Subscription.countDocuments(),
      Subscription.countDocuments({ status: "Active" }),
      Subscription.countDocuments({ status: "Pending" }),
      Complaint.countDocuments({ status: { $in: ["Open", "In Review"] } }),
      Order.aggregate([
        { $match: { status: "Delivered" } },
        { $group: { _id: null, total: { $sum: "$totalAmount" } } },
      ]),
      Subscription.aggregate([
        { $match: { status: { $in: ["Active", "Completed"] } } },
        { $group: { _id: null, total: { $sum: "$totalAmount" } } },
      ]),
      Order.aggregate([
        { $group: { _id: "$customer", count: { $sum: 1 } } },
      ]),
      Subscription.aggregate([
        { $group: { _id: "$customer", count: { $sum: 1 } } },
      ]),
      Order.distinct("customer", { createdAt: { $gte: thirtyDaysAgo } }),
      Subscription.distinct("customer", { createdAt: { $gte: thirtyDaysAgo } }),
      User.distinct("_id", {
        role: { $ne: "admin" },
        lastLoginAt: { $gte: thirtyDaysAgo },
      }),
    ]);

    const roles = Object.fromEntries(
      roleRows.map((row) => [row._id, row.count])
    );

    const customers = roles.customer || 0;
    const cookAccounts = roles.cook || 0;

    // Orders + subscriptions per customer
    const transactionsPerCustomer = new Map();

    [...orderCustomerCounts, ...subscriptionCustomerCounts].forEach((row) => {
      const key = String(row._id);
      transactionsPerCustomer.set(
        key,
        (transactionsPerCustomer.get(key) || 0) + row.count
      );
    });

    const buyers = transactionsPerCustomer.size;
    const repeatBuyers = [...transactionsPerCustomer.values()].filter(
      (count) => count >= 2
    ).length;

    // Customers or cooks who logged in or ordered in the last 30 days
    const monthlyActive = new Set(
      [
        ...recentOrderUsers,
        ...recentSubscriptionUsers,
        ...recentLoginUsers,
      ].map(String)
    );

    res.json({
      users,
      cooks,
      foods,
      orders,
      subscriptions,
      pendingCooks,
      pendingSubscriptions,
      openComplaints,
      revenue: orderRevenue[0]?.total || 0,
      subscriptionRevenue: subscriptionRevenue[0]?.total || 0,
      kpis: {
        registeredUsers: customers + cookAccounts,
        registeredCustomers: customers,
        registeredCooks: cookAccounts,
        activeSubscriptions,
        // Customers who placed at least one order / subscription
        orderConversionRate: percent(Math.min(buyers, customers), customers),
        // Approved cooks out of all cook registrations
        cookOnboardingRate: percent(approvedCooks, cooks),
        // Customers / cooks active in the last 30 days
        monthlyActiveUsers: monthlyActive.size,
        // Buyers who came back for a second order / subscription
        customerRetentionRate: percent(repeatBuyers, buyers),
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// All cooks
router.get("/cooks", async (req, res) => {
  try {
    const cooks = await Cook.find()
      .populate("user", "name email phone isActive")
      .sort({ createdAt: -1 });

    res.json(cooks);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Approve or reject cook
router.patch("/cooks/:id/verification", async (req, res) => {
  try {
    const { status } = req.body || {};

    if (!["approved", "rejected", "pending"].includes(status)) {
      return res.status(400).json({ error: "Invalid verification status" });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid cook ID" });
    }

    const cook = await Cook.findByIdAndUpdate(
      req.params.id,
      { verificationStatus: status },
      { returnDocument: "after", runValidators: true }
    );

    if (!cook) {
      return res.status(404).json({ error: "Cook not found" });
    }

    res.json({ message: `Cook ${status} successfully`, cook });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// All users
router.get("/users", async (req, res) => {
  try {
    const users = await User.find()
      .select("name email phone role isActive createdAt")
      .sort({ createdAt: -1 });

    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Activate / deactivate user
router.patch("/users/:id/status", async (req, res) => {
  try {
    const { isActive } = req.body || {};

    if (typeof isActive !== "boolean") {
      return res.status(400).json({ error: "isActive must be true or false" });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid user ID" });
    }

    // Admin account ko khud deactivate karne se roko
    if (String(req.params.id) === String(req.session.userId) && !isActive) {
      return res.status(400).json({
        error: "You cannot deactivate your own account",
      });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { returnDocument: "after", runValidators: true }
    ).select("name email role isActive");

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    res.json({ message: "User status updated", user });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// All food items
router.get("/foods", async (req, res) => {
  try {
    const foods = await Food.find()
      .populate({
        path: "cook",
        populate: { path: "user", select: "name email" },
      })
      .sort({ createdAt: -1 });

    res.json(foods);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Make food available / unavailable
router.patch("/foods/:id/status", async (req, res) => {
  try {
    const { isAvailable } = req.body || {};

    if (typeof isAvailable !== "boolean") {
      return res.status(400).json({
        error: "isAvailable must be true or false",
      });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid food ID" });
    }

    const food = await Food.findByIdAndUpdate(
      req.params.id,
      { isAvailable },
      { returnDocument: "after", runValidators: true }
    );

    if (!food) {
      return res.status(404).json({ error: "Food not found" });
    }

    res.json({ message: "Food status updated", food });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// All orders
router.get("/orders", async (req, res) => {
  try {
    const orders = await Order.find()
      .populate("customer", "name email")
      .populate("food", "name")
      .populate({
        path: "cook",
        populate: { path: "user", select: "name email" },
      })
      .sort({ createdAt: -1 });

    res.json(orders);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update order status
router.patch("/orders/:id/status", async (req, res) => {
  try {
    const { status } = req.body || {};

    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid order status" });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid order ID" });
    }

    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { status },
      { returnDocument: "after", runValidators: true }
    );

    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }

    res.json({ message: "Order status updated", order });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// All subscriptions (monitoring)
router.get("/subscriptions", async (req, res) => {
  try {
    await completeExpiredSubscriptions();

    const subscriptions = await Subscription.find()
      .populate("customer", "name email")
      .populate("food", "name")
      .populate({
        path: "cook",
        populate: { path: "user", select: "name email" },
      })
      .sort({ createdAt: -1 });

    res.json(subscriptions);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update subscription status (e.g. cancel a disputed subscription)
router.patch("/subscriptions/:id/status", async (req, res) => {
  try {
    const { status } = req.body || {};

    if (!SUBSCRIPTION_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid subscription status" });
    }

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid subscription ID" });
    }

    const subscription = await Subscription.findByIdAndUpdate(
      req.params.id,
      { status },
      { returnDocument: "after", runValidators: true }
    );

    if (!subscription) {
      return res.status(404).json({ error: "Subscription not found" });
    }

    res.json({ message: "Subscription status updated", subscription });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// All reviews
router.get("/reviews", async (req, res) => {
  try {
    const reviews = await Review.find()
      .populate("customer", "name email")
      .populate("cook", "kitchenName")
      .populate("food", "name")
      .sort({ createdAt: -1 });

    res.json(reviews);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete inappropriate review
router.delete("/reviews/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid review ID" });
    }

    const review = await Review.findByIdAndDelete(req.params.id);

    if (!review) {
      return res.status(404).json({ error: "Review not found" });
    }

    res.json({ message: "Review deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ========================================
// Complaints and disputes
// ========================================
router.get("/complaints", async (req, res) => {
  try {
    const complaints = await Complaint.find()
      .populate("customer", "name email phone")
      .populate("cook", "kitchenName")
      .populate({
        path: "order",
        select: "food totalAmount status",
        populate: { path: "food", select: "name" },
      })
      .populate({
        path: "subscription",
        select: "food plan status",
        populate: { path: "food", select: "name" },
      })
      .sort({ createdAt: -1 });

    res.json(complaints);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update status and send a response to the customer
router.patch("/complaints/:id", async (req, res) => {
  try {
    const { status, adminResponse } = req.body || {};

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid complaint ID" });
    }

    if (!COMPLAINT_STATUSES.includes(status)) {
      return res.status(400).json({ error: "Invalid complaint status" });
    }

    if (
      adminResponse !== undefined &&
      (typeof adminResponse !== "string" || adminResponse.trim().length > 2000)
    ) {
      return res
        .status(400)
        .json({ error: "Response cannot exceed 2000 characters" });
    }

    const update = {
      status,
      resolvedAt: ["Resolved", "Rejected"].includes(status) ? new Date() : null,
    };

    if (adminResponse !== undefined) {
      update.adminResponse = adminResponse.trim();
    }

    const complaint = await Complaint.findByIdAndUpdate(
      req.params.id,
      update,
      { returnDocument: "after", runValidators: true }
    );

    if (!complaint) {
      return res.status(404).json({ error: "Complaint not found" });
    }

    res.json({ message: "Complaint updated", complaint });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ========================================
// Categories and cuisines
// ========================================
const fieldForType = (type) => (type === "cuisine" ? "cuisine" : "category");

// How many dishes use each category / cuisine (exact name)
async function usageCount(type, name) {
  return Food.countDocuments({ [fieldForType(type)]: name });
}

// The last active category / cuisine cannot be removed or disabled
async function isLastActive(item) {
  if (!item.isActive) return false;

  const activeCount = await Category.countDocuments({
    type: item.type,
    isActive: true,
  });

  return activeCount <= 1;
}

router.get("/categories", async (req, res) => {
  try {
    const items = await Category.find().sort({ type: 1, name: 1 }).lean();

    const [categoryUsage, cuisineUsage] = await Promise.all([
      Food.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
      Food.aggregate([{ $group: { _id: "$cuisine", count: { $sum: 1 } } }]),
    ]);

    const usage = {
      category: new Map(categoryUsage.map((row) => [row._id, row.count])),
      cuisine: new Map(cuisineUsage.map((row) => [row._id, row.count])),
    };

    res.json(
      items.map((item) => ({
        ...item,
        usageCount: usage[item.type].get(item.name) || 0,
      }))
    );
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/categories", async (req, res) => {
  try {
    const { type } = req.body || {};
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";

    if (!["category", "cuisine"].includes(type)) {
      return res.status(400).json({ error: "Type must be category or cuisine" });
    }

    if (name.length < 2 || name.length > 40) {
      return res
        .status(400)
        .json({ error: "Name must be between 2 and 40 characters" });
    }

    const exists = await Category.exists({ type, key: keyOf(name) });

    if (exists) {
      return res
        .status(409)
        .json({ error: `This ${type} already exists` });
    }

    const item = await Category.create({ type, name, key: keyOf(name) });

    res.status(201).json({ message: `${name} added`, item });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "This name already exists" });
    }

    res.status(500).json({ error: error.message });
  }
});

// Rename and / or activate / deactivate
router.patch("/categories/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid ID" });
    }

    const item = await Category.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ error: "Category not found" });
    }

    const { isActive } = req.body || {};
    const hasName = req.body?.name !== undefined;

    if (isActive !== undefined && typeof isActive !== "boolean") {
      return res.status(400).json({ error: "isActive must be true or false" });
    }

    if (isActive === false && (await isLastActive(item))) {
      return res.status(400).json({
        error: `At least one ${item.type} must stay active`,
      });
    }

    const oldName = item.name;

    if (hasName) {
      const name = typeof req.body.name === "string" ? req.body.name.trim() : "";

      if (name.length < 2 || name.length > 40) {
        return res
          .status(400)
          .json({ error: "Name must be between 2 and 40 characters" });
      }

      const duplicate = await Category.exists({
        type: item.type,
        key: keyOf(name),
        _id: { $ne: item._id },
      });

      if (duplicate) {
        return res
          .status(409)
          .json({ error: `This ${item.type} already exists` });
      }

      item.name = name;
      item.key = keyOf(name);
    }

    if (isActive !== undefined) item.isActive = isActive;

    await item.save();

    // Keep existing dishes in sync when a name is changed
    if (hasName && oldName !== item.name) {
      await Food.updateMany(
        { [fieldForType(item.type)]: oldName },
        { $set: { [fieldForType(item.type)]: item.name } }
      );

      if (item.type === "cuisine") {
        await Cook.updateMany(
          { cuisines: oldName },
          { $set: { "cuisines.$[match]": item.name } },
          { arrayFilters: [{ match: oldName }] }
        );
      }
    }

    res.json({ message: "Updated successfully", item });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ error: "This name already exists" });
    }

    res.status(500).json({ error: error.message });
  }
});

router.delete("/categories/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid ID" });
    }

    const item = await Category.findById(req.params.id);

    if (!item) {
      return res.status(404).json({ error: "Category not found" });
    }

    if (await isLastActive(item)) {
      return res.status(400).json({
        error: `At least one ${item.type} must stay active`,
      });
    }

    const used = await usageCount(item.type, item.name);

    if (used > 0) {
      return res.status(409).json({
        error: `${item.name} is used by ${used} food item(s). Deactivate it instead of deleting.`,
      });
    }

    await item.deleteOne();

    res.json({ message: `${item.name} deleted` });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
