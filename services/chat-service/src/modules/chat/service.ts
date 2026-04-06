import { db } from "../../lib/db";
import { conversations, messages } from "./schema";
import { enhanceSystemPromptWithGoogle, generateReply, generateReplyStream } from "../../lib/llm";
import { asc, desc, eq, sql } from "drizzle-orm";

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL ?? "http://localhost:8081";
const AGENT_SERVICE_URL = process.env.AGENT_SERVICE_URL ?? "http://localhost:8082";

type PublicAgent = {
  id: string;
  userId: string;
  name: string;
  systemPrompt: string;
  temperature: number;
  model: string;
  webhookUrl?: string;
};

const REASONING_SUMMARY_INSTRUCTION = [
  "When responding, use this exact markdown structure:",
  "## Reasoning Summary",
  "- 3 to 6 concise bullets that explain your approach at a high level.",
  "## Final Answer",
  "<your answer>",
  "Do not include other top-level sections.",
].join("\n");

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

async function verifyAuthToken(authHeader: string | undefined): Promise<void> {
  if (!authHeader) {
    throw new Error("Unauthorized");
  }

  const res = await fetch(`${AUTH_SERVICE_URL}/auth/verify`, {
    headers: { Authorization: authHeader },
  });

  if (!res.ok) {
    throw new Error("Unauthorized");
  }

  const json = (await res.json()) as { data?: { userId?: string } };
  if (!json.data?.userId) {
    throw new Error("Unauthorized");
  }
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

async function getAuthorizedHeader(authHeader: string | undefined): Promise<string> {
  await verifyAuthToken(authHeader);
  return normalizeAuthorizationHeader(authHeader);
}

async function ensureAgentOwnership(agentId: string, authHeader: string): Promise<void> {
  const res = await fetch(`${AGENT_SERVICE_URL}/agents/${agentId}`, {
    headers: { Authorization: authHeader },
  });

  if (!res.ok) {
    throw new Error("Agent not found");
  }
}

async function verifyApiKey(apiKey: string): Promise<string> {
  const res = await fetch(`${AUTH_SERVICE_URL}/auth/verify-apikey`, {
    headers: { "x-api-key": apiKey },
  });

  if (!res.ok) {
    throw new Error("Invalid API key");
  }

  const json = (await res.json()) as { data?: { userId: string } };
  if (!json.data?.userId) {
    throw new Error("Invalid API key response");
  }

  return json.data.userId;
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

type ChatInput = {
  agentId: string;
  message: string;
  conversationId?: string;
  apiKey?: string;
  showReasoning?: boolean;
};

type ChatContext = {
  agent: PublicAgent;
  conversationId: string;
  llmMessages: Array<{ role: string; content: string }>;
};

async function buildChatContext(data: ChatInput): Promise<ChatContext> {
  const agentId = data.agentId.trim();
  const message = data.message.trim();
  const providedConversationId = data.conversationId?.trim();
  const apiKey = data.apiKey?.trim();
  const showReasoning = data.showReasoning === true;

  if (!agentId || !message) {
    throw new Error("agentId and message are required");
  }

  const agent = await fetchPublicAgent(agentId);

  if (apiKey) {
    const keyUserId = await verifyApiKey(apiKey);
    if (keyUserId !== agent.userId) {
      throw new Error("Unauthorized: API key does not own this agent");
    }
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
    ...(showReasoning ? [{ role: "system", content: REASONING_SUMMARY_INSTRUCTION }] : []),
    ...recent.reverse().map((item) => ({ role: item.role, content: item.content })),
  ];

  return {
    agent,
    conversationId,
    llmMessages,
  };
}

// Flow: validate agent -> (optional) verify API key -> get/create conversation -> fire webhook (fire & forget) -> save user msg -> call LLM -> save reply
export async function chat(data: {
  agentId: string;
  message: string;
  conversationId?: string;
  apiKey?: string;
  showReasoning?: boolean;
}) {
  const { agent, conversationId, llmMessages } = await buildChatContext(data);

  const reply = await generateReply(llmMessages, agent.model, Number(agent.temperature));

  await db.insert(messages).values({
    conversationId,
    role: "assistant",
    content: reply,
  });

  return { reply, conversationId };
}

export async function chatStream(data: ChatInput, onToken: (token: string) => void) {
  const { agent, conversationId, llmMessages } = await buildChatContext(data);

  const reply = await generateReplyStream(
    llmMessages,
    agent.model,
    Number(agent.temperature),
    onToken,
  );

  await db.insert(messages).values({
    conversationId,
    role: "assistant",
    content: reply,
  });

  return { reply, conversationId };
}

export async function enhanceSystemPrompt(
  name: string,
  systemPrompt: string,
  authHeader: string | undefined,
) {
  await verifyAuthToken(authHeader);

  const trimmedName = name.trim();
  const trimmedPrompt = systemPrompt.trim();

  if (!trimmedName || !trimmedPrompt) {
    throw new Error("name and systemPrompt are required");
  }

  return enhanceSystemPromptWithGoogle(trimmedName, trimmedPrompt);
}

// Returns list with id, startedAt, messageCount, firstMessage.
export async function getConversations(agentId: string, authHeader: string | undefined) {
  const authorizationHeader = await getAuthorizedHeader(authHeader);

  // Use the validated auth header to ensure the requester owns this agent.
  await ensureAgentOwnership(agentId, authorizationHeader);

  const aggregateResult = await db.execute(sql`
    SELECT
      c.id AS id,
      c.started_at AS "startedAt",
      COUNT(m.id)::int AS "messageCount",
      (
        SELECT m2.content
        FROM messages m2
        WHERE m2.conversation_id = c.id
          AND m2.role = 'user'
        ORDER BY m2.created_at ASC
        LIMIT 1
      ) AS "firstMessage"
    FROM conversations c
    LEFT JOIN messages m ON m.conversation_id = c.id
    WHERE c.agent_id = ${agentId}
    GROUP BY c.id, c.started_at
    ORDER BY c.started_at DESC
  `);

  const rows = aggregateResult.rows as Array<{
    id: string;
    startedAt?: Date | string | null;
    messageCount?: number | string;
    firstMessage?: string | null;
  }>;

  return rows.map((row) => ({
    id: row.id,
    startedAt:
      typeof row.startedAt === "string"
        ? new Date(row.startedAt).toISOString()
        : serializeDate(row.startedAt),
    messageCount: Number(row.messageCount ?? 0),
    firstMessage: row.firstMessage ?? null,
  }));
}

export async function deleteConversation(conversationId: string, authHeader: string | undefined) {
  const authorizationHeader = await getAuthorizedHeader(authHeader);

  const conversation = await getConversation(conversationId);
  if (!conversation) {
    throw new Error("Conversation not found");
  }

  await ensureAgentOwnership(conversation.agentId, authorizationHeader);

  await db.delete(conversations).where(eq(conversations.id, conversationId));
}

export async function getMessages(conversationId: string, authHeader: string | undefined) {
  const authorizationHeader = await getAuthorizedHeader(authHeader);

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
