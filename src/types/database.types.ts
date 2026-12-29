
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {

  "public": {
          Tables: {
            "academic_branches": {
                  Row: {
                    "college_id": string | null,"course_id": string | null,"created_at": string,"discipline": string,"duration_years": number | null,"id": string,"is_active": boolean,"is_course_legacy_alias": boolean,"name": string,"source_checked_at": string | null,"source_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "college_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"discipline"?: string,"duration_years"?: number | null,"id"?: string,"is_active"?: boolean,"is_course_legacy_alias"?: boolean,"name": string,"source_checked_at"?: string | null,"source_url"?: string | null
                  }
                  Update: {
                    "college_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"discipline"?: string,"duration_years"?: number | null,"id"?: string,"is_active"?: boolean,"is_course_legacy_alias"?: boolean,"name"?: string,"source_checked_at"?: string | null,"source_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_branches_college_id_fkey"
      columns: ["college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academic_branches_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "academic_courses"
      referencedColumns: ["id"]
    }
                  ]
                },"academic_courses": {
                  Row: {
                    "aliases": (string)[],"code": string,"course_kind": string,"created_at": string,"discipline": string,"education_level": Database["public"]['Enums']["academic_education_level"],"id": string,"is_active": boolean,"maximum_duration_years": number | null,"minimum_duration_years": number | null,"name": string,"requires_specialisation": boolean,"typical_duration_years": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"code": string,"course_kind": string,"created_at"?: string,"discipline": string,"education_level": Database["public"]['Enums']["academic_education_level"],"id"?: string,"is_active"?: boolean,"maximum_duration_years"?: number | null,"minimum_duration_years"?: number | null,"name": string,"requires_specialisation"?: boolean,"typical_duration_years"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "aliases"?: (string)[],"code"?: string,"course_kind"?: string,"created_at"?: string,"discipline"?: string,"education_level"?: Database["public"]['Enums']["academic_education_level"],"id"?: string,"is_active"?: boolean,"maximum_duration_years"?: number | null,"minimum_duration_years"?: number | null,"name"?: string,"requires_specialisation"?: boolean,"typical_duration_years"?: number | null,"updated_at"?: string
                  }
                  Relationships: [

                  ]
                },"academic_programme_requests": {
                  Row: {
                    "college_id": string,"created_at": string,"decision_note": string | null,"discipline": string,"id": string,"proposed_name": string,"requester_id": string,"resulting_branch_id": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"source_url": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "college_id": string,"created_at"?: string,"decision_note"?: string | null,"discipline": string,"id"?: string,"proposed_name": string,"requester_id": string,"resulting_branch_id"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source_url"?: string | null,"status"?: string
                  }
                  Update: {
                    "college_id"?: string,"created_at"?: string,"decision_note"?: string | null,"discipline"?: string,"id"?: string,"proposed_name"?: string,"requester_id"?: string,"resulting_branch_id"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"source_url"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academic_programme_requests_college_id_fkey"
      columns: ["college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academic_programme_requests_resulting_branch_id_fkey"
      columns: ["resulting_branch_id"]
isOneToOne: false
      referencedRelation: "academic_branches"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity_id": string | null,"entity_type": string,"id": string,"metadata": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type": string,"id"?: string,"metadata"?: NonNullable<Json>
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_type"?: string,"id"?: string,"metadata"?: NonNullable<Json>
                  }
                  Relationships: [

                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [

                  ]
                },"college_aliases": {
                  Row: {
                    "alias": string,"college_id": string,"created_at": string,"id": string,"provenance_status": string,"source_name": string,"source_url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"college_id": string,"created_at"?: string,"id"?: string,"provenance_status"?: string,"source_name": string,"source_url": string
                  }
                  Update: {
                    "alias"?: string,"college_id"?: string,"created_at"?: string,"id"?: string,"provenance_status"?: string,"source_name"?: string,"source_url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "college_aliases_college_id_fkey"
      columns: ["college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    }
                  ]
                },"college_requests": {
                  Row: {
                    "city": string,"created_at": string,"decision_note": string | null,"id": string,"merged_into_college_id": string | null,"proposed_name": string,"requester_id": string,"reviewed_at": string | null,"reviewed_by": string | null,"state": string,"status": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"created_at"?: string,"decision_note"?: string | null,"id"?: string,"merged_into_college_id"?: string | null,"proposed_name": string,"requester_id": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"state": string,"status"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "city"?: string,"created_at"?: string,"decision_note"?: string | null,"id"?: string,"merged_into_college_id"?: string | null,"proposed_name"?: string,"requester_id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"state"?: string,"status"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "college_requests_merged_into_college_id_fkey"
      columns: ["merged_into_college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    }
                  ]
                },"colleges": {
                  Row: {
                    "affiliating_university_id": string | null,"aishe_code": string | null,"city": string | null,"country_code": string,"created_at": string,"district": string | null,"id": string,"institution_type": string | null,"is_active": boolean,"name": string,"ownership_type": string | null,"provenance_status": string,"source_checked_at": string | null,"source_institution_id": string | null,"source_license_status": string,"source_location_label": string | null,"source_name": string | null,"source_parent_location_label": string | null,"source_references": (string)[],"source_system": string | null,"source_updated_at": string | null,"source_website_candidate": string | null,"state": string | null,"updated_at": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "affiliating_university_id"?: string | null,"aishe_code"?: string | null,"city"?: string | null,"country_code"?: string,"created_at"?: string,"district"?: string | null,"id"?: string,"institution_type"?: string | null,"is_active"?: boolean,"name": string,"ownership_type"?: string | null,"provenance_status"?: string,"source_checked_at"?: string | null,"source_institution_id"?: string | null,"source_license_status"?: string,"source_location_label"?: string | null,"source_name"?: string | null,"source_parent_location_label"?: string | null,"source_references"?: (string)[],"source_system"?: string | null,"source_updated_at"?: string | null,"source_website_candidate"?: string | null,"state"?: string | null,"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "affiliating_university_id"?: string | null,"aishe_code"?: string | null,"city"?: string | null,"country_code"?: string,"created_at"?: string,"district"?: string | null,"id"?: string,"institution_type"?: string | null,"is_active"?: boolean,"name"?: string,"ownership_type"?: string | null,"provenance_status"?: string,"source_checked_at"?: string | null,"source_institution_id"?: string | null,"source_license_status"?: string,"source_location_label"?: string | null,"source_name"?: string | null,"source_parent_location_label"?: string | null,"source_references"?: (string)[],"source_system"?: string | null,"source_updated_at"?: string | null,"source_website_candidate"?: string | null,"state"?: string | null,"updated_at"?: string,"website_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "colleges_affiliating_university_id_fkey"
      columns: ["affiliating_university_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    }
                  ]
                },"indian_states": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"region_kind": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"region_kind": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"region_kind"?: string
                  }
                  Relationships: [

                  ]
                },"interest_categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [

                  ]
                },"interests": {
                  Row: {
                    "category_id": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "interests_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "interest_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_appeals": {
                  Row: {
                    "applicant_id": string,"created_at": string,"decision_id": string | null,"explanation": string,"id": string,"internal_note": string | null,"public_response": string | null,"restriction_id": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"subject_organisation_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "applicant_id": string,"created_at"?: string,"decision_id"?: string | null,"explanation": string,"id"?: string,"internal_note"?: string | null,"public_response"?: string | null,"restriction_id"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"subject_organisation_id"?: string | null
                  }
                  Update: {
                    "applicant_id"?: string,"created_at"?: string,"decision_id"?: string | null,"explanation"?: string,"id"?: string,"internal_note"?: string | null,"public_response"?: string | null,"restriction_id"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"subject_organisation_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_appeals_decision_id_fkey"
      columns: ["decision_id"]
isOneToOne: false
      referencedRelation: "moderation_decisions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_appeals_restriction_id_fkey"
      columns: ["restriction_id"]
isOneToOne: false
      referencedRelation: "platform_restrictions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_appeals_subject_organisation_id_fkey"
      columns: ["subject_organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_case_notes": {
                  Row: {
                    "author_id": string,"body": string,"case_id": string,"created_at": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"body": string,"case_id": string,"created_at"?: string,"id"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"case_id"?: string,"created_at"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_case_notes_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "moderation_cases"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_case_reports": {
                  Row: {
                    "case_id": string,"created_at": string,"linked_by": string,"report_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "case_id": string,"created_at"?: string,"linked_by": string,"report_id": string
                  }
                  Update: {
                    "case_id"?: string,"created_at"?: string,"linked_by"?: string,"report_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_case_reports_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "moderation_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_case_reports_report_id_fkey"
      columns: ["report_id"]
isOneToOne: true
      referencedRelation: "reports"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_cases": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"created_by": string,"id": string,"priority": string,"reference_code": string,"resolution_reason": string | null,"resolved_at": string | null,"status": string,"subject_opportunity_id": string | null,"subject_organisation_id": string | null,"subject_user_id": string | null,"summary": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"created_by": string,"id"?: string,"priority"?: string,"reference_code"?: string,"resolution_reason"?: string | null,"resolved_at"?: string | null,"status"?: string,"subject_opportunity_id"?: string | null,"subject_organisation_id"?: string | null,"subject_user_id"?: string | null,"summary"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"created_by"?: string,"id"?: string,"priority"?: string,"reference_code"?: string,"resolution_reason"?: string | null,"resolved_at"?: string | null,"status"?: string,"subject_opportunity_id"?: string | null,"subject_organisation_id"?: string | null,"subject_user_id"?: string | null,"summary"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_cases_subject_opportunity_id_fkey"
      columns: ["subject_opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_cases_subject_opportunity_id_fkey"
      columns: ["subject_opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_cases_subject_opportunity_id_fkey"
      columns: ["subject_opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_cases_subject_opportunity_id_fkey"
      columns: ["subject_opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_cases_subject_organisation_id_fkey"
      columns: ["subject_organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"moderation_decisions": {
                  Row: {
                    "action": string,"actor_id": string | null,"case_id": string | null,"created_at": string,"id": string,"internal_reason": string | null,"opportunity_id": string | null,"previous_state": NonNullable<Json>,"public_reason": string | null,"resulting_state": NonNullable<Json>,"subject_organisation_id": string | null,"subject_user_id": string | null,"target_id": string,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"case_id"?: string | null,"created_at"?: string,"id"?: string,"internal_reason"?: string | null,"opportunity_id"?: string | null,"previous_state"?: NonNullable<Json>,"public_reason"?: string | null,"resulting_state"?: NonNullable<Json>,"subject_organisation_id"?: string | null,"subject_user_id"?: string | null,"target_id": string,"target_type": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"case_id"?: string | null,"created_at"?: string,"id"?: string,"internal_reason"?: string | null,"opportunity_id"?: string | null,"previous_state"?: NonNullable<Json>,"public_reason"?: string | null,"resulting_state"?: NonNullable<Json>,"subject_organisation_id"?: string | null,"subject_user_id"?: string | null,"target_id"?: string,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "moderation_decisions_case_id_fkey"
      columns: ["case_id"]
isOneToOne: false
      referencedRelation: "moderation_cases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_decisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_decisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_decisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_decisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "moderation_decisions_subject_organisation_id_fkey"
      columns: ["subject_organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "deadline_reminders_enabled": boolean,"digest_frequency": string,"digest_last_checked_on": string | null,"email_deadline_reminders": boolean,"email_digests": boolean,"email_enabled": boolean,"email_event_reminders": boolean,"email_opportunity_alerts": boolean,"in_app_deadline_reminders": boolean,"in_app_event_reminders": boolean,"in_app_material_updates": boolean,"in_app_opportunity_alerts": boolean,"push_enabled": boolean,"quiet_hours_end": string | null,"quiet_hours_start": string | null,"reminder_lead_hours": (number)[],"timezone": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "deadline_reminders_enabled"?: boolean,"digest_frequency"?: string,"digest_last_checked_on"?: string | null,"email_deadline_reminders"?: boolean,"email_digests"?: boolean,"email_enabled"?: boolean,"email_event_reminders"?: boolean,"email_opportunity_alerts"?: boolean,"in_app_deadline_reminders"?: boolean,"in_app_event_reminders"?: boolean,"in_app_material_updates"?: boolean,"in_app_opportunity_alerts"?: boolean,"push_enabled"?: boolean,"quiet_hours_end"?: string | null,"quiet_hours_start"?: string | null,"reminder_lead_hours"?: (number)[],"timezone"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "deadline_reminders_enabled"?: boolean,"digest_frequency"?: string,"digest_last_checked_on"?: string | null,"email_deadline_reminders"?: boolean,"email_digests"?: boolean,"email_enabled"?: boolean,"email_event_reminders"?: boolean,"email_opportunity_alerts"?: boolean,"in_app_deadline_reminders"?: boolean,"in_app_event_reminders"?: boolean,"in_app_material_updates"?: boolean,"in_app_opportunity_alerts"?: boolean,"push_enabled"?: boolean,"quiet_hours_end"?: string | null,"quiet_hours_start"?: string | null,"reminder_lead_hours"?: (number)[],"timezone"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "archived_at": string | null,"body": string,"created_at": string,"dedupe_key": string | null,"delivered_at": string | null,"id": string,"kind": string,"opportunity_id": string | null,"read_at": string | null,"scheduled_for": string | null,"source_event_key": string | null,"target_path": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"body": string,"created_at"?: string,"dedupe_key"?: string | null,"delivered_at"?: string | null,"id"?: string,"kind": string,"opportunity_id"?: string | null,"read_at"?: string | null,"scheduled_for"?: string | null,"source_event_key"?: string | null,"target_path"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"delivered_at"?: string | null,"id"?: string,"kind"?: string,"opportunity_id"?: string | null,"read_at"?: string | null,"scheduled_for"?: string | null,"source_event_key"?: string | null,"target_path"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"opportunities": {
                  Row: {
                    "banner_alt_text": string | null,"banner_path": string | null,"category_id": string,"city": string | null,"country_code": string,"created_at": string,"created_by": string,"currency_code": string,"description": string,"district": string | null,"eligibility_mode": string,"ends_at": string | null,"host_institution_id": string | null,"host_name": string | null,"id": string,"maximum_team_size": number | null,"minimum_team_size": number | null,"moderation_state": string,"moderation_state_changed_at": string | null,"moderation_state_changed_by": string | null,"official_url": string | null,"opportunity_type_id": string | null,"organisation_id": string | null,"participation_format": Database["public"]['Enums']["participation_format"],"participation_mode": Database["public"]['Enums']["participation_mode"],"prize_information": string | null,"published_at": string | null,"registration_deadline": string,"registration_fee": number,"registration_opens_at": string | null,"registration_url": string,"search_document": unknown,"source_url": string | null,"starts_at": string | null,"state": string | null,"status": Database["public"]['Enums']["opportunity_status"],"title": string,"updated_at": string,"venue": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "banner_alt_text"?: string | null,"banner_path"?: string | null,"category_id": string,"city"?: string | null,"country_code": string,"created_at"?: string,"created_by": string,"currency_code"?: string,"description": string,"district"?: string | null,"eligibility_mode"?: string,"ends_at"?: string | null,"host_institution_id"?: string | null,"host_name"?: string | null,"id"?: string,"maximum_team_size"?: number | null,"minimum_team_size"?: number | null,"moderation_state"?: string,"moderation_state_changed_at"?: string | null,"moderation_state_changed_by"?: string | null,"official_url"?: string | null,"opportunity_type_id"?: string | null,"organisation_id"?: string | null,"participation_format": Database["public"]['Enums']["participation_format"],"participation_mode"?: Database["public"]['Enums']["participation_mode"],"prize_information"?: string | null,"published_at"?: string | null,"registration_deadline": string,"registration_fee"?: number,"registration_opens_at"?: string | null,"registration_url": string,"search_document"?: never,"source_url"?: string | null,"starts_at"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"],"title": string,"updated_at"?: string,"venue"?: string | null
                  }
                  Update: {
                    "banner_alt_text"?: string | null,"banner_path"?: string | null,"category_id"?: string,"city"?: string | null,"country_code"?: string,"created_at"?: string,"created_by"?: string,"currency_code"?: string,"description"?: string,"district"?: string | null,"eligibility_mode"?: string,"ends_at"?: string | null,"host_institution_id"?: string | null,"host_name"?: string | null,"id"?: string,"maximum_team_size"?: number | null,"minimum_team_size"?: number | null,"moderation_state"?: string,"moderation_state_changed_at"?: string | null,"moderation_state_changed_by"?: string | null,"official_url"?: string | null,"opportunity_type_id"?: string | null,"organisation_id"?: string | null,"participation_format"?: Database["public"]['Enums']["participation_format"],"participation_mode"?: Database["public"]['Enums']["participation_mode"],"prize_information"?: string | null,"published_at"?: string | null,"registration_deadline"?: string,"registration_fee"?: number,"registration_opens_at"?: string | null,"registration_url"?: string,"search_document"?: never,"source_url"?: string | null,"starts_at"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"],"title"?: string,"updated_at"?: string,"venue"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunities_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_host_institution_id_fkey"
      columns: ["host_institution_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_opportunity_type_id_fkey"
      columns: ["opportunity_type_id"]
isOneToOne: false
      referencedRelation: "opportunity_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_eligibility": {
                  Row: {
                    "academic_year": number | null,"branch_id": string | null,"college_id": string | null,"country_code": string | null,"course_id": string | null,"created_at": string,"education_level": Database["public"]['Enums']["academic_education_level"] | null,"graduation_year": number | null,"group_id": string,"id": string,"opportunity_id": string,"state": string | null,"stream": string | null,"stream_course_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_year"?: number | null,"branch_id"?: string | null,"college_id"?: string | null,"country_code"?: string | null,"course_id"?: string | null,"created_at"?: string,"education_level"?: Database["public"]['Enums']["academic_education_level"] | null,"graduation_year"?: number | null,"group_id": string,"id"?: string,"opportunity_id": string,"state"?: string | null,"stream"?: string | null,"stream_course_id"?: string | null
                  }
                  Update: {
                    "academic_year"?: number | null,"branch_id"?: string | null,"college_id"?: string | null,"country_code"?: string | null,"course_id"?: string | null,"created_at"?: string,"education_level"?: Database["public"]['Enums']["academic_education_level"] | null,"graduation_year"?: number | null,"group_id"?: string,"id"?: string,"opportunity_id"?: string,"state"?: string | null,"stream"?: string | null,"stream_course_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_eligibility_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "academic_branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_eligibility_college_id_fkey"
      columns: ["college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_eligibility_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "academic_courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_eligibility_group_id_opportunity_id_fkey"
      columns: ["group_id","opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunity_eligibility_groups"
      referencedColumns: ["id","opportunity_id"]
    },{
      foreignKeyName: "opportunity_eligibility_stream_course_id_fkey"
      columns: ["stream_course_id"]
isOneToOne: false
      referencedRelation: "academic_courses"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_eligibility_groups": {
                  Row: {
                    "created_at": string,"criterion": Database["public"]['Enums']["eligibility_criterion"],"description": string | null,"id": string,"operator": Database["public"]['Enums']["eligibility_operator"],"opportunity_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"criterion": Database["public"]['Enums']["eligibility_criterion"],"description"?: string | null,"id"?: string,"operator"?: Database["public"]['Enums']["eligibility_operator"],"opportunity_id": string
                  }
                  Update: {
                    "created_at"?: string,"criterion"?: Database["public"]['Enums']["eligibility_criterion"],"description"?: string | null,"id"?: string,"operator"?: Database["public"]['Enums']["eligibility_operator"],"opportunity_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_eligibility_groups_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_eligibility_groups_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_eligibility_groups_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_eligibility_groups_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_interests": {
                  Row: {
                    "created_at": string,"interest_id": string,"opportunity_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"interest_id": string,"opportunity_id": string
                  }
                  Update: {
                    "created_at"?: string,"interest_id"?: string,"opportunity_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_interests_interest_id_fkey"
      columns: ["interest_id"]
isOneToOne: false
      referencedRelation: "interests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_interests_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_interests_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_interests_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_interests_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_moderation_history": {
                  Row: {
                    "created_at": string,"decision": string,"feedback": string | null,"id": string,"opportunity_id": string,"organisation_id": string,"related_revision_id": string | null,"reviewer_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decision": string,"feedback"?: string | null,"id"?: string,"opportunity_id": string,"organisation_id": string,"related_revision_id"?: string | null,"reviewer_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"decision"?: string,"feedback"?: string | null,"id"?: string,"opportunity_id"?: string,"organisation_id"?: string,"related_revision_id"?: string | null,"reviewer_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_moderation_history_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_moderation_history_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_moderation_history_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_moderation_history_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_moderation_history_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_moderation_history_related_revision_id_fkey"
      columns: ["related_revision_id"]
isOneToOne: false
      referencedRelation: "opportunity_revisions"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_revisions": {
                  Row: {
                    "base_updated_at": string,"created_at": string,"decision_kind": string | null,"id": string,"opportunity_id": string,"organisation_id": string,"proposed_by": string,"proposed_content": NonNullable<Json>,"reviewed_at": string | null,"reviewed_by": string | null,"reviewer_feedback": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_updated_at": string,"created_at"?: string,"decision_kind"?: string | null,"id"?: string,"opportunity_id": string,"organisation_id": string,"proposed_by": string,"proposed_content": NonNullable<Json>,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewer_feedback"?: string | null,"status"?: string
                  }
                  Update: {
                    "base_updated_at"?: string,"created_at"?: string,"decision_kind"?: string | null,"id"?: string,"opportunity_id"?: string,"organisation_id"?: string,"proposed_by"?: string,"proposed_content"?: NonNullable<Json>,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewer_feedback"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_revisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_revisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_revisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_revisions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_revisions_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_skills": {
                  Row: {
                    "created_at": string,"opportunity_id": string,"skill_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"opportunity_id": string,"skill_id": string
                  }
                  Update: {
                    "created_at"?: string,"opportunity_id"?: string,"skill_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_skills_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_skills_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_skills_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_skills_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_submissions": {
                  Row: {
                    "created_at": string,"id": string,"moderation_note": string | null,"opportunity_id": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["opportunity_status"],"submitter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"moderation_note"?: string | null,"opportunity_id": string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"],"submitter_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"moderation_note"?: string | null,"opportunity_id"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"],"submitter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_submissions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: true
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_submissions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: true
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_submissions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: true
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunity_submissions_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: true
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    }
                  ]
                },"opportunity_types": {
                  Row: {
                    "category_id": string,"created_at": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id": string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "category_id"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "opportunity_types_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"expires_at": string,"id": string,"invited_by": string,"invited_email": string,"organisation_id": string,"permission": Database["public"]['Enums']["organisation_permission"],"revoked_at": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"expires_at": string,"id"?: string,"invited_by": string,"invited_email": string,"organisation_id": string,"permission": Database["public"]['Enums']["organisation_permission"],"revoked_at"?: string | null,"token_hash": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string,"invited_email"?: string,"organisation_id"?: string,"permission"?: Database["public"]['Enums']["organisation_permission"],"revoked_at"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_invitations_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_members": {
                  Row: {
                    "created_at": string,"id": string,"organisation_id": string,"permission": Database["public"]['Enums']["organisation_permission"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organisation_id": string,"permission": Database["public"]['Enums']["organisation_permission"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organisation_id"?: string,"permission"?: Database["public"]['Enums']["organisation_permission"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_members_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"organisation_opportunity_analytics_daily": {
                  Row: {
                    "event_count": number,"event_date": string,"metric": string,"opportunity_id": string,"organisation_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_count"?: number,"event_date": string,"metric": string,"opportunity_id": string,"organisation_id": string,"updated_at"?: string
                  }
                  Update: {
                    "event_count"?: number,"event_date"?: string,"metric"?: string,"opportunity_id"?: string,"organisation_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organisation_opportunity_analytics_daily_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_opportunity_analytics_daily_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_opportunity_analytics_daily_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_opportunity_analytics_daily_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organisation_opportunity_analytics_daily_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"organisations": {
                  Row: {
                    "city": string | null,"country_code": string,"created_at": string,"created_by": string,"description": string,"id": string,"name": string,"state": string | null,"updated_at": string,"website_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "city"?: string | null,"country_code"?: string,"created_at"?: string,"created_by": string,"description"?: string,"id"?: string,"name": string,"state"?: string | null,"updated_at"?: string,"website_url"?: string | null
                  }
                  Update: {
                    "city"?: string | null,"country_code"?: string,"created_at"?: string,"created_by"?: string,"description"?: string,"id"?: string,"name"?: string,"state"?: string | null,"updated_at"?: string,"website_url"?: string | null
                  }
                  Relationships: [

                  ]
                },"organiser_verifications": {
                  Row: {
                    "affiliated_college_id": string | null,"created_at": string,"document_path": string | null,"expires_at": string | null,"official_email": string | null,"organisation_id": string,"organisation_type": string | null,"rejection_reason_code": string | null,"representative_name": string | null,"representative_role": string | null,"retention_delete_at": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["verification_status"],"submission_object_path": string | null,"submission_started_at": string | null,"submission_token": string | null,"submitted_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "affiliated_college_id"?: string | null,"created_at"?: string,"document_path"?: string | null,"expires_at"?: string | null,"official_email"?: string | null,"organisation_id": string,"organisation_type"?: string | null,"rejection_reason_code"?: string | null,"representative_name"?: string | null,"representative_role"?: string | null,"retention_delete_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["verification_status"],"submission_object_path"?: string | null,"submission_started_at"?: string | null,"submission_token"?: string | null,"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "affiliated_college_id"?: string | null,"created_at"?: string,"document_path"?: string | null,"expires_at"?: string | null,"official_email"?: string | null,"organisation_id"?: string,"organisation_type"?: string | null,"rejection_reason_code"?: string | null,"representative_name"?: string | null,"representative_role"?: string | null,"retention_delete_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["verification_status"],"submission_object_path"?: string | null,"submission_started_at"?: string | null,"submission_token"?: string | null,"submitted_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organiser_verifications_affiliated_college_id_fkey"
      columns: ["affiliated_college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "organiser_verifications_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: true
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_restrictions": {
                  Row: {
                    "created_at": string,"created_by": string,"expires_at": string | null,"id": string,"internal_reason": string | null,"lift_reason": string | null,"lifted_at": string | null,"lifted_by": string | null,"public_reason": string,"reason_code": string,"scope": string,"subject_organisation_id": string | null,"subject_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by": string,"expires_at"?: string | null,"id"?: string,"internal_reason"?: string | null,"lift_reason"?: string | null,"lifted_at"?: string | null,"lifted_by"?: string | null,"public_reason": string,"reason_code": string,"scope": string,"subject_organisation_id"?: string | null,"subject_user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string,"expires_at"?: string | null,"id"?: string,"internal_reason"?: string | null,"lift_reason"?: string | null,"lifted_at"?: string | null,"lifted_by"?: string | null,"public_reason"?: string,"reason_code"?: string,"scope"?: string,"subject_organisation_id"?: string | null,"subject_user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "platform_restrictions_subject_organisation_id_fkey"
      columns: ["subject_organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"bio": string,"created_at": string,"display_name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"bio"?: string,"created_at"?: string,"display_name"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"bio"?: string,"created_at"?: string,"display_name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"referral_reward_policies": {
                  Row: {
                    "created_at": string,"created_by": string | null,"effective_at": string,"id": string,"policy_label": string,"policy_reason": string,"reward_points": number,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"effective_at": string,"id"?: string,"policy_label": string,"policy_reason": string,"reward_points": number,"version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"effective_at"?: string,"id"?: string,"policy_label"?: string,"policy_reason"?: string,"reward_points"?: number,"version"?: number
                  }
                  Relationships: [

                  ]
                },"reports": {
                  Row: {
                    "assigned_to": string | null,"created_at": string,"description": string,"id": string,"opportunity_id": string | null,"priority": string,"reason_code": string,"reported_organisation_id": string | null,"reporter_id": string,"reporter_update": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"reviewer_feedback": string | null,"status": Database["public"]['Enums']["report_status"],"triage_status": string,"triaged_at": string | null,"triaged_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"opportunity_id"?: string | null,"priority"?: string,"reason_code": string,"reported_organisation_id"?: string | null,"reporter_id": string,"reporter_update"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewer_feedback"?: string | null,"status"?: Database["public"]['Enums']["report_status"],"triage_status"?: string,"triaged_at"?: string | null,"triaged_by"?: string | null
                  }
                  Update: {
                    "assigned_to"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"opportunity_id"?: string | null,"priority"?: string,"reason_code"?: string,"reported_organisation_id"?: string | null,"reporter_id"?: string,"reporter_update"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reviewer_feedback"?: string | null,"status"?: Database["public"]['Enums']["report_status"],"triage_status"?: string,"triaged_at"?: string | null,"triaged_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reports_reported_organisation_id_fkey"
      columns: ["reported_organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_opportunities": {
                  Row: {
                    "created_at": string,"opportunity_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"opportunity_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"opportunity_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_opportunities_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "active_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_opportunities_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "discoverable_opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_opportunities_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "opportunities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_opportunities_opportunity_id_fkey"
      columns: ["opportunity_id"]
isOneToOne: false
      referencedRelation: "saved_opportunity_details"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_opportunities_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "student_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"skills": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string
                  }
                  Relationships: [

                  ]
                },"student_custom_interests": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"name": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_custom_interests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "student_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"student_discovery_preferences": {
                  Row: {
                    "all_opportunity_types": boolean,"explore_everything": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_opportunity_types"?: boolean,"explore_everything"?: boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "all_opportunity_types"?: boolean,"explore_everything"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_discovery_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "student_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"student_interests": {
                  Row: {
                    "created_at": string,"interest_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"interest_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"interest_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_interests_interest_id_fkey"
      columns: ["interest_id"]
isOneToOne: false
      referencedRelation: "interests"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_interests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "student_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"student_opportunity_preferences": {
                  Row: {
                    "created_at": string,"opportunity_type_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"opportunity_type_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"opportunity_type_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_opportunity_preferences_opportunity_type_id_fkey"
      columns: ["opportunity_type_id"]
isOneToOne: false
      referencedRelation: "opportunity_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_opportunity_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "student_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"student_profile_skills": {
                  Row: {
                    "created_at": string,"custom_skill_name": string | null,"id": string,"skill_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"custom_skill_name"?: string | null,"id"?: string,"skill_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"custom_skill_name"?: string | null,"id"?: string,"skill_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_profile_skills_skill_id_fkey"
      columns: ["skill_id"]
isOneToOne: false
      referencedRelation: "skills"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_profile_skills_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "student_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"student_profiles": {
                  Row: {
                    "academic_reverification_required_at": string | null,"academic_year": number | null,"adult_pilot_attested_at": string | null,"adult_pilot_policy_version": string | null,"branch_id": string | null,"college_id": string | null,"course_id": string | null,"created_at": string,"custom_course_name": string | null,"custom_institution_city": string | null,"custom_institution_name": string | null,"custom_institution_state": string | null,"custom_institution_type": string | null,"custom_institution_website": string | null,"custom_specialisation_name": string | null,"education_level": Database["public"]['Enums']["academic_education_level"],"graduation_year": number | null,"programme_duration_years": number | null,"updated_at": string,"user_id": string,"verified_academic_year": number | null,"verified_branch_id": string | null,"verified_college_id": string | null,"verified_course_id": string | null,"verified_custom_course_name": string | null,"verified_custom_specialisation_name": string | null,"verified_education_level": Database["public"]['Enums']["academic_education_level"] | null,"verified_graduation_year": number | null,"verified_programme_duration_years": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academic_reverification_required_at"?: string | null,"academic_year"?: number | null,"adult_pilot_attested_at"?: string | null,"adult_pilot_policy_version"?: string | null,"branch_id"?: string | null,"college_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"custom_course_name"?: string | null,"custom_institution_city"?: string | null,"custom_institution_name"?: string | null,"custom_institution_state"?: string | null,"custom_institution_type"?: string | null,"custom_institution_website"?: string | null,"custom_specialisation_name"?: string | null,"education_level"?: Database["public"]['Enums']["academic_education_level"],"graduation_year"?: number | null,"programme_duration_years"?: number | null,"updated_at"?: string,"user_id": string,"verified_academic_year"?: number | null,"verified_branch_id"?: string | null,"verified_college_id"?: string | null,"verified_course_id"?: string | null,"verified_custom_course_name"?: string | null,"verified_custom_specialisation_name"?: string | null,"verified_education_level"?: Database["public"]['Enums']["academic_education_level"] | null,"verified_graduation_year"?: number | null,"verified_programme_duration_years"?: number | null
                  }
                  Update: {
                    "academic_reverification_required_at"?: string | null,"academic_year"?: number | null,"adult_pilot_attested_at"?: string | null,"adult_pilot_policy_version"?: string | null,"branch_id"?: string | null,"college_id"?: string | null,"course_id"?: string | null,"created_at"?: string,"custom_course_name"?: string | null,"custom_institution_city"?: string | null,"custom_institution_name"?: string | null,"custom_institution_state"?: string | null,"custom_institution_type"?: string | null,"custom_institution_website"?: string | null,"custom_specialisation_name"?: string | null,"education_level"?: Database["public"]['Enums']["academic_education_level"],"graduation_year"?: number | null,"programme_duration_years"?: number | null,"updated_at"?: string,"user_id"?: string,"verified_academic_year"?: number | null,"verified_branch_id"?: string | null,"verified_college_id"?: string | null,"verified_course_id"?: string | null,"verified_custom_course_name"?: string | null,"verified_custom_specialisation_name"?: string | null,"verified_education_level"?: Database["public"]['Enums']["academic_education_level"] | null,"verified_graduation_year"?: number | null,"verified_programme_duration_years"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_profiles_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "academic_branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_profiles_college_id_fkey"
      columns: ["college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_profiles_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "academic_courses"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_profiles_custom_institution_state_fkey"
      columns: ["custom_institution_state"]
isOneToOne: false
      referencedRelation: "indian_states"
      referencedColumns: ["name"]
    },{
      foreignKeyName: "student_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    },{
      foreignKeyName: "student_profiles_verified_branch_id_fkey"
      columns: ["verified_branch_id"]
isOneToOne: false
      referencedRelation: "academic_branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_profiles_verified_college_id_fkey"
      columns: ["verified_college_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_profiles_verified_course_id_fkey"
      columns: ["verified_course_id"]
isOneToOne: false
      referencedRelation: "academic_courses"
      referencedColumns: ["id"]
    }
                  ]
                },"student_referral_codes": {
                  Row: {
                    "code": string,"created_at": string,"disabled_at": string | null,"disabled_by": string | null,"id": string,"owner_user_id": string,"replaced_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"disabled_at"?: string | null,"disabled_by"?: string | null,"id"?: string,"owner_user_id": string,"replaced_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"disabled_at"?: string | null,"disabled_by"?: string | null,"id"?: string,"owner_user_id"?: string,"replaced_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_referral_codes_replaced_by_fkey"
      columns: ["replaced_by"]
isOneToOne: false
      referencedRelation: "student_referral_codes"
      referencedColumns: ["id"]
    }
                  ]
                },"student_referrals": {
                  Row: {
                    "attributed_at": string,"code_id": string,"id": string,"qualified_at": string | null,"referred_user_id": string,"referrer_user_id": string,"rejected_at": string | null,"reversed_at": string | null,"review_reason": string | null,"review_status": string,"reviewed_at": string | null,"reviewed_by": string | null,"reward_policy_id": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attributed_at"?: string,"code_id": string,"id"?: string,"qualified_at"?: string | null,"referred_user_id": string,"referrer_user_id": string,"rejected_at"?: string | null,"reversed_at"?: string | null,"review_reason"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reward_policy_id"?: string | null,"status"?: string
                  }
                  Update: {
                    "attributed_at"?: string,"code_id"?: string,"id"?: string,"qualified_at"?: string | null,"referred_user_id"?: string,"referrer_user_id"?: string,"rejected_at"?: string | null,"reversed_at"?: string | null,"review_reason"?: string | null,"review_status"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"reward_policy_id"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_referrals_code_id_fkey"
      columns: ["code_id"]
isOneToOne: false
      referencedRelation: "student_referral_codes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_referrals_reward_policy_id_fkey"
      columns: ["reward_policy_id"]
isOneToOne: false
      referencedRelation: "referral_reward_policies"
      referencedColumns: ["id"]
    }
                  ]
                },"student_social_profiles": {
                  Row: {
                    "achievements": (string)[],"created_at": string,"github_url": string | null,"instagram_url": string | null,"linkedin_url": string | null,"portfolio_url": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achievements"?: (string)[],"created_at"?: string,"github_url"?: string | null,"instagram_url"?: string | null,"linkedin_url"?: string | null,"portfolio_url"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "achievements"?: (string)[],"created_at"?: string,"github_url"?: string | null,"instagram_url"?: string | null,"linkedin_url"?: string | null,"portfolio_url"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_social_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "student_profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"student_verifications": {
                  Row: {
                    "created_at": string,"document_path": string | null,"expires_at": string | null,"rejection_reason_code": string | null,"retention_delete_at": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["verification_status"],"submission_object_path": string | null,"submission_started_at": string | null,"submission_token": string | null,"submitted_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"document_path"?: string | null,"expires_at"?: string | null,"rejection_reason_code"?: string | null,"retention_delete_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["verification_status"],"submission_object_path"?: string | null,"submission_started_at"?: string | null,"submission_token"?: string | null,"submitted_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"document_path"?: string | null,"expires_at"?: string | null,"rejection_reason_code"?: string | null,"retention_delete_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["verification_status"],"submission_object_path"?: string | null,"submission_started_at"?: string | null,"submission_token"?: string | null,"submitted_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_verifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["user_id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "assigned_by": string | null,"created_at": string,"id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_by"?: string | null,"created_at"?: string,"id"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "assigned_by"?: string | null,"created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [

                  ]
                },"z_points_ledger": {
                  Row: {
                    "actor_user_id": string | null,"created_at": string,"id": string,"idempotency_key": string,"points_delta": number,"policy_id": string | null,"reason": string | null,"referral_id": string | null,"reversal_of": string | null,"student_user_id": string,"transaction_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_user_id"?: string | null,"created_at"?: string,"id"?: string,"idempotency_key": string,"points_delta": number,"policy_id"?: string | null,"reason"?: string | null,"referral_id"?: string | null,"reversal_of"?: string | null,"student_user_id": string,"transaction_type": string
                  }
                  Update: {
                    "actor_user_id"?: string | null,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"points_delta"?: number,"policy_id"?: string | null,"reason"?: string | null,"referral_id"?: string | null,"reversal_of"?: string | null,"student_user_id"?: string,"transaction_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "z_points_ledger_policy_id_fkey"
      columns: ["policy_id"]
isOneToOne: false
      referencedRelation: "referral_reward_policies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "z_points_ledger_referral_id_fkey"
      columns: ["referral_id"]
isOneToOne: false
      referencedRelation: "student_referrals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "z_points_ledger_reversal_of_fkey"
      columns: ["reversal_of"]
isOneToOne: false
      referencedRelation: "z_points_ledger"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "active_opportunities": {
                  Row: {
                    "banner_alt_text": string | null,"banner_path": string | null,"category_id": string,"city": string | null,"country_code": string,"created_at": string,"created_by": string,"currency_code": string,"description": string,"district": string | null,"eligibility_mode": string,"ends_at": string | null,"event_state": string | null,"has_self_assessed_eligibility": boolean | null,"host_institution_id": string | null,"host_name": string | null,"id": string,"maximum_team_size": number | null,"minimum_team_size": number | null,"moderation_state": string,"moderation_state_changed_at": string | null,"moderation_state_changed_by": string | null,"official_url": string | null,"opportunity_type_id": string | null,"organisation_id": string | null,"participation_format": Database["public"]['Enums']["participation_format"],"participation_mode": Database["public"]['Enums']["participation_mode"],"prize_information": string | null,"published_at": string | null,"registration_deadline": string,"registration_fee": number,"registration_opens_at": string | null,"registration_state": string | null,"registration_url": string,"search_document": unknown,"source_url": string | null,"starts_at": string | null,"state": string | null,"status": Database["public"]['Enums']["opportunity_status"],"title": string,"updated_at": string,"venue": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "banner_alt_text"?: string | null,"banner_path"?: string | null,"category_id"?: string | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"currency_code"?: string | null,"description"?: string | null,"district"?: string | null,"eligibility_mode"?: string | null,"ends_at"?: string | null,"event_state"?: never,"has_self_assessed_eligibility"?: never,"host_institution_id"?: string | null,"host_name"?: string | null,"id"?: string | null,"maximum_team_size"?: number | null,"minimum_team_size"?: number | null,"moderation_state"?: string | null,"moderation_state_changed_at"?: string | null,"moderation_state_changed_by"?: string | null,"official_url"?: string | null,"opportunity_type_id"?: string | null,"organisation_id"?: string | null,"participation_format"?: Database["public"]['Enums']["participation_format"] | null,"participation_mode"?: Database["public"]['Enums']["participation_mode"] | null,"prize_information"?: string | null,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_fee"?: number | null,"registration_opens_at"?: string | null,"registration_state"?: never,"registration_url"?: string | null,"search_document"?: unknown,"source_url"?: string | null,"starts_at"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"] | null,"title"?: string | null,"updated_at"?: string | null,"venue"?: string | null
                         }
                        Update: {
                           "banner_alt_text"?: string | null,"banner_path"?: string | null,"category_id"?: string | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"currency_code"?: string | null,"description"?: string | null,"district"?: string | null,"eligibility_mode"?: string | null,"ends_at"?: string | null,"event_state"?: never,"has_self_assessed_eligibility"?: never,"host_institution_id"?: string | null,"host_name"?: string | null,"id"?: string | null,"maximum_team_size"?: number | null,"minimum_team_size"?: number | null,"moderation_state"?: string | null,"moderation_state_changed_at"?: string | null,"moderation_state_changed_by"?: string | null,"official_url"?: string | null,"opportunity_type_id"?: string | null,"organisation_id"?: string | null,"participation_format"?: Database["public"]['Enums']["participation_format"] | null,"participation_mode"?: Database["public"]['Enums']["participation_mode"] | null,"prize_information"?: string | null,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_fee"?: number | null,"registration_opens_at"?: string | null,"registration_state"?: never,"registration_url"?: string | null,"search_document"?: unknown,"source_url"?: string | null,"starts_at"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"] | null,"title"?: string | null,"updated_at"?: string | null,"venue"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "opportunities_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_host_institution_id_fkey"
      columns: ["host_institution_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_opportunity_type_id_fkey"
      columns: ["opportunity_type_id"]
isOneToOne: false
      referencedRelation: "opportunity_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"discoverable_opportunities": {
                  Row: {
                    "banner_alt_text": string | null,"banner_path": string | null,"category_id": string,"city": string | null,"country_code": string,"created_at": string,"created_by": string,"currency_code": string,"description": string,"district": string | null,"eligibility_mode": string,"ends_at": string | null,"event_state": string | null,"has_self_assessed_eligibility": boolean | null,"host_institution_id": string | null,"host_name": string | null,"id": string,"maximum_team_size": number | null,"minimum_team_size": number | null,"moderation_state": string,"moderation_state_changed_at": string | null,"moderation_state_changed_by": string | null,"official_url": string | null,"opportunity_type_id": string | null,"organisation_id": string | null,"participation_format": Database["public"]['Enums']["participation_format"],"participation_mode": Database["public"]['Enums']["participation_mode"],"prize_information": string | null,"published_at": string | null,"registration_deadline": string,"registration_fee": number,"registration_opens_at": string | null,"registration_state": string | null,"registration_url": string,"search_document": unknown,"source_url": string | null,"starts_at": string | null,"state": string | null,"status": Database["public"]['Enums']["opportunity_status"],"title": string,"updated_at": string,"venue": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "banner_alt_text"?: string | null,"banner_path"?: string | null,"category_id"?: string | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"currency_code"?: string | null,"description"?: string | null,"district"?: string | null,"eligibility_mode"?: string | null,"ends_at"?: string | null,"event_state"?: never,"has_self_assessed_eligibility"?: never,"host_institution_id"?: string | null,"host_name"?: string | null,"id"?: string | null,"maximum_team_size"?: number | null,"minimum_team_size"?: number | null,"moderation_state"?: string | null,"moderation_state_changed_at"?: string | null,"moderation_state_changed_by"?: string | null,"official_url"?: string | null,"opportunity_type_id"?: string | null,"organisation_id"?: string | null,"participation_format"?: Database["public"]['Enums']["participation_format"] | null,"participation_mode"?: Database["public"]['Enums']["participation_mode"] | null,"prize_information"?: string | null,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_fee"?: number | null,"registration_opens_at"?: string | null,"registration_state"?: never,"registration_url"?: string | null,"search_document"?: unknown,"source_url"?: string | null,"starts_at"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"] | null,"title"?: string | null,"updated_at"?: string | null,"venue"?: string | null
                         }
                        Update: {
                           "banner_alt_text"?: string | null,"banner_path"?: string | null,"category_id"?: string | null,"city"?: string | null,"country_code"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"currency_code"?: string | null,"description"?: string | null,"district"?: string | null,"eligibility_mode"?: string | null,"ends_at"?: string | null,"event_state"?: never,"has_self_assessed_eligibility"?: never,"host_institution_id"?: string | null,"host_name"?: string | null,"id"?: string | null,"maximum_team_size"?: number | null,"minimum_team_size"?: number | null,"moderation_state"?: string | null,"moderation_state_changed_at"?: string | null,"moderation_state_changed_by"?: string | null,"official_url"?: string | null,"opportunity_type_id"?: string | null,"organisation_id"?: string | null,"participation_format"?: Database["public"]['Enums']["participation_format"] | null,"participation_mode"?: Database["public"]['Enums']["participation_mode"] | null,"prize_information"?: string | null,"published_at"?: string | null,"registration_deadline"?: string | null,"registration_fee"?: number | null,"registration_opens_at"?: string | null,"registration_state"?: never,"registration_url"?: string | null,"search_document"?: unknown,"source_url"?: string | null,"starts_at"?: string | null,"state"?: string | null,"status"?: Database["public"]['Enums']["opportunity_status"] | null,"title"?: string | null,"updated_at"?: string | null,"venue"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "opportunities_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_host_institution_id_fkey"
      columns: ["host_institution_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_opportunity_type_id_fkey"
      columns: ["opportunity_type_id"]
isOneToOne: false
      referencedRelation: "opportunity_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_opportunity_details": {
                  Row: {
                    "category_id": string,"city": string | null,"currency_code": string,"description": string,"ends_at": string | null,"host_institution_id": string | null,"host_name": string | null,"id": string,"maximum_team_size": number | null,"minimum_team_size": number | null,"opportunity_type_id": string | null,"organisation_id": string | null,"participation_format": Database["public"]['Enums']["participation_format"],"participation_mode": Database["public"]['Enums']["participation_mode"],"prize_information": string | null,"registration_deadline": string,"registration_fee": number,"registration_opens_at": string | null,"saved_at": string,"saved_status": string | null,"starts_at": string | null,"state": string | null,"status": Database["public"]['Enums']["opportunity_status"],"title": string,"venue": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "opportunities_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_host_institution_id_fkey"
      columns: ["host_institution_id"]
isOneToOne: false
      referencedRelation: "colleges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_opportunity_type_id_fkey"
      columns: ["opportunity_type_id"]
isOneToOne: false
      referencedRelation: "opportunity_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "opportunities_organisation_id_fkey"
      columns: ["organisation_id"]
isOneToOne: false
      referencedRelation: "organisations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "accept_organisation_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"add_moderation_case_note":
{ Args: { "p_body": string,"p_case_id": string }; Returns: string
                           },
"admin_adjust_z_points":
{ Args: { "p_idempotency_key": string,"p_points": number,"p_reason": string,"p_student_user_id": string }; Returns: string
                           },
"admin_appeals_queue":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_status"?: string }; Returns: {
              "appeal_id": string,"applicant_id": string,"created_at": string,"decision_history": Json,"decision_id": string,"explanation": string,"organisation_id": string,"original_context": Json,"public_response": string,"restriction_id": string,"reviewed_at": string,"status": string
            }[]
                           },
"admin_audit_history":
{ Args: { "p_entity_type"?: string,"p_limit"?: number,"p_offset"?: number }; Returns: {
              "action": string,"actor_id": string,"created_at": string,"entity_id": string,"entity_type": string,"id": string,"metadata": Json
            }[]
                           },
"admin_case_detail":
{ Args: { "p_case_id": string }; Returns: Json
                           },
"admin_case_queue":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_search"?: string,"p_status"?: string }; Returns: {
              "assigned_to": string,"case_id": string,"created_at": string,"opportunity_title": string,"organisation_name": string,"priority": string,"reference_code": string,"status": string,"summary": string,"title": string
            }[]
                           },
"admin_case_reviewer_options":
{ Args: { "p_case_id": string }; Returns: {
              "display_name": string,"open_assigned_cases": number,"open_assigned_reports": number,"reviewer_id": string,"roles": (string)[]
            }[]
                           },
"admin_content_reviewers":
{ Args: Record<PropertyKey, never>; Returns: {
              "display_name": string,"open_assigned_cases": number,"open_assigned_reports": number,"reviewer_id": string,"roles": (string)[]
            }[]
                           },
"admin_create_referral_reward_policy":
{ Args: { "p_effective_at": string,"p_label": string,"p_reason": string,"p_reward_points": number }; Returns: number
                           },
"admin_disable_referral_code":
{ Args: { "p_code_id": string,"p_reason": string }; Returns: boolean
                           },
"admin_moderation_queue":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_search"?: string,"p_status"?: string }; Returns: {
              "created_at": string,"host_name": string,"item_id": string,"opportunity_id": string,"priority": string,"source": string,"status": string,"title": string,"work_type": string
            }[]
                           },
"admin_opportunity_duplicate_reviews":
{ Args: { "p_opportunity_id": string }; Returns: {
              "action": string,"candidate_id": string,"canonical_opportunity_id": string,"created_at": string,"note": string,"opportunity_id": string,"reviewer_name": string
            }[]
                           },
"admin_organisation_directory":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_search"?: string }; Returns: {
              "active_members": number,"active_restrictions": number,"authority_status": Database["public"]['Enums']["verification_status"],"name": string,"open_reports": number,"organisation_id": string,"organisation_type": string,"pending_opportunities": number,"published_opportunities": number,"verification_status": Database["public"]['Enums']["verification_status"]
            }[]
                           },
"admin_referral_ledger":
{ Args: { "p_limit"?: number,"p_offset"?: number }; Returns: {
              "actor_user_id": string,"points_delta": number,"reason": string,"referral_id": string,"student_name": string,"student_user_id": string,"transaction_at": string,"transaction_id": string,"transaction_type": string
            }[]
                           },
"admin_referral_summary":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_referrals":
{ Args: { "p_from"?: string,"p_limit"?: number,"p_offset"?: number,"p_search"?: string,"p_status"?: string,"p_to"?: string }; Returns: {
              "attributed_at": string,"code": string,"code_id": string,"code_status": string,"points_reversed": number,"qualified_at": string,"referral_id": string,"referred_name": string,"referred_user_id": string,"referrer_name": string,"referrer_user_id": string,"review_status": string,"reward_points": number,"status": string
            }[]
                           },
"admin_report_queue":
{ Args: { "p_assigned_to"?: string,"p_from"?: string,"p_limit"?: number,"p_offset"?: number,"p_priority"?: string,"p_reason"?: string,"p_search"?: string,"p_sort"?: string,"p_status"?: string,"p_unassigned"?: boolean,"p_until"?: string }; Returns: Json
                           },
"admin_report_reviewer_options":
{ Args: { "p_report_ids": (string)[] }; Returns: {
              "display_name": string,"open_assigned_cases": number,"open_assigned_reports": number,"report_id": string,"reviewer_id": string,"roles": (string)[]
            }[]
                           },
"admin_review_referral":
{ Args: { "p_decision": string,"p_reason": string,"p_referral_id": string }; Returns: boolean
                           },
"admin_rotate_referral_code":
{ Args: { "p_code_id": string,"p_reason": string }; Returns: string
                           },
"admin_student_directory":
{ Args: { "p_completion"?: string,"p_limit"?: number,"p_offset"?: number,"p_search"?: string,"p_status"?: string }; Returns: {
              "academic_year": number,"approved_at": string,"branch": string,"city": string,"course": string,"email": string,"full_name": string,"institution": string,"photo_available": boolean,"profile_complete": boolean,"registered_at": string,"state": string,"user_id": string,"verification_status": string
            }[]
                           },
"admin_student_profile":
{ Args: { "p_user_id": string }; Returns: Json
                           },
"admin_student_stats":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_subject_restrictions":
{ Args: { "p_organisation_id"?: string,"p_user_id"?: string }; Returns: {
              "created_at": string,"created_by": string,"expires_at": string,"id": string,"internal_reason": string,"lift_reason": string,"lifted_at": string,"lifted_by": string,"public_reason": string,"reason_code": string,"scope": string
            }[]
                           },
"admin_trust_safety_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_verification_reviewer_directory":
{ Args: Record<PropertyKey, never>; Returns: {
              "account_restricted": boolean,"display_name": string,"is_verification_reviewer": boolean,"reviewer_id": string
            }[]
                           },
"apply_platform_restriction":
{ Args: { "p_expires_at"?: string,"p_internal_reason"?: string,"p_organisation_id"?: string,"p_public_reason": string,"p_reason_code": string,"p_scope": string,"p_user_id"?: string }; Returns: string
                           },
"archive_organiser_opportunity":
{ Args: { "p_opportunity_id": string }; Returns: undefined
                           },
"associate_report_with_case":
{ Args: { "p_case_id": string,"p_report_id": string }; Returns: undefined
                           },
"attach_organiser_opportunity_banner":
{ Args: { "p_alt_text"?: string,"p_banner_path": string,"p_opportunity_id": string }; Returns: string
                           },
"attach_student_submission_banner":
{ Args: { "p_banner_path": string,"p_opportunity_id": string }; Returns: undefined
                           },
"authorized_student_photo_path":
{ Args: { "p_user_id": string }; Returns: string
                           },
"capture_telegram_link_start":
{ Args: { "p_is_private": boolean,"p_private_chat_id": string,"p_token": string,"p_update_id": number }; Returns: string
                           },
"claim_verification_document_cleanup":
{ Args: { "p_limit"?: number }; Returns: {
              "attempt_count": number,"bucket_id": string,"claim_token": string,"job_id": string,"object_path": string,"subject_id": string,"verification_kind": string
            }[]
                           },
"cleanup_organisation_analytics_receipts":
{ Args: { "p_retention"?: string }; Returns: number
                           },
"complete_student_profile_photo_deletion":
{ Args: { "p_object_path": string,"p_user_id": string }; Returns: undefined
                           },
"complete_verification_document_cleanup":
{ Args: { "p_claim_token": string,"p_job_id": string }; Returns: undefined
                           },
"confirm_telegram_link":
{ Args: { "p_opt_in": boolean }; Returns: undefined
                           },
"create_moderation_appeal":
{ Args: { "p_decision_id"?: string,"p_explanation": string,"p_organisation_id"?: string,"p_restriction_id"?: string }; Returns: string
                           },
"create_moderation_case":
{ Args: { "p_opportunity_id"?: string,"p_organisation_id"?: string,"p_priority"?: string,"p_report_id"?: string,"p_summary": string,"p_title": string,"p_user_id"?: string }; Returns: string
                           },
"create_organisation_application":
{ Args: { "p_affiliated_college_id"?: string,"p_name": string,"p_official_email": string,"p_organisation_type": string,"p_representative_name": string,"p_website_url": string }; Returns: string
                           },
"create_organisation_application_v2":
{ Args: { "p_affiliated_college_id"?: string,"p_city"?: string,"p_description"?: string,"p_name": string,"p_official_email": string,"p_organisation_type": string,"p_representative_name": string,"p_representative_role": string,"p_state"?: string,"p_website_url": string }; Returns: string
                           },
"create_organisation_invitation":
{ Args: { "p_email": string,"p_organisation_id": string,"p_permission": Database["public"]['Enums']["organisation_permission"] }; Returns: {
              "invitation_expires_at": string,"invitation_id": string,"invitation_token": string
            }[]
                           },
"create_review_communication_test":
{ Args: { "p_opportunity_id": string }; Returns: boolean
                           },
"create_telegram_test_notification":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"current_user_can_review_verifications":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"disconnect_telegram":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"duplicate_organiser_opportunity":
{ Args: { "p_organisation_id": string,"p_source_id": string }; Returns: string
                           },
"expire_verifications":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"fail_verification_document_cleanup":
{ Args: { "p_claim_token": string,"p_error_code": string,"p_job_id": string }; Returns: number
                           },
"get_manual_whatsapp_review_preview":
{ Args: { "p_job_id": string }; Returns: Json
                           },
"get_notification_email_budget_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "budget_day": string,"daily_limit": number,"estimated_remaining": number,"failed_or_retrying": number,"is_estimate": boolean,"provider_accepted": number,"queued": number,"safety_headroom": number,"submission_attempts": number
            }[]
                           },
"get_opportunity_dashboard":
{ Args: Record<PropertyKey, never>; Returns: {
              "banner_path": string,"category_name": string,"city": string,"currency_code": string,"has_self_assessed_eligibility": boolean,"host_is_verified": boolean,"host_name": string,"id": string,"maximum_team_size": number,"minimum_team_size": number,"opportunity_type_name": string,"participation_format": Database["public"]['Enums']["participation_format"],"participation_mode": Database["public"]['Enums']["participation_mode"],"reasons": (string)[],"registration_deadline": string,"registration_fee": number,"registration_state": string,"section": string,"section_position": number,"state": string,"title": string
            }[]
                           },
"get_organisation_opportunity_summary":
{ Args: { "p_organisation_id": string }; Returns: {
              "archived_count": number,"cancelled_count": number,"closing_soon_count": number,"draft_count": number,"pending_review_count": number,"published_count": number,"rejected_count": number,"total_count": number,"upcoming_count": number
            }[]
                           },
"get_review_communication_preferences":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"get_telegram_link_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"lift_platform_restriction":
{ Args: { "p_reason": string,"p_restriction_id": string }; Returns: undefined
                           },
"moderate_opportunity_submission":
{ Args: { "p_approve": boolean,"p_note"?: string,"p_submission_id": string }; Returns: undefined
                           },
"my_active_restrictions":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"expires_at": string,"id": string,"organisation_id": string,"public_reason": string,"scope": string
            }[]
                           },
"my_referral_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"my_referral_summary":
{ Args: Record<PropertyKey, never>; Returns: {
              "attributed_count": number,"milestone_progress": Json,"pending_count": number,"points_balance": number,"referral_code": string,"rejected_count": number,"reversed_count": number,"successful_count": number
            }[]
                           },
"my_referrals":
{ Args: { "p_limit"?: number,"p_offset"?: number }; Returns: {
              "attributed_at": string,"points_awarded": number,"progress": string,"qualified_at": string,"referral_id": string,"status": string
            }[]
                           },
"my_student_profile_details":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_z_points_history":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_type"?: string }; Returns: {
              "description": string,"points_delta": number,"referral_reference": string,"running_balance": number,"transaction_at": string,"transaction_id": string,"transaction_type": string
            }[]
                           },
"notification_telegram_record_ignored_update":
{ Args: { "p_update_id": number }; Returns: boolean
                           },
"notification_worker_apply_brevo_status":
{ Args: { "p_event_key": string,"p_provider_message_id": string,"p_status": string }; Returns: boolean
                           },
"notification_worker_apply_whatsapp_status":
{ Args: { "p_event_key": string,"p_provider_message_id": string,"p_status": string }; Returns: boolean
                           },
"notification_worker_claim_email":
{ Args: { "p_limit"?: number }; Returns: {
              "body": string,"claim_token": string,"job_id": string,"kind": string,"recipient_email": string,"target_path": string,"title": string
            }[]
                           },
"notification_worker_claim_review_communications":
{ Args: { "p_channel": string,"p_limit"?: number }; Returns: {
              "body": string,"claim_token": string,"job_id": string,"kind": string,"recipient_chat_id": string,"recipient_email": string,"recipient_phone": string,"recipient_user_id": string,"target_path": string,"template_key": string,"title": string
            }[]
                           },
"notification_worker_defer_email_job":
{ Args: { "p_claim_token": string,"p_job_id": string }; Returns: boolean
                           },
"notification_worker_defer_review_communication":
{ Args: { "p_claim_token": string,"p_delay_seconds"?: number,"p_job_id": string,"p_reason": string }; Returns: boolean
                           },
"notification_worker_finish_email":
{ Args: { "p_claim_token": string,"p_error_code"?: string,"p_job_id": string,"p_success": boolean }; Returns: string
                           },
"notification_worker_finish_email_provider":
{ Args: { "p_claim_token": string,"p_error_code"?: string,"p_job_id": string,"p_provider_message_id"?: string,"p_result": string }; Returns: string
                           },
"notification_worker_finish_review_communication":
{ Args: { "p_claim_token": string,"p_error_code"?: string,"p_job_id": string,"p_provider_message_id"?: string,"p_result": string }; Returns: string
                           },
"notification_worker_process_alerts":
{ Args: { "p_candidate_limit"?: number,"p_event_limit"?: number }; Returns: number
                           },
"notification_worker_process_in_app":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"notification_worker_queue_digests":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"notification_worker_queue_review_summaries":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"notification_worker_record_email_budget_attempt":
{ Args: { "p_accepted": boolean,"p_claim_token": string,"p_job_id": string }; Returns: boolean
                           },
"notification_worker_reserve_email_budget":
{ Args: { "p_claim_token": string,"p_job_id": string }; Returns: boolean
                           },
"notification_worker_set_email_budget_config":
{ Args: { "p_daily_limit": number,"p_safety_headroom": number }; Returns: undefined
                           },
"notification_worker_status":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"notification_worker_suppress_telegram":
{ Args: { "p_claim_token": string,"p_job_id": string }; Returns: boolean
                           },
"opportunity_duplicate_candidates":
{ Args: { "p_limit"?: number,"p_opportunity_id": string }; Returns: {
              "candidate_id": string,"match_reason": string,"organisation_name": string,"registration_url": string,"similarity_score": number,"source_url": string,"starts_at": string,"title": string
            }[]
                           },
"opportunity_risk_indicators":
{ Args: { "p_opportunity_id": string }; Returns: (string)[]
                           },
"organisation_team_members":
{ Args: { "p_organisation_id": string }; Returns: {
              "created_at": string,"display_name": string,"permission": Database["public"]['Enums']["organisation_permission"],"user_id": string
            }[]
                           },
"organiser_cancel_opportunity":
{ Args: { "p_opportunity_id": string }; Returns: undefined
                           },
"prepare_manual_whatsapp_review":
{ Args: { "p_job_id": string }; Returns: {
              "message": string,"phone_e164": string
            }[]
                           },
"propose_opportunity_revision":
{ Args: { "p_content": Json,"p_opportunity_id": string }; Returns: string
                           },
"publish_organisation_opportunity":
{ Args: { "p_opportunity_id": string }; Returns: undefined
                           },
"reconcile_my_referrals":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"record_opportunity_analytics":
{ Args: { "p_event_id": string,"p_metric": string,"p_opportunity_id": string }; Returns: boolean
                           },
"record_organisation_verification_upload":
{ Args: { "p_actor_user_id": string,"p_document_path": string,"p_organisation_id": string,"p_upload_token": string }; Returns: undefined
                           },
"record_student_verification_upload":
{ Args: { "p_document_path": string,"p_upload_token": string,"p_user_id": string }; Returns: undefined
                           },
"release_organisation_verification_upload":
{ Args: { "p_clear_document"?: boolean,"p_organisation_id": string,"p_upload_token": string }; Returns: undefined
                           },
"release_student_verification_upload":
{ Args: { "p_clear_document"?: boolean,"p_upload_token": string,"p_user_id": string }; Returns: undefined
                           },
"remove_organisation_member":
{ Args: { "p_organisation_id": string,"p_user_id": string }; Returns: undefined
                           },
"reserve_organisation_verification_upload":
{ Args: { "p_actor_user_id": string,"p_object_path": string,"p_organisation_id": string,"p_upload_token": string }; Returns: string
                           },
"reserve_student_verification_upload":
{ Args: { "p_object_path": string,"p_upload_token": string,"p_user_id": string }; Returns: string
                           },
"retry_review_communication":
{ Args: { "p_job_id": string }; Returns: boolean
                           },
"review_academic_programme_request":
{ Args: { "p_decision": string,"p_decision_note"?: string,"p_duration_years"?: number,"p_request_id": string,"p_source_url"?: string }; Returns: string
                           },
"review_college_request":
{ Args: { "p_decision": string,"p_decision_note"?: string,"p_institution_type"?: string,"p_merge_into_college_id"?: string,"p_request_id": string,"p_source_url"?: string }; Returns: string
                           },
"review_communication_delivery_history":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,"channel": string,"created_at": string,"event_kind": string,"id": string,"last_error_code": string,"opportunity_id": string,"provider_status": string,"recipient_masked": string,"state": string,"title": string
            }[]
                           },
"review_moderation_appeal":
{ Args: { "p_appeal_id": string,"p_decision": string,"p_internal_note"?: string,"p_public_response": string }; Returns: undefined
                           },
"review_opportunity_duplicate":
{ Args: { "p_action": string,"p_candidate_id": string,"p_canonical_opportunity_id"?: string,"p_note"?: string,"p_opportunity_id": string }; Returns: string
                           },
"review_opportunity_revision":
{ Args: { "p_approve": boolean,"p_feedback"?: string,"p_revision_id": string }; Returns: string
                           },
"review_opportunity_revision_decision":
{ Args: { "p_decision": string,"p_feedback"?: string,"p_revision_id": string }; Returns: string
                           },
"review_organisation_verification":
{ Args: { "p_decision": Database["public"]['Enums']["verification_status"],"p_expires_at"?: string,"p_organisation_id": string,"p_reason_code"?: string }; Returns: undefined
                           },
"review_organiser_opportunity":
{ Args: { "p_approve": boolean,"p_feedback"?: string,"p_opportunity_id": string }; Returns: string
                           },
"review_organiser_opportunity_decision":
{ Args: { "p_decision": string,"p_feedback"?: string,"p_opportunity_id": string }; Returns: string
                           },
"review_student_verification":
{ Args: { "p_decision": Database["public"]['Enums']["verification_status"],"p_expires_at"?: string,"p_reason_code"?: string,"p_user_id": string }; Returns: undefined
                           },
"review_student_verification_v2":
{ Args: { "p_canonical_college_id"?: string,"p_create_institution"?: boolean,"p_decision": Database["public"]['Enums']["verification_status"],"p_expires_at"?: string,"p_reason_code"?: string,"p_source_url"?: string,"p_user_id": string }; Returns: undefined
                           },
"revoke_organisation_invitation":
{ Args: { "p_invitation_id": string }; Returns: undefined
                           },
"revoke_organisation_verification":
{ Args: { "p_organisation_id": string,"p_reason_code": string }; Returns: undefined
                           },
"revoke_student_verification":
{ Args: { "p_reason_code": string,"p_user_id": string }; Returns: undefined
                           },
"save_organiser_opportunity_draft":
{ Args: { "p_opportunity_id": string,"p_organisation_id": string,"p_payload": Json,"p_publish"?: boolean }; Returns: string
                           },
"save_organiser_opportunity_draft_v2":
{ Args: { "p_opportunity_id"?: string,"p_organisation_id": string,"p_payload"?: Json }; Returns: string
                           },
"save_review_communication_preferences":
{ Args: { "p_daily_pending_summary": boolean,"p_email_admin_alerts": boolean,"p_email_organiser_updates": boolean,"p_receive_cancellations": boolean,"p_receive_resubmissions": boolean,"p_receive_revisions": boolean,"p_whatsapp_admin_alerts": boolean,"p_whatsapp_consent": boolean,"p_whatsapp_e164": string,"p_whatsapp_organiser_updates": boolean }; Returns: undefined
                           },
"save_student_discovery_preferences":
{ Args: { "p_custom_interests": (string)[],"p_explore_everything": boolean,"p_interest_ids": (string)[],"p_opportunity_type_ids": (string)[],"p_require_interest"?: boolean }; Returns: undefined
                           },
"save_student_onboarding":
{ Args: { "p_academic_year": number,"p_adult_pilot_attested": boolean,"p_branch_id": string,"p_college_id": string,"p_display_name": string,"p_graduation_year": number,"p_interest_ids": (string)[] }; Returns: undefined
                           },
"save_student_onboarding_draft":
{ Args: { "p_academic_year": number,"p_branch_id": string,"p_college_id": string,"p_display_name": string,"p_graduation_year": number,"p_interest_ids"?: (string)[] }; Returns: undefined
                           },
"save_student_onboarding_draft_v2":
{ Args: { "p_academic_year": number | null,"p_branch_id": string | null,"p_college_id": string | null,"p_course_id": string,"p_custom_course_name": string | null,"p_custom_institution_city": string | null,"p_custom_institution_name": string | null,"p_custom_institution_state": string | null,"p_custom_institution_type": string | null,"p_custom_institution_website": string | null,"p_custom_specialisation_name": string | null,"p_display_name": string,"p_graduation_year": number,"p_interest_ids"?: (string)[],"p_programme_duration_years": number | null }; Returns: undefined
                           },
"save_student_onboarding_v2":
{ Args: { "p_academic_year": number | null,"p_adult_pilot_attested": boolean,"p_branch_id": string | null,"p_college_id": string | null,"p_course_id": string,"p_custom_course_name": string | null,"p_custom_institution_city": string | null,"p_custom_institution_name": string | null,"p_custom_institution_state": string | null,"p_custom_institution_type": string | null,"p_custom_institution_website": string | null,"p_custom_specialisation_name": string | null,"p_display_name": string,"p_graduation_year": number,"p_interest_ids": (string)[],"p_programme_duration_years": number | null }; Returns: undefined
                           },
"save_student_profile_details":
{ Args: { "p_achievements": (string)[],"p_bio": string,"p_custom_skills": (string)[],"p_display_name": string,"p_github_url": string,"p_instagram_url": string,"p_interest_ids": (string)[],"p_linkedin_url": string,"p_portfolio_url": string,"p_skill_ids": (string)[] }; Returns: undefined
                           },
"save_student_profile_photo_path":
{ Args: { "p_object_path": string }; Returns: undefined
                           },
"save_telegram_notification_preferences":
{ Args: { "p_admin_alerts": boolean,"p_organiser_updates": boolean }; Returns: undefined
                           },
"schedule_stale_verification_upload_cleanup":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"search_academic_branches":
{ Args: { "p_college_id"?: string,"p_query": string }; Returns: {
              "college_id": string,"discipline": string,"duration_years": number,"id": string,"is_general": boolean,"name": string
            }[]
                           },
"search_academic_courses":
{ Args: { "p_query": string,"p_streams_only"?: boolean }; Returns: {
              "code": string,"course_kind": string,"discipline": string,"education_level": Database["public"]['Enums']["academic_education_level"],"id": string,"maximum_duration_years": number,"minimum_duration_years": number,"name": string,"requires_specialisation": boolean,"typical_duration_years": number
            }[]
                           },
"search_colleges":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_query": string }; Returns: {
              "aishe_code": string,"city": string,"district": string,"id": string,"institution_type": string,"name": string,"ownership_type": string,"provenance_status": string,"relevance": number,"source_location_label": string,"state": string
            }[]
                           },
"search_course_specialisations":
{ Args: { "p_course_id": string,"p_query": string }; Returns: {
              "course_id": string,"discipline": string,"id": string,"is_general": boolean,"name": string
            }[]
                           },
"search_opportunities":
{ Args: { "p_category_id"?: string,"p_city"?: string,"p_event_from"?: string,"p_event_to"?: string,"p_free_only"?: boolean,"p_offset"?: number,"p_opportunity_id"?: string,"p_opportunity_type_id"?: string,"p_page_size"?: number,"p_paid_only"?: boolean,"p_participation_format"?: Database["public"]['Enums']["participation_format"],"p_participation_mode"?: Database["public"]['Enums']["participation_mode"],"p_query"?: string,"p_registration_deadline_from"?: string,"p_registration_deadline_to"?: string,"p_registration_status"?: string,"p_sort"?: string,"p_state"?: string }; Returns: {
              "banner_path": string,"category_id": string,"category_name": string,"city": string,"country_code": string,"created_at": string,"currency_code": string,"description": string,"district": string,"eligibility_instructions": (string)[],"eligibility_mode": string,"ends_at": string,"event_state": string,"has_self_assessed_eligibility": boolean,"host_institution_id": string,"host_is_verified": boolean,"host_name": string,"id": string,"maximum_team_size": number,"minimum_team_size": number,"official_url": string,"opportunity_type_id": string,"opportunity_type_name": string,"organisation_id": string,"participation_format": Database["public"]['Enums']["participation_format"],"participation_mode": Database["public"]['Enums']["participation_mode"],"prize_information": string,"published_at": string,"reasons": (string)[],"registration_deadline": string,"registration_fee": number,"registration_opens_at": string,"registration_state": string,"registration_url": string,"score": number,"skill_tags": (string)[],"source_url": string,"starts_at": string,"state": string,"status": Database["public"]['Enums']["opportunity_status"],"subject_interests": (string)[],"title": string,"total_count": number,"venue": string
            }[]
                           },
"set_opportunity_moderation_state":
{ Args: { "p_opportunity_id": string,"p_reason": string,"p_state": string }; Returns: undefined
                           },
"set_verification_retention_policy":
{ Args: { "p_reviewed_days": number,"p_unreviewed_days": number }; Returns: undefined
                           },
"set_verification_reviewer_capability":
{ Args: { "p_enabled": boolean,"p_user_id": string }; Returns: undefined
                           },
"start_telegram_link":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"student_current_verification":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"student_profile_completion":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"submit_academic_programme_request":
{ Args: { "p_college_id": string,"p_discipline": string,"p_name": string }; Returns: string
                           },
"submit_college_request":
{ Args: { "p_city": string,"p_name": string,"p_state": string,"p_website_url"?: string }; Returns: string
                           },
"submit_opportunity_report":
{ Args: { "p_description"?: string,"p_opportunity_id": string,"p_reason_code": string }; Returns: Json
                           },
"submit_organiser_opportunity_for_review":
{ Args: { "p_opportunity_id"?: string,"p_organisation_id": string,"p_payload"?: Json }; Returns: string
                           },
"submit_student_opportunity":
{ Args: { "p_category_id": string,"p_city": string,"p_country_code": string,"p_currency_code": string,"p_description": string,"p_district": string,"p_eligibility_instructions": string,"p_ends_at": string,"p_host_institution_id": string,"p_interest_ids": (string)[],"p_maximum_team_size": number,"p_minimum_team_size": number,"p_opportunity_type_id": string,"p_participation_format": Database["public"]['Enums']["participation_format"],"p_participation_mode": Database["public"]['Enums']["participation_mode"],"p_prize_information": string,"p_registration_deadline": string,"p_registration_fee": number,"p_registration_opens_at": string,"p_registration_url": string,"p_skill_ids": (string)[],"p_source_url": string,"p_starts_at": string,"p_state": string,"p_title": string,"p_venue": string }; Returns: string
                           },
"submit_student_opportunity_json":
{ Args: { "p_payload": Json }; Returns: string
                           },
"triage_report":
{ Args: { "p_assigned_to"?: string,"p_internal_note"?: string,"p_priority": string,"p_public_response"?: string,"p_report_id": string,"p_status": string }; Returns: undefined
                           },
"update_moderation_case":
{ Args: { "p_assigned_to"?: string,"p_case_id": string,"p_priority": string,"p_resolution"?: string,"p_status": string }; Returns: undefined
                           },
"update_organisation_profile":
{ Args: { "p_city": string,"p_description": string,"p_name": string,"p_organisation_id": string,"p_state": string,"p_website_url": string }; Returns: undefined
                           },
"withdraw_organiser_opportunity_submission":
{ Args: { "p_opportunity_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "academic_education_level": "higher_secondary"|"undergraduate"|"postgraduate"|"doctoral"|"professional"|"vocational"|"integrated"|"other","app_role": "student"|"organiser"|"moderator"|"administrator","eligibility_criterion": "college"|"branch"|"academic_year"|"country"|"state"|"custom"|"course"|"education_level"|"stream"|"graduation_year","eligibility_operator": "include"|"exclude","opportunity_status": "draft"|"pending_review"|"published"|"rejected"|"cancelled"|"archived","organisation_permission": "owner"|"admin"|"publisher"|"editor"|"viewer","participation_format": "online"|"offline"|"hybrid","participation_mode": "individual"|"team"|"either","report_status": "open"|"reviewing"|"resolved"|"dismissed","verification_status": "not_submitted"|"pending_review"|"approved"|"rejected"|"expired"|"revoked"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "academic_education_level": ["higher_secondary", "undergraduate", "postgraduate", "doctoral", "professional", "vocational", "integrated", "other"],"app_role": ["student", "organiser", "moderator", "administrator"],"eligibility_criterion": ["college", "branch", "academic_year", "country", "state", "custom", "course", "education_level", "stream", "graduation_year"],"eligibility_operator": ["include", "exclude"],"opportunity_status": ["draft", "pending_review", "published", "rejected", "cancelled", "archived"],"organisation_permission": ["owner", "admin", "publisher", "editor", "viewer"],"participation_format": ["online", "offline", "hybrid"],"participation_mode": ["individual", "team", "either"],"report_status": ["open", "reviewing", "resolved", "dismissed"],"verification_status": ["not_submitted", "pending_review", "approved", "rejected", "expired", "revoked"]
          }
        }
} as const
