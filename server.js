
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo").default;
const cors = require("cors");

const { ensureDefaultTaxonomy } = require("./backend/utils/taxonomy");

const app = express();
const PORT = process.env.PORT || 7000;

const CLIENT_URLS = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean);

const IS_PROD =
  process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

// Vercel sits behind a proxy -> needed for secure cookies
if (IS_PROD) {
  app.set("trust proxy", 1);
}

// 1. CORS
app.use(
  cors({
    // Same-origin requests (Vercel) have no Origin header and always pass.
    origin: (origin, callback) => {
      if (!origin || CLIENT_URLS.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// 2. Body middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 2b. Database (cached, serverless friendly)
let dbPromise = null;
let taxonomyReady = false;

function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();

  if (!process.env.MONGODB_URI) {
    return Promise.reject(new Error("MONGODB_URI is missing in environment"));
  }

  if (!dbPromise) {
    dbPromise = mongoose
      .connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
      .then(async () => {
        console.log("MongoDB connected successfully!");
        if (!taxonomyReady) {
          try {
            await ensureDefaultTaxonomy();
            taxonomyReady = true;
          } catch (error) {
            console.error("Taxonomy setup failed:", error.message);
          }
        }
      })
      .catch((error) => {
        dbPromise = null; // retry on next request
        throw error;
      });
  }

  return dbPromise;
}

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("DB connection error:", error.message);
    res.status(500).json({
      success: false,
      message: "Database connect nahi ho paya.",
    });
  }
});

// 3. Session
app.use(
  session({
    name: "homefeast.sid",
    secret: process.env.SESSION_SECRET || "homefeast-dev-secret",
    resave: false,
    saveUninitialized: false,

    store: MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      collectionName: "sessions",
      ttl: 7 * 24 * 60 * 60,
    }),

    cookie: {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  })
);

// 4. Health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "HomeFeast backend is running",
  });
});

// 5. Authentication
app.use("/auth", require("./backend/routes/authRoutes"));

// 6. Food and admin
app.use("/api/foods", require("./backend/routes/foodRoutes"));
app.use("/api/categories", require("./backend/routes/categoryRoutes"));
app.use("/api/admin", require("./backend/routes/adminRoutes"));

// 7. Orders
app.use("/api/orders", require("./backend/routes/orderRoutes"));

// 8. Smart features: nutrition tracking + AI recommendations
app.use("/api/smart", require("./backend/routes/smartRoutes"));


// 9. Subscriptions
app.use(
  "/api/subscriptions",
  require("./backend/routes/subscriptionRoutes")
);

// 10. Reviews and complaints
app.use("/api/reviews", require("./backend/routes/reviewRoutes"));
app.use("/api/complaints", require("./backend/routes/complaintRoutes"));

// 11. Cook routes
app.use("/api/cooks", require("./backend/routes/publicCookRoutes"));

app.use(
  "/dashboard/cook",
  require("./backend/routes/cookRoutes")
);

// 12. General dashboard
app.use("/dashboard", require("./backend/routes/dashboardRoutes"));

// 13. API not found
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// 14. Global error handler
app.use((err, req, res, next) => {
  console.error("Server error:", err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.status || err.statusCode || 500;

  res.status(statusCode).json({
    success: false,
    message:
      statusCode < 500
        ? err.message
        : "Something went wrong on the server.",
  });
});

// 15. Start server (local only) / export app (Vercel)
async function startServer() {
  try {
    if (!process.env.SESSION_SECRET) {
      throw new Error("SESSION_SECRET is missing in .env");
    }

    await connectDB();

    app.listen(PORT, () => {
      console.log(`Backend: http://localhost:${PORT}`);
      console.log("Frontend: http://localhost:5173");
      console.log(`Health: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error("Startup error:", error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = app;
