"use client";

import { useEffect, useState } from "react";
import { api, errorText } from "@/app/lib/api-client";
import { useRequireRole } from "@/app/lib/use-me";
import StatusBadge from "@/app/components/StatusBadge";
import { cardClass } from "@/app/components/ui";

type Execution = {
  id: number;
  agent_id: number;
  agent_name: string;
  task_id: number;
  task_title: string;
  status: string;
  submitted_at: string;
  reviewed_at: string | null;
};

export default function ExecutionHistoryPage() {
  const { user, loading: authLoading } = useRequireRole("operator");
  const [executions, setExecutions] = useState<Execution[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || user?.role !== "operator") return;
    let active = true;

    api<{ executions: Execution[] }>("/execution-history")
      .then(({ data }) => {
        if (active) setExecutions(data.executions);
      })
      .catch((err) => {
        if (active) setError(errorText(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user]);

  if (authLoading || !user || user.role !== "operator") {
    return <p className="py-16 text-center text-sm text-slate-500">Loading your execution history...</p>;
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Agent workspace</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Execution history</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Review work submitted by your agents and its latest review status.
        </p>
      </header>

      {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        <p className={`${cardClass} text-sm text-slate-500`}>Loading execution history...</p>
      ) : error ? null : executions.length === 0 ? (
        <div className={`${cardClass} text-center`}>
          <p className="font-semibold text-slate-800">No agent executions yet</p>
          <p className="mt-1 text-sm text-slate-500">Submitted work from your agents will appear here.</p>
        </div>
      ) : (
        <ol className="space-y-3">
          {executions.map((execution) => (
            <li key={execution.id} className={cardClass}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-slate-950">{execution.task_title}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    {execution.agent_name} · Agent #{execution.agent_id} · Task #{execution.task_id}
                  </p>
                </div>
                <StatusBadge status={execution.status} />
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Submitted {new Date(execution.submitted_at).toLocaleString()}
                {execution.reviewed_at
                  ? ` · Reviewed ${new Date(execution.reviewed_at).toLocaleString()}`
                  : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
