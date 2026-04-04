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

function parseErrorFromBody(raw: string): string {
  if (!raw) {
    return "Request failed";
  }

  try {
    const json = JSON.parse(raw) as { error?: string; message?: string };
    return json.error ?? json.message ?? "Request failed";
  } catch {
    return raw.trim() || "Request failed";
  }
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
  let json: { data?: T; error?: string; message?: string } = {};

  if (raw) {
    try {
      json = JSON.parse(raw) as { data?: T; error?: string; message?: string };
    } catch {
      if (!res.ok) {
        throw new Error(parseErrorFromBody(raw));
      }

      throw new Error("Invalid JSON response from server");
    }
  }

  if (!res.ok) {
    throw new Error(json.error ?? json.message ?? parseErrorFromBody(raw));
  }

  return json.data as T;
}

async function consumeChatStream(
  response: Response,
  onToken?: (token: string) => void,
): Promise<{ reply: string; conversationId: string }> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("Streaming is not supported by this browser");
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let donePayload: { reply: string; conversationId: string } | null = null;

  const processEvent = (rawEvent: string) => {
    if (!rawEvent.trim()) {
      return;
    }

    let event = "message";
    const dataLines: string[] = [];

    for (const line of rawEvent.split("\n")) {
      if (line.startsWith("event:")) {
        event = line.slice("event:".length).trim();
      }

      if (line.startsWith("data:")) {
        dataLines.push(line.slice("data:".length).trim());
      }
    }

    const payloadText = dataLines.join("\n");
    if (!payloadText) {
      return;
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(payloadText) as Record<string, unknown>;
    } catch {
      return;
    }

    if (event === "token") {
      const token = typeof payload.token === "string" ? payload.token : "";
      if (token) {
        onToken?.(token);
      }
      return;
    }

    if (event === "done") {
      const reply = typeof payload.reply === "string" ? payload.reply : "";
      const conversationId =
        typeof payload.conversationId === "string" ? payload.conversationId : "";

      if (conversationId) {
        donePayload = { reply, conversationId };
      }
      return;
    }

    if (event === "error") {
      const message = typeof payload.message === "string" ? payload.message : "Request failed";
      throw new Error(message);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      buffer += decoder.decode();
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    let separatorIndex = buffer.indexOf("\n\n");
    while (separatorIndex !== -1) {
      const rawEvent = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      processEvent(rawEvent);
      separatorIndex = buffer.indexOf("\n\n");
    }
  }

  if (buffer.trim()) {
    processEvent(buffer);
  }

  if (!donePayload) {
    throw new Error("Stream ended before completion");
  }

  return donePayload;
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

  update: (
    id: string,
    data: {
      name: string;
      systemPrompt: string;
      temperature: number;
      model: string;
      webhookUrl?: string;
    },
  ) =>
    request<Record<string, unknown>>(`${AGENT_URL}/agents/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    }).then(normalizeAgent),

  delete: (id: string) =>
    request<void>(`${AGENT_URL}/agents/${id}`, {
      method: "DELETE",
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
  enhancePrompt: (name: string, systemPrompt: string) =>
    request<{ prompt: string; model: string }>(`${CHAT_URL}/prompt/enhance`, {
      method: "POST",
      body: JSON.stringify({ name, systemPrompt }),
    }),

  sendMessage: (
    agentId: string,
    message: string,
    conversationId?: string,
    apiKey?: string,
    showReasoning = false,
  ) =>
    request<{ reply: string; conversationId: string }>(`${CHAT_URL}/chat`, {
      method: "POST",
      headers: apiKey ? { "x-api-key": apiKey } : undefined,
      body: JSON.stringify({ agentId, message, conversationId, showReasoning }),
    }),

  sendMessageStream: async (
    agentId: string,
    message: string,
    conversationId?: string,
    apiKey?: string,
    onToken?: (token: string) => void,
    showReasoning = false,
  ) => {
    const res = await fetch(`${CHAT_URL}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeader(),
        ...(apiKey ? { "x-api-key": apiKey } : {}),
      },
      body: JSON.stringify({ agentId, message, conversationId, showReasoning }),
    });

    if (!res.ok) {
      const raw = await res.text();
      throw new Error(parseErrorFromBody(raw));
    }

    return consumeChatStream(res, onToken);
  },

  getConversations: (agentId: string) =>
    request<Conversation[]>(`${CHAT_URL}/conversations/${agentId}`),

  getMessages: (conversationId: string) =>
    request<Message[]>(`${CHAT_URL}/conversations/${conversationId}/messages`),

  deleteConversation: (conversationId: string) =>
    request<void>(`${CHAT_URL}/conversations/${conversationId}`, {
      method: "DELETE",
    }),
};
