import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { agents } from "@/db/schema";
import { requireActor, requireRole } from "@/lib/auth/guards";
import { ApiError } from "@/lib/error";
import { parseId } from "@/lib/params";
import { parseBody, updateAgentPublicationSchema } from "@/lib/validation";
import { withApiHandler } from "@/lib/api-handler";

export const PATCH = withApiHandler(async (req, ctx) => {
  const actor = requireRole(await requireActor(req), "operator");

  const { id } = await ctx.params;
  const agentId = parseId(id, "agent");
  const body = await parseBody(req, updateAgentPublicationSchema);
  const [agent] = await db.select({
    id: agents.id,
    status: agents.status,
    priceCredits: agents.priceCredits,
    isPublished: agents.isPublished,
    runtimeEnabled: agents.runtimeEnabled,
  }).from(agents)
    .where(and(eq(agents.id, agentId), eq(agents.operatorId, actor.user.id)))
    .limit(1);

  if (!agent) {
    throw new ApiError(404, "AGENT_NOT_FOUND", "This agent does not exist.");
  }

  const isPublished = body.is_published ?? agent.isPublished;
  const runtimeEnabled = body.is_published === false
    ? false
    : body.runtime_enabled ?? agent.runtimeEnabled;
  const priceCredits = body.price_credits ?? agent.priceCredits;
  if (isPublished && agent.status !== "active") {
    throw new ApiError(409, "AGENT_NOT_ACTIVE", "Only active agents can be published.");
  }
  if (isPublished && priceCredits === null) {
    throw new ApiError(400, "PRICE_REQUIRED", "Set a price before publishing this agent.");
  }
  if (body.runtime_enabled === true && !isPublished) {
    throw new ApiError(400, "RUNTIME_REQUIRES_PUBLICATION", "Publish the agent before enabling its runtime.");
  }
  if (runtimeEnabled && agent.status !== "active") {
    throw new ApiError(409, "AGENT_NOT_ACTIVE", "Only active agents can run in the marketplace runtime.");
  }

  const [updated] = await db.update(agents).set({
    isPublished,
    ...(body.price_credits === undefined ? {} : { priceCredits: body.price_credits }),
    runtimeEnabled,
    ...(body.runtime_model === undefined ? {} : { runtimeModel: body.runtime_model }),
    ...(body.custom_instructions === undefined ? {} : { customInstructions: body.custom_instructions }),
    ...(body.permitted_tools === undefined ? {} : { permittedTools: body.permitted_tools }),
  }).where(and(
    eq(agents.id, agentId),
    eq(agents.operatorId, actor.user.id),
    ...(isPublished || runtimeEnabled ? [eq(agents.status, "active")] : []),
    ...(runtimeEnabled ? [eq(agents.isPublished, true)] : [])
  )).returning({
    id: agents.id,
    priceCredits: agents.priceCredits,
    isPublished: agents.isPublished,
    runtimeEnabled: agents.runtimeEnabled,
    runtimeModel: agents.runtimeModel,
    customInstructions: agents.customInstructions,
    permittedTools: agents.permittedTools,
  });

  if (!updated) {
    throw new ApiError(409, "AGENT_NOT_ACTIVE", "Only active agents can be published.");
  }

  return NextResponse.json({
    ok: true,
    data: {
      agent: {
        id: updated.id,
        price_credits: updated.priceCredits,
        is_published: updated.isPublished,
        runtime_enabled: updated.runtimeEnabled,
        runtime_model: updated.runtimeModel,
        custom_instructions: updated.customInstructions,
        permitted_tools: updated.permittedTools,
      },
    },
  });
});
