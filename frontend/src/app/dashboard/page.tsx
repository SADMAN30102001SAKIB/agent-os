"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_MODEL, FREE_MODELS, MODEL_GROUPS } from "@/constants/models";
import { Agent, agentApi, chatApi } from "@/lib/api";
import { clearToken, isAuthenticated } from "@/lib/auth";

type ApiKeyStatus = { hasKey: boolean; createdAt?: string };

type ToastState = {
  kind: "success" | "error";
  message: string;
} | null;

type AgentFormState = {
  name: string;
  systemPrompt: string;
  temperature: number;
  model: string;
  webhookUrl: string;
};

const DEFAULT_PROMPT = "You are a concise, helpful AI assistant. Answer clearly and accurately.";

function getDefaultForm(): AgentFormState {
  return {
    name: "",
    systemPrompt: DEFAULT_PROMPT,
    temperature: 0.7,
    model: DEFAULT_MODEL,
    webhookUrl: "",
  };
}

function getLauncherSnippet(baseUrl: string, agentId: string): string {
  const src = `${baseUrl}/chat/${agentId}`;

  return `<div id="agentos-chat-widget"></div>
<script>
(function () {
  var root = document.getElementById("agentos-chat-widget");
  if (!root) return;

  root.innerHTML = ''
    + '<button id="agentos-chat-toggle" aria-label="Open chat">Ask</button>'
    + '<div id="agentos-chat-panel" aria-hidden="true">'
    + '<iframe src="${src}" title="AgentOS Chat" loading="lazy"></iframe>'
    + '</div>';

  var toggle = root.querySelector("#agentos-chat-toggle");
  var panel = root.querySelector("#agentos-chat-panel");
  if (!toggle || !panel) return;

  var style = document.createElement("style");
  style.textContent = [
    '#agentos-chat-widget { position: fixed; right: 20px; bottom: 20px; z-index: 99999; font-family: Inter, Arial, sans-serif; }',
    '#agentos-chat-toggle { background: #7c3aed; color: #fff; border: 0; border-radius: 999px; padding: 12px 16px; font-size: 14px; font-weight: 600; cursor: pointer; box-shadow: 0 10px 26px rgba(0,0,0,.26); }',
    '#agentos-chat-panel { position: absolute; right: 0; bottom: 56px; width: min(390px, calc(100vw - 24px)); height: min(620px, calc(100vh - 96px)); border-radius: 14px; overflow: hidden; box-shadow: 0 18px 45px rgba(0,0,0,.35); background: #0b1020; opacity: 0; pointer-events: none; transform: translateY(10px) scale(.98); transition: opacity .2s ease, transform .2s ease; }',
    '#agentos-chat-panel iframe { width: 100%; height: 100%; border: 0; display: block; }',
    '#agentos-chat-panel[data-open="true"] { opacity: 1; pointer-events: auto; transform: translateY(0) scale(1); }'
  ].join('');
  document.head.appendChild(style);

  var isOpen = false;

  function setOpen(next) {
    isOpen = next;
    panel.setAttribute('data-open', next ? 'true' : 'false');
    panel.setAttribute('aria-hidden', next ? 'false' : 'true');
    toggle.textContent = next ? 'Close' : 'Ask';
  }

  toggle.addEventListener('click', function () {
    setOpen(!isOpen);
  });

  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') setOpen(false);
  });

  setOpen(false);
})();
</script>`;
}

type AgentFormFieldsProps = {
  form: AgentFormState;
  setForm: React.Dispatch<React.SetStateAction<AgentFormState>>;
  onEnhancePrompt: () => Promise<void> | void;
  onUndoPrompt: () => void;
  enhancingPrompt: boolean;
  canUndoPrompt: boolean;
  disableActions?: boolean;
  enhancedWithModel?: string | null;
};

function AgentFormFields({
  form,
  setForm,
  onEnhancePrompt,
  onUndoPrompt,
  enhancingPrompt,
  canUndoPrompt,
  disableActions,
  enhancedWithModel,
}: AgentFormFieldsProps) {
  const isKnownModel = FREE_MODELS.some((item) => item.value === form.model);

  return (
    <>
      <label className="block">
        <span className="text-text-secondary mb-1.5 block text-sm">Agent name</span>
        <input
          value={form.name}
          onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
          className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
          placeholder="Support Assistant"
          required
        />
      </label>

      <label className="block">
        <span className="text-text-secondary mb-1.5 block text-sm">Model</span>
        <select
          value={form.model}
          onChange={(event) => setForm((prev) => ({ ...prev, model: event.target.value }))}
          className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
        >
          {!isKnownModel && form.model.trim().length > 0 ? (
            <option value={form.model}>{`Current (legacy): ${form.model}`}</option>
          ) : null}

          {MODEL_GROUPS.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.models.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>

      <label className="block md:col-span-2">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <span className="text-text-secondary block text-sm">System prompt</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onEnhancePrompt()}
              disabled={enhancingPrompt || disableActions}
              className="bg-accent hover:bg-accent-hover rounded-sm px-3 py-1.5 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {enhancingPrompt ? "Enhancing..." : "Enhance Prompt"}
            </button>
            <button
              type="button"
              onClick={onUndoPrompt}
              disabled={!canUndoPrompt || enhancingPrompt || disableActions}
              className="border-border text-text-secondary hover:text-text-primary rounded-sm border px-3 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-60"
            >
              Undo
            </button>
          </div>
        </div>
        <textarea
          value={form.systemPrompt}
          onChange={(event) => setForm((prev) => ({ ...prev, systemPrompt: event.target.value }))}
          className="bg-bg border-border text-text-primary focus:border-accent min-h-30 w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
          required
        />
        {enhancedWithModel ? (
          <p className="text-text-muted mt-1.5 text-xs">Enhanced using {enhancedWithModel}</p>
        ) : null}
      </label>

      <label className="block">
        <span className="text-text-secondary mb-1.5 block text-sm">
          Temperature ({form.temperature.toFixed(2)})
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={form.temperature}
          onChange={(event) =>
            setForm((prev) => ({ ...prev, temperature: Number(event.target.value) }))
          }
          className="w-full"
        />
      </label>

      <label className="block">
        <span className="text-text-secondary mb-1.5 block text-sm">Webhook URL (optional)</span>
        <input
          value={form.webhookUrl}
          onChange={(event) => setForm((prev) => ({ ...prev, webhookUrl: event.target.value }))}
          className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3 py-2.5 text-sm outline-none"
          placeholder="https://example.com/hook"
        />
      </label>
    </>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [conversationCounts, setConversationCounts] = useState<Record<string, number>>({});

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);

  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [apiKeyStatus, setApiKeyStatus] = useState<ApiKeyStatus>({ hasKey: false });
  const [apiKeyLoading, setApiKeyLoading] = useState(false);
  const [generatedApiKey, setGeneratedApiKey] = useState<string | null>(null);

  const [embedOpenId, setEmbedOpenId] = useState<string | null>(null);
  const [copiedApiKey, setCopiedApiKey] = useState(false);
  const [copiedEmbedId, setCopiedEmbedId] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const [embedBaseUrl, setEmbedBaseUrl] = useState(
    process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  );

  const [createForm, setCreateForm] = useState<AgentFormState>(getDefaultForm());
  const [editForm, setEditForm] = useState<AgentFormState>(getDefaultForm());
  const [createEnhancingPrompt, setCreateEnhancingPrompt] = useState(false);
  const [editEnhancingPrompt, setEditEnhancingPrompt] = useState(false);
  const [createPromptUndo, setCreatePromptUndo] = useState<string | null>(null);
  const [editPromptUndo, setEditPromptUndo] = useState<string | null>(null);
  const [createEnhancedModel, setCreateEnhancedModel] = useState<string | null>(null);
  const [editEnhancedModel, setEditEnhancedModel] = useState<string | null>(null);

  const redirectToLogin = useCallback(() => {
    clearToken();
    router.replace("/login");
  }, [router]);

  const showToast = useCallback((kind: "success" | "error", message: string) => {
    setToast({ kind, message });
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  const loadData = useCallback(async () => {
    setToast(null);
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
      showToast("error", message);
    } finally {
      setLoading(false);
    }
  }, [redirectToLogin, showToast]);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.replace("/login");
      return;
    }

    setReady(true);
    void loadData();
  }, [loadData, router]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setEmbedBaseUrl(window.location.origin);
    }
  }, []);

  function openCreateModal() {
    setCreateForm(getDefaultForm());
    setCreatePromptUndo(null);
    setCreateEnhancedModel(null);
    setCreateModalOpen(true);
  }

  function closeCreateModal() {
    setCreateModalOpen(false);
    setCreateForm(getDefaultForm());
    setCreatePromptUndo(null);
    setCreateEnhancedModel(null);
    setCreateEnhancingPrompt(false);
  }

  function openEditModal(agent: Agent) {
    setEditingAgentId(agent.id);
    setEditPromptUndo(null);
    setEditEnhancedModel(null);
    setEditForm({
      name: agent.name,
      systemPrompt: agent.systemPrompt,
      temperature: Number(agent.temperature),
      model: agent.model,
      webhookUrl: agent.webhookUrl ?? "",
    });
    setEditModalOpen(true);
  }

  function closeEditModal() {
    setEditModalOpen(false);
    setEditingAgentId(null);
    setEditForm(getDefaultForm());
    setEditPromptUndo(null);
    setEditEnhancedModel(null);
    setEditEnhancingPrompt(false);
  }

  async function copyToClipboard(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const fallback = document.createElement("textarea");
    fallback.value = text;
    fallback.style.position = "fixed";
    fallback.style.opacity = "0";
    document.body.appendChild(fallback);
    fallback.focus();
    fallback.select();
    document.execCommand("copy");
    document.body.removeChild(fallback);
  }

  function showCopyToast(message: string) {
    setCopyToast(message);
    window.setTimeout(() => setCopyToast(null), 1300);
  }

  async function onCopyEmbed(agentId: string, text: string) {
    setToast(null);

    try {
      await copyToClipboard(text);
      setCopiedEmbedId(agentId);
      showCopyToast("Embed snippet copied");
      window.setTimeout(() => setCopiedEmbedId((prev) => (prev === agentId ? null : prev)), 1200);
    } catch {
      showToast("error", "Failed to copy snippet. Copy it manually from the text box.");
    }
  }

  async function onCopyApiKey() {
    if (!generatedApiKey) return;

    setToast(null);

    try {
      await copyToClipboard(generatedApiKey);
      setCopiedApiKey(true);
      showCopyToast("API key copied");
      window.setTimeout(() => setCopiedApiKey(false), 1200);
    } catch {
      showToast("error", "Failed to copy API key.");
    }
  }

  async function onEnhanceCreatePrompt() {
    const name = createForm.name.trim();
    const systemPrompt = createForm.systemPrompt.trim();

    if (!name || !systemPrompt) {
      showToast("error", "Agent name and system prompt are required before enhancement.");
      return;
    }

    setToast(null);
    setCreateEnhancingPrompt(true);

    try {
      const data = await chatApi.enhancePrompt(name, systemPrompt);
      setCreatePromptUndo(createForm.systemPrompt);
      setCreateForm((prev) => ({ ...prev, systemPrompt: data.prompt }));
      setCreateEnhancedModel(data.model);
      showToast("success", `System prompt enhanced with ${data.model}`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to enhance system prompt");
    } finally {
      setCreateEnhancingPrompt(false);
    }
  }

  function onUndoCreatePrompt() {
    if (!createPromptUndo) {
      return;
    }

    setCreateForm((prev) => ({ ...prev, systemPrompt: createPromptUndo }));
    setCreatePromptUndo(null);
    showToast("success", "Reverted to previous prompt");
  }

  async function onEnhanceEditPrompt() {
    const name = editForm.name.trim();
    const systemPrompt = editForm.systemPrompt.trim();

    if (!name || !systemPrompt) {
      showToast("error", "Agent name and system prompt are required before enhancement.");
      return;
    }

    setToast(null);
    setEditEnhancingPrompt(true);

    try {
      const data = await chatApi.enhancePrompt(name, systemPrompt);
      setEditPromptUndo(editForm.systemPrompt);
      setEditForm((prev) => ({ ...prev, systemPrompt: data.prompt }));
      setEditEnhancedModel(data.model);
      showToast("success", `System prompt enhanced with ${data.model}`);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to enhance system prompt");
    } finally {
      setEditEnhancingPrompt(false);
    }
  }

  function onUndoEditPrompt() {
    if (!editPromptUndo) {
      return;
    }

    setEditForm((prev) => ({ ...prev, systemPrompt: editPromptUndo }));
    setEditPromptUndo(null);
    showToast("success", "Reverted to previous prompt");
  }

  async function onCreateAgent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setToast(null);
    setCreating(true);

    try {
      await agentApi.create({
        name: createForm.name,
        systemPrompt: createForm.systemPrompt,
        temperature: createForm.temperature,
        model: createForm.model,
        webhookUrl: createForm.webhookUrl.trim() || undefined,
      });

      showToast("success", "Agent created");
      closeCreateModal();
      await loadData();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to create agent");
    } finally {
      setCreating(false);
    }
  }

  async function onUpdateAgent(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!editingAgentId) {
      showToast("error", "No agent selected for editing");
      return;
    }

    setToast(null);
    setUpdating(true);

    try {
      await agentApi.update(editingAgentId, {
        name: editForm.name,
        systemPrompt: editForm.systemPrompt,
        temperature: editForm.temperature,
        model: editForm.model,
        webhookUrl: editForm.webhookUrl.trim() || undefined,
      });

      showToast("success", "Agent updated");
      closeEditModal();
      await loadData();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to update agent");
    } finally {
      setUpdating(false);
    }
  }

  async function onDeleteAgent(id: string) {
    if (!window.confirm("Delete this agent? This will also remove chat history.")) {
      return;
    }

    setDeletingId(id);
    setToast(null);

    try {
      await agentApi.delete(id);
      showToast("success", "Agent deleted");
      await loadData();
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to delete agent");
    } finally {
      setDeletingId(null);
    }
  }

  async function onGenerateApiKey() {
    setApiKeyLoading(true);
    setToast(null);

    try {
      const data = await agentApi.generateApiKey();
      setGeneratedApiKey(data.key);
      showToast("success", "API key generated. Copy it now, it will not be shown again.");
      const status = await agentApi.getApiKeyStatus();
      setApiKeyStatus(status);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to generate API key");
    } finally {
      setApiKeyLoading(false);
    }
  }

  const hasAgents = useMemo(() => agents.length > 0, [agents.length]);

  if (!ready) {
    return null;
  }

  return (
    <>
      <main className="mx-auto max-w-275 px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-col gap-3 sm:mb-8 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold">My Agents</h1>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap sm:justify-end">
            <Link
              href="/dashboard/api-guide"
              className="border-border text-text-secondary hover:text-text-primary rounded-sm border px-4 py-2.5 text-sm"
            >
              API Key Guide
            </Link>
            <button
              onClick={openCreateModal}
              className="bg-accent hover:bg-accent-hover inline-flex items-center gap-2 rounded-sm px-5 py-2.5 text-sm font-medium text-white transition-all duration-150 hover:-translate-y-px"
              id="create-agent-btn"
            >
              + Create Agent
            </button>
          </div>
        </div>

        <section className="api-guide-fade-up bg-bg-card border-border mb-6 rounded-xl border p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">API Key</h2>
            <button
              onClick={onGenerateApiKey}
              disabled={apiKeyLoading}
              className="bg-accent hover:bg-accent-hover rounded-sm px-3 py-2 text-xs font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
            >
              {apiKeyLoading
                ? "Generating..."
                : apiKeyStatus.hasKey
                  ? "Rotate Key"
                  : "Generate Key"}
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
                onClick={onCopyApiKey}
                className="text-accent hover:text-accent-hover text-xs font-medium"
              >
                {copiedApiKey ? "Copied" : "Copy key"}
              </button>
            </div>
          ) : null}
        </section>

        {loading ? (
          <div className="bg-bg-card border-border rounded-xl border p-12 text-center">
            <p className="text-text-muted text-base">Loading agents...</p>
          </div>
        ) : hasAgents ? (
          <div className="grid gap-4 md:grid-cols-2">
            {agents.map((agent) => (
              <article
                key={agent.id}
                className="api-guide-fade-up bg-bg-card border-border rounded-xl border p-5"
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold">{agent.name}</h2>
                    <p className="text-text-secondary mt-1 text-xs">{agent.model}</p>
                  </div>
                  <span className="bg-accent-light text-accent rounded-full px-2.5 py-1 text-xs font-medium">
                    {conversationCounts[agent.id] ?? 0}{" "}
                    {(conversationCounts[agent.id] ?? 0) === 1 ? "chat" : "chats"}
                  </span>
                </div>

                <p className="text-text-secondary mb-4 line-clamp-2 text-sm">
                  {agent.systemPrompt}
                </p>

                <div className="flex flex-wrap items-center gap-2">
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
                    onClick={() => openEditModal(agent)}
                    className="border-border text-text-secondary hover:text-text-primary rounded-sm border px-3 py-2 text-sm"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() =>
                      setEmbedOpenId((current) => (current === agent.id ? null : agent.id))
                    }
                    className="border-border text-text-secondary hover:text-text-primary rounded-sm border px-3 py-2 text-sm"
                  >
                    {embedOpenId === agent.id ? "Hide Embed" : "Embed"}
                  </button>
                  <button
                    onClick={() => onDeleteAgent(agent.id)}
                    disabled={deletingId === agent.id}
                    className="rounded-sm border border-red-500/30 px-3 py-2 text-sm text-red-300 disabled:cursor-not-allowed disabled:opacity-60 sm:ml-auto"
                  >
                    {deletingId === agent.id ? "Deleting..." : "Delete"}
                  </button>
                </div>

                {embedOpenId === agent.id ? (
                  <div className="border-border mt-4 rounded-sm border p-3">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="text-text-secondary text-xs">
                        Fixed bottom-right Ask button embed
                      </p>
                      <button
                        onClick={() =>
                          onCopyEmbed(agent.id, getLauncherSnippet(embedBaseUrl, agent.id))
                        }
                        className="text-accent hover:text-accent-hover text-xs font-medium"
                      >
                        {copiedEmbedId === agent.id ? "Copied" : "Copy"}
                      </button>
                    </div>
                    <textarea
                      readOnly
                      value={getLauncherSnippet(embedBaseUrl, agent.id)}
                      className="embed-code-scrollbar bg-bg border-border text-text-primary h-56 w-full rounded-sm border p-2 font-mono text-[11px] leading-5 sm:h-62"
                    />
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        ) : (
          <div className="api-guide-fade-up bg-bg-card border-border rounded-xl border p-12 text-center transition-colors duration-150 hover:border-[#3a3a3a]">
            <p className="text-text-muted text-base">No agents yet.</p>
            <p className="text-text-muted mt-2 text-xs">
              Create your first agent to launch an embeddable chat widget.
            </p>
          </div>
        )}
      </main>

      {createModalOpen ? (
        <div className="api-guide-fade-up fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <section className="bg-bg-card border-border max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-xl border p-4 shadow-2xl sm:max-h-[90vh] sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Create Agent</h2>
              <button
                onClick={closeCreateModal}
                className="text-text-secondary hover:text-text-primary text-sm"
              >
                Close
              </button>
            </div>

            <form onSubmit={onCreateAgent} className="grid gap-4 md:grid-cols-2">
              <AgentFormFields
                form={createForm}
                setForm={setCreateForm}
                onEnhancePrompt={onEnhanceCreatePrompt}
                onUndoPrompt={onUndoCreatePrompt}
                enhancingPrompt={createEnhancingPrompt}
                canUndoPrompt={Boolean(createPromptUndo)}
                disableActions={creating}
                enhancedWithModel={createEnhancedModel}
              />

              <div className="flex flex-wrap items-center justify-end gap-3 md:col-span-2">
                <button
                  type="button"
                  onClick={closeCreateModal}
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
        </div>
      ) : null}

      {editModalOpen ? (
        <div className="api-guide-fade-up fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-3 sm:p-4">
          <section className="bg-bg-card border-border max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-xl border p-4 shadow-2xl sm:max-h-[90vh] sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Edit Agent</h2>
              <button
                onClick={closeEditModal}
                className="text-text-secondary hover:text-text-primary text-sm"
              >
                Close
              </button>
            </div>

            <form onSubmit={onUpdateAgent} className="grid gap-4 md:grid-cols-2">
              <AgentFormFields
                form={editForm}
                setForm={setEditForm}
                onEnhancePrompt={onEnhanceEditPrompt}
                onUndoPrompt={onUndoEditPrompt}
                enhancingPrompt={editEnhancingPrompt}
                canUndoPrompt={Boolean(editPromptUndo)}
                disableActions={updating}
                enhancedWithModel={editEnhancedModel}
              />

              <div className="flex flex-wrap items-center justify-end gap-3 md:col-span-2">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="border-border text-text-secondary hover:text-text-primary rounded-sm border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="bg-accent hover:bg-accent-hover rounded-sm px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {updating ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {copyToast ? (
        <div className="api-guide-toast fixed right-5 bottom-5 z-70 rounded-md border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">
          {copyToast}
        </div>
      ) : null}

      {toast ? (
        <div
          className={`api-guide-toast fixed right-5 bottom-16 z-70 rounded-md border px-3 py-2 text-xs ${
            toast.kind === "success"
              ? "border-emerald-300/20 bg-emerald-400/10 text-emerald-200"
              : "border-red-300/20 bg-red-400/10 text-red-200"
          }`}
        >
          {toast.message}
        </div>
      ) : null}
    </>
  );
}
