
function isLoggedIn(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: "Please login first" });
  }

  next();
}

function isAdmin(req, res, next) {
  if (req.session?.role !== "admin") {
    return res.status(403).json({ error: "Access denied: Admin only" });
  }

  next();
}

function isCook(req, res, next) {
  if (!req.session?.userId || req.session.role !== "cook") {
    return res.status(403).json({ error: "Cook access only" });
  }

  next();
}

module.exports = { isLoggedIn, isAdmin, isCook };
