# Chat Service (The AI Hot-Path)

**Port**: 8083  
**Tech**: Hono + Drizzle ORM + OpenAI SDK (OpenRouter) + Google GenAI SDK

### What & Why?

This is the most compute-intensive part of the platform. It handles the actual conversation flow, LLM orchestration, and message persistence. We isolate this service because it relies on external APIs (OpenRouter) and can experience higher latency than the rest of the system.

### LLM Orchestration

We support two providers:

- **OpenRouter** for OpenAI-compatible free/open models (Qwen, Mistral, OSS, etc.)
- **Google AI Studio** for Gemini models via the official `@google/genai` SDK

Model routing is automatic based on the model value stored on the agent. We also keep provider-specific fallback models so short provider outages do not break chat.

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
