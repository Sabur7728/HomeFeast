const express = require("express");
const mongoose = require("mongoose");

const Cook = require("../models/Cook");
const Food = require("../models/Food");
const Review = require("../models/Review");
const { ratingsByCook } = require("../utils/reviews");

// Mounted at /api/cooks (public - no login needed)
const router = express.Router();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Query values can be arrays when a parameter is repeated, so only accept strings
const text = (value) => (typeof value === "string" ? value.trim() : "");

const COOK_PUBLIC_FIELDS =
  "kitchenName description address city cuisines serviceTypes serviceAreas deliveryTimings isAvailable createdAt";

// ========================================
// GET /api/cooks
// Browse nearby tiffin providers (approved cooks only)
// Query: search, city, area, cuisine, mealType, plan, minPrice, maxPrice
// ========================================
router.get("/", async (req, res, next) => {
  try {
    const search = text(req.query.search);
    const city = text(req.query.city);
    const area = text(req.query.area);
    const cuisine = text(req.query.cuisine);
    const mealType = text(req.query.mealType);
    const plan = text(req.query.plan);
    const service = text(req.query.service);
    const minPrice = text(req.query.minPrice);
    const maxPrice = text(req.query.maxPrice);

    // Food level filters: a cook is listed if it has a matching dish
    const foodFilter = { isAvailable: true };
    let hasFoodFilter = false;

    if (["Veg", "Non-Veg", "Vegan"].includes(mealType)) {
      foodFilter.mealType = mealType;
      hasFoodFilter = true;
    }

    if (["Daily", "Weekly", "Monthly"].includes(plan)) {
      foodFilter.availablePlans = plan;
      hasFoodFilter = true;
    }

    if (cuisine) {
      foodFilter.cuisine = { $regex: escapeRegex(cuisine), $options: "i" };
      hasFoodFilter = true;
    }

    if (minPrice !== "") {
      const min = Number(minPrice);

      if (!Number.isFinite(min) || min < 0) {
        return res.status(400).json({
          success: false,
          message: "Minimum price is invalid.",
        });
      }

      foodFilter.price = { ...foodFilter.price, $gte: min };
      hasFoodFilter = true;
    }

    if (maxPrice !== "") {
      const max = Number(maxPrice);

      if (!Number.isFinite(max) || max < 0) {
        return res.status(400).json({
          success: false,
          message: "Maximum price is invalid.",
        });
      }

      foodFilter.price = { ...foodFilter.price, $lte: max };
      hasFoodFilter = true;
    }

    // Cook level filters
    const cookFilter = {
      verificationStatus: "approved",
      isAvailable: true,
    };

    const and = [];

    if (["catering", "tiffin", "chef"].includes(service)) {
      // Older cooks have no serviceTypes saved yet, so they count as tiffin
      if (service === "tiffin") {
        and.push({
          $or: [
            { serviceTypes: "tiffin" },
            { serviceTypes: { $exists: false } },
            { serviceTypes: { $size: 0 } },
          ],
        });
      } else {
        cookFilter.serviceTypes = service;
      }
    }

    if (city) {
      cookFilter.city = { $regex: escapeRegex(city), $options: "i" };
    }

    if (area) {
      const areaRegex = { $regex: escapeRegex(area), $options: "i" };
      and.push({ $or: [{ serviceAreas: areaRegex }, { address: areaRegex }] });
    }

    if (search) {
      const searchRegex = { $regex: escapeRegex(search), $options: "i" };
      and.push({
        $or: [
          { kitchenName: searchRegex },
          { description: searchRegex },
          { cuisines: searchRegex },
          { serviceAreas: searchRegex },
          { city: searchRegex },
        ],
      });
    }

    if (and.length) cookFilter.$and = and;

    if (hasFoodFilter) {
      const matchingCookIds = await Food.distinct("cook", foodFilter);
      cookFilter._id = { $in: matchingCookIds };
    }

    const cooksRaw = await Cook.find(cookFilter)
      .select(COOK_PUBLIC_FIELDS + " user")
      .populate("user", "phone")
      .limit(100)
      .lean();

    // Expose only the contact phone of the owner, not the whole user record
    const cooks = cooksRaw.map(({ user, ...cook }) => ({
      ...cook,
      phone: user?.phone || "",
    }));

    const cookIds = cooks.map((cook) => cook._id);

    const [foodStats, ratings] = await Promise.all([
      cookIds.length
        ? Food.aggregate([
            { $match: { ...foodFilter, cook: { $in: cookIds } } },
            {
              $group: {
                _id: "$cook",
                foodCount: { $sum: 1 },
                minPrice: { $min: "$price" },
                maxPrice: { $max: "$price" },
                mealTypes: { $addToSet: "$mealType" },
                foodCuisines: { $addToSet: "$cuisine" },
              },
            },
          ])
        : [],
      ratingsByCook(cookIds),
    ]);

    const statsMap = new Map(foodStats.map((row) => [String(row._id), row]));

    const result = cooks
      .map((cook) => {
        const stats = statsMap.get(String(cook._id));

        return {
          ...cook,
          rating: ratings.get(String(cook._id)) || {
            averageRating: 0,
            reviewCount: 0,
          },
          foodCount: stats?.foodCount || 0,
          minPrice: stats?.minPrice ?? null,
          maxPrice: stats?.maxPrice ?? null,
          mealTypes: stats?.mealTypes || [],
          foodCuisines: stats?.foodCuisines || [],
        };
      })
      .sort(
        (a, b) =>
          b.rating.averageRating - a.rating.averageRating ||
          b.rating.reviewCount - a.rating.reviewCount ||
          a.kitchenName.localeCompare(b.kitchenName)
      );

    return res.json({
      success: true,
      count: result.length,
      cooks: result,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// GET /api/cooks/:id
// Cook profile with menu, ratings and reviews
// ========================================
router.get("/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid cook ID.",
      });
    }

    const cook = await Cook.findOne({
      _id: id,
      verificationStatus: "approved",
    })
      .select(COOK_PUBLIC_FIELDS)
      .lean();

    if (!cook) {
      return res.status(404).json({
        success: false,
        message: "Cook not found.",
      });
    }

    const [foods, reviews, summary, foodRatings] = await Promise.all([
      cook.isAvailable
        ? Food.find({ cook: cook._id, isAvailable: true })
            .sort({ createdAt: -1 })
            .lean()
        : [],
      Review.find({ cook: cook._id })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate("customer", "name")
        .populate("food", "name")
        .lean(),
      Review.aggregate([
        { $match: { cook: cook._id } },
        {
          $group: {
            _id: null,
            averageRating: { $avg: "$rating" },
            reviewCount: { $sum: 1 },
          },
        },
      ]),
      Review.aggregate([
        { $match: { cook: cook._id, food: { $ne: null } } },
        {
          $group: {
            _id: "$food",
            averageRating: { $avg: "$rating" },
            reviewCount: { $sum: 1 },
          },
        },
      ]),
    ]);

    const foodRatingMap = new Map(
      foodRatings.map((row) => [
        String(row._id),
        {
          averageRating: Math.round(row.averageRating * 10) / 10,
          reviewCount: row.reviewCount,
        },
      ])
    );

    return res.json({
      success: true,
      cook,
      rating: {
        averageRating: summary[0]
          ? Math.round(summary[0].averageRating * 10) / 10
          : 0,
        reviewCount: summary[0]?.reviewCount || 0,
      },
      foods: foods.map((food) => ({
        ...food,
        rating: foodRatingMap.get(String(food._id)) || {
          averageRating: 0,
          reviewCount: 0,
        },
      })),
      reviews: reviews.map((review) => ({
        _id: review._id,
        rating: review.rating,
        comment: review.comment,
        createdAt: review.createdAt,
        customerName: review.customer?.name || "Customer",
        foodName: review.food?.name || "",
      })),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
