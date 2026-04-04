export const OPENROUTER_FREE_MODELS = [
  {
    label: "Qwen3.6 Plus — High Reasoning",
    value: "qwen/qwen3.6-plus:free",
  },
  {
    label: "Z.ai GLM 4.5 Air — 131K ctx",
    value: "z-ai/glm-4.5-air:free",
  },
  {
    label: "NVIDIA Nemotron Nano 30B — 256K ctx",
    value: "nvidia/nemotron-3-nano-30b-a3b:free",
  },
  {
    label: "Arcee Trinity Large — 131K ctx",
    value: "arcee-ai/trinity-large-preview:free",
  },
  {
    label: "MiniMax M2.5 — 196K ctx",
    value: "minimax/minimax-m2.5:free",
  },
  {
    label: "OpenAI gpt-oss-120b — 131K ctx",
    value: "openai/gpt-oss-120b:free",
  },
  {
    label: "OpenAI gpt-oss-20b — 131K ctx (Default)",
    value: "openai/gpt-oss-20b:free",
  },
  {
    label: "Mistral Small 3.1 24B — 128K ctx",
    value: "mistralai/mistral-small-3.1-24b-instruct:free",
  },
] as const;

export const GOOGLE_AI_STUDIO_FREE_MODELS = [
  {
    label: "Gemini 3.1 Pro Preview",
    value: "google/gemini-3.1-pro-preview",
  },
  {
    label: "Gemini 3.1 Flash Lite Preview",
    value: "google/gemini-3.1-flash-lite-preview",
  },
  {
    label: "Gemini 3 Pro Preview",
    value: "google/gemini-3-pro-preview",
  },
  {
    label: "Gemini 3 Flash Preview",
    value: "google/gemini-3-flash-preview",
  },
  {
    label: "Gemini 2.5 Pro",
    value: "google/gemini-2.5-pro",
  },
  {
    label: "Gemini 2.5 Flash",
    value: "google/gemini-2.5-flash",
  },
] as const;

export const MODEL_GROUPS = [
  {
    label: "OpenRouter",
    models: OPENROUTER_FREE_MODELS,
  },
  {
    label: "Google AI Studio",
    models: GOOGLE_AI_STUDIO_FREE_MODELS,
  },
] as const;

export const FREE_MODELS = [...OPENROUTER_FREE_MODELS, ...GOOGLE_AI_STUDIO_FREE_MODELS] as const;

export type ModelValue = (typeof FREE_MODELS)[number]["value"];
export const DEFAULT_MODEL = FREE_MODELS[0].value;
