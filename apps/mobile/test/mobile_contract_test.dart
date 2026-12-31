import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:zevunio_mobile/config/app_config.dart';
import 'package:zevunio_mobile/core/secure_session_storage.dart';
import 'package:zevunio_mobile/data/models.dart';

void main() {
  group('mobile environment guard', () {
    test('accepts only the marked local QA endpoint shape', () {
      const config = AppConfig(
        environment: 'qa',
        supabaseUrl: 'http://127.0.0.1:56321',
        publishableKey: 'sb_publishable_qa_placeholder',
        siteOrigin: 'http://127.0.0.1:3300',
      );

      expect(config.configurationProblem, isNull);
    });

    test('accepts only the reserved Phase 8.1 QA endpoint tuple', () {
      const config = AppConfig(
        environment: 'qa',
        supabaseUrl: 'http://10.0.2.2:57321',
        publishableKey: 'sb_publishable_qa_placeholder',
        siteOrigin: 'http://10.0.2.2:3400',
        qaApiPort: 57321,
        qaAppPort: 3400,
        qaMailpitPort: 57324,
      );

      expect(config.configurationProblem, isNull);
    });

    test('rejects a partially mismatched Phase 8.1 QA port tuple', () {
      const config = AppConfig(
        environment: 'qa',
        supabaseUrl: 'http://10.0.2.2:57321',
        publishableKey: 'sb_publishable_qa_placeholder',
        siteOrigin: 'http://10.0.2.2:3300',
        qaApiPort: 57321,
        qaAppPort: 3300,
        qaMailpitPort: 57324,
      );

      expect(config.configurationProblem, contains('reserved local QA'));
    });

    test('rejects privileged credentials in client configuration', () {
      const config = AppConfig(
        environment: 'qa',
        supabaseUrl: 'http://127.0.0.1:56321',
        publishableKey: 'sb_secret_never_in_a_mobile_client',
        siteOrigin: 'http://127.0.0.1:3300',
      );

      expect(config.configurationProblem, contains('privileged'));
    });

    test('rejects non-local hosts and ports in isolated QA mode', () {
      const config = AppConfig(
        environment: 'qa',
        supabaseUrl: 'http://10.0.0.4:56321',
        publishableKey: 'sb_publishable_qa_placeholder',
        siteOrigin: 'http://127.0.0.1:3300',
      );

      expect(config.configurationProblem, contains('reserved local QA'));
    });
  });

  group('nullable API contract handling', () {
    test('normalizes nullable collections to safe empty values', () {
      expect(jsonRows(null), isEmpty);
      expect(
        jsonRows([
          null,
          {'id': 'one'},
        ]),
        [
          {'id': 'one'},
        ],
      );
      expect(jsonMap(null), isEmpty);
    });

    test('keeps invalid and synthetic registration destinations disabled', () {
      final synthetic = Opportunity.fromJson({
        'id': 'fictional',
        'title': 'Synthetic event',
        'registration_url': 'https://example.invalid/register',
        'registration_state': 'open',
        'reasons': null,
        'eligibility_instructions': null,
      });
      final unsafe = Opportunity.fromJson({
        'id': 'unsafe',
        'title': 'Unsafe event',
        'registration_url': 'javascript:alert(1)',
        'registration_state': 'open',
      });

      expect(synthetic.registrationOpen, isFalse);
      expect(synthetic.reasons, isEmpty);
      expect(synthetic.eligibility, isEmpty);
      expect(unsafe.registrationOpen, isFalse);
    });

    test('rejects credential-bearing and obfuscated synthetic HTTPS hosts', () {
      expect(
        safeExternalHttpsUri('https://student:secret@events.example/register'),
        isNull,
      );
      expect(
        safeExternalHttpsUri('https://events.example.invalid./register'),
        isNull,
      );
      expect(safeExternalHttpsUri('https://example.invalid/register'), isNull);
      expect(safeExternalHttpsUri('http://events.example/register'), isNull);
      expect(
        safeExternalHttpsUri('https://events.example/register')?.host,
        'events.example',
      );
    });
  });

  group('protected session persistence', () {
    test('returns the serialized session required by Supabase recovery', () {
      final serialized = jsonEncode({
        'access_token': 'synthetic-access-token',
        'refresh_token': 'synthetic-refresh-token',
      });

      expect(recoverableSessionString(serialized), serialized);
    });

    test('rejects raw JWTs and incomplete session records', () {
      expect(
        recoverableSessionString('eyJhbGciOiJFUzI1NiJ9.synthetic.jwt'),
        isNull,
      );
      expect(
        recoverableSessionString(jsonEncode({'access_token': 'synthetic'})),
        isNull,
      );
    });
  });

  group('protected student access projection', () {
    AccessState state({
      String role = 'student',
      bool restricted = false,
      bool verified = true,
      bool profileComplete = true,
    }) => AccessState(
      role: role,
      restricted: restricted,
      hasAcademicProfile: true,
      verified: verified,
      profileComplete: profileComplete,
      completion: const {},
      verification: const {},
    );

    test('allows a current verified student with a complete profile', () {
      expect(state().canDiscover, isTrue);
    });

    test('blocks pending, revoked, expired and restricted account states', () {
      expect(state(verified: false).canDiscover, isFalse);
      expect(state(restricted: true).canDiscover, isFalse);
    });

    test('does not grant student discovery to organiser or admin roles', () {
      expect(state(role: 'organiser').canDiscover, isFalse);
      expect(state(role: 'administrator').canDiscover, isFalse);
      expect(state(role: 'moderator').canDiscover, isFalse);
    });

    test('keeps incomplete profiles outside protected discovery', () {
      expect(state(profileComplete: false).canDiscover, isFalse);
    });
  });
}
