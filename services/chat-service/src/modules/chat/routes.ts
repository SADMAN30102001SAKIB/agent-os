import { Hono } from "hono";
import * as chatService from "./service";

const chatRoutes = new Hono();

// POST /chat
// Auth: public OR x-api-key header for programmatic use
chatRoutes.post("/chat", async (c) => {
  try {
    const body = await c.req.json();
    const { agentId, message, conversationId } = body;

    if (!agentId || !message) {
      return c.json({ error: "agentId and message are required" }, 400);
    }

    const data = await chatService.chat({ agentId, message, conversationId });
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
    const data = await chatService.getConversations(c.req.param("agentId"));
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// GET /conversations/:conversationId/messages
// Auth: Bearer token required
chatRoutes.get("/conversations/:conversationId/messages", async (c) => {
  try {
    const data = await chatService.getMessages(c.req.param("conversationId"));
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

export default chatRoutes;
