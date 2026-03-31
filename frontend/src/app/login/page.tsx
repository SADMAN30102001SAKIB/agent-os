"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { authApi } from "@/lib/api";
import { isAuthenticated, setToken } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthenticated()) {
      router.replace("/dashboard");
    }
  }, [router]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const data = await authApi.login(email, password);
      setToken(data.token);

      const next =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("next")
          : null;
      const redirectTo = next && next.startsWith("/") ? next : "/dashboard";

      router.replace(redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="bg-bg-card border-border w-full max-w-100 rounded-xl border p-8">
        <h1 className="mb-2 text-[22px] font-bold">Sign in</h1>
        <p className="text-text-secondary mb-6 text-sm">Enter your credentials to continue</p>

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block">
            <span className="text-text-secondary mb-1.5 block text-sm">Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3.5 py-2.5 text-sm outline-none"
              placeholder="you@example.com"
              required
            />
          </label>

          <label className="block">
            <span className="text-text-secondary mb-1.5 block text-sm">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="bg-bg border-border text-text-primary focus:border-accent w-full rounded-sm border px-3.5 py-2.5 text-sm outline-none"
              placeholder="••••••••"
              required
            />
          </label>

          {error ? <p className="text-error text-sm">{error}</p> : null}

          <button
            type="submit"
            disabled={loading}
            className="bg-accent hover:bg-accent-hover inline-flex w-full items-center justify-center rounded-sm px-4 py-2.5 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="text-text-secondary mt-5 text-sm">
          New here?{" "}
          <Link href="/signup" className="text-accent hover:text-accent-hover font-medium">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
