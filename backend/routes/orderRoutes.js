
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const Order = require("../models/Order");
const Food = require("../models/Food");
const Cook = require("../models/Cook");
const requireCustomer = require("../middleware/requireCustomer");
const { attachMyReviews } = require("../utils/reviews");

// ========================================
// VALIDATE AND PREPARE CART
// ========================================

async function prepareCart(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Your cart is empty.");
  }

  if (items.length > 30) {
    throw new Error("Maximum 30 different food items are allowed.");
  }

  const preparedItems = [];

  for (const item of items) {
    const foodId = item.foodId || item.food;
    const quantity = Number(item.quantity);
    const plan = item.plan || "Daily";

    if (!mongoose.isValidObjectId(foodId)) {
      throw new Error("Invalid food ID in cart.");
    }

    if (!["Daily", "Weekly", "Monthly"].includes(plan)) {
      throw new Error("Invalid meal plan.");
    }

    const food = await Food.findOne({
      _id: foodId,
      isAvailable: true,
    });

    if (!food) {
      throw new Error("One of the foods is unavailable.");
    }

    const serviceType = food.serviceType || "tiffin";
    const minQuantity = serviceType === "catering" ? food.minQuantity || 1 : 1;
    const maxQuantity = serviceType === "catering" ? 1000 : 50;

    if (
      !Number.isInteger(quantity) ||
      quantity < minQuantity ||
      quantity > maxQuantity
    ) {
      throw new Error(
        `Each food quantity must be between ${minQuantity} and ${maxQuantity}.`
      );
    }

    if (
      serviceType === "tiffin" &&
      (!Array.isArray(food.availablePlans) || !food.availablePlans.includes(plan))
    ) {
      throw new Error(`${food.name} is not available for ${plan} plan.`);
    }

    const cook = await Cook.findOne({
      _id: food.cook,
      verificationStatus: "approved",
      isAvailable: true,
    });

    if (!cook) {
      throw new Error(`Cook for ${food.name} is unavailable.`);
    }

    let unitPrice = Number(food.price);

    if (!Number.isFinite(unitPrice) || unitPrice < 1) {
      throw new Error(`Invalid price for ${food.name}.`);
    }

    // Meal customization: only options the cook offered are accepted,
    // and the price always comes from the database.
    const requested = Array.isArray(item.customization?.options)
      ? item.customization.options
      : [];

    const chosenOptions = [];

    for (const wanted of requested) {
      const wantedName = String(wanted?.name || wanted || "").trim();
      const match = (food.customizationOptions || []).find(
        (option) => option.name === wantedName
      );

      if (!match) {
        throw new Error(`Invalid customization for ${food.name}.`);
      }

      if (!chosenOptions.some((option) => option.name === match.name)) {
        chosenOptions.push({
          name: match.name,
          extraPrice: Number(match.extraPrice) || 0,
        });
      }
    }

    unitPrice += chosenOptions.reduce((sum, option) => sum + option.extraPrice, 0);

    preparedItems.push({
      food: food._id,
      cook: cook._id,
      quantity,
      serviceType,
      unitPrice,
      totalAmount: unitPrice * quantity,
      plan: serviceType === "tiffin" ? plan : "Daily",
      customization: {
        options: chosenOptions,
        note: String(item.customization?.note || "").trim().slice(0, 200),
      },
      calories: Number(food.nutrition?.calories) || 0,
    });
  }

  return preparedItems;
}

// ========================================
// CREATE COD ORDER
// POST /api/orders
// Supports old single-food and new cart
// ========================================

router.post("/", requireCustomer, async (req, res, next) => {
  try {
    const {
      foodId,
      quantity = 1,
      items,
      deliveryAddress,
      plan = "Daily",
      paymentMethod = "COD",
      eventDate,
    } = req.body;

    if (paymentMethod !== "COD") {
      return res.status(400).json({
        success: false,
        message: "For UPI payment, use the online payment checkout.",
      });
    }

    if (
      typeof deliveryAddress !== "string" ||
      !deliveryAddress.trim() ||
      deliveryAddress.trim().length > 500
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid delivery address.",
      });
    }

    // Support old single-food requests
    const cartItems = Array.isArray(items)
      ? items
      : foodId
        ? [{ foodId, quantity, plan }]
        : [];

    const preparedItems = await prepareCart(cartItems);

    // Catering and chef bookings need the date of the event / service
    const needsDate = preparedItems.some((item) => item.serviceType !== "tiffin");
    let cleanEventDate = null;

    if (needsDate) {
      cleanEventDate = new Date(eventDate);
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      if (!eventDate || Number.isNaN(cleanEventDate.getTime())) {
        throw new Error("Event date is required for catering and chef orders.");
      }

      if (cleanEventDate < startOfToday) {
        throw new Error("Invalid event date. Choose today or a later date.");
      }
    }

    // Group foods by cook so existing cook dashboard
    // can continue managing its own orders.
    const cookGroups = new Map();

    for (const item of preparedItems) {
      const cookId = String(item.cook);

      if (!cookGroups.has(cookId)) {
        cookGroups.set(cookId, []);
      }

      cookGroups.get(cookId).push(item);
    }

    const checkoutId = new mongoose.Types.ObjectId().toString();
    const createdOrders = [];

    for (const groupItems of cookGroups.values()) {
      const firstItem = groupItems[0];

      const totalAmount = groupItems.reduce(
        (sum, item) => sum + item.totalAmount,
        0
      );

      const totalQuantity = groupItems.reduce(
        (sum, item) => sum + item.quantity,
        0
      );

      const orderData = {
        customer: req.currentUser._id,

        items: groupItems,

        // Legacy fields for existing single-food screens
        food: groupItems.length === 1 ? firstItem.food : null,
        cook: firstItem.cook,
        quantity: totalQuantity,
        unitPrice: firstItem.unitPrice,

        totalAmount,
        eventDate: groupItems.some((item) => item.serviceType !== "tiffin")
          ? cleanEventDate
          : null,
        deliveryAddress: deliveryAddress.trim(),
        plan: groupItems.length === 1 ? firstItem.plan : "Daily",

        status: "Placed",
        paymentMethod: "COD",
        paymentStatus: "Pending",
        checkoutId,
      };

      const order = await Order.create(orderData);
      createdOrders.push(order);
    }

    const grandTotal = createdOrders.reduce(
      (sum, order) => sum + order.totalAmount,
      0
    );

    return res.status(201).json({
      success: true,
      message: "Cash on Delivery order placed successfully.",
      checkoutId,
      count: createdOrders.length,
      totalAmount: grandTotal,
      orders: createdOrders,
      order: createdOrders[0],
    });
  } catch (error) {
    if (
      error.message === "Your cart is empty." ||
      error.message.includes("Invalid") ||
      error.message.includes("unavailable") ||
      error.message.includes("available for") ||
      error.message.includes("quantity") ||
      error.message.includes("Maximum") ||
      error.message.includes("Event date")
    ) {
      return res.status(400).json({
        success: false,
        message: error.message,
      });
    }

    next(error);
  }
});

// ========================================
// CUSTOMER ORDER HISTORY
// GET /api/orders/my
// ========================================

router.get("/my", requireCustomer, async (req, res, next) => {
  try {
    const orders = await Order.find({
      customer: req.currentUser._id,
    })
      .populate("food", "name image price mealType cuisine")
      .populate("cook", "kitchenName city")
      .populate("items.food", "name image price mealType cuisine")
      .populate("items.cook", "kitchenName city")
      .sort({ createdAt: -1 })
      .lean();

    const ordersWithReviews = await attachMyReviews(
      orders,
      req.currentUser._id,
      "order"
    );

    return res.status(200).json({
      success: true,
      count: ordersWithReviews.length,
      orders: ordersWithReviews,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// SINGLE ORDER DETAILS
// GET /api/orders/:id
// ========================================

router.get("/:id", requireCustomer, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const order = await Order.findOne({
      _id: req.params.id,
      customer: req.currentUser._id,
    })
      .populate("food", "name image price mealType cuisine")
      .populate("cook", "kitchenName city")
      .populate("items.food", "name image price mealType cuisine")
      .populate("items.cook", "kitchenName city");

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    return res.json({
      success: true,
      order,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// CANCEL ORDER
// PATCH /api/orders/:id/cancel
// ========================================

router.patch("/:id/cancel", requireCustomer, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid order ID.",
      });
    }

    const order = await Order.findOne({
      _id: req.params.id,
      customer: req.currentUser._id,
    });

    if (!order) {
      return res.status(404).json({
        success: false,
        message: "Order not found.",
      });
    }

    if (!["Placed", "Accepted"].includes(order.status)) {
      return res.status(400).json({
        success: false,
        message: "This order can no longer be cancelled online.",
      });
    }

    order.status = "Cancelled";
    await order.save();

    return res.json({
      success: true,
      message: "Order cancelled successfully.",
      order,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
