import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:zevunio_mobile/data/models.dart';
import 'package:zevunio_mobile/data/repository.dart';
import 'package:zevunio_mobile/main.dart' as app;

import 'qa_test_support.dart';

const _coordinatorUrl = String.fromEnvironment('QA_JOURNEY_COORDINATOR_URL');
const _coordinatorToken = String.fromEnvironment(
  'QA_JOURNEY_COORDINATOR_TOKEN',
);
const _journeyEmail = String.fromEnvironment('QA_JOURNEY_EMAIL');
const _journeyPassword = String.fromEnvironment('QA_JOURNEY_PASSWORD');
const _journeyName = String.fromEnvironment('QA_JOURNEY_NAME');

Future<void> _postStage(String name) async {
  int? lastStatus;
  for (var attempt = 0; attempt < 3; attempt++) {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
    try {
      final request = await client.postUrl(
        Uri.parse('$_coordinatorUrl/stages'),
      );
      request.headers.set('x-zevunio-qa-journey', _coordinatorToken);
      request.headers.contentType = ContentType.json;
      request.write(jsonEncode({'name': name}));
      final response = await request.close().timeout(
        const Duration(seconds: 10),
      );
      await response.drain<void>().timeout(const Duration(seconds: 5));
      if (response.statusCode == HttpStatus.noContent) return;
      lastStatus = response.statusCode;
      if (response.statusCode != HttpStatus.requestTimeout &&
          response.statusCode < HttpStatus.internalServerError) {
        fail(
          'journey stage $name was denied by the host-side coordinator (HTTP ${response.statusCode})',
        );
      }
    } on TestFailure {
      rethrow;
    } catch (_) {
      if (attempt == 2) {
        fail('journey stage $name could not reach the host-side coordinator');
      }
    } finally {
      client.close(force: true);
    }
    await Future<void>.delayed(const Duration(milliseconds: 250));
  }
  fail('journey stage $name coordinator timed out (HTTP $lastStatus)');
}

Future<String> _value(String name) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
  try {
    final uri = Uri.parse(
      '$_coordinatorUrl/values',
    ).replace(queryParameters: {'name': name});
    final request = await client.getUrl(uri);
    request.headers.set('x-zevunio-qa-journey', _coordinatorToken);
    final response = await request.close();
    final body = await response.transform(utf8.decoder).join();
    expect(response.statusCode, HttpStatus.ok, reason: 'journey value $name');
    final json = jsonDecode(body);
    expect(json, isA<Map<String, dynamic>>());
    final value = (json as Map<String, dynamic>)['value'];
    expect(value, isA<String>());
    return value as String;
  } finally {
    client.close(force: true);
  }
}

int _integerValue(String value, String name) {
  final parsed = int.tryParse(value);
  expect(parsed, isNotNull, reason: 'journey value $name');
  return parsed!;
}

Future<void> _waitForStage(
  String name, {
  Duration timeout = const Duration(minutes: 5),
}) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
  final deadline = DateTime.now().add(timeout);
  try {
    while (DateTime.now().isBefore(deadline)) {
      final uri = Uri.parse(
        '$_coordinatorUrl/stages',
      ).replace(queryParameters: {'name': name});
      final request = await client.getUrl(uri);
      request.headers.set('x-zevunio-qa-journey', _coordinatorToken);
      final response = await request.close();
      final body = await response.transform(utf8.decoder).join();
      if (response.statusCode == HttpStatus.ok) {
        final json = jsonDecode(body);
        if (json is Map<String, dynamic> && json['complete'] == true) return;
      }
      await Future<void>.delayed(const Duration(milliseconds: 400));
    }
    fail('Timed out waiting for host-side journey stage: $name');
  } finally {
    client.close(force: true);
  }
}

Future<Uri?> _mailpitAuthLink(String email, String expectedType) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 5);
  try {
    for (var attempt = 0; attempt < 30; attempt++) {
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
            final messageId = message['ID'];
            if (messageId is! String ||
                recipients is! List ||
                !recipients.whereType<Map<String, dynamic>>().any(
                  (recipient) => recipient['Address'] == email,
                )) {
              continue;
            }
            final detailRequest = await client.getUrl(
              Uri(
                scheme: 'http',
                host: '10.0.2.2',
                port: qaMailpitPort,
                path: '/api/v1/message/$messageId',
              ),
            );
            final detailResponse = await detailRequest.close();
            if (detailResponse.statusCode != HttpStatus.ok) continue;
            final detail = jsonDecode(
              await detailResponse.transform(utf8.decoder).join(),
            );
            if (detail is! Map<String, dynamic>) continue;
            final content = '${detail['Text'] ?? ''} ${detail['HTML'] ?? ''}';
            for (final match in RegExp(
              r'https?://[^\s<>"\x27]+',
            ).allMatches(content)) {
              final candidate = Uri.tryParse(
                match
                    .group(0)!
                    .replaceAll('&amp;', '&')
                    .replaceAll('&#38;', '&'),
              );
              if (candidate != null &&
                  candidate.scheme == 'http' &&
                  candidate.host == '127.0.0.1' &&
                  candidate.port == qaApiPort &&
                  candidate.path == '/auth/v1/verify' &&
                  candidate.queryParameters['type'] == expectedType &&
                  (candidate.queryParameters['token']?.isNotEmpty ?? false) &&
                  candidate.queryParameters['redirect_to'] ==
                      'zevunio-dev://auth/callback') {
                return candidate.replace(host: '10.0.2.2');
              }
            }
          }
        }
      }
      await Future<void>.delayed(const Duration(milliseconds: 400));
    }
    return null;
  } finally {
    client.close(force: true);
  }
}

Future<Uri> _resolveCallback(Uri verifyLink) async {
  final client = HttpClient()..connectionTimeout = const Duration(seconds: 10);
  try {
    final request = await client.getUrl(verifyLink);
    request.followRedirects = false;
    request.maxRedirects = 0;
    final response = await request.close();
    final location = response.headers.value(HttpHeaders.locationHeader);
    await response.drain<void>();
    expect(response.statusCode, inInclusiveRange(300, 399));
    final callback = location == null ? null : Uri.tryParse(location);
    expect(callback?.scheme, 'zevunio-dev');
    expect(callback?.host, 'auth');
    expect(callback?.path, '/callback');
    return callback!;
  } finally {
    client.close(force: true);
  }
}

// Profile completion and referrals use lazy ListViews with long chip lists.
// Select the outer vertical scrollable, not a nested editable-text scrollable.
Finder _pageListScrollable() => find
    .descendant(
      of: find.byType(ListView).first,
      matching: find.byWidgetPredicate(
        (widget) => widget is Scrollable &&
            widget.axisDirection == AxisDirection.down,
      ),
    )
    .first;

Future<void> _revealListItem(
  WidgetTester tester,
  Finder target, {
  double delta = 300,
}) async {
  await dismissQaKeyboard(tester);
  final scrollable = _pageListScrollable();
  expect(scrollable, findsOneWidget);
  if (target.evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      target,
      delta,
      scrollable: scrollable,
      maxScrolls: 80,
    );
  }
  expect(target, findsOneWidget);
  await tester.ensureVisible(target);
  await tester.pump();
}

Future<void> _enterField(
  WidgetTester tester,
  String label,
  String value,
) async {
  final field = find.byWidgetPredicate(
    (widget) => widget is TextField && widget.decoration?.labelText == label,
  );
  await _revealListItem(tester, field);
  expect(field, findsOneWidget, reason: 'profile field $label');
  // The owning profile screen keeps these controllers alive even when
  // the Android IME resizes the viewport and ListView unmounts a field.
  // Capture the controller before the actual text-input interaction.
  final controller = tester.widget<TextField>(field).controller;
  if (controller == null) {
    fail('Missing profile field controller: $label');
  }
  await tester.enterText(field, value);
  expect(controller.text, value, reason: 'entered profile field: $label');
  await dismissQaKeyboard(tester);
  expect(controller.text, value, reason: 'retained profile field: $label');
}

Future<void> _waitForQaFinder(
  WidgetTester tester,
  Finder finder, {
  Duration timeout = const Duration(seconds: 90),
  String reason = 'Expected UI state did not appear',
}) async {
  final deadline = DateTime.now().add(timeout);
  while (DateTime.now().isBefore(deadline)) {
    await tester.pump(const Duration(milliseconds: 100));
    if (finder.evaluate().isNotEmpty) return;
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 250)),
    );
  }
  fail(reason);
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'fresh referred student completes native verification and profile with web review and revocation',
    (tester) async {
      expect(_coordinatorUrl, isNotEmpty);
      expect(_coordinatorToken, isNotEmpty);
      expect(_journeyEmail, endsWith('@example.invalid'));
      expect(_journeyPassword.length, greaterThanOrEqualTo(16));
      expect(_journeyName, startsWith('Synthetic Student Journey '));

      // The host obtains this value through the eligible synthetic referrer's
      // actual website session. Admin credentials are deliberately absent from
      // this mobile test and every Dart define.
      final referralCode = await _value('referral_code');
      expect(referralCode, matches(RegExp(r'^ZEV-[A-F0-9]{16}$')));
      await app.main();
      await settleQaUi(tester, 90);
      final welcome = find.text('Your campus is just the beginning.');
      expect(welcome, findsOneWidget);
      GoRouter.of(tester.element(welcome)).go('/signup?ref=$referralCode');
      await settleQaUi(tester, 20);
      expect(find.text('Create your account'), findsOneWidget);
      var authFields = find.byType(TextFormField);
      await tester.enterText(authFields.at(0), _journeyName);
      await tester.enterText(authFields.at(1), _journeyEmail);
      await tester.enterText(authFields.at(2), _journeyPassword);
      await tester.enterText(authFields.at(3), _journeyPassword);
      await tester.tap(find.widgetWithText(FilledButton, 'Create account'));
      final confirmationScreen = find.text('Check your email.');
      final signupError = find.text(
        'We couldn’t start your sign-up request right now. Please try again shortly.',
      );
      final connectionError = find.text(
        'We couldn’t complete that request. Check your connection and try again.',
      );
      final signupDeadline = DateTime.now().add(const Duration(seconds: 90));
      while (DateTime.now().isBefore(signupDeadline) &&
          confirmationScreen.evaluate().isEmpty &&
          signupError.evaluate().isEmpty &&
          connectionError.evaluate().isEmpty) {
        await tester.pump(const Duration(milliseconds: 100));
        await tester.runAsync(
          () => Future<void>.delayed(const Duration(milliseconds: 250)),
        );
      }
      expect(
        confirmationScreen,
        findsOneWidget,
        reason: signupError.evaluate().isNotEmpty
            ? 'signup request returned an error'
            : connectionError.evaluate().isNotEmpty
            ? 'signup request could not reach the isolated auth API'
            : 'signup confirmation screen did not appear within the bounded wait',
      );
      expect(find.text('Check your email.'), findsOneWidget);
      expect(find.text(_journeyEmail), findsOneWidget);
      await captureQaScreen(tester, 'journey-registration-confirmation');
      await _postStage('student_registered');
      await _waitForStage('registration_attributed');

      final confirmation = await _mailpitAuthLink(_journeyEmail, 'signup');
      expect(
        confirmation,
        isNotNull,
        reason: 'local Mailpit confirmation receipt',
      );
      expect(
        await launchUrl(
          await _resolveCallback(confirmation!),
          mode: LaunchMode.externalApplication,
        ),
        isTrue,
        reason: 'Android native authentication callback',
      );
      var confirmed = false;
      for (var attempt = 0; attempt < 120; attempt++) {
        await tester.pump(const Duration(milliseconds: 250));
        final user = Supabase.instance.client.auth.currentUser;
        confirmed =
            user?.email == _journeyEmail && user?.emailConfirmedAt != null;
        if (confirmed &&
            find.text('Build your student profile').evaluate().isNotEmpty) {
          break;
        }
      }
      expect(confirmed, isTrue);
      expect(find.text('Build your student profile'), findsOneWidget);
      await _postStage('email_confirmed');
      await _waitForStage('email_confirmation_observed');

      final institutionSearch = find.byWidgetPredicate(
        (widget) =>
            widget is TextField &&
            widget.decoration?.labelText == 'College or institution *',
      );
      // This fixture exists in both local and public-data-only hosted QA.
      final authenticatedInstitutionRows = await Supabase.instance.client.rpc(
        'search_colleges',
        params: {
          'p_query': 'Example Fictional Institute',
          'p_limit': 12,
          'p_offset': 0,
        },
      );
      final authenticatedFixtureMatches = (authenticatedInstitutionRows as List)
          .whereType<Map>()
          .where(
            (row) =>
                row['name'] == 'Example Fictional Institute' &&
                row['id'] == '20000000-0000-4000-8000-000000000001',
          )
          .length;
      expect(
        authenticatedFixtureMatches,
        1,
        reason: 'authenticated reference directory search must include the seeded institution',
      );
      await tester.enterText(institutionSearch, 'Example Fictional Institute');
      await tester.pump(const Duration(milliseconds: 350));
      final institutionOption = find.widgetWithText(
        ListTile,
        'Example Fictional Institute',
      );
      await _waitForQaFinder(
        tester,
        institutionOption,
        timeout: const Duration(seconds: 20),
        reason:
            'The authenticated college search returned $authenticatedFixtureMatches exact synthetic institution row(s), but the native picker did not render the institution result.',
      );
      await captureQaScreen(tester, 'journey-institution-search');
      expect(institutionOption, findsWidgets);
      await tester.ensureVisible(institutionOption.first);
      await tester.tap(institutionOption.first);
      await _postStage('institution_selected');

      final yearField = find.byWidgetPredicate(
        (widget) =>
            widget is DropdownButtonFormField<String> &&
            widget.decoration.labelText == 'Current class or academic year *',
      );
      await tester.ensureVisible(yearField);
      await tester.tap(yearField);
      final firstYearOption = find.text('1st Year');
      await _waitForQaFinder(
        tester,
        firstYearOption,
        timeout: const Duration(seconds: 10),
        reason:
            'the standard academic-year dropdown did not open with 1st Year',
      );
      await captureQaScreen(tester, 'journey-academic-year-options');
      await tester.tap(firstYearOption);
      await _postStage('academic_year_selected');

      final courseField = find.byWidgetPredicate(
        (widget) =>
            widget is TextField &&
            widget.decoration?.labelText == 'Course or degree *',
      );
      await tester.enterText(courseField, 'B.Tech');
      await tester.pump(const Duration(milliseconds: 350));
      final courseOption = find.widgetWithText(ListTile, 'B.Tech');
      await _waitForQaFinder(
        tester,
        courseOption,
        timeout: const Duration(seconds: 30),
        reason: 'the database-managed B.Tech course result was not rendered',
      );
      await tester.ensureVisible(courseOption.first);
      await tester.tap(courseOption.first);
      await _postStage('course_selected');

      final branchField = find.byWidgetPredicate(
        (widget) =>
            widget is TextField &&
            widget.decoration?.labelText == 'Branch or specialisation *',
      );
      await tester.enterText(branchField, 'Computer Engineering');
      await tester.pump(const Duration(milliseconds: 350));
      final branchOption = find.widgetWithText(
        ListTile,
        'Computer Engineering',
      );
      await _waitForQaFinder(
        tester,
        branchOption,
        timeout: const Duration(seconds: 30),
        reason: 'the selected course did not render Computer Engineering',
      );
      await tester.ensureVisible(branchOption.first);
      await tester.tap(branchOption.first);
      await _postStage('branch_selected');
      final interest = find.widgetWithText(FilterChip, 'Software Development');
      await tester.ensureVisible(interest);
      await tester.tap(interest);
      final hackathons = find.widgetWithText(FilterChip, 'Hackathons');
      if (hackathons.evaluate().isNotEmpty) {
        await tester.ensureVisible(hackathons);
        await tester.tap(hackathons);
      }
      await _postStage('interests_selected');
      final adultTerms = find.widgetWithText(
        CheckboxListTile,
        'I confirm that I am 18 or older for this provisional local pilot. *',
      );
      final onboardingScrollable = find.byType(Scrollable).last;
      await tester.scrollUntilVisible(
        adultTerms,
        360,
        scrollable: onboardingScrollable,
      );
      await tester.tap(adultTerms);
      await _postStage('adult_pilot_attested');
      final saveOnboarding = find.text('Save onboarding and continue');
      await tester.scrollUntilVisible(
        saveOnboarding,
        320,
        scrollable: onboardingScrollable,
      );
      await tester.tap(saveOnboarding);
      await _waitForQaFinder(
        tester,
        find.text('Student verification'),
        timeout: const Duration(seconds: 90),
        reason: 'academic onboarding did not advance to student verification',
      );
      await _postStage('onboarding_saved');
      final repository = ZevunioRepository(Supabase.instance.client);
      final currentUserId = Supabase.instance.client.auth.currentUser!.id;
      final claimed = await Supabase.instance.client
          .from('student_profiles')
          .select(
            'college_id,course_id,branch_id,academic_year,verified_college_id,verified_course_id',
          )
          .eq('user_id', currentUserId)
          .single();
      expect(
        claimed['college_id'],
        '20000000-0000-4000-8000-000000000001',
      );
      expect(claimed['course_id'], isNotNull);
      expect(claimed['branch_id'], isNotNull);
      expect(claimed['academic_year'], 1);
      expect(claimed['verified_college_id'], isNull);
      expect(claimed['verified_course_id'], isNull);
      expect((await repository.accessState()).canDiscover, isFalse);
      await expectLater(
        repository.dashboard(),
        throwsA(
          isA<PostgrestException>().having(
            (error) => error.code,
            'SQLSTATE code',
            '42501',
          ),
        ),
      );
      await _postStage('unverified_discovery_denied');

      // The host copies a synthetic image to the emulator gallery. This tap
      // invokes image_picker's real Android photo picker and the server upload.
      await tester.tap(find.text('Choose synthetic test image'));
      await _postStage('verification_picker_open');
      await _waitForStage('verification_photo_selected');
      await _waitForQaFinder(
        tester,
        find.text('Choose a different image'),
        timeout: const Duration(seconds: 20),
        reason:
            'the selected synthetic verification image preview did not appear',
      );
      // The Android plugin can rewrite the filename during resizing.
      // Validate the actual picked document preview instead. The host also
      // verifies that its isolated media category contains exactly one file.
      final documentPreview = find.byWidgetPredicate(
        (widget) => widget is Image && widget.image is FileImage,
      );
      await _waitForQaFinder(
        tester,
        documentPreview,
        timeout: const Duration(seconds: 20),
        reason: 'the synthetic document preview must render',
      );
      expect(documentPreview, findsOneWidget);
      final file = (tester.widget<Image>(documentPreview).image as FileImage)
          .file;
      final codec = await ui.instantiateImageCodec(await file.readAsBytes());
      final frame = await codec.getNextFrame();
      try {
        expect(frame.image.width, 640);
        expect(frame.image.height, 420);
        final pixels = await frame.image.toByteData(
          format: ui.ImageByteFormat.rawRgba,
        );
        expect(pixels, isNotNull);
        final rgba = pixels!;
        // Sample flat regions well away from anti-aliased edges. This
        // distinguishes the document fixture from the profile fixture even
        // if the platform recompresses it.
        for (final sample in const [
          (10, 210, 245, 250, 248),
          (320, 80, 255, 255, 255),
          (90, 100, 33, 184, 137),
        ]) {
          final offset = (sample.$2 * 640 + sample.$1) * 4;
          expect(rgba.getUint8(offset), closeTo(sample.$3, 12));
          expect(rgba.getUint8(offset + 1), closeTo(sample.$4, 12));
          expect(rgba.getUint8(offset + 2), closeTo(sample.$5, 12));
        }
      } finally {
        frame.image.dispose();
        codec.dispose();
      }
      await tapVisibleQa(tester, find.text('Submit for review'));
      await _waitForQaFinder(
        tester,
        find.text('Check verification status'),
        timeout: const Duration(seconds: 90),
        reason:
            'verification upload did not return to the pending-review state',
      );
      final verification = await Supabase.instance.client
          .from('student_verifications')
          .select('status,submitted_at')
          .eq('user_id', currentUserId)
          .single();
      expect(verification['status'], 'pending_review');
      expect(verification['submitted_at'], isA<String>());
      expect((await repository.accessState()).canDiscover, isFalse);
      await captureQaScreen(tester, 'journey-verification-pending');
      await _postStage('verification_submitted');

      await _waitForStage('review_approved');
      final refreshStatus = find.text('Check verification status');
      expect(refreshStatus, findsOneWidget);
      await tester.tap(refreshStatus);
      await _waitForQaFinder(
        tester,
        find.text('Complete your profile'),
        timeout: const Duration(seconds: 60),
        reason: 'approved verification did not expose profile completion',
      );
      final approvedAccess = await repository.accessState();
      expect(approvedAccess.verified, isTrue);
      expect(approvedAccess.profileComplete, isFalse);
      expect(approvedAccess.canDiscover, isFalse);
      final approvedAcademic = await Supabase.instance.client
          .from('student_profiles')
          .select(
            'verified_college_id,verified_course_id,verified_branch_id,verified_academic_year',
          )
          .eq('user_id', currentUserId)
          .single();
      expect(
        approvedAcademic['verified_college_id'],
        '20000000-0000-4000-8000-000000000001',
      );
      expect(approvedAcademic['verified_course_id'], isNotNull);
      expect(approvedAcademic['verified_branch_id'], isNotNull);
      expect(approvedAcademic['verified_academic_year'], 1);
      await captureQaScreen(tester, 'journey-approved-incomplete-profile');
      await tester.tap(find.text('Complete your profile'));
      await _waitForQaFinder(
        tester,
        find.text('Biography *'),
        timeout: const Duration(seconds: 60),
        reason: 'approved student did not reach mandatory profile completion',
      );
      await captureQaScreen(tester, 'journey-profile-completion');

      // First verify that the mandatory server-backed gate rejects an empty
      // submission. No profile field is made optional by this journey.
      final saveProfile = find.widgetWithText(
        FilledButton,
        'Save and continue',
      );
      await _revealListItem(tester, saveProfile);
      await tapVisibleQa(tester, saveProfile);
      await tester.pump();
      final requiredError = find.textContaining('Complete every required field');
      await _revealListItem(tester, requiredError, delta: -180);
      expect(requiredError, findsOneWidget);
      expect((await repository.accessState()).profileComplete, isFalse);
      expect((await repository.accessState()).canDiscover, isFalse);

      // Scroll back to the specific avatar control, never an arbitrary InkWell.
      final photoButton = find.ancestor(
        of: find.byType(CircleAvatar),
        matching: find.byType(InkWell),
      );
      await _revealListItem(tester, photoButton, delta: -300);
      await tapVisibleQa(tester, photoButton);
      await _postStage('profile_picker_open');
      await _waitForStage('profile_photo_selected');
      final selectedAvatar = find.byWidgetPredicate(
        (widget) => widget is CircleAvatar && widget.backgroundImage is FileImage,
      );
      await _waitForQaFinder(
        tester,
        selectedAvatar,
        timeout: const Duration(seconds: 30),
        reason: 'the native profile photo picker did not return an image',
      );
      expect(selectedAvatar, findsOneWidget);
      await _enterField(
        tester,
        'Biography *',
        'I enjoy building useful student projects and finding research opportunities.',
      );
      await _enterField(
        tester,
        'Custom skill (optional)',
        'Synthetic integration testing',
      );
      await _enterField(
        tester,
        'Custom interests (optional)',
        'Student opportunity discovery',
      );
      await _enterField(
        tester,
        'LinkedIn profile URL *',
        'https://linkedin.com/in/zevunio-journey-student',
      );
      await _enterField(
        tester,
        'Instagram profile URL *',
        'https://instagram.com/zevunio.journey.student',
      );
      await _enterField(
        tester,
        'GitHub profile URL *',
        'https://github.com/zevunio-journey-student',
      );
      await _enterField(
        tester,
        'Portfolio (optional)',
        'https://portfolio.example.invalid/zevunio-journey',
      );
      await _enterField(
        tester,
        'Achievements (optional)',
        'Completed a synthetic onboarding journey',
      );
      await _revealListItem(tester, saveProfile);
      await tapVisibleQa(tester, saveProfile);
      await _waitForQaFinder(
        tester,
        find.text('Opportunity Radar'),
        timeout: const Duration(seconds: 90),
        reason: 'completed mandatory profile did not unlock the dashboard',
      );
      expect(find.textContaining('Opportunity Radar'), findsWidgets);
      final completedAccess = await repository.accessState();
      expect(completedAccess.verified, isTrue);
      expect(completedAccess.profileComplete, isTrue);
      expect(completedAccess.canDiscover, isTrue);
      expect(await repository.dashboard(), isNotEmpty);
      final profile = await repository.profileEditorData();
      expect(
        jsonMap(profile['details'])['bio'],
        'I enjoy building useful student projects and finding research opportunities.',
      );
      expect(jsonMap(profile['details'])['photo_available'], isTrue);
      final savedSocial = jsonMap(profile['social']);
      expect(
        savedSocial['linkedin_url'],
        'https://linkedin.com/in/zevunio-journey-student',
      );
      expect(
        savedSocial['instagram_url'],
        // The database canonicalizes Instagram profile URLs with a slash.
        'https://instagram.com/zevunio.journey.student/',
      );
      expect(
        savedSocial['github_url'],
        'https://github.com/zevunio-journey-student',
      );
      expect(
        savedSocial['portfolio_url'],
        'https://portfolio.example.invalid/zevunio-journey',
      );
      expect(
        savedSocial['achievements'],
        contains('Completed a synthetic onboarding journey'),
      );
      expect(
        jsonRows(profile['skills']).any(
          (row) => row['custom_skill_name'] == 'Synthetic integration testing',
        ),
        isTrue,
      );
      expect(
        jsonRows(profile['custom_interests']).any(
          (row) => row['name'] == 'Student opportunity discovery',
        ),
        isTrue,
      );
      await captureQaScreen(tester, 'journey-mobile-dashboard');
      await _postStage('profile_completed');

      // The website confirms and edits the same persisted profile. Read the
      // updated value again through the student-scoped native repository.
      await _waitForStage('web_profile_updated');
      final synchronizedProfile = await repository.profileEditorData();
      expect(
        jsonMap(synchronizedProfile['details'])['bio'],
        'Updated on the synthetic Zevunio website during the mobile journey.',
      );
      expect((await repository.accessState()).canDiscover, isTrue);
      await _postStage('mobile_confirmed_web_profile');

      // The referred student has completed the qualifying journey. Sign in
      // as the separate synthetic referrer so Android reads the same trusted
      // referral and ledger state that the web session has just observed.
      await _waitForStage('referral_qualified');
      final referrerEmail = await _value('referrer_email');
      final referrerPassword = await _value('referrer_password');
      final expectedReferrerPoints = _integerValue(
        await _value('expected_referrer_points'),
        'expected_referrer_points',
      );
      final expectedSuccessfulReferrals = _integerValue(
        await _value('expected_successful_referrals'),
        'expected_successful_referrals',
      );
      final expectedReversedReferrals = _integerValue(
        await _value('expected_reversed_referrals'),
        'expected_reversed_referrals',
      );
      await Supabase.instance.client.auth.signOut();
      await _waitForQaFinder(
        tester,
        find.text('Your campus is just the beginning.'),
        timeout: const Duration(seconds: 20),
        reason: 'sign-out did not return to the public welcome screen',
      );
      await tester.tap(find.text('Sign in').first);
      await settleQaUi(tester, 15);
      final signInFields = find.byType(TextFormField);
      await tester.enterText(signInFields.at(0), referrerEmail);
      await tester.enterText(signInFields.at(1), referrerPassword);
      await tapVisibleQa(tester, find.widgetWithText(FilledButton, 'Sign in'));
      await _waitForQaFinder(
        tester,
        find.text('Opportunity Radar'),
        timeout: const Duration(seconds: 90),
        reason: 'the synthetic referrer could not reach the student dashboard',
      );
      expect(Supabase.instance.client.auth.currentUser?.email, referrerEmail);
      final homeTitle = find.text('Opportunity Radar');
      expect(homeTitle, findsOneWidget);
      GoRouter.of(tester.element(homeTitle)).go('/referrals');
      await settleQaUi(tester, 60);
      expect(find.text('Refer & Earn'), findsOneWidget);
      final referrerRepository = ZevunioRepository(Supabase.instance.client);
      final referralSummary = await referrerRepository.referralSummary();
      expect(referralSummary['points_balance'], expectedReferrerPoints);
      expect(referralSummary['successful_count'], expectedSuccessfulReferrals);
      expect(referralSummary['reversed_count'], expectedReversedReferrals);
      final referralRows = await referrerRepository.myReferrals();
      expect(referralRows, isNotEmpty);
      expect(referralRows.first['status'], 'qualified');
      expect(referralRows.first['points_awarded'], 100);
      final pointsHistory = await referrerRepository.pointsHistory();
      expect(
        pointsHistory.any(
          (row) =>
              row['transaction_type'] == 'referral_reward' &&
              row['points_delta'] == 100,
        ),
        isTrue,
      );
      await captureQaScreen(tester, 'journey-referral-qualified');
      final historyButton = find.text('View Z Points history');
      await _revealListItem(tester, historyButton);
      await tapVisibleQa(tester, historyButton);
      await _waitForQaFinder(
        tester,
        find.text('100 points'),
        timeout: const Duration(seconds: 60),
        reason: 'the native points history did not show the referral reward',
      );
      expect(find.text('Z Points history'), findsOneWidget);
      expect(find.text('100 points'), findsWidgets);
      await captureQaScreen(tester, 'journey-z-points-history');

      await Supabase.instance.client.auth.signOut();
      await _waitForQaFinder(
        tester,
        find.text('Your campus is just the beginning.'),
        timeout: const Duration(seconds: 20),
        reason: 'referrer sign-out did not return to the public welcome screen',
      );
      await tester.tap(find.text('Sign in').first);
      await settleQaUi(tester, 15);
      final studentSignInFields = find.byType(TextFormField);
      await tester.enterText(studentSignInFields.at(0), _journeyEmail);
      await tester.enterText(studentSignInFields.at(1), _journeyPassword);
      await tapVisibleQa(tester, find.widgetWithText(FilledButton, 'Sign in'));
      await _waitForQaFinder(
        tester,
        find.text('Opportunity Radar'),
        timeout: const Duration(seconds: 90),
        reason: 'the completed synthetic student could not sign back in',
      );
      expect(Supabase.instance.client.auth.currentUser?.email, _journeyEmail);
      final returnedHome = find.text('Opportunity Radar');
      expect(returnedHome, findsOneWidget);
      final returnedRepository = ZevunioRepository(Supabase.instance.client);
      expect((await returnedRepository.accessState()).canDiscover, isTrue);
      await _postStage('native_referrer_balance_verified');

      await _waitForStage('verification_revoked');
      final revokedAccess = await repository.accessState();
      expect(revokedAccess.verified, isFalse);
      expect(revokedAccess.canDiscover, isFalse);
      // The dashboard RPC fails closed with SQLSTATE 42501 for revoked
      // students. An empty successful response is not its access contract.
      await expectLater(
        repository.dashboard(),
        throwsA(
          isA<PostgrestException>()
              .having((error) => error.code, 'SQLSTATE', '42501')
              .having(
                (error) => error.message,
                'message',
                'verified complete student profile required',
              ),
        ),
      );
      final revokedRow = await Supabase.instance.client
          .from('student_verifications')
          .select('status')
          .eq('user_id', currentUserId)
          .single();
      expect(revokedRow['status'], 'revoked');
      GoRouter.of(
        tester.element(find.textContaining('Opportunity Radar').first),
      ).go('/verification');
      await _waitForQaFinder(
        tester,
        find.text('REVOKED'),
        timeout: const Duration(seconds: 45),
        reason: 'verification revocation did not refresh in the native app',
      );
      await captureQaScreen(tester, 'journey-revoked-access');

      // Ordinary verification revocation is not a fraud finding. The
      // configured referral policy permits reversal only after an authorized
      // confirmed-fraud decision, so verify the existing award remains exactly
      // once and the reversed count does not change.
      await Supabase.instance.client.auth.signOut();
      await _waitForQaFinder(
        tester,
        find.text('Your campus is just the beginning.'),
        timeout: const Duration(seconds: 20),
        reason: 'student sign-out after revocation did not return to welcome',
      );
      await tester.tap(find.text('Sign in').first);
      await settleQaUi(tester, 15);
      final finalSignInFields = find.byType(TextFormField);
      await tester.enterText(finalSignInFields.at(0), referrerEmail);
      await tester.enterText(finalSignInFields.at(1), referrerPassword);
      await tapVisibleQa(tester, find.widgetWithText(FilledButton, 'Sign in'));
      await _waitForQaFinder(
        tester,
        find.text('Opportunity Radar'),
        timeout: const Duration(seconds: 90),
        reason:
            'referrer could not sign in after student verification revocation',
      );
      final finalHome = find.text('Opportunity Radar');
      expect(finalHome, findsOneWidget);
      GoRouter.of(tester.element(finalHome)).go('/referrals');
      await settleQaUi(tester, 60);
      final finalSummary = await ZevunioRepository(
        Supabase.instance.client,
      ).referralSummary();
      expect(finalSummary['points_balance'], expectedReferrerPoints);
      expect(finalSummary['successful_count'], expectedSuccessfulReferrals);
      expect(finalSummary['reversed_count'], expectedReversedReferrals);
      await _postStage('native_referral_policy_verified');
    },
    timeout: const Timeout(Duration(minutes: 18)),
  );
}
