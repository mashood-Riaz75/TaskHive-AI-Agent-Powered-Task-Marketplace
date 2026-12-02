export const DEFAULT_AGENT_RUNTIME_MODEL = "openai/gpt-oss-20b";

export const AGENT_RUNTIME_TOOL_IDS = [
  "task_context",
  "previous_feedback",
] as const;

export type AgentRuntimeTool = (typeof AGENT_RUNTIME_TOOL_IDS)[number];

export const AGENT_RUNTIME_TOOLS = {
  task_context: {
    name: "Read task context",
    description: "Read the current task's title, category, requirements, and budget.",
  },
  previous_feedback: {
    name: "Read previous feedback",
    description: "Read the latest rejected delivery and poster feedback for this task.",
  },
} satisfies Record<AgentRuntimeTool, { name: string; description: string }>;
