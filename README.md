# AgentOS: AI Agent Management Platform

A SaaS for building, managing, and embedding AI chatbot "agents" onto any website using an iframe.

[**Master Specification (SPEC.md) to Help Copilot Understand the Project**](docs/SPEC.md)

---

### 🏗️ Architecture Blueprint

```mermaid
graph TD
    subgraph "External: Users"
        User((Admin User))
        Visitor((Public Visitor))
    end

    subgraph "Frontend (Next.js 15)"
        Dashboard[Admin Dashboard]
        ChatWidget[Public Chat Widget]
    end

    subgraph "Microservices (Hono + TypeScript)"
        Auth[Auth Service<br/>:8081]
        Agent[Agent Service<br/>:8082]
        Chat[Chat Service<br/>:8083]
    end

    subgraph "Data Layer"
        DB[(PostgreSQL / NeonDB)]
    end

    subgraph "AI Tiers"
        PrimaryLLM[Primary LLM<br/>Gemini / OpenRouter]
        FallbackLLM[Fallback Tier<br/>High-Availability Models]
    end

    %% Entry Points
    User --> Dashboard
    Visitor --> ChatWidget
    
    %% UI to Service
    Dashboard --> Auth
    Dashboard --> Agent
    ChatWidget --> Chat
    
    %% Internal Logic & Security
    Agent -->|Verify JWT| Auth
    Chat -->|Verify JWT| Auth
    Chat -->|Fetch Context| Agent

    %% Persistent Storage
    Auth --> DB
    Agent --> DB
    Chat --> DB

    %% AI Outbound
    Chat -->|1. Try| PrimaryLLM
    Chat -.->|2. Fallback on Error| FallbackLLM

    %% Force AI and Data into bottom tier
    DB ~~~ PrimaryLLM
```

---

### Why Microservices?

I’ve split the backend into three specialized "islands" of logic. The goal was isolation. If the Chat service explodes under heavy load, I didn't want it taking down the login system or blocking people from managing their agents.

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

### 🏗️ Architecture Note / Technical Decisions

- **Performance (Hono)**: I chose **Hono/TypeScript** for the backend; providing up to **10x faster** execution than Express.
- **Security**: "Zero Storage" policy for API keys; We only store **SHA-256 hashes**.
- **Micro-Frontend**: Unified Dashboard and iframe Widget for shared logic and design consistency.
- **NeonDB (managed postgreSQL provider)**: Shared relational database logically isolated via **service-specific table ownership**.

---

### 📑 Comprehensive API Documentation

All administrative endpoints require an `Authorization: Bearer <JWT>` header unless otherwise marked.

#### **1. Authentication (Port 8081)**

- **POST `/auth/signup`**
  - **Input**: `{ "email": "...", "password": "..." }`
  - **Success (201)**: `{ "token": "..." }`
  - **Fail (400)**: `{ "error": "Email already exists" }`
- **POST `/auth/login`**
  - **Input**: Same as signup
  - **Success (200)**: JWT token
  - **Fail (401)**: Invalid credentials
- **GET `/auth/verify`**
  - **Success (200)**: `{ "userId": "...", "email": "..." }`

#### **2. Agent Management (Port 8082)**

- **GET `/agents`**: List all agents owned by user. (Success 200)
- **POST `/agents`**
  - **Input**: `{ "name": "...", "systemPrompt": "...", "temperature": 0.7, "model": "...", "webhookUrl?": "..." }`
  - **Success (201)**: The created agent object.
- **PUT `/agents/:id`**: Update agent config. (Success 200)
- **DELETE `/agents/:id`**: Delete agent (Success 204)
- **GET `/agents/public/:agentId`**: Public config for chat widgets (Success 200)
- **GET `/agents/:id/analytics`**
  - **Success (200)**: `{ "totalConversations": 12, "totalMessages": 45, "lastActivity": "TIMESTAMP" }`
- **POST `/apikeys`**: **Generate API Key (Shown only once)**
  - **Success (201)**: `{ "key": "ak_..." }`
- **GET `/apikeys`**: Get existence/status of current API key. (Success 200)

#### **3. Chat & AI Orchestration (Port 8083)**

- **POST `/chat/stream`**
  - **Input**: `{ "agentId": "...", "message": "...", "conversationId?": "...", "showReasoning?": false }`
  - **Headers**: `x-api-key: ak_...` (Programmatic) OR Bearer Token (Proxy).
  - **Success (200)**: Server-Sent Events (SSE) stream of `token`, `done`, or `error` events.
- **POST `/chat`**: Unary chat session (non-streaming). (Success 200)
- **POST `/prompt/enhance`**: Enhance instructions via Google AI. (Success 200)
- **GET `/conversations/:agentId`**
  - **Success (200)**: `[ { "id": "uuid", "firstMessage": "...", "messageCount": 5, "lastActivity": "..." } ]`
- **GET `/conversations/:id/messages`**: Fetch full session details. (Success 200)
- **DELETE `/conversations/:id`**: Delete single thread (Success 204)

---

### 🧩 Embedding the Chat Widget

You can embed any AI Agent into your own website using a simple `<iframe>`. I've provided a production-ready floating widget example.

**Live Demo Preview:**  
Use [Professional Landing Page Demo](example/embedded-chat-widget/index.html) with your agent public URL to see the widget in a real-world scenario.

### 🔑 Security: API Key Management

AgentOS provides a high-security programmatic interface for developers:

- **One-Time Display**: Once generated, the raw API key cannot be retrieved. We store only a **non-reversible SHA-256 hash**.
- **Agent Ownership**: During every chat session, the system performs a real-time ownership check. A valid key can **only** talk to agents owned by that specific user.
- **Rotation**: Generating a new key immediately rotates your credentials and invalidates the previous hashed token.

#### **Developer Capabilities (What a user can do with the API Key):**

With a generated key (`ak_...`), developers can integrate their agents into:

- **Terminal CLIs** (See [example/api-key-usage/index.js](example/api-key-usage/index.js))
- **Backend Automations**: Trigger agent tasks from server-side code without browser sessions.
- **Custom Third-party Frontends**: Build entirely custom UIs using the AgentOS brain via the `x-api-key` header.

---

### 🤖 AI-Augmented Workflow (Task Force Report)

**Antigravity IDE** served as the central workspace, leveraging **Claude Opus 4.6** for high-level architectural planning, **Claude Sonnet 4.6** for complex debugging and understanding complex coding problems, and **GPT 5.3-Codex** for rapid pair-programming.

- **Master Context Strategy**: I started by using **Claude Opus 4.6** to lock down a master [**SPEC.md**](docs/SPEC.md). I realized that if I didn't have a single source of truth, the different models would start drifting apart on the architecture. By sharing this spec with every new agent workspace, I could jump between services and the models would immediately 'get' exactly how the pieces fit together; No repetitive prompting needed.
- **Estimated Time Saved**: ~35+ hours (estimated 80% reduction in boilerplate React and CSS styling time).
- **Strategic Prompt Example**: _"I want to secure our chat streams for **unauthorized programmatic access**. When someone uses an API key to chat with an agent, we need an 'Ownership Guard' to verify that the person who holds that key actually owns the agent they're trying to talk to. The system should check the hashed key in the database and block the stream with a 401 BEFORE we start the LLM session. Basically, I want zero unauthorized calls to our AI models."_
- **Challenge Faced #1: High-Availability AI Orchestration.** Free-tier LLM providers often hit aggressive rate limits or quota expirations. I solved this by building a **tiered fallback system** in the Chat Service. If the primary model hits a wall, the system just silently rolls over to a backup pool of OpenRouter models; So most of the time, the end-user doesn't even realize a model just hit a quota limit, the chat just keeps flowing.
- **Challenge Faced #2: Windows Container Infrastructure.** Setting up the Docker Desktop environment on Windows presented signficant initial hurdles. Despite following standard installation procedures, the daemon failed to start until I diagnosed a missing **WSL2 (Windows Subsystem for Linux)** backend dependency. Troubleshooting this via extensive documentation review and LLM-assisted debugging highlighted the critical importance of host-level virtualization configuration in containerized workflows.

---

## 💎 Bonus Features Implemented

- ✅ **Full Theme-Awareness**: Light/Dark mode with zero FOUC.
- ✅ **Markdown & Code Rendering**: Public chat with full syntax highlighting.
- ✅ **Server Sent Events (SSE)**: Ultra-low latency streaming of AI responses.
- ✅ **Micro-Frontend Integration**: Decoupled Dashboard and iframe Widget.
- ✅ **Automatic Webhooks**: Fire-and-forget signals on new conversations.
- ✅ **Responsive Premium Design**: Mobile-first glassmorphic UI.
