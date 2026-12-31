import 'package:supabase_flutter/supabase_flutter.dart';

import 'models.dart';

class ZevunioRepository {
  ZevunioRepository(this.client);
  final SupabaseClient client;

  String? get currentUserId => client.auth.currentUser?.id;

  Stream<String?> get currentUserIdChanges =>
      client.auth.onAuthStateChange.map((_) => currentUserId).distinct();

  Future<AccessState> accessState() async {
    final user = client.auth.currentUser;
    if (user == null) throw const AuthException('Sign in to continue.');
    final identity = await Future.wait<dynamic>([
      client.from('user_roles').select('role').eq('user_id', user.id),
      client.rpc('my_active_restrictions'),
    ]);
    final roles = jsonRows(
      identity[0],
    ).map((row) => stringValue(row['role'])).toSet();
    final role = roles.contains('administrator')
        ? 'administrator'
        : roles.contains('moderator')
        ? 'moderator'
        : roles.contains('student')
        ? 'student'
        : roles.contains('organiser')
        ? 'organiser'
        : 'unknown';
    final restrictionRows = jsonRows(identity[1]);
    final restricted = restrictionRows.any(
      (row) =>
          row['scope'] == 'account_access' || row['scope'] == 'student_access',
    );
    if (!roles.contains('student')) {
      return AccessState(
        role: role,
        restricted: restricted,
        hasAcademicProfile: false,
        verified: false,
        profileComplete: false,
        completion: const {},
        verification: const {},
      );
    }
    final results = await Future.wait<dynamic>([
      client.rpc('student_current_verification'),
      client.rpc('student_profile_completion'),
      client
          .from('student_profiles')
          .select('user_id')
          .eq('user_id', user.id)
          .maybeSingle(),
      client
          .from('student_verifications')
          .select(
            'status,submitted_at,reviewed_at,expires_at,rejection_reason_code',
          )
          .eq('user_id', user.id)
          .maybeSingle(),
    ]);
    final verificationValue = results[0];
    final completion = jsonMap(results[1]);
    return AccessState(
      role: role,
      restricted: restricted,
      hasAcademicProfile: results[2] is Map,
      verified: verificationValue == true,
      profileComplete: completion['complete'] == true,
      completion: completion,
      verification: jsonMap(results[3]),
    );
  }

  Future<Map<String, dynamic>> verificationStatus() async {
    final userId = currentUserId;
    if (userId == null) throw const AuthException('Sign in to continue.');
    final results = await Future.wait<dynamic>([
      client
          .from('student_verifications')
          .select(
            'status,submitted_at,reviewed_at,expires_at,rejection_reason_code',
          )
          .eq('user_id', userId)
          .maybeSingle(),
      client
          .from('student_profiles')
          .select('academic_reverification_required_at')
          .eq('user_id', userId)
          .maybeSingle(),
    ]);
    if (currentUserId != userId) {
      throw const AuthException('Account changed while checking status.');
    }
    final verificationRow = results[0];
    final studentRow = results[1];
    if (verificationRow != null && verificationRow is! Map ||
        studentRow != null && studentRow is! Map) {
      throw const FormatException('Verification status response is invalid.');
    }
    final verification = jsonMap(verificationRow);
    final student = jsonMap(studentRow);
    final rawStatus = verification['status'];
    const validStatuses = {
      'not_submitted',
      'pending_review',
      'approved',
      'rejected',
      'expired',
      'revoked',
    };
    if (verification.isNotEmpty &&
        (rawStatus is! String || !validStatuses.contains(rawStatus))) {
      throw const FormatException('Verification status response is invalid.');
    }
    final status = student['academic_reverification_required_at'] != null
        ? 'reverification_required'
        : rawStatus is String
        ? rawStatus
        : 'not_submitted';
    return {...verification, 'status': status};
  }

  Future<Map<String, dynamic>> profileEditorData() async {
    final userId = currentUserId;
    if (userId == null) throw const AuthException('Sign in to continue.');
    final results = await Future.wait<dynamic>([
      taxonomy('skills'),
      taxonomy('interests'),
      profileDetails(),
      client.rpc('student_profile_completion'),
      client
          .from('student_profile_skills')
          .select('skill_id,custom_skill_name')
          .eq('user_id', userId),
      client
          .from('student_interests')
          .select('interest_id')
          .eq('user_id', userId),
      client
          .from('student_custom_interests')
          .select('name')
          .eq('user_id', userId),
      client
          .from('student_opportunity_preferences')
          .select('opportunity_type_id')
          .eq('user_id', userId),
      client
          .from('student_discovery_preferences')
          .select('explore_everything,all_opportunity_types')
          .eq('user_id', userId)
          .maybeSingle(),
      client
          .from('profiles')
          .select('display_name')
          .eq('user_id', userId)
          .maybeSingle(),
      client
          .from('student_social_profiles')
          .select(
            'linkedin_url,instagram_url,github_url,portfolio_url,achievements',
          )
          .eq('user_id', userId)
          .maybeSingle(),
    ]);
    if (currentUserId != userId) {
      throw const AuthException('Account changed while loading your profile.');
    }
    return {
      'skills_catalog': jsonRows(results[0]),
      'interests_catalog': jsonRows(results[1]),
      'details': jsonMap(results[2]),
      'completion': jsonMap(results[3]),
      'skills': jsonRows(results[4]),
      'interests': jsonRows(results[5]),
      'custom_interests': jsonRows(results[6]),
      'opportunity_types': jsonRows(results[7]),
      'preferences': jsonMap(results[8]),
      'profile': jsonMap(results[9]),
      'social': jsonMap(results[10]),
    };
  }

  Future<List<Opportunity>> dashboard() async {
    final result = await client.rpc('get_opportunity_dashboard');
    return jsonRows(result).map(Opportunity.fromJson).toList();
  }

  Future<List<Opportunity>> search({
    String query = '',
    String? categoryId,
    String? typeId,
    String? state,
    String? city,
    String? format,
    String? mode,
    String? pricing,
    String registration = 'all',
    String sort = 'recommended',
    int offset = 0,
    int pageSize = 20,
  }) async {
    final result = await client.rpc(
      'search_opportunities',
      params: {
        'p_query': query.trim().isEmpty ? null : query.trim(),
        'p_category_id': categoryId,
        'p_opportunity_type_id': typeId,
        'p_state': state,
        'p_city': city,
        'p_participation_format': format,
        'p_participation_mode': mode,
        'p_free_only': pricing == 'free',
        'p_paid_only': pricing == 'paid',
        'p_registration_status': registration,
        'p_sort': sort,
        'p_page_size': pageSize.clamp(1, 50),
        'p_offset': offset.clamp(0, 5000),
      },
    );
    return jsonRows(result).map(Opportunity.fromJson).toList();
  }

  Future<Opportunity?> opportunity(String id) async {
    final result = await client.rpc(
      'search_opportunities',
      params: {
        'p_opportunity_id': id,
        'p_page_size': 1,
        'p_offset': 0,
        'p_sort': 'recommended',
      },
    );
    final rows = jsonRows(result);
    return rows.isEmpty ? null : Opportunity.fromJson(rows.first);
  }

  Future<List<Map<String, dynamic>>> taxonomy(String table) async {
    switch (table) {
      case 'categories':
        return jsonRows(
          await client
              .from('categories')
              .select('id,name,slug')
              .eq('is_active', true)
              .order('sort_order'),
        );
      case 'opportunity_types':
        return jsonRows(
          await client
              .from('opportunity_types')
              .select('id,name,slug,category_id')
              .eq('is_active', true)
              .order('sort_order'),
        );
      case 'interests':
        return jsonRows(
          await client
              .from('interests')
              .select('id,name,category_id')
              .eq('is_active', true)
              .order('name')
              .limit(100),
        );
      case 'interest_categories':
        return jsonRows(
          await client
              .from('interest_categories')
              .select('id,name')
              .eq('is_active', true)
              .order('sort_order'),
        );
      case 'skills':
        return jsonRows(
          await client
              .from('skills')
              .select('id,name')
              .eq('is_active', true)
              .order('name')
              .limit(100),
        );
      default:
        throw ArgumentError.value(table, 'table', 'Unsupported catalogue');
    }
  }

  Future<List<Map<String, dynamic>>> searchColleges(String query) async =>
      jsonRows(
        await client.rpc(
          'search_colleges',
          params: {'p_query': query, 'p_limit': 12, 'p_offset': 0},
        ),
      );
  Future<List<Map<String, dynamic>>> searchCourses(
    String query, {
    bool streamsOnly = false,
  }) async => jsonRows(
    await client.rpc(
      'search_academic_courses',
      params: {'p_query': query, 'p_streams_only': streamsOnly},
    ),
  );
  Future<List<Map<String, dynamic>>> searchSpecialisations(
    String courseId,
    String query,
  ) async => jsonRows(
    await client.rpc(
      'search_course_specialisations',
      params: {'p_query': query, 'p_course_id': courseId},
    ),
  );

  Future<void> saveOnboarding({
    required String name,
    required String? collegeId,
    required String courseId,
    String? branchId,
    required int? academicYear,
    required int graduationYear,
    required int? duration,
    String? customInstitutionName,
    String? customInstitutionType,
    String? customInstitutionState,
    String? customInstitutionCity,
    String? customInstitutionWebsite,
    String? customCourseName,
    String? customSpecialisationName,
    required List<String> interests,
    required bool exploreEverything,
    required List<String> opportunityTypes,
    required bool adultAttested,
  }) async {
    await client.rpc(
      'save_student_onboarding_v2',
      params: {
        'p_display_name': name,
        'p_college_id': collegeId,
        'p_course_id': courseId,
        'p_branch_id': branchId,
        'p_academic_year': academicYear,
        'p_graduation_year': graduationYear,
        'p_programme_duration_years': duration,
        'p_custom_course_name': customCourseName,
        'p_custom_specialisation_name': customSpecialisationName,
        'p_custom_institution_name': customInstitutionName,
        'p_custom_institution_type': customInstitutionType,
        'p_custom_institution_state': customInstitutionState,
        'p_custom_institution_city': customInstitutionCity,
        'p_custom_institution_website': customInstitutionWebsite,
        'p_interest_ids': interests.take(12).toList(),
        'p_adult_pilot_attested': adultAttested,
      },
    );
    await client.rpc(
      'save_student_discovery_preferences',
      params: {
        'p_interest_ids': interests,
        'p_custom_interests': <String>[],
        'p_explore_everything': exploreEverything,
        'p_opportunity_type_ids': opportunityTypes,
        'p_require_interest': true,
      },
    );
  }

  Future<Map<String, dynamic>> profileDetails() async =>
      jsonMap(await client.rpc('my_student_profile_details'));
  Future<void> saveProfile({
    required String name,
    required String bio,
    required String linkedin,
    required String instagram,
    required String github,
    String? portfolio,
    required List<String> skills,
    required List<String> customSkills,
    required List<String> interests,
    required List<String> customInterests,
    required List<String> achievements,
    required bool exploreEverything,
    required List<String> opportunityTypes,
  }) async {
    await client.rpc(
      'save_student_profile_details',
      params: {
        'p_display_name': name,
        'p_bio': bio,
        'p_linkedin_url': linkedin,
        'p_instagram_url': instagram,
        'p_github_url': github,
        'p_portfolio_url': portfolio,
        'p_achievements': achievements,
        'p_skill_ids': skills,
        'p_custom_skills': customSkills,
        'p_interest_ids': interests,
      },
    );
    await client.rpc(
      'save_student_discovery_preferences',
      params: {
        'p_interest_ids': interests,
        'p_custom_interests': customInterests,
        'p_explore_everything': exploreEverything,
        'p_opportunity_type_ids': opportunityTypes,
        'p_require_interest': true,
      },
    );
  }

  Future<List<Map<String, dynamic>>> notifications({
    int offset = 0,
  }) async => jsonRows(
    await client
        .from('notifications')
        .select(
          'id,kind,title,body,target_path,opportunity_id,created_at,read_at,archived_at',
        )
        .isFilter('archived_at', null)
        .order('created_at', ascending: false)
        .range(offset, offset + 24),
  );
  Future<int> unreadCount() async =>
      (await client
              .from('notifications')
              .select('id')
              .isFilter('read_at', null)
              .isFilter('archived_at', null)
              .count(CountOption.exact))
          .count;
  Future<void> markNotificationRead(String id) async => client
      .from('notifications')
      .update({'read_at': DateTime.now().toUtc().toIso8601String()})
      .eq('id', id)
      .isFilter('read_at', null);
  Future<void> markAllNotificationsRead() async => client
      .from('notifications')
      .update({'read_at': DateTime.now().toUtc().toIso8601String()})
      .isFilter('read_at', null)
      .isFilter('archived_at', null);
  Future<void> archiveNotification(String id) async => client
      .from('notifications')
      .update({'archived_at': DateTime.now().toUtc().toIso8601String()})
      .eq('id', id);

  Future<List<Map<String, dynamic>>> notificationPreferences() async =>
      jsonRows(await client.from('notification_preferences').select().limit(1));
  Future<void> saveNotificationPreferences(Map<String, dynamic> values) async {
    final userId = client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthException('Sign in to update preferences.');
    }
    await client
        .from('notification_preferences')
        .update(values)
        .eq('user_id', userId);
  }

  Future<Map<String, dynamic>> referralSummary() async {
    await client.rpc('reconcile_my_referrals', params: {'p_limit': 50});
    final rows = jsonRows(await client.rpc('my_referral_summary'));
    if (rows.isEmpty) {
      throw const PostgrestException(
        message: 'Referral information is unavailable for this account.',
      );
    }
    return rows.first;
  }

  Future<List<Map<String, dynamic>>> myReferrals({int offset = 0}) async =>
      jsonRows(
        await client.rpc(
          'my_referrals',
          params: {'p_limit': 25, 'p_offset': offset},
        ),
      );
  Future<List<Map<String, dynamic>>> pointsHistory({int offset = 0}) async =>
      jsonRows(
        await client.rpc(
          'my_z_points_history',
          params: {'p_limit': 25, 'p_offset': offset},
        ),
      );

  Future<List<Map<String, dynamic>>> savedIds({int offset = 0}) async {
    final result = await client
        .from('saved_opportunities')
        .select('opportunity_id,created_at')
        .order('created_at', ascending: false)
        .range(offset, offset + 24);
    return jsonRows(result);
  }

  Future<void> saveOpportunity(String opportunityId) async {
    final userId = client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthException('Sign in to save opportunities.');
    }
    await client
        .from('saved_opportunities')
        .upsert(
          {'user_id': userId, 'opportunity_id': opportunityId},
          onConflict: 'user_id,opportunity_id',
          ignoreDuplicates: true,
        );
  }

  Future<void> removeSavedOpportunity(String opportunityId) async {
    final userId = client.auth.currentUser?.id;
    if (userId == null) {
      throw const AuthException('Sign in to update saved opportunities.');
    }
    await client
        .from('saved_opportunities')
        .delete()
        .eq('user_id', userId)
        .eq('opportunity_id', opportunityId);
  }

  Future<void> submitReport(
    String opportunityId,
    String reason,
    String description,
  ) async {
    await client.rpc(
      'submit_opportunity_report',
      params: {
        'p_opportunity_id': opportunityId,
        'p_reason_code': reason,
        'p_description': description,
      },
    );
  }

  Future<String> submitOpportunity(Map<String, dynamic> payload) async {
    final result = await client.rpc(
      'submit_student_opportunity_json',
      params: {'p_payload': payload},
    );
    if (result is! String) {
      throw const PostgrestException(message: 'Submission was not confirmed.');
    }
    return result;
  }

  Future<List<Map<String, dynamic>>> mySubmissions() async => jsonRows(
    await client
        .from('opportunities')
        .select('id,title,status,created_at')
        .eq('created_by', client.auth.currentUser!.id)
        .order('created_at', ascending: false)
        .limit(50),
  );
}
