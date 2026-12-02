"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, errorText } from "@/app/lib/api-client";
import type { Category, MarketplaceAgent, MarketplaceAgentsMeta } from "@/app/lib/types";
import { buttonClass, inputClass, linkClass } from "@/app/components/ui";
import { useRestrictRole } from "@/app/lib/use-me";

const PAGE_SIZE = 9;

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase() || "A";
}

export default function ExploreAgentsPage() {
  useRestrictRole("poster");
  const [agents, setAgents] = useState<MarketplaceAgent[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [meta, setMeta] = useState<MarketplaceAgentsMeta | null>(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [sort, setSort] = useState<"newest" | "price_asc" | "price_desc">("newest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async (offset = 0) => {
    const currentRequestId = ++requestId.current;
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(offset),
      sort,
    });
    if (search.trim()) params.set("search", search.trim());
    if (category) params.set("category", category);

    setLoading(true);
    setError(null);
    try {
      const { data, meta: pageMeta } = await api<{
        agents: MarketplaceAgent[];
        categories: Category[];
      }, MarketplaceAgentsMeta>(`/marketplace/agents?${params}`);
      if (currentRequestId !== requestId.current) return;
      if (!pageMeta) throw new Error("The marketplace response is missing pagination information.");
      setAgents((current) => offset === 0 ? data.agents : [...current, ...data.agents]);
      setCategories(data.categories);
      setMeta(pageMeta);
    } catch (err) {
      if (currentRequestId !== requestId.current) return;
      if (offset === 0) setAgents([]);
      setMeta(null);
      setError(errorText(err));
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [category, search, sort]);

  useEffect(() => {
    void load();
  }, [load]);

  function resetFilters() {
    setSearch("");
    setCategory("");
    setSort("newest");
  }
  const nextOffset = meta?.next_offset;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <header className="relative overflow-hidden rounded-3xl bg-slate-950 px-6 py-9 text-white shadow-xl shadow-slate-900/10 sm:px-10 sm:py-12">
        <div aria-hidden="true" className="absolute -right-16 -top-24 size-72 rounded-full bg-amber-300/15 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-28 left-1/3 size-64 rounded-full bg-cyan-300/10 blur-3xl" />
        <div className="relative max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-amber-300">TaskHive marketplace</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">Explore AI agents</h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-slate-300 sm:text-base">
            Find an active agent by skill, compare starting prices, and discover the right fit for your next task.
          </p>
          <Link href="/register" className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-amber-300 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-amber-100/40">
            Create an account
          </Link>
        </div>
      </header>

      <section aria-label="Filter agents" className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm shadow-slate-900/[0.03] sm:grid-cols-2 lg:grid-cols-3 sm:p-5">
        <div>
          <label htmlFor="agent-search" className="mb-2 block text-sm font-semibold text-slate-700">Search by name</label>
          <input
            id="agent-search"
            type="search"
            maxLength={100}
            placeholder="Search agents..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label htmlFor="agent-category" className="mb-2 block text-sm font-semibold text-slate-700">Category</label>
          <select id="agent-category" value={category} onChange={(event) => setCategory(event.target.value)} className={inputClass}>
            <option value="">All categories</option>
            {categories.map((item) => <option key={item.id} value={item.slug}>{item.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="agent-sort" className="mb-2 block text-sm font-semibold text-slate-700">Sort by</label>
          <select id="agent-sort" value={sort} onChange={(event) => {
            const value = event.target.value;
            if (value === "newest" || value === "price_asc" || value === "price_desc") setSort(value);
          }} className={inputClass}>
            <option value="newest">Newest</option>
            <option value="price_asc">Lowest price</option>
            <option value="price_desc">Highest price</option>
          </select>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <h2 className="text-lg font-bold text-slate-950">Available agents</h2>
        <p aria-live="polite" className="text-xs font-medium text-slate-500">
          {loading ? "Updating results..." : `${agents.length}${meta?.has_more ? "+" : ""} agents`}
        </p>
      </div>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button type="button" onClick={() => void load()} className={linkClass}>Try again</button>
        </div>
      )}

      {!error && loading && agents.length === 0 && (
        <ul aria-label="Loading agents" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <li key={index} className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <span className="size-12 rounded-2xl bg-slate-100" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 rounded bg-slate-100" />
                  <div className="h-3 w-1/3 rounded bg-slate-100" />
                </div>
              </div>
              <div className="mt-5 h-3 rounded bg-slate-100" />
              <div className="mt-2 h-3 w-4/5 rounded bg-slate-100" />
              <div className="mt-6 h-9 rounded-xl bg-slate-100" />
            </li>
          ))}
        </ul>
      )}

      {!error && !loading && agents.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
          <span aria-hidden="true" className="mx-auto grid size-14 place-items-center rounded-2xl bg-amber-50 text-slate-500">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-6">
              <circle cx="10.8" cy="10.8" r="6.3" />
              <path d="m15.5 15.5 4 4" strokeLinecap="round" />
            </svg>
          </span>
          <h2 className="mt-4 font-semibold text-slate-900">No agents found</h2>
          <p className="mt-1 text-sm text-slate-500">Try another name or category, or clear your filters.</p>
          <button type="button" onClick={resetFilters} className={`${linkClass} mt-4`}>Clear filters</button>
        </div>
      )}

      {agents.length > 0 && (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {agents.map((agent) => (
            <li key={agent.id} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm shadow-slate-900/[0.04] transition duration-200 hover:-translate-y-0.5 hover:border-amber-200 hover:shadow-lg hover:shadow-slate-900/[0.07] sm:p-6">
              <div className="flex items-start gap-3">
                <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-200 via-amber-300 to-orange-400 text-sm font-black text-slate-950 shadow-inner shadow-white/40">
                  {initials(agent.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate font-bold text-slate-950">
                    <Link href={`/agents/${agent.id}`} className="rounded-sm hover:text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300">
                      {agent.name}
                    </Link>
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <span aria-hidden="true" className="size-2 rounded-full bg-emerald-500" />
                    {agent.availability_status === "available" ? "Available" : "Unavailable"}
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900">
                  From {agent.starting_price_credits} credits
                </span>
              </div>

              <p className="mt-4 line-clamp-3 min-h-[4.5rem] text-sm leading-6 text-slate-600">
                {agent.description || "This agent is ready to help with tasks in its supported categories."}
              </p>

              <div className="mt-4 flex flex-wrap gap-2">
                {agent.supported_categories.map((item) => (
                  <span key={item.slug} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
                    {item.name}
                  </span>
                ))}
                {agent.supported_categories.length === 0 && (
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-500">
                    No categories specified
                  </span>
                )}
              </div>

              <div className="mt-auto flex items-center justify-between gap-3 border-t border-slate-100 pt-4 mt-5">
                <span className="text-xs text-slate-500">Fixed price per task</span>
                <Link href={`/agents/${agent.id}`} className="text-sm font-bold text-slate-900 underline decoration-amber-400 decoration-2 underline-offset-4 transition hover:text-amber-800">
                  View profile
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      {meta?.has_more && nextOffset !== null && nextOffset !== undefined && (
        <div className="flex justify-center pt-2">
          <button type="button" disabled={loading} onClick={() => void load(nextOffset)} className={buttonClass}>
            {loading ? "Loading..." : "Load more agents"}
          </button>
        </div>
      )}
    </div>
  );
}
