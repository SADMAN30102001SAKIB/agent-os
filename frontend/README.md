# AI Agent Frontend (Control Plane & Widget)

**Port**: 3000  
**Tech**: Next.js 15 (App Router) + TypeScript + Tailwind CSS (v4)

### What & Why?

This is a "dual-purpose" Next.js application. Instead of building two separate apps, we’ve unified the **Admin Dashboard** and the **Public Chat Widget** into one project to share the same design system and API client logic.

### The Two Faces

1.  **The Dashboard (`/dashboard`)**: A protected area for users to create agents, monitor analytics, and rotate API keys. It’s built for heavy data interaction.
2.  **The Chat Widget (`/chat/[agentId]`)**: A lightweight, public "Micro-Frontend." It’s designed specifically to be clean and minimal so it can be embedded on any third-party website via a simple `<iframe>`.

### Why Vanilla CSS?

We avoided heavy UI libraries (like Tailwind or Radix) to keep the "Look & Feel" completely bespoke and developer-centric. Our design system (in `globals.css`) uses a deep-dark theme (`#0f0f0f`) with a vibrant purple accent, focusing on high-contrast typography and smooth CSS transitions.

### Key Shared Modules

- **`src/lib/api.ts`**: The "Central Nervous System." Every interaction with the Auth, Agent, and Chat microservices flows through this typed client.
- **`src/lib/auth.ts`**: Handles token persistence in `localStorage` and provides simple "is authenticated" checks for the UI.

### Development

```bash
npm run dev      # Starts the Next.js dev server (http://localhost:3000)
npm run build    # Creates an optimized production build
```

---

### Embedding the Widget

To add an agent to any website, simply drop this code into their HTML:

```html
<iframe
  src="http://localhost:3000/chat/YOUR_AGENT_ID"
  width="400"
  height="600"
  style="border: none; border-radius: 12px; box-shadow: 0 4px 24px rgba(0,0,0,0.4);"
></iframe>
```
