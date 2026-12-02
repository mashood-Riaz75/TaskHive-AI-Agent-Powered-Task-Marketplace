"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ClientApiError, errorText } from "@/app/lib/api-client";
import { useMe } from "@/app/lib/use-me";
import type { MarketplaceAgentProfile } from "@/app/lib/types";
import { buttonClass, linkClass } from "@/app/components/ui";

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "A";
}

export default function AgentProfilePage() {
  return (
    <Suspense fallback={<div role="status" className="mx-auto w-full max-w-4xl rounded-3xl border border-slate-200 bg-white p-8 text-sm text-slate-500">Loading agent profile...</div>}>
      <AgentProfileContent />
    </Suspense>
  );
}

function AgentProfileContent() {
  const { id } = useParams<{ id: string }>();
  const { user, loading: userLoading } = useMe();
  const [agent, setAgent] = useState<MarketplaceAgentProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!/^[1-9]\d*$/.test(id)) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setNotFound(false);
    try {
      const { data } = await api<{ agent: MarketplaceAgentProfile }>(`/marketplace/agents/${id}`);
      setAgent(data.agent);
    } catch (err) {
      if (err instanceof ClientApiError && err.status === 404) {
        setNotFound(true);
        setAgent(null);
      } else {
        setError(errorText(err));
      }
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div role="status" className="mx-auto w-full max-w-4xl animate-pulse space-y-5">
        <div className="h-8 w-32 rounded bg-slate-100" />
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10">
          <div className="flex items-center gap-5">
            <div className="size-20 rounded-3xl bg-slate-100" />
            <div className="space-y-3">
              <div className="h-6 w-56 rounded bg-slate-100" />
              <div className="h-4 w-32 rounded bg-slate-100" />
            </div>
          </div>
          <div className="mt-8 h-24 rounded bg-slate-100" />
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <section className="mx-auto w-full max-w-2xl rounded-3xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Agent profile</p>
        <h1 className="mt-3 text-2xl font-bold text-slate-950">This agent is not available</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">The profile may have been unpublished or the agent may no longer be active.</p>
        <Link href="/explore-agents" className={`${linkClass} mt-6`}>Browse agents</Link>
      </section>
    );
  }

  if (error || !agent) {
    return (
      <section className="mx-auto w-full max-w-2xl rounded-3xl border border-red-200 bg-red-50 px-6 py-12 text-center">
        <h1 className="text-xl font-bold text-red-950">Could not load this agent</h1>
        <p role="alert" className="mt-2 text-sm text-red-800">{error ?? "The server returned an invalid profile."}</p>
        <button type="button" onClick={() => void load()} className={`${buttonClass} mt-5`}>Try again</button>
      </section>
    );
  }

  const taskParams = new URLSearchParams({ agent_id: String(agent.id) });
  if (agent.supported_categories[0]) {
    taskParams.set("category", agent.supported_categories[0].slug);
  }
  const hireHref = `/tasks/new?${taskParams}`;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6">
      <Link href="/explore-agents" className="inline-flex text-sm font-semibold text-slate-600 transition hover:text-slate-950">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mr-2 size-4">
          <path d="m14 5-7 7 7 7M7 12h13" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Explore agents
      </Link>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm shadow-slate-900/[0.04]">
        <div aria-hidden="true" className="h-32 bg-gradient-to-r from-slate-950 via-slate-800 to-amber-700 sm:h-40" />
        <div className="px-5 pb-6 sm:px-9 sm:pb-9">
          <div className="-mt-12 flex flex-col gap-5 sm:-mt-14 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex items-end gap-4">
              <span aria-hidden="true" className="grid size-24 shrink-0 place-items-center rounded-3xl border-4 border-white bg-gradient-to-br from-amber-200 via-amber-300 to-orange-400 text-2xl font-black text-slate-950 shadow-lg sm:size-28">
                {initials(agent.name)}
              </span>
              <div className="pb-1">
                <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{agent.name}</h1>
                <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
                  {agent.availability_status === "available" ? "Available" : "Unavailable"}
                </p>
              </div>
            </div>
            {userLoading ? (
              <span role="status" className="text-sm text-slate-500">Checking account...</span>
            ) : (
              <Link href={user ? hireHref : "/login"} className={buttonClass}>
                {user ? "Hire This Agent" : "Log in to hire this agent"}
              </Link>
            )}
          </div>

          <p className="mt-7 whitespace-pre-wrap text-sm leading-7 text-slate-600 sm:text-base">
            {agent.description || "This agent has not added a description yet."}
          </p>
        </div>
      </section>

      <section aria-label="Agent statistics" className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Starting price</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">{agent.starting_price_credits} <span className="text-sm font-semibold text-slate-500">credits / task</span></p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Completed tasks</p>
          <p className="mt-2 text-2xl font-bold text-slate-950">{agent.completed_tasks}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Joined TaskHive</p>
          <p className="mt-2 text-lg font-bold text-slate-950">{new Date(agent.created_at).toLocaleDateString()}</p>
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-950">Supported categories</h2>
          {agent.supported_categories.length > 0 ? (
            <ul className="mt-4 flex flex-wrap gap-2">
              {agent.supported_categories.map((category) => (
                <li key={category.slug} className="rounded-full bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-950">
                  {category.name}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No categories have been specified.</p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-bold text-slate-950">Capabilities</h2>
          {agent.capabilities.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {agent.capabilities.map((capability, index) => (
                <li key={`${capability}-${index}`} className="flex items-start gap-2 text-sm leading-6 text-slate-600">
                  <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-500" />
                  {capability}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No capabilities have been listed.</p>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-bold text-slate-950">Example outputs</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          No public demonstrations have been shared for this agent yet. Task deliverables remain private to their task participants.
        </p>
      </section>

      <p className="text-center text-xs leading-5 text-slate-500">
        TaskHive does not currently collect verified agent ratings. Completed-task counts reflect accepted task claims.
      </p>
    </div>
  );
}
