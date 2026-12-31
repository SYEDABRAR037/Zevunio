import 'package:flutter/foundation.dart';

/// Runtime endpoints are supplied at launch/build time. The publishable client
/// key is public by design; secret/service keys must never be passed here.
class AppConfig {
  const AppConfig({
    required this.environment,
    required this.supabaseUrl,
    required this.publishableKey,
    required this.siteOrigin,
    this.qaApiPort = 56321,
    this.qaAppPort = 3300,
    this.qaMailpitPort = 56324,
  });

  final String environment;
  final String supabaseUrl;
  final String publishableKey;
  final String siteOrigin;
  final int qaApiPort;
  final int qaAppPort;
  final int qaMailpitPort;

  static const fromBuild = AppConfig(
    environment: String.fromEnvironment('ZEVUNIO_ENV'),
    supabaseUrl: String.fromEnvironment('SUPABASE_URL'),
    publishableKey: String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY'),
    siteOrigin: String.fromEnvironment('ZEVUNIO_SITE_ORIGIN'),
    qaApiPort: int.fromEnvironment('ZEVUNIO_QA_API_PORT', defaultValue: 56321),
    qaAppPort: int.fromEnvironment('ZEVUNIO_QA_APP_PORT', defaultValue: 3300),
    qaMailpitPort: int.fromEnvironment(
      'ZEVUNIO_QA_MAILPIT_PORT',
      defaultValue: 56324,
    ),
  );

  bool get isConfigured =>
      const {'local', 'qa', 'production'}.contains(environment) &&
      supabaseUrl.isNotEmpty &&
      publishableKey.isNotEmpty &&
      siteOrigin.isNotEmpty;

  bool get isProduction => environment == 'production';
  bool get isLocal => environment == 'local' || environment == 'qa';

  String? get configurationProblem {
    if (!isConfigured) {
      return 'Add explicit Zevunio environment values to run the mobile app.';
    }
    final api = Uri.tryParse(supabaseUrl);
    final site = Uri.tryParse(siteOrigin);
    if (api == null ||
        site == null ||
        !api.hasAuthority ||
        !site.hasAuthority) {
      return 'The configured service URL is invalid.';
    }
    if (isProduction && (api.scheme != 'https' || site.scheme != 'https')) {
      return 'Production builds require HTTPS endpoints.';
    }
    if (environment == 'qa') {
      final localHosts = {'127.0.0.1', 'localhost', '10.0.2.2'};
      final phase41Ports =
          qaApiPort == 56321 && qaAppPort == 3300 && qaMailpitPort == 56324;
      final phase81Ports =
          qaApiPort == 57321 && qaAppPort == 3400 && qaMailpitPort == 57324;
      if (api.scheme != 'http' ||
          !localHosts.contains(api.host) ||
          api.port != qaApiPort ||
          site.scheme != 'http' ||
          !localHosts.contains(site.host) ||
          site.port != qaAppPort ||
          (!phase41Ports && !phase81Ports)) {
        return 'Isolated QA builds may connect only to the reserved local QA API and app ports.';
      }
    }
    if (environment == 'local') {
      final localHosts = {'127.0.0.1', 'localhost', '10.0.2.2'};
      if (api.scheme != 'http' ||
          !localHosts.contains(api.host) ||
          api.port != 54321 ||
          site.scheme != 'http' ||
          !localHosts.contains(site.host) ||
          site.port != 3000) {
        return 'Local development builds may connect only to local Supabase and web ports.';
      }
    }
    if (!isProduction && api.scheme != 'http' && api.scheme != 'https') {
      return 'The local API must use HTTP or HTTPS.';
    }
    if (kReleaseMode && !isProduction && environment != 'qa') {
      return 'Release builds require an explicit production or isolated QA environment.';
    }
    if (publishableKey.startsWith('sb_secret_') ||
        publishableKey.contains('service_role')) {
      return 'A privileged Supabase credential was supplied. Remove it and use the publishable key.';
    }
    return null;
  }

  String get authCallback => 'zevunio-dev://auth/callback';
  String get referralSignupUrl => '$siteOrigin/signup/student';
}
