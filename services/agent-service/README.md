# Agent Service (Configuration Engine)

**Port**: 8082  
**Tech**: Hono + Drizzle ORM

### What & Why?

The Agent Service is the "Brain Config" for the platform. It manages the `agents` themselves—their names, system prompts, creativity (temperature), and LLM model selection. It also manages the **API Key system** for developers who want to use the chat service programmatically.

### Identity Management

While this service doesn't "own" users, it references them. Every agent and API key is tied to a `user_id` originally issued by the Auth Service.

### Security Note (API Keys)

We follow a "Zero Storage" policy for raw API keys. When a user generates a key:

1. We show them the raw key **exactly once**.
2. We store only a **SHA-256 hash** of that key in the database.
3. Subsequent verification hashes the incoming key and compares it to our stored hash.

### Development

```bash
npm run dev        # Hot-reloads ONLY this service
npm run build      # Compiles TS to JS (output in dist/)
npm run db:generate # Create new SQL migration
npm run db:migrate  # Safely apply migrations to NeonDB
```

---

### ➡️ Next Step: [Chat Service Documentation](../chat-service/README.md)

Learn how the LLM orchestration and chat history flow works.
