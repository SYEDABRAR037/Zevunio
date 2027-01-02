import "server-only";

import type { PrivacyGateResult } from "./execution-gates";

export type ErasureStep =
  | "verify_recent_auth_and_ownership"
  | "cancel_before_irreversible_work"
  | "mark_processing_and_block_access"
  | "cancel_queued_jobs_and_revoke_public_tokens"
  | "delete_private_storage_through_storage_api_and_confirm"
  | "remove_or_anonymize_owned_relational_records"
  | "reconcile_referrals_and_impact_ledger"
  | "write_minimized_processing_audit"
  | "delete_auth_user_after_storage_cleanup"
  | "verify_no_owned_objects_or_actionable_rows"
  | "create_backup_erasure_tombstone"
  | "send_policy_approved_completion_notice";

export const ACCOUNT_ERASURE_ORDER: readonly ErasureStep[] = [
  "verify_recent_auth_and_ownership",
  "cancel_before_irreversible_work",
  "mark_processing_and_block_access",
  "cancel_queued_jobs_and_revoke_public_tokens",
  "delete_private_storage_through_storage_api_and_confirm",
  "remove_or_anonymize_owned_relational_records",
  "reconcile_referrals_and_impact_ledger",
  "write_minimized_processing_audit",
  "delete_auth_user_after_storage_cleanup",
  "verify_no_owned_objects_or_actionable_rows",
  "create_backup_erasure_tombstone",
  "send_policy_approved_completion_notice",
] as const;

/**
 * The durable request/checkpoint repository and subject-scoped Storage
 * inventory adapter exist, but there are no policy-approved row-disposition,
 * Auth deletion, backup-provider, or completion-notice actions. Keep execution
 * unavailable until those handlers are independently reviewed and accepted.
 */
export function planAccountErasure(gate: PrivacyGateResult) {
  return {
    policyGateOpen: gate.allowed,
    policyVersion: gate.allowed ? gate.policyVersion : null,
    steps: ACCOUNT_ERASURE_ORDER,
    executionAvailable: false as const,
    reason: gate.allowed
      ? "destructive_actions_and_policy_acceptance_required"
      : gate.code,
  };
}
