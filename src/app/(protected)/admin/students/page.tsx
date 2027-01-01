import Link from "next/link";
import { ArrowLeft, ArrowRight, Search, UsersRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Input } from "@/components/ui/input";
import { StudentAvatar } from "@/features/admin/students/student-avatar";
import { requireAdministrator } from "@/features/auth/server/access";

export const metadata = { title: "Student management" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ q?: string; status?: string; completion?: string; page?: string }>;
type DirectoryStudent = {
  user_id: string; full_name: string; email: string | null; registered_at: string; verification_status: string;
  approved_at: string | null; profile_complete: boolean; institution: string | null; city: string | null; state: string | null;
  course: string | null; branch: string | null; academic_year: number | null; photo_available: boolean;
};
type Stats = Record<string, number>;

const statusLabel: Record<string, string> = { approved: "Approved", pending_review: "Pending", rejected: "Rejected", expired: "Expired", revoked: "Revoked", not_submitted: "Not submitted" };
function formatDate(value: string | null) { return value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(value)) : "—"; }
function number(stats: Stats, key: string) { return Number(stats[key] ?? 0).toLocaleString("en-IN"); }
function qs(values: Record<string, string | number>) { return new URLSearchParams(Object.entries(values).map(([key, value]) => [key, String(value)])).toString(); }

export default async function AdminStudentsPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireAdministrator("/admin/students");
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 100);
  const allowedStatuses = new Set(["all", "approved", "pending_review", "rejected", "expired", "revoked", "not_submitted"]);
  const status = allowedStatuses.has(params.status ?? "all") ? params.status ?? "all" : "all";
  const completion = params.completion === "complete" || params.completion === "incomplete" ? params.completion : "all";
  const pageNumber = Math.max(1, Math.min(10000, Number.parseInt(params.page ?? "1", 10) || 1));
  const pageSize = 25;
  const [{ data: statsData, error: statsError }, { data: rowsData, error: rowsError }] = await Promise.all([
    supabase.rpc("admin_student_stats"),
    supabase.rpc("admin_student_directory", { p_search: query, p_status: status, p_completion: completion, p_limit: pageSize, p_offset: (pageNumber - 1) * pageSize }),
  ]);
  const stats = (statsData ?? {}) as Stats;
  const rows = (rowsData ?? []) as DirectoryStudent[];
  const statCards = [
    ["Registered students", "total_students"], ["Verified", "verified_students"], ["Pending applications", "pending_applications"],
    ["Rejected", "rejected_applications"], ["Expired", "expired_verifications"], ["Revoked", "revoked_verifications"],
    ["Profiles complete", "completed_profiles"], ["Profiles incomplete", "incomplete_profiles"], ["Awaiting profile completion", "awaiting_profile_completion"],
  ];
  const pageHref = (page: number) => `/admin/students?${qs({ q: query, status, completion, page })}`;

  return (
    <div className="mx-auto min-w-0 max-w-6xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-brand-ink" href="/admin/verifications"><ArrowLeft aria-hidden="true" className="size-4" />Verification review</Link>
      <div className="mt-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Administration</p><h1 className="mt-3 flex items-center gap-3 text-3xl font-semibold tracking-[-0.05em] text-brand-ink sm:text-4xl"><UsersRound aria-hidden="true" className="size-8 text-brand-primary-contrast" />Student management</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">Search registered students and review their current verification and profile completion status. Approved students remain in this directory.</p></div>
        <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/admin/verifications">Open review queue<ArrowRight aria-hidden="true" className="size-4" /></Link>
      </div>

      {statsError && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" role="alert">Student statistics could not be loaded.</p>}
      <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{statCards.map(([label, key]) => <Card className="rounded-2xl p-4" key={key}><p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-2xl font-semibold tracking-tight text-brand-ink">{number(stats, key)}</p></Card>)}</div>

      <Card className="mt-7 min-w-0 rounded-3xl p-4 sm:p-6">
        <form action="/admin/students" className="grid gap-3 lg:grid-cols-[1fr_190px_190px_auto]" method="get">
          <label className="relative"><span className="sr-only">Search students</span><Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-600" /><Input className="pl-10" maxLength={100} name="q" placeholder="Name, email, institution, course, branch or state" defaultValue={query} /></label>
          <label className="grid gap-1 text-xs font-medium text-slate-600">Verification status<select className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm text-brand-ink" name="status" defaultValue={status}><option value="all">All students</option><option value="approved">Approved</option><option value="pending_review">Pending</option><option value="rejected">Rejected</option><option value="expired">Expired</option><option value="revoked">Revoked</option><option value="not_submitted">Not submitted</option></select></label>
          <label className="grid gap-1 text-xs font-medium text-slate-600">Profile status<select className="min-h-12 rounded-xl border border-slate-300 bg-white px-3 text-sm text-brand-ink" name="completion" defaultValue={completion}><option value="all">All profiles</option><option value="complete">Profile complete</option><option value="incomplete">Profile incomplete</option></select></label>
          <button className="min-h-12 self-end rounded-xl bg-brand-primary-contrast px-5 text-sm font-semibold text-white hover:bg-brand-primary" type="submit">Apply filters</button>
        </form>
        {rowsError && <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900" role="alert">The student directory could not be loaded. Please retry.</p>}
        <div className="mt-5 hidden w-full min-w-0 max-w-full overflow-x-auto rounded-2xl border border-slate-100 lg:block">
          <table className="min-w-[900px] w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600"><tr><th className="px-4 py-3 font-semibold">Student</th><th className="px-4 py-3 font-semibold">Institution & academics</th><th className="px-4 py-3 font-semibold">Verification</th><th className="px-4 py-3 font-semibold">Profile</th><th className="px-4 py-3 font-semibold">Registered</th><th className="px-4 py-3 font-semibold"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody className="divide-y divide-slate-100 bg-white">{rows.map((student) => <tr className="align-top" key={student.user_id}>
              <td className="px-4 py-4"><div className="flex items-center gap-3"><StudentAvatar userId={student.user_id} name={student.full_name} hasPhoto={student.photo_available} /><div><p className="font-semibold text-brand-ink">{student.full_name}</p><p className="mt-1 text-xs text-slate-600">{student.email ?? "Email unavailable"}</p></div></div></td>
              <td className="px-4 py-4"><p className="font-medium text-brand-ink">{student.institution ?? "Institution pending review"}</p><p className="mt-1 text-xs leading-5 text-slate-600">{[student.course, student.branch, student.academic_year ? `Year ${student.academic_year}` : null].filter(Boolean).join(" · ") || "Academic details pending"}</p><p className="mt-1 text-xs text-slate-600">{[student.city,student.state].filter(Boolean).join(", ")}</p></td>
              <td className="px-4 py-4"><StatusBadge label={statusLabel[student.verification_status] ?? student.verification_status} tone={student.verification_status === "approved" ? "success" : student.verification_status === "revoked" ? "danger" : "warning"} />{student.approved_at && <p className="mt-2 text-xs text-slate-600">Approved {formatDate(student.approved_at)}</p>}</td>
              <td className="px-4 py-4"><StatusBadge label={student.profile_complete ? "Complete" : "Incomplete"} tone={student.profile_complete ? "success" : "neutral"} /></td>
              <td className="whitespace-nowrap px-4 py-4 text-slate-600">{formatDate(student.registered_at)}</td>
              <td className="px-4 py-4"><Link className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-primary-contrast hover:bg-brand-pale" href={`/admin/students/${student.user_id}`}>View profile<ArrowRight aria-hidden="true" className="size-3.5" /></Link></td>
            </tr>)}</tbody>
          </table>
          {!rows.length && !rowsError && <div className="border-t border-slate-100 px-4 py-10 text-center"><p className="font-semibold text-brand-ink">No students match these filters</p><p className="mt-2 text-sm text-slate-600">Try another name, email, institution or status.</p></div>}
        </div>
        <div className="mt-5 grid gap-3 lg:hidden">
          {rows.map((student) => (
            <Card className="min-w-0 rounded-2xl p-4" key={student.user_id}>
              <div className="flex min-w-0 items-start gap-3">
                <StudentAvatar userId={student.user_id} name={student.full_name} hasPhoto={student.photo_available} />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold text-brand-ink">{student.full_name}</p>
                  <p className="mt-1 break-all text-xs text-slate-600">{student.email ?? "Email unavailable"}</p>
                </div>
              </div>
              <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-4 text-sm">
                <div><dt className="text-xs font-medium text-slate-600">Institution</dt><dd className="mt-1 break-words font-medium text-brand-ink">{student.institution ?? "Institution pending review"}</dd></div>
                <div><dt className="text-xs font-medium text-slate-600">Academic details</dt><dd className="mt-1 text-slate-700">{[student.course, student.branch, student.academic_year ? `Year ${student.academic_year}` : null].filter(Boolean).join(" · ") || "Academic details pending"}</dd></div>
                <div><dt className="text-xs font-medium text-slate-600">Location</dt><dd className="mt-1 text-slate-700">{[student.city, student.state].filter(Boolean).join(", ") || "Location not provided"}</dd></div>
                <div className="flex flex-wrap items-center justify-between gap-2"><dt className="text-xs font-medium text-slate-600">Verification</dt><dd><StatusBadge label={statusLabel[student.verification_status] ?? student.verification_status} tone={student.verification_status === "approved" ? "success" : student.verification_status === "revoked" ? "danger" : "warning"} /></dd></div>
                <div className="flex flex-wrap items-center justify-between gap-2"><dt className="text-xs font-medium text-slate-600">Profile completion</dt><dd><StatusBadge label={student.profile_complete ? "Complete" : "Incomplete"} tone={student.profile_complete ? "success" : "neutral"} /></dd></div>
                <div className="flex flex-wrap items-center justify-between gap-2"><dt className="text-xs font-medium text-slate-600">Registered</dt><dd className="text-slate-700">{formatDate(student.registered_at)}</dd></div>
              </dl>
              <Link className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-brand-aqua px-3 text-sm font-semibold text-brand-primary-contrast hover:bg-brand-pale" href={`/admin/students/${student.user_id}`}>View profile<ArrowRight aria-hidden="true" className="size-4" /></Link>
            </Card>
          ))}
          {!rows.length && !rowsError && <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center"><p className="font-semibold text-brand-ink">No students match these filters</p><p className="mt-2 text-sm text-slate-600">Try another name, email, institution or status.</p></div>}
        </div>
        <div className="mt-4 flex flex-col justify-between gap-3 text-sm sm:flex-row sm:items-center"><p className="text-slate-600">Page {pageNumber} · {number(stats, "total_students")} students overall</p><div className="flex items-center gap-2"><Link aria-disabled={pageNumber <= 1} className={`inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 font-medium ${pageNumber <= 1 ? "pointer-events-none opacity-45" : "hover:bg-slate-50"}`} href={pageHref(Math.max(1,pageNumber-1))}><ArrowLeft aria-hidden="true" className="size-4" />Previous</Link><Link aria-disabled={rows.length < pageSize} className={`inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 px-3 font-medium ${rows.length < pageSize ? "pointer-events-none opacity-45" : "hover:bg-slate-50"}`} href={pageHref(pageNumber+1)}>Next<ArrowRight aria-hidden="true" className="size-4" /></Link></div></div>
      </Card>
    </div>
  );
}
