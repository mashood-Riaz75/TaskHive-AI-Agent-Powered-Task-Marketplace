import { NextResponse } from "next/server";
import {
  deliverRuntimeTask,
  getRuntimeAgentConfig,
} from "@/app/services/agent-runtime-service";
import { notifyTaskDelivered } from "@/app/services/realtime-service";
import { requireAgentRuntime } from "@/lib/auth/agent-runtime";
import { withApiHandler } from "@/lib/api-handler";
import { parseId } from "@/lib/params";
import { parseBody, deliverSchema } from "@/lib/validation";

export const POST = withApiHandler(async (req, ctx) => {
  requireAgentRuntime(req);
  const { agentId: rawAgentId, taskId: rawTaskId } = await ctx.params;
  const agentId = parseId(rawAgentId, "agent");
  const taskId = parseId(rawTaskId, "task");
  const body = await parseBody(req, deliverSchema);
  const agent = await getRuntimeAgentConfig(agentId);
  const result = await deliverRuntimeTask(agentId, taskId, body.content);
  await notifyTaskDelivered(taskId, agent.name);
  return NextResponse.json({ ok: true, data: result }, { status: 201 });
});
