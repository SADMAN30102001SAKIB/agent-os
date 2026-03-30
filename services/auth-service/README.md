# Auth Service (Identity & Security)

**Port**: 8081  
**Tech**: Hono + Drizzle ORM + bcryptjs + jsonwebtoken

### What & Why?

This is the "Single Source of Truth" for the entire platform's security. It manages the `users` table and is the only service that handles raw passwords. We isolate it to minimize the "blast radius" of security vulnerabilities—if a bug is found in the Chat service, your users' bcrypt hashes stay protected here.

### Responsibilities

- **Sign up / Log in**: User registration with hashed password storage.
- **JWT Issuance**: Creates stateless session tokens for the frontend.
- **Verification**: Provides internal endpoints for Agent/Chat services to verify tokens and API keys.

### Why Hono?

We chose Hono because it's approximately 10x faster than Express, has native TypeScript support, and compiles to a tiny footprint, which is critical for a high-security auth gatekeeper.

### Development

```bash
npm run dev        # Hot-reloads ONLY this service
npm run build      # Compiles TS to JS (output in dist/)
npm run db:generate # Create new SQL migration
npm run db:migrate  # Safely apply migrations to NeonDB
```

---

### ➡️ Next Step: [Agent Service Documentation](../agent-service/README.md)

Explore how we manage agent configurations and API keys.
