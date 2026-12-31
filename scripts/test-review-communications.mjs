import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { buildReviewEmail } from "./lib/review-email-templates.mjs";
import { createWhatsAppProvider } from "./lib/whatsapp-provider.mjs";
import { verifyMetaSignature } from "./lib/whatsapp-signature.mjs";
import { QA_PORTS } from "./qa-isolated-env.mjs";

const appOrigin = `http://127.0.0.1:${QA_PORTS.app}`;

test("branded review email contains plain text and escaped HTML", () => {
  const email = buildReviewEmail({ subject: "New event awaiting approval — <Synthetic>", body: "Organisation <script>alert(1)</script>\nCategory · Hackathon", targetPath: "/admin/organiser-opportunities", appOrigin, templateKey: "admin_new_submission" });
  assert.match(email.subject, /<Synthetic>/);
  assert.match(email.text, /waiting for review/);
  assert.match(email.html, /&lt;script&gt;/);
  assert.doesNotMatch(email.html, /<script>/);
  assert.ok(email.html.includes(`${appOrigin}/admin/organiser-opportunities`));
});

test("email subjects reject header injection and targets reject open redirects", () => {
  const email = buildReviewEmail({ subject: "Title\r\nBcc: attacker@example.invalid", body: "Safe", targetPath: "/organiser/opportunities", appOrigin, templateKey: "organiser_approved" });
  assert.doesNotMatch(email.subject, /[\r\n]/);
  assert.throws(() => buildReviewEmail({ subject: "Valid", body: "Safe", targetPath: "//attacker.invalid", appOrigin, templateKey: "organiser_approved" }), /target_invalid/);
  assert.throws(() => buildReviewEmail({ subject: "Valid", body: "Safe", targetPath: "/safe", appOrigin: "https://zevunio.example", templateKey: "organiser_approved" }), /origin_not_qa/);
});

test("WhatsApp mock is gated and does not expose a live provider", async () => {
  const disabled = createWhatsAppProvider({ mode: "mock", isolatedQaVerified: false });
  assert.equal((await disabled.sendTemplate({ recipientPhone: "+919000000000", templateKey: "admin_new_submission" })).status, "configuration_required");
  const mock = createWhatsAppProvider({ mode: "mock", isolatedQaVerified: true });
  const delivered = await mock.sendTemplate({ recipientPhone: "+919000000000", templateKey: "admin_new_submission" });
  assert.equal(delivered.status, "delivered");
  assert.match(delivered.providerMessageId, /^mock-/);
  await assert.rejects(mock.sendTemplate({ recipientPhone: "not-a-phone", templateKey: "admin_new_submission" }), /recipient_invalid/);
  await assert.rejects(mock.sendTemplate({ recipientPhone: "+919000000000", templateKey: "unapproved_template" }), /template_unavailable/);
  assert.equal((await createWhatsAppProvider({ mode: "meta_cloud", isolatedQaVerified: true }).sendTemplate({})).status, "configuration_required");
});

test("Meta webhook signatures are checked against raw bytes", () => {
  const raw = Buffer.from('{"entry":[]}');
  const secret = "synthetic-test-secret";
  const signature = createHmac("sha256", secret).update(raw).digest("hex");
  assert.equal(verifyMetaSignature(raw, `sha256=${signature}`, secret), true);
  assert.equal(verifyMetaSignature(raw, `sha256=${signature}`, "wrong-secret"), false);
  assert.equal(verifyMetaSignature(Buffer.from('{"entry":[1]}'), `sha256=${signature}`, secret), false);
  assert.equal(verifyMetaSignature(raw, signature, secret), false);
});
