// Smart features for customers:
//  - Nutrition & calorie tracking   GET/PUT /api/smart/nutrition
//  - AI-based meal recommendations  GET /api/smart/recommendations
//
// The recommendation engine is a transparent scoring model (no external API
// key needed): it learns taste from the customer's order history and ranks
// available meals by cuisine / meal type / category match, price fit, rating,
// and the customer's chosen goal.

const express = require("express");

const router = express.Router();

const Order = require("../models/Order");
const Food = require("../models/Food");
const Cook = require("../models/Cook");
const Review = require("../models/Review");
const requireCustomer = require("../middleware/requireCustomer");

router.use(requireCustomer);

function dayKey(date) {
  const d = new Date(date);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function round1(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

// Flatten orders into { date, food, quantity, calories } lines
function orderLines(orders) {
  const lines = [];

  for (const order of orders) {
    const items =
      order.items && order.items.length
        ? order.items
        : [
            {
              food: order.food,
              quantity: order.quantity,
              calories: 0,
            },
          ];

    for (const item of items) {
      if (!item.food) continue;
      lines.push({
        date: order.createdAt,
        food: item.food,
        quantity: item.quantity || 1,
        calories: item.calories || 0,
      });
    }
  }

  return lines;
}

// ========================================
// GET /api/smart/nutrition?days=7
// ========================================
router.get("/nutrition", async (req, res, next) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 7, 1), 30);

    const since = new Date();
    since.setHours(0, 0, 0, 0);
    since.setDate(since.getDate() - (days - 1));

    const orders = await Order.find({
      customer: req.currentUser._id,
      status: { $ne: "Cancelled" },
      createdAt: { $gte: since },
    })
      .populate("items.food", "name nutrition")
      .populate("food", "name nutrition")
      .lean();

    const buckets = new Map();

    for (let i = 0; i < days; i += 1) {
      const date = new Date(since);
      date.setDate(since.getDate() + i);
      buckets.set(dayKey(date), {
        date: dayKey(date),
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        meals: [],
      });
    }

    for (const line of orderLines(orders)) {
      const bucket = buckets.get(dayKey(line.date));
      if (!bucket) continue;

      const nutrition = line.food.nutrition || {};
      const calories = line.calories || nutrition.calories || 0;

      bucket.calories += calories * line.quantity;
      bucket.protein += (nutrition.protein || 0) * line.quantity;
      bucket.carbs += (nutrition.carbs || 0) * line.quantity;
      bucket.fat += (nutrition.fat || 0) * line.quantity;
      bucket.meals.push({
        name: line.food.name,
        quantity: line.quantity,
        calories: calories * line.quantity,
      });
    }

    const list = [...buckets.values()].map((day) => ({
      ...day,
      calories: Math.round(day.calories),
      protein: round1(day.protein),
      carbs: round1(day.carbs),
      fat: round1(day.fat),
    }));

    const goal = req.currentUser.calorieGoal || 2000;
    const today = list[list.length - 1];
    const trackedDays = list.filter((day) => day.calories > 0);

    return res.json({
      success: true,
      goal,
      today,
      days: list,
      averageCalories: trackedDays.length
        ? Math.round(
            trackedDays.reduce((sum, day) => sum + day.calories, 0) /
              trackedDays.length
          )
        : 0,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// PUT /api/smart/nutrition/goal
// ========================================
router.put("/nutrition/goal", async (req, res, next) => {
  try {
    const goal = Number(req.body.calorieGoal);

    if (!Number.isFinite(goal) || goal < 800 || goal > 6000) {
      return res.status(400).json({
        success: false,
        message: "Calorie goal must be between 800 and 6000.",
      });
    }

    req.currentUser.calorieGoal = Math.round(goal);
    await req.currentUser.save();

    return res.json({
      success: true,
      message: "Daily calorie goal saved.",
      goal: req.currentUser.calorieGoal,
    });
  } catch (error) {
    next(error);
  }
});

// ========================================
// GET /api/smart/recommendations
// ?goal=balanced|light|protein|budget  &mealType=Veg|Non-Veg|Vegan
// ========================================
router.get("/recommendations", async (req, res, next) => {
  try {
    const goal = ["balanced", "light", "protein", "budget"].includes(
      req.query.goal
    )
      ? req.query.goal
      : "balanced";
    const mealTypeFilter = ["Veg", "Non-Veg", "Vegan"].includes(
      req.query.mealType
    )
      ? req.query.mealType
      : "";

    // 1. Taste profile from order history
    const orders = await Order.find({
      customer: req.currentUser._id,
      status: { $ne: "Cancelled" },
    })
      .sort({ createdAt: -1 })
      .limit(60)
      .populate("items.food", "cuisine mealType category price cook")
      .populate("food", "cuisine mealType category price cook")
      .lean();

    const lines = orderLines(orders);

    const taste = {
      cuisine: new Map(),
      mealType: new Map(),
      category: new Map(),
      cook: new Map(),
    };
    const orderedFoodIds = new Set();
    let spend = 0;
    let spendCount = 0;

    function bump(map, key, weight) {
      if (!key) return;
      map.set(key, (map.get(key) || 0) + weight);
    }

    lines.forEach((line, index) => {
      // Recent orders count a little more
      const weight = line.quantity * (1 + Math.max(0, 10 - index) / 20);
      const food = line.food;

      orderedFoodIds.add(String(food._id));
      bump(taste.cuisine, food.cuisine, weight);
      bump(taste.mealType, food.mealType, weight);
      bump(taste.category, food.category, weight);
      bump(taste.cook, String(food.cook || ""), weight);

      if (food.price) {
        spend += food.price;
        spendCount += 1;
      }
    });

    const hasHistory = lines.length > 0;
    const avgPrice = spendCount ? spend / spendCount : 0;

    function share(map, key) {
      const total = [...map.values()].reduce((a, b) => a + b, 0);
      return total ? (map.get(key) || 0) / total : 0;
    }

    // 2. Candidate meals (approved + open kitchens only)
    const cooks = await Cook.find({
      verificationStatus: "approved",
      isAvailable: true,
    })
      .select("_id")
      .lean();

    const filter = {
      isAvailable: true,
      cook: { $in: cooks.map((cook) => cook._id) },
    };

    if (mealTypeFilter) filter.mealType = mealTypeFilter;

    const foods = await Food.find(filter)
      .populate("cook", "kitchenName city")
      .limit(200)
      .lean();

    const ratings = await Review.aggregate([
      { $match: { food: { $in: foods.map((food) => food._id) } } },
      {
        $group: {
          _id: "$food",
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ]);

    const ratingMap = new Map(
      ratings.map((row) => [
        String(row._id),
        {
          averageRating: round1(row.averageRating),
          reviewCount: row.reviewCount,
        },
      ])
    );

    // 3. Score every candidate
    const scored = foods.map((food) => {
      const rating = ratingMap.get(String(food._id)) || {
        averageRating: 0,
        reviewCount: 0,
      };
      const reasons = [];
      let score = 0;

      const cuisineShare = share(taste.cuisine, food.cuisine);
      const typeShare = share(taste.mealType, food.mealType);
      const categoryShare = share(taste.category, food.category);
      const cookShare = share(taste.cook, String(food.cook?._id || ""));

      if (hasHistory) {
        score += cuisineShare * 40 + typeShare * 25 + categoryShare * 15;
        score += cookShare * 10;

        if (cuisineShare >= 0.3) reasons.push(`You often order ${food.cuisine}`);
        if (typeShare >= 0.5) reasons.push(`Matches your ${food.mealType} taste`);
        if (cookShare >= 0.3) reasons.push(`From a kitchen you like`);

        if (avgPrice) {
          const gap = Math.abs(food.price - avgPrice) / avgPrice;
          score += Math.max(0, 10 - gap * 10);
          if (gap <= 0.2) reasons.push("Fits your usual budget");
        }
      }

      if (rating.reviewCount) {
        score += (rating.averageRating / 5) * 20;
        if (rating.averageRating >= 4.3) {
          reasons.push(`Rated ${rating.averageRating}★ by customers`);
        }
      } else {
        score += 4;
      }

      const calories = food.nutrition?.calories || 0;
      const protein = food.nutrition?.protein || 0;

      if (goal === "light" && calories > 0) {
        score += calories <= 450 ? 25 : calories <= 600 ? 10 : -10;
        if (calories <= 450) reasons.push(`Light meal · ${calories} kcal`);
      }

      if (goal === "protein" && protein > 0) {
        score += Math.min(protein, 40) * 0.8;
        if (protein >= 20) reasons.push(`High protein · ${protein} g`);
      }

      if (goal === "budget") {
        score += Math.max(0, 30 - food.price / 5);
        if (food.price <= 100) reasons.push("Pocket friendly");
      }

      // Variety: something new gets a small boost, repeats a small penalty
      if (orderedFoodIds.has(String(food._id))) {
        score -= 5;
      } else if (hasHistory) {
        score += 4;
        if (!reasons.length) reasons.push("Something new to try");
      }

      if (!reasons.length) {
        reasons.push(hasHistory ? "Popular with home-food fans" : "Popular pick to start with");
      }

      return {
        ...food,
        rating,
        matchScore: Math.max(1, Math.min(99, Math.round(score))),
        reasons: reasons.slice(0, 3),
      };
    });

    scored.sort((a, b) => b.matchScore - a.matchScore);

    const favouriteCuisine = [...taste.cuisine.entries()].sort(
      (a, b) => b[1] - a[1]
    )[0]?.[0];

    return res.json({
      success: true,
      goal,
      personalised: hasHistory,
      favouriteCuisine: favouriteCuisine || "",
      count: Math.min(scored.length, 9),
      foods: scored.slice(0, 9),
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
