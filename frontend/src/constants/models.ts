export const FREE_MODELS = [
  {
    label: "StepFun Step 3.5 Flash — 256K ctx (Default)",
    value: "stepfun-ai/step-3.5-flash:free",
  },
  { label: "MiniMax M2.5 — 196K ctx", value: "minimax/minimax-m2.5:free" },
  {
    label: "NVIDIA Nemotron 3 Super — 262K ctx",
    value: "nvidia/nemotron-3-super:free",
  },
  {
    label: "Qwen3 Next 80B — 262K ctx",
    value: "qwen/qwen3-next-80b-a3b-instruct:free",
  },
  {
    label: "OpenAI gpt-oss-120b — 131K ctx",
    value: "openai/gpt-oss-120b:free",
  },
  { label: "OpenAI gpt-oss-20b — 131K ctx", value: "openai/gpt-oss-20b:free" },
  {
    label: "Mistral Small 3.1 24B — 128K ctx",
    value: "mistralai/mistral-small-3.1-24b-instruct:free",
  },
  { label: "Z.ai GLM 4.5 Air — 131K ctx", value: "z-ai/glm-4.5-air:free" },
  {
    label: "NVIDIA Nemotron Nano 30B — 256K ctx",
    value: "nvidia/nemotron-3-nano-30b-a3b:free",
  },
  {
    label: "Arcee Trinity Large — 131K ctx",
    value: "arcee-ai/trinity-large-preview:free",
  },
] as const;

export type ModelValue = (typeof FREE_MODELS)[number]["value"];
export const DEFAULT_MODEL = FREE_MODELS[0].value;
