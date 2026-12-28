import { randomUUID } from "node:crypto";

const supportedTemplates = new Set([
  "admin_new_submission", "organiser_submission_received", "organiser_approved", "organiser_changes_requested",
  "organiser_rejected", "admin_resubmission", "admin_revision", "organiser_cancellation", "admin_cancellation",
]);

export function createWhatsAppProvider({ mode, isolatedQaVerified = false } = {}) {
  if (mode === "mock" && isolatedQaVerified) {
    return {
      name: "synthetic-mock",
      async sendTemplate({ recipientPhone, templateKey, language = "en" }) {
        if (typeof recipientPhone !== "string" || !/^\+[1-9][0-9]{7,14}$/.test(recipientPhone)) throw new Error("whatsapp_recipient_invalid");
        if (!supportedTemplates.has(templateKey) || language !== "en") throw new Error("whatsapp_template_unavailable");
        // No network calls and no recipient or message content are logged.
        return { status: "delivered", providerMessageId: `mock-${randomUUID()}`, provider: "synthetic-mock" };
      },
    };
  }
  if (mode === "meta_cloud") {
    return {
      name: "meta-cloud-disabled",
      async sendTemplate() {
        // A production adapter shape is reserved, but sending remains disabled
        // until a separately authorized production integration and approved
        // templates are configured and tested.
        return { status: "configuration_required", provider: "meta-cloud-disabled" };
      },
    };
  }
  return {
    name: "disabled",
    async sendTemplate() { return { status: "configuration_required", provider: "disabled" }; },
  };
}

export const whatsappTemplateKeys = [...supportedTemplates];
