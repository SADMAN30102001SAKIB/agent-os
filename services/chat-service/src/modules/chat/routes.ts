import { Hono } from "hono";
import * as chatService from "./service";

const chatRoutes = new Hono();
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN?.trim();

function isInternalRequestAuthorized(internalToken: string | undefined): boolean {
  if (!INTERNAL_SERVICE_TOKEN) {
    // Backward-compatible fallback when no shared token is configured.
    return true;
  }

  return internalToken === INTERNAL_SERVICE_TOKEN;
}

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
    const body = (await c.req.json()) as {
      agentId?: string;
      message?: string;
      conversationId?: string;
      showReasoning?: boolean;
    };
    const { agentId, message, conversationId, showReasoning } = body;
    const apiKey = c.req.header("x-api-key");

    if (!agentId || !message) {
      return c.json({ error: "agentId and message are required" }, 400);
    }

    const data = await chatService.chat({
      agentId,
      message,
      conversationId,
      apiKey,
      showReasoning: showReasoning === true,
    });
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, statusFromError(error));
  }
});

// POST /chat/stream
// Auth: public OR x-api-key header for programmatic use
chatRoutes.post("/chat/stream", async (c) => {
  let body: {
    agentId?: string;
    message?: string;
    conversationId?: string;
    showReasoning?: boolean;
  };

  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid JSON body" }, 400);
  }

  const { agentId, message, conversationId, showReasoning } = body;
  const apiKey = c.req.header("x-api-key");

  if (!agentId || !message) {
    return c.json({ error: "agentId and message are required" }, 400);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (event: string, payload: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`));
      };

      try {
        const data = await chatService.chatStream(
          {
            agentId,
            message,
            conversationId,
            apiKey,
            showReasoning: showReasoning === true,
          },
          (token) => {
            sendEvent("token", { token });
          },
        );

        sendEvent("done", data);
      } catch (err) {
        const error = err instanceof Error ? err.message : "Unknown error";
        sendEvent("error", { message: error });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
});

// GET /internal/agents/:agentId/analytics
// Internal route for agent-service.
chatRoutes.get("/internal/agents/:agentId/analytics", async (c) => {
  if (!isInternalRequestAuthorized(c.req.header("x-internal-token"))) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  try {
    const data = await chatService.getAnalyticsForAgent(c.req.param("agentId"));
    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, 400);
  }
});

// POST /prompt/enhance
// Auth: Bearer token required
chatRoutes.post("/prompt/enhance", async (c) => {
  try {
    const body = (await c.req.json()) as {
      name?: string;
      systemPrompt?: string;
    };

    if (!body?.name || !body?.systemPrompt) {
      return c.json({ error: "name and systemPrompt are required" }, 400);
    }

    const data = await chatService.enhanceSystemPrompt(
      body.name,
      body.systemPrompt,
      c.req.header("Authorization"),
    );

    return c.json({ data });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, statusFromError(error));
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

// DELETE /conversations/:conversationId
// Auth: Bearer token required
chatRoutes.delete("/conversations/:conversationId", async (c) => {
  try {
    await chatService.deleteConversation(
      c.req.param("conversationId"),
      c.req.header("Authorization"),
    );
    return c.json({ success: true });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Unknown error";
    return c.json({ error }, statusFromError(error));
  }
});

export default chatRoutes;
