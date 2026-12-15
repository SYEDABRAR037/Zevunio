import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getReviewerContext } from "@/features/verification/reviewer-access";
import { verificationUploadsEnabled } from "@/features/verification/local-only";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function notFound() {
  return new Response("Not found", {
    status: 404,
    headers: { "Cache-Control": "private, no-store, max-age=0", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" },
  });
}

export async function GET(_request: Request, { params }: { params: Promise<{ kind: string; id: string }> }) {
  if (!verificationUploadsEnabled()) return notFound();
  const { kind, id } = await params;
  if (!UUID_PATTERN.test(id) || (kind !== "student" && kind !== "organisation")) return notFound();

  const reviewer = await getReviewerContext();
  if (!reviewer) return notFound();

  const visibleRecord = kind === "student"
    ? await reviewer.supabase.from("student_verifications").select("user_id").eq("user_id", id).maybeSingle()
    : await reviewer.supabase.from("organiser_verifications").select("organisation_id").eq("organisation_id", id).maybeSingle();
  const { data: visibleData, error: visibleError } = visibleRecord;
  if (visibleError || !visibleData) return notFound();

  const admin = createSupabaseAdminClient();
  const privateRecord = kind === "student"
    ? await admin.from("student_verifications").select("document_path, retention_delete_at").eq("user_id", id).maybeSingle()
    : await admin.from("organiser_verifications").select("document_path, retention_delete_at").eq("organisation_id", id).maybeSingle();
  const { data: privateData, error: privateError } = privateRecord;
  if (privateError || !privateData?.document_path || !privateData.retention_delete_at
    || Date.parse(privateData.retention_delete_at) <= Date.now()) return notFound();

  const bucket = kind === "student" ? "student-verification" : "organisation-verification";
  const { data: image, error: downloadError } = await admin.storage.from(bucket).download(privateData.document_path);
  if (downloadError || !image) return notFound();

  return new Response(image, {
    status: 200,
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": "inline; filename=verification-evidence.jpg",
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Cross-Origin-Resource-Policy": "same-origin",
    },
  });
}
