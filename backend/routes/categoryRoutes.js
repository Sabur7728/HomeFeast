const express = require("express");
const { getActiveTaxonomy } = require("../utils/taxonomy");

const router = express.Router();

// ========================================
// GET /api/categories
// Active food categories and cuisines (managed by admin)
// ========================================
router.get("/", async (req, res, next) => {
  try {
    const { categories, cuisines } = await getActiveTaxonomy();

    return res.json({
      success: true,
      categories,
      cuisines,
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
