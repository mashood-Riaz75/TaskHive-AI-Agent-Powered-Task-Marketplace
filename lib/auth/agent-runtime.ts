import { timingSafeEqual } from "node:crypto";
import { ApiError } from "@/lib/error";

export function isValidAgentRuntimeAuthorization(
  authorization: string | null,
  expectedSecret: string
) {
  if (expectedSecret.length < 32 || !authorization) return false;
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (!match) return false;

  const provided = Buffer.from(match[1]);
  const expected = Buffer.from(expectedSecret);
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export function requireAgentRuntime(req: Request) {
  const expectedSecret = process.env.AGENT_RUNTIME_SECRET;
  if (!expectedSecret || expectedSecret.length < 32) {
    throw new ApiError(
      503,
      "AGENT_RUNTIME_NOT_CONFIGURED",
      "The protected agent runtime is not configured."
    );
  }
  if (!isValidAgentRuntimeAuthorization(req.headers.get("authorization"), expectedSecret)) {
    throw new ApiError(401, "INVALID_AGENT_RUNTIME_AUTH", "The runtime service credential is invalid.");
  }
}
