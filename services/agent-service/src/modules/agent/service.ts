import { db } from "../../lib/db";
import { agents, apiKeys } from "./schema";

// TODO: implement createAgent
export async function createAgent(
  userId: string,
  data: {
    name: string;
    systemPrompt: string;
    temperature: number;
    model: string;
    webhookUrl?: string;
  },
) {
  throw new Error("Not implemented");
}

// TODO: implement listAgents
export async function listAgents(userId: string) {
  throw new Error("Not implemented");
}

// TODO: implement getAgent (private — checks ownership)
export async function getAgent(agentId: string, userId: string) {
  throw new Error("Not implemented");
}

// TODO: implement getAgentPublic (no auth — used by chat-service)
export async function getAgentPublic(agentId: string) {
  throw new Error("Not implemented");
}

// TODO: implement deleteAgent
export async function deleteAgent(agentId: string, userId: string) {
  throw new Error("Not implemented");
}

// TODO: implement getAnalytics — fetches from chat-service internally
export async function getAnalytics(agentId: string, userId: string) {
  throw new Error("Not implemented");
}

// TODO: implement generateApiKey — revokes old, stores SHA-256 hash
export async function generateApiKey(userId: string) {
  throw new Error("Not implemented");
}

// TODO: implement getApiKeyStatus
export async function getApiKeyStatus(userId: string) {
  throw new Error("Not implemented");
}
