const mongoose = require("mongoose");
const User = require("../models/User");
const Cook = require("../models/Cook");

// Allows only a logged-in, active cook who has a cook profile.
// Adds req.currentUser and req.cook for the route handlers.
async function requireCook(req, res, next) {
  try {
    const userId = req.session?.userId;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Please login as a cook first.",
      });
    }

    const user = await User.findById(userId).select(
      "name email phone role isActive"
    );

    if (!user || !user.isActive) {
      return res.status(401).json({
        success: false,
        message: "User not found or account inactive. Login again.",
      });
    }

    if (user.role !== "cook") {
      return res.status(403).json({
        success: false,
        message: "Cook account required. Please login with your cook account.",
      });
    }

    const cook = await Cook.findOne({ user: user._id });

    if (!cook) {
      return res.status(403).json({
        success: false,
        message: "Cook profile not found for this account.",
      });
    }

    req.currentUser = user;
    req.cook = cook;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireCook;
