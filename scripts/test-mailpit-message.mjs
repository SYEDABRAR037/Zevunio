import assert from "node:assert/strict";
import test from "node:test";
import { hasMailpitReceiptForExactRecipient } from "./lib/mailpit-message.mjs";

test("Mailpit receipt matches the exact synthetic To recipient case-insensitively", () => {
  assert.equal(hasMailpitReceiptForExactRecipient({ messages: [{ ID: "qa-message-1", To: [{ Address: "student@example.invalid" }] }] }, "STUDENT@example.invalid"), true);
});

test("Mailpit body mentions and unrelated recipients do not count as a receipt", () => {
  assert.equal(hasMailpitReceiptForExactRecipient({ messages: [{ ID: "qa-message-1", To: [{ Address: "other@example.invalid" }], Text: "student@example.invalid" }] }, "student@example.invalid"), false);
});

test("a previously observed same-recipient message cannot satisfy a new worker run", () => {
  const response = { messages: [{ ID: "prior-message", To: [{ Address: "student@example.invalid" }] }] };
  assert.equal(hasMailpitReceiptForExactRecipient(response, "student@example.invalid", new Set(["prior-message"])), false);
  response.messages.push({ ID: "new-message", To: [{ Address: "student@example.invalid" }] });
  assert.equal(hasMailpitReceiptForExactRecipient(response, "student@example.invalid", new Set(["prior-message"])), true);
});

test("malformed Mailpit responses and missing IDs are rejected", () => {
  assert.equal(hasMailpitReceiptForExactRecipient({ messages: [{ To: [{ Address: "student@example.invalid" }] }] }, "student@example.invalid"), false);
  assert.equal(hasMailpitReceiptForExactRecipient({ messages: "student@example.invalid" }, "student@example.invalid"), false);
});
