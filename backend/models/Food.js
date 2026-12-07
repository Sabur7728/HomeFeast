
const mongoose = require("mongoose");

const foodSchema = new mongoose.Schema(
  {
    // Home cook who prepares this food
    cook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cook",
      required: true,
    },

    // Food details
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },

    // Validated against the admin-managed categories in the routes
    category: {
      type: String,
      trim: true,
      maxlength: 40,
      required: true,
    },

    // Which service this menu item belongs to
    serviceType: {
      type: String,
      enum: ["catering", "tiffin", "chef"],
      default: "tiffin",
    },

    // Catering: minimum plates per order (1 for tiffin / chef)
    minQuantity: {
      type: Number,
      min: 1,
      max: 1000,
      default: 1,
    },

    mealType: {
      type: String,
      enum: ["Veg", "Non-Veg", "Vegan"],
      required: true,
    },

    cuisine: {
      type: String,
      trim: true,
      default: "Indian",
    },

    availablePlans: {
  type: [
    {
      type: String,
      enum: ["Daily", "Weekly", "Monthly"],
    },
  ],
  default: ["Daily"],
},

    price: {
      type: Number,
      required: true,
      min: 1,
    },

    // e.g. "12:30 PM - 1:30 PM"
    deliveryTime: {
      type: String,
      trim: true,
      maxlength: 60,
      default: "",
    },

    image: {
      type: String,
      trim: true,
      default: "",
    },

    isAvailable: {
      type: Boolean,
      default: true,
    },

    // Nutrition per serving (optional, set by the cook)
    nutrition: {
      calories: { type: Number, min: 0, max: 5000, default: 0 },
      protein: { type: Number, min: 0, max: 500, default: 0 },
      carbs: { type: Number, min: 0, max: 1000, default: 0 },
      fat: { type: Number, min: 0, max: 500, default: 0 },
    },

    // Meal customization add-ons, e.g. "Extra roti" +10, "Less spicy" +0
    customizationOptions: {
      type: [
        {
          name: { type: String, trim: true, maxlength: 40, required: true },
          extraPrice: { type: Number, min: 0, max: 5000, default: 0 },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Food", foodSchema);
