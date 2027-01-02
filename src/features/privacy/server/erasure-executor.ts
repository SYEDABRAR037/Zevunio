import "server-only";

import { createHash } from "node:crypto";
import { ACCOUNT_ERASURE_ORDER, type ErasureStep } from "./erasure-plan";

export type ErasureJob = {
  requestId: string;
  subjectUserId: string;
  verifiedSubjectUserId: string;
  state: "scheduled" | "processing" | "retryable" | "cancelled" | "completed";
  requestedAt: string;
  ownerReauthenticatedAt: string;
  eligibleAfter: string;
  cancelledAt: string | null;
};

export type ErasureStepState = "pending" | "running" | "retryable" | "completed";

/** Methods must be backed by durable transactions and a per-request database lock. */
export interface ErasureExecutionStore {
  withRequestLock<T>(requestId: string, action: () => Promise<T>): Promise<T | null>;
  current(requestId: string): Promise<ErasureJob | null>;
  setProcessing(requestId: string, startedAt: string): Promise<void>;
  stepState(requestId: string, step: ErasureStep): Promise<ErasureStepState>;
  markStep(requestId: string, step: ErasureStep, state: ErasureStepState, safeCode: string | null, at: string): Promise<void>;
  addTombstone(requestId: string, subjectDigest: string, completedAt: string): Promise<void>;
  complete(requestId: string, completedAt: string): Promise<void>;
  retryable(requestId: string, safeCode: string, at: string): Promise<void>;
}

export type ErasureStepAction = (context: {
  requestId: string;
  subjectUserId: string;
  subjectDigest: string;
  step: ErasureStep;
  pointsLedgerDisposition: "append_compensating_entries_only";
}) => Promise<void>;

export type ErasureExecutionResult =
  | { status: "completed"; requestId: string; stepsCompleted: number }
  | { status: "deferred"; requestId: string; eligibleAfter: string }
  | { status: "retryable"; requestId: string; failedStep: ErasureStep }
  | { status: "blocked"; requestId: string; reason: "gate_closed" | "owner_auth_required" | "not_actionable" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const DEFAULT_ERASURE_CANCELLATION_PERIOD_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Durable, resumable worker contract. The trusted request ledger must persist
 * the subject and recent-auth evidence captured at request time. Do not require
 * an active student session after the cancellation period, because a scheduled
 * worker must still be able to proceed. Each adapter action must be idempotent
 * by requestId because a process may die between its side effect and checkpoint
 * write. This function does not erase anything when its gate is shut.
 */
export async function executeAccountErasure(input: {
  gate: { allowed: boolean };
  subjectUserId: string;
  requestId: string;
  cancellationPeriodMs?: number;
  now?: Date;
  store: ErasureExecutionStore;
  actions: Record<ErasureStep, ErasureStepAction>;
}): Promise<ErasureExecutionResult> {
  const now = input.now ?? new Date();
  if (!input.gate.allowed) return { status: "blocked", requestId: input.requestId, reason: "gate_closed" };
  if (!UUID.test(input.subjectUserId)) {
    return { status: "blocked", requestId: input.requestId, reason: "owner_auth_required" };
  }
  if (!UUID.test(input.requestId) || Object.keys(input.actions).length !== ACCOUNT_ERASURE_ORDER.length
      || ACCOUNT_ERASURE_ORDER.some((step) => typeof input.actions[step] !== "function")) {
    return { status: "blocked", requestId: input.requestId, reason: "not_actionable" };
  }
  const lockedResult = await input.store.withRequestLock<ErasureExecutionResult>(input.requestId, async () => {
    const job = await input.store.current(input.requestId);
    if (!job || job.requestId !== input.requestId || job.subjectUserId !== input.subjectUserId
        || job.cancelledAt || job.state === "cancelled" || job.state === "completed") {
      return { status: "blocked", requestId: input.requestId, reason: "not_actionable" };
    }
    const requestedAt = Date.parse(job.requestedAt);
    const ownerReauthenticatedAt = Date.parse(job.ownerReauthenticatedAt);
    const eligibleAfter = Date.parse(job.eligibleAfter);
    const cancellationPeriodMs = input.cancellationPeriodMs ?? DEFAULT_ERASURE_CANCELLATION_PERIOD_MS;
    if (job.verifiedSubjectUserId !== job.subjectUserId || !Number.isFinite(requestedAt)
        || !Number.isFinite(ownerReauthenticatedAt) || ownerReauthenticatedAt > requestedAt
        || requestedAt - ownerReauthenticatedAt > 15 * 60 * 1000) {
      return { status: "blocked", requestId: input.requestId, reason: "owner_auth_required" };
    }
    if (!Number.isFinite(eligibleAfter) || requestedAt > now.getTime() + 60_000
        || !Number.isSafeInteger(cancellationPeriodMs) || cancellationPeriodMs <= 0
        || eligibleAfter < requestedAt + cancellationPeriodMs) {
      return { status: "blocked", requestId: input.requestId, reason: "not_actionable" };
    }
    if (eligibleAfter > now.getTime()) return { status: "deferred", requestId: input.requestId, eligibleAfter: job.eligibleAfter };
    const subjectDigest = createHash("sha256").update(`zevunio-erasure-tombstone-v1\0${job.subjectUserId}`).digest("hex");
    await input.store.setProcessing(job.requestId, now.toISOString());
    let stepsCompleted = 0;
    for (const step of ACCOUNT_ERASURE_ORDER) {
      const state = await input.store.stepState(job.requestId, step);
      if (state === "completed") { stepsCompleted += 1; continue; }
      await input.store.markStep(job.requestId, step, "running", null, now.toISOString());
      try {
        await input.actions[step]({
          requestId: job.requestId,
          subjectUserId: job.subjectUserId,
          subjectDigest,
          step,
          pointsLedgerDisposition: "append_compensating_entries_only",
        });
        if (step === "create_backup_erasure_tombstone") {
          await input.store.addTombstone(job.requestId, subjectDigest, now.toISOString());
        }
        await input.store.markStep(job.requestId, step, "completed", null, now.toISOString());
        stepsCompleted += 1;
      } catch {
        await input.store.markStep(job.requestId, step, "retryable", "step_failed", now.toISOString());
        await input.store.retryable(job.requestId, "step_failed", now.toISOString());
        return { status: "retryable", requestId: job.requestId, failedStep: step };
      }
    }
    await input.store.complete(job.requestId, now.toISOString());
    return { status: "completed", requestId: job.requestId, stepsCompleted };
  });
  return lockedResult ?? { status: "blocked", requestId: input.requestId, reason: "not_actionable" };
}
