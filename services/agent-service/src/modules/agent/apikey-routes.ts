import { Hono } from "hono";
import * as agentService from "./service";
import { getUserId } from "../../lib/auth";

const apikeyRoutes = new Hono();

// POST /apikeys  — generate (or rotate) API key, returns raw key ONCE
apikeyRoutes.post("/", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    const data = await agentService.generateApiKey(userId);
    return c.json({ data }, 201);
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// GET /apikeys  — check if key exists (never return the actual key)
apikeyRoutes.get("/", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    const data = await agentService.getApiKeyStatus(userId);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 401);
  }
});

export default apikeyRoutes;
