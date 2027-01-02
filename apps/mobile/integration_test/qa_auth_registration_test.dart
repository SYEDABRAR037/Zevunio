import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zevunio_mobile/main.dart' as app;

import 'qa_credentials.dart';
import 'qa_test_support.dart';

Future<bool> _mailpitReceived(String email) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
  try {
    final uri = Uri(
      scheme: 'http',
      host: '10.0.2.2',
      port: qaMailpitPort,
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

Future<Uri?> _mailpitAuthLink(String email, String expectedType) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
  try {
    for (var attempt = 0; attempt < 24; attempt++) {
      final searchUri = Uri(
        scheme: 'http',
        host: '10.0.2.2',
        port: qaMailpitPort,
        path: '/api/v1/search',
        queryParameters: {'query': email, 'kind': 'to'},
      );
      final searchRequest = await client.getUrl(searchUri);
      final searchResponse = await searchRequest.close();
      if (searchResponse.statusCode == HttpStatus.ok) {
        final payload = jsonDecode(
          await searchResponse.transform(utf8.decoder).join(),
        );
        final messages = payload is Map<String, dynamic>
            ? payload['messages']
            : null;
        if (messages is List) {
          final ordered = messages.whereType<Map<String, dynamic>>().toList()
            ..sort((first, second) {
              final firstDate = DateTime.tryParse(
                first['Created'] as String? ?? '',
              );
              final secondDate = DateTime.tryParse(
                second['Created'] as String? ?? '',
              );
              return (secondDate ?? DateTime(1970)).compareTo(
                firstDate ?? DateTime(1970),
              );
            });
          for (final message in ordered) {
            final recipients = message['To'];
            final isRecipient =
                recipients is List &&
                recipients.any(
                  (recipient) =>
                      recipient is Map<String, dynamic> &&
                      recipient['Address'] == email,
                );
            final messageId = message['ID'];
            if (!isRecipient || messageId is! String) continue;

            final detailUri = Uri(
              scheme: 'http',
              host: '10.0.2.2',
              port: qaMailpitPort,
              path: '/api/v1/message/$messageId',
            );
            final detailRequest = await client.getUrl(detailUri);
            final detailResponse = await detailRequest.close();
            if (detailResponse.statusCode != HttpStatus.ok) continue;
            final detail = jsonDecode(
              await detailResponse.transform(utf8.decoder).join(),
            );
            if (detail is! Map<String, dynamic>) continue;
            final content = '${detail['Text'] ?? ''} ${detail['HTML'] ?? ''}';
            final matches = RegExp(
              r'https?://[^\s<>"\x27]+',
            ).allMatches(content);
            for (final match in matches) {
              final raw = match.group(0);
              if (raw == null) continue;
              final candidate = Uri.tryParse(
                raw.replaceAll('&amp;', '&').replaceAll('&#38;', '&'),
              );
              if (candidate == null ||
                  candidate.scheme != 'http' ||
                  candidate.host != '127.0.0.1' ||
                  candidate.port != qaApiPort ||
                  candidate.path != '/auth/v1/verify' ||
                  candidate.queryParameters['type'] != expectedType ||
                  candidate.queryParameters['token'].isNullOrEmpty ||
                  candidate.queryParameters['redirect_to'] !=
                      'zevunio-dev://auth/callback') {
                continue;
              }
              return candidate.replace(host: '10.0.2.2');
            }
          }
        }
      }
      await Future<void>.delayed(const Duration(milliseconds: 500));
    }
    return null;
  } finally {
    client.close(force: true);
  }
}

/// Consumes the local Supabase one-time email link without opening a browser.
/// Supabase returns a redirect to the registered native callback scheme. The
/// callback is then opened through Android's URI dispatcher so the real app
/// deep-link handler and stored PKCE verifier are exercised.
Future<Uri?> _resolveNativeCallback(Uri verifyLink) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 10);
  try {
    final request = await client.getUrl(verifyLink);
    request.followRedirects = false;
    request.maxRedirects = 0;
    final response = await request.close();
    final location = response.headers.value(HttpHeaders.locationHeader);
    await response.drain<void>();
    if (response.statusCode < 300 || response.statusCode >= 400) return null;
    final callback = location == null ? null : Uri.tryParse(location);
    if (callback == null ||
        callback.scheme != 'zevunio-dev' ||
        callback.host != 'auth' ||
        callback.path != '/callback') {
      return null;
    }
    return callback;
  } finally {
    client.close(force: true);
  }
}

extension on String? {
  bool get isNullOrEmpty => this == null || this!.isEmpty;
}

// Await the observable outcome of an actual Auth request, rather than
// treating an idle rendering pipeline as evidence that network I/O finished.
Future<void> _waitForAuthState(
  WidgetTester tester,
  bool Function() ready, {
  required String reason,
  Duration timeout = const Duration(seconds: 60),
}) async {
  final deadline = DateTime.now().add(timeout);
  do {
    await tester.pump(const Duration(milliseconds: 100));
    if (ready()) return;
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 200)),
    );
  } while (DateTime.now().isBefore(deadline));
  fail(reason);
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'Android registration, native confirmation and password recovery callbacks',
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
      await tapVisibleQa(
        tester,
        find.widgetWithText(FilledButton, 'Create account'),
      );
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
      await tapVisibleQa(
        tester,
        find.widgetWithText(FilledButton, 'Create account'),
      );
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
      await tapVisibleQa(
        tester,
        find.widgetWithText(FilledButton, 'Create account'),
      );
      await settleQaUi(tester, 90);

      if (find.text('Check your email.').evaluate().isEmpty) {
        final visibleLabels = tester
            .widgetList<Text>(find.byType(Text))
            .map((widget) => widget.data?.trim() ?? '')
            .where((label) => label.isNotEmpty && !label.contains('@'))
            .take(30)
            .toList();
        debugPrint(
          'Fresh signup diagnostic: session=${Supabase.instance.client.auth.currentSession != null}, '
          'textFields=${find.byType(TextFormField).evaluate().length}, '
          'labels=${visibleLabels.join(' | ')}',
        );
      }

      expect(find.text('Check your email.'), findsOneWidget);
      expect(find.text(email), findsOneWidget);
      expect(find.text('Correct email address'), findsOneWidget);
      expect(find.text('Back to sign in'), findsOneWidget);
      expect(
        find.textContaining('port $qaMailpitPort (isolated QA)'),
        findsOneWidget,
      );
      expect(await _mailpitReceived(email), isTrue);
      final deliveredConfirmation = await _mailpitAuthLink(email, 'signup');
      expect(deliveredConfirmation, isNotNull);
      expect(
        deliveredConfirmation?.queryParameters['redirect_to'],
        'zevunio-dev://auth/callback',
      );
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
      final confirmationLink = await _mailpitAuthLink(email, 'signup');
      expect(confirmationLink, isNotNull);
      final confirmationCallback = await _resolveNativeCallback(
        confirmationLink!,
      );
      expect(confirmationCallback, isNotNull);
      expect(
        await launchUrl(
          confirmationCallback!,
          mode: LaunchMode.externalApplication,
        ),
        isTrue,
      );
      var onboardingRendered = false;
      for (var attempt = 0; attempt < 120; attempt++) {
        await tester.pump(const Duration(milliseconds: 250));
        final user = Supabase.instance.client.auth.currentUser;
        onboardingRendered = find
            .text('Build your student profile')
            .evaluate()
            .isNotEmpty;
        final onboardingLoadError = find
            .text('Academic options are unavailable. Try again while online.')
            .evaluate()
            .isNotEmpty;
        if (user?.email == email &&
            user?.emailConfirmedAt != null &&
            (onboardingRendered || onboardingLoadError)) {
          break;
        }
      }
      final confirmedUser = Supabase.instance.client.auth.currentUser;
      expect(confirmedUser?.email, email);
      expect(confirmedUser?.emailConfirmedAt, isNotNull);
      final renderedLabels = tester
          .widgetList<Text>(find.byType(Text))
          .map((widget) => widget.data?.trim() ?? '')
          .where((label) => label.isNotEmpty && !label.contains('@'))
          .take(24)
          .join(' | ');
      debugPrint('Native confirmation rendered labels: $renderedLabels');
      expect(onboardingRendered, isTrue);
      expect(find.text('Build your student profile'), findsOneWidget);
      await captureQaScreen(tester, 'registration-confirmed-onboarding');

      await Supabase.instance.client.auth.signOut();
      await settleQaUi(tester, 15);
      await tester.tap(find.text('Sign in'));
      await settleQaUi(tester, 15);
      await tester.tap(find.text('Forgot password?'));
      await settleQaUi(tester, 15);
      fields = find.byType(TextFormField);
      await tester.enterText(fields.first, email);
      await tapVisibleQa(tester, find.text('Send reset instructions'));
      await settleQaUi(tester, 30);
      expect(
        find.text(
          'If an account uses this address, reset instructions will arrive shortly.',
        ),
        findsOneWidget,
      );
      final recoveryLink = await _mailpitAuthLink(email, 'recovery');
      expect(recoveryLink, isNotNull);
      final recoveryCallback = await _resolveNativeCallback(recoveryLink!);
      expect(recoveryCallback, isNotNull);
      expect(
        await launchUrl(
          recoveryCallback!,
          mode: LaunchMode.externalApplication,
        ),
        isTrue,
      );
      for (var attempt = 0; attempt < 120; attempt++) {
        await tester.pump(const Duration(milliseconds: 250));
        if (find.text('Choose a new password').evaluate().isNotEmpty) break;
      }
      expect(find.text('Choose a new password'), findsOneWidget);
      final updatedPassword = '${qaStudentPassword}2';
      final resetFields = find.byType(TextField);
      await tester.enterText(resetFields.at(0), updatedPassword);
      await tester.enterText(resetFields.at(1), updatedPassword);
      await tapVisibleQa(
        tester,
        find.widgetWithText(FilledButton, 'Update password'),
      );
      final resetError = find.textContaining('This reset link is invalid or expired');
      final updateError = find.textContaining('Password update failed.');
      final loginScreen = find.text('Welcome back');
      await _waitForAuthState(
        tester,
        () =>
            (loginScreen.evaluate().isNotEmpty &&
                Supabase.instance.client.auth.currentSession == null) ||
            resetError.evaluate().isNotEmpty ||
            updateError.evaluate().isNotEmpty,
        reason: 'Password update did not return to signed-out login within 60 seconds.',
      );
      expect(resetError, findsNothing);
      expect(updateError, findsNothing);
      expect(loginScreen, findsOneWidget);
      expect(Supabase.instance.client.auth.currentSession, isNull);
      fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), email);
      await tester.enterText(fields.at(1), updatedPassword);
      await tapVisibleQa(tester, find.widgetWithText(FilledButton, 'Sign in'));
      final newPasswordError = find.textContaining('We couldn’t sign you in.');
      await _waitForAuthState(
        tester,
        () =>
            (Supabase.instance.client.auth.currentUser?.email == email &&
                find.text('Build your student profile').evaluate().isNotEmpty) ||
            newPasswordError.evaluate().isNotEmpty,
        reason: 'Sign-in with the updated password did not reach onboarding.',
      );
      expect(newPasswordError, findsNothing);
      expect(Supabase.instance.client.auth.currentUser?.email, email);
      expect(find.text('Build your student profile'), findsOneWidget);
    },
    timeout: const Timeout(Duration(minutes: 4)),
  );
}
