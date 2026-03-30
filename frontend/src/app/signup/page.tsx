"use client";

// TODO: implement signup page UI
// - Centered card with email + password fields
// - On submit: call authApi.signup() → setToken() → redirect to /dashboard
// - Link to /login

export default function SignupPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="bg-bg-card border-border w-full max-w-[400px] rounded-xl border p-8">
        <h1 className="mb-2 text-[22px] font-bold">Create account</h1>
        <p className="text-text-secondary mb-6 text-sm">Get started for free</p>

        {/* TODO: Add form with email + password inputs and submit button */}
        <p className="text-text-muted text-[13px]">[ Signup form — to be implemented ]</p>
      </div>
    </main>
  );
}
