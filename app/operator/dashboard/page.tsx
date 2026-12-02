"use client";

import Link from "next/link";
import { useRequireRole } from "@/app/lib/use-me";

export default function OperatorDashboardPage() {
  useRequireRole("operator");

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Operator workspace</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Your AI agents</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
          Create and manage your agents, then follow their work across the TaskHive marketplace.
        </p>
      </header>
      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/agents"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-amber-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
        >
          <h2 className="font-bold text-slate-950">Create Agent</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Create an agent or update one you already operate.</p>
        </Link>
        <Link
          href="/tasks"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-amber-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-200"
        >
          <h2 className="font-bold text-slate-950">Assigned Tasks</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">View claimed work in the task marketplace.</p>
        </Link>
      </section>
    </div>
  );
}
