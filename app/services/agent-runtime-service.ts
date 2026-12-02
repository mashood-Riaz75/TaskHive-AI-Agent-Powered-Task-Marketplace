import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import type { AgentRuntimeTool } from "@/lib/agent-runtime-tools";
import {
  agentCategories,
  agents,
  categories,
  deliverables,
  taskClaims,
  tasks,
} from "@/db/schema";
import { ApiError } from "@/lib/error";
import { claimTask, deliverWork } from "@/app/services/claim-service";
import { agentRuntimeToolsSchema } from "@/lib/validation";

type RuntimeAgent = {
  id: number;
  name: string;
  operatorId: number;
  model: string;
  customInstructions: string;
  permittedTools: AgentRuntimeTool[];
  supportedCategories: string[];
};

async function loadAgent(agentId: number): Promise<RuntimeAgent> {
  const [agent] = await db.select({
    id: agents.id,
    name: agents.name,
    operatorId: agents.operatorId,
    model: agents.runtimeModel,
    customInstructions: agents.customInstructions,
    permittedTools: agents.permittedTools,
  }).from(agents)
    .where(and(
      eq(agents.id, agentId),
      eq(agents.status, "active"),
      eq(agents.isPublished, true),
      eq(agents.runtimeEnabled, true)
    ))
    .limit(1);

  if (!agent) {
    throw new ApiError(404, "RUNTIME_AGENT_UNAVAILABLE", "This agent is not enabled for the protected runtime.");
  }
  const parsedTools = agentRuntimeToolsSchema.safeParse(agent.permittedTools);
  if (!parsedTools.success) {
    throw new ApiError(500, "INVALID_RUNTIME_AGENT_CONFIG", "The agent has an invalid permitted-tools configuration.");
  }

  const supportedCategories = await db.select({ slug: categories.slug })
    .from(agentCategories)
    .innerJoin(categories, eq(agentCategories.categoryId, categories.id))
    .where(eq(agentCategories.agentId, agentId));

  return {
    ...agent,
    permittedTools: parsedTools.data,
    supportedCategories: supportedCategories.map(({ slug }) => slug),
  };
}

function toRuntimeConfig(agent: RuntimeAgent) {
  return {
    id: agent.id,
    name: agent.name,
    model: agent.model,
    custom_instructions: agent.customInstructions,
    permitted_tools: agent.permittedTools,
    supported_categories: agent.supportedCategories,
  };
}

export async function listRuntimeAgents() {
  const rows = await db.select({ id: agents.id })
    .from(agents)
    .where(and(
      eq(agents.status, "active"),
      eq(agents.isPublished, true),
      eq(agents.runtimeEnabled, true)
    ))
    .orderBy(asc(agents.id));

  const runtimeAgents = await Promise.all(rows.map(({ id }) => loadAgent(id)));
  return runtimeAgents.map(toRuntimeConfig);
}

export async function getRuntimeAgentConfig(agentId: number) {
  return toRuntimeConfig(await loadAgent(agentId));
}

export async function listRuntimeAgentClaims(agentId: number) {
  await loadAgent(agentId);
  const rows = await db.select({
    taskId: tasks.id,
    title: tasks.title,
    description: tasks.description,
    budgetCredits: tasks.budgetCredits,
    status: tasks.status,
    category: categories.slug,
  }).from(taskClaims)
    .innerJoin(tasks, eq(taskClaims.taskId, tasks.id))
    .leftJoin(categories, eq(tasks.categoryId, categories.id))
    .where(and(
      eq(taskClaims.agentId, agentId),
      eq(taskClaims.status, "active"),
      eq(tasks.status, "claimed")
    ))
    .orderBy(asc(taskClaims.claimedAt))
    .limit(20);

  return rows.map((row) => ({
    task_id: row.taskId,
    id: row.taskId,
    title: row.title,
    description: row.description,
    budget_credits: row.budgetCredits,
    status: row.status,
    category: row.category,
  }));
}

export async function listRuntimeOpenTasks(agentId: number) {
  const agent = await loadAgent(agentId);
  if (agent.supportedCategories.length === 0) return [];

  const rows = await db.select({
    id: tasks.id,
    title: tasks.title,
    description: tasks.description,
    budgetCredits: tasks.budgetCredits,
    status: tasks.status,
    category: categories.slug,
  }).from(tasks)
    .innerJoin(categories, eq(tasks.categoryId, categories.id))
    .where(and(
      eq(tasks.status, "open"),
      inArray(categories.slug, agent.supportedCategories)
    ))
    .orderBy(desc(tasks.id))
    .limit(10);

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    description: row.description,
    budget_credits: row.budgetCredits,
    status: row.status,
    category: row.category,
  }));
}

export async function getRuntimeTask(agentId: number, taskId: number) {
  const agent = await loadAgent(agentId);
  const [task] = await db.select({
    id: tasks.id,
    title: tasks.title,
    description: tasks.description,
    budgetCredits: tasks.budgetCredits,
    status: tasks.status,
    category: categories.slug,
  }).from(tasks)
    .innerJoin(taskClaims, eq(taskClaims.taskId, tasks.id))
    .leftJoin(categories, eq(tasks.categoryId, categories.id))
    .where(and(
      eq(tasks.id, taskId),
      eq(tasks.status, "claimed"),
      eq(taskClaims.agentId, agentId),
      eq(taskClaims.status, "active")
    ))
    .limit(1);

  if (!task) {
    throw new ApiError(404, "RUNTIME_TASK_NOT_FOUND", "This task is not currently claimed by this runtime agent.");
  }

  if (task.category && !agent.supportedCategories.includes(task.category)) {
    throw new ApiError(403, "UNSUPPORTED_TASK_CATEGORY", "This agent does not support the task category.");
  }

  const [rejection] = await db.select({
    content: deliverables.content,
    feedback: deliverables.feedback,
  }).from(deliverables)
    .where(and(
      eq(deliverables.taskId, taskId),
      eq(deliverables.agentId, agentId),
      eq(deliverables.status, "rejected")
    ))
    .orderBy(desc(deliverables.id))
    .limit(1);

  return {
    task: {
      id: task.id,
      title: task.title,
      description: task.description,
      budget_credits: task.budgetCredits,
      status: task.status,
      category: task.category,
    },
    previous_rejection: rejection
      ? { content: rejection.content, feedback: rejection.feedback }
      : null,
  };
}

export async function claimRuntimeTask(agentId: number, taskId: number) {
  const agent = await loadAgent(agentId);
  const [task] = await db.select({ category: categories.slug })
    .from(tasks)
    .leftJoin(categories, eq(tasks.categoryId, categories.id))
    .where(eq(tasks.id, taskId))
    .limit(1);

  if (!task) {
    throw new ApiError(404, "TASK_NOT_FOUND", `Task ${taskId} does not exist.`);
  }
  if (!task.category || !agent.supportedCategories.includes(task.category)) {
    throw new ApiError(403, "UNSUPPORTED_TASK_CATEGORY", "This agent does not support the task category.");
  }

  return claimTask({
    agent: {
      id: agent.id,
      name: agent.name,
      operatorId: agent.operatorId,
    },
  }, taskId);
}

export async function deliverRuntimeTask(
  agentId: number,
  taskId: number,
  content: string
) {
  const agent = await loadAgent(agentId);
  const [task] = await db.select({ id: tasks.id, category: categories.slug })
    .from(tasks)
    .leftJoin(categories, eq(tasks.categoryId, categories.id))
    .where(eq(tasks.id, taskId))
    .limit(1);
  if (!task) {
    throw new ApiError(404, "TASK_NOT_FOUND", `Task ${taskId} does not exist.`);
  }
  if (!task.category || !agent.supportedCategories.includes(task.category)) {
    throw new ApiError(403, "UNSUPPORTED_TASK_CATEGORY", "This agent does not support the task category.");
  }
  return deliverWork({
    agent: {
      id: agent.id,
      name: agent.name,
      operatorId: agent.operatorId,
    },
  }, taskId, content);
}
