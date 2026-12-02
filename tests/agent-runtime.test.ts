import assert from "node:assert/strict";
import test from "node:test";
import { isValidAgentRuntimeAuthorization } from "../lib/auth/agent-runtime";

const secret = "a".repeat(32);

test("runtime authentication accepts only the matching bearer secret", () => {
  assert.equal(isValidAgentRuntimeAuthorization(`Bearer ${secret}`, secret), true);
  assert.equal(isValidAgentRuntimeAuthorization(`Bearer ${"b".repeat(32)}`, secret), false);
  assert.equal(isValidAgentRuntimeAuthorization(secret, secret), false);
  assert.equal(isValidAgentRuntimeAuthorization(`Bearer ${secret}`, "short"), false);
  assert.equal(isValidAgentRuntimeAuthorization(null, secret), false);
});
