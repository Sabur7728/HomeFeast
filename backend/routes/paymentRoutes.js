
const express = require("express");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const mongoose = require("mongoose");

const router = express.Router();

const Order = require("../models/Order");
const Food = require("../models/Food");
const Cook = require("../models/Cook");
const requireCustomer = require("../middleware/requireCustomer");

// ========================================
// RAZORPAY CONFIGURATION
// ========================================

if (
  !process.env.RAZORPAY_KEY_ID ||
  !process.env.RAZORPAY_KEY_SECRET
) {
  console.warn("WARNING: Razorpay keys are missing from .env");
}

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID || "",
  key_secret: process.env.RAZORPAY_KEY_SECRET || "",
});

// ========================================
// VALIDATE CART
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

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      throw new Error("Quantity must be between 1 and 50.");
    }

    if (!["Daily", "Weekly", "Monthly"].includes(plan)) {
      throw new Error("Invalid meal plan.");
    }

    const food = await Food.findOne({
      _id: foodId,
      isAvailable: true,
    });

    if (!food || !food.availablePlans?.includes(plan)) {
      throw new Error("Food unavailable for the selected plan.");
    }

    const cook = await Cook.findOne({
      _id: food.cook,
      verificationStatus: "approved",
      isAvailable: true,
    });

    if (!cook) {
      throw new Error(`Cook for ${food.name} is unavailable.`);
    }

    const unitPrice = Number(food.price);

    if (!Number.isFinite(unitPrice) || unitPrice < 1) {
      throw new Error(`Invalid price for ${food.name}.`);
    }

    preparedItems.push({
      food: food._id,
      cook: cook._id,
      quantity,
      unitPrice,
      totalAmount: unitPrice * quantity,
      plan,
    });
  }

  return preparedItems;
}

// ========================================
// GROUP CART ITEMS BY COOK
// ========================================

function groupItemsByCook(items) {
  const groups = new Map();

  for (const item of items) {
    const cookId = String(item.cook);

    if (!groups.has(cookId)) {
      groups.set(cookId, []);
    }

    groups.get(cookId).push(item);
  }

  return Array.from(groups.values());
}

// ========================================
// CREATE RAZORPAY CHECKOUT
// POST /api/payments/create-order
// ========================================

router.post("/create-order", requireCustomer, async (req, res, next) => {
  try {
    if (
      !process.env.RAZORPAY_KEY_ID ||
      !process.env.RAZORPAY_KEY_SECRET
    ) {
      return res.status(503).json({
        success: false,
        message: "Online payment is not configured. Please use COD.",
      });
    }

    const {
      items,
      foodId,
      quantity = 1,
      plan = "Daily",
      deliveryAddress,
    } = req.body;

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

    // Legacy single-food compatibility
    const cartItems = Array.isArray(items)
      ? items
      : foodId
        ? [{ foodId, quantity, plan }]
        : [];

    const preparedItems = await prepareCart(cartItems);

    const grandTotal = preparedItems.reduce(
      (sum, item) => sum + item.totalAmount,
      0
    );

    if (!Number.isSafeInteger(Math.round(grandTotal * 100))) {
      return res.status(400).json({
        success: false,
        message: "Order amount is too large.",
      });
    }

    const amountInPaise = Math.round(grandTotal * 100);

    if (amountInPaise < 100) {
      return res.status(400).json({
        success: false,
        message: "Minimum payment amount is ₹1.",
      });
    }

    const checkoutId = new mongoose.Types.ObjectId().toString();

    // Store validated cart snapshot in Razorpay notes.
    // Razorpay notes have a size limit, so keep them compact.
    const checkoutItems = preparedItems.map((item) => ({
      foodId: String(item.food),
      cookId: String(item.cook),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      totalAmount: item.totalAmount,
      plan: item.plan,
    }));

    const razorpayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `hf_${Date.now()}`,
      notes: {
        customerId: String(req.currentUser._id),
        checkoutId,
        deliveryAddress: deliveryAddress.trim(),
        items: JSON.stringify(checkoutItems),
      },
    });

    return res.status(200).json({
      success: true,
      key: process.env.RAZORPAY_KEY_ID,
      razorpayOrderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      checkoutId,
      totalAmount: grandTotal,
      customer: {
        name: req.currentUser.name || "",
        email: req.currentUser.email || "",
        contact: req.currentUser.phone || "",
      },
    });
  } catch (error) {
    if (
      error.message.includes("cart") ||
      error.message.includes("Invalid") ||
      error.message.includes("unavailable") ||
      error.message.includes("quantity") ||
      error.message.includes("Maximum")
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
// VERIFY RAZORPAY PAYMENT
// POST /api/payments/verify
// ========================================

router.post("/verify", requireCustomer, async (req, res, next) => {
  try {
    if (!process.env.RAZORPAY_KEY_SECRET) {
      return res.status(503).json({
        success: false,
        message: "Payment verification is not configured.",
      });
    }

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = req.body;

    if (
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment verification details are missing.",
      });
    }

    // Verify signature
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    const receivedBuffer = Buffer.from(razorpay_signature, "hex");
    const expectedBuffer = Buffer.from(expectedSignature, "hex");

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment signature verification failed.",
      });
    }

    // Fetch Razorpay order
    const razorpayOrder = await razorpay.orders.fetch(
      razorpay_order_id
    );

    const notes = razorpayOrder.notes || {};

    if (notes.customerId !== String(req.currentUser._id)) {
      return res.status(403).json({
        success: false,
        message: "This payment does not belong to your account.",
      });
    }

    // Check duplicate payment
    const existingOrder = await Order.findOne({
      razorpayPaymentId: razorpay_payment_id,
      customer: req.currentUser._id,
    });

    if (existingOrder) {
      const existingOrders = await Order.find({
        checkoutId: existingOrder.checkoutId,
        customer: req.currentUser._id,
      })
        .populate("items.food", "name image price")
        .populate("food", "name image price")
        .populate("cook", "kitchenName city");

      return res.status(200).json({
        success: true,
        message: "Payment already verified. Order confirmed.",
        order: existingOrder,
        orders: existingOrders,
      });
    }

    // Fetch actual payment
    const payment = await razorpay.payments.fetch(
      razorpay_payment_id
    );

    if (
      payment.order_id !== razorpay_order_id ||
      payment.status !== "captured"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment is not captured. Please check payment status.",
      });
    }

    if (
      payment.amount !== razorpayOrder.amount ||
      payment.currency !== "INR"
    ) {
      return res.status(400).json({
        success: false,
        message: "Payment amount does not match the order amount.",
      });
    }

    let checkoutItems;

    try {
      checkoutItems = JSON.parse(notes.items || "[]");
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid checkout item details.",
      });
    }

    // Revalidate all food, cook, quantity and price details
    const preparedItems = await prepareCart(
      checkoutItems.map((item) => ({
        foodId: item.foodId,
        quantity: item.quantity,
        plan: item.plan,
      }))
    );

    if (preparedItems.length !== checkoutItems.length) {
      return res.status(400).json({
        success: false,
        message: "Cart details could not be validated.",
      });
    }

    let calculatedTotal = 0;

    for (let index = 0; index < preparedItems.length; index++) {
      const actual = preparedItems[index];
      const snapshot = checkoutItems[index];

      if (
        String(actual.food) !== snapshot.foodId ||
        String(actual.cook) !== snapshot.cookId ||
        actual.quantity !== Number(snapshot.quantity) ||
        actual.unitPrice !== Number(snapshot.unitPrice) ||
        actual.totalAmount !== Number(snapshot.totalAmount) ||
        actual.plan !== snapshot.plan
      ) {
        return res.status(400).json({
          success: false,
          message: "Food price or cart details changed. Contact support.",
        });
      }

      calculatedTotal += actual.totalAmount;
    }

    if (
      Math.round(calculatedTotal * 100) !== razorpayOrder.amount ||
      notes.checkoutId !== razorpayOrder.notes.checkoutId
    ) {
      return res.status(400).json({
        success: false,
        message: "Checkout total could not be verified.",
      });
    }

    // Group cart items by cook
    const cookGroups = groupItemsByCook(preparedItems);

    const checkoutId = notes.checkoutId;
    const createdOrders = [];

    // Create one order per cook
    for (const groupItems of cookGroups) {
      const firstItem = groupItems[0];

      const totalAmount = groupItems.reduce(
        (sum, item) => sum + item.totalAmount,
        0
      );

      const totalQuantity = groupItems.reduce(
        (sum, item) => sum + item.quantity,
        0
      );

      const order = await Order.create({
        customer: req.currentUser._id,
        items: groupItems,

        // Legacy fields
        food: groupItems.length === 1 ? firstItem.food : null,
        cook: firstItem.cook,
        quantity: totalQuantity,
        unitPrice: firstItem.unitPrice,

        totalAmount,
        deliveryAddress: notes.deliveryAddress,
        plan: groupItems.length === 1 ? firstItem.plan : "Daily",

        status: "Placed",
        paymentMethod: "UPI",
        paymentStatus: "Paid",

        razorpayOrderId: razorpay_order_id,
        razorpayPaymentId: razorpay_payment_id,
        razorpaySignature: razorpay_signature,

        checkoutId,
      });

      createdOrders.push(order);
    }

    return res.status(201).json({
      success: true,
      message: "UPI payment successful. Your cart order is confirmed.",
      checkoutId,
      count: createdOrders.length,
      totalAmount: calculatedTotal,
      order: createdOrders[0],
      orders: createdOrders,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
