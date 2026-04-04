"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import type { Components } from "react-markdown";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import remarkGfm from "remark-gfm";
import { agentApi, chatApi } from "@/lib/api";
import { ThemeToggle } from "@/components/ThemeToggle";

type UiMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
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
  h1: ({ children }) => <h1 className="mt-4 mb-2 text-lg font-semibold first:mt-0">{children}</h1>,
  h2: ({ children }) => (
    <h2 className="mt-4 mb-2 text-base font-semibold first:mt-0">{children}</h2>
  ),
  h3: ({ children }) => <h3 className="mt-3 mb-2 text-sm font-semibold first:mt-0">{children}</h3>,
  ul: ({ children }) => <ul className="mb-2 list-disc pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 list-decimal pl-5 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="mb-1 last:mb-0">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="text-text-secondary mb-2 border-l-2 border-slate-300 pl-3 italic last:mb-0 dark:border-white/25">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="border-border my-3 border-t" />,
  table: ({ children }) => (
    <div className="mb-2 overflow-x-auto rounded-md border border-slate-200 last:mb-0 dark:border-white/10">
      <table className="w-full border-collapse text-xs">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-slate-100 dark:bg-white/8">{children}</thead>,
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
      className="text-accent hover:text-accent-hover underline decoration-dotted underline-offset-2"
    >
      {children}
    </a>
  ),
  code: ({ className, children }) => {
    const content = String(children ?? "").replace(/\n$/, "");
    const languageMatch = /language-([\w-]+)/.exec(className || "");
    const language = languageMatch?.[1];
    const isBlock = Boolean(language) || content.includes("\n");

    if (!isBlock) {
      return (
        <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-slate-800 dark:bg-white/10 dark:text-slate-200">
          {content}
        </code>
      );
    }

    if (language) {
      return (
        <SyntaxHighlighter
          language={language}
          style={oneDark}
          PreTag="div"
          customStyle={{
            marginTop: "0.5rem",
            marginBottom: "0.5rem",
            borderRadius: "0.5rem",
            border: "1px solid var(--border)",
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
      <pre className="dark:bg-bg mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-800 dark:border-white/10 dark:text-slate-200">
        <code className={className}>{content}</code>
      </pre>
    );
  },
};

export default function ChatPage() {
  const params = useParams<{ agentId: string }>();
  const agentId = typeof params.agentId === "string" ? params.agentId : "";
  const [agentName, setAgentName] = useState("AI Agent");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [streamingAssistantId, setStreamingAssistantId] = useState<string | null>(null);
  const [showReasoning, setShowReasoning] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const streamTargetRef = useRef("");
  const streamRenderedRef = useRef("");
  const typingFrameRef = useRef<number | null>(null);
  const lastTypingFrameTsRef = useRef<number>(0);

  const welcomeText = `Hi, I am ${agentName}. Ask anything and I will help based on this agent's configuration.`;

  const stopTypingAnimation = useCallback(() => {
    if (typingFrameRef.current !== null) {
      window.cancelAnimationFrame(typingFrameRef.current);
      typingFrameRef.current = null;
    }
    lastTypingFrameTsRef.current = 0;
  }, []);

  const updateAssistantMessageContent = useCallback(
    (assistantMessageId: string, content: string) => {
      setMessages((prev) =>
        prev.map((item) =>
          item.id === assistantMessageId
            ? {
                ...item,
                content,
              }
            : item,
        ),
      );
    },
    [],
  );

  useEffect(() => {
    if (!agentId) return;

    let cancelled = false;

    async function loadAgent() {
      try {
        const data = await agentApi.getPublic(agentId);
        if (!cancelled) {
          setAgentName(data.name || "AI Agent");
        }
      } catch {
        if (!cancelled) {
          setAgentName("AI Agent");
        }
      }
    }

    void loadAgent();

    return () => {
      cancelled = true;
    };
  }, [agentId]);

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;

    // Keep the viewport fixed for chat so only the message thread can scroll.
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";

    return () => {
      stopTypingAnimation();
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [stopTypingAnimation]);

  function revealBufferedTokens(assistantMessageId: string) {
    if (typingFrameRef.current !== null) return;

    const tick = (timestamp: number) => {
      const target = streamTargetRef.current;
      const rendered = streamRenderedRef.current;

      if (rendered.length >= target.length) {
        typingFrameRef.current = null;
        lastTypingFrameTsRef.current = 0;
        return;
      }

      if (lastTypingFrameTsRef.current === 0) {
        lastTypingFrameTsRef.current = timestamp;
      }

      const elapsed = Math.max(16, timestamp - lastTypingFrameTsRef.current);
      lastTypingFrameTsRef.current = timestamp;
      const remaining = target.length - rendered.length;
      const baseChars = Math.max(1, Math.floor((elapsed * 92) / 1000));
      const burst = remaining > 260 ? 18 : remaining > 160 ? 12 : remaining > 90 ? 7 : 3;
      const step = baseChars + burst;
      const next = target.slice(0, rendered.length + step);
      streamRenderedRef.current = next;

      updateAssistantMessageContent(assistantMessageId, next);

      typingFrameRef.current = window.requestAnimationFrame(tick);
    };

    typingFrameRef.current = window.requestAnimationFrame(tick);
  }

  function waitForTypingToFinish(): Promise<void> {
    return new Promise((resolve) => {
      const check = () => {
        if (
          typingFrameRef.current === null &&
          streamRenderedRef.current.length >= streamTargetRef.current.length
        ) {
          resolve();
          return;
        }

        window.requestAnimationFrame(check);
      };

      check();
    });
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();

    if (!message || sending || !agentId) {
      return;
    }

    setError(null);
    setInput("");
    setSending(true);

    const userMessage: UiMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: message,
    };

    const assistantMessageId = `assistant-${Date.now()}`;
    const assistantPlaceholder: UiMessage = {
      id: assistantMessageId,
      role: "assistant",
      content: "",
    };

    stopTypingAnimation();
    streamTargetRef.current = "";
    streamRenderedRef.current = "";

    setStreamingAssistantId(assistantMessageId);
    setMessages((prev) => [...prev, userMessage, assistantPlaceholder]);

    try {
      const data = await chatApi.sendMessageStream(
        agentId,
        message,
        conversationId,
        undefined,
        (token) => {
          streamTargetRef.current += token;
          revealBufferedTokens(assistantMessageId);
        },
        showReasoning,
      );

      setConversationId(data.conversationId);

      const finalReply = data.reply || streamTargetRef.current || "No response";
      streamTargetRef.current = finalReply;
      revealBufferedTokens(assistantMessageId);
      await waitForTypingToFinish();

      updateAssistantMessageContent(assistantMessageId, finalReply);
    } catch (err) {
      streamTargetRef.current = "";
      streamRenderedRef.current = "";
      setMessages((prev) => prev.filter((item) => item.id !== assistantMessageId));
      const messageText = err instanceof Error ? err.message : "Failed to send message";
      setError(messageText);
    } finally {
      stopTypingAnimation();
      setSending(false);
      setStreamingAssistantId(null);
    }
  }

  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden bg-linear-to-b from-sky-50 via-white to-slate-100 dark:bg-linear-to-br dark:from-[#0a0f1b] dark:via-[#0b1222] dark:to-[#111827]">
      <header className="dark:border-border dark:bg-bg/80 flex shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/85 px-4 py-3 backdrop-blur-md sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <div className="dark:border-border flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-linear-to-br from-sky-500/30 to-indigo-500/35 text-base shadow-[0_8px_24px_rgba(15,23,42,0.25)] dark:shadow-[0_8px_24px_rgba(15,23,42,0.45)]">
            🤖
          </div>
          <div className="min-w-0">
            <p className="text-text-primary truncate text-sm font-semibold tracking-wide sm:text-base">
              {agentName}
            </p>
            <p className="text-text-secondary truncate text-[11px] sm:text-xs">
              Real-time answers with markdown and code rendering
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          <ThemeToggle />
        </div>
      </header>

      <section
        ref={threadRef}
        className="chat-scrollbar min-h-0 flex-1 overflow-y-auto bg-white/28 px-4 py-6 sm:px-6 sm:py-8 dark:bg-transparent"
      >
        {messages.length === 0 ? (
          <div className="dark:border-border dark:bg-bg-card/80 mx-auto mt-12 max-w-xl rounded-2xl border border-slate-200/80 bg-white/80 p-6 text-center shadow-[0_20px_45px_rgba(148,163,184,0.2)] sm:mt-16 sm:p-8 dark:shadow-none">
            <p className="text-accent/80 text-xs font-semibold tracking-[0.2em] uppercase">
              Chat Ready
            </p>
            <h2 className="text-text-primary mt-2 text-lg font-semibold sm:text-xl">
              Start a conversation
            </h2>
            <p className="text-text-secondary mt-3 text-sm leading-relaxed">{welcomeText}</p>
          </div>
        ) : (
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 sm:gap-5">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex w-full ${message.role === "assistant" ? "justify-start" : "justify-end"}`}
              >
                <article
                  className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-[0_8px_24px_rgba(2,8,23,0.25)] sm:max-w-[82%] sm:px-5 sm:py-4 ${
                    message.role === "assistant"
                      ? "rounded-tl-sm border border-slate-200/80 bg-white/88 text-slate-800 dark:border-white/10 dark:bg-white/4 dark:text-white/90"
                      : "rounded-tr-sm bg-linear-to-br from-sky-600 to-indigo-600 text-white"
                  }`}
                >
                  {message.role === "assistant" ? (
                    (() => {
                      const isStreamingThisMessage =
                        sending &&
                        streamingAssistantId !== null &&
                        message.id === streamingAssistantId;
                      const sections = parseAssistantSections(message.content);

                      if (isStreamingThisMessage && message.content.trim().length === 0) {
                        return (
                          <div className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-white/70">
                            <span className="spinner" />
                            Thinking...
                          </div>
                        );
                      }

                      if (sections.hasReasoningFormat) {
                        const hasFinalAnswer = sections.finalAnswer.trim().length > 0;

                        return (
                          <div className="space-y-3">
                            {sections.reasoning ? (
                              <details className="overflow-hidden rounded-xl border border-slate-200/80 bg-white/90 dark:border-white/10 dark:bg-black/20">
                                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-white/65 dark:hover:text-white [&::-webkit-details-marker]:hidden">
                                  <span className="inline-flex items-center gap-2">
                                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-sky-300" />
                                    Reasoning Summary
                                  </span>
                                  <span className="text-[10px] tracking-[0.08em] uppercase opacity-70">
                                    {isStreamingThisMessage ? "Live" : "Summary"}
                                  </span>
                                </summary>
                                <div className="border-t border-slate-200/80 px-3 py-2 text-slate-600 dark:border-white/10 dark:text-white/75">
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
                                {isStreamingThisMessage
                                  ? `${sections.finalAnswer}▍`
                                  : sections.finalAnswer}
                              </ReactMarkdown>
                            ) : isStreamingThisMessage ? (
                              <p className="text-xs text-slate-600 dark:text-white/60">
                                Preparing final answer...
                              </p>
                            ) : null}
                          </div>
                        );
                      }

                      return (
                        <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                          {isStreamingThisMessage ? `${message.content}▍` : message.content}
                        </ReactMarkdown>
                      );
                    })()
                  ) : (
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  )}
                </article>
              </div>
            ))}
          </div>
        )}
      </section>

      <footer className="dark:border-border dark:bg-bg/80 shrink-0 border-t border-slate-200/80 bg-white/85 px-4 py-4 backdrop-blur-md sm:px-6">
        <form onSubmit={onSubmit} className="mx-auto w-full max-w-4xl">
          <div className="dark:border-border dark:bg-bg-card/85 rounded-2xl border border-slate-200/80 bg-white/82 shadow-[0_18px_40px_rgba(148,163,184,0.22)] dark:shadow-[0_12px_36px_rgba(2,8,23,0.35)]">
            <textarea
              id="chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  if (!sending && input.trim()) {
                    event.currentTarget.form?.requestSubmit();
                  }
                }
              }}
              rows={Math.max(2, Math.min(6, input.split("\n").length))}
              className="chat-scrollbar text-text-primary placeholder:text-text-muted max-h-52 min-h-19 w-full resize-none bg-transparent px-4 py-3 text-sm focus:outline-none"
              placeholder="Type your message... (Shift+Enter for a new line)"
              disabled={sending}
            />
            <div className="dark:border-border flex items-center justify-between border-t border-slate-200/80 px-3 py-2.5">
              <button
                type="button"
                aria-label="Toggle reasoning summary"
                aria-pressed={showReasoning}
                onClick={() => setShowReasoning((current) => !current)}
                disabled={sending}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-semibold tracking-wide uppercase transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  showReasoning
                    ? "border-sky-400/45 bg-sky-500/12 text-sky-700 dark:border-sky-300/40 dark:bg-sky-500/20 dark:text-sky-100"
                    : "border-slate-300 text-slate-500 hover:text-slate-700 dark:border-white/20 dark:text-white/60 dark:hover:text-white"
                }`}
              >
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    showReasoning ? "bg-sky-500 dark:bg-sky-200" : "bg-slate-400 dark:bg-white/45"
                  }`}
                />
                {showReasoning ? "Reasoning On" : "Reasoning Off"}
              </button>

              <button
                id="chat-send-btn"
                disabled={sending || !input.trim()}
                className="inline-flex min-w-22 items-center justify-center rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-55"
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </div>
          </div>
        </form>

        {error ? (
          <p className="mx-auto mt-2 w-full max-w-4xl rounded-md border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-700 dark:text-red-200">
            {error}
          </p>
        ) : null}
      </footer>
    </main>
  );
}
