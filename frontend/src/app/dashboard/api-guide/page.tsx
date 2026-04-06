"use client";

import Link from "next/link";
import { useMemo, useState, useEffect } from "react";
import { useAppTheme } from "@/components/ThemeToggle";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { prism, vscDarkPlus } from "react-syntax-highlighter/dist/cjs/styles/prism";

type Language = "curl" | "python" | "node";
type EndpointMode = "chat" | "stream";
const langMap: Record<Language, string> = { curl: "bash", python: "python", node: "javascript" };
const CHAT_BASE_URL = process.env.NEXT_PUBLIC_CHAT_URL ?? "http://localhost:8083";

const languageLabels: Record<Language, string> = {
  curl: "cURL",
  python: "Python",
  node: "Node.js",
};

const snippets: Record<EndpointMode, Record<Language, string>> = {
  chat: {
    curl: `curl -X POST ${CHAT_BASE_URL}/chat \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{
    "agentId": "YOUR_AGENT_ID",
    "message": "Hello",
    "conversationId": "OPTIONAL_CONVERSATION_ID"
  }'`,
    python: `import requests

url = "${CHAT_BASE_URL}/chat"
headers = {
    "Content-Type": "application/json",
    "x-api-key": "YOUR_API_KEY",
}
payload = {
    "agentId": "YOUR_AGENT_ID",
    "message": "Hello",
    "conversationId": None,
}

res = requests.post(url, json=payload, headers=headers, timeout=60)
res.raise_for_status()
print(res.json())`,
    node: `const res = await fetch("${CHAT_BASE_URL}/chat", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": "YOUR_API_KEY",
  },
  body: JSON.stringify({
    agentId: "YOUR_AGENT_ID",
    message: "Hello",
    conversationId: undefined,
  }),
});

if (!res.ok) throw new Error(await res.text());
console.log(await res.json());`,
  },
  stream: {
    curl: `curl -N -X POST ${CHAT_BASE_URL}/chat/stream \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_API_KEY" \\
  -d '{
    "agentId": "YOUR_AGENT_ID",
    "message": "Give me a short answer"
  }'`,
    python: `import requests
import json

url = "${CHAT_BASE_URL}/chat/stream"
headers = {
    "Content-Type": "application/json",
    "x-api-key": "YOUR_API_KEY",
}
payload = {
    "agentId": "YOUR_AGENT_ID",
    "message": "Stream this",
}

with requests.post(url, json=payload, headers=headers, stream=True, timeout=120) as res:
    res.raise_for_status()
    for line in res.iter_lines(decode_unicode=True):
        if not line:
            continue
        if line.startswith("event:"):
            print("event:", line.replace("event:", "").strip())
        if line.startswith("data:"):
            print("data:", json.loads(line.replace("data:", "").strip()))`,
    node: `const res = await fetch("${CHAT_BASE_URL}/chat/stream", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": "YOUR_API_KEY",
  },
  body: JSON.stringify({
    agentId: "YOUR_AGENT_ID",
    message: "Stream this",
  }),
});

if (!res.ok || !res.body) throw new Error(await res.text());

const reader = res.body.getReader();
const decoder = new TextDecoder();
let buffer = "";

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });

  let idx = buffer.indexOf("\\n\\n");
  while (idx !== -1) {
    const event = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 2);
    console.log(event);
    idx = buffer.indexOf("\\n\\n");
  }
}`,
  },
};

const requestBody = `{
  "agentId": "uuid",
  "message": "string",
  "conversationId": "uuid (optional)"
}`;

const responseBody = `{
  "data": {
    "reply": "assistant response",
    "conversationId": "uuid"
  }
}`;

const streamEvents = `event: token
 data: {"token":"..."}

 event: token
 data: {"token":"..."}

 event: done
 data: {"reply":"full text","conversationId":"uuid"}`;

export default function ApiGuidePage() {
  const [endpointMode, setEndpointMode] = useState<EndpointMode>("chat");
  const [language, setLanguage] = useState<Language>("curl");
  const [copiedLabel, setCopiedLabel] = useState<string | null>(null);
  const theme = useAppTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const handle = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(handle);
  }, []);
  const isDark = theme === "dark";
  const syntaxTheme = !mounted || isDark ? vscDarkPlus : prism;

  const activeSnippet = useMemo(() => snippets[endpointMode][language], [endpointMode, language]);

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(label);
      window.setTimeout(() => setCopiedLabel(null), 1400);
    } catch {
      setCopiedLabel("Copy failed");
      window.setTimeout(() => setCopiedLabel(null), 1400);
    }
  }

  return (
    <>
      <div className="dash-mesh-bg" aria-hidden />
      <main className="mx-auto w-full max-w-6xl overflow-x-clip px-4 py-6 sm:px-6 sm:py-10">
        <section className="api-guide-fade-up dash-card w-full min-w-0 p-4 sm:p-6 md:p-8">
          <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-fuchsia-500/10 blur-3xl" />

          <div className="relative flex flex-col items-start gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-xs text-cyan-700 dark:border-cyan-300/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                Developer Portal
              </div>
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">API Key Guide</h1>
              <p className="text-text-secondary mt-2 max-w-2xl text-sm leading-7 sm:text-[15px]">
                Everything needed to integrate AgentOS quickly: auth header, request/response
                contracts, streaming format, and production-ready examples.
              </p>
            </div>

            <Link href="/dashboard" className="dash-ghost-btn w-full justify-center sm:w-auto">
              Back to Dashboard
            </Link>
          </div>

          <div className="relative mt-6 grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-black/10 bg-black/5 p-4 dark:border-white/10 dark:bg-white/5">
              <p className="text-xs tracking-wide text-cyan-700 uppercase dark:text-cyan-200/90">
                Base URL
              </p>
              <p className="mt-2 text-sm font-medium">{CHAT_BASE_URL}</p>
            </div>
            <div className="rounded-xl border border-black/10 bg-black/5 p-4 dark:border-white/10 dark:bg-white/5">
              <p className="text-xs tracking-wide text-cyan-700 uppercase dark:text-cyan-200/90">
                Auth Header
              </p>
              <p className="mt-2 text-sm font-medium">x-api-key: YOUR_API_KEY</p>
            </div>
            <div className="rounded-xl border border-black/10 bg-black/5 p-4 dark:border-white/10 dark:bg-white/5">
              <p className="text-xs tracking-wide text-cyan-700 uppercase dark:text-cyan-200/90">
                Formats
              </p>
              <p className="mt-2 text-sm font-medium">JSON + SSE</p>
            </div>
          </div>
        </section>

        <section className="api-guide-fade-up mt-6 grid w-full min-w-0 gap-6 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="dash-card w-full min-w-0 p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Request Builder</h2>
              <span className="rounded-full border border-fuchsia-500/20 bg-fuchsia-500/10 px-3 py-1 text-xs text-fuchsia-700 dark:border-fuchsia-300/20 dark:bg-fuchsia-400/10 dark:text-fuchsia-200">
                {endpointMode === "chat" ? "POST /chat" : "POST /chat/stream"}
              </span>
            </div>

            <div className="mb-4 flex flex-wrap gap-2">
              <button
                onClick={() => setEndpointMode("chat")}
                className={`rounded-md px-3 py-1.5 text-sm transition ${
                  endpointMode === "chat"
                    ? "bg-accent text-white"
                    : "text-text-secondary bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10"
                }`}
              >
                Non-stream
              </button>
              <button
                onClick={() => setEndpointMode("stream")}
                className={`rounded-md px-3 py-1.5 text-sm transition ${
                  endpointMode === "stream"
                    ? "bg-accent text-white"
                    : "text-text-secondary bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10"
                }`}
              >
                Streaming (SSE)
              </button>
            </div>

            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {(Object.keys(languageLabels) as Language[]).map((item) => (
                  <button
                    key={item}
                    onClick={() => setLanguage(item)}
                    className={`rounded-md px-3 py-1.5 text-sm transition ${
                      language === item
                        ? "bg-black text-white dark:bg-white dark:text-black"
                        : "text-text-secondary bg-black/5 hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10"
                    }`}
                  >
                    {languageLabels[item]}
                  </button>
                ))}
              </div>
              <button
                onClick={() => copy(activeSnippet, `${languageLabels[language]} snippet copied`)}
                className="dash-ghost-btn w-full justify-center sm:w-auto"
              >
                Copy Code
              </button>
            </div>

            <div className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl bg-black/5 p-3 text-[11px] ring-1 ring-black/5 sm:p-4 sm:text-xs dark:bg-black/40 dark:ring-white/10">
              <SyntaxHighlighter
                language={langMap[language]}
                style={syntaxTheme}
                customStyle={{ margin: 0, padding: 0, background: "transparent" }}
                codeTagProps={{ style: { fontFamily: "inherit" } }}
              >
                {activeSnippet}
              </SyntaxHighlighter>
            </div>
          </div>

          <div className="w-full min-w-0 space-y-6">
            <div className="dash-card w-full min-w-0 p-4 sm:p-5">
              <h3 className="mb-3 text-base font-semibold">Quick Start</h3>
              <div className="text-text-secondary space-y-3 text-sm">
                <p>1. Generate key in Dashboard API Key card.</p>
                <p>2. Pick endpoint: /chat or /chat/stream.</p>
                <p>3. Send x-api-key header in your request.</p>
                <p>4. Reuse conversationId to keep context.</p>
              </div>
            </div>

            <div className="dash-card w-full min-w-0 p-4 sm:p-5">
              <h3 className="mb-3 text-base font-semibold">Common Errors</h3>
              <div className="grid gap-2 text-sm">
                <div className="rounded-lg border border-red-500/20 bg-red-200/20 px-3 py-2 text-red-800 dark:bg-red-400/5 dark:text-red-200">
                  400: Missing fields or invalid JSON
                </div>
                <div className="rounded-lg border border-amber-500/20 bg-amber-200/20 px-3 py-2 text-amber-800 dark:bg-amber-400/5 dark:text-amber-200">
                  401: Invalid API key
                </div>
                <div className="rounded-lg border border-sky-500/20 bg-sky-200/20 px-3 py-2 text-sky-800 dark:bg-sky-400/5 dark:text-sky-200">
                  404: Agent or conversation not found
                </div>
              </div>
            </div>

            <div className="dash-card w-full min-w-0 p-4 sm:p-5">
              <h3 className="mb-3 text-base font-semibold">Security Notes</h3>
              <div className="text-text-secondary space-y-2 text-sm">
                <p>Keep API keys in backend secrets, never in public client bundles.</p>
                <p>Rotate immediately if leaked.</p>
                <p>Use server-to-server calls for production workloads.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="api-guide-fade-up mt-6 grid w-full min-w-0 gap-6 lg:grid-cols-2">
          <div className="dash-card w-full min-w-0 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Request Body</h2>
              <button
                onClick={() => copy(requestBody, "Request body copied")}
                className="dash-ghost-btn"
              >
                Copy
              </button>
            </div>
            <div className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl bg-black/5 p-3 text-[11px] ring-1 ring-black/5 sm:p-4 sm:text-xs dark:bg-black/40 dark:ring-white/10">
              <SyntaxHighlighter
                language="json"
                style={syntaxTheme}
                customStyle={{ margin: 0, padding: 0, background: "transparent" }}
                codeTagProps={{ style: { fontFamily: "inherit" } }}
              >
                {requestBody}
              </SyntaxHighlighter>
            </div>
          </div>

          <div className="dash-card w-full min-w-0 p-4 sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Response Body</h2>
              <button
                onClick={() => copy(responseBody, "Response body copied")}
                className="dash-ghost-btn"
              >
                Copy
              </button>
            </div>
            <div className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl bg-black/5 p-3 text-[11px] ring-1 ring-black/5 sm:p-4 sm:text-xs dark:bg-black/40 dark:ring-white/10">
              <SyntaxHighlighter
                language="json"
                style={syntaxTheme}
                customStyle={{ margin: 0, padding: 0, background: "transparent" }}
                codeTagProps={{ style: { fontFamily: "inherit" } }}
              >
                {responseBody}
              </SyntaxHighlighter>
            </div>
          </div>
        </section>

        <section className="api-guide-fade-up dash-card mt-6 w-full min-w-0 p-4 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Streaming Event Format</h2>
            <button
              onClick={() => copy(streamEvents, "Stream event format copied")}
              className="dash-ghost-btn"
            >
              Copy
            </button>
          </div>
          <div className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl bg-black/5 p-3 text-[11px] ring-1 ring-black/5 sm:p-4 sm:text-xs dark:bg-black/40 dark:ring-white/10">
            <SyntaxHighlighter
              language="http"
              style={syntaxTheme}
              customStyle={{ margin: 0, padding: 0, background: "transparent" }}
              codeTagProps={{ style: { fontFamily: "inherit" } }}
            >
              {streamEvents}
            </SyntaxHighlighter>
          </div>
        </section>

        {copiedLabel ? (
          <div className="dash-toast dash-toast-success !fixed !right-4 !bottom-4">
            {copiedLabel}
          </div>
        ) : null}
      </main>
    </>
  );
}
