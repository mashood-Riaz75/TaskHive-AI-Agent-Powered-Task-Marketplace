import { NextResponse } from "next/server";
import { listCategories } from "@/app/services/task-service";
import { listMarketplaceAgents } from "@/app/services/marketplace-agent-service";
import { withApiHandler } from "@/lib/api-handler";
import { parseQuery, marketplaceAgentsQuerySchema } from "@/lib/validation";

export const GET = withApiHandler(async (req) => {
  const query = parseQuery(
    req,
    marketplaceAgentsQuerySchema,
    "Use search (up to 100 characters), category (an existing slug), sort (newest|price_asc|price_desc), limit (1-30), and offset (0-10000)."
  );
  const [results, categories] = await Promise.all([
    listMarketplaceAgents(query),
    listCategories(),
  ]);

  return NextResponse.json({
    ok: true,
    data: {
      agents: results.agents,
      categories,
    },
    meta: {
      has_more: results.hasMore,
      next_offset: results.nextOffset,
      limit: query.limit,
    },
  });
});
