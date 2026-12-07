
require("dotenv").config({
  path: require("path").resolve(__dirname, "../.env"),
});

const mongoose = require("mongoose");
const Food = require("./models/Food");
const Cook = require("./models/Cook");

console.log(
  "MongoDB URI loaded:",
  Boolean(process.env.MONGODB_URI)
);
const foodData = [
  { name: "Homemade Veg Thali", description: "Fresh roti, sabzi, dal and rice.", category: "Lunch", mealType: "Veg", cuisine: "Indian", price: 120, emoji: "🍱" },
  { name: "Punjabi Chole Rice", description: "Spicy chole served with steamed rice.", category: "Lunch", mealType: "Veg", cuisine: "Punjabi", price: 100, emoji: "🍛" },
  { name: "Paneer Butter Masala", description: "Creamy paneer curry with homemade spices.", category: "Dinner", mealType: "Veg", cuisine: "Punjabi", price: 160, emoji: "🥘" },
  { name: "Aloo Paratha", description: "Stuffed parathas with curd and pickle.", category: "Breakfast", mealType: "Veg", cuisine: "Indian", price: 60, emoji: "🫓" },
  { name: "Poha", description: "Light poha with peanuts and lemon.", category: "Breakfast", mealType: "Veg", cuisine: "Maharashtrian", price: 40, emoji: "🍋" },
  { name: "Misal Pav", description: "Maharashtrian misal with fresh pav.", category: "Breakfast", mealType: "Veg", cuisine: "Maharashtrian", price: 70, emoji: "🍲" },
  { name: "Veg Pulao", description: "Aromatic rice cooked with vegetables.", category: "Lunch", mealType: "Veg", cuisine: "Indian", price: 90, emoji: "🍚" },
  { name: "Dal Khichdi", description: "Comforting rice and lentil khichdi.", category: "Dinner", mealType: "Veg", cuisine: "Indian", price: 80, emoji: "🥣" },
  { name: "Masala Dosa", description: "Crispy dosa with potato masala.", category: "Breakfast", mealType: "Veg", cuisine: "South Indian", price: 90, emoji: "🥞" },
  { name: "Idli Sambar", description: "Soft idlis served with sambar.", category: "Breakfast", mealType: "Veg", cuisine: "South Indian", price: 60, emoji: "🍽️" },
  { name: "Veg Biryani", description: "Homemade vegetable biryani with raita.", category: "Lunch", mealType: "Veg", cuisine: "Indian", price: 130, emoji: "🍛" },
  { name: "Rajma Chawal", description: "Red kidney bean curry with rice.", category: "Lunch", mealType: "Veg", cuisine: "North Indian", price: 110, emoji: "🍲" },
  { name: "Chicken Curry Rice", description: "Homestyle chicken curry with rice.", category: "Lunch", mealType: "Non-Veg", cuisine: "Indian", price: 180, emoji: "🍗" },
  { name: "Egg Curry", description: "Eggs in a flavorful homemade gravy.", category: "Dinner", mealType: "Non-Veg", cuisine: "Indian", price: 140, emoji: "🥚" },
  { name: "Chicken Biryani", description: "Spiced chicken biryani made fresh.", category: "Lunch", mealType: "Non-Veg", cuisine: "Indian", price: 200, emoji: "🍗" },
  { name: "Veg Sandwich", description: "Fresh vegetable sandwich.", category: "Snacks", mealType: "Veg", cuisine: "Indian", price: 50, emoji: "🥪" },
  { name: "Samosa", description: "Crispy homemade potato samosas.", category: "Snacks", mealType: "Veg", cuisine: "Indian", price: 25, emoji: "🥟" },
  { name: "Besan Chilla", description: "Savory gram flour pancakes.", category: "Breakfast", mealType: "Veg", cuisine: "Indian", price: 50, emoji: "🥞" },
  { name: "Palak Paneer", description: "Paneer cooked in fresh spinach gravy.", category: "Dinner", mealType: "Veg", cuisine: "North Indian", price: 150, emoji: "🥬" },
  { name: "Homemade Roti Sabzi", description: "Daily fresh rotis and seasonal sabzi.", category: "Dinner", mealType: "Veg", cuisine: "Indian", price: 100, emoji: "🫓" }
];

async function seedFoods() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI missing in root .env file.");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected.");

    const cooks = await Cook.find({
      verificationStatus: "approved",
      isAvailable: true
    });

    if (!cooks.length) {
      throw new Error(
        "No approved and available cook found. Approve a cook first."
      );
    }

    let savedCount = 0;

    for (let i = 0; i < foodData.length; i++) {
      const item = foodData[i];

      // Rotate between approved cooks.
      const cook = cooks[i % cooks.length];

      // Keep the same seed food from being duplicated on reruns.
      const { emoji, ...foodFields } = item;

      await Food.updateOne(
        {
          name: item.name,
          cook: cook._id
        },
        {
          $set: {
            ...foodFields,
            cook: cook._id,
            image: "",
            availablePlans: ["Daily", "Weekly", "Monthly"],
            isAvailable: true
          }
        },
        { upsert: true, runValidators: true }
      );

      savedCount++;
    }

    console.log(`${savedCount} sample foods saved successfully.`);
    console.log("Cook IDs assigned:", cooks.map(c => String(c._id)));
  } catch (error) {
    console.error("Seed foods error:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

seedFoods();
