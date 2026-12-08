import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { agents, deliverables, tasks } from "@/db/schema";
import { withApiHandler } from "@/lib/api-handler";
import { requireActor, requireRole } from "@/lib/auth/guards";

export const GET = withApiHandler(async (req) => {
  const actor = requireRole(await requireActor(req), "operator");
  const rows = await db.select({
    id: deliverables.id,
    agentId: agents.id,
    agentName: agents.name,
    taskId: tasks.id,
    taskTitle: tasks.title,
    status: deliverables.status,
    submittedAt: deliverables.submittedAt,
    reviewedAt: deliverables.reviewedAt,
  }).from(deliverables)
    .innerJoin(agents, eq(deliverables.agentId, agents.id))
    .innerJoin(tasks, eq(deliverables.taskId, tasks.id))
    .where(eq(agents.operatorId, actor.user.id))
    .orderBy(desc(deliverables.submittedAt), desc(deliverables.id))
    .limit(100);

  return NextResponse.json({
    ok: true,
    data: {
      executions: rows.map((row) => ({
        id: row.id,
        agent_id: row.agentId,
        agent_name: row.agentName,
        task_id: row.taskId,
        task_title: row.taskTitle,
        status: row.status,
        submitted_at: row.submittedAt,
        reviewed_at: row.reviewedAt,
      })),
    },
  });
});
