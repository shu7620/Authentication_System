/**
// * Authorization middleware restricting access to specific roles.
// * Usage: router.get("/admin-only", requireAuth, requireRole("admin"), handler)
 */
export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: "Forbidden: You don't have permissions to access this resource.",
      });
    }
    next();
  };
};
