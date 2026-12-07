
const User = require("../models/User");

async function requireCustomer(req, res, next) {
  try {
    if (!req.session || !req.session.userId) {
      console.log("[requireCustomer] No customer session");

      return res.status(401).json({
        success: false,
        message: "Please login first.",
      });
    }

    const user = await User.findById(req.session.userId);

    if (!user || !user.isActive) {
      console.log("[requireCustomer] User missing or inactive");

      return res.status(401).json({
        success: false,
        message: "Your account is not active. Please login again.",
      });
    }

    console.log("[requireCustomer] Authenticated role:", user.role);

    if (String(user.role).toLowerCase() !== "customer") {
      return res.status(403).json({
        success: false,
        message: `Customer account required. Current role: ${user.role}`,
      });
    }

    req.currentUser = user;
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = requireCustomer;
