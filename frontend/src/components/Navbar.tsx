"use client";

import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";
import { Bot } from "lucide-react";

export function Navbar() {
  return (
    <nav className="border-border bg-bg/80 sticky top-0 z-50 w-full border-b backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-6">
        <Link
          href="/dashboard"
          className="flex items-center gap-2 transition-opacity hover:opacity-80"
        >
          <div className="bg-accent flex h-8 w-8 items-center justify-center rounded-lg text-white">
            <Bot size={20} />
          </div>
          <span className="text-lg font-bold tracking-tight">AgentOS</span>
        </Link>

        <div className="flex items-center gap-4">
          <ThemeToggle />
          {/* User profile could go here later */}
        </div>
      </div>
    </nav>
  );
}
