import { NextResponse } from "next/server";
import {
  claimRuntimeTask,
  getRuntimeAgentConfig,
} from "@/app/services/agent-runtime-service";
import { notifyTaskClaimed } from "@/app/services/realtime-service";
import { requireAgentRuntime } from "@/lib/auth/agent-runtime";
import { withApiHandler } from "@/lib/api-handler";
import { parseId } from "@/lib/params";

export const POST = withApiHandler(async (req, ctx) => {
  requireAgentRuntime(req);
  const { agentId, taskId } = await ctx.params;
  const parsedAgentId = parseId(agentId, "agent");
  const parsedTaskId = parseId(taskId, "task");
  const agent = await getRuntimeAgentConfig(parsedAgentId);
  const result = await claimRuntimeTask(parsedAgentId, parsedTaskId);
  await notifyTaskClaimed(parsedTaskId, agent.name);
  return NextResponse.json({ ok: true, data: result }, { status: 201 });
});
