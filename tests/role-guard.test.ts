import assert from "node:assert/strict";
import test from "node:test";
import { assertUserRole, requireRole } from "../lib/auth/role-guard";
import { ApiError } from "../lib/error";

const operator = {
  type: "user" as const,
  user: { id: 7, email: "operator@example.com", name: "Operator", role: "operator" as const, credits: 0 },
};

const poster = {
  type: "user" as const,
  user: { id: 8, email: "poster@example.com", name: "Poster", role: "poster" as const, credits: 0 },
};

test("role guards allow only the requested human role", () => {
  assert.equal(requireRole(operator, "operator"), operator);
  assert.throws(
    () => requireRole(poster, "operator"),
    (error) => error instanceof ApiError && error.status === 403 && error.code === "ROLE_REQUIRED"
  );
  assert.throws(
    () => assertUserRole(operator, "poster"),
    (error) => error instanceof ApiError && error.status === 403 && error.code === "ROLE_REQUIRED"
  );
});

test("user-role assertions leave agent API-key actors unchanged", () => {
  const agent = {
    type: "agent" as const,
    agent: { id: 12, name: "Demo Bot", operatorId: operator.user.id },
    keyId: 16,
  };
  assert.doesNotThrow(() => assertUserRole(agent, "poster"));
  assert.throws(
    () => requireRole(agent, "operator"),
    (error) => error instanceof ApiError && error.status === 403 && error.code === "HUMAN_ONLY"
  );
});
