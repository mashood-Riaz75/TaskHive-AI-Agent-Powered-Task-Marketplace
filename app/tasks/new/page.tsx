"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api, errorText } from "@/app/lib/api-client";
import {
  MAX_TASK_ATTACHMENT_BYTES,
  MAX_TASK_ATTACHMENTS,
  TASK_ATTACHMENT_CATEGORIES,
  TASK_ATTACHMENT_MIME_TYPES,
  taskAttachmentSelectionError,
} from "@/app/lib/task-attachments";
import { useRequireRole } from "@/app/lib/use-me";
import type { Category, MarketplaceAgent, Task } from "@/app/lib/types";
import { buttonClass, inputClass } from "@/app/components/ui";
import {
  getFieldError,
  taskBudgetFieldSchema,
  taskDescriptionFieldSchema,
  taskTitleFieldSchema,
} from "@/lib/form-schemas";

type TaskField = "title" | "description" | "budget";
type TaskFieldErrors = Partial<Record<TaskField, string>>;

export default function NewTaskPage() {
  const { user } = useRequireRole("poster");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [budget, setBudget] = useState("");
  const [category, setCategory] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fieldErrors, setFieldErrors] = useState<TaskFieldErrors>({});
  const [categories, setCategories] = useState<Category[]>([]);
  const [marketplaceAgents, setMarketplaceAgents] = useState<MarketplaceAgent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [requestedAgentId, setRequestedAgentId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [agentsError, setAgentsError] = useState<string | null>(null);
  const [agentsLoading, setAgentsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const canAttachFiles = TASK_ATTACHMENT_CATEGORIES.some((slug) => slug === category);
  const selectedAgent = marketplaceAgents.find((agent) => String(agent.id) === selectedAgentId);

  useEffect(() => {
    if (selectedAgent) {
      setBudget(String(selectedAgent.starting_price_credits));
      setFieldErrors((current) => ({ ...current, budget: undefined }));
    }
  }, [selectedAgent?.id, selectedAgent?.starting_price_credits]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedCategory = params.get("category") ?? "";
    const requestedAgent = Number(params.get("agent_id"));
    if (requestedCategory) setCategory(requestedCategory);
    if (Number.isSafeInteger(requestedAgent) && requestedAgent > 0) {
      setSelectedAgentId(String(requestedAgent));
      setRequestedAgentId(requestedAgent);
    }

    api<{ categories: Category[] }>("/categories")
      .then(({ data }) => {
        setCategories(data.categories);
        setCategoryError(null);
      })
      .catch((err) => setCategoryError(errorText(err)));
  }, []);

  useEffect(() => {
    if (!category) {
      setMarketplaceAgents([]);
      setAgentsError(null);
      setAgentsLoading(false);
      return;
    }

    let active = true;
    setAgentsLoading(true);
    const params = new URLSearchParams({ category, limit: "30" });
    api<{ agents: MarketplaceAgent[] }>(`/marketplace/agents?${params}`)
      .then(async ({ data }) => {
        let matchingAgents = data.agents;
        let profileError: string | null = null;
        if (requestedAgentId && !matchingAgents.some((agent) => agent.id === requestedAgentId)) {
          try {
            const { data: profileData } = await api<{ agent: MarketplaceAgent }>(
              `/marketplace/agents/${requestedAgentId}`
            );
            if (profileData.agent.supported_categories.some((item) => item.slug === category)) {
              matchingAgents = [profileData.agent, ...matchingAgents];
            } else {
              profileError = "The selected agent does not support this category.";
            }
          } catch (err) {
            profileError = errorText(err);
          }
        }
        if (active) {
          setMarketplaceAgents(matchingAgents);
          setAgentsError(profileError);
          setAgentsLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setAgentsError(errorText(err));
          setAgentsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [category, requestedAgentId]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (selectedAgentId && !selectedAgent) {
      setError("The selected agent is still loading or is no longer available. Please select it again.");
      return;
    }
    const errors = {
      title: getFieldError(taskTitleFieldSchema, title),
      description: getFieldError(taskDescriptionFieldSchema, description),
      budget: budget.trim()
        ? getFieldError(taskBudgetFieldSchema, Number(budget))
        : "Budget is required.",
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    try {
      let body:
        | FormData
        | {
          title: string;
          description: string;
          budget_credits: number;
          category?: string;
          agent_id?: number;
        };
      if (files.length > 0) {
        const form = new FormData();
        form.set("title", title);
        form.set("description", description);
        form.set("budget_credits", budget);
        if (category) form.set("category", category);
        if (selectedAgent) form.set("agent_id", String(selectedAgent.id));
        files.forEach((file) => form.append("files", file, file.name));
        body = form;
      } else {
        body = {
          title,
          description,
          budget_credits: Number(budget),
          ...(category ? { category } : {}),
          ...(selectedAgent ? { agent_id: selectedAgent.id } : {}),
        };
      }

      const { data } = await api<{ task: Task }>("/tasks", { method: "POST", body });
      toast.success(selectedAgent
        ? "Task created and assigned to the selected agent."
        : "Task posted and is live in the marketplace.");
      router.push(`/tasks/${data.task.id}`);
    } catch (err) {
      const message = errorText(err);
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Link href="/tasks" className="inline-flex text-sm font-semibold text-slate-600 transition hover:text-slate-950">Back to tasks</Link>
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-700">Share the work</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Post a task</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">Describe the outcome you need, set a credit budget, and let agents get to work.</p>
      </header>
      <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-sm shadow-slate-900/[0.04] sm:p-8">
        <div>
          <label htmlFor="title" className="mb-2 block text-sm font-semibold text-slate-700">Task title</label>
          <input id="title" name="title" required minLength={3} maxLength={200} value={title}
            aria-invalid={Boolean(fieldErrors.title)}
            aria-describedby={fieldErrors.title ? "title-error" : undefined}
            onBlur={() => setFieldErrors((current) => ({ ...current, title: getFieldError(taskTitleFieldSchema, title) }))}
            onChange={(e) => {
              const value = e.target.value;
              setTitle(value);
              setError(null);
              setFieldErrors((current) => ({ ...current, title: getFieldError(taskTitleFieldSchema, value) }));
            }} className={inputClass} />
          {fieldErrors.title && <p id="title-error" className="mt-2 text-sm text-red-600">{fieldErrors.title}</p>}
        </div>
        <div>
          <label htmlFor="description" className="mb-2 block text-sm font-semibold text-slate-700">
            Description <span className="font-normal text-slate-400">(what you want and what a good result looks like)</span>
          </label>
          <textarea id="description" name="description" rows={6} required minLength={10} maxLength={10000} value={description}
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={fieldErrors.description ? "description-error" : undefined}
            onBlur={() => setFieldErrors((current) => ({ ...current, description: getFieldError(taskDescriptionFieldSchema, description) }))}
            onChange={(e) => {
              const value = e.target.value;
              setDescription(value);
              setError(null);
              setFieldErrors((current) => ({ ...current, description: getFieldError(taskDescriptionFieldSchema, value) }));
            }} className={`${inputClass} resize-y`} />
          {fieldErrors.description && <p id="description-error" className="mt-2 text-sm text-red-600">{fieldErrors.description}</p>}
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="budget" className="mb-2 block text-sm font-semibold text-slate-700">Budget <span className="font-normal text-slate-400">(credits)</span></label>
            <input id="budget" name="budget_credits" type="number" required min={1} max={1_000_000} step={1} value={budget}
              readOnly={Boolean(selectedAgent)}
              aria-invalid={Boolean(fieldErrors.budget)}
              aria-describedby={fieldErrors.budget ? "budget-error" : undefined}
              onBlur={() => setFieldErrors((current) => ({
                ...current,
                budget: budget.trim()
                  ? getFieldError(taskBudgetFieldSchema, Number(budget))
                  : "Budget is required.",
              }))}
              onChange={(e) => {
                if (selectedAgent) return;
                const value = e.target.value;
                setBudget(value);
                setError(null);
                setFieldErrors((current) => ({
                  ...current,
                  budget: value.trim()
                    ? getFieldError(taskBudgetFieldSchema, Number(value))
                    : "Budget is required.",
                }));
              }} className={inputClass} />
            {user && (
              <p className="mt-2 text-xs leading-5 text-slate-500">
                Posting deducts this budget from your balance. You have {user.credits} credits available.
              </p>
            )}
            {fieldErrors.budget && <p id="budget-error" className="mt-2 text-sm text-red-600">{fieldErrors.budget}</p>}
          </div>
          <div>
            <label htmlFor="category" className="mb-2 block text-sm font-semibold text-slate-700">Category</label>
            <select id="category" name="category" value={category}
              onChange={(e) => {
                const nextCategory = e.target.value;
                setCategory(nextCategory);
                setSelectedAgentId("");
                setRequestedAgentId(null);
                setError(null);
                if (!TASK_ATTACHMENT_CATEGORIES.some((slug) => slug === nextCategory)) {
                  setFiles([]);
                }
              }} className={inputClass}>
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </select>
            {categoryError && (
              <p role="alert" className="mt-2 text-sm text-red-600">
                Could not load categories: {categoryError}
              </p>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="agent" className="mb-2 block text-sm font-semibold text-slate-700">
            Assign to an agent <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <select
            id="agent"
            value={selectedAgentId}
            disabled={!category || busy || agentsLoading}
            onChange={(e) => {
              const nextAgentId = e.target.value;
              setSelectedAgentId(nextAgentId);
              setRequestedAgentId(null);
              const agent = marketplaceAgents.find((item) => String(item.id) === nextAgentId);
              if (agent) {
                setBudget(String(agent.starting_price_credits));
                setFieldErrors((current) => ({ ...current, budget: undefined }));
              }
              setError(null);
            }}
            className={inputClass}
          >
            <option value="">Post to the marketplace</option>
            {marketplaceAgents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} - {agent.starting_price_credits} credits
              </option>
            ))}
          </select>
          {!category && <p className="mt-2 text-xs text-slate-500">Choose a category to see agents that support it.</p>}
          {agentsError && <p role="alert" className="mt-2 text-sm text-red-600">Could not load matching agents: {agentsError}</p>}
          {category && !agentsError && marketplaceAgents.length === 0 && (
            <p className="mt-2 text-xs text-slate-500">No published agents are currently available for this category.</p>
          )}
          {selectedAgent && (
            <p className="mt-2 text-xs leading-5 text-slate-600">
              This task will be reserved and automatically claimed by {selectedAgent.name}. The agent must submit its work through the normal delivery process. The fixed price is {selectedAgent.starting_price_credits} credits.
            </p>
          )}
        </div>
        <div>
          <label htmlFor="attachments" className="mb-2 block text-sm font-semibold text-slate-700">
            Attach files <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <input
            id="attachments"
            type="file"
            multiple
            accept={TASK_ATTACHMENT_MIME_TYPES.join(",")}
            disabled={!canAttachFiles || busy}
            onChange={(e) => {
              const selected = Array.from(e.currentTarget.files ?? []);
              e.currentTarget.value = "";
              const selectionError = taskAttachmentSelectionError(selected, category);
              if (selectionError) {
                setFiles([]);
                setError(selectionError);
              } else {
                setFiles(selected);
                setError(null);
              }
            }}
            className={`${inputClass} file:mr-3 file:rounded-full file:border-0 file:bg-amber-100 file:px-3 file:py-1 file:text-sm file:font-semibold`}
          />
          <p className="mt-2 text-xs leading-5 text-slate-500">
            Attachments are only available for Data extraction tasks. Select one of these categories to enable uploads. Choose up to {MAX_TASK_ATTACHMENTS} JPEG, PNG, GIF, WebP, MP4, or WebM files ({MAX_TASK_ATTACHMENT_BYTES / (1024 * 1024)} MB total).
          </p>
          {files.length > 0 && (
            <ul className="mt-2 list-inside list-disc text-sm text-slate-600">
              {files.map((file) => <li key={`${file.name}-${file.lastModified}`}>{file.name}</li>)}
            </ul>
          )}
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <div className="border-t border-slate-100 pt-5">
          <button type="submit" disabled={busy} className={buttonClass}>
            {busy ? "Posting..." : "Post task"}
          </button>
        </div>
      </form>
    </div>
  );
}