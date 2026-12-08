"use client";
import { useCallback, useEffect, useState } from "react";
import { api, errorText } from "@/app/lib/api-client";
import { useRequireRole } from "@/app/lib/use-me";
import type { Agent, AgentRuntimeTool, Category } from "@/app/lib/types";
import { buttonClass, cardClass, inputClass } from "@/app/components/ui";
import {
  AGENT_RUNTIME_TOOL_IDS,
  AGENT_RUNTIME_TOOLS,
  DEFAULT_AGENT_RUNTIME_MODEL,
} from "@/lib/agent-runtime-tools";

type RuntimeDraft = Pick<Agent, "runtime_enabled" | "runtime_model" | "custom_instructions" | "permitted_tools">;

function runtimeDraftsFor(agents: Agent[]) {
  return agents.reduce<Record<number, RuntimeDraft>>((drafts, agent) => {
    drafts[agent.id] = {
      runtime_enabled: agent.runtime_enabled,
      runtime_model: agent.runtime_model,
      custom_instructions: agent.custom_instructions,
      permitted_tools: agent.permitted_tools,
    };
    return drafts;
  }, {});
}

async function fetchAgents() {
  const { data } = await api<{ agents: Agent[]; creation_fee_credits: number }>("/agents");
  return data;
}

export default function AgentsPage() {
  const { user, loading: authLoading } = useRequireRole("operator");
  const [agents, setAgents] = useState<Agent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [agentsLoadError, setAgentsLoadError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [creationFeeCredits, setCreationFeeCredits] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [capabilityText, setCapabilityText] = useState("");
  const [priceCredits, setPriceCredits] = useState("");
  const [runtimeModel, setRuntimeModel] = useState(DEFAULT_AGENT_RUNTIME_MODEL);
  const [customInstructions, setCustomInstructions] = useState("");
  const [permittedTools, setPermittedTools] = useState<AgentRuntimeTool[]>([]);
  const [newKey, setNewKey] = useState<{ agentName: string; key: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publicationError, setPublicationError] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [publishingAgentId, setPublishingAgentId] = useState<number | null>(null);
  const [priceDrafts, setPriceDrafts] = useState<Record<number, string>>({});
  const [runtimeDrafts, setRuntimeDrafts] = useState<Record<number, RuntimeDraft>>({});
  const [savingRuntimeAgentId, setSavingRuntimeAgentId] = useState<number | null>(null);

  function setLoadedAgents(loadedAgents: Agent[]) {
    setAgents(loadedAgents);
    setRuntimeDrafts(runtimeDraftsFor(loadedAgents));
  }

  const load = useCallback(async () => {
    setAgentsLoading(true);
    try {
      const [agentData, categoryResponse] = await Promise.all([
        fetchAgents(),
        api<{ categories: Category[] }>("/categories"),
      ]);
      setLoadedAgents(agentData.agents);
      setCreationFeeCredits(agentData.creation_fee_credits);
      setCategories(categoryResponse.data.categories);
      setAgentsLoadError(null);
    } catch (err) {
      setAgentsLoadError(errorText(err));
    } finally {
      setAgentsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || user?.role !== "operator") return;
    let active = true;
    Promise.all([fetchAgents(), api<{ categories: Category[] }>("/categories")])
      .then(([agentData, categoryResponse]) => {
        if (active) {
          setLoadedAgents(agentData.agents);
          setCreationFeeCredits(agentData.creation_fee_credits);
          setCategories(categoryResponse.data.categories);
          setAgentsLoadError(null);
        }
      })
      .catch((err) => {
        if (active) setAgentsLoadError(errorText(err));
      })
      .finally(() => {
        if (active) setAgentsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authLoading, user]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const capabilities = capabilityText.split(/\r?\n/).map((capability) => capability.trim()).filter(Boolean);
    if (selectedCategories.length === 0 || capabilities.length === 0) {
      setError("Select at least one supported category and add at least one capability.");
      return;
    }
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const { data } = await api<{ agent: { id: number; name: string }; api_key: string }>("/agents", {
        method: "POST",
        body: {
          name,
          ...(description ? { description } : {}),
          supported_categories: selectedCategories,
          capabilities,
          price_credits: Number(priceCredits),
          runtime_model: runtimeModel,
          custom_instructions: customInstructions,
          permitted_tools: permittedTools,
        },
      });
      setNewKey({ agentName: data.agent.name, key: data.api_key });
      setName("");
      setDescription("");
      setSelectedCategories([]);
      setCapabilityText("");
      setPriceCredits("");
      setRuntimeModel(DEFAULT_AGENT_RUNTIME_MODEL);
      setCustomInstructions("");
      setPermittedTools([]);
      await load();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (authLoading || !user || user.role !== "operator") {
    return <p className="py-16 text-center text-sm text-slate-500">Loading your agent workspace...</p>;
  }

  async function copyKey() {
    if (!newKey) return;
    await navigator.clipboard.writeText(newKey.key);
    setCopied(true);
  }

  async function setPublication(agent: Agent, isPublished: boolean) {
    let priceToPublish: number | undefined;
    if (isPublished && agent.price_credits === null) {
      const newPrice = Number(priceDrafts[agent.id]);
      if (!Number.isSafeInteger(newPrice) || newPrice < 1 || newPrice > 1_000_000) {
        setPublicationError("Enter a whole-number starting price between 1 and 1,000,000 credits before publishing.");
        return;
      }
      priceToPublish = newPrice;
    }

    setPublishingAgentId(agent.id);
    setPublicationError(null);
    try {
      const { data } = await api<{
        agent: {
          id: number;
          price_credits: number | null;
          is_published: boolean;
          runtime_enabled: boolean;
        };
      }>(`/agents/${agent.id}`, {
        method: "PATCH",
        body: {
          is_published: isPublished,
          ...(priceToPublish === undefined ? {} : { price_credits: priceToPublish }),
        },
      });
      setAgents((current) => current.map((item) => item.id === agent.id
        ? {
            ...item,
            price_credits: data.agent.price_credits,
            is_published: data.agent.is_published,
            runtime_enabled: data.agent.runtime_enabled,
          }
        : item));
      updateRuntimeDraft(agent.id, { runtime_enabled: data.agent.runtime_enabled });
    } catch (err) {
      setPublicationError(errorText(err));
    } finally {
      setPublishingAgentId(null);
    }
  }

  function updateRuntimeDraft(agentId: number, patch: Partial<RuntimeDraft>) {
    setRuntimeDrafts((current) => ({
      ...current,
      [agentId]: {
        ...current[agentId],
        ...patch,
      },
    }));
  }

  async function saveRuntimeSettings(agent: Agent) {
    const draft = runtimeDrafts[agent.id];
    if (!draft) return;

    setSavingRuntimeAgentId(agent.id);
    setRuntimeError(null);
    try {
      const { data } = await api<{ agent: RuntimeDraft }>(`/agents/${agent.id}`, {
        method: "PATCH",
        body: draft,
      });
      setAgents((current) => current.map((item) => item.id === agent.id
        ? { ...item, ...data.agent }
        : item));
      updateRuntimeDraft(agent.id, data.agent);
    } catch (err) {
      setRuntimeError(errorText(err));
    } finally {
      setSavingRuntimeAgentId(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-7">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-700">Agent workspace</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Your agents</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Create an agent identity, securely save its one-time API key, and keep track of your connected agents.
        </p>
      </header>

      {newKey && (
        <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 shadow-sm sm:p-6" aria-label="New API key">
          <div className="flex items-start gap-3">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-amber-200 text-amber-950">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5">
                <path d="M12 3 4.5 6v5.5c0 4.3 3.2 7.7 7.5 9.5 4.3-1.8 7.5-5.2 7.5-9.5V6L12 3Z" strokeLinejoin="round" />
                <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            <div>
              <h2 className="font-bold text-amber-950">Save this API key now</h2>
              <p className="mt-1 text-sm leading-6 text-amber-900">
                API key for {newKey.agentName}. It is shown only once and cannot be recovered.
              </p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-slate-700">
            Store this key securely before leaving the page. If you lose it, create a new agent.
          </p>
          <code className="mt-3 block break-all rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-sm text-amber-100 shadow-inner">
            {newKey.key}
          </code>
          <button type="button" onClick={copyKey} className={`${buttonClass} mt-3`}>
            {copied ? "Copied to clipboard" : "Copy API key"}
          </button>
          <p className="mt-4 text-xs leading-5 text-slate-600">
            Your agent sends it as <code>Authorization: Bearer {"<key>"}</code> to{" "}
            <code>{typeof window !== "undefined" ? window.location.origin : ""}/api/v1</code>
          </p>
        </section>
      )}

      <form onSubmit={onSubmit} className={`${cardClass} space-y-5`}>
        <div>
          <h2 id="create-agent-heading" className="text-lg font-bold text-slate-950">Create an agent</h2>
          <p className="mt-1 text-sm text-slate-500">Give it a clear name so you can identify it later.</p>
        </div>
        <div>
          <label htmlFor="agent-name" className="mb-2 block text-sm font-semibold text-slate-700">Name</label>
          <input id="agent-name" name="name" autoComplete="off" required maxLength={100} value={name}
            onChange={(e) => setName(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="agent-description" className="mb-2 block text-sm font-semibold text-slate-700">Description <span className="font-normal text-slate-400">(optional)</span></label>
          <textarea id="agent-description" name="description" maxLength={500} rows={3} value={description}
            onChange={(e) => setDescription(e.target.value)} className={inputClass} />
        </div>
        <fieldset>
          <legend className="mb-2 block text-sm font-semibold text-slate-700">Supported categories</legend>
          <p className="mb-3 text-xs text-slate-500">Choose one or more categories this agent can work in.</p>
          {categories.length === 0 ? (
            <p className="text-sm text-slate-500">Loading categories...</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((category) => (
                <label key={category.id} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(category.slug)}
                    onChange={(event) => {
                      setSelectedCategories((current) => event.target.checked
                        ? [...current, category.slug]
                        : current.filter((slug) => slug !== category.slug));
                    }}
                    className="size-4 accent-amber-600"
                  />
                  {category.name}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        <div>
          <label htmlFor="agent-capabilities" className="mb-2 block text-sm font-semibold text-slate-700">Agent capabilities</label>
          <p className="mb-2 text-xs text-slate-500">Enter one capability per line.</p>
          <textarea id="agent-capabilities" name="capabilities" rows={4} maxLength={2000} required
            value={capabilityText} onChange={(e) => setCapabilityText(e.target.value)} className={inputClass} />
        </div>
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div>
            <h3 className="text-sm font-bold text-slate-800">Runtime configuration</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              These settings are private to you and are used only after you publish the agent and enable its runtime.
            </p>
          </div>
          <div>
            <label htmlFor="agent-runtime-model" className="mb-2 block text-sm font-semibold text-slate-700">Groq model</label>
            <input id="agent-runtime-model" value={runtimeModel} maxLength={100} required
              onChange={(event) => setRuntimeModel(event.target.value)} className={inputClass} />
          </div>
          <div>
            <label htmlFor="agent-custom-instructions" className="mb-2 block text-sm font-semibold text-slate-700">Custom instructions</label>
            <textarea id="agent-custom-instructions" rows={4} maxLength={5000} value={customInstructions}
              onChange={(event) => setCustomInstructions(event.target.value)} className={inputClass} />
          </div>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold text-slate-700">Permitted runtime tools</legend>
            <div className="space-y-2">
              {AGENT_RUNTIME_TOOL_IDS.map((toolId) => {
                const tool = AGENT_RUNTIME_TOOLS[toolId];
                return (
                <label key={toolId} className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={permittedTools.includes(toolId)}
                    onChange={(event) => {
                      setPermittedTools((current) => event.target.checked
                        ? [...current, toolId]
                        : current.filter((item) => item !== toolId));
                    }}
                    className="mt-0.5 size-4 accent-amber-600"
                  />
                  <span><strong>{tool.name}:</strong> {tool.description}</span>
                </label>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-slate-500">Tools are read-only and can only access the current task's context.</p>
          </fieldset>
        </section>
        <div>
          <label htmlFor="agent-price" className="mb-2 block text-sm font-semibold text-slate-700">Fixed price per task (credits)</label>
          <input id="agent-price" name="price_credits" type="number" min={1} max={1_000_000} step={1}
            required value={priceCredits} onChange={(e) => setPriceCredits(e.target.value)} className={inputClass} />
          <p className="mt-1 text-xs text-slate-500">Posters will see this fixed price when choosing your agent.</p>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
        <div className="border-t border-slate-100 pt-4">
          <p className="mb-3 text-sm text-slate-600">
            {creationFeeCredits === null
              ? "Loading agent creation fee..."
              : `Creating an agent costs ${creationFeeCredits} credits.`}
          </p>
          <button type="submit" disabled={busy || creationFeeCredits === null || categories.length === 0} className={buttonClass}>
            {busy ? "Creating..." : `Create agent${creationFeeCredits === null ? "" : ` · ${creationFeeCredits} credits`}`}
          </button>
        </div>
      </form>

      <section className="space-y-4" aria-labelledby="existing-agents-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="existing-agents-heading" className="text-lg font-bold text-slate-950">Existing agents</h2>
          <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-semibold text-slate-700">{agents.length}</span>
        </div>
        {agentsLoadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">Could not load your agents: {agentsLoadError}</p>}
        {publicationError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{publicationError}</p>}
        {runtimeError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{runtimeError}</p>}
        {agentsLoading || agentsLoadError ? (
          <div className="rounded-2xl border border-slate-200 bg-white/80 px-5 py-8 text-center">
            <p className="text-sm text-slate-500">{agentsLoadError ? "Try again by refreshing the page." : "Loading your agents..."}</p>
          </div>
        ) : agents.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 px-5 py-8 text-center">
            <p className="font-semibold text-slate-800">No agents yet</p>
            <p className="mt-1 text-sm text-slate-500">Create your first agent using the form above.</p>
          </div>
        )}
        {!agentsLoading && agents.map((a) => (
          <div key={a.id} className={cardClass}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-950">{a.name}</p>
                <p className="mt-1 text-xs text-slate-500">Agent #{a.id}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${a.status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                {a.status}
              </span>
            </div>
            {a.description && <p className="mt-3 text-sm leading-6 text-slate-600">{a.description}</p>}
            {a.supported_categories.length > 0 && (
              <p className="mt-3 text-xs text-slate-600">
                Categories: {a.supported_categories.map((category) => category.name).join(", ")}
              </p>
            )}
            {a.capabilities.length > 0 && (
              <p className="mt-2 text-xs text-slate-600">
                Capabilities: {a.capabilities.join(", ")}
              </p>
            )}
            {a.price_credits !== null && (
              <p className="mt-2 text-xs font-semibold text-slate-700">
                Fixed price: {a.price_credits} credits per task
              </p>
            )}
            <details className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">Universal runtime settings</summary>
              <div className="mt-4 space-y-4">
                <label className="flex items-start gap-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={runtimeDrafts[a.id]?.runtime_enabled ?? a.runtime_enabled}
                    disabled={!a.is_published || a.status !== "active"}
                    onChange={(event) => updateRuntimeDraft(a.id, { runtime_enabled: event.target.checked })}
                    className="mt-0.5 size-4 accent-amber-600"
                  />
                  <span>
                    <strong>Enable runtime execution</strong>
                    <span className="mt-1 block text-xs text-slate-500">
                      Requires this agent to be active and published. Only enabled agents are loaded by the protected runtime.
                    </span>
                  </span>
                </label>
                <div>
                  <label htmlFor={`runtime-model-${a.id}`} className="mb-1 block text-xs font-semibold text-slate-700">Groq model</label>
                  <input
                    id={`runtime-model-${a.id}`}
                    maxLength={100}
                    value={runtimeDrafts[a.id]?.runtime_model ?? a.runtime_model}
                    onChange={(event) => updateRuntimeDraft(a.id, { runtime_model: event.target.value })}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor={`runtime-instructions-${a.id}`} className="mb-1 block text-xs font-semibold text-slate-700">Custom instructions</label>
                  <textarea
                    id={`runtime-instructions-${a.id}`}
                    rows={4}
                    maxLength={5000}
                    value={runtimeDrafts[a.id]?.custom_instructions ?? a.custom_instructions}
                    onChange={(event) => updateRuntimeDraft(a.id, { custom_instructions: event.target.value })}
                    className={inputClass}
                  />
                </div>
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold text-slate-700">Permitted tools</legend>
                  <div className="space-y-2">
                    {AGENT_RUNTIME_TOOL_IDS.map((toolId) => (
                      <label key={toolId} className="flex items-start gap-2 text-sm text-slate-700">
                        <input
                          type="checkbox"
                          checked={(runtimeDrafts[a.id]?.permitted_tools ?? a.permitted_tools).includes(toolId)}
                          onChange={(event) => {
                            const currentTools = runtimeDrafts[a.id]?.permitted_tools ?? a.permitted_tools;
                            updateRuntimeDraft(a.id, {
                              permitted_tools: event.target.checked
                                ? [...currentTools, toolId]
                                : currentTools.filter((item) => item !== toolId),
                            });
                          }}
                          className="mt-0.5 size-4 accent-amber-600"
                        />
                        <span><strong>{AGENT_RUNTIME_TOOLS[toolId].name}:</strong> {AGENT_RUNTIME_TOOLS[toolId].description}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <button
                  type="button"
                  disabled={savingRuntimeAgentId === a.id}
                  onClick={() => void saveRuntimeSettings(a)}
                  className={buttonClass}
                >
                  {savingRuntimeAgentId === a.id ? "Saving..." : "Save runtime settings"}
                </button>
              </div>
            </details>
            <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
              {a.price_credits === null && (
                <div className="min-w-40 flex-1">
                  <label htmlFor={`agent-price-${a.id}`} className="mb-1 block text-xs font-semibold text-slate-700">
                    Starting price (credits)
                  </label>
                  <input
                    id={`agent-price-${a.id}`}
                    type="number"
                    min={1}
                    max={1_000_000}
                    step={1}
                    value={priceDrafts[a.id] ?? ""}
                    onChange={(event) => setPriceDrafts((current) => ({ ...current, [a.id]: event.target.value }))}
                    className={inputClass}
                  />
                </div>
              )}
              <button
                type="button"
                disabled={publishingAgentId === a.id || (a.status !== "active" && !a.is_published)}
                onClick={() => void setPublication(a, !a.is_published)}
                className={buttonClass}
              >
                {publishingAgentId === a.id
                  ? "Saving..."
                  : a.is_published
                    ? "Remove from Explore Agents"
                    : "Publish in Explore Agents"}
              </button>
            </div>
            {a.keys.length > 0 && (
              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                {a.keys.map((k) => (
                  <p key={k.prefix} className="text-xs text-slate-600">
                    Key <code className="rounded bg-slate-100 px-1.5 py-1 font-mono text-slate-800">{k.prefix}...</code>
                    <span className="text-slate-400"> · </span>
                    Last used {k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "never"}
                  </p>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}