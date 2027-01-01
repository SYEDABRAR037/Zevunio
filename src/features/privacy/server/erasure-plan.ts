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

/** Planning only. There is deliberately no database, Storage, or Auth executor. */
export function planAccountErasure(gate: PrivacyGateResult) {
  return {
    policyGateOpen: gate.allowed,
    policyVersion: gate.allowed ? gate.policyVersion : null,
    steps: ACCOUNT_ERASURE_ORDER,
    executionAvailable: false as const,
    reason: gate.allowed
      ? "executor_not_implemented_until_catalog_and_retention_review"
      : gate.code,
  };
}
