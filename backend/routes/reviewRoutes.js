const express = require("express");
const mongoose = require("mongoose");

const Review = require("../models/Review");
const Order = require("../models/Order");
const Subscription = require("../models/Subscription");
const requireCustomer = require("../middleware/requireCustomer");

const router = express.Router();

// ========================================
// POST /api/reviews
// Rate a delivered order or an accepted subscription
// Body: { orderId | subscriptionId, rating (1-5), comment? }
// ========================================
router.post("/", requireCustomer, async (req, res, next) => {
  try {
    const { orderId, subscriptionId, rating, comment = "" } = req.body || {};

    const stars = Number(rating);

    if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
      return res.status(400).json({
        success: false,
        message: "Rating must be a whole number from 1 to 5.",
      });
    }

    if (typeof comment !== "string" || comment.trim().length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Comment cannot exceed 1000 characters.",
      });
    }

    if (Boolean(orderId) === Boolean(subscriptionId)) {
      return res.status(400).json({
        success: false,
        message: "Choose either an order or a subscription to review.",
      });
    }

    let reviewData;

    if (orderId) {
      if (!mongoose.isValidObjectId(orderId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid order ID.",
        });
      }

      const order = await Order.findOne({
        _id: orderId,
        customer: req.currentUser._id,
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found.",
        });
      }

      if (order.status !== "Delivered") {
        return res.status(400).json({
          success: false,
          message: "You can review an order only after it is delivered.",
        });
      }

      reviewData = { order: order._id, cook: order.cook, food: order.food };
    } else {
      if (!mongoose.isValidObjectId(subscriptionId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid subscription ID.",
        });
      }

      const subscription = await Subscription.findOne({
        _id: subscriptionId,
        customer: req.currentUser._id,
      });

      if (!subscription) {
        return res.status(404).json({
          success: false,
          message: "Subscription not found.",
        });
      }

      if (!["Active", "Completed"].includes(subscription.status)) {
        return res.status(400).json({
          success: false,
          message:
            "You can review a subscription after the cook has accepted it.",
        });
      }

      reviewData = {
        subscription: subscription._id,
        cook: subscription.cook,
        food: subscription.food,
      };
    }

    const review = await Review.create({
      ...reviewData,
      customer: req.currentUser._id,
      rating: stars,
      comment: comment.trim(),
    });

    return res.status(201).json({
      success: true,
      message: "Thank you! Your review has been submitted.",
      review,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already reviewed this.",
      });
    }

    next(error);
  }
});

module.exports = router;
