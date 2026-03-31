import { getToken } from "./auth";

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:8081";
const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL ?? "http://localhost:8082";
const CHAT_URL = process.env.NEXT_PUBLIC_CHAT_URL ?? "http://localhost:8083";

export interface Agent {
  id: string;
  userId?: string;
  name: string;
  systemPrompt: string;
  temperature: number;
  model: string;
  webhookUrl?: string;
  createdAt: string;
}

export interface PublicAgent {
  id: string;
  name: string;
  systemPrompt: string;
  temperature: number;
  model: string;
  webhookUrl?: string;
}

export interface Conversation {
  id: string;
  startedAt: string | null;
  messageCount: number;
  firstMessage: string | null;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string | null;
}

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? getToken() : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeader(),
      ...options.headers,
    },
  });

  const raw = await res.text();
  const json = raw ? (JSON.parse(raw) as { data?: T; error?: string }) : {};

  if (!res.ok) {
    throw new Error(json.error ?? "Request failed");
  }

  return json.data as T;
}

function normalizeAgent(raw: Record<string, unknown>): Agent {
  const temperatureRaw = raw.temperature;
  const createdAtRaw = raw.createdAt ?? raw.created_at;

  return {
    id: String(raw.id ?? ""),
    userId: raw.userId ? String(raw.userId) : raw.user_id ? String(raw.user_id) : undefined,
    name: String(raw.name ?? ""),
    systemPrompt: String(raw.systemPrompt ?? raw.system_prompt ?? ""),
    temperature:
      typeof temperatureRaw === "number" ? temperatureRaw : Number(temperatureRaw ?? 0.7),
    model: String(raw.model ?? ""),
    webhookUrl: raw.webhookUrl
      ? String(raw.webhookUrl)
      : raw.webhook_url
        ? String(raw.webhook_url)
        : undefined,
    createdAt: createdAtRaw ? String(createdAtRaw) : new Date().toISOString(),
  };
}

function normalizePublicAgent(raw: Record<string, unknown>): PublicAgent {
  return {
    id: String(raw.id ?? ""),
    name: String(raw.name ?? ""),
    systemPrompt: String(raw.systemPrompt ?? raw.system_prompt ?? ""),
    temperature: Number(raw.temperature ?? 0.7),
    model: String(raw.model ?? ""),
    webhookUrl: raw.webhookUrl
      ? String(raw.webhookUrl)
      : raw.webhook_url
        ? String(raw.webhook_url)
        : undefined,
  };
}

// Auth Service
export const authApi = {
  signup: (email: string, password: string) =>
    request<{ token: string }>(`${AUTH_URL}/auth/signup`, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string }>(`${AUTH_URL}/auth/login`, {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
};

// Agent Service
export const agentApi = {
  list: async () => {
    const data = await request<Record<string, unknown>[]>(`${AGENT_URL}/agents`);
    return data.map(normalizeAgent);
  },

  get: async (id: string) => {
    const data = await request<Record<string, unknown>>(`${AGENT_URL}/agents/${id}`);
    return normalizeAgent(data);
  },

  getPublic: async (id: string) => {
    const data = await request<Record<string, unknown>>(`${AGENT_URL}/agents/public/${id}`);
    return normalizePublicAgent(data);
  },

  create: (data: {
    name: string;
    systemPrompt: string;
    temperature: number;
    model: string;
    webhookUrl?: string;
  }) =>
    request<Record<string, unknown>>(`${AGENT_URL}/agents`, {
      method: "POST",
      body: JSON.stringify(data),
    }).then(normalizeAgent),

  delete: (id: string) =>
    request<void>(`${AGENT_URL}/agents/${id}`, {
      method: "DELETE",
      headers: { ...getAuthHeader() },
    }),

  getAnalytics: (id: string) =>
    request<{ totalConversations: number; totalMessages: number; lastActivity: string | null }>(
      `${AGENT_URL}/agents/${id}/analytics`,
    ),

  generateApiKey: () => request<{ key: string }>(`${AGENT_URL}/apikeys`, { method: "POST" }),

  getApiKeyStatus: () => request<{ hasKey: boolean; createdAt?: string }>(`${AGENT_URL}/apikeys`),
};

// Chat Service
export const chatApi = {
  sendMessage: (agentId: string, message: string, conversationId?: string, apiKey?: string) =>
    request<{ reply: string; conversationId: string }>(`${CHAT_URL}/chat`, {
      method: "POST",
      headers: apiKey ? { "x-api-key": apiKey } : undefined,
      body: JSON.stringify({ agentId, message, conversationId }),
    }),

  getConversations: (agentId: string) =>
    request<Conversation[]>(`${CHAT_URL}/conversations/${agentId}`),

  getMessages: (conversationId: string) =>
    request<Message[]>(`${CHAT_URL}/conversations/${conversationId}/messages`),
};
