"use client";

// TODO: implement login page UI
// - Centered card with email + password fields
// - On submit: call authApi.login() → setToken() → redirect to /dashboard
// - Link to /signup

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="bg-bg-card border-border w-full max-w-[400px] rounded-xl border p-8">
        <h1 className="mb-2 text-[22px] font-bold">Sign in</h1>
        <p className="text-text-secondary mb-6 text-sm">Enter your credentials to continue</p>

        {/* TODO: Add form with email + password inputs and submit button */}
        <p className="text-text-muted text-[13px]">[ Login form — to be implemented ]</p>
      </div>
    </main>
  );
}
