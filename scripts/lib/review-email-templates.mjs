import { QA_PORTS } from "../qa-isolated-env.mjs";

const copy = {
  admin_new_submission: "A new organisation event is waiting for review.",
  admin_resubmission: "An updated organisation event has been submitted for review.",
  admin_revision: "A revision to a published organisation event is waiting for review.",
  admin_cancellation: "An organisation has cancelled a published event.",
  admin_daily_summary: "This is your daily summary of pending organisation event reviews.",
  organiser_submission_received: "We received your submission. It remains unpublished until an authorised reviewer approves it.",
  organiser_approved: "An authorised reviewer approved this event. Its current database status is included below.",
  organiser_changes_requested: "An authorised reviewer requested changes. The reviewer’s organiser-visible instructions are included below.",
  organiser_rejected: "An authorised reviewer rejected this submission. The organiser-visible reason is included below.",
  organiser_cancellation: "Your event cancellation has been recorded.",
};

export function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function buildReviewEmail({ subject, body, targetPath, appOrigin, templateKey }) {
  const cleanSubject = String(subject ?? "").replace(/[\r\n\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
  const safeBody = String(body ?? "").slice(0, 1000);
  const key = String(templateKey ?? "");
  if (!cleanSubject || !copy[key]) throw new Error("review_email_template_invalid");
  const origin = new URL(appOrigin);
  if (origin.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(origin.hostname) || origin.port !== String(QA_PORTS.app)) {
    throw new Error("review_email_origin_not_qa");
  }
  if (typeof targetPath !== "string" || !targetPath.startsWith("/") || targetPath.startsWith("//") || /[\r\n\u0000-\u001f]/.test(targetPath)) {
    throw new Error("review_email_target_invalid");
  }
  const destination = new URL(targetPath, origin);
  if (destination.origin !== origin.origin || destination.username || destination.password) throw new Error("review_email_target_invalid");
  const plain = ["Zevunio", copy[key], "", safeBody, "", `Open Zevunio: ${destination.toString()}`, "", "Local synthetic QA communication. No production delivery is configured."].join("\n");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(cleanSubject)}</title></head><body style="margin:0;background:#f7f8fc;color:#111322;font-family:Arial,sans-serif"><main style="box-sizing:border-box;max-width:600px;margin:24px auto;padding:28px;background:#fff;border:1px solid #e7e9f0;border-radius:16px"><p style="margin:0;color:#7165e8;font-size:16px;font-weight:700">Zevunio</p><p style="margin:18px 0 6px;color:#475569;font-size:14px">${escapeHtml(copy[key])}</p><h1 style="margin:0 0 16px;font-size:22px;line-height:1.35">${escapeHtml(cleanSubject)}</h1><p style="font-size:15px;line-height:1.65;white-space:pre-line">${escapeHtml(safeBody)}</p><p><a style="display:inline-block;border-radius:10px;background:#7165e8;color:#fff;padding:12px 18px;text-decoration:none;font-weight:700" href="${escapeHtml(destination.toString())}">Open Zevunio</a></p><p style="margin-top:24px;color:#64748b;font-size:12px;line-height:1.5">This is a transactional Zevunio notification. Local development delivery is captured in Mailpit.</p></main></body></html>`;
  return { subject: cleanSubject, text: plain, html };
}
