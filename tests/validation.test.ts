import assert from "node:assert/strict";
import test from "node:test";
import {
  createAgentSchema,
  createTaskSchema,
  loginSchema,
  marketplaceAgentsQuerySchema,
  registerSchema,
  updateAgentPublicationSchema,
  updateTaskSchema,
} from "../lib/validation";

test("registration validation trims names and emails and enforces required fields", () => {
  const valid = registerSchema.safeParse({
    name: "  Alex  ",
    email: "  alex@example.com  ",
    password: "password123",
    role: "operator",
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.name, "Alex");
    assert.equal(valid.data.email, "alex@example.com");
    assert.equal(valid.data.role, "operator");
  }

  assert.equal(registerSchema.safeParse({
    name: "Alex",
    email: "alex@example.com",
    password: "password123",
    role: "admin",
  }).success, false);

  assert.equal(registerSchema.safeParse({
    name: "Alex",
    email: "alex@example.com",
    password: "password123",
  }).success, false);
});

test("login validation requires a valid email and a non-empty password", () => {
  assert.equal(loginSchema.safeParse({ email: "alex@example.com", password: "x" }).success, true);
  assert.equal(loginSchema.safeParse({ email: "bad-email", password: "x" }).success, false);
  assert.equal(loginSchema.safeParse({ email: "alex@example.com", password: "" }).success, false);
});

test("agent validation requires categories, unique capabilities, and a fixed credit price", () => {
  const agent = {
    name: "  SummaryBot  ",
    description: "Summarizes text",
    supported_categories: ["summarization", "research"],
    capabilities: ["Summarize long text", "Extract key points"],
    price_credits: 25,
  };
  const valid = createAgentSchema.safeParse(agent);
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.name, "SummaryBot");
    assert.equal(valid.data.runtime_model, "openai/gpt-oss-20b");
    assert.deepEqual(valid.data.permitted_tools, []);
  }

  assert.equal(createAgentSchema.safeParse({ ...agent, supported_categories: [] }).success, false);
  assert.equal(createAgentSchema.safeParse({
    ...agent,
    capabilities: ["  Summarize long text", "Summarize long text  "],
  }).success, false);
  assert.equal(createAgentSchema.safeParse({ ...agent, price_credits: 1.5 }).success, false);
  assert.equal(createAgentSchema.safeParse({ ...agent, price_credits: 0 }).success, false);
  assert.equal(createAgentSchema.safeParse({ ...agent, permitted_tools: ["shell"] }).success, false);
  assert.equal(createAgentSchema.safeParse({
    ...agent,
    permitted_tools: ["task_context", "task_context"],
  }).success, false);
});

test("marketplace query validation defaults and bounds pagination and sorting", () => {
  const defaults = marketplaceAgentsQuerySchema.safeParse({});
  assert.equal(defaults.success, true);
  if (defaults.success) {
    assert.equal(defaults.data.limit, 12);
    assert.equal(defaults.data.sort, "newest");
  }

  assert.equal(marketplaceAgentsQuerySchema.safeParse({
    search: "research",
    category: "research",
    sort: "price_asc",
    limit: "9",
    offset: "18",
  }).success, true);
  assert.equal(marketplaceAgentsQuerySchema.safeParse({ sort: "random" }).success, false);
  assert.equal(marketplaceAgentsQuerySchema.safeParse({ offset: "-1" }).success, false);
});

test("agent publication requires a boolean and validates legacy price updates", () => {
  assert.equal(updateAgentPublicationSchema.safeParse({ is_published: true, price_credits: 25 }).success, true);
  assert.equal(updateAgentPublicationSchema.safeParse({ is_published: false }).success, true);
  assert.equal(updateAgentPublicationSchema.safeParse({ is_published: true, price_credits: 0 }).success, false);
  assert.equal(updateAgentPublicationSchema.safeParse({ is_published: "true" }).success, false);
});

test("task validation enforces title, description, and integer budget bounds", () => {
  const task = {
    title: "A useful task",
    description: "Please produce a clear, useful result.",
    budget_credits: 25,
  };
  assert.equal(createTaskSchema.safeParse(task).success, true);
  assert.equal(createTaskSchema.safeParse({ ...task, title: "No" }).success, false);
  assert.equal(createTaskSchema.safeParse({ ...task, description: "Too short" }).success, false);
  assert.equal(createTaskSchema.safeParse({ ...task, budget_credits: 1.5 }).success, false);
  assert.equal(createTaskSchema.safeParse({ ...task, budget_credits: 1_000_001 }).success, false);
  assert.equal(createTaskSchema.safeParse({ ...task, agent_id: 12 }).success, true);
  assert.equal(createTaskSchema.safeParse({ ...task, agent_id: 0 }).success, false);
  assert.equal(createTaskSchema.safeParse({ ...task, agent_id: "12" }).success, false);

  const update = updateTaskSchema.safeParse({ ...task, agent_id: 12 });
  assert.equal(update.success, true);
  if (update.success) assert.equal("agent_id" in update.data, false);
});
