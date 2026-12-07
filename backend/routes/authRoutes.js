
const express = require("express");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const Cook = require("../models/Cook");

const router = express.Router();

// Persistent login duration: 7 days
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

// ========================================
// HELPER: React JSON request check
// ========================================

function isReactRequest(req) {
  return req.is("application/json");
}

// ========================================
// HELPER: Consistent error response
// ========================================

function sendError(req, res, status, message) {
  if (isReactRequest(req)) {
    return res.status(status).json({
      success: false,
      message,
    });
  }

  return res.status(status).send(message);
}

// ========================================
// HELPER: User response
// ========================================

function formatUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

// ========================================
// POST /auth/register
// Register customer or cook
// ========================================

router.post("/register", async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role = "customer",
      kitchenName,
      address,
      city,
      phone,
      serviceType,
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return sendError(
        req,
        res,
        400,
        "Name, email and password are required."
      );
    }

    if (password.length < 8) {
      return sendError(
        req,
        res,
        400,
        "Password must be at least 8 characters."
      );
    }

    if (!["customer", "cook"].includes(role)) {
      return sendError(req, res, 400, "Invalid account role.");
    }

    const cleanPhone =
      typeof phone === "string" ? phone.trim() : "";

    if (
      cleanPhone &&
      !/^[0-9+\-\s()]{7,20}$/.test(cleanPhone)
    ) {
      return sendError(req, res, 400, "Enter a valid phone number.");
    }

    if (role === "cook") {
      if (
        typeof kitchenName !== "string" ||
        !kitchenName.trim() ||
        typeof address !== "string" ||
        !address.trim() ||
        typeof city !== "string" ||
        !city.trim()
      ) {
        return sendError(
          req,
          res,
          400,
          "Kitchen name, address and city are required for cooks."
        );
      }
    }

    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      return sendError(
        req,
        res,
        409,
        "Email is already registered."
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      phone: cleanPhone,
      role,
    });

    // Create cook profile
    if (role === "cook") {
      try {
        await Cook.create({
          user: user._id,
          kitchenName: kitchenName.trim(),
          address: address.trim(),
          city: city.trim(),
          serviceTypes: ["catering", "tiffin", "chef"].includes(serviceType)
            ? [serviceType]
            : ["tiffin"],
          verificationStatus: "pending",
        });
      } catch (error) {
        await User.findByIdAndDelete(user._id);
        throw error;
      }
    }

    return res.status(201).json({
      success: true,
      message:
        role === "cook"
          ? "Cook registration successful. Wait for admin approval."
          : "Registration successful. Please log in.",
    });

  } catch (error) {
    console.error("Registration error:", error);

    if (error.code === 11000) {
      return sendError(
        req,
        res,
        409,
        "Email is already registered."
      );
    }

    return sendError(req, res, 500, "Registration failed.");
  }
});

// ========================================
// POST /auth/login
// Login + Persistent Session
// ========================================

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      return sendError(
        req,
        res,
        400,
        "Email and password are required."
      );
    }

    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+passwordHash");

    if (
      !user ||
      !user.passwordHash ||
      !(await bcrypt.compare(password, user.passwordHash))
    ) {
      return sendError(
        req,
        res,
        401,
        "Invalid email or password."
      );
    }

    if (!user.isActive) {
      return sendError(
        req,
        res,
        403,
        "Your account is inactive."
      );
    }

    if (!req.session) {
      return sendError(
        req,
        res,
        500,
        "Session is not configured on the server."
      );
    }

    // Update last login for admin dashboard KPI
    await User.updateOne(
      { _id: user._id },
      { $set: { lastLoginAt: new Date() } }
    ).catch((error) => {
      console.error("Last login update error:", error.message);
    });

    // Regenerate session for security
    req.session.regenerate((error) => {
      if (error) {
        console.error("Session regenerate error:", error);

        return sendError(
          req,
          res,
          500,
          "Could not create login session."
        );
      }

      // Save authenticated user information
      req.session.userId = user._id.toString();
      req.session.role = user.role;
      req.session.userName = user.name;

      // Keep session alive for 7 days
      req.session.cookie.maxAge = SESSION_MAX_AGE;

      console.log("Login session created:", {
        userId: req.session.userId,
        role: req.session.role,
      });

      // Save session before sending response
      req.session.save((saveError) => {
        if (saveError) {
          console.error("Session save error:", saveError);

          return sendError(
            req,
            res,
            500,
            "Could not save login session."
          );
        }

        return res.status(200).json({
          success: true,
          message: "Login successful.",
          user: formatUser(user),
        });
      });
    });

  } catch (error) {
    console.error("Login error:", error);

    return sendError(
      req,
      res,
      500,
      "Login failed. Please try again."
    );
  }
});

// ========================================
// GET /auth/me
// Verify Existing Login Session
// ========================================

router.get("/me", async (req, res) => {
  try {
    if (!req.session?.userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in.",
      });
    }

    const user = await User.findById(
      req.session.userId
    ).select("name email role isActive");

    if (!user || !user.isActive) {
      return req.session.destroy(() => {
        res.clearCookie("homefeast.sid", {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
        });

        return res.status(401).json({
          success: false,
          message: "Session expired. Please log in again.",
        });
      });
    }

    // Return existing logged-in user
    return res.status(200).json({
      success: true,
      authenticated: true,
      user: formatUser(user),
    });

  } catch (error) {
    console.error("Current user error:", error);

    return res.status(500).json({
      success: false,
      message: "Could not verify login session.",
    });
  }
});

// ========================================
// POST /auth/logout
// Destroy Session
// ========================================

router.post("/logout", (req, res) => {
  if (!req.session) {
    res.clearCookie("homefeast.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Already logged out.",
    });
  }

  req.session.destroy((error) => {
    if (error) {
      console.error("Logout error:", error);

      return res.status(500).json({
        success: false,
        message: "Logout failed.",
      });
    }

    res.clearCookie("homefeast.sid", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });

    return res.status(200).json({
      success: true,
      message: "Logged out successfully.",
    });
  });
});

module.exports = router;
