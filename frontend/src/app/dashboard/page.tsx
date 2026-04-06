"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_MODEL, FREE_MODELS, MODEL_GROUPS } from "@/constants/models";
import { Agent, agentApi, chatApi } from "@/lib/api";
import { clearToken, isAuthenticated } from "@/lib/auth";
import { useAppTheme } from "@/components/ThemeToggle";
import ReactMarkdown from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { prism, vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";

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

// ─── Icon components ────────────────────────────────────────────────────────

function IconSparkle({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3l1.88 5.76a2 2 0 001.27 1.27L21 12l-5.85 1.97a2 2 0 00-1.27 1.27L12 21l-1.88-5.76a2 2 0 00-1.27-1.27L3 12l5.85-1.97a2 2 0 001.27-1.27z" />
    </svg>
  );
}

function IconBot({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 8V4H8" />
      <rect width="16" height="12" x="4" y="8" rx="2" />
      <path d="M2 14h2M20 14h2M9 16v.5M15 16v.5M9 12h6" />
    </svg>
  );
}

function IconKey({ size = 16 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="M21 2l-9.6 9.6M15.5 7.5l3 3" />
    </svg>
  );
}

function IconChevronRight({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M9 18l6-6-6-6" />
    </svg>
  );
}

function IconX({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}

function IconCopy({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

function IconCheck({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

function IconTrash({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}

function IconExternalLink({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
      <polyline points="15 3 21 3 21 9" />
      <line x1="10" y1="14" x2="21" y2="3" />
    </svg>
  );
}

function IconCode({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  );
}

function IconEdit({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
      <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
    </svg>
  );
}

function IconMessages({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
    </svg>
  );
}

// ─── Form Fields ─────────────────────────────────────────────────────────────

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
        <span className="modal-field-label">Agent name</span>
        <input
          value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          className="modal-input"
          placeholder="Support Assistant"
          required
        />
      </label>

      <label className="block">
        <span className="modal-field-label">Model</span>
        <select
          value={form.model}
          onChange={(e) => setForm((p) => ({ ...p, model: e.target.value }))}
          className="modal-input"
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
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="modal-field-label">System prompt</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void onEnhancePrompt()}
              disabled={enhancingPrompt || disableActions}
              className="enhance-btn"
            >
              {enhancingPrompt ? (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                  Enhancing…
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  <IconSparkle size={13} />
                  Enhance
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onUndoPrompt}
              disabled={!canUndoPrompt || enhancingPrompt || disableActions}
              className="undo-btn"
            >
              Undo
            </button>
          </div>
        </div>
        <textarea
          value={form.systemPrompt}
          onChange={(e) => setForm((p) => ({ ...p, systemPrompt: e.target.value }))}
          className="modal-input min-h-36 resize-y"
          required
        />
        {enhancedWithModel ? (
          <p className="text-accent dark:text-accent mt-1.5 flex items-center gap-1 text-xs dark:text-purple-400/70">
            <IconSparkle size={11} /> Enhanced with {enhancedWithModel}
          </p>
        ) : null}
      </label>

      <label className="block">
        <div className="mb-2 flex items-center justify-between">
          <span className="modal-field-label">Temperature</span>
          <span className="text-accent text-xs font-semibold dark:text-purple-400">
            {form.temperature.toFixed(2)}
          </span>
        </div>
        <div className="relative">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={form.temperature}
            onChange={(e) => setForm((p) => ({ ...p, temperature: Number(e.target.value) }))}
            className="temp-slider w-full"
          />
          <div className="text-text-muted mt-1 flex justify-between text-[10px]">
            <span>Precise</span>
            <span>Creative</span>
          </div>
        </div>
      </label>

      <label className="block">
        <span className="modal-field-label">
          Webhook URL <span className="text-text-muted font-normal">(optional)</span>
        </span>
        <input
          value={form.webhookUrl}
          onChange={(e) => setForm((p) => ({ ...p, webhookUrl: e.target.value }))}
          className="modal-input"
          placeholder="https://example.com/hook"
        />
      </label>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const router = useRouter();
  const theme = useAppTheme();
  const syntaxTheme = theme === "dark" ? vscDarkPlus : prism;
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
    if (!createPromptUndo) return;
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
    if (!editPromptUndo) return;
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
    if (!window.confirm("Delete this agent? This will also remove chat history.")) return;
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

  if (!ready) return null;

  return (
    <>
      {/* ── Ambient mesh background ── */}
      <div className="dash-mesh-bg" aria-hidden />

      <main className="relative mx-auto max-w-[1180px] px-4 py-8 sm:px-6 sm:py-12">
        {/* ── Header row ── */}
        <div className="dash-fade-in mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-accent dark:text-accent mb-1 text-[11px] font-semibold tracking-widest uppercase dark:text-purple-400/60">
              Dashboard
            </p>
            <h1 className="text-text-primary text-3xl font-bold tracking-tight sm:text-4xl">
              My Agents
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <Link href="/dashboard/api-guide" className="dash-ghost-btn">
              API Guide
              <IconChevronRight size={13} />
            </Link>
            <button onClick={openCreateModal} className="dash-primary-btn" id="create-agent-btn">
              <span className="text-lg leading-none">+</span>
              New Agent
            </button>
          </div>
        </div>

        {/* ── API Key panel ── */}
        <section className="dash-card dash-fade-in mb-8" style={{ animationDelay: "60ms" }}>
          <div className="dash-card-glow" />
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="bg-accent-light text-accent ring-accent/20 flex h-9 w-9 items-center justify-center rounded-lg ring-1 dark:text-purple-400">
                <IconKey size={16} />
              </div>
              <div>
                <h2 className="text-text-primary text-sm font-semibold">API Key</h2>
                <p className="text-text-muted mt-0.5 text-xs">
                  {apiKeyStatus.hasKey
                    ? "A key exists — rotating replaces the old one."
                    : "No key generated yet."}
                </p>
              </div>
            </div>

            <button
              onClick={onGenerateApiKey}
              disabled={apiKeyLoading}
              className="dash-ghost-btn shrink-0 text-xs disabled:opacity-50"
            >
              {apiKeyLoading ? (
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current/20 border-t-current" />
                  Generating…
                </span>
              ) : apiKeyStatus.hasKey ? (
                "Rotate Key"
              ) : (
                "Generate Key"
              )}
            </button>
          </div>

          {generatedApiKey ? (
            <div className="relative z-10 mt-4 flex items-center gap-2">
              <div className="flex-1 overflow-hidden rounded-lg bg-black/5 px-3 py-2.5 ring-1 ring-black/5 dark:bg-black/40 dark:ring-white/10">
                <p className="text-success truncate font-mono text-xs dark:text-emerald-300">
                  {generatedApiKey}
                </p>
              </div>
              <button onClick={onCopyApiKey} className="dash-icon-btn shrink-0" title="Copy key">
                {copiedApiKey ? <IconCheck size={15} /> : <IconCopy size={15} />}
              </button>
            </div>
          ) : null}
        </section>

        {/* ── Agent grid ── */}
        {loading ? (
          <div className="dash-card flex flex-col items-center justify-center gap-3 py-20 text-center">
            <div className="border-accent/30 border-t-accent h-8 w-8 animate-spin rounded-full border-2" />
            <p className="text-text-muted text-sm">Loading agents…</p>
          </div>
        ) : hasAgents ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {agents.map((agent, i) => {
              const count = conversationCounts[agent.id] ?? 0;
              return (
                <article
                  key={agent.id}
                  className="dash-agent-card dash-fade-in"
                  style={{ animationDelay: `${120 + i * 50}ms` }}
                >
                  {/* Inner glow layer */}
                  <div className="dash-card-glow" />

                  <div className="relative z-10 flex h-full flex-col">
                    {/* Card header */}
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <div className="agent-avatar shrink-0">
                          <IconBot size={15} />
                        </div>
                        <div className="min-w-0">
                          <h2 className="text-text-primary truncate text-[15px] leading-tight font-semibold">
                            {agent.name}
                          </h2>
                          <p className="text-text-muted mt-0.5 truncate text-[11px]">
                            {agent.model}
                          </p>
                        </div>
                      </div>
                      <div className="chat-count-badge shrink-0">
                        <IconMessages size={11} />
                        {count}
                      </div>
                    </div>

                    {/* System prompt preview */}
                    <div className="text-text-secondary mb-4 line-clamp-2 text-xs leading-relaxed [&_em]:italic [&_h1]:inline [&_h2]:inline [&_h3]:inline [&_li]:inline [&_ol]:inline [&_p]:inline [&_strong]:font-semibold [&_ul]:inline">
                      <ReactMarkdown>{agent.systemPrompt}</ReactMarkdown>
                    </div>

                    {/* Action row */}
                    <div className="mt-auto flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/agent/${agent.id}`}
                        className="dash-primary-btn px-3 py-1.5 text-xs"
                      >
                        Open
                      </Link>
                      <Link
                        href={`/chat/${agent.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="dash-ghost-btn px-3 py-1.5 text-xs"
                        title="Widget"
                      >
                        <IconExternalLink size={12} />
                        Chat
                      </Link>
                      <button
                        onClick={() => openEditModal(agent)}
                        className="dash-ghost-btn px-3 py-1.5 text-xs"
                        title="Edit"
                      >
                        <IconEdit size={12} />
                        Edit
                      </button>
                      <button
                        onClick={() => setEmbedOpenId((c) => (c === agent.id ? null : agent.id))}
                        className="dash-ghost-btn px-3 py-1.5 text-xs"
                        title="Embed"
                      >
                        <IconCode size={12} />
                        {embedOpenId === agent.id ? "Hide" : "Embed"}
                      </button>
                      <button
                        onClick={() => onDeleteAgent(agent.id)}
                        disabled={deletingId === agent.id}
                        className="dash-delete-btn ml-auto px-3 py-1.5 text-xs disabled:opacity-40"
                        title="Delete"
                      >
                        {deletingId === agent.id ? (
                          <span className="border-error/30 border-t-error inline-block h-3 w-3 animate-spin rounded-full border-2" />
                        ) : (
                          <IconTrash size={12} />
                        )}
                        {deletingId === agent.id ? "Deleting…" : "Delete"}
                      </button>
                    </div>

                    {/* Embed panel */}
                    {embedOpenId === agent.id ? (
                      <div className="mt-4 overflow-hidden rounded-lg bg-black/5 ring-1 ring-black/5 dark:bg-black/40 dark:ring-white/10">
                        <div className="flex items-center justify-between px-3 py-2">
                          <span className="text-text-muted text-[11px]">Chat widget snippet</span>
                          <button
                            onClick={() =>
                              onCopyEmbed(agent.id, getLauncherSnippet(embedBaseUrl, agent.id))
                            }
                            className="text-accent hover:text-accent-hover flex items-center gap-1 text-[11px] transition-colors dark:text-purple-300 dark:text-purple-400"
                          >
                            {copiedEmbedId === agent.id ? (
                              <IconCheck size={11} />
                            ) : (
                              <IconCopy size={11} />
                            )}
                            {copiedEmbedId === agent.id ? "Copied" : "Copy"}
                          </button>
                        </div>
                        <div className="embed-code-scrollbar max-h-36 overflow-y-auto px-3 pb-3 text-[10px]">
                          <SyntaxHighlighter
                            language="html"
                            style={syntaxTheme}
                            customStyle={{ margin: 0, padding: 0, background: "transparent" }}
                            codeTagProps={{ style: { fontFamily: "inherit" } }}
                          >
                            {getLauncherSnippet(embedBaseUrl, agent.id)}
                          </SyntaxHighlighter>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </article>
              );
            })}

            {/* New agent card (CTA at end of grid) */}
            <button
              onClick={openCreateModal}
              className="dash-new-agent-card dash-fade-in"
              style={{ animationDelay: `${120 + agents.length * 50}ms` }}
            >
              <span className="new-agent-plus">+</span>
              <span className="text-text-muted group-hover:text-text-primary text-sm font-medium transition-colors">
                New Agent
              </span>
            </button>
          </div>
        ) : (
          <div
            className="dash-card dash-fade-in flex flex-col items-center justify-center gap-4 py-24 text-center"
            style={{ animationDelay: "120ms" }}
          >
            <div className="dash-card-glow" />
            <div className="bg-accent-light text-accent ring-accent/20 relative z-10 flex h-16 w-16 items-center justify-center rounded-2xl ring-1 dark:text-purple-400">
              <IconBot size={28} />
            </div>
            <div className="relative z-10">
              <p className="text-text-primary text-base font-semibold">No agents yet</p>
              <p className="text-text-muted mt-1 text-sm">
                Create your first agent to launch an embeddable AI chat widget.
              </p>
            </div>
            <button onClick={openCreateModal} className="dash-primary-btn relative z-10 mt-2">
              <span className="text-lg leading-none">+</span>
              Create your first agent
            </button>
          </div>
        )}
      </main>

      {/* ── Create Modal ── */}
      {createModalOpen ? (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && closeCreateModal()}
        >
          <section className="modal-panel">
            <div className="modal-header">
              <div>
                <p className="text-accent dark:text-accent text-[10px] font-semibold tracking-widest uppercase dark:text-purple-400/60">
                  New
                </p>
                <h2 className="text-text-primary text-lg font-bold">Create Agent</h2>
              </div>
              <button onClick={closeCreateModal} className="modal-close-btn">
                <IconX size={18} />
              </button>
            </div>

            <form onSubmit={onCreateAgent} className="modal-body grid gap-5 md:grid-cols-2">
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
              <div className="flex items-center justify-end gap-3 md:col-span-2">
                <button type="button" onClick={closeCreateModal} className="dash-ghost-btn">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="dash-primary-btn disabled:opacity-50"
                >
                  {creating ? (
                    <span className="flex items-center gap-2">
                      <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                      Creating…
                    </span>
                  ) : (
                    "Create Agent"
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {/* ── Edit Modal ── */}
      {editModalOpen ? (
        <div
          className="modal-backdrop"
          onClick={(e) => e.target === e.currentTarget && closeEditModal()}
        >
          <section className="modal-panel">
            <div className="modal-header">
              <div>
                <p className="text-accent dark:text-accent text-[10px] font-semibold tracking-widest uppercase dark:text-purple-400/60">
                  Configure
                </p>
                <h2 className="text-text-primary text-lg font-bold">Edit Agent</h2>
              </div>
              <button onClick={closeEditModal} className="modal-close-btn">
                <IconX size={18} />
              </button>
            </div>

            <form onSubmit={onUpdateAgent} className="modal-body grid gap-5 md:grid-cols-2">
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
              <div className="flex items-center justify-end gap-3 md:col-span-2">
                <button type="button" onClick={closeEditModal} className="dash-ghost-btn">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updating}
                  className="dash-primary-btn disabled:opacity-50"
                >
                  {updating ? (
                    <span className="flex items-center gap-2">
                      <span className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                      Saving…
                    </span>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}

      {/* ── Toast ── */}
      {toast ? (
        <div
          className={`dash-toast ${toast.kind === "success" ? "dash-toast-success" : "dash-toast-error"}`}
          role="status"
          aria-live="polite"
        >
          {toast.kind === "success" ? <IconCheck size={14} /> : null}
          {toast.message}
        </div>
      ) : null}

      {/* ── Copy toast ── */}
      {copyToast ? (
        <div className="dash-copy-toast" role="status" aria-live="polite">
          <IconCheck size={12} />
          {copyToast}
        </div>
      ) : null}
    </>
  );
}
