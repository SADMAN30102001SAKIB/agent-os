"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type Language = "curl" | "python" | "node";
type EndpointMode = "chat" | "stream";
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
    <main className="mx-auto w-full max-w-6xl overflow-x-clip px-4 py-6 sm:px-6 sm:py-10">
      <section className="api-guide-fade-up relative w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-linear-to-br from-[#111a2c] via-[#0d1422] to-[#0a1020] p-4 shadow-[0_18px_60px_rgba(0,0,0,.35)] sm:p-6 md:p-8">
        <div className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-fuchsia-500/10 blur-3xl" />

        <div className="relative flex flex-col items-start gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">
              Developer Portal
            </div>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">API Key Guide</h1>
            <p className="text-text-secondary mt-2 max-w-2xl text-sm leading-7 sm:text-[15px]">
              Everything needed to integrate AgentOS quickly: auth header, request/response
              contracts, streaming format, and production-ready examples.
            </p>
          </div>

          <Link
            href="/dashboard"
            className="border-border text-text-secondary hover:text-text-primary w-full rounded-sm border px-3 py-2 text-center text-sm sm:w-auto"
          >
            Back to Dashboard
          </Link>
        </div>

        <div className="relative mt-6 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs tracking-wide text-cyan-200/90 uppercase">Base URL</p>
            <p className="mt-2 text-sm font-medium">{CHAT_BASE_URL}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs tracking-wide text-cyan-200/90 uppercase">Auth Header</p>
            <p className="mt-2 text-sm font-medium">x-api-key: YOUR_API_KEY</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs tracking-wide text-cyan-200/90 uppercase">Formats</p>
            <p className="mt-2 text-sm font-medium">JSON + SSE</p>
          </div>
        </div>
      </section>

      <section className="api-guide-fade-up mt-6 grid w-full min-w-0 gap-6 lg:grid-cols-[1.3fr_0.7fr]">
        <div className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d1422] p-4 shadow-[0_8px_26px_rgba(0,0,0,.3)] sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Request Builder</h2>
            <span className="rounded-full border border-fuchsia-300/20 bg-fuchsia-400/10 px-3 py-1 text-xs text-fuchsia-200">
              {endpointMode === "chat" ? "POST /chat" : "POST /chat/stream"}
            </span>
          </div>

          <div className="mb-4 flex flex-wrap gap-2">
            <button
              onClick={() => setEndpointMode("chat")}
              className={`rounded-md px-3 py-1.5 text-sm transition ${
                endpointMode === "chat"
                  ? "bg-accent text-white"
                  : "text-text-secondary bg-white/5 hover:bg-white/10"
              }`}
            >
              Non-stream
            </button>
            <button
              onClick={() => setEndpointMode("stream")}
              className={`rounded-md px-3 py-1.5 text-sm transition ${
                endpointMode === "stream"
                  ? "bg-accent text-white"
                  : "text-text-secondary bg-white/5 hover:bg-white/10"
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
                      ? "bg-white text-black"
                      : "text-text-secondary bg-white/5 hover:bg-white/10"
                  }`}
                >
                  {languageLabels[item]}
                </button>
              ))}
            </div>
            <button
              onClick={() => copy(activeSnippet, `${languageLabels[language]} snippet copied`)}
              className="text-accent hover:text-accent-hover w-full rounded-sm border border-white/10 px-3 py-1.5 text-xs sm:w-auto"
            >
              Copy Code
            </button>
          </div>

          <pre className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#04070f] p-3 text-[11px] leading-6 sm:p-4 sm:text-xs">
            {activeSnippet}
          </pre>
        </div>

        <div className="w-full min-w-0 space-y-6">
          <div className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d1422] p-4 sm:p-5">
            <h3 className="mb-3 text-base font-semibold">Quick Start</h3>
            <div className="text-text-secondary space-y-3 text-sm">
              <p>1. Generate key in Dashboard API Key card.</p>
              <p>2. Pick endpoint: /chat or /chat/stream.</p>
              <p>3. Send x-api-key header in your request.</p>
              <p>4. Reuse conversationId to keep context.</p>
            </div>
          </div>

          <div className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d1422] p-4 sm:p-5">
            <h3 className="mb-3 text-base font-semibold">Common Errors</h3>
            <div className="grid gap-2 text-sm">
              <div className="rounded-lg border border-red-400/20 bg-red-400/5 px-3 py-2">
                400: Missing fields or invalid JSON
              </div>
              <div className="rounded-lg border border-amber-400/20 bg-amber-400/5 px-3 py-2">
                401: Invalid API key
              </div>
              <div className="rounded-lg border border-sky-400/20 bg-sky-400/5 px-3 py-2">
                404: Agent or conversation not found
              </div>
            </div>
          </div>

          <div className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d1422] p-4 sm:p-5">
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
        <div className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d1422] p-4 shadow-[0_8px_26px_rgba(0,0,0,.3)] sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Request Body</h2>
            <button
              onClick={() => copy(requestBody, "Request body copied")}
              className="text-accent hover:text-accent-hover rounded-sm border border-white/10 px-3 py-1.5 text-xs"
            >
              Copy
            </button>
          </div>
          <pre className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#04070f] p-3 text-[11px] leading-6 sm:p-4 sm:text-xs">
            {requestBody}
          </pre>
        </div>

        <div className="w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d1422] p-4 shadow-[0_8px_26px_rgba(0,0,0,.3)] sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Response Body</h2>
            <button
              onClick={() => copy(responseBody, "Response body copied")}
              className="text-accent hover:text-accent-hover rounded-sm border border-white/10 px-3 py-1.5 text-xs"
            >
              Copy
            </button>
          </div>
          <pre className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#04070f] p-3 text-[11px] leading-6 sm:p-4 sm:text-xs">
            {responseBody}
          </pre>
        </div>
      </section>

      <section className="api-guide-fade-up mt-6 w-full min-w-0 rounded-2xl border border-white/10 bg-[#0d1422] p-4 shadow-[0_8px_26px_rgba(0,0,0,.3)] sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Streaming Event Format</h2>
          <button
            onClick={() => copy(streamEvents, "Stream event format copied")}
            className="text-accent hover:text-accent-hover rounded-sm border border-white/10 px-3 py-1.5 text-xs"
          >
            Copy
          </button>
        </div>
        <pre className="embed-code-scrollbar max-w-full overflow-x-auto rounded-xl border border-white/10 bg-[#04070f] p-3 text-[11px] leading-6 sm:p-4 sm:text-xs">
          {streamEvents}
        </pre>
      </section>

      {copiedLabel ? (
        <div className="api-guide-toast fixed right-3 bottom-3 z-70 rounded-md border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200 sm:right-5 sm:bottom-5">
          {copiedLabel}
        </div>
      ) : null}
    </main>
  );
}
