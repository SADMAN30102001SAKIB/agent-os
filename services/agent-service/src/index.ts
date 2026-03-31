import dotenv from "dotenv";
import path from "node:path";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import agentRoutes from "./modules/agent/routes";
import apikeyRoutes from "./modules/agent/apikey-routes";

// Prefer root .env for monorepo scripts; keep local .env as fallback/override.
dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

const app = new Hono();

// Middleware
app.use("*", cors({ origin: "*" }));
app.use("*", logger());

// Health Check
app.get("/health", (c) => c.json({ status: "ok", service: "agent-service" }));

// Routes
app.route("/agents", agentRoutes); // POST/GET /agents, GET /agents/:id, DELETE /agents/:id, GET /agents/public/:id, GET /agents/:id/analytics
app.route("/apikeys", apikeyRoutes); // POST /apikeys, GET /apikeys

// Start
const PORT = parseInt(process.env.PORT ?? "8082");

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`✅ agent-service running on http://localhost:${info.port}`);
});
