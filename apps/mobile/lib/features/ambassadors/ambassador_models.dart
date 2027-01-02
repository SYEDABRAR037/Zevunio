const campusAmbassadorTrackingCodePattern = r'^[a-f0-9]{36}$';
const zevunioReferralCodePattern = r'^ZEV-[A-F0-9]{16}$';
const campusAmbassadorPartnershipCategories = <String>{
  'student_club',
  'technical_society',
  'entrepreneurship_cell',
  'placement_awareness',
  'college_fest',
  'hackathon',
  'opportunity_workshop',
  'campus_launch',
};
const campusAmbassadorCertificateAppealCategories = <String>{
  'incorrect_name',
  'wrong_programme',
  'eligibility',
  'revoked_recognition',
  'duplicate_or_missing',
  'other',
};

bool isCampusAmbassadorTrackingCode(String value) =>
    RegExp(campusAmbassadorTrackingCodePattern).hasMatch(value.trim());

bool isZevunioReferralCode(String value) =>
    RegExp(zevunioReferralCodePattern).hasMatch(value.trim().toUpperCase());

Uri? campusAmbassadorTrackingUri(String siteOrigin, String code) {
  if (!isCampusAmbassadorTrackingCode(code)) return null;
  final origin = Uri.tryParse(siteOrigin.trim());
  if (origin == null ||
      !origin.hasAuthority ||
      origin.userInfo.isNotEmpty ||
      (origin.scheme != 'https' && origin.scheme != 'http') ||
      origin.path.isNotEmpty && origin.path != '/') {
    return null;
  }
  final host = origin.host.toLowerCase().replaceFirst(RegExp(r'\.+$'), '');
  if (host.isEmpty || host == 'invalid' || host.endsWith('.invalid')) {
    return null;
  }
  return origin.replace(path: '/g/${code.trim()}', query: null, fragment: null);
}

Uri? zevunioDevelopmentTrackingUri(String code) {
  if (!isCampusAmbassadorTrackingCode(code)) return null;
  return Uri.parse('zevunio-dev://invite/g/${code.trim()}');
}

bool isBoundedCertificatePdfResponse({
  required int statusCode,
  required String contentType,
  required int? contentLength,
}) =>
    statusCode == 200 &&
    contentType.toLowerCase().split(';').first.trim() == 'application/pdf' &&
    (contentLength == null ||
        (contentLength > 0 && contentLength <= 5 * 1024 * 1024));

bool isValidCampusAmbassadorAlias(String alias) =>
    RegExp(r'^[A-Za-z0-9][A-Za-z0-9 _.-]{2,39}$').hasMatch(alias.trim());

bool isValidCampusAmbassadorPartnershipCategory(String value) =>
    campusAmbassadorPartnershipCategories.contains(value);

bool isValidCampusAmbassadorCertificateAppealCategory(String value) =>
    campusAmbassadorCertificateAppealCategories.contains(value);

bool ambassadorResponseMatchesAccount(
  String requestAccountId,
  String? currentAccountId,
) => requestAccountId.isNotEmpty && requestAccountId == currentAccountId;

bool ambassadorRequestAccountUnchanged(
  String? requestAccountId,
  String? currentAccountId,
) => requestAccountId == currentAccountId;

String campusAmbassadorAppDestination(Object? value) {
  if (value == '/explore') return '/explore';
  if (value == '/signup/student') return '/signup';
  if (value is String &&
      RegExp(
        r'^/opportunities/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
        caseSensitive: false,
      ).hasMatch(value)) {
    return value;
  }
  return '/signup';
}

String ambassadorMetricLabel(Object? value) => value is num
    ? value.toInt().toString()
    : value == null
    ? '—'
    : '—';

int ambassadorCount(Object? value) => value is num ? value.toInt() : 0;

String ambassadorStatusLabel(Object? value) {
  if (value is! String || value.trim().isEmpty) return 'Status unavailable';
  return value.trim().replaceAll('_', ' ');
}
