import type { Express } from "express";
import { isAuthenticated } from "./replitAuth";
import { authStorage } from "./storage";

export function registerAuthRoutes(app: Express): void {
  app.get("/api/auth/user", isAuthenticated, async (req, res) => {
    try {
      const subject = (req.user as { claims?: { sub?: unknown } } | undefined)?.claims?.sub;
      if (typeof subject !== "string" || subject.length === 0) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      const user = await authStorage.getUser(subject);
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }

      res.json(user);
    } catch {
      console.error("Error fetching authenticated user");
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });
}
