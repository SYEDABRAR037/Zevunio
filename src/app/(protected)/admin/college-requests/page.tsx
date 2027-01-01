import Link from "next/link";
import { ArrowLeft, Building2, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CollegeMergeSelector } from "@/features/onboarding/college-merge-selector";
import { reviewAcademicProgrammeRequest, reviewCollegeRequest } from "@/features/onboarding/college-request-review-actions";
import { requireReviewer } from "@/features/verification/reviewer-access";

export const metadata = { title: "Institution requests" };
export const dynamic = "force-dynamic";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(value));
}

export default async function CollegeRequestsReviewPage({ searchParams }: { searchParams: Promise<{ updated?: string; programmeUpdated?: string; error?: string }> }) {
  const { supabase } = await requireReviewer("/admin/college-requests");
  const [{ data: requests, error: listError }, { data: programmeRequests, error: programmeListError }, params] = await Promise.all([
    supabase.from("college_requests").select("id, proposed_name, state, city, website_url, created_at").eq("status", "pending_review").order("created_at").limit(100),
    supabase.from("academic_programme_requests").select("id, college_id, proposed_name, discipline, created_at").eq("status", "pending_review").order("created_at").limit(100),
    searchParams,
  ]);
  const collegeIds = [...new Set((programmeRequests ?? []).map(({ college_id }) => college_id))];
  const { data: programmeColleges } = collegeIds.length
    ? await supabase.from("colleges").select("id, name, city, state").in("id", collegeIds)
    : { data: [] };
  const collegeById = new Map((programmeColleges ?? []).map((college) => [college.id, college]));

  return (
    <div className="mx-auto max-w-5xl">
      <Link className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-brand-primary-contrast hover:text-brand-forest" href="/admin/verifications"><ArrowLeft aria-hidden="true" className="size-4" />Back to verification review</Link>
      <div className="mt-6 flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-brand-pale text-brand-primary-contrast"><Building2 aria-hidden="true" className="size-5" /></span>
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Restricted reviewer access</p><h1 className="mt-1 text-3xl font-semibold tracking-[-0.05em] text-brand-ink">Institution requests</h1></div>
      </div>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600">Check requests against official institution sources. Directory entries support student selection and do not verify an applicant’s identity or an organisation’s authority.</p>
      {params.updated && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">The institution request decision was saved.</p>}
      {params.programmeUpdated && <p className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">The programme request decision was saved.</p>}
      {params.error && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">The request could not be reviewed. Confirm the source details and refresh the queue.</p>}
      {listError && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">The review queue could not be loaded.</p>}
      {programmeListError && <p className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900" role="alert">The programme review queue could not be loaded.</p>}

      {!requests?.length ? (
        <Card className="mt-7 rounded-2xl border-dashed p-6 text-sm text-slate-600">There are no institution requests waiting for review.</Card>
      ) : (
        <ul className="mt-7 grid gap-5">
          {requests.map((request) => (
            <li key={request.id}>
              <Card className="rounded-2xl p-5 sm:p-7">
                <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                  <div><h2 className="text-lg font-semibold text-brand-ink">{request.proposed_name}</h2><p className="mt-1 text-sm text-slate-600">{request.city}, {request.state}</p><p className="mt-1 text-xs text-slate-500">Submitted {formatDate(request.created_at)} · Pending review</p></div>
                  {request.website_url && <a className="min-h-10 text-sm font-semibold text-brand-primary-contrast underline-offset-4 hover:underline" href={request.website_url} rel="noreferrer" target="_blank">Open submitted website</a>}
                </div>

                <form action={reviewCollegeRequest} className="mt-6 grid gap-4 border-t border-slate-100 pt-5">
                  <input name="requestId" type="hidden" value={request.id} />
                  <input name="decision" type="hidden" value="accepted" />
                  <p className="text-sm font-semibold text-brand-ink">Approve as a new directory institution</p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="grid gap-2 text-sm font-medium text-slate-700">Institution type
                      <select className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" name="institutionType">
                        <option value="college">College</option><option value="university">University</option><option value="institute">Institute</option><option value="standalone">Standalone institution</option><option value="other">Other higher education institution</option>
                      </select>
                    </label>
                    <label className="grid gap-2 text-sm font-medium text-slate-700">Official source URL (required)
                      <input className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" defaultValue={request.website_url ?? ""} name="sourceUrl" placeholder="https://institution.edu.in" type="url" />
                    </label>
                  </div>
                  <label className="grid gap-2 text-sm font-medium text-slate-700">Reviewer note, optional
                    <input className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" maxLength={500} name="decisionNote" />
                  </label>
                  <div><Button type="submit"><Check aria-hidden="true" className="size-4" />Approve after source review</Button></div>
                </form>

                <form action={reviewCollegeRequest} className="mt-6 grid gap-4 border-t border-slate-100 pt-5">
                  <input name="requestId" type="hidden" value={request.id} />
                  <input name="decision" type="hidden" value="accepted" />
                  <input name="institutionType" type="hidden" value="college" />
                  <p className="text-sm font-semibold text-brand-ink">Merge into an existing directory institution</p>
                  <CollegeMergeSelector name="merge_into_college_id" />
                  <div><Button variant="secondary" type="submit"><Check aria-hidden="true" className="size-4" />Merge request</Button></div>
                </form>

                <form action={reviewCollegeRequest} className="mt-6 flex justify-end border-t border-slate-100 pt-5">
                  <input name="requestId" type="hidden" value={request.id} />
                  <input name="decision" type="hidden" value="rejected" />
                  <Button variant="secondary" type="submit"><X aria-hidden="true" className="size-4" />Reject request</Button>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <section aria-labelledby="programme-request-heading" className="mt-12">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-primary-contrast">Academic directory</p><h2 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-brand-ink" id="programme-request-heading">Programme requests</h2></div>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Check the programme against an official institution source before adding institution-specific options. Approval records the source and typical duration.</p>
        {!programmeRequests?.length ? (
          <Card className="mt-5 rounded-2xl border-dashed p-6 text-sm text-slate-600">There are no programme requests waiting for review.</Card>
        ) : (
          <ul className="mt-5 grid gap-5">
            {programmeRequests.map((request) => {
              const college = collegeById.get(request.college_id);
              return (
                <li key={request.id}>
                  <Card className="rounded-2xl p-5 sm:p-7">
                    <h3 className="text-lg font-semibold text-brand-ink">{request.proposed_name}</h3>
                    <p className="mt-1 text-sm text-slate-600">{college ? `${college.name} · ${college.city ?? ""}${college.state ? `, ${college.state}` : ""}` : "Institution details unavailable"}</p>
                    <p className="mt-1 text-xs text-slate-500">{request.discipline} · Submitted {formatDate(request.created_at)} · Pending review</p>
                    <form action={reviewAcademicProgrammeRequest} className="mt-5 grid gap-4 border-t border-slate-100 pt-5">
                      <input name="requestId" type="hidden" value={request.id} />
                      <input name="decision" type="hidden" value="accepted" />
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="grid gap-2 text-sm font-medium text-slate-700">Official programme source URL (required)
                          <input className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" name="sourceUrl" placeholder="https://institution.edu.in/programmes" type="url" />
                        </label>
                        <label className="grid gap-2 text-sm font-medium text-slate-700">Typical duration (years)
                          <select className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" defaultValue="4" name="durationYears">
                            {Array.from({ length: 8 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1} {index === 0 ? "year" : "years"}</option>)}
                          </select>
                        </label>
                      </div>
                      <label className="grid gap-2 text-sm font-medium text-slate-700">Reviewer note, optional
                        <input className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary" maxLength={500} name="decisionNote" />
                      </label>
                      <div className="flex flex-wrap justify-between gap-3">
                        <Button type="submit"><Check aria-hidden="true" className="size-4" />Approve after source review</Button>
                      </div>
                    </form>
                    <form action={reviewAcademicProgrammeRequest} className="mt-3 flex justify-end">
                      <input name="requestId" type="hidden" value={request.id} />
                      <input name="decision" type="hidden" value="rejected" />
                      <Button type="submit" variant="secondary"><X aria-hidden="true" className="size-4" />Reject request</Button>
                    </form>
                  </Card>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
