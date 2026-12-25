import 'package:intl/intl.dart';

Map<String, dynamic> jsonMap(Object? value) =>
    value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};
List<Map<String, dynamic>> jsonRows(Object? value) => value is List
    ? value
          .whereType<Map>()
          .map((row) => Map<String, dynamic>.from(row))
          .toList()
    : <Map<String, dynamic>>[];
String stringValue(Object? value, [String fallback = '']) =>
    value is String ? value : fallback;

Uri? safeExternalHttpsUri(Object? value) {
  if (value is! String) return null;
  final uri = Uri.tryParse(value.trim());
  if (uri == null ||
      uri.scheme != 'https' ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty) {
    return null;
  }
  final host = uri.host.toLowerCase().replaceFirst(RegExp(r'\.+$'), '');
  if (host == 'invalid' || host.endsWith('.invalid')) return null;
  return uri;
}

class AccessState {
  const AccessState({
    required this.role,
    required this.restricted,
    required this.hasAcademicProfile,
    required this.verified,
    required this.profileComplete,
    required this.completion,
    required this.verification,
  });
  final String role;
  final bool restricted;
  final bool hasAcademicProfile;
  final bool verified;
  final bool profileComplete;
  final Map<String, dynamic> completion;
  final Map<String, dynamic> verification;
  bool get canDiscover =>
      role == 'student' && !restricted && verified && profileComplete;
}

class Opportunity {
  const Opportunity({
    required this.id,
    required this.title,
    required this.host,
    required this.category,
    required this.type,
    required this.description,
    required this.location,
    required this.format,
    required this.mode,
    required this.deadline,
    required this.startsAt,
    required this.registrationUrl,
    required this.registrationState,
    required this.eventState,
    required this.fee,
    required this.currency,
    required this.prize,
    required this.reasons,
    required this.selfAssessment,
    required this.bannerPath,
    required this.eligibility,
    required this.minimumTeamSize,
    required this.maximumTeamSize,
    required this.verifiedHost,
  });
  final String id;
  final String title;
  final String host;
  final String category;
  final String type;
  final String description;
  final String location;
  final String format;
  final String mode;
  final DateTime? deadline;
  final DateTime? startsAt;
  final String registrationUrl;
  final String registrationState;
  final String eventState;
  final num fee;
  final String currency;
  final String prize;
  final List<String> reasons;
  final bool selfAssessment;
  final String? bannerPath;
  final List<String> eligibility;
  final int? minimumTeamSize;
  final int? maximumTeamSize;
  final bool verifiedHost;
  bool get registrationOpen =>
      registrationState == 'open' &&
      safeExternalHttpsUri(registrationUrl) != null;
  String get locationLabel => format == 'online'
      ? 'Online'
      : [
          location,
          format == 'hybrid' ? 'Hybrid' : null,
        ].whereType<String>().where((part) => part.isNotEmpty).join(' · ');
  String get deadlineLabel => deadline == null
      ? 'Deadline not listed'
      : 'Closes ${DateFormat('d MMM, h:mm a').format(deadline!.toUtc().add(const Duration(hours: 5, minutes: 30)))} IST';

  factory Opportunity.fromJson(Map<String, dynamic> map) {
    DateTime? parseDate(Object? value) =>
        value is String ? DateTime.tryParse(value) : null;
    String listLocation() => [
      stringValue(map['city']),
      stringValue(map['state']),
    ].where((value) => value.isNotEmpty).join(', ');
    List<String> stringList(Object? value) =>
        value is List ? value.whereType<String>().toList() : <String>[];
    return Opportunity(
      id: stringValue(map['id']),
      title: stringValue(map['title'], 'Opportunity'),
      host: stringValue(map['host_name'], 'Host information unavailable'),
      category: stringValue(map['category_name'], 'Opportunity'),
      type: stringValue(map['opportunity_type_name']),
      description: stringValue(map['description']),
      location: listLocation(),
      format: stringValue(map['participation_format']),
      mode: stringValue(map['participation_mode']),
      deadline: parseDate(map['registration_deadline']),
      startsAt: parseDate(map['starts_at']),
      registrationUrl: stringValue(map['registration_url']),
      registrationState: stringValue(map['registration_state']),
      eventState: stringValue(map['event_state']),
      fee: map['registration_fee'] is num ? map['registration_fee'] as num : 0,
      currency: stringValue(map['currency_code'], 'INR'),
      prize: stringValue(map['prize_information']),
      reasons: stringList(map['reasons']),
      selfAssessment: map['has_self_assessed_eligibility'] == true,
      bannerPath: map['banner_path'] is String
          ? map['banner_path'] as String
          : null,
      eligibility: stringList(map['eligibility_instructions']),
      minimumTeamSize: map['minimum_team_size'] is num
          ? (map['minimum_team_size'] as num).toInt()
          : null,
      maximumTeamSize: map['maximum_team_size'] is num
          ? (map['maximum_team_size'] as num).toInt()
          : null,
      verifiedHost: map['host_is_verified'] == true,
    );
  }
}
