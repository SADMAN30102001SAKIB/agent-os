A SaaS for building, managing, and embedding AI chatbot "agents" onto any website using an iframe.

[**Master Specification (SPEC.md) to Help Copilot Understand the Project**](docs/SPEC.md)

---

### Why Microservices?

Instead of a monolith, we’ve split the system into three specialized "islands" of logic. This ensures that a spike in chat traffic doesn't crash our login system, and security-critical Auth code stays isolated from the rest of the system.

- **[Auth Service](services/auth-service/README.md)**: Identity & Security (JWT, bcrypt, API key verification).
- **[Agent Service](services/agent-service/README.md)**: Configuration & Metadata (Agent CRUD, API key generation).
- **[Chat Service](services/chat-service/README.md)**: The "Hot Path" (LLM orchestration, history, webhooks).
- **[Frontend](frontend/README.md)**: The Dashboard (Next.js 15) and public Chat Widget.

---

### 🛠️ Quick Start (Local Dev)

**1. Clone & Env**

```bash
cp .env.example .env
# Fill in your NeonDB DATABASE_URL and provider keys:
# - OPENROUTER_API_KEY for OpenRouter models
# - GOOGLE_API_KEY for Google AI Studio models
```

**2. Synchronize** (Tip: If you don't have Node.js, install it first)

```bash
npm install
npm run db:migrate  # Safely applies all generated SQL migrations to your NeonDB
```

**3. Run All**

```bash
npm run dev
# Auth: 8081 | Agent: 8082 | Chat: 8083 | Frontend: 3000
```

---

### 🐳 Production (Run with Docker)

This repo is 100% container-native. Anyone with Docker installed can run the entire platform without needing Node.js:

```bash
docker compose up --build
```

---

### 📜 Core Commands Reference

| Command               | Result                                                |
| :-------------------- | :---------------------------------------------------- |
| `npm run dev`         | Starts all 4 services concurrently with hot-reload.   |
| `npm run build`       | Compiles all TypeScript services and the Next.js app. |
| `npm run db:generate` | Creates SQL migration files for all 3 services.       |
| `npm run db:migrate`  | Applies SQL migrations to your NeonDB database.       |

---

### 🏗️ Architecture Note

All services share a single **NeonDB (Postgres)** database but are logically isolated via prefixes/tables. Inter-service communication happens via internal HTTP calls (`fetch`), resolving by service name in Docker or localhost in dev.
