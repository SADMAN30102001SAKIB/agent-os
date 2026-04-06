"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { prism, vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";
import { useAppTheme } from "@/components/ThemeToggle";
import remarkGfm from "remark-gfm";
import { Agent, Conversation, Message, agentApi, chatApi } from "@/lib/api";
import { clearToken, isAuthenticated } from "@/lib/auth";

type Analytics = {
  totalConversations: number;
  totalMessages: number;
  lastActivity: string | null;
};

type ParsedAssistantSections = {
  hasReasoningFormat: boolean;
  reasoning: string | null;
  finalAnswer: string;
};

function parseAssistantSections(content: string): ParsedAssistantSections {
  const normalized = content.replace(/\r\n/g, "\n").trim();

  if (!normalized) {
    return {
      hasReasoningFormat: false,
      reasoning: null,
      finalAnswer: "",
    };
  }

  const skipDelimiters = (text: string, from: number): number => {
    let index = from;
    while (index < text.length && /[\s:-]/.test(text[index])) {
      index += 1;
    }
    return index;
  };

  const reasoningHeadingPattern = /(?:^|\n)\s*#{0,6}\s*reasoning summary\b/i;
  const reasoningMatch = reasoningHeadingPattern.exec(normalized);

  if (!reasoningMatch) {
    return {
      hasReasoningFormat: false,
      reasoning: null,
      finalAnswer: normalized,
    };
  }

  const reasoningStart = skipDelimiters(
    normalized,
    reasoningMatch.index + reasoningMatch[0].length,
  );
  const afterReasoning = normalized.slice(reasoningStart);

  const finalHeadingPattern = /(?:^|\n)\s*#{0,6}\s*final answer\b/i;
  const finalMatch = finalHeadingPattern.exec(afterReasoning);

  if (finalMatch) {
    const reasoning = afterReasoning.slice(0, finalMatch.index).trim() || null;
    const finalStart = skipDelimiters(
      normalized,
      reasoningStart + finalMatch.index + finalMatch[0].length,
    );

    return {
      hasReasoningFormat: true,
      reasoning,
      finalAnswer: normalized.slice(finalStart).trim(),
    };
  }

  const looseFinalIndex = afterReasoning.toLowerCase().indexOf("final answer");
  if (looseFinalIndex !== -1) {
    const reasoning = afterReasoning.slice(0, looseFinalIndex).trim() || null;
    const finalStart = skipDelimiters(
      normalized,
      reasoningStart + looseFinalIndex + "final answer".length,
    );

    return {
      hasReasoningFormat: true,
      reasoning,
      finalAnswer: normalized.slice(finalStart).trim(),
    };
  }

  return {
    hasReasoningFormat: true,
    reasoning: afterReasoning.trim() || null,
    finalAnswer: "",
  };
}

const markdownComponents: Components = {
  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 list-disc pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal pl-5 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="mb-1 last:mb-0">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="text-text-secondary mb-2 border-l-2 border-black/20 pl-3 italic last:mb-0 dark:border-white/25">
      {children}
    </blockquote>
  ),
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto rounded-md border border-black/10 last:mb-0 dark:border-white/10">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-black/5 dark:bg-white/10">{children}</thead>,
  tbody: ({ children }) => <tbody>{children}</tbody>,
  tr: ({ children }) => <tr className="border-border border-t first:border-t-0">{children}</tr>,
  th: ({ children }) => (
    <th className="text-text-primary px-2.5 py-2 text-left font-semibold">{children}</th>
  ),
  td: ({ children }) => <td className="px-2.5 py-2 align-top">{children}</td>,
  a: ({ href, children }) => (
    <a
      href={typeof href === "string" ? href : undefined}
      target="_blank"
      rel="noreferrer"
      className="underline decoration-dotted underline-offset-2"
    >
      {children}
    </a>
  ),
  code: CodeRenderer,
};

function CodeRenderer({ className, children }: { className?: string; children?: React.ReactNode }) {
  const themeToggle = useAppTheme();
  const syntaxTheme = themeToggle === "dark" ? vscDarkPlus : prism;
  const content = String(children ?? "").replace(/\n$/, "");
  const languageMatch = /language-([\w-]+)/.exec(className || "");
  const language = languageMatch?.[1];
  const isBlock = Boolean(language) || content.includes("\n");

  if (!isBlock) {
    return (
      <code className="rounded bg-black/10 px-1 py-0.5 font-mono text-[0.85em] dark:bg-black/25">
        {content}
      </code>
    );
  }

  if (language) {
    return (
      <SyntaxHighlighter
        language={language}
        style={syntaxTheme}
        PreTag="div"
        customStyle={{
          marginTop: "0.5rem",
          marginBottom: "0.5rem",
          borderRadius: "0.5rem",
          border: "1px solid rgba(255, 255, 255, 0.12)",
          fontSize: "0.75rem",
          lineHeight: 1.5,
          padding: "0.875rem",
        }}
      >
        {content}
      </SyntaxHighlighter>
    );
  }

  return (
    <pre className="mt-2 overflow-x-auto rounded-md border border-black/10 bg-black/5 p-3 text-xs dark:border-white/10 dark:bg-black/20">
      <code className={className}>{content}</code>
    </pre>
  );
}

function formatConversationTime(value: string | null | undefined): string {
  if (!value) {
    return "Unknown";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Unknown";
  }

  return date.toLocaleString();
}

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
  const [threadError, setThreadError] = useState<string | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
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

  const closeThreadModal = useCallback(() => {
    setActiveConversation(null);
    setThreadError(null);
  }, []);

  const onDeleteConversation = useCallback(
    async (e: React.MouseEvent, conversation: Conversation) => {
      e.stopPropagation();
      if (!window.confirm("Are you sure you want to delete this conversation?")) return;
      try {
        await chatApi.deleteConversation(conversation.id);
        setConversations((prev) => prev.filter((c) => c.id !== conversation.id));
        if (selectedConversationId === conversation.id) {
          closeThreadModal();
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to delete conversation";
        if (message.toLowerCase().includes("unauthorized")) {
          redirectToLogin();
          return;
        }
        alert(message);
      }
    },
    [redirectToLogin, selectedConversationId, closeThreadModal],
  );

  const onOpenConversation = useCallback(
    async (conversation: Conversation) => {
      setSelectedConversationId(conversation.id);
      setActiveConversation(conversation);
      setThreadError(null);
      setMessages([]);
      setMessagesLoading(true);

      try {
        const data = await chatApi.getMessages(conversation.id);
        setMessages(data);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to load messages";
        if (message.toLowerCase().includes("unauthorized")) {
          redirectToLogin();
          return;
        }
        setThreadError(message);
        setMessages([]);
      } finally {
        setMessagesLoading(false);
      }
    },
    [redirectToLogin],
  );

  useEffect(() => {
    if (!activeConversation) {
      return;
    }

    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;

    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeThreadModal();
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [activeConversation, closeThreadModal]);

  const activeConversationStartedAt = useMemo(() => {
    if (!activeConversation) {
      return "";
    }

    return formatConversationTime(activeConversation.startedAt);
  }, [activeConversation]);

  const formattedLastActivity = useMemo(() => {
    if (!analytics?.lastActivity) return "No activity yet";
    return formatConversationTime(analytics.lastActivity);
  }, [analytics?.lastActivity]);

  const threadCountLabel = useMemo(() => {
    if (loading) {
      return "Loading";
    }

    return `${conversations.length} thread${conversations.length === 1 ? "" : "s"}`;
  }, [conversations.length, loading]);

  const analyticsCards = [
    {
      title: "Total Conversations",
      value: analytics?.totalConversations ?? 0,
      accentClass: "from-transparent via-sky-300/35 to-transparent",
    },
    {
      title: "Total Messages",
      value: analytics?.totalMessages ?? 0,
      accentClass: "from-transparent via-emerald-300/30 to-transparent",
    },
    {
      title: "Last Activity",
      value: formattedLastActivity,
      accentClass: "from-transparent via-violet-300/30 to-transparent",
    },
  ] as const;
  if (!ready) {
    return null;
  }

  return (
    <>
      <div className="dash-mesh-bg" aria-hidden />
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <section className="dash-card relative mb-6 p-5 sm:p-6">
          <div className="pointer-events-none absolute -top-12 -right-14 h-44 w-44 rounded-full bg-white/6 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-20 h-52 w-52 rounded-full bg-sky-400/7 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-white/25 to-transparent" />
          <div className="relative">
            <p className="text-text-muted text-xs font-medium tracking-wider uppercase">
              Agent Workspace
            </p>
            <h1 className="mt-2 text-xl font-semibold sm:text-3xl">
              {agent?.name ?? "Agent Detail"}
            </h1>
            <p className="text-text-secondary mt-2 text-xs break-all sm:text-sm">ID: {agentId}</p>
          </div>
        </section>

        {error ? (
          <div className="mb-6 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        ) : null}

        <section className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {analyticsCards.map((card) => (
            <article key={card.title} className="dash-card relative p-5">
              <div className={`absolute inset-x-0 top-0 h-px bg-linear-to-r ${card.accentClass}`} />
              <p className="text-text-muted relative text-xs tracking-wide uppercase">
                {card.title}
              </p>
              {loading ? (
                <div className="bg-border/60 relative mt-2 h-8 w-24 animate-pulse rounded" />
              ) : (
                <p className="relative mt-2 text-lg font-semibold sm:text-xl">{card.value}</p>
              )}
            </article>
          ))}
        </section>

        <section className="dash-card p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold sm:text-xl">Chat Threads</h2>
              <p className="text-text-secondary mt-1 text-xs sm:text-sm">
                Open any thread in a focused modal chat view.
              </p>
            </div>
            <span className="text-text-secondary rounded-full border border-black/10 px-3 py-1 text-xs dark:border-white/10">
              {threadCountLabel}
            </span>
          </div>

          {loading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="bg-border/40 h-30 animate-pulse rounded-lg" />
              <div className="bg-border/40 h-30 animate-pulse rounded-lg" />
              <div className="bg-border/40 h-30 animate-pulse rounded-lg" />
              <div className="bg-border/40 h-30 animate-pulse rounded-lg" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="text-text-muted rounded-lg border border-dashed border-black/15 px-4 py-6 text-center text-sm dark:border-white/15">
              No conversations yet.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {conversations.map((conversation) => {
                const isSelected = selectedConversationId === conversation.id;

                return (
                  <li key={conversation.id}>
                    <div
                      onClick={() => void onOpenConversation(conversation)}
                      role="button"
                      tabIndex={0}
                      className={`group h-full w-full cursor-pointer rounded-xl border p-4 text-left transition-all ${
                        isSelected
                          ? "border-accent/50 bg-accent-light/30"
                          : "hover:border-accent/35 border-black/5 bg-black/5 dark:border-black/10 dark:border-white/10 dark:bg-black/10 dark:hover:bg-white/5"
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-text-muted text-[11px] font-semibold tracking-wider uppercase">
                          Thread
                        </span>
                        <span className="text-text-muted text-xs">
                          {formatConversationTime(conversation.startedAt)}
                        </span>
                      </div>

                      <p className="text-text-primary line-clamp-2 min-h-10 text-sm leading-relaxed">
                        {conversation.firstMessage ?? "No user message in this conversation."}
                      </p>

                      <div className="mt-4 flex items-center justify-between text-xs">
                        <span className="text-text-secondary">
                          {conversation.messageCount} messages
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            onClick={(e) => void onDeleteConversation(e, conversation)}
                            className="dash-delete-btn opacity-0 transition-opacity group-hover:opacity-100"
                          >
                            Delete
                          </button>
                          <span className="dash-ghost-btn px-3 py-1 text-[11px]">Open thread</span>
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>

      {activeConversation ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-5">
          <button
            type="button"
            aria-label="Close thread modal"
            onClick={closeThreadModal}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <section className="dash-card relative z-10 flex h-[85vh] w-full flex-col overflow-hidden !rounded-b-none shadow-2xl sm:max-w-5xl sm:!rounded-b-2xl">
            <header className="border-border bg-bg/70 flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <p className="text-text-muted text-[11px] tracking-wider uppercase">Conversation</p>
                <h3 className="truncate text-sm font-semibold sm:text-base">
                  {activeConversation.messageCount} messages
                </h3>
                <p className="text-text-secondary mt-0.5 text-xs">
                  Started: {activeConversationStartedAt}
                </p>
              </div>

              <button type="button" onClick={closeThreadModal} className="dash-ghost-btn">
                Close
              </button>
            </header>

            <div className="chat-scrollbar min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {messagesLoading ? (
                <div className="mx-auto flex max-w-4xl flex-col gap-3">
                  <div className="bg-border/40 h-22 animate-pulse rounded-xl" />
                  <div className="bg-border/40 ml-auto h-18 w-[85%] animate-pulse rounded-xl" />
                  <div className="bg-border/40 h-24 animate-pulse rounded-xl" />
                </div>
              ) : threadError ? (
                <div className="mx-auto max-w-4xl rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {threadError}
                </div>
              ) : messages.length === 0 ? (
                <p className="text-text-muted text-center text-sm">
                  No messages found for this thread.
                </p>
              ) : (
                <ul className="mx-auto flex w-full max-w-4xl flex-col gap-3">
                  {messages.map((message) => (
                    <li
                      key={message.id}
                      className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${
                        message.role === "assistant"
                          ? "border-black/10 bg-black/5 dark:border-black/10 dark:border-white/10 dark:bg-black/10"
                          : "border-accent/40 bg-accent-light/25 ml-auto"
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <span className="text-text-muted text-[11px] font-semibold tracking-wider uppercase">
                          {message.role}
                        </span>
                        <span className="text-text-muted text-xs">
                          {formatConversationTime(message.createdAt)}
                        </span>
                      </div>

                      {message.role === "assistant" ? (
                        (() => {
                          const sections = parseAssistantSections(message.content);

                          if (sections.hasReasoningFormat) {
                            const hasFinalAnswer = sections.finalAnswer.trim().length > 0;

                            return (
                              <div className="space-y-2">
                                {sections.reasoning ? (
                                  <details className="overflow-hidden rounded-md border border-black/10 bg-black/5 dark:border-black/10 dark:border-white/10 dark:bg-black/15">
                                    <summary className="text-text-secondary hover:text-text-primary flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium transition-colors [&::-webkit-details-marker]:hidden">
                                      <span className="inline-flex items-center gap-2">
                                        <span className="bg-accent inline-block h-1.5 w-1.5 rounded-full" />
                                        Reasoning
                                      </span>
                                      <span className="text-[10px] tracking-[0.08em] uppercase opacity-70">
                                        Summary
                                      </span>
                                    </summary>
                                    <div className="border-t border-black/10 px-3 py-2 dark:border-black/10 dark:border-white/10">
                                      <ReactMarkdown
                                        remarkPlugins={[remarkGfm]}
                                        components={markdownComponents}
                                      >
                                        {sections.reasoning}
                                      </ReactMarkdown>
                                    </div>
                                  </details>
                                ) : null}

                                {hasFinalAnswer ? (
                                  <ReactMarkdown
                                    remarkPlugins={[remarkGfm]}
                                    components={markdownComponents}
                                  >
                                    {sections.finalAnswer}
                                  </ReactMarkdown>
                                ) : (
                                  <p className="text-text-secondary text-xs">
                                    No final answer content.
                                  </p>
                                )}
                              </div>
                            );
                          }

                          return (
                            <ReactMarkdown
                              remarkPlugins={[remarkGfm]}
                              components={markdownComponents}
                            >
                              {message.content}
                            </ReactMarkdown>
                          );
                        })()
                      ) : (
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                          {message.content}
                        </ReactMarkdown>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
