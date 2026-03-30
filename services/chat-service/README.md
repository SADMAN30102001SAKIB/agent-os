# Chat Service (The AI Hot-Path)

**Port**: 8083  
**Tech**: Hono + Drizzle ORM + OpenAI SDK (OpenRouter)

### What & Why?

This is the most compute-intensive part of the platform. It handles the actual conversation flow, LLM orchestration, and message persistence. We isolate this service because it relies on external APIs (OpenRouter) and can experience higher latency than the rest of the system.

### LLM Orchestration

We use **OpenRouter** as a unified gateway. This allows the platform to support 50+ models (StepFun, Mistral, Qwen, etc.) through a single OpenAI-compatible API. We’ve also implemented a **fallback mechanism**—if a user's chosen model is down, we automatically fail over to a reliable free model to ensure the chat never breaks.

### Webhooks (Fire & Forget)

When a **new** conversation starts, this service fires a POST request to the agent's configured `webhook_url`. This is built as "fire and forget"—the LLM response will never wait for a slow third-party webhook.

### Data Ownership

- **Conversations**: Grouping of messages.
- **Messages**: individual roles (`user` vs `assistant`) and content.

### Development

```bash
npm run dev        # Hot-reloads ONLY this service
npm run build      # Compiles TS to JS (output in dist/)
npm run db:generate # Create new SQL migration
npm run db:migrate  # Safely apply migrations to NeonDB
```

---

### ➡️ Next Step: [Frontend Application Documentation](../../frontend/README.md)

See how the Dashboard and Chat Widget bring everything to life.
