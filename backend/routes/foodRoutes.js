
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const Food = require("../models/Food");
const Cook = require("../models/Cook");
const Review = require("../models/Review");

// GET /api/foods
// Customer ke liye available foods aur search filters
router.get("/", async (req, res) => {
  try {
    // Query values can be arrays when a parameter is repeated, so only accept strings
    const text = (value) => (typeof value === "string" ? value : "");

    const search = text(req.query.search);
    const category = text(req.query.category).trim();
    const mealType = text(req.query.mealType);
    const cuisine = text(req.query.cuisine);
    const city = text(req.query.city);
    const area = text(req.query.area);
    const cookId = text(req.query.cook).trim();
    const minPrice = text(req.query.minPrice);
    const maxPrice = text(req.query.maxPrice);
    const plan = text(req.query.plan);

    const escapeRegex = (value) =>
      value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const filter = { isAvailable: true };

    // Food name, description aur cuisine se search
    if (search.trim()) {
      const searchRegex = {
        $regex: escapeRegex(search.trim()),
        $options: "i",
      };

      filter.$or = [
        { name: searchRegex },
        { description: searchRegex },
        { cuisine: searchRegex },
        { category: searchRegex },
      ];
    }

    if (category) {
      filter.category = category;
    }

    if (["Veg", "Non-Veg", "Vegan"].includes(mealType)) {
      filter.mealType = mealType;
    }

    if (cuisine.trim()) {
      filter.cuisine = {
        $regex: escapeRegex(cuisine.trim()),
        $options: "i",
      };
    }

    if (minPrice !== "") {
      const min = Number(minPrice);

      if (!Number.isFinite(min) || min < 0) {
        return res.status(400).json({
          success: false,
          message: "Minimum price invalid hai.",
        });
      }

      filter.price = { ...filter.price, $gte: min };
    }

    if (maxPrice !== "") {
      const max = Number(maxPrice);

      if (!Number.isFinite(max) || max < 0) {
        return res.status(400).json({
          success: false,
          message: "Maximum price invalid hai.",
        });
      }

      filter.price = { ...filter.price, $lte: max };
    }

    if (
      filter.price?.$gte !== undefined &&
      filter.price?.$lte !== undefined &&
      filter.price.$gte > filter.price.$lte
    ) {
      return res.status(400).json({
        success: false,
        message: "Minimum price maximum price se zyada hai.",
      });
    }

    if (["Daily", "Weekly", "Monthly"].includes(plan)) {
      filter.availablePlans = plan;
    }

    const serviceType = typeof req.query.serviceType === "string" ? req.query.serviceType : "";

    if (serviceType === "tiffin") {
      // Older dishes were saved before service types existed, so they count as tiffin
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ serviceType: "tiffin" }, { serviceType: { $exists: false } }] },
      ];
    } else if (["catering", "chef"].includes(serviceType)) {
      filter.serviceType = serviceType;
    }

    // Sirf approved aur available cooks ke foods show honge
    const cookFilter = {
      verificationStatus: "approved",
      isAvailable: true,
    };

    if (city.trim()) {
      cookFilter.city = {
        $regex: escapeRegex(city.trim()),
        $options: "i",
      };
    }

    if (area.trim()) {
      const areaRegex = {
        $regex: escapeRegex(area.trim()),
        $options: "i",
      };

      cookFilter.$or = [{ serviceAreas: areaRegex }, { address: areaRegex }];
    }

    const cooks = await Cook.find(cookFilter).select("_id").lean();
    const cookIds = cooks.map((cook) => cook._id);

    if (cookIds.length === 0) {
      return res.json({
        success: true,
        count: 0,
        foods: [],
      });
    }

    if (cookId) {
      // Meals of one cook (used by "View meals" on the cook profile)
      if (
        !mongoose.isValidObjectId(cookId) ||
        !cookIds.some((id) => String(id) === cookId)
      ) {
        return res.json({
          success: true,
          count: 0,
          foods: [],
        });
      }

      filter.cook = cookId;
    } else {
      filter.cook = { $in: cookIds };
    }

    const foods = await Food.find(filter)
      .populate({
        path: "cook",
        select:
          "kitchenName description address city cuisines serviceAreas deliveryTimings verificationStatus isAvailable",
      })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    let ratings = [];

    if (foods.length > 0) {
      ratings = await Review.aggregate([
        {
          $match: {
            food: { $in: foods.map((food) => food._id) },
          },
        },
        {
          $group: {
            _id: "$food",
            averageRating: { $avg: "$rating" },
            reviewCount: { $sum: 1 },
          },
        },
      ]);
    }

    const ratingMap = new Map(
      ratings.map((item) => [
        item._id.toString(),
        {
          averageRating: Math.round(item.averageRating * 10) / 10,
          reviewCount: item.reviewCount,
        },
      ])
    );

    const result = foods.map((food) => ({
      ...food,
      rating: ratingMap.get(food._id.toString()) || {
        averageRating: 0,
        reviewCount: 0,
      },
    }));

    return res.json({
      success: true,
      count: result.length,
      foods: result,
    });
  } catch (error) {
    console.error("GET /api/foods error:", error);

    return res.status(500).json({
      success: false,
      message: "Foods load nahi ho paye.",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
});

// GET /api/foods/:id
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid food ID.",
      });
    }

    const food = await Food.findOne({
      _id: id,
      isAvailable: true,
    })
      .populate({
        path: "cook",
        select:
          "kitchenName description address city cuisines serviceAreas deliveryTimings verificationStatus isAvailable",
      })
      .lean();

    if (
      !food ||
      !food.cook ||
      food.cook.verificationStatus !== "approved" ||
      food.cook.isAvailable !== true
    ) {
      return res.status(404).json({
        success: false,
        message: "Food available nahi hai.",
      });
    }

    const reviews = await Review.find({ food: food._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate("customer", "name")
      .lean();

    const averageRating = reviews.length
      ? Math.round(
          (reviews.reduce(
            (total, review) => total + Number(review.rating || 0),
            0
          ) / reviews.length) * 10
        ) / 10
      : 0;

    return res.json({
      success: true,
      food: {
        ...food,
        rating: {
          averageRating,
          reviewCount: reviews.length,
        },
        reviews,
      },
    });
  } catch (error) {
    console.error("GET /api/foods/:id error:", error);

    return res.status(500).json({
      success: false,
      message: "Food details load nahi ho payi.",
    });
  }
});

module.exports = router;
