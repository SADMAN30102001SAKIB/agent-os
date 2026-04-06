import OpenAI from "openai";
import { loadEnv } from "./env";

loadEnv();

const OPENROUTER_FALLBACK_MODELS = [
  "qwen/qwen3.6-plus:free",
  "z-ai/glm-4.5-air:free",
  "nvidia/nemotron-3-nano-30b-a3b:free",
  "arcee-ai/trinity-large-preview:free",
] as const;

const GOOGLE_FALLBACK_MODELS = [
  "gemini-3.1-flash-lite-preview",
  "gemini-3-flash-preview",
  "gemini-2.5-flash",
] as const;

const MAX_ATTEMPTS_PER_MODEL = 2;
const GOOGLE_MODEL_PREFIX = "google/";

type ChatMessage = {
  role: string;
  content: string;
};

type TokenHandler = (token: string) => void;

type ProviderErrorClassification = {
  type: "fatal" | "retryable";
  message: string;
};

type ProviderName = "openrouter" | "google";

type SelectedModel = {
  provider: ProviderName;
  modelId: string;
};

type GoogleContent = {
  role: "user" | "model";
  parts: Array<{ text: string }>;
};

type GooglePayload = {
  systemInstruction?: string;
  contents: GoogleContent[];
};

type GoogleClient = {
  models: {
    generateContent: (request: unknown) => Promise<{ text?: string }>;
    generateContentStream: (request: unknown) => Promise<AsyncIterable<{ text?: string }>>;
  };
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorSearchText(error: unknown): string {
  const details = error as {
    message?: string;
    error?: {
      message?: string;
      metadata?: {
        raw?: string;
        provider_name?: string;
      };
    };
  };

  return [
    details?.message,
    details?.error?.message,
    details?.error?.metadata?.raw,
    details?.error?.metadata?.provider_name,
  ]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .join(" ")
    .toLowerCase();
}

function summarizeError(error: unknown): string {
  const details = error as {
    status?: number;
    code?: number;
    message?: string;
    error?: {
      message?: string;
      metadata?: { raw?: string; provider_name?: string };
    };
  };

  const status = details?.status ?? details?.code;
  const raw =
    details?.error?.metadata?.raw || details?.error?.message || details?.message || "unknown error";

  // Trim to first line / 120 chars to avoid multi-line blobs
  const short = raw.split("\n")[0].slice(0, 120).trim();

  return status ? `[${status}] ${short}` : short;
}

function createClient(): OpenAI | null {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }

  return new OpenAI({
    apiKey,
    baseURL: "https://openrouter.ai/api/v1",
    defaultHeaders: {
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "AI Agent Platform",
    },
  });
}

function getGoogleApiKey(): string | null {
  const envKeys = [
    process.env.GOOGLE_API_KEY,
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GOOGLE_AI_STUDIO_API_KEY,
  ];

  for (const key of envKeys) {
    const trimmed = key?.trim();
    if (trimmed) {
      return trimmed;
    }
  }

  return null;
}

async function createGoogleClient(): Promise<GoogleClient | null> {
  const apiKey = getGoogleApiKey();
  if (!apiKey) {
    return null;
  }

  const sdk = await import("@google/genai");
  return new sdk.GoogleGenAI({ apiKey }) as unknown as GoogleClient;
}

function parseSelectedModel(model: string): SelectedModel {
  const raw = model.trim();
  const rawLower = raw.toLowerCase();

  if (rawLower.startsWith(GOOGLE_MODEL_PREFIX)) {
    const modelId = raw.slice(GOOGLE_MODEL_PREFIX.length).trim();
    return {
      provider: "google",
      modelId,
    };
  }

  // Backward compatibility: existing persisted model IDs are OpenRouter IDs.
  return {
    provider: "openrouter",
    modelId: raw,
  };
}

function getOpenRouterModelsToTry(model: string): string[] {
  const primaryModel = model.trim();

  return Array.from(
    new Set([
      primaryModel,
      ...OPENROUTER_FALLBACK_MODELS.filter((fallback) => fallback !== primaryModel),
    ]),
  ).filter((modelName) => modelName.length > 0);
}

function getGoogleModelsToTry(model: string): string[] {
  const primaryModel = model.trim();

  return Array.from(
    new Set([
      primaryModel,
      ...GOOGLE_FALLBACK_MODELS.filter((fallback) => fallback !== primaryModel),
    ]),
  ).filter((modelName) => modelName.length > 0);
}

function cleanEnhancedPrompt(prompt: string, fallbackPrompt: string): string {
  const trimmed = prompt.trim();

  if (!trimmed) {
    return fallbackPrompt;
  }

  // The model is explicitly instructed to return plain text, but this strips
  // accidental Markdown fences if they appear.
  const withoutFences = trimmed
    .replace(/^```[a-zA-Z0-9_-]*\s*/m, "")
    .replace(/\s*```$/m, "")
    .trim();

  return withoutFences || fallbackPrompt;
}

function isGoogleAuthError(error: unknown): boolean {
  const status = getGoogleErrorStatus(error);
  const message = getErrorSearchText(error);

  return (
    status === 401 ||
    status === 403 ||
    message.includes("api key not valid") ||
    message.includes("permission denied") ||
    message.includes("authentication") ||
    message.includes("unauthorized")
  );
}

function mapOpenRouterErrorToUserMessage(error: unknown): ProviderErrorClassification | null {
  const details = error as {
    status?: number;
    message?: string;
    error?: {
      message?: string;
      metadata?: {
        raw?: string;
        provider_name?: string;
      };
    };
  };

  const message = getErrorSearchText(error);

  if (!message) {
    if (details?.status === 429) {
      return {
        type: "retryable",
        message:
          "OpenRouter is temporarily rate-limited. Please retry in a few seconds or switch to a different free model.",
      };
    }

    return null;
  }

  if (
    details?.status === 429 ||
    message.includes("temporarily rate-limited") ||
    message.includes("rate-limited") ||
    message.includes("rate limit") ||
    message.includes("retry shortly") ||
    message.includes("too many requests")
  ) {
    return {
      type: "retryable",
      message:
        "OpenRouter is temporarily rate-limited. Please retry in a few seconds or switch to a different free model.",
    };
  }

  if (message.includes("guardrail restrictions") || message.includes("data policy")) {
    return {
      type: "fatal",
      message:
        "OpenRouter blocked this request due privacy settings. Update https://openrouter.ai/settings/privacy and try again.",
    };
  }

  if (message.includes("all providers have been ignored")) {
    return {
      type: "fatal",
      message:
        "OpenRouter provider restrictions are blocking this request (all providers ignored). Update https://openrouter.ai/settings/privacy and clear restrictive provider filters.",
    };
  }

  if (
    details?.status === 401 ||
    message.includes("api key") ||
    message.includes("authentication")
  ) {
    return {
      type: "fatal",
      message:
        "OpenRouter API key is missing or invalid. Check OPENROUTER_API_KEY and key permissions.",
    };
  }

  if (
    message.includes("run out of credit") ||
    message.includes("paid traffic policy") ||
    message.includes("err_ngrok_4026")
  ) {
    return {
      type: "fatal",
      message:
        "OpenRouter account credit/policy blocked this request. Add credit or remove paid traffic policy on your dev domain, then retry.",
    };
  }

  if (message.includes("not a valid model id") || message.includes("unknown model")) {
    return {
      type: "fatal",
      message:
        "The configured model is unavailable on OpenRouter. Select a different model in agent settings and try again.",
    };
  }

  return null;
}

function getGoogleErrorStatus(error: unknown): number | undefined {
  const details = error as {
    status?: number;
    code?: number;
  };

  if (typeof details?.status === "number") {
    return details.status;
  }

  if (typeof details?.code === "number") {
    return details.code;
  }

  return undefined;
}

function mapGoogleErrorToUserMessage(error: unknown): ProviderErrorClassification | null {
  const status = getGoogleErrorStatus(error);
  const message = getErrorSearchText(error);

  if (!message && status === 429) {
    return {
      type: "retryable",
      message:
        "Google AI Studio is temporarily rate-limited. Please retry in a few seconds or switch to a different Google model.",
    };
  }

  if (
    status === 429 ||
    message.includes("resource_exhausted") ||
    message.includes("quota") ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  ) {
    return {
      type: "retryable",
      message:
        "Google AI Studio is temporarily rate-limited. Please retry in a few seconds or switch to a different Google model.",
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    message.includes("api key not valid") ||
    message.includes("permission denied") ||
    message.includes("authentication") ||
    message.includes("unauthorized")
  ) {
    return {
      type: "fatal",
      message:
        "Google AI Studio API key is missing or invalid. Set GOOGLE_API_KEY (or GEMINI_API_KEY) and verify key permissions.",
    };
  }

  if (status === 404 || message.includes("not found") || message.includes("unknown model")) {
    return {
      type: "fatal",
      message:
        "The configured Google model is unavailable. Select a different Google AI Studio model and try again.",
    };
  }

  if (status === 400 || message.includes("invalid argument")) {
    return {
      type: "fatal",
      message:
        "Google AI Studio rejected the request. Verify the selected model supports text generation and retry.",
    };
  }

  return null;
}

function toGooglePayload(messages: ChatMessage[]): GooglePayload {
  const systemParts: string[] = [];
  const contents: GoogleContent[] = [];

  for (const message of messages) {
    const content = message.content?.trim();
    if (!content) {
      continue;
    }

    const normalizedRole = message.role.toLowerCase();

    if (normalizedRole === "system") {
      systemParts.push(content);
      continue;
    }

    contents.push({
      role: normalizedRole === "assistant" ? "model" : "user",
      parts: [{ text: content }],
    });
  }

  if (contents.length === 0) {
    contents.push({
      role: "user",
      parts: [{ text: "Continue." }],
    });
  }

  return {
    systemInstruction: systemParts.length > 0 ? systemParts.join("\n\n") : undefined,
    contents,
  };
}

async function tryOpenRouterCompletion(
  client: OpenAI,
  model: string,
  messages: ChatMessage[],
  temperature: number,
): Promise<string> {
  const res = await client.chat.completions.create({
    model,
    messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
    temperature,
  });

  return res.choices[0]?.message?.content?.trim() ?? "No response";
}

async function tryOpenRouterCompletionStream(
  client: OpenAI,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  onToken: TokenHandler,
): Promise<string> {
  const stream = await client.chat.completions.create({
    model,
    messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
    temperature,
    stream: true,
  });

  let reply = "";

  for await (const chunk of stream) {
    const token = chunk.choices[0]?.delta?.content;
    if (typeof token === "string" && token.length > 0) {
      reply += token;
      onToken(token);
    }
  }

  const trimmed = reply.trim();
  return trimmed.length > 0 ? trimmed : "No response";
}

async function tryGoogleCompletion(
  client: GoogleClient,
  model: string,
  messages: ChatMessage[],
  temperature: number,
): Promise<string> {
  const payload = toGooglePayload(messages);

  const request = {
    model,
    contents: payload.contents,
    config: {
      temperature,
      ...(payload.systemInstruction ? { systemInstruction: payload.systemInstruction } : {}),
    },
  };

  const response = await client.models.generateContent(request as never);
  const text = typeof response.text === "string" ? response.text.trim() : "";

  return text.length > 0 ? text : "No response";
}

async function tryGoogleCompletionStream(
  client: GoogleClient,
  model: string,
  messages: ChatMessage[],
  temperature: number,
  onToken: TokenHandler,
): Promise<string> {
  const payload = toGooglePayload(messages);

  const request = {
    model,
    contents: payload.contents,
    config: {
      temperature,
      ...(payload.systemInstruction ? { systemInstruction: payload.systemInstruction } : {}),
    },
  };

  const stream = await client.models.generateContentStream(request as never);

  let reply = "";

  for await (const chunk of stream) {
    const token = typeof chunk.text === "string" ? chunk.text : "";
    if (token.length > 0) {
      reply += token;
      onToken(token);
    }
  }

  const trimmed = reply.trim();
  return trimmed.length > 0 ? trimmed : "No response";
}

async function generateOpenRouterReply(
  messages: ChatMessage[],
  model: string,
  temperature: number,
): Promise<string> {
  const client = createClient();
  if (!client) {
    return "AI provider key is not configured. Set OPENROUTER_API_KEY and try again.";
  }

  const modelsToTry = getOpenRouterModelsToTry(model);

  let lastError: unknown = null;
  let retryableFailureMessage: string | null = null;
  let encounteredNonRetryableError = false;

  for (const modelToTry of modelsToTry) {
    if (!modelToTry) {
      continue;
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt += 1) {
      console.log(
        `[LLM] OpenRouter → ${modelToTry}${attempt > 1 ? ` (retry ${attempt}/${MAX_ATTEMPTS_PER_MODEL})` : ""}`,
      );
      try {
        const result = await tryOpenRouterCompletion(client, modelToTry, messages, temperature);
        console.log(`[LLM] ✓ Reply from ${modelToTry}`);
        return result;
      } catch (error) {
        lastError = error;

        const mappedError = mapOpenRouterErrorToUserMessage(error);
        if (mappedError?.type === "fatal") {
          console.error(`[LLM] ✗ Fatal error on ${modelToTry}: ${mappedError.message}`);
          return mappedError.message;
        }

        if (mappedError?.type === "retryable") {
          retryableFailureMessage = mappedError.message;
          if (attempt < MAX_ATTEMPTS_PER_MODEL) {
            console.warn(`[LLM] ↻ Rate-limited on ${modelToTry}, retrying...`);
            await delay(350 * attempt);
            continue;
          }
          console.warn(`[LLM] ✗ ${modelToTry} exhausted retries, trying next model...`);
        } else if (!mappedError) {
          console.warn(`[LLM] ✗ ${modelToTry} failed (unknown error), trying next model...`);
          encounteredNonRetryableError = true;
        }

        break;
      }
    }
  }

  console.error("LLM request failed for all configured OpenRouter models", lastError);
  if (retryableFailureMessage && !encounteredNonRetryableError) {
    return retryableFailureMessage;
  }

  return "I'm temporarily unavailable. Please try again in a moment.";
}

async function generateOpenRouterReplyStream(
  messages: ChatMessage[],
  model: string,
  temperature: number,
  onToken: TokenHandler,
): Promise<string> {
  const client = createClient();
  if (!client) {
    return "AI provider key is not configured. Set OPENROUTER_API_KEY and try again.";
  }

  const modelsToTry = getOpenRouterModelsToTry(model);

  let lastError: unknown = null;
  let retryableFailureMessage: string | null = null;
  let encounteredNonRetryableError = false;

  for (const modelToTry of modelsToTry) {
    if (!modelToTry) {
      continue;
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt += 1) {
      let partialReply = "";
      console.log(
        `[LLM] OpenRouter (stream) → ${modelToTry}${attempt > 1 ? ` (retry ${attempt}/${MAX_ATTEMPTS_PER_MODEL})` : ""}`,
      );

      try {
        const reply = await tryOpenRouterCompletionStream(
          client,
          modelToTry,
          messages,
          temperature,
          (token) => {
            partialReply += token;
            onToken(token);
          },
        );

        console.log(`[LLM] ✓ Stream complete from ${modelToTry}`);
        return reply;
      } catch (error) {
        lastError = error;

        if (partialReply.trim().length > 0) {
          console.warn(`[LLM] ⚠ Stream interrupted after partial output from ${modelToTry}`);
          return partialReply.trim();
        }

        const mappedError = mapOpenRouterErrorToUserMessage(error);
        if (mappedError?.type === "fatal") {
          console.error(`[LLM] ✗ Fatal error on ${modelToTry}: ${mappedError.message}`);
          return mappedError.message;
        }

        if (mappedError?.type === "retryable") {
          retryableFailureMessage = mappedError.message;
          if (attempt < MAX_ATTEMPTS_PER_MODEL) {
            console.warn(`[LLM] ↻ Rate-limited on ${modelToTry}, retrying...`);
            await delay(350 * attempt);
            continue;
          }
          console.warn(`[LLM] ✗ ${modelToTry} exhausted retries, trying next model...`);
        } else if (!mappedError) {
          console.warn(`[LLM] ✗ ${modelToTry} failed (unknown error), trying next model...`);
          encounteredNonRetryableError = true;
        }

        break;
      }
    }
  }

  console.error("LLM stream request failed for all configured OpenRouter models", lastError);
  if (retryableFailureMessage && !encounteredNonRetryableError) {
    return retryableFailureMessage;
  }

  return "I'm temporarily unavailable. Please try again in a moment.";
}

async function generateGoogleReply(
  messages: ChatMessage[],
  model: string,
  temperature: number,
): Promise<string> {
  const client = await createGoogleClient();
  if (!client) {
    return "Google provider key is not configured. Set GOOGLE_API_KEY (or GEMINI_API_KEY) and try again.";
  }

  const modelsToTry = getGoogleModelsToTry(model);

  let lastError: unknown = null;
  let retryableFailureMessage: string | null = null;
  let encounteredNonRetryableError = false;

  for (const modelToTry of modelsToTry) {
    if (!modelToTry) {
      continue;
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt += 1) {
      console.log(
        `[LLM] Google → ${modelToTry}${attempt > 1 ? ` (retry ${attempt}/${MAX_ATTEMPTS_PER_MODEL})` : ""}`,
      );
      try {
        const result = await tryGoogleCompletion(client, modelToTry, messages, temperature);
        console.log(`[LLM] ✓ Reply from ${modelToTry}`);
        return result;
      } catch (error) {
        lastError = error;

        const mappedError = mapGoogleErrorToUserMessage(error);
        if (mappedError?.type === "fatal") {
          console.error(`[LLM] ✗ Fatal error on ${modelToTry}: ${mappedError.message}`);
          return mappedError.message;
        }

        if (mappedError?.type === "retryable") {
          retryableFailureMessage = mappedError.message;
          if (attempt < MAX_ATTEMPTS_PER_MODEL) {
            console.warn(`[LLM] ↻ Rate-limited on ${modelToTry}, retrying...`);
            await delay(350 * attempt);
            continue;
          }
          console.warn(`[LLM] ✗ ${modelToTry} exhausted retries, trying next model...`);
        } else if (!mappedError) {
          console.warn(`[LLM] ✗ ${modelToTry} failed (unknown error), trying next model...`);
          encounteredNonRetryableError = true;
        }

        break;
      }
    }
  }

  console.error("LLM request failed for all configured Google models", lastError);
  if (retryableFailureMessage && !encounteredNonRetryableError) {
    return retryableFailureMessage;
  }

  return "I'm temporarily unavailable. Please try again in a moment.";
}

async function generateGoogleReplyStream(
  messages: ChatMessage[],
  model: string,
  temperature: number,
  onToken: TokenHandler,
): Promise<string> {
  const client = await createGoogleClient();
  if (!client) {
    return "Google provider key is not configured. Set GOOGLE_API_KEY (or GEMINI_API_KEY) and try again.";
  }

  const modelsToTry = getGoogleModelsToTry(model);

  let lastError: unknown = null;
  let retryableFailureMessage: string | null = null;
  let encounteredNonRetryableError = false;

  for (const modelToTry of modelsToTry) {
    if (!modelToTry) {
      continue;
    }

    for (let attempt = 1; attempt <= MAX_ATTEMPTS_PER_MODEL; attempt += 1) {
      let partialReply = "";
      console.log(
        `[LLM] Google (stream) → ${modelToTry}${attempt > 1 ? ` (retry ${attempt}/${MAX_ATTEMPTS_PER_MODEL})` : ""}`,
      );

      try {
        const reply = await tryGoogleCompletionStream(
          client,
          modelToTry,
          messages,
          temperature,
          (token) => {
            partialReply += token;
            onToken(token);
          },
        );

        console.log(`[LLM] ✓ Stream complete from ${modelToTry}`);
        return reply;
      } catch (error) {
        lastError = error;

        if (partialReply.trim().length > 0) {
          console.warn(`[LLM] ⚠ Stream interrupted after partial output from ${modelToTry}`);
          return partialReply.trim();
        }

        const mappedError = mapGoogleErrorToUserMessage(error);
        if (mappedError?.type === "fatal") {
          console.error(`[LLM] ✗ Fatal error on ${modelToTry}: ${mappedError.message}`);
          return mappedError.message;
        }

        if (mappedError?.type === "retryable") {
          retryableFailureMessage = mappedError.message;
          if (attempt < MAX_ATTEMPTS_PER_MODEL) {
            console.warn(`[LLM] ↻ Rate-limited on ${modelToTry}, retrying...`);
            await delay(350 * attempt);
            continue;
          }
          console.warn(`[LLM] ✗ ${modelToTry} exhausted retries, trying next model...`);
        } else if (!mappedError) {
          console.warn(`[LLM] ✗ ${modelToTry} failed (unknown error), trying next model...`);
          encounteredNonRetryableError = true;
        }

        break;
      }
    }
  }

  console.error("LLM stream request failed for all configured Google models", lastError);
  if (retryableFailureMessage && !encounteredNonRetryableError) {
    return retryableFailureMessage;
  }

  return "I'm temporarily unavailable. Please try again in a moment.";
}

export async function enhanceSystemPromptWithGoogle(
  agentName: string,
  promptDraft: string,
): Promise<{ prompt: string; model: string }> {
  const name = agentName.trim();
  const draft = promptDraft.trim();

  if (!name || !draft) {
    throw new Error("name and systemPrompt are required");
  }

  const messages: ChatMessage[] = [
    {
      role: "system",
      content: [
        "You are an elite AI prompt engineer.",
        "Rewrite the user's draft system prompt into a production-grade system prompt.",
        "Output only the final system prompt text.",
        "Do not include markdown fences or commentary.",
        "Preserve user intent and domain.",
        "Make it highly structured, specific, safe, and practical for real usage.",
      ].join("\n"),
    },
    {
      role: "user",
      content: [`Agent name: ${name}`, "", "Draft system prompt:", draft].join("\n"),
    },
  ];

  let lastError: unknown = null;

  const googleClient = await createGoogleClient();
  if (googleClient) {
    const model = "google/gemini-3.1-flash-lite-preview";
    try {
      const reply = await tryGoogleCompletion(
        googleClient,
        parseSelectedModel(model).modelId,
        messages,
        0.35,
      );
      const prompt = cleanEnhancedPrompt(reply, draft);

      return {
        prompt,
        model,
      };
    } catch (error) {
      lastError = error;

      if (isGoogleAuthError(error)) {
        throw new Error(
          "Google AI Studio API key is missing or invalid. Set GOOGLE_API_KEY (or GEMINI_API_KEY) and verify key permissions.",
        );
      }
      console.warn(
        `[Enhance] ✗ ${model} failed → ${summarizeError(error)} — falling back to Qwen...`,
      );
    }
  } else {
    console.warn(
      `Google provider key is not configured, skipping ${"google/gemini-3.1-flash-lite-preview"}`,
    );
  }

  const openRouterClient = createClient();
  if (openRouterClient) {
    const model = "qwen/qwen3.6-plus:free";
    try {
      const reply = await tryOpenRouterCompletion(openRouterClient, model, messages, 0.35);
      const prompt = cleanEnhancedPrompt(reply, draft);

      return {
        prompt,
        model,
      };
    } catch (error) {
      lastError = error;
      console.error(`[Enhance] ✗ ${model} fallback failed → ${summarizeError(error)}`);
    }
  } else {
    console.warn("OpenRouter provider key is not configured, skipping Qwen fallback");
  }

  console.error(`[Enhance] ✗ All models exhausted → ${summarizeError(lastError)}`);
  throw new Error(
    "Unable to enhance the prompt right now. Please try again in a moment or update your model/key settings.",
  );
}

export async function generateReply(
  messages: ChatMessage[],
  model: string,
  temperature: number,
): Promise<string> {
  const selected = parseSelectedModel(model);

  if (selected.provider === "google") {
    return generateGoogleReply(messages, selected.modelId, temperature);
  }

  return generateOpenRouterReply(messages, selected.modelId, temperature);
}

export async function generateReplyStream(
  messages: ChatMessage[],
  model: string,
  temperature: number,
  onToken: TokenHandler,
): Promise<string> {
  const selected = parseSelectedModel(model);

  if (selected.provider === "google") {
    return generateGoogleReplyStream(messages, selected.modelId, temperature, onToken);
  }

  return generateOpenRouterReplyStream(messages, selected.modelId, temperature, onToken);
}
