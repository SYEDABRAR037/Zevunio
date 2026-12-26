import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/main.dart' as app;

import 'qa_credentials.dart';
import 'qa_test_support.dart';

Future<bool> _mailpitReceived(String email) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
  try {
    final uri = Uri(
      scheme: 'http',
      host: '10.0.2.2',
      port: 56324,
      path: '/api/v1/search',
      queryParameters: {'query': email, 'kind': 'to'},
    );
    for (var attempt = 0; attempt < 12; attempt++) {
      final request = await client.getUrl(uri);
      final response = await request.close();
      if (response.statusCode == HttpStatus.ok) {
        final payload = jsonDecode(
          await response.transform(utf8.decoder).join(),
        );
        if (payload is Map<String, dynamic> && payload['messages'] is List) {
          final messages = payload['messages'] as List;
          final delivered = messages.any((message) {
            if (message is! Map<String, dynamic> || message['To'] is! List) {
              return false;
            }
            return (message['To'] as List).any(
              (recipient) =>
                  recipient is Map<String, dynamic> &&
                  recipient['Address'] == email,
            );
          });
          if (delivered) return true;
        }
      }
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    return false;
  } finally {
    client.close(force: true);
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'Android registration validation, confirmation and local Mailpit flow',
    (tester) async {
      await app.main();
      await tester.pump();
      if (Supabase.instance.client.auth.currentSession != null) {
        await Supabase.instance.client.auth.signOut();
        await tester.pump();
      }
      for (var attempt = 0; attempt < 90; attempt++) {
        if (find
            .text('Your campus is just the beginning.')
            .evaluate()
            .isNotEmpty) {
          break;
        }
        await tester.pump(const Duration(milliseconds: 100));
      }
      expect(find.text('Your campus is just the beginning.'), findsOneWidget);

      await tester.tap(find.text('Create student account'));
      await settleQaUi(tester, 15);
      expect(find.text('Create your account'), findsOneWidget);
      var fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'A');
      await tester.enterText(fields.at(1), 'not-an-email');
      await tester.enterText(fields.at(2), 'short');
      await tester.enterText(fields.at(3), 'different');
      await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
      await tester.pumpAndSettle();
      expect(
        find.text('Enter your name using at least two characters.'),
        findsOneWidget,
      );
      expect(find.text('Enter a valid email address.'), findsOneWidget);
      expect(
        find.text('Use at least 12 characters with upper, lower and a number.'),
        findsOneWidget,
      );
      expect(find.text('The passwords don’t match.'), findsOneWidget);
      expect(find.text('Check your email.'), findsNothing);

      await tester.enterText(fields.at(0), 'Synthetic Existing Student');
      await tester.enterText(fields.at(1), qaStudentEmail);
      await tester.enterText(fields.at(2), qaStudentPassword);
      await tester.enterText(fields.at(3), qaStudentPassword);
      await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
      await settleQaUi(tester, 90);
      expect(Supabase.instance.client.auth.currentSession, isNull);
      expect(find.textContaining('already registered'), findsNothing);
      expect(find.textContaining('account exists'), findsNothing);
      final duplicateHandledGenerically =
          find.text('Check your email.').evaluate().isNotEmpty ||
          find
              .text(
                'We couldn’t start your sign-up request right now. Please try again shortly.',
              )
              .evaluate()
              .isNotEmpty;
      expect(duplicateHandledGenerically, isTrue);
      if (find.text('Correct email address').evaluate().isNotEmpty) {
        await tester.tap(find.text('Correct email address'));
        await settleQaUi(tester, 15);
        fields = find.byType(TextFormField);
      }

      final email =
          'phase81-${DateTime.now().microsecondsSinceEpoch}@example.invalid';
      await tester.enterText(fields.at(0), 'Synthetic Mobile Applicant');
      await tester.enterText(fields.at(1), email);
      await tester.enterText(fields.at(2), qaStudentPassword);
      await tester.enterText(fields.at(3), qaStudentPassword);
      await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
      await settleQaUi(tester, 90);

      expect(find.text('Check your email.'), findsOneWidget);
      expect(find.text(email), findsOneWidget);
      expect(find.text('Correct email address'), findsOneWidget);
      expect(find.text('Back to sign in'), findsOneWidget);
      expect(find.textContaining('port 56324 (isolated QA)'), findsOneWidget);
      expect(await _mailpitReceived(email), isTrue);
      await captureQaScreen(tester, 'registration-confirmation');

      await tester.tap(
        find.widgetWithText(FilledButton, 'Resend confirmation email'),
      );
      for (var attempt = 0; attempt < 24; attempt++) {
        await tester.pump(const Duration(milliseconds: 250));
        final hasSafeStatus =
            find
                .text(
                  'If a confirmation is available for this address, it will arrive shortly.',
                )
                .evaluate()
                .isNotEmpty ||
            find
                .text(
                  'We couldn’t send that request. Please try again when connected.',
                )
                .evaluate()
                .isNotEmpty;
        if (hasSafeStatus &&
            find.textContaining('Resend in ').evaluate().isNotEmpty) {
          break;
        }
      }
      final resendStatusIsSafe =
          find
              .text(
                'If a confirmation is available for this address, it will arrive shortly.',
              )
              .evaluate()
              .isNotEmpty ||
          find
              .text(
                'We couldn’t send that request. Please try again when connected.',
              )
              .evaluate()
              .isNotEmpty;
      expect(resendStatusIsSafe, isTrue);
      expect(find.textContaining('Resend in '), findsOneWidget);
      expect(
        tester.widget<FilledButton>(find.byType(FilledButton).first).onPressed,
        isNull,
      );
      await tester.tap(find.text('Back to sign in'));
      await settleQaUi(tester, 15);
      await tester.tap(find.text('Forgot password?'));
      await settleQaUi(tester, 15);
      fields = find.byType(TextFormField);
      await tester.enterText(fields.first, qaStudentEmail);
      await tester.tap(find.text('Send reset instructions'));
      await settleQaUi(tester, 30);
      expect(
        find.text(
          'If an account uses this address, reset instructions will arrive shortly.',
        ),
        findsOneWidget,
      );
    },
    timeout: const Timeout(Duration(minutes: 4)),
  );
}
