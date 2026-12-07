
const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const Subscription = require("../models/Subscription");
const Food = require("../models/Food");
const Cook = require("../models/Cook");
const requireCustomer = require("../middleware/requireCustomer");
const { attachMyReviews } = require("../utils/reviews");
const { completeExpiredSubscriptions } = require("../utils/subscriptions");

const PLAN_DAYS = {
  Daily: 1,
  Weekly: 7,
  Monthly: 30,
};

router.post("/", requireCustomer, async (req, res, next) => {
  try {
    const {
      foodId,
      plan,
      quantity = 1,
      startDate,
      deliveryAddress,
    } = req.body;

    if (!mongoose.isValidObjectId(foodId)) {
      return res.status(400).json({
        success: false,
        message: "Valid food ID required.",
      });
    }

    if (!Object.prototype.hasOwnProperty.call(PLAN_DAYS, plan)) {
      return res.status(400).json({
        success: false,
        message: "Choose Daily, Weekly, or Monthly.",
      });
    }

    const qty = Number(quantity);

    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      return res.status(400).json({
        success: false,
        message: "Quantity must be between 1 and 50.",
      });
    }

    if (
      typeof deliveryAddress !== "string" ||
      !deliveryAddress.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Delivery address is required.",
      });
    }

    const start = startDate ? new Date(startDate) : new Date();

    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription start date.",
      });
    }

    start.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (start < today) {
      return res.status(400).json({
        success: false,
        message: "Start date cannot be in the past.",
      });
    }

    const food = await Food.findOne({
      _id: foodId,
      isAvailable: true,
    });

    if (!food) {
      return res.status(404).json({
        success: false,
        message: "Food is unavailable.",
      });
    }

    if ((food.serviceType || "tiffin") !== "tiffin") {
      return res.status(400).json({
        success: false,
        message: "Subscriptions are only available for tiffin meals.",
      });
    }

    if (!food.availablePlans.includes(plan)) {
      return res.status(400).json({
        success: false,
        message: "This meal does not support that plan.",
      });
    }

    const cook = await Cook.findOne({
      _id: food.cook,
      verificationStatus: "approved",
      isAvailable: true,
    });

    if (!cook) {
      return res.status(400).json({
        success: false,
        message: "Cook is unavailable.",
      });
    }

    const end = new Date(start);
    end.setDate(end.getDate() + PLAN_DAYS[plan] - 1);

    const unitPrice = Number(food.price);

    const subscription = await Subscription.create({
      customer: req.currentUser._id,
      food: food._id,
      cook: cook._id,
      plan,
      quantity: qty,
      unitPrice,
      totalAmount: unitPrice * qty * PLAN_DAYS[plan],
      startDate: start,
      endDate: end,
      deliveryAddress: deliveryAddress.trim(),
    });

    res.status(201).json({
      success: true,
      message:
        "Subscription request sent. You will see it as Active once the cook accepts it.",
      subscription,
    });
  } catch (error) {
    next(error);
  }
});

// Customer's subscription history
router.get("/my", requireCustomer, async (req, res, next) => {
  try {
    await completeExpiredSubscriptions();

    const subscriptions = await Subscription.find({
      customer: req.currentUser._id,
    })
      .populate("food", "name image price mealType cuisine")
      .populate("cook", "kitchenName city")
      .sort({ createdAt: -1 })
      .lean();

    // Adds `myReview` so the UI can show "Rate" only once
    const withReviews = await attachMyReviews(
      subscriptions,
      req.currentUser._id,
      "subscription"
    );

    res.json({ success: true, subscriptions: withReviews });
  } catch (error) {
    next(error);
  }
});

// Cancel a subscription belonging to the logged-in customer
router.patch("/:id/cancel", requireCustomer, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid subscription ID.",
      });
    }

    const subscription = await Subscription.findOne({
      _id: req.params.id,
      customer: req.currentUser._id,
    });

    if (!subscription) {
      return res.status(404).json({
        success: false,
        message: "Subscription not found.",
      });
    }

    if (!["Pending", "Active"].includes(subscription.status)) {
      return res.status(400).json({
        success: false,
        message: "Only pending or active subscriptions can be cancelled.",
      });
    }

    subscription.status = "Cancelled";
    await subscription.save();

    res.json({
      success: true,
      message: "Subscription cancelled.",
      subscription,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
