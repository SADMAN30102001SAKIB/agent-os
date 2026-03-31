import dotenv from "dotenv";
import path from "node:path";
import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import chatRoutes from "./modules/chat/routes";

// Prefer root .env for monorepo scripts; keep local .env as fallback/override.
dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

const app = new Hono();

// Middleware
app.use("*", cors({ origin: "*" }));
app.use("*", logger());

// Health Check
app.get("/health", (c) => c.json({ status: "ok", service: "chat-service" }));

// Routes
app.route("/", chatRoutes);

// Start
const PORT = parseInt(process.env.PORT ?? "8083");

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`✅ chat-service running on http://localhost:${info.port}`);
});
