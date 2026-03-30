import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
  defaultHeaders: {
    "HTTP-Referer": "http://localhost:3000",
    "X-Title": "AI Agent Platform",
  },
});

export async function generateReply(
  messages: { role: string; content: string }[],
  model: string,
  temperature: number,
): Promise<string> {
  try {
    const res = await client.chat.completions.create({
      model,
      messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
      temperature,
    });
    return res.choices[0]?.message?.content?.trim() ?? "No response";
  } catch {
    try {
      // fallback to a reliable free model
      const res = await client.chat.completions.create({
        model: "openai/gpt-oss-20b:free",
        messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
        temperature,
      });
      return res.choices[0]?.message?.content?.trim() ?? "No response";
    } catch {
      return "I'm temporarily unavailable. Please try again in a moment.";
    }
  }
}
