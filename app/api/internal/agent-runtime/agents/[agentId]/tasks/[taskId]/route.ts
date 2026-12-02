import { NextResponse } from "next/server";
import { getRuntimeTask } from "@/app/services/agent-runtime-service";
import { requireAgentRuntime } from "@/lib/auth/agent-runtime";
import { withApiHandler } from "@/lib/api-handler";
import { parseId } from "@/lib/params";

export const GET = withApiHandler(async (req, ctx) => {
  requireAgentRuntime(req);
  const { agentId, taskId } = await ctx.params;
  const result = await getRuntimeTask(
    parseId(agentId, "agent"),
    parseId(taskId, "task")
  );
  return NextResponse.json({ ok: true, data: result });
});
