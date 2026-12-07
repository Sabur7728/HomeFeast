
require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("./models/User");

async function createAdmin() {
  try {
    if (!process.env.MONGODB_URI) {
      throw new Error("Root .env file mein MONGODB_URI missing hai.");
    }

    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected.");

    const username = "Admin@123";
    const password = "12345678";
    const email = "admin@homefeast.local";

    const existingAdmin = await User.findOne({
      $or: [
        { email },
        { name: username }
      ]
    });

    const passwordHash = await bcrypt.hash(password, 12);

    if (existingAdmin) {
      existingAdmin.name = username;
      existingAdmin.email = email;
      existingAdmin.passwordHash = passwordHash;
      existingAdmin.role = "admin";
      existingAdmin.isActive = true;

      await existingAdmin.save();
      console.log("Existing account updated as admin.");
    } else {
      await User.create({
        name: username,
        email,
        passwordHash,
        role: "admin",
        isActive: true
      });

      console.log("Admin account created.");
    }

    console.log("Login email:", email);
    console.log("Password:", password);
    console.log("Login page: http://localhost:5173/login");
  } catch (error) {
    console.error("Admin creation failed:", error.message);
  } finally {
    await mongoose.disconnect();
  }
}

createAdmin();
