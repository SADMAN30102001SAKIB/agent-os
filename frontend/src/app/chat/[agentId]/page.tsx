"use client";

// TODO: implement public chat page (NO AUTH REQUIRED)
// - Fetch agent name via agentApi public endpoint (or just display agentId)
// - Message thread in the middle
// - Input at the bottom
// - On send:
//     1. Append user message immediately (optimistic)
//     2. POST to chatApi.sendMessage(agentId, message, conversationId)
//     3. Save returned conversationId in state
//     4. Append AI reply
//     5. Show typing indicator while waiting
// - This page is also embeddable as an <iframe>

export default function ChatPage({ params }: { params: { agentId: string } }) {
  return (
    <main className="flex h-[calc(100vh-64px)] flex-col">
      {/* Header */}
      <div className="border-border bg-bg-card flex items-center gap-3 border-b px-6 py-4">
        <div className="bg-accent-light flex h-9 w-9 items-center justify-center rounded-full text-base">
          🤖
        </div>
        <div>
          <div className="text-[15px] font-semibold">AI Agent</div>
          <div className="text-text-secondary text-xs">Always here to help</div>
        </div>
      </div>

      {/* Message thread */}
      <div className="flex-1 overflow-y-auto p-6">
        {/* TODO: render messages here */}
        <p className="text-text-muted mt-10 text-center text-[13px]">
          [ Chat UI — to be implemented ] Agent: {params.agentId}
        </p>
      </div>

      {/* Input */}
      <div className="border-border bg-bg-card flex gap-3 border-t px-6 py-4">
        <input
          id="chat-input"
          className="bg-bg border-border text-text-primary focus:border-accent placeholder:text-text-muted flex-1 rounded-sm border px-3.5 py-2.5 text-sm transition-colors duration-150 focus:outline-none"
          placeholder="Type a message..."
        />
        <button
          id="chat-send-btn"
          className="bg-accent hover:bg-accent-hover inline-flex items-center gap-2 rounded-sm px-5 py-2.5 font-medium text-white transition-all duration-150 hover:-translate-y-px"
        >
          Send
        </button>
      </div>
    </main>
  );
}
