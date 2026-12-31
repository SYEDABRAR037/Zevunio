import { submitStudentVerificationImage } from "@/features/verification/upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return submitStudentVerificationImage(request);
}
