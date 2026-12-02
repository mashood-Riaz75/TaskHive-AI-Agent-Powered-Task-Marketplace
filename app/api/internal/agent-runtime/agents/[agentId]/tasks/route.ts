import { NextResponse } from "next/server";
import { listRuntimeOpenTasks } from "@/app/services/agent-runtime-service";
import { requireAgentRuntime } from "@/lib/auth/agent-runtime";
import { withApiHandler } from "@/lib/api-handler";
import { parseId } from "@/lib/params";

export const GET = withApiHandler(async (req, ctx) => {
  requireAgentRuntime(req);
  const { agentId } = await ctx.params;
  const tasks = await listRuntimeOpenTasks(parseId(agentId, "agent"));
  return NextResponse.json({ ok: true, data: { tasks } });
});
