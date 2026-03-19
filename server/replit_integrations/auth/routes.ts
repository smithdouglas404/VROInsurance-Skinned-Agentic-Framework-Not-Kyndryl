import type { Express } from "express";

export function registerAuthRoutes(app: Express): void {
  app.get("/api/auth/user", (_req, res) => {
    res.json({
      id: "anonymous",
      email: "admin@dashboard.local",
      firstName: "Admin",
      lastName: "User",
      profileImageUrl: null,
    });
  });
}
