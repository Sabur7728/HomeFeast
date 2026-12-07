const Review = require("../models/Review");

// Adds `myReview` ({ rating, comment }) to each order / subscription
// so the customer UI knows what has already been reviewed.
// `field` is "order" or "subscription".
async function attachMyReviews(items, customerId, field) {
  if (!items.length) return items;

  const reviews = await Review.find({
    customer: customerId,
    [field]: { $in: items.map((item) => item._id) },
  })
    .select(`${field} rating comment`)
    .lean();

  const map = new Map(
    reviews.map((review) => [
      String(review[field]),
      { rating: review.rating, comment: review.comment },
    ])
  );

  return items.map((item) => ({
    ...item,
    myReview: map.get(String(item._id)) || null,
  }));
}

// Average rating + review count for a list of cook ids -> Map(cookId -> rating)
async function ratingsByCook(cookIds) {
  if (!cookIds.length) return new Map();

  const rows = await Review.aggregate([
    { $match: { cook: { $in: cookIds } } },
    {
      $group: {
        _id: "$cook",
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  return new Map(
    rows.map((row) => [
      String(row._id),
      {
        averageRating: Math.round(row.averageRating * 10) / 10,
        reviewCount: row.reviewCount,
      },
    ])
  );
}

module.exports = { attachMyReviews, ratingsByCook };
