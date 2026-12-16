
export const adminOnly = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  if (!["Admin", "Super Admin"].includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: "Admin access only",
    });
  }

  if (req.user.status !== "Active") {
    return res.status(403).json({
      success: false,
      message: "Your account is inactive",
    });
  }

  next();
};
