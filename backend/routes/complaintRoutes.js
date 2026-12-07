const express = require("express");
const mongoose = require("mongoose");

const Complaint = require("../models/Complaint");
const Order = require("../models/Order");
const Subscription = require("../models/Subscription");
const requireCustomer = require("../middleware/requireCustomer");

const router = express.Router();

// ========================================
// POST /api/complaints
// Customer raises a complaint / dispute for admin to handle
// Body: { subject, description, orderId?, subscriptionId? }
// ========================================
router.post("/", requireCustomer, async (req, res, next) => {
  try {
    const { subject, description, orderId, subscriptionId } = req.body || {};

    const cleanSubject = typeof subject === "string" ? subject.trim() : "";
    const cleanDescription =
      typeof description === "string" ? description.trim() : "";

    if (cleanSubject.length < 3 || cleanSubject.length > 120) {
      return res.status(400).json({
        success: false,
        message: "Subject must be between 3 and 120 characters.",
      });
    }

    if (cleanDescription.length < 10 || cleanDescription.length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Description must be between 10 and 2000 characters.",
      });
    }

    if (orderId && subscriptionId) {
      return res.status(400).json({
        success: false,
        message: "A complaint can be linked to an order or a subscription, not both.",
      });
    }

    const complaintData = {
      customer: req.currentUser._id,
      subject: cleanSubject,
      description: cleanDescription,
    };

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

      complaintData.order = order._id;
      complaintData.cook = order.cook;
    }

    if (subscriptionId) {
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

      complaintData.subscription = subscription._id;
      complaintData.cook = subscription.cook;
    }

    const complaint = await Complaint.create(complaintData);

    return res.status(201).json({
      success: true,
      message: "Your complaint has been submitted. Our team will review it.",
      complaint,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// GET /api/complaints/my
// ========================================
router.get("/my", requireCustomer, async (req, res, next) => {
  try {
    const complaints = await Complaint.find({
      customer: req.currentUser._id,
    })
      .populate("cook", "kitchenName")
      .populate({
        path: "order",
        select: "food totalAmount createdAt",
        populate: { path: "food", select: "name" },
      })
      .populate({
        path: "subscription",
        select: "food plan",
        populate: { path: "food", select: "name" },
      })
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
