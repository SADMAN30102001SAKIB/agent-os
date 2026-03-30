"use client";

// TODO: implement dashboard page
// - Guard: check isAuthenticated() → redirect to /login if not
// - Fetch agents via agentApi.list()
// - Show agents as cards (name, model badge, total conversations, Open + Delete buttons)
// - "Create Agent" button → modal/panel with create form
// - API Key section: generate button, show once in copyable input

export default function DashboardPage() {
  return (
    <main className="mx-auto max-w-[1100px] px-6 py-10">
      <div className="mb-8 flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Agents</h1>
        <button
          className="bg-accent hover:bg-accent-hover inline-flex items-center gap-2 rounded-sm px-5 py-2.5 text-sm font-medium text-white transition-all duration-150 hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
          id="create-agent-btn"
        >
          + Create Agent
        </button>
      </div>

      {/* TODO: render agent cards here */}
      <div className="bg-bg-card border-border rounded-xl border p-12 text-center transition-colors duration-150 hover:border-[#3a3a3a]">
        <p className="text-text-muted text-base">[ Dashboard — to be implemented ]</p>
        <p className="text-text-muted mt-2 text-xs">
          No agents yet. Click &quot;Create Agent&quot; to get started.
        </p>
      </div>
    </main>
  );
}
