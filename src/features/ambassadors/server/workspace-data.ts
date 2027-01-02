import "server-only";

import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

const TrainingModule = z.object({
  module_key: z.string(), version: z.number().int(), title: z.string(), body: z.string(), required: z.boolean(),
  display_order: z.number().int(), passing_score: z.number().int(),
  questions: z.array(z.object({ prompt: z.string(), options: z.array(z.string()) })),
  status: z.enum(["not_started", "in_progress", "completed"]), best_score: z.number().int(), attempts: z.number().int(),
});
const Training = z.object({ membership_id: z.string().uuid(), membership_status: z.string(),
  training_review_status: z.enum(["pending", "approved", "changes_requested"]), modules: z.array(TrainingModule) });
const Campaign = z.object({ campaign_id: z.string().uuid(), title: z.string(), description: z.string(), objective: z.string(),
  starts_at: z.string(), ends_at: z.string(), status: z.string(), approved_channels: z.array(z.string()), instructions: z.string(),
  task_requirements: z.string(), approval_requirements: z.string(),
  resources: z.array(z.object({ id: z.string().uuid(), label: z.string(), url: z.string().url() })) });
const Task = z.object({ assignment_id: z.string().uuid(), task_id: z.string().uuid(), title: z.string(), category: z.string(),
  description: z.string(), instructions: z.string(), estimated_minutes: z.number().int(), due_at: z.string(),
  evidence_requirements: z.string(), review_criteria: z.string(), status: z.string(), revision: z.number().int(),
  submission_status: z.string().nullable(), submission_limit: z.number().int(), public_post_url: z.string().nullable(),
  text_summary: z.string().nullable(), attendance_count: z.number().int().nullable(), collaboration_summary: z.string().nullable(),
  review_history: z.array(z.object({ decision: z.enum(["approved", "changes_requested", "rejected"]), reason: z.string(), reviewed_at: z.string() })) });
const CampaignAdmin = z.object({ campaign_id: z.string().uuid(), programme_id: z.string().uuid(), cohort_id: z.string().uuid(),
  title: z.string(), description: z.string(), objective: z.string(), starts_at: z.string(), ends_at: z.string(), status: z.string(),
  approved_channels: z.array(z.string()), instructions: z.string(), task_requirements: z.string(), approval_requirements: z.string(),
  programme_name: z.string(), cohort_name: z.string(), campuses: z.array(z.object({ college_id: z.string().uuid(), name: z.string() })) });
const Review = z.object({ submission_id: z.string().uuid(), assignment_id: z.string().uuid(), task_title: z.string(),
  campaign_title: z.string().nullable(), student_name: z.string(), college_name: z.string(), category: z.string(), revision: z.number().int(),
  public_post_url: z.string().nullable(), text_summary: z.string(), attendance_count: z.number().int().nullable(),
  collaboration_summary: z.string(), submitted_at: z.string() });
const TaskAssignee = z.object({ membership_id: z.string().uuid(), cohort_id: z.string().uuid(), college_id: z.string().uuid(),
  programme_name: z.string(), cohort_name: z.string(), student_name: z.string(), college_name: z.string() });
const AdminTask = z.object({ task_id: z.string().uuid(), cohort_id: z.string().uuid(), campaign_id: z.string().uuid().nullable(),
  title: z.string(), category: z.string(), status: z.string(), due_at: z.string(), cohort_name: z.string(),
  campaign_title: z.string().nullable(), assignee_count: z.number().int().nonnegative() });
const CampaignResource = z.object({ id: z.string().uuid(), label: z.string(), url: z.string().url(), active: z.boolean(), approved_at: z.string() });
const TrainingReview = z.object({ membership_id: z.string().uuid(), applicant_name: z.string(), programme_name: z.string(), cohort_name: z.string(),
  college_name: z.string(), review_status: z.enum(["pending", "approved", "changes_requested"]), required_modules: z.number().int(),
  completed_modules: z.number().int(), updated_at: z.string() });
const TaskCounts = z.object({ assigned: z.number().int(), under_review: z.number().int(), approved: z.number().int(),
  changes_requested: z.number().int(), rejected: z.number().int(), expired: z.number().int() });

type RpcResult = { data: unknown; error: { message: string } | null };
type RpcClient = { rpc(name: string, args?: Record<string, unknown>): Promise<RpcResult> };
async function read<T>(client: SupabaseClient<Database>, name: string, args: Record<string, unknown>, schema: z.ZodType<T>): Promise<T> {
  const result = await (client as unknown as RpcClient).rpc(name, args);
  if (result.error) throw new Error("Campus Ambassador workspace is temporarily unavailable.");
  const parsed = schema.safeParse(result.data);
  if (!parsed.success) throw new Error("Campus Ambassador workspace data could not be validated.");
  return parsed.data;
}

export type AmbassadorTraining = z.infer<typeof Training>;
export type AmbassadorTrainingModule = z.infer<typeof TrainingModule>;
export type AmbassadorCampaign = z.infer<typeof Campaign>;
export type AmbassadorTask = z.infer<typeof Task>;
export type AdminAmbassadorCampaign = z.infer<typeof CampaignAdmin>;
export type AmbassadorTaskReview = z.infer<typeof Review>;
export type AmbassadorTaskAssignee = z.infer<typeof TaskAssignee>;
export type AmbassadorTrainingReview = z.infer<typeof TrainingReview>;
export type AdminAmbassadorTask = z.infer<typeof AdminTask>;
export type AdminAmbassadorCampaignResource = z.infer<typeof CampaignResource>;

export function getAmbassadorTraining(client: SupabaseClient<Database>, membershipId: string) {
  return read(client, "my_campus_ambassador_training", { p_membership_id: membershipId }, Training);
}
export function getAmbassadorCampaigns(client: SupabaseClient<Database>, membershipId: string) {
  return read(client, "my_campus_ambassador_campaigns", { p_membership_id: membershipId }, z.array(Campaign));
}
export function getAmbassadorTasks(client: SupabaseClient<Database>, membershipId: string, offset = 0) {
  return read(client, "my_campus_ambassador_tasks", { p_membership_id: membershipId, p_limit: 25, p_offset: offset, p_assignment_id: null },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(Task), counts: TaskCounts }));
}
export async function getAmbassadorTask(client: SupabaseClient<Database>, membershipId: string, assignmentId: string) {
  const result = await read(client, "my_campus_ambassador_tasks", { p_membership_id: membershipId, p_limit: 1, p_offset: 0, p_assignment_id: assignmentId },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(Task), counts: TaskCounts }));
  return result.rows[0] ?? null;
}
export function getAdminAmbassadorCampaigns(client: SupabaseClient<Database>, offset = 0) {
  return read(client, "admin_campus_ambassador_campaigns", { p_limit: 25, p_offset: offset },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(CampaignAdmin) }));
}
export function getAdminAmbassadorTrainingReviews(client: SupabaseClient<Database>) {
  return read(client, "admin_campus_ambassador_training_reviews", { p_limit: 25, p_offset: 0 },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(TrainingReview) }));
}
export function getAdminAmbassadorTaskReviews(client: SupabaseClient<Database>, filters: { offset?: number; campaignId?: string; cohortId?: string; collegeId?: string } = {}) {
  return read(client, "admin_campus_ambassador_task_reviews", { p_limit: 25, p_offset: filters.offset ?? 0,
    p_campaign_id: filters.campaignId ?? null, p_cohort_id: filters.cohortId ?? null, p_college_id: filters.collegeId ?? null },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(Review) }));
}
export function getAdminAmbassadorTaskAssignees(client: SupabaseClient<Database>) {
  return read(client, "admin_campus_ambassador_task_assignees", { p_limit: 250, p_offset: 0 },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(TaskAssignee) }));
}
export function getAdminAmbassadorTasks(client: SupabaseClient<Database>, offset = 0) {
  return read(client, "admin_campus_ambassador_tasks", { p_limit: 25, p_offset: offset },
    z.object({ total: z.number().int().nonnegative(), rows: z.array(AdminTask) }));
}
export function getAdminAmbassadorCampaignResources(client: SupabaseClient<Database>, campaignId: string) {
  return read(client, "admin_campus_ambassador_campaign_resources", { p_campaign_id: campaignId }, z.array(CampaignResource));
}
