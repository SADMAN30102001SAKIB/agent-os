import { db } from "../../lib/db";
import { conversations, messages } from "./schema";
import { generateReply } from "../../lib/llm";
import { asc, desc, eq, sql } from "drizzle-orm";

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL ?? "http://localhost:8081";
const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL ?? "http://localhost:8082";

type PublicAgent = {
  id: string;
  name: string;
  systemPrompt: string;
  temperature: number;
  model: string;
  webhookUrl?: string;
};

type VerifiedUser = {
  userId: string;
  email: string;
};

async function fetchPublicAgent(agentId: string): Promise<PublicAgent> {
  const res = await fetch(`${AGENT_SERVICE_URL}/agents/public/${agentId}`);
  if (!res.ok) {
    throw new Error("Agent not found");
  }

  const json = (await res.json()) as { data?: PublicAgent };
  if (!json.data) {
    throw new Error("Invalid agent response");
  }

  return json.data;
}

async function verifyAuthToken(authHeader: string | undefined): Promise<VerifiedUser> {
  if (!authHeader) {
    throw new Error("Unauthorized");
  }

  const res = await fetch(`${AUTH_SERVICE_URL}/auth/verify`, {
    headers: { Authorization: authHeader },
  });

  if (!res.ok) {
    throw new Error("Unauthorized");
  }

  const json = (await res.json()) as { data?: VerifiedUser };
  if (!json.data?.userId) {
    throw new Error("Unauthorized");
  }

  return json.data;
}

function normalizeAuthorizationHeader(authHeader: string | undefined): string {
  if (!authHeader) {
    throw new Error("Unauthorized");
  }

  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    throw new Error("Unauthorized");
  }

  return `Bearer ${token}`;
}

async function ensureAgentOwnership(agentId: string, authHeader: string): Promise<void> {
  const res = await fetch(`${AGENT_SERVICE_URL}/agents/${agentId}`, {
    headers: { Authorization: authHeader },
  });

  if (!res.ok) {
    throw new Error("Agent not found");
  }
}

async function verifyApiKey(apiKey: string): Promise<void> {
  const res = await fetch(`${AUTH_SERVICE_URL}/auth/verify-apikey`, {
    headers: { "x-api-key": apiKey },
  });

  if (!res.ok) {
    throw new Error("Invalid API key");
  }
}

async function createConversation(agentId: string): Promise<string> {
  const inserted = await db
    .insert(conversations)
    .values({ agentId })
    .returning({ id: conversations.id });
  const row = inserted[0];

  if (!row) {
    throw new Error("Failed to create conversation");
  }

  return row.id;
}

async function getConversation(conversationId: string) {
  const rows = await db
    .select({
      id: conversations.id,
      agentId: conversations.agentId,
      startedAt: conversations.startedAt,
    })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);

  return rows[0] ?? null;
}

function serializeDate(value: Date | null | undefined): string | null {
  if (!value) return null;
  return value.toISOString();
}

async function getAgentAnalytics(agentId: string) {
  const conversationsCountRows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(conversations)
    .where(eq(conversations.agentId, agentId));

  const totalConversations = Number(conversationsCountRows[0]?.count ?? 0);

  const analyticsResult = await db.execute(sql`
    SELECT
      COUNT(m.id)::int AS "totalMessages",
      COALESCE(MAX(m.created_at), MAX(c.started_at)) AS "lastActivity"
    FROM conversations c
    LEFT JOIN messages m ON m.conversation_id = c.id
    WHERE c.agent_id = ${agentId}
  `);

  const row = analyticsResult.rows[0] as
    | {
        totalMessages?: number | string;
        lastActivity?: Date | string | null;
      }
    | undefined;

  const totalMessages = Number(row?.totalMessages ?? 0);
  const lastActivityRaw = row?.lastActivity ?? null;
  const lastActivity =
    typeof lastActivityRaw === "string"
      ? new Date(lastActivityRaw).toISOString()
      : serializeDate(lastActivityRaw);

  return {
    totalConversations,
    totalMessages,
    lastActivity,
  };
}

// Flow: validate agent -> (optional) verify API key -> get/create conversation -> fire webhook (fire & forget) -> save user msg -> call LLM -> save reply
export async function chat(data: {
  agentId: string;
  message: string;
  conversationId?: string;
  apiKey?: string;
}) {
  const agentId = data.agentId.trim();
  const message = data.message.trim();
  const providedConversationId = data.conversationId?.trim();
  const apiKey = data.apiKey?.trim();

  if (!agentId || !message) {
    throw new Error("agentId and message are required");
  }

  const agent = await fetchPublicAgent(agentId);

  if (apiKey) {
    await verifyApiKey(apiKey);
  }

  let conversationId = providedConversationId;
  let isNewConversation = false;

  if (conversationId) {
    const existingConversation = await getConversation(conversationId);
    if (!existingConversation) {
      throw new Error("Conversation not found");
    }
    if (existingConversation.agentId !== agentId) {
      throw new Error("Conversation does not belong to this agent");
    }
  } else {
    conversationId = await createConversation(agentId);
    isNewConversation = true;
  }

  if (!conversationId) {
    throw new Error("Failed to resolve conversation");
  }

  if (isNewConversation && agent.webhookUrl) {
    fetch(agent.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: agent.id, conversationId }),
    }).catch(() => {
      // Fire-and-forget by design.
    });
  }

  await db.insert(messages).values({
    conversationId,
    role: "user",
    content: message,
  });

  const recent = await db
    .select({ role: messages.role, content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(10);

  const llmMessages: { role: string; content: string }[] = [
    { role: "system", content: agent.systemPrompt },
    ...recent.reverse().map((item) => ({ role: item.role, content: item.content })),
  ];

  const reply = await generateReply(llmMessages, agent.model, Number(agent.temperature));

  await db.insert(messages).values({
    conversationId,
    role: "assistant",
    content: reply,
  });

  return { reply, conversationId };
}

// Returns list with id, startedAt, messageCount, firstMessage.
export async function getConversations(agentId: string, authHeader: string | undefined) {
  await verifyAuthToken(authHeader);
  const authorizationHeader = normalizeAuthorizationHeader(authHeader);

  // Use the validated auth header to ensure the requester owns this agent.
  await ensureAgentOwnership(agentId, authorizationHeader);

  const conversationRows = await db
    .select({
      id: conversations.id,
      startedAt: conversations.startedAt,
    })
    .from(conversations)
    .where(eq(conversations.agentId, agentId))
    .orderBy(desc(conversations.startedAt));

  const result: Array<{
    id: string;
    startedAt: string | null;
    messageCount: number;
    firstMessage: string | null;
  }> = [];

  for (const conversation of conversationRows) {
    const messageRows = await db
      .select({ role: messages.role, content: messages.content, createdAt: messages.createdAt })
      .from(messages)
      .where(eq(messages.conversationId, conversation.id))
      .orderBy(asc(messages.createdAt));

    const firstUserMessage = messageRows.find((m) => m.role === "user")?.content ?? null;

    result.push({
      id: conversation.id,
      startedAt: serializeDate(conversation.startedAt),
      messageCount: messageRows.length,
      firstMessage: firstUserMessage,
    });
  }

  return result;
}

export async function getMessages(conversationId: string, authHeader: string | undefined) {
  await verifyAuthToken(authHeader);
  const authorizationHeader = normalizeAuthorizationHeader(authHeader);

  const conversation = await getConversation(conversationId);
  if (!conversation) {
    throw new Error("Conversation not found");
  }

  await ensureAgentOwnership(conversation.agentId, authorizationHeader);

  const rows = await db
    .select({
      id: messages.id,
      role: messages.role,
      content: messages.content,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt));

  return rows.map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    createdAt: serializeDate(row.createdAt),
  }));
}

export async function getAnalyticsForAgent(agentId: string) {
  const rows = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(eq(conversations.agentId, agentId))
    .limit(1);

  if (rows.length === 0) {
    return {
      totalConversations: 0,
      totalMessages: 0,
      lastActivity: null,
    };
  }

  return getAgentAnalytics(agentId);
}
