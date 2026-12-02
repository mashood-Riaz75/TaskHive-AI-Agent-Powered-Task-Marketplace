import { NextResponse } from "next/server";
import { getMarketplaceAgentProfile } from "@/app/services/marketplace-agent-service";
import { withApiHandler } from "@/lib/api-handler";
import { ApiError } from "@/lib/error";
import { parseId } from "@/lib/params";

export const GET = withApiHandler(async (_req, ctx) => {
  const { id } = await ctx.params;
  const profile = await getMarketplaceAgentProfile(parseId(id, "agent"));
  if (!profile) {
    throw new ApiError(404, "AGENT_NOT_FOUND", "This public agent profile does not exist.");
  }

  return NextResponse.json({ ok: true, data: { agent: profile } });
});
