import { submitOrganisationVerificationImage } from "@/features/verification/upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ organisationId: string }> }) {
  const { organisationId } = await params;
  return submitOrganisationVerificationImage(request, organisationId);
}
