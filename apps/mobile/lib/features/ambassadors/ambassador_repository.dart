import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../config/app_config.dart';
import '../../data/models.dart';
import 'ambassador_models.dart';

/// Mobile access to the existing owner-scoped Campus Ambassador RPCs.
/// Every call uses the signed-in user's Supabase client. The account identity
/// is checked again after the request so a response cannot cross an account
/// switch while it is in flight.
class AmbassadorRepository {
  AmbassadorRepository(this.client, this.config);

  final SupabaseClient client;
  final AppConfig config;

  String get _accountId {
    final id = client.auth.currentUser?.id;
    if (id == null) throw const AuthException('Sign in to continue.');
    return id;
  }

  Future<Object?> _rpc(
    String name, [
    Map<String, dynamic> params = const {},
  ]) async {
    final accountId = _accountId;
    final value = await client.rpc(name, params: params);
    if (!ambassadorResponseMatchesAccount(
      accountId,
      client.auth.currentUser?.id,
    )) {
      throw const AuthException(
        'Account changed while loading this workspace.',
      );
    }
    return value;
  }

  Future<List<Map<String, dynamic>>> rows(
    String name, [
    Map<String, dynamic> params = const {},
  ]) async => jsonRows(await _rpc(name, params));

  Future<Map<String, dynamic>> map(
    String name, [
    Map<String, dynamic> params = const {},
  ]) async => jsonMap(await _rpc(name, params));

  Future<bool> accepted(String name, Map<String, dynamic> params) async =>
      await _rpc(name, params) == true;

  Future<List<Map<String, dynamic>>> applications() =>
      rows('my_campus_ambassador_applications');

  Future<List<Map<String, dynamic>>> availableCohorts() =>
      rows('my_campus_ambassador_available_cohorts');

  Future<List<Map<String, dynamic>>> publicProgrammes() =>
      rows('campus_ambassador_public_programmes');

  Future<List<Map<String, dynamic>>> memberships() =>
      rows('my_campus_ambassador_memberships');

  Future<String> saveApplication({
    required String cohortId,
    required String motivation,
    required String leadershipExperience,
    required String campusProposal,
    String? applicationId,
  }) async {
    final value = await _rpc('save_campus_ambassador_application_draft', {
      'p_cohort_id': cohortId,
      'p_motivation': motivation,
      'p_leadership_experience': leadershipExperience,
      'p_campus_outreach_proposal': campusProposal,
      'p_application_id': applicationId,
    });
    if (value is! String || value.isEmpty) {
      throw const FormatException('Application draft response is invalid.');
    }
    return value;
  }

  Future<void> submitApplication({
    required String applicationId,
    required String termsPolicyId,
    required String conductPolicyId,
  }) async {
    final ok = await accepted('submit_campus_ambassador_application', {
      'p_application_id': applicationId,
      'p_terms_policy_id': termsPolicyId,
      'p_conduct_policy_id': conductPolicyId,
      'p_accepted_terms': true,
      'p_accepted_conduct': true,
    });
    if (!ok) {
      throw const FormatException('Application submission was not confirmed.');
    }
  }

  Future<bool> withdrawMembership(String membershipId) => accepted(
    'withdraw_campus_ambassador_membership',
    {'p_membership_id': membershipId},
  );

  Future<Map<String, dynamic>> training(String membershipId) =>
      map('my_campus_ambassador_training', {'p_membership_id': membershipId});

  Future<Map<String, dynamic>> completeTraining({
    required String membershipId,
    required String moduleKey,
    required List<int> answers,
  }) => map('complete_campus_ambassador_training_module', {
    'p_membership_id': membershipId,
    'p_module_key': moduleKey,
    'p_answers': answers,
  });

  Future<List<Map<String, dynamic>>> campaigns(String membershipId) =>
      rows('my_campus_ambassador_campaigns', {'p_membership_id': membershipId});

  Future<Map<String, dynamic>> tasks(String membershipId, {int offset = 0}) =>
      map('my_campus_ambassador_tasks', {
        'p_membership_id': membershipId,
        'p_limit': 25,
        'p_offset': offset,
        'p_assignment_id': null,
      });

  Future<int> saveTaskDraft({
    required String assignmentId,
    required int expectedRevision,
    String? publicPostUrl,
    required String summary,
    int? attendanceCount,
    required String collaborationSummary,
  }) async {
    final value = await _rpc('save_campus_ambassador_task_draft', {
      'p_assignment_id': assignmentId,
      'p_expected_revision': expectedRevision,
      'p_public_post_url': publicPostUrl,
      'p_text_summary': summary,
      'p_attendance_count': attendanceCount,
      'p_collaboration_summary': collaborationSummary,
    });
    if (value is! num) {
      throw const FormatException('Task draft response is invalid.');
    }
    return value.toInt();
  }

  Future<void> submitTask(String assignmentId, int revision) async {
    final ok = await accepted('submit_campus_ambassador_task', {
      'p_assignment_id': assignmentId,
      'p_expected_revision': revision,
    });
    if (!ok) throw const FormatException('Task submission was not confirmed.');
  }

  Future<Map<String, dynamic>> growth(
    String membershipId, {
    DateTime? since,
    DateTime? until,
    String? campaignId,
    String? referralStatus,
  }) => map('my_campus_ambassador_growth', {
    'p_membership': membershipId,
    'p_since': since?.toUtc().toIso8601String().substring(0, 10),
    'p_until': until?.toUtc().toIso8601String().substring(0, 10),
    'p_campaign_id': campaignId,
    'p_referral_status': referralStatus,
  });

  Future<List<Map<String, dynamic>>> trackingLinks(String membershipId) => rows(
    'my_campus_ambassador_tracking_links',
    {'p_membership': membershipId},
  );

  Future<Map<String, dynamic>> createTrackingLink({
    required String membershipId,
    required String kind,
    required String channel,
    required String destinationPath,
    String? campaignId,
  }) async {
    final result = await rows('create_campus_ambassador_tracking_link', {
      'p_membership_id': membershipId,
      'p_link_kind': kind,
      'p_campaign_id': campaignId,
      'p_channel': channel,
      'p_destination_path': destinationPath,
      'p_expires_at': DateTime.now()
          .toUtc()
          .add(const Duration(days: 30))
          .toIso8601String(),
    });
    if (result.isEmpty || stringValue(result.first['public_code']).isEmpty) {
      throw const FormatException('Tracking-link response is invalid.');
    }
    return result.first;
  }

  Future<bool> revokeTrackingLink(String publicCode) => accepted(
    'revoke_campus_ambassador_tracking_link',
    {'p_public_code': publicCode},
  );

  Future<Map<String, dynamic>?> resolveTrackingLink(String code) async {
    if (!RegExp(r'^[a-f0-9]{36}$').hasMatch(code)) return null;
    // Tracking links are public entry points and must resolve before signup.
    // This RPC is explicitly granted to anon by the database. Keep it separate
    // from the authenticated workspace wrapper while still preventing a
    // response from crossing a sign-in or account-switch event.
    final accountId = client.auth.currentUser?.id;
    final value = await client.rpc(
      'resolve_campus_ambassador_tracking_link',
      params: {'p_code': code},
    );
    if (!ambassadorRequestAccountUnchanged(
      accountId,
      client.auth.currentUser?.id,
    )) {
      throw const AuthException(
        'Account changed while checking this invitation.',
      );
    }
    final result = jsonRows(value);
    return result.isEmpty ? null : result.first;
  }

  Future<Map<String, dynamic>> recognition(String membershipId) =>
      map('my_campus_ambassador_recognition', {'p_membership': membershipId});

  Future<Map<String, dynamic>> completionStatus(String membershipId) => map(
    'my_campus_ambassador_completion_status',
    {'p_membership': membershipId},
  );

  Future<bool> requestCertificate(String membershipId, String type) =>
      accepted('request_campus_ambassador_certificate', {
        'p_membership': membershipId,
        'p_type': type,
        'p_award': null,
        'p_completion': null,
      });

  Future<bool> submitCertificateAppeal({
    required String certificateId,
    required String category,
    required String message,
  }) => accepted('submit_campus_ambassador_certificate_appeal', {
    'p_certificate': certificateId,
    'p_category': category,
    'p_message': message,
  });

  Future<List<Map<String, dynamic>>> certificateAppeals(String membershipId) =>
      rows('my_campus_ambassador_certificate_appeals', {
        'p_membership': membershipId,
      });

  Future<Uint8List> certificatePdf(String certificateId) async {
    final accountId = _accountId;
    final token = client.auth.currentSession?.accessToken;
    if (token == null || token.isEmpty) {
      throw const AuthException('Sign in again to retrieve this certificate.');
    }
    final uri = Uri.parse(
      '${config.siteOrigin}/api/mobile/ambassadors/certificates/$certificateId',
    );
    final request = http.Request('GET', uri)
      ..followRedirects = false
      ..headers.addAll({
        'Authorization': 'Bearer $token',
        'Accept': 'application/pdf',
        'Cache-Control': 'no-store',
      });
    final transport = http.Client();
    try {
      final response = await transport
          .send(request)
          .timeout(const Duration(seconds: 20));
      final contentType = response.headers['content-type'] ?? '';
      final contentLength = int.tryParse(
        response.headers['content-length'] ?? '',
      );
      if (!isBoundedCertificatePdfResponse(
        statusCode: response.statusCode,
        contentType: contentType,
        contentLength: contentLength,
      )) {
        throw const FormatException(
          'An issued certificate PDF is unavailable.',
        );
      }
      final builder = BytesBuilder(copy: false);
      var receivedBytes = 0;
      await for (final chunk in response.stream.timeout(
        const Duration(seconds: 20),
      )) {
        receivedBytes += chunk.length;
        if (receivedBytes > 5 * 1024 * 1024) {
          throw const FormatException(
            'Certificate PDF exceeds the permitted size.',
          );
        }
        builder.add(chunk);
      }
      final bytes = builder.takeBytes();
      if (client.auth.currentUser?.id != accountId) {
        throw const AuthException(
          'Account changed while retrieving the certificate.',
        );
      }
      if (bytes.isEmpty) {
        throw const FormatException(
          'An issued certificate PDF is unavailable.',
        );
      }
      return Uint8List.fromList(bytes);
    } finally {
      transport.close();
    }
  }

  Future<Map<String, dynamic>> leaderboardScopes() =>
      map('my_campus_ambassador_leaderboard_scopes');

  Future<Map<String, dynamic>> leaderboardPreferences() =>
      map('my_campus_ambassador_leaderboard_preferences');

  Future<Map<String, dynamic>> leaderboard({
    required String scope,
    required String scopeId,
    int offset = 0,
  }) => map('my_campus_ambassador_leaderboard', {
    'p_scope': scope,
    'p_scope_id': scopeId,
    'p_limit': 25,
    'p_offset': offset,
  });

  Future<bool> setLeaderboardConsent({
    required String membershipId,
    required bool optedIn,
    String? alias,
    bool showCampus = false,
  }) => accepted('set_my_campus_ambassador_leaderboard_consent', {
    'p_membership': membershipId,
    'p_opted_in': optedIn,
    'p_alias': optedIn ? alias : null,
    'p_show_campus': optedIn && showCampus,
  });

  Future<Map<String, dynamic>> resources(String membershipId) => map(
    'my_campus_ambassador_marketing_resources',
    {'p_membership': membershipId},
  );

  Future<Map<String, dynamic>> partnerships(String membershipId) =>
      map('my_campus_ambassador_partnerships', {'p_membership': membershipId});

  Future<String> savePartnershipDraft({
    required String membershipId,
    required String idempotencyKey,
    required String category,
    required String organisation,
    required String objective,
    required String activities,
    String? expectedMonth,
    int? expectedParticipation,
    String? website,
    String? summary,
    String? proposalId,
  }) async {
    final value = await _rpc('save_campus_ambassador_partnership_draft', {
      'p_membership': membershipId,
      'p_id': proposalId,
      'p_key': idempotencyKey,
      'p_category': category,
      'p_organisation': organisation,
      'p_objective': objective,
      'p_activities': activities,
      'p_month': expectedMonth,
      'p_expected': expectedParticipation,
      'p_website': website,
      'p_summary': summary,
    });
    if (value is! String || value.isEmpty) {
      throw const FormatException('Proposal draft response is invalid.');
    }
    return value;
  }

  Future<bool> submitPartnership(String proposalId) => accepted(
    'submit_campus_ambassador_partnership',
    {'p_proposal': proposalId},
  );

  Future<bool> withdrawPartnership(String proposalId) => accepted(
    'withdraw_campus_ambassador_partnership',
    {'p_proposal': proposalId},
  );
}
