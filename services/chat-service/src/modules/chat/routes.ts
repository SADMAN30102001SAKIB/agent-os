import { Hono } from "hono";
import * as chatService from "./service";

const chatRoutes = new Hono();

function statusFromError(error: string): 400 | 401 | 404 {
  const normalized = error.toLowerCase();
  if (
    normalized.includes("unauthorized") ||
    normalized.includes("token") ||
    normalized.includes("api key")
  ) {
    return 401;
  }
  if (normalized.includes("not found")) {
    return 404;
  }
  return 400;
}

// POST /chat
// Auth: public OR x-api-key header for programmatic use
chatRoutes.post("/chat", async (c) => {
  try {
    const body = await c.req.json();
    const { agentId, message, conversationId } = body;
    const apiKey = c.req.header("x-api-key");

    if (!agentId || !message) {
      return c.json({ error: "agentId and message are required" }, 400);
    }

    const data = await chatService.chat({ agentId, message, conversationId, apiKey });
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, statusFromError(error));
  }
});

// GET /internal/agents/:agentId/analytics
// Internal route for agent-service.
chatRoutes.get("/internal/agents/:agentId/analytics", async (c) => {
  try {
    const data = await chatService.getAnalyticsForAgent(c.req.param("agentId"));
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// GET /conversations/:agentId
// Auth: Bearer token required — verifies with auth-service, checks agent ownership
chatRoutes.get("/conversations/:agentId", async (c) => {
  try {
    const data = await chatService.getConversations(
      c.req.param("agentId"),
      c.req.header("Authorization"),
    );
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, statusFromError(error));
  }
});

// GET /conversations/:conversationId/messages
// Auth: Bearer token required
chatRoutes.get("/conversations/:conversationId/messages", async (c) => {
  try {
    const data = await chatService.getMessages(
      c.req.param("conversationId"),
      c.req.header("Authorization"),
    );
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, statusFromError(error));
  }
});

export default chatRoutes;
