"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_MODEL, FREE_MODELS } from "@/constants/models";
import { Agent, agentApi, chatApi } from "@/lib/api";
import { clearToken, isAuthenticated } from "@/lib/auth";

type ApiKeyStatus = { hasKey: boolean; createdAt?: string };

export default function DashboardPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [conversationCounts, setConversationCounts] = useState<Record<string, number>>({});
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [apiKeyStatus, setApiKeyStatus] = useState<ApiKeyStatus>({ hasKey: false });
  const [apiKeyLoading, setApiKeyLoading] = useState(false);
  const [generatedApiKey, setGeneratedApiKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [systemPrompt, setSystemPrompt] = useState(
    "You are a concise, helpful AI assistant. Answer clearly and accurately.",
  );
  const [temperature, setTemperature] = useState(0.7);
  const [model, setModel] = useState<string>(DEFAULT_MODEL);
  const [webhookUrl, setWebhookUrl] = useState("");

  const resetCreateForm = useCallback(() => {
    setName("");
    setSystemPrompt("You are a concise, helpful AI assistant. Answer clearly and accurately.");
    setTemperature(0.7);
    setModel(DEFAULT_MODEL);
    setWebhookUrl("");
  }, []);

  const redirectToLogin = useCallback(() => {
    clearToken();
    router.replace("/login");
  }, [router]);

  const loadData = useCallback(async () => {
    setError(null);
    setLoading(true);

    try {
      const [agentList, keyStatus] = await Promise.all([
        agentApi.list(),
        agentApi.getApiKeyStatus(),
      ]);

      setAgents(agentList);
      setApiKeyStatus(keyStatus);

      const countEntries = await Promise.all(
        agentList.map(async (agent) => {
          try {
            const conversations = await chatApi.getConversations(agent.id);
            return [agent.id, conversations.length] as const;
          } catch {
            return [agent.id, 0] as const;
          }
        }),
      );

      setConversationCounts(Object.fromEntries(countEntries));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load dashboard";
      if (message.toLowerCase().includes("unauthorized")) {
        redirectToLogin();
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [redirectToLogin]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }

    setReady(true);
    void loadData();
  }, [loadData, router]);

  async function onCreateAgent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setCreating(true);

    try {
      await agentApi.create({
        name,
        systemPrompt,
        temperature,
        model,
        webhookUrl: webhookUrl.trim() || undefined,
      });

      setNotice("Agent created");
      setCreateOpen(false);
      resetCreateForm();
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create agent");
    } finally {
      setCreating(false);
    }
  }

  async function onDeleteAgent(id: string) {
    if (!window.confirm("Delete this agent? This will also remove chat history.")) {
      return;
    }

    setDeletingId(id);
    setError(null);
    setNotice(null);

    try {
      await agentApi.delete(id);
      setNotice("Agent deleted");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete agent");
    } finally {
      setDeletingId(null);
    }
  }

  async function onGenerateApiKey() {
    setApiKeyLoading(true);
    setError(null);
    setNotice(null);

    try {
      const data = await agentApi.generateApiKey();
      setGeneratedApiKey(data.key);
      setNotice("API key generated. Copy it now, it will not be shown again.");
      const status = await agentApi.getApiKeyStatus();
      setApiKeyStatus(status);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate API key");
    } finally {
      setApiKeyLoading(false);
    }
  }

  const hasAgents = useMemo(() => agents.length > 0, [agents.length]);

  if (!ready) {
    return null;
  }

  return (
    <main className="mx-auto max-w-275 px-6 py-10">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Agents</h1>
        <button
          onClick={() => setCreateOpen((value) => !value)}
          className="bg-accent hover:bg-accent-hover inline-flex items-center gap-2 rounded-sm px-5 py-2.5 text-sm font-medium text-white transition-all duration-150 hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
          id="create-agent-btn"
        >
          {createOpen ? "Close" : "+ Create Agent"}
        </button>
      </div>

      {notice ? (
        <div className="mb-4 rounded-sm border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-300">
          {notice}
        </div>
      ) : null}

      {error ? (
        <div className="mb-4 rounded-sm border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      ) : null}

      <section className="bg-bg-card border-border mb-6 rounded-xl border p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">API Key</h2>
          <button
            onClick={onGenerateApiKey}
            disabled={apiKeyLoading}
            className="bg-accent hover:bg-accent-hover rounded-sm px-3 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {apiKeyLoading ? "Generating..." : apiKeyStatus.hasKey ? "Rotate Key" : "Generate Key"}
          </button>
        </div>

        <p className="text-text-secondary mb-3 text-sm">
          {apiKeyStatus.hasKey
            ? "A key exists for your account. Rotating replaces the old key."
            : "No key generated yet."}
        </p>

        {generatedApiKey ? (
          <div className="space-y-2">
            <input
              value={generatedApiKey}
              readOnly
              className="bg-bg border-border text-text-primary w-full rounded-sm border px-3 py-2 text-xs"
            />
            <button
              onClick={() => navigator.clipboard.writeText(generatedApiKey)}
              className="text-accent hover:text-accent-hover text-xs font-medium"
            >
              Copy key
            </button>
          </div>
        ) : null}
      </section>

      {createOpen ? (
        <section className="bg-bg-card border-border mb-6 rounded-xl border p-6">
          <h2 className="mb-4 text-lg font-semibold">Create Agent</h2>
          <form onSubmit={onCreateAgent} className="grid gap-4 md:grid-cols-2">
            <label className="block">
              <span className="text-text-secondary mb-1.5 block text-sm">Agent name</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
                placeholder="Support Assistant"
                required
              />
            </label>

            <label className="block">
              <span className="text-text-secondary mb-1.5 block text-sm">Model</span>
              <select
                value={model}
                onChange={(event) => setModel(event.target.value)}
                className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
              >
                {FREE_MODELS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block md:col-span-2">
              <span className="text-text-secondary mb-1.5 block text-sm">System prompt</span>
              <textarea
                value={systemPrompt}
                onChange={(event) => setSystemPrompt(event.target.value)}
                className="bg-bg border-border text-text-primary focus:border-accent min-h-30 w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
                required
              />
            </label>

            <label className="block">
              <span className="text-text-secondary mb-1.5 block text-sm">
                Temperature ({temperature.toFixed(2)})
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={temperature}
                onChange={(event) => setTemperature(Number(event.target.value))}
                className="w-full"
              />
            </label>

            <label className="block">
              <span className="text-text-secondary mb-1.5 block text-sm">
                Webhook URL (optional)
              </span>
              <input
                value={webhookUrl}
                onChange={(event) => setWebhookUrl(event.target.value)}
                className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
                placeholder="https://example.com/hook"
              />
            </label>

            <div className="flex items-center justify-end gap-3 md:col-span-2">
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  resetCreateForm();
                }}
                className="border-border text-text-secondary hover:text-text-primary rounded-sm border px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="bg-accent hover:bg-accent-hover rounded-sm px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                {creating ? "Creating..." : "Create Agent"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {loading ? (
        <div className="bg-bg-card border-border rounded-xl border p-12 text-center">
          <p className="text-text-muted text-base">Loading agents...</p>
        </div>
      ) : hasAgents ? (
        <div className="grid gap-4 md:grid-cols-2">
          {agents.map((agent) => (
            <article key={agent.id} className="bg-bg-card border-border rounded-xl border p-5">
              <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{agent.name}</h2>
                  <p className="text-text-secondary mt-1 text-xs">{agent.model}</p>
                </div>
                <span className="bg-accent-light text-accent rounded-full px-2.5 py-1 text-xs font-medium">
                  {conversationCounts[agent.id] ?? 0} convs
                </span>
              </div>

              <p className="text-text-secondary mb-4 line-clamp-2 text-sm">{agent.systemPrompt}</p>

              <div className="flex items-center gap-2">
                <Link
                  href={`/agent/${agent.id}`}
                  className="bg-accent hover:bg-accent-hover rounded-sm px-3 py-2 text-sm font-medium text-white"
                >
                  Open
                </Link>
                <Link
                  href={`/chat/${agent.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="border-border text-text-secondary hover:text-text-primary rounded-sm border px-3 py-2 text-sm"
                >
                  Widget
                </Link>
                <button
                  onClick={() => onDeleteAgent(agent.id)}
                  disabled={deletingId === agent.id}
                  className="ml-auto rounded-sm border border-red-500/30 px-3 py-2 text-sm text-red-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {deletingId === agent.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="bg-bg-card border-border rounded-xl border p-12 text-center transition-colors duration-150 hover:border-[#3a3a3a]">
          <p className="text-text-muted text-base">No agents yet.</p>
          <p className="text-text-muted mt-2 text-xs">
            Create your first agent to launch an embeddable chat widget.
          </p>
        </div>
      )}

      <button
        onClick={redirectToLogin}
        className="text-text-muted hover:text-text-secondary mt-8 text-xs underline"
      >
        Sign out
      </button>
    </main>
  );
}
