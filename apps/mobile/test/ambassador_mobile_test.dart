import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:zevunio_mobile/features/ambassadors/ambassador_models.dart';

void main() {
  group('Campus Ambassador attribution links', () {
    const code = '0123456789abcdef0123456789abcdef0123';

    test('accepts only the opaque 36-character lowercase tracking code', () {
      expect(isCampusAmbassadorTrackingCode(code), isTrue);
      expect(isCampusAmbassadorTrackingCode(code.toUpperCase()), isFalse);
      expect(isCampusAmbassadorTrackingCode('ZEV-0123456789ABCDEF'), isFalse);
      expect(isCampusAmbassadorTrackingCode('${code}a'), isFalse);
    });

    test(
      'builds safe HTTPS and development links without private identifiers',
      () {
        expect(
          campusAmbassadorTrackingUri(
            'https://zevunio.example',
            code,
          ).toString(),
          'https://zevunio.example/g/$code',
        );
        expect(
          zevunioDevelopmentTrackingUri(code).toString(),
          'zevunio-dev://invite/g/$code',
        );
        expect(
          campusAmbassadorTrackingUri(
            'https://user:secret@zevunio.example',
            code,
          ),
          isNull,
        );
        expect(
          campusAmbassadorTrackingUri('https://example.invalid', code),
          isNull,
        );
        expect(
          campusAmbassadorTrackingUri('javascript:alert(1)', code),
          isNull,
        );
        expect(
          campusAmbassadorTrackingUri('https://zevunio.example/path', code),
          isNull,
        );
      },
    );

    test('validates personal referral-code format separately', () {
      expect(isZevunioReferralCode('ZEV-0123456789ABCDEF'), isTrue);
      expect(isZevunioReferralCode('ZEV-0123456789ABCDEG'), isFalse);
      expect(isZevunioReferralCode(code), isFalse);
    });

    test('public invite resolution permits an unchanged anonymous session', () {
      expect(ambassadorRequestAccountUnchanged(null, null), isTrue);
      expect(ambassadorRequestAccountUnchanged(null, 'student-a'), isFalse);
      expect(
        ambassadorRequestAccountUnchanged('student-a', 'student-b'),
        isFalse,
      );
      expect(
        ambassadorRequestAccountUnchanged('student-a', 'student-a'),
        isTrue,
      );
    });

    test(
      'invite destinations remain same-app routes from a strict allowlist',
      () {
        expect(campusAmbassadorAppDestination('/signup/student'), '/signup');
        expect(campusAmbassadorAppDestination('/explore'), '/explore');
        expect(
          campusAmbassadorAppDestination(
            '/opportunities/123e4567-e89b-42d3-a456-426614174000',
          ),
          '/opportunities/123e4567-e89b-42d3-a456-426614174000',
        );
        expect(campusAmbassadorAppDestination('//attacker.example'), '/signup');
        expect(
          campusAmbassadorAppDestination('https://attacker.example'),
          '/signup',
        );
        expect(campusAmbassadorAppDestination('/admin'), '/signup');
      },
    );
  });

  group('privacy-safe workspace presentation', () {
    test('certificate response content is bounded and typed as PDF', () {
      expect(
        isBoundedCertificatePdfResponse(
          statusCode: 200,
          contentType: 'application/pdf',
          contentLength: 4096,
        ),
        isTrue,
      );
      expect(
        isBoundedCertificatePdfResponse(
          statusCode: 200,
          contentType: 'application/pdf; charset=binary',
          contentLength: 5 * 1024 * 1024 + 1,
        ),
        isFalse,
      );
      expect(
        isBoundedCertificatePdfResponse(
          statusCode: 302,
          contentType: 'application/pdf',
          contentLength: 4096,
        ),
        isFalse,
      );
    });

    test('does not convert suppressed aggregate values to zero', () {
      expect(ambassadorMetricLabel(null), '—');
      expect(ambassadorMetricLabel(0), '0');
      expect(ambassadorMetricLabel(25.9), '25');
    });

    test('rejects stale responses from a different signed-in account', () {
      expect(
        ambassadorResponseMatchesAccount('student-a', 'student-a'),
        isTrue,
      );
      expect(
        ambassadorResponseMatchesAccount('student-a', 'student-b'),
        isFalse,
      );
      expect(ambassadorResponseMatchesAccount('student-a', null), isFalse);
      expect(ambassadorResponseMatchesAccount('', ''), isFalse);
    });

    test(
      'keeps proposal and certificate appeal categories within RPC contracts',
      () {
        expect(
          isValidCampusAmbassadorPartnershipCategory('opportunity_workshop'),
          isTrue,
        );
        expect(isValidCampusAmbassadorPartnershipCategory('other'), isFalse);
        expect(
          isValidCampusAmbassadorCertificateAppealCategory('incorrect_name'),
          isTrue,
        );
        expect(
          isValidCampusAmbassadorCertificateAppealCategory('appeal'),
          isFalse,
        );
      },
    );
  });

  testWidgets('renders a local QR code with an accessible text label', (
    tester,
  ) async {
    const label = 'QR code for a Zevunio campus ambassador tracking link';
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: Center(
            child: QrImageView(
              data:
                  'https://zevunio.example/g/0123456789abcdef0123456789abcdef0123',
              size: 220,
              semanticsLabel: label,
            ),
          ),
        ),
      ),
    );
    expect(find.byType(QrImageView), findsOneWidget);
    expect(find.bySemanticsLabel(label), findsOneWidget);
  });
}
