const mongoose = require("mongoose");

// Admin-managed food categories (Breakfast, Lunch...) and cuisines (Punjabi...)
const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: 2,
      maxlength: 40,
    },

    // Lower-case copy of name, used to prevent duplicates
    key: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    type: {
      type: String,
      enum: ["category", "cuisine"],
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

categorySchema.index({ type: 1, key: 1 }, { unique: true });

module.exports =
  mongoose.models.Category || mongoose.model("Category", categorySchema);
