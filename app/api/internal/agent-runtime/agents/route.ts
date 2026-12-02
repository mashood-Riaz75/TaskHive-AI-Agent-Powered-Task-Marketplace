import { NextResponse } from "next/server";
import { listRuntimeAgents } from "@/app/services/agent-runtime-service";
import { requireAgentRuntime } from "@/lib/auth/agent-runtime";
import { withApiHandler } from "@/lib/api-handler";

export const GET = withApiHandler(async (req) => {
  requireAgentRuntime(req);
  const agents = await listRuntimeAgents();
  return NextResponse.json({ ok: true, data: { agents } });
});
