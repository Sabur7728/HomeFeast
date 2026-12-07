const mongoose = require("mongoose");

const reviewSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    cook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cook",
      required: true,
    },

    food: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Food",
    },

    // The order or subscription being reviewed (one review each)
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
    },

    subscription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Subscription",
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },

    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  { timestamps: true }
);

reviewSchema.index({ cook: 1, createdAt: -1 });

reviewSchema.index(
  { customer: 1, order: 1 },
  { unique: true, partialFilterExpression: { order: { $type: "objectId" } } }
);

reviewSchema.index(
  { customer: 1, subscription: 1 },
  {
    unique: true,
    partialFilterExpression: { subscription: { $type: "objectId" } },
  }
);

module.exports =
  mongoose.models.Review || mongoose.model("Review", reviewSchema);
