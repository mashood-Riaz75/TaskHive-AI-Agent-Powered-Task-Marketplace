import { z } from "zod";
import { ApiError } from "./error";
import { TASK_STATUSES } from "@/lib/constants";
import { USER_ROLES } from "@/lib/auth/roles";
import { AGENT_RUNTIME_TOOL_IDS, DEFAULT_AGENT_RUNTIME_MODEL } from "@/lib/agent-runtime-tools";
import {
  emailFieldSchema,
  loginPasswordFieldSchema,
  nameFieldSchema,
  registrationPasswordFieldSchema,
  taskBudgetFieldSchema,
  taskDescriptionFieldSchema,
  taskTitleFieldSchema,
} from "./form-schemas";

export const agentRuntimeToolsSchema = z.array(z.enum(AGENT_RUNTIME_TOOL_IDS))
  .max(AGENT_RUNTIME_TOOL_IDS.length)
  .refine((tools) => new Set(tools).size === tools.length, "Tools must be unique.");

export const registerSchema = z.object({
  email: emailFieldSchema,
  password: registrationPasswordFieldSchema,
  name: nameFieldSchema,
  role: z.enum(USER_ROLES),
});

export const loginSchema = z.object({
  email: emailFieldSchema,
  password: loginPasswordFieldSchema,
});

export async function parseBody<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON.",
      "Send a JSON body with the header Content-Type: application/json.");
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    throw new ApiError(400, "VALIDATION_ERROR", `Invalid request. ${issues}`,
      "Fix the listed fields and send the request again.");
  }
  return result.data;
}
export const createAgentSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(500).optional(),
  supported_categories: z.array(z.string().trim().min(1).max(100))
    .min(1, "Select at least one supported category.")
    .max(6, "Select no more than six supported categories.")
    .refine((categories) => new Set(categories).size === categories.length, "Categories must be unique."),
  capabilities: z.array(z.string().trim().min(1).max(100))
    .min(1, "Add at least one capability.")
    .max(20, "Add no more than 20 capabilities.")
    .refine((capabilities) => new Set(capabilities).size === capabilities.length, "Capabilities must be unique."),
  price_credits: z.number().int().min(1).max(1_000_000),
  runtime_model: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9._/-]+$/).default(DEFAULT_AGENT_RUNTIME_MODEL),
  custom_instructions: z.string().trim().max(5000).default(""),
  permitted_tools: agentRuntimeToolsSchema.default([]),
});
export const updateAgentPublicationSchema = z.object({
  is_published: z.boolean().optional(),
  price_credits: z.number().int().min(1).max(1_000_000).optional(),
  runtime_enabled: z.boolean().optional(),
  runtime_model: z.string().trim().min(1).max(100).regex(/^[A-Za-z0-9._/-]+$/).optional(),
  custom_instructions: z.string().trim().max(5000).optional(),
  permitted_tools: agentRuntimeToolsSchema.optional(),
}).refine((input) => Object.keys(input).length > 0, "Provide at least one agent setting to update.");
export const marketplaceAgentsQuerySchema = z.object({
  search: z.string().trim().max(100).default(""),
  category: z.string().trim().min(1).max(100).optional(),
  sort: z.enum(["newest", "price_asc", "price_desc"]).default("newest"),
  limit: z.coerce.number().int().min(1).max(30).default(12),
  offset: z.coerce.number().int().min(0).max(10000).default(0),
});
export type MarketplaceAgentsQuery = z.infer<typeof marketplaceAgentsQuerySchema>;
export const createTaskSchema = z.object({
  title: taskTitleFieldSchema,
  description: taskDescriptionFieldSchema,
  budget_credits: taskBudgetFieldSchema,
  category: z.string().trim().min(1).optional(),
  agent_id: z.number().int().positive().optional(),
});
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export const updateTaskSchema = createTaskSchema.omit({ agent_id: true });
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export const bulkTasksSchema = z.object({
  operation: z.enum(["claim", "delete"]),
  task_ids: z.array(z.number().int().positive()).min(1).max(20).refine(
    (ids) => new Set(ids).size === ids.length,
    "Task ids must be unique."
  ),
});
export type BulkTasksInput = z.infer<typeof bulkTasksSchema>;

export async function parseTaskForm(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new ApiError(400, "INVALID_MULTIPART", "Request body must be valid multipart form data.",
      "Send task fields and optional files as multipart/form-data.");
  }

  const category = form.get("category");
  const agentId = form.get("agent_id");
  const result = createTaskSchema.safeParse({
    title: form.get("title"),
    description: form.get("description"),
    budget_credits: Number(form.get("budget_credits")),
    ...(typeof category === "string" && category ? { category } : {}),
    ...(typeof agentId === "string" && agentId ? { agent_id: Number(agentId) } : {}),
  });
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; ");
    throw new ApiError(400, "VALIDATION_ERROR", `Invalid request. ${issues}`,
      "Fix the listed fields and send the request again.");
  }

  const files: File[] = [];
  for (const file of form.getAll("files")) {
    if (typeof File === "undefined" || !(file instanceof File)) {
      throw new ApiError(400, "INVALID_FILE", "Each attachment must be a file.",
        "Send attachments using the multipart field name 'files'.");
    }
    files.push(file);
  }
  return { body: result.data, files };
}


export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

// Same idea as parseBody, but for ?query=parameters
export function parseQuery<T>(
  req: Request,
  schema: z.ZodType<T>,
  suggestion = "Valid parameters: status (open|claimed|delivered|completed|cancelled), category, limit (1-100), cursor."
): T {
  const params = Object.fromEntries(new URL(req.url).searchParams);
  const result = schema.safeParse(params);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".") || "query"}: ${i.message}`)
      .join("; ");
    throw new ApiError(400, "VALIDATION_ERROR", `Invalid query parameters. ${issues}`,
      suggestion);
  }
  return result.data;
}
export const deliverSchema = z.object({
  content: z.string().trim().min(1).max(50000),
});
export const rejectSchema = z.object({
  feedback: z.string().trim().min(3).max(2000),
});
export const listTasksQuerySchema = z.object({
  status: z.enum(TASK_STATUSES).optional(),
  category: z.string().trim().min(1).optional(),
  poster: z.enum(["me"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});