
const mongoose = require("mongoose");

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// One delivery time slot, e.g. { meal: "Lunch", from: "12:00", to: "14:00" }
const deliverySlotSchema = new mongoose.Schema(
  {
    meal: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    from: {
      type: String,
      required: true,
      match: [TIME_PATTERN, "Time must be in HH:MM format"],
    },
    to: {
      type: String,
      required: true,
      match: [TIME_PATTERN, "Time must be in HH:MM format"],
    },
  },
  { _id: false }
);

const cookSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    kitchenName: {
      type: String,
      required: [true, "Kitchen name is required"],
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    address: {
      type: String,
      required: [true, "Kitchen address is required"],
      trim: true,
    },

    city: {
      type: String,
      required: true,
      trim: true,
    },

    cuisines: {
      type: [String],
      default: [],
    },

    // Which services this vendor offers: catering, tiffin, chef
    serviceTypes: {
      type: [String],
      enum: ["catering", "tiffin", "chef"],
      default: ["tiffin"],
    },

    // Localities / pincodes the cook delivers to
    serviceAreas: {
      type: [String],
      default: [],
    },

    deliveryTimings: {
      type: [deliverySlotSchema],
      default: [],
    },

    verificationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },

    isAvailable: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Cook", cookSchema);
