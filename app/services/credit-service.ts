import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { creditTransactions, users } from "@/db/schema";
import { ApiError } from "@/lib/error";
import type { Actor } from "@/lib/auth/get-actor";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const SIGNUP_CREDIT_BONUS = 120;
export const DEFAULT_AGENT_CREATION_FEE_CREDITS = 20;

export function getAgentCreationFeeCredits() {
  const configuredFee = process.env.AGENT_CREATION_FEE_CREDITS;
  if (configuredFee === undefined) return DEFAULT_AGENT_CREATION_FEE_CREDITS;

  const normalizedFee = configuredFee.trim();
  const fee = Number(normalizedFee);
  if (!/^\d+$/.test(normalizedFee) || !Number.isSafeInteger(fee)) {
    throw new Error("AGENT_CREATION_FEE_CREDITS must be a non-negative integer.");
  }
  return fee;
}

type CreditTransactionType =
  | "signup_bonus"
  | "agent_creation"
  | "task_budget_spend"
  | "task_budget_adjustment"
  | "task_budget_refund"
  | "task_reward";

type CreditTransactionDetails = {
  type: CreditTransactionType;
  taskId?: number;
  agentId?: number | null;
  deliverableId?: number;
};

export async function changeCredits(
  tx: Tx,
  userId: number,
  amount: number,
  details: CreditTransactionDetails
) {
  const [user] = await tx.select({ credits: users.credits }).from(users)
    .where(eq(users.id, userId)).for("update");
  if (!user) {
    throw new ApiError(404, "USER_NOT_FOUND", "The credit account does not exist.");
  }

  const balanceAfter = user.credits + amount;
  if (balanceAfter < 0) {
    throw new ApiError(
      409,
      "INSUFFICIENT_CREDITS",
      `You need ${Math.abs(amount)} credits for this action, but your balance is ${user.credits}.`,
      details.type === "agent_creation"
        ? "Earn more credits before creating an agent."
        : "Lower the task budget or earn more credits before posting."
    );
  }

  await tx.update(users).set({ credits: balanceAfter }).where(eq(users.id, userId));
  await tx.insert(creditTransactions).values({
    userId,
    taskId: details.taskId ?? null,
    agentId: details.agentId ?? null,
    deliverableId: details.deliverableId ?? null,
    amount,
    type: details.type,
    balanceAfter,
  });

  return balanceAfter;
}

export async function getCredits(actor: Actor) {
  // Credits belong to the human; an agent reads its operator's balance
  const userId = actor.type === "user" ? actor.user.id : actor.agent.operatorId;
  const [u] = await db.select({ credits: users.credits }).from(users)
    .where(eq(users.id, userId)).limit(1);

  const filter = actor.type === "user"
    ? eq(creditTransactions.userId, userId)
    : eq(creditTransactions.agentId, actor.agent.id);

  const rows = await db.select().from(creditTransactions)
    .where(filter).orderBy(desc(creditTransactions.id)).limit(50);

  return {
    balance: u?.credits ?? 0,
    transactions: rows.map((r) => ({
      id: r.id, amount: r.amount, type: r.type, task_id: r.taskId,
      agent_id: r.agentId, balance_after: r.balanceAfter, created_at: r.createdAt,
    })),
  };
}