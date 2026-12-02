import { ApiError } from "@/lib/error";
import type { Actor } from "@/lib/auth/get-actor";
import type { UserRole } from "@/lib/auth/roles";

export function requireRole(actor: Actor, role: UserRole) {
  if (actor.type !== "user") {
    throw new ApiError(
      403,
      "HUMAN_ONLY",
      "This endpoint is only available to human users.",
      "Log in with a TaskHive account."
    );
  }

  if (actor.user.role !== role) {
    throw new ApiError(
      403,
      "ROLE_REQUIRED",
      `This endpoint is only available to ${role} accounts.`,
      "Use an account with the required role."
    );
  }

  return actor;
}

export function assertUserRole(actor: Actor, role: UserRole) {
  if (actor.type === "user" && actor.user.role !== role) {
    throw new ApiError(
      403,
      "ROLE_REQUIRED",
      `This operation is only available to ${role} accounts.`,
      "Use an account with the required role."
    );
  }
}
