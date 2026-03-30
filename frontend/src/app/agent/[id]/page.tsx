"use client";

// TODO: implement agent detail page
// - Guard: check isAuthenticated() → redirect to /login if not
// - Fetch agent via agentApi.get(id)
// - Section 1: Analytics bar — Total Conversations | Total Messages | Last Activity
// - Section 2: Conversations list — timestamp, message count, first message preview
//   Click conversation → show full message thread

export default function AgentDetailPage({ params }: { params: { id: string } }) {
  return (
    <main className="mx-auto max-w-[1100px] px-6 py-10">
      <h1 className="mb-2 text-2xl font-bold">Agent Detail</h1>
      <p className="text-text-secondary mb-8 text-sm">ID: {params.id}</p>

      {/* Analytics bar placeholder */}
      <div className="bg-bg-card border-border mb-6 rounded-xl border p-6">
        <p className="text-text-muted text-[13px]">[ Analytics — to be implemented ]</p>
      </div>

      {/* Conversations list placeholder */}
      <div className="bg-bg-card border-border rounded-xl border p-6">
        <p className="text-text-muted text-[13px]">[ Conversations list — to be implemented ]</p>
      </div>
    </main>
  );
}
