import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import authRoutes from "./modules/auth/routes";
import { loadEnv } from "./lib/env";

loadEnv();

const app = new Hono();

// Middleware
app.use("*", cors({ origin: "*" }));
app.use("*", logger());

// Health Check
app.get("/health", (c) => c.json({ status: "ok", service: "auth-service" }));

// Routes
app.route("/auth", authRoutes);

// Start
const PORT = parseInt(process.env.PORT ?? "8081");

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`✅ auth-service running on http://localhost:${info.port}`);
});
