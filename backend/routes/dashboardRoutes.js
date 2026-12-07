
const express = require("express");
const { isLoggedIn } = require("../middleware/auth");
const Cook = require("../models/Cook");

const router = express.Router();

// Dashboard home
router.get("/", isLoggedIn, async (req, res) => {
  try {
    if (req.session.role === "admin") {
      return res.send("Admin dashboard will be added in the next step.");
    }

    if (req.session.role === "cook") {
      const cook = await Cook.findOne({ user: req.session.userId });

      return res.render("dashboard/cook", {
        cook,
        userName: req.session.userName || "Home Cook",
      });
    }

    return res.render("dashboard/customer", {
      userName: req.session.userName || "Customer",
    });
  } catch (error) {
    console.error("Dashboard error:", error.message);
    return res.status(500).send("Unable to load dashboard.");
  }
});

module.exports = router;
