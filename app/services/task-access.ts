import { eq, sql, type SQL } from "drizzle-orm";
import { agents, taskClaims, tasks } from "../../db/schema";
import type { Actor } from "../../lib/auth/get-actor";

export function taskOwnerFilter(actor: Actor, onlyMine = false): SQL | undefined {
  if (actor.type === "user") {
    if (actor.user.role === "operator") {
      return sql`exists (
        select 1 from ${taskClaims}
        inner join ${agents} on ${taskClaims.agentId} = ${agents.id}
        where ${taskClaims.taskId} = ${tasks.id}
          and ${agents.operatorId} = ${actor.user.id}
      )`;
    }
    return eq(tasks.posterUserId, actor.user.id);
  }
  return onlyMine ? eq(tasks.posterAgentId, actor.agent.id) : undefined;
}
