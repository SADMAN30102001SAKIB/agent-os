import { db } from "../../lib/db";
import { agents, apiKeys } from "./schema";
import { and, desc, eq } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";

const CHAT_SERVICE_URL = process.env.CHAT_SERVICE_URL ?? "http://localhost:8083";
const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN?.trim();

type AgentRow = typeof agents.$inferSelect;

type AgentInput = {
  name: string;
  systemPrompt?: string;
  system_prompt?: string;
  temperature: number;
  model: string;
  webhookUrl?: string;
  webhook_url?: string;
};

function normalizeCreateInput(data: AgentInput) {
  const name = data.name?.trim();
  const systemPrompt = (data.systemPrompt ?? data.system_prompt ?? "").trim();
  const model = data.model?.trim();
  const webhookUrlRaw = (data.webhookUrl ?? data.webhook_url ?? "").trim();
  const webhookUrl = webhookUrlRaw.length > 0 ? webhookUrlRaw : undefined;

  if (!name || !systemPrompt || !model) {
    throw new Error("name, system_prompt, temperature and model are required");
  }

  const temperature = Number(data.temperature);
  if (!Number.isFinite(temperature) || temperature < 0 || temperature > 1) {
    throw new Error("temperature must be between 0 and 1");
  }

  if (webhookUrl) {
    try {
      // Validate URL eagerly to avoid storing invalid webhook targets.
      new URL(webhookUrl);
    } catch {
      throw new Error("webhook_url must be a valid URL");
    }
  }

  return {
    name,
    systemPrompt,
    temperature,
    model,
    webhookUrl,
  };
}

function toAgentDto(agent: AgentRow) {
  return {
    id: agent.id,
    userId: agent.userId,
    name: agent.name,
    systemPrompt: agent.systemPrompt,
    temperature: Number(agent.temperature),
    model: agent.model,
    webhookUrl: agent.webhookUrl ?? undefined,
    createdAt: agent.createdAt,
  };
}

function hashApiKey(rawKey: string): string {
  return createHash("sha256").update(rawKey).digest("hex");
}

export async function createAgent(userId: string, data: AgentInput) {
  const normalized = normalizeCreateInput(data);

  const created = await db
    .insert(agents)
    .values({
      userId,
      name: normalized.name,
      systemPrompt: normalized.systemPrompt,
      temperature: normalized.temperature.toFixed(2),
      model: normalized.model,
      webhookUrl: normalized.webhookUrl,
    })
    .returning();

  const row = created[0];
  if (!row) {
    throw new Error("Failed to create agent");
  }

  return toAgentDto(row);
}

export async function listAgents(userId: string) {
  const rows = await db
    .select()
    .from(agents)
    .where(eq(agents.userId, userId))
    .orderBy(desc(agents.createdAt));

  return rows.map(toAgentDto);
}

export async function getAgent(agentId: string, userId: string) {
  const rows = await db
    .select()
    .from(agents)
    .where(and(eq(agents.id, agentId), eq(agents.userId, userId)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    throw new Error("Agent not found");
  }

  return toAgentDto(row);
}

export async function getAgentPublic(agentId: string) {
  const rows = await db.select().from(agents).where(eq(agents.id, agentId)).limit(1);

  const row = rows[0];
  if (!row) {
    throw new Error("Agent not found");
  }

  const data = toAgentDto(row);
  return {
    id: data.id,
    userId: data.userId,
    name: data.name,
    systemPrompt: data.systemPrompt,
    temperature: data.temperature,
    model: data.model,
    webhookUrl: data.webhookUrl,
  };
}

export async function updateAgent(agentId: string, userId: string, data: AgentInput) {
  const normalized = normalizeCreateInput(data);

  const updated = await db
    .update(agents)
    .set({
      name: normalized.name,
      systemPrompt: normalized.systemPrompt,
      temperature: normalized.temperature.toFixed(2),
      model: normalized.model,
      webhookUrl: normalized.webhookUrl,
    })
    .where(and(eq(agents.id, agentId), eq(agents.userId, userId)))
    .returning();

  const row = updated[0];
  if (!row) {
    throw new Error("Agent not found");
  }

  return toAgentDto(row);
}

export async function deleteAgent(agentId: string, userId: string) {
  const deleted = await db
    .delete(agents)
    .where(and(eq(agents.id, agentId), eq(agents.userId, userId)))
    .returning({ id: agents.id });

  if (deleted.length === 0) {
    throw new Error("Agent not found");
  }
}

export async function getAnalytics(agentId: string, userId: string) {
  // Ownership check first, then fetch analytics from chat-service.
  await getAgent(agentId, userId);

  const res = await fetch(`${CHAT_SERVICE_URL}/internal/agents/${agentId}/analytics`, {
    headers: INTERNAL_SERVICE_TOKEN ? { "x-internal-token": INTERNAL_SERVICE_TOKEN } : undefined,
  });
  if (!res.ok) {
    throw new Error("Failed to fetch analytics");
  }

  const json = (await res.json()) as {
    data?: {
      totalConversations: number;
      totalMessages: number;
      lastActivity: string | null;
    };
  };

  if (!json.data) {
    throw new Error("Invalid analytics response");
  }

  return json.data;
}

export async function generateApiKey(userId: string) {
  const rawKey = `ak_${randomUUID().replace(/-/g, "")}`;
  const keyHash = hashApiKey(rawKey);

  await db
    .insert(apiKeys)
    .values({ userId, keyHash })
    .onConflictDoUpdate({
      target: apiKeys.userId,
      set: {
        keyHash,
        createdAt: new Date(),
      },
    });

  return { key: rawKey };
}

export async function getApiKeyStatus(userId: string) {
  const rows = await db
    .select({ createdAt: apiKeys.createdAt })
    .from(apiKeys)
    .where(eq(apiKeys.userId, userId))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return { hasKey: false as const };
  }

  return {
    hasKey: true as const,
    createdAt: row.createdAt,
  };
}
