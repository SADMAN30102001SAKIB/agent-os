"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { agentApi, chatApi } from "@/lib/api";

type UiMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

export default function ChatPage() {
  const params = useParams<{ agentId: string }>();
  const agentId = typeof params.agentId === "string" ? params.agentId : "";
  const [agentName, setAgentName] = useState("AI Agent");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);

  const welcomeText = useMemo(
    () =>
      `Hi, I am ${agentName}. Ask anything and I will help based on this agent's configuration.`,
    [agentName],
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

    setMessages((prev) => [...prev, userMessage]);

    try {
      const data = await chatApi.sendMessage(agentId, message, conversationId);
      setConversationId(data.conversationId);

      const assistantMessage: UiMessage = {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        content: data.reply,
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err) {
      const messageText = err instanceof Error ? err.message : "Failed to send message";
      setError(messageText);
    } finally {
      setSending(false);
    }
  }

  return (
    <main className="flex h-[calc(100vh-64px)] flex-col">
      {/* Header */}
      <div className="border-border bg-bg-card flex items-center gap-3 border-b px-6 py-4">
        <div className="bg-accent-light flex h-9 w-9 items-center justify-center rounded-full text-base">
          🤖
        </div>
        <div>
          <div className="text-[15px] font-semibold">{agentName}</div>
          <div className="text-text-secondary text-xs">Always here to help</div>
        </div>
      </div>

      {/* Message thread */}
      <div ref={threadRef} className="flex-1 overflow-y-auto p-6">
        {messages.length === 0 ? (
          <p className="text-text-muted mx-auto mt-10 max-w-130 text-center text-[13px]">
            {welcomeText}
          </p>
        ) : (
          <div className="mx-auto flex w-full max-w-190 flex-col gap-3">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  message.role === "assistant"
                    ? "bg-bg-card border-border border"
                    : "bg-accent self-end text-white"
                }`}
              >
                {message.content}
              </div>
            ))}
          </div>
        )}

        {sending ? (
          <div className="mx-auto mt-3 flex w-full max-w-190">
            <div className="bg-bg-card border-border inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm">
              <span className="spinner" />
              Thinking...
            </div>
          </div>
        ) : null}
      </div>

      {/* Input */}
      <div className="border-border bg-bg-card border-t px-6 py-4">
        <form onSubmit={onSubmit} className="mx-auto flex w-full max-w-190 gap-3">
          <input
            id="chat-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            className="bg-bg border-border text-text-primary focus:border-accent placeholder:text-text-muted flex-1 rounded-sm border px-3.5 py-2.5 text-sm transition-colors duration-150 focus:outline-none"
            placeholder="Type a message..."
            disabled={sending}
          />
          <button
            id="chat-send-btn"
            disabled={sending || !input.trim()}
            className="bg-accent hover:bg-accent-hover inline-flex items-center gap-2 rounded-sm px-5 py-2.5 font-medium text-white transition-all duration-150 hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </form>

        {error ? <p className="text-error mx-auto mt-2 w-full max-w-190 text-sm">{error}</p> : null}
      </div>
    </main>
  );
}
