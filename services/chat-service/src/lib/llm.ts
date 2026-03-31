import dotenv from "dotenv";
import path from "node:path";
import OpenAI from "openai";

dotenv.config({ path: path.resolve(process.cwd(), "../../.env") });
dotenv.config();

const FALLBACK_MODELS = [
  "openai/gpt-oss-20b:free",
  "qwen/qwen3-next-80b-a3b-instruct:free",
] as const;

type ProviderErrorClassification = {
  type: "fatal" | "retryable";
  message: string;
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

function mapProviderErrorToUserMessage(error: unknown): ProviderErrorClassification | null {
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

async function tryCompletion(
  client: OpenAI,
  model: string,
  messages: { role: string; content: string }[],
  temperature: number,
): Promise<string> {
  const res = await client.chat.completions.create({
    model,
    messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
    temperature,
  });

  return res.choices[0]?.message?.content?.trim() ?? "No response";
}

export async function generateReply(
  messages: { role: string; content: string }[],
  model: string,
  temperature: number,
): Promise<string> {
  const client = createClient();
  if (!client) {
    return "AI provider key is not configured. Set OPENROUTER_API_KEY and try again.";
  }

  const modelsToTry = Array.from(
    new Set([model.trim(), ...FALLBACK_MODELS.filter((fallback) => fallback !== model)]),
  );

  let lastError: unknown = null;
  let retryableFailureMessage: string | null = null;
  let encounteredNonRetryableError = false;

  for (const modelToTry of modelsToTry) {
    if (!modelToTry) {
      continue;
    }

    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        return await tryCompletion(client, modelToTry, messages, temperature);
      } catch (error) {
        lastError = error;

        const mappedError = mapProviderErrorToUserMessage(error);
        if (mappedError?.type === "fatal") {
          return mappedError.message;
        }

        if (mappedError?.type === "retryable") {
          retryableFailureMessage = mappedError.message;
          if (attempt < 2) {
            await delay(350 * attempt);
            continue;
          }
        } else if (!mappedError) {
          encounteredNonRetryableError = true;
        }

        break;
      }
    }
  }

  console.error("LLM request failed for all configured models", lastError);
  if (retryableFailureMessage && !encounteredNonRetryableError) {
    return retryableFailureMessage;
  }

  return "I'm temporarily unavailable. Please try again in a moment.";
}
