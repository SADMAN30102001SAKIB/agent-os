"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";
import { ThemeToggle } from "./ThemeToggle";
import { Bot } from "lucide-react";
import { clearToken, isAuthenticated } from "@/lib/auth";

const AUTH_EVENT = "agentos-auth-changed";

function subscribeAuth(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const handler = () => onStoreChange();
  window.addEventListener("storage", handler);
  window.addEventListener(AUTH_EVENT, handler);

  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(AUTH_EVENT, handler);
  };
}

function getAuthSnapshot(): boolean {
  return isAuthenticated();
}

function getAuthServerSnapshot(): boolean {
  return false;
}

export function Navbar() {
  const router = useRouter();
  const pathname = usePathname();
  const authed = useSyncExternalStore(subscribeAuth, getAuthSnapshot, getAuthServerSnapshot);

  const isFullscreenChatRoute = Boolean(pathname?.startsWith("/chat"));

  const showSignOut = useMemo(() => {
    if (!pathname) return false;
    if (!authed) return false;
    return pathname !== "/login" && pathname !== "/signup";
  }, [authed, pathname]);

  function onSignOut() {
    clearToken();
    router.replace("/login");
  }

  if (isFullscreenChatRoute) {
    return null;
  }

  return (
    <nav className="border-border bg-bg/80 sticky top-0 z-50 w-full border-b backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-275 items-center justify-between px-4 sm:h-16 sm:px-6">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 transition-opacity hover:opacity-80"
        >
          <div className="bg-accent flex h-8 w-8 items-center justify-center rounded-lg text-white">
            <Bot size={20} />
          </div>
          <span className="hidden text-base font-bold tracking-tight min-[360px]:inline sm:text-lg">
            AgentOS
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-4">
          {showSignOut ? (
            <button
              onClick={onSignOut}
              className="border-border text-text-secondary hover:text-text-primary cursor-pointer rounded-sm border px-3 py-1.5 text-sm"
            >
              Sign out
            </button>
          ) : null}
          <ThemeToggle />
        </div>
      </div>
    </nav>
  );
}
