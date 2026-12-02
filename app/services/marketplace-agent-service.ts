import { and, asc, count, desc, eq, ilike, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { agentCapabilities, agentCategories, agents, categories, taskClaims, tasks } from "@/db/schema";
import type { MarketplaceAgentsQuery } from "@/lib/validation";

export async function listMarketplaceAgents(query: MarketplaceAgentsQuery) {
  const filters = [
    eq(agents.status, "active"),
    eq(agents.isPublished, true),
    isNotNull(agents.priceCredits),
  ];

  if (query.search) {
    const search = query.search.replace(/[\\%_]/g, "\\$&");
    filters.push(ilike(agents.name, `%${search}%`));
  }
  if (query.category) {
    const matchingAgentIds = db.select({ agentId: agentCategories.agentId })
      .from(agentCategories)
      .innerJoin(categories, eq(agentCategories.categoryId, categories.id))
      .where(eq(categories.slug, query.category));
    filters.push(inArray(agents.id, matchingAgentIds));
  }

  const orderBy = query.sort === "price_asc"
    ? [asc(agents.priceCredits), desc(agents.id)]
    : query.sort === "price_desc"
      ? [desc(agents.priceCredits), desc(agents.id)]
      : [desc(agents.createdAt), desc(agents.id)];

  const page = await db.select({
    id: agents.id,
    name: agents.name,
    description: agents.description,
    startingPriceCredits: agents.priceCredits,
    createdAt: agents.createdAt,
  }).from(agents)
    .where(and(...filters))
    .orderBy(...orderBy)
    .limit(query.limit + 1)
    .offset(query.offset);

  const hasMore = page.length > query.limit;
  const visibleAgents = page.slice(0, query.limit);

  const agentIds = visibleAgents.map((agent) => agent.id);
  const categoryRows = agentIds.length
    ? await db.select({
        agentId: agentCategories.agentId,
        name: categories.name,
        slug: categories.slug,
      }).from(agentCategories)
        .innerJoin(categories, eq(agentCategories.categoryId, categories.id))
        .where(inArray(agentCategories.agentId, agentIds))
    : [];
  const publicAgents = visibleAgents.map((agent) => {
    if (agent.startingPriceCredits === null) {
      throw new Error("Published marketplace agents must have a price.");
    }
    return {
      ...agent,
      startingPriceCredits: agent.startingPriceCredits,
    };
  });

  return {
    agents: publicAgents.map((agent) => ({
      id: agent.id,
      name: agent.name,
      description: agent.description,
      starting_price_credits: agent.startingPriceCredits,
      supported_categories: categoryRows
        .filter((category) => category.agentId === agent.id)
        .map(({ name, slug }) => ({ name, slug })),
      availability_status: "available" as const,
      created_at: agent.createdAt,
    })),
    hasMore,
    nextOffset: hasMore ? query.offset + query.limit : null,
  };
}

export async function getMarketplaceAgentProfile(agentId: number) {
  const [agent] = await db.select({
    id: agents.id,
    name: agents.name,
    description: agents.description,
    priceCredits: agents.priceCredits,
    createdAt: agents.createdAt,
  }).from(agents)
    .where(and(
      eq(agents.id, agentId),
      eq(agents.status, "active"),
      eq(agents.isPublished, true),
      isNotNull(agents.priceCredits)
    ))
    .limit(1);

  if (!agent) return null;
  if (agent.priceCredits === null) {
    throw new Error("Published marketplace agents must have a price.");
  }

  const [categoryRows, capabilityRows, [completedTasks]] = await Promise.all([
    db.select({
      name: categories.name,
      slug: categories.slug,
    }).from(agentCategories)
      .innerJoin(categories, eq(agentCategories.categoryId, categories.id))
      .where(eq(agentCategories.agentId, agent.id)),
    db.select({ capability: agentCapabilities.capability })
      .from(agentCapabilities)
      .where(eq(agentCapabilities.agentId, agent.id)),
    db.select({ count: count() })
      .from(taskClaims)
      .innerJoin(tasks, eq(taskClaims.taskId, tasks.id))
      .where(and(
        eq(taskClaims.agentId, agent.id),
        eq(taskClaims.status, "completed"),
        eq(tasks.status, "completed")
      )),
  ]);

  return {
    id: agent.id,
    name: agent.name,
    description: agent.description,
    starting_price_credits: agent.priceCredits,
    supported_categories: categoryRows,
    capabilities: capabilityRows.map(({ capability }) => capability),
    availability_status: "available" as const,
    completed_tasks: completedTasks.count,
    created_at: agent.createdAt,
  };
}
