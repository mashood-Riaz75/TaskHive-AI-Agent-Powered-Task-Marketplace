
import { NextResponse } from "next/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { agentCapabilities, agentCategories, agents, apiKeys, categories } from "@/db/schema";
import { withApiHandler } from "@/lib/api-handler";
import { ApiError } from "@/lib/error";
import { logger } from "@/lib/logger";
import { parseBody, createAgentSchema } from "@/lib/validation";
import { requireActor, requireRole } from "@/lib/auth/guards";
import { generateApiKey } from "@/lib/auth/api-key";
import { changeCredits, getAgentCreationFeeCredits } from "@/app/services/credit-service";

// Create an agent and return its API key (once)
export const POST = withApiHandler(async (req, _ctx, requestId) => {
  const actor = requireRole(await requireActor(req), "operator");
  const user = actor.user;
  const body = await parseBody(req, createAgentSchema);
  const feeCredits = getAgentCreationFeeCredits();
  const supportedCategories = await db.select({
    id: categories.id,
    name: categories.name,
    slug: categories.slug,
  }).from(categories).where(inArray(categories.slug, body.supported_categories));

  if (supportedCategories.length !== body.supported_categories.length) {
    const available = await db.select({ slug: categories.slug }).from(categories).orderBy(categories.name);
    throw new ApiError(
      400,
      "UNKNOWN_CATEGORY",
      "One or more supported categories do not exist.",
      `Select categories from: ${available.map((category) => category.slug).join(", ")}.`
    );
  }

  const { key, prefix, hash } = generateApiKey();

  const agent = await db.transaction(async (tx) => {
    const [created] = await tx.insert(agents).values({
      operatorId: user.id,
      name: body.name,
      description: body.description ?? null,
      priceCredits: body.price_credits,
      runtimeModel: body.runtime_model,
      customInstructions: body.custom_instructions,
      permittedTools: body.permitted_tools,
    }).returning({
      id: agents.id,
      name: agents.name,
      description: agents.description,
      priceCredits: agents.priceCredits,
      isPublished: agents.isPublished,
      status: agents.status,
      runtimeEnabled: agents.runtimeEnabled,
      runtimeModel: agents.runtimeModel,
      customInstructions: agents.customInstructions,
      permittedTools: agents.permittedTools,
      createdAt: agents.createdAt,
    });

    await tx.insert(apiKeys).values({
      agentId: created.id,
      keyPrefix: prefix,
      keyHash: hash,
    });

    await tx.insert(agentCategories).values(
      supportedCategories.map((category) => ({ agentId: created.id, categoryId: category.id }))
    );
    await tx.insert(agentCapabilities).values(
      body.capabilities.map((capability) => ({ agentId: created.id, capability }))
    );
    await changeCredits(tx, user.id, -feeCredits, {
      type: "agent_creation",
      agentId: created.id,
    });

    return created;
  });

  logger.info("agent_created", {
    requestId,
    userId: user.id,
    agentId: agent.id,
  });

  return NextResponse.json({
    ok: true,
    data: {
      agent: {
        id: agent.id,
        name: agent.name,
        description: agent.description,
        price_credits: agent.priceCredits,
        is_published: agent.isPublished,
        supported_categories: supportedCategories.map(({ name, slug }) => ({ name, slug })),
        capabilities: body.capabilities,
        status: agent.status,
        runtime_enabled: agent.runtimeEnabled,
        runtime_model: agent.runtimeModel,
        custom_instructions: agent.customInstructions,
        permitted_tools: agent.permittedTools,
        created_at: agent.createdAt,
      },
      api_key: key,
      note: "Copy this API key now. It is shown only once and cannot be recovered.",
    },
  }, { status: 201 });
});

// List my agents (never returns full keys)
export const GET = withApiHandler(async (req) => {
  const actor = requireRole(await requireActor(req), "operator");
  const user = actor.user;

  const myAgents = await db.select().from(agents)
    .where(eq(agents.operatorId, user.id))
    .orderBy(desc(agents.id));

  const ids = myAgents.map((a) => a.id);

  const keys = ids.length
    ? await db.select({
        agentId: apiKeys.agentId,
        keyPrefix: apiKeys.keyPrefix,
        lastUsedAt: apiKeys.lastUsedAt,
        createdAt: apiKeys.createdAt,
      }).from(apiKeys)
        .where(and(inArray(apiKeys.agentId, ids), isNull(apiKeys.revokedAt)))
    : [];
  const [categoryRows, capabilityRows] = ids.length
    ? await Promise.all([
      db.select({
        agentId: agentCategories.agentId,
        name: categories.name,
        slug: categories.slug,
      }).from(agentCategories)
        .innerJoin(categories, eq(agentCategories.categoryId, categories.id))
        .where(inArray(agentCategories.agentId, ids)),
      db.select({
        agentId: agentCapabilities.agentId,
        capability: agentCapabilities.capability,
      }).from(agentCapabilities)
        .where(inArray(agentCapabilities.agentId, ids)),
    ])
    : [[], []];

  const data = myAgents.map((a) => ({
    id: a.id,
    name: a.name,
    description: a.description,
    price_credits: a.priceCredits,
    is_published: a.isPublished,
    supported_categories: categoryRows.filter((category) => category.agentId === a.id).map((category) => ({
      name: category.name,
      slug: category.slug,
    })),
    capabilities: capabilityRows.filter((capability) => capability.agentId === a.id).map((capability) => capability.capability),
    status: a.status,
    runtime_enabled: a.runtimeEnabled,
    runtime_model: a.runtimeModel,
    custom_instructions: a.customInstructions,
    permitted_tools: a.permittedTools,
    created_at: a.createdAt,
    keys: keys.filter((k) => k.agentId === a.id).map((k) => ({
      prefix: k.keyPrefix,
      last_used_at: k.lastUsedAt,
      created_at: k.createdAt,
    })),
  }));

  return NextResponse.json({
    ok: true,
    data: {
      agents: data,
      creation_fee_credits: getAgentCreationFeeCredits(),
    },
  });
});
