import { Hono } from "hono";
import * as agentService from "./service";
import { getUserId } from "../../lib/auth";

const agentRoutes = new Hono();

// Agent routes (all mounted at /agents)

// GET /agents/public/:id  — NO AUTH (called by chat-service)
// IMPORTANT: must be before /:id to avoid dynamic param swallowing it
agentRoutes.get("/public/:id", async (c) => {
  try {
    const data = await agentService.getAgentPublic(c.req.param("id"));
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 404);
  }
});

// POST /agents
agentRoutes.post("/", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    const body = await c.req.json();
    const data = await agentService.createAgent(userId, body);
    return c.json({ data }, 201);
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// GET /agents
agentRoutes.get("/", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    const data = await agentService.listAgents(userId);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 401);
  }
});

// GET /agents/:id/analytics
// IMPORTANT: must be before /:id to avoid dynamic param swallowing it
agentRoutes.get("/:id/analytics", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    const data = await agentService.getAnalytics(c.req.param("id"), userId);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// GET /agents/:id
agentRoutes.get("/:id", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    const data = await agentService.getAgent(c.req.param("id"), userId);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 404);
  }
});

// PUT /agents/:id
agentRoutes.put("/:id", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    const body = await c.req.json();
    const data = await agentService.updateAgent(c.req.param("id"), userId, body);
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// DELETE /agents/:id
agentRoutes.delete("/:id", async (c) => {
  try {
    const userId = await getUserId(c.req.header("Authorization"));
    await agentService.deleteAgent(c.req.param("id"), userId);
    return c.body(null, 204);
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 404);
  }
});

export default agentRoutes;
