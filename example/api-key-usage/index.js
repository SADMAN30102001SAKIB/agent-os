#!/usr/bin/env node

const DEFAULT_STREAM_URL = "http://localhost:8083/chat/stream";

function printHelp() {
  console.log(`\
AgentOS Stream CLI

Usage:
	node index.js --api-key <key> --agent-id <id> --message "Hello"

Options:
	-k, --api-key <key>   API key (or set AGENTOS_API_KEY)
	-a, --agent-id <id>   Agent ID (or set AGENTOS_AGENT_ID)
	-m, --message <text>  Message text. If omitted, prompt/STDIN is used.
	-u, --url <url>       Stream endpoint URL (default: ${DEFAULT_STREAM_URL})
	-h, --help            Show this help

Environment variables:
	AGENTOS_API_KEY
	AGENTOS_AGENT_ID
	AGENTOS_STREAM_URL
`);
}

function parseArgs(argv) {
  const args = {
    apiKey: process.env.AGENTOS_API_KEY || process.env.API_KEY || "",
    agentId: process.env.AGENTOS_AGENT_ID || "",
    message: "",
    url: process.env.AGENTOS_STREAM_URL || DEFAULT_STREAM_URL,
    help: false,
  };

  for (let i = 2; i < argv.length; i += 1) {
    const token = argv[i];

    if (token === "-h" || token === "--help") {
      args.help = true;
      continue;
    }

    if (token === "-k" || token === "--api-key") {
      args.apiKey = argv[i + 1] || "";
      i += 1;
      continue;
    }

    if (token === "-a" || token === "--agent-id") {
      args.agentId = argv[i + 1] || "";
      i += 1;
      continue;
    }

    if (token === "-m" || token === "--message") {
      args.message = argv[i + 1] || "";
      i += 1;
      continue;
    }

    if (token === "-u" || token === "--url") {
      args.url = argv[i + 1] || "";
      i += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${token}`);
  }

  return args;
}

async function readMessageFallback() {
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const chunk of process.stdin) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString("utf8").trim();
  }

  const readline = await import("node:readline/promises");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const value = await rl.question("Message: ");
    return value.trim();
  } finally {
    rl.close();
  }
}

function parseErrorBody(raw) {
  if (!raw) return "Request failed";

  try {
    const json = JSON.parse(raw);
    if (typeof json.error === "string" && json.error.trim()) return json.error;
    if (typeof json.message === "string" && json.message.trim()) return json.message;
    return raw;
  } catch {
    return raw;
  }
}

function parseSseEvent(rawEvent) {
  let event = "message";
  const dataLines = [];

  for (const line of rawEvent.split("\n")) {
    if (line.startsWith("event:")) {
      event = line.slice("event:".length).trim();
      continue;
    }

    if (line.startsWith("data:")) {
      dataLines.push(line.slice("data:".length).trim());
    }
  }

  const payloadText = dataLines.join("\n");
  if (!payloadText) {
    return { event, payload: null };
  }

  try {
    return { event, payload: JSON.parse(payloadText) };
  } catch {
    return { event, payload: payloadText };
  }
}

async function runStream({ url, apiKey, agentId, message }) {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({ agentId, message }),
  });

  if (!res.ok || !res.body) {
    throw new Error(parseErrorBody(await res.text()));
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let printedToken = false;
  let completion = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    let idx = buffer.indexOf("\n\n");
    while (idx !== -1) {
      const rawEvent = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      idx = buffer.indexOf("\n\n");

      if (!rawEvent.trim()) continue;

      const { event, payload } = parseSseEvent(rawEvent);

      if (event === "token") {
        const token = payload && typeof payload.token === "string" ? payload.token : "";
        if (token) {
          process.stdout.write(token);
          printedToken = true;
        }
        continue;
      }

      if (event === "done") {
        completion = payload;
        continue;
      }

      if (event === "error") {
        const messageText =
          payload && typeof payload.message === "string" ? payload.message : "Stream failed";
        throw new Error(messageText);
      }

      console.log(rawEvent);
    }
  }

  if (buffer.trim()) {
    const { event, payload } = parseSseEvent(buffer);
    if (event === "done") {
      completion = payload;
    }
  }

  if (printedToken) {
    process.stdout.write("\n");
  }

  if (!completion || typeof completion !== "object") {
    return;
  }

  const conversationId =
    typeof completion.conversationId === "string" ? completion.conversationId : "";
  const reply = typeof completion.reply === "string" ? completion.reply : "";

  if (!printedToken && reply) {
    console.log(reply);
  }

  if (conversationId) {
    console.log(`conversationId: ${conversationId}`);
  }
}

async function main() {
  const args = parseArgs(process.argv);

  if (args.help) {
    printHelp();
    return;
  }

  const apiKey = args.apiKey.trim();
  const agentId = args.agentId.trim();
  const url = args.url.trim() || DEFAULT_STREAM_URL;
  const message = args.message.trim() || (await readMessageFallback());

  if (!apiKey) {
    throw new Error("Missing API key. Use --api-key or AGENTOS_API_KEY.");
  }

  if (!agentId) {
    throw new Error("Missing agent ID. Use --agent-id or AGENTOS_AGENT_ID.");
  }

  if (!message) {
    throw new Error("Message is required. Use --message or provide STDIN/input.");
  }

  await runStream({ url, apiKey, agentId, message });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
