// Each function wraps fetch with the correct base URL and auth header.
// Business logic pages just call these — no raw fetch anywhere else.

const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:8081";
const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL ?? "http://localhost:8082";
const CHAT_URL = process.env.NEXT_PUBLIC_CHAT_URL ?? "http://localhost:8083";

export interface Agent {
  id: string;
  name: string;
  system_prompt: string;
  temperature: number;
  model: string;
  webhook_url?: string;
  createdAt: string;
}

export interface Conversation {
  id: string;
  agentId: string;
  lastMessage?: string;
  updatedAt: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

function getAuthHeader(): Record<string, string> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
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

  const json = await res.json();

  if (!res.ok) {
    throw new Error(json.error ?? "Request failed");
  }

  return json.data as T;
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
  list: () => request<Agent[]>(`${AGENT_URL}/agents`),

  get: (id: string) => request<Agent>(`${AGENT_URL}/agents/${id}`),

  create: (data: {
    name: string;
    system_prompt: string;
    temperature: number;
    model: string;
    webhook_url?: string;
  }) =>
    request<Agent>(`${AGENT_URL}/agents`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  delete: (id: string) =>
    fetch(`${AGENT_URL}/agents/${id}`, {
      method: "DELETE",
      headers: getAuthHeader(),
    }),

  getAnalytics: (id: string) =>
    request<Record<string, unknown>>(`${AGENT_URL}/agents/${id}/analytics`),

  generateApiKey: () => request<{ key: string }>(`${AGENT_URL}/apikeys`, { method: "POST" }),

  getApiKeyStatus: () => request<{ hasKey: boolean; createdAt?: string }>(`${AGENT_URL}/apikeys`),
};

// Chat Service
export const chatApi = {
  sendMessage: (agentId: string, message: string, conversationId?: string) =>
    request<{ reply: string; conversationId: string }>(`${CHAT_URL}/chat`, {
      method: "POST",
      body: JSON.stringify({ agentId, message, conversationId }),
    }),

  getConversations: (agentId: string) =>
    request<Conversation[]>(`${CHAT_URL}/conversations/${agentId}`),

  getMessages: (conversationId: string) =>
    request<Message[]>(`${CHAT_URL}/conversations/${conversationId}/messages`),
};
