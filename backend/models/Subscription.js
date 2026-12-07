
/* backend/models/Subscription.js */
const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    food: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Food",
      required: true,
    },
    cook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cook",
      required: true,
    },
    plan: {
      type: String,
      enum: ["Daily", "Weekly", "Monthly"],
      required: true,
    },
    quantity: {
      type: Number,
      min: 1,
      max: 50,
      default: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 1,
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 1,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    deliveryAddress: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    // Pending -> cook accepts -> Active -> Completed
    // Pending -> cook rejects -> Rejected
    status: {
      type: String,
      enum: ["Pending", "Active", "Completed", "Cancelled", "Rejected"],
      default: "Pending",
    },

    respondedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.Subscription ||
  mongoose.model("Subscription", subscriptionSchema);
