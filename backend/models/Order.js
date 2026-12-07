
const mongoose = require("mongoose");

// ========================================
// CART ITEM SCHEMA
// ========================================

const orderItemSchema = new mongoose.Schema(
  {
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

    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 1000,
    },

    serviceType: {
      type: String,
      enum: ["catering", "tiffin", "chef"],
      default: "tiffin",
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

    plan: {
      type: String,
      enum: ["Daily", "Weekly", "Monthly"],
      default: "Daily",
    },

    // Meal customization chosen by the customer
    customization: {
      options: [
        {
          name: { type: String, trim: true, maxlength: 40 },
          extraPrice: { type: Number, min: 0, default: 0 },
        },
      ],
      note: { type: String, trim: true, maxlength: 200, default: "" },
    },

    // Calories per serving at the time of ordering
    calories: { type: Number, min: 0, default: 0 },
  },
  { _id: true }
);

// ========================================
// MAIN ORDER SCHEMA
// ========================================

const orderSchema = new mongoose.Schema(
  {
    customer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Multiple cart items
    items: {
      type: [orderItemSchema],
      default: [],
    },

    // Legacy single-food order support
    food: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Food",
      default: null,
    },

    cook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cook",
      default: null,
    },

    quantity: {
      type: Number,
      min: 1,
      max: 20000,
      default: 1,
    },

    // Event / service date for catering and chef bookings
    eventDate: {
      type: Date,
      default: null,
    },

    unitPrice: {
      type: Number,
      min: 1,
      default: 1,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 1,
    },

    deliveryAddress: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    plan: {
      type: String,
      enum: ["Daily", "Weekly", "Monthly"],
      default: "Daily",
    },

    status: {
      type: String,
      enum: [
        "Placed",
        "Accepted",
        "Preparing",
        "Out for Delivery",
        "Delivered",
        "Cancelled",
      ],
      default: "Placed",
    },

    // Payment method
    paymentMethod: {
      type: String,
      enum: ["UPI", "COD"],
      default: "COD",
    },

    // Payment status
    paymentStatus: {
      type: String,
      enum: ["Pending", "Paid", "Failed", "Refunded"],
      default: "Pending",
    },

    // Razorpay details
    razorpayOrderId: {
      type: String,
      default: "",
      index: true,
    },

    razorpayPaymentId: {
      type: String,
      unique: true,
      sparse: true,
    },

    razorpaySignature: {
      type: String,
      default: "",
    },

    // Shared checkout reference
    checkoutId: {
      type: String,
      default: "",
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// ========================================
// VALIDATION
// ========================================

orderSchema.pre("validate", function () {
  const hasCartItems = this.items && this.items.length > 0;
  const hasLegacyFood = this.food && this.cook;

  if (!hasCartItems && !hasLegacyFood) {
    this.invalidate(
      "items",
      "At least one food item is required."
    );
  }

  if (hasCartItems) {
    const calculatedTotal = this.items.reduce(
      (sum, item) => sum + item.totalAmount,
      0
    );

    if (this.totalAmount !== calculatedTotal) {
      this.invalidate(
        "totalAmount",
        "Order total does not match cart items."
      );
    }
  }

    if (hasCartItems) {
    const calculatedTotal = this.items.reduce(
      (sum, item) => sum + item.totalAmount,
      0
    );

    if (this.totalAmount !== calculatedTotal) {
      this.invalidate(
        "totalAmount",
        "Order total does not match cart items."
      );
    }
  }

});

module.exports =
  mongoose.models.Order ||
  mongoose.model("Order", orderSchema);
