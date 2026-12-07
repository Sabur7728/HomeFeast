const Subscription = require("../models/Subscription");

// Active subscriptions whose end date has passed become "Completed".
// Called before subscription lists are read, so no cron job is needed.
async function completeExpiredSubscriptions() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  await Subscription.updateMany(
    { status: "Active", endDate: { $lt: startOfToday } },
    { $set: { status: "Completed" } }
  );
}

module.exports = { completeExpiredSubscriptions };
