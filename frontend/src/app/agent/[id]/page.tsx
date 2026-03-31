"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Agent, Conversation, Message, agentApi, chatApi } from "@/lib/api";
import { clearToken, isAuthenticated } from "@/lib/auth";

type Analytics = {
  totalConversations: number;
  totalMessages: number;
  lastActivity: string | null;
};

export default function AgentDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const agentId = typeof params.id === "string" ? params.id : "";

  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [agent, setAgent] = useState<Agent | null>(null);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  const redirectToLogin = useCallback(() => {
    clearToken();
    router.replace("/login");
  }, [router]);

  const loadAgentData = useCallback(async () => {
    if (!agentId) return;

    setLoading(true);
    setError(null);

    try {
      const [agentData, analyticsData, conversationsData] = await Promise.all([
        agentApi.get(agentId),
        agentApi.getAnalytics(agentId),
        chatApi.getConversations(agentId),
      ]);

      setAgent(agentData);
      setAnalytics(analyticsData);
      setConversations(conversationsData);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load agent details";
      if (message.toLowerCase().includes("unauthorized")) {
        redirectToLogin();
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [agentId, redirectToLogin]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }

    setReady(true);
    void loadAgentData();
  }, [loadAgentData, router]);

  async function onSelectConversation(conversationId: string) {
    setSelectedConversationId(conversationId);
    setMessagesLoading(true);

    try {
      const data = await chatApi.getMessages(conversationId);
      setMessages(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load messages");
      setMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  }

  const formattedLastActivity = useMemo(() => {
    if (!analytics?.lastActivity) return "No activity yet";
    return new Date(analytics.lastActivity).toLocaleString();
  }, [analytics?.lastActivity]);

  if (!ready) {
    return null;
  }

  return (
    <main className="mx-auto max-w-275 px-6 py-10">
      <h1 className="mb-2 text-2xl font-bold">{agent?.name ?? "Agent Detail"}</h1>
      <p className="text-text-secondary mb-8 text-sm">ID: {agentId}</p>

      {error ? (
        <div className="mb-6 rounded-sm border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="bg-bg-card border-border mb-6 rounded-xl border p-6">
          <p className="text-text-muted text-[13px]">Loading...</p>
        </div>
      ) : null}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <div className="bg-bg-card border-border rounded-xl border p-6">
          <p className="text-text-muted text-xs tracking-wide uppercase">Total Conversations</p>
          <p className="mt-2 text-2xl font-semibold">{analytics?.totalConversations ?? 0}</p>
        </div>
        <div className="bg-bg-card border-border rounded-xl border p-6">
          <p className="text-text-muted text-xs tracking-wide uppercase">Total Messages</p>
          <p className="mt-2 text-2xl font-semibold">{analytics?.totalMessages ?? 0}</p>
        </div>
        <div className="bg-bg-card border-border rounded-xl border p-6">
          <p className="text-text-muted text-xs tracking-wide uppercase">Last Activity</p>
          <p className="mt-2 text-sm font-medium">{formattedLastActivity}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="bg-bg-card border-border rounded-xl border p-6">
          <h2 className="mb-4 text-lg font-semibold">Conversations</h2>

          {conversations.length === 0 ? (
            <p className="text-text-muted text-sm">No conversations yet.</p>
          ) : (
            <ul className="space-y-3">
              {conversations.map((conversation) => (
                <li key={conversation.id}>
                  <button
                    onClick={() => onSelectConversation(conversation.id)}
                    className={`w-full rounded-sm border p-3 text-left transition ${
                      selectedConversationId === conversation.id
                        ? "border-accent bg-accent-light"
                        : "border-border hover:border-accent/40"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-3">
                      <span className="text-sm font-medium">
                        {conversation.messageCount} messages
                      </span>
                      <span className="text-text-muted text-xs">
                        {conversation.startedAt
                          ? new Date(conversation.startedAt).toLocaleString()
                          : "Unknown"}
                      </span>
                    </div>
                    <p className="text-text-secondary line-clamp-2 text-sm">
                      {conversation.firstMessage ?? "No user message in this conversation."}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bg-bg-card border-border rounded-xl border p-6">
          <h2 className="mb-4 text-lg font-semibold">Messages</h2>

          {!selectedConversationId ? (
            <p className="text-text-muted text-sm">Select a conversation to view messages.</p>
          ) : messagesLoading ? (
            <p className="text-text-muted text-sm">Loading messages...</p>
          ) : messages.length === 0 ? (
            <p className="text-text-muted text-sm">No messages found.</p>
          ) : (
            <ul className="space-y-3">
              {messages.map((message) => (
                <li
                  key={message.id}
                  className={`rounded-sm border p-3 ${
                    message.role === "assistant"
                      ? "border-accent/40 bg-accent-light/40"
                      : "border-border bg-bg"
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className="text-xs font-semibold tracking-wide uppercase">
                      {message.role}
                    </span>
                    <span className="text-text-muted text-xs">
                      {message.createdAt ? new Date(message.createdAt).toLocaleString() : ""}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed">{message.content}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
