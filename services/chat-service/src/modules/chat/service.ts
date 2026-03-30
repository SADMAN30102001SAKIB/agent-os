import { db } from "../../lib/db";
import { conversations, messages } from "./schema";
import { generateReply } from "../../lib/llm";

// TODO: implement chat
// Flow: validate agent → (optional) verify API key → get/create conversation → fire webhook (fire & forget) → save user msg → call LLM → save reply
export async function chat(data: { agentId: string; message: string; conversationId?: string }) {
  throw new Error("Not implemented");
}

// TODO: implement getConversations
// Returns list with id, startedAt, messageCount, firstMessage
export async function getConversations(agentId: string) {
  throw new Error("Not implemented");
}

// TODO: implement getMessages
export async function getMessages(conversationId: string) {
  throw new Error("Not implemented");
}
