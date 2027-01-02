import 'dart:io' show Platform;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/main.dart' as app;
import 'package:zevunio_mobile/core/secure_session_storage.dart';
import 'package:zevunio_mobile/data/repository.dart';
import 'package:zevunio_mobile/features/dashboard/dashboard_screen.dart';

import 'qa_credentials.dart';

final _uuidPattern = RegExp(
  r'\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b',
);
late final IntegrationTestWidgetsFlutterBinding _binding;
var _surfaceConverted = false;

Future<void> _settle(WidgetTester tester, Duration timeout) async {
  await tester.pumpAndSettle(
    const Duration(milliseconds: 100),
    EnginePhase.sendSemanticsUpdate,
    timeout,
  );
}

Future<void> _capture(WidgetTester tester, String name) async {
  if (Platform.isAndroid && !_surfaceConverted) {
    await _binding.convertFlutterSurfaceToImage();
    _surfaceConverted = true;
  }
  await tester.pump();
  await _binding.takeScreenshot(name);
}

void main() {
  _binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'native app authenticates a synthetic student and loads the protected radar',
    (tester) async {
      await app.main();
      await _settle(tester, const Duration(seconds: 90));
      if (Supabase.instance.client.auth.currentSession != null) {
        await Supabase.instance.client.auth.signOut();
        await _settle(tester, const Duration(seconds: 15));
      }
      expect(find.text('Your campus is just the beginning.'), findsOneWidget);
      await _capture(tester, 'welcome');

      await tester.tap(find.text('Sign in').first);
      await _settle(tester, const Duration(seconds: 15));
      await _capture(tester, 'login');
      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), qaStudentEmail);
      await tester.enterText(fields.at(1), '${qaStudentPassword}invalid');
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await _settle(tester, const Duration(seconds: 90));
      expect(
        find.text(
          'We couldn’t sign you in. Check your email and password, then try again.',
        ),
        findsOneWidget,
      );
      expect(Supabase.instance.client.auth.currentSession, isNull);
      await tester.enterText(fields.at(1), qaStudentPassword);
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await _settle(tester, const Duration(seconds: 90));

      expect(Supabase.instance.client.auth.currentSession, isNotNull);
      final persistedSession = await SecureSessionStorage().accessToken();
      expect(recoverableSessionString(persistedSession), persistedSession);
      final repository = ZevunioRepository(Supabase.instance.client);
      // Match the seeded fixture used by the hosted REST regression. The
      // permission-review institution CSV is deliberately excluded in CI.
      for (final search in const [
        ('Example Fictional Institute', 'Example Fictional Institute'),
        ('EFI', 'Example Fictional Institute'),
        ('Bengaluru', 'Example Fictional Institute'),
        ('IIT Bombay', 'Indian Institute of Technology Bombay'),
        ('IIT Madras', 'Indian Institute of Technology Madras'),
        ('IIT Hyderabad', 'Indian Institute of Technology Hyderabad'),
        ('Delhi University', 'University of Delhi'),
        ('VIT', 'Vellore Institute of Technology'),
        ('Anna University', 'Anna University'),
        ('Andhra University', 'Andhra University'),
        ('JNTU Hyderabad', 'Jawaharlal Nehru Technological University'),
        ('JNTU Anantapur', 'Jawaharlal Nehru Technological University'),
      ]) {
        final results = await repository.searchColleges(search.$1);
        expect(
          results.any(
            (result) =>
                '${result['name']}'.toLowerCase().contains(
                  search.$2.toLowerCase(),
                ) &&
                (search.$2 != 'Example Fictional Institute' ||
                    result['id'] == '20000000-0000-4000-8000-000000000001'),
          ),
          isTrue,
          reason: 'Native directory search should resolve ${search.$1}.',
        );
      }
      await _capture(tester, 'dashboard-after-institution-search');
      final dashboardRows = await repository.dashboard();
      expect(
        dashboardRows,
        isNotEmpty,
        reason: 'The authenticated dashboard RPC should complete successfully.',
      );
      expect(find.text('Opportunity Radar'), findsOneWidget);
      expect(find.textContaining('Good to see you'), findsOneWidget);
      await _capture(tester, 'opportunity-radar');

      await tester.tap(find.text('Explore').last);
      await _settle(tester, const Duration(seconds: 90));
      expect(find.textContaining('results loaded'), findsOneWidget);
      await _capture(tester, 'explore');
      final syntheticOpportunity = find
          .textContaining('[SYNTHETIC DEMO]')
          .first;
      await tester.tap(syntheticOpportunity);
      await _settle(tester, const Duration(seconds: 60));
      expect(find.text('Opportunity details'), findsOneWidget);
      expect(find.byTooltip('Save opportunity'), findsOneWidget);
      await _capture(tester, 'opportunity-details');
      await tester.scrollUntilVisible(
        find.text('Report this opportunity'),
        350,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Report this opportunity'), findsOneWidget);
      await tester.pageBack();
      await _settle(tester, const Duration(seconds: 30));

      await tester.tap(find.text('Saved').last);
      await _settle(tester, const Duration(seconds: 60));
      final savedRows = await repository.savedIds();
      if (savedRows.isEmpty) {
        expect(find.text('Nothing saved yet'), findsOneWidget);
      } else {
        final savedOpportunity = await repository.opportunity(
          savedRows.first['opportunity_id'] as String,
        );
        expect(savedOpportunity, isNotNull);
        expect(find.text(savedOpportunity!.title), findsOneWidget);
      }
      await _capture(tester, 'saved');

      await tester.tap(find.byTooltip('Notifications'));
      await _settle(tester, const Duration(seconds: 60));
      expect(find.text('Notifications'), findsOneWidget);
      await _capture(tester, 'notifications');
      await tester.pageBack();
      await _settle(tester, const Duration(seconds: 30));

      await tester.tap(find.byTooltip('More options'));
      await _settle(tester, const Duration(seconds: 30));
      expect(find.text('Settings'), findsOneWidget);
      await _capture(tester, 'settings');
      await tester.tap(find.text('Notification preferences'));
      await _settle(tester, const Duration(seconds: 60));
      expect(find.text('Choose what Zevunio shows'), findsOneWidget);
      await _capture(tester, 'notification-preferences');
      await tester.pageBack();
      await _settle(tester, const Duration(seconds: 30));
      await tester.pageBack();
      await _settle(tester, const Duration(seconds: 30));

      await tester.tap(find.byType(NavigationDestination).first);
      await _settle(tester, const Duration(seconds: 30));
      expect(find.text('Opportunity Radar'), findsOneWidget);
      final referralsAction = find.widgetWithText(
        OutlinedButton,
        'Refer & Earn',
      );
      final dashboardScroll = find
          .descendant(
            of: find.byType(DashboardScreen),
            matching: find.byWidgetPredicate(
              (widget) =>
                  widget is Scrollable &&
                  widget.axisDirection == AxisDirection.down,
            ),
          )
          .first;
      await tester.scrollUntilVisible(
        referralsAction,
        350,
        scrollable: dashboardScroll,
      );
      await tester.ensureVisible(referralsAction);
      for (var attempt = 0; attempt < 6; attempt++) {
        final actionRect = tester.getRect(referralsAction);
        final viewportRect = tester.getRect(dashboardScroll);
        if (actionRect.top >= viewportRect.top &&
            actionRect.bottom <= viewportRect.bottom) {
          break;
        }
        await tester.drag(dashboardScroll, const Offset(0, -240));
        await tester.pumpAndSettle();
      }
      final actionRect = tester.getRect(referralsAction);
      final viewportRect = tester.getRect(dashboardScroll);
      expect(
        actionRect.top >= viewportRect.top &&
            actionRect.bottom <= viewportRect.bottom,
        isTrue,
        reason: 'The dashboard quick action must be fully in the tap viewport.',
      );
      expect(
        tester.widget<OutlinedButton>(referralsAction).onPressed,
        isNotNull,
      );
      await tester.tapAt(actionRect.center);
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.text('Refer & Earn'), findsOneWidget);
      await _settle(tester, const Duration(seconds: 60));
      await _capture(tester, 'referrals-screen-check');
      expect(find.text('Refer & Earn'), findsOneWidget);
      expect(find.text('Grow the student community'), findsOneWidget);
      await _capture(tester, 'referrals');
      await tester.scrollUntilVisible(
        find.text('View Z Points history'),
        350,
        scrollable: find.byType(Scrollable).first,
      );
      final pointsAction = find.widgetWithText(
        OutlinedButton,
        'View Z Points history',
      );
      await tester.ensureVisible(pointsAction);
      await tester.tap(pointsAction);
      await _settle(tester, const Duration(seconds: 60));
      expect(find.text('Z Points history'), findsOneWidget);
      await _capture(tester, 'points-history');
      await tester.pageBack();
      await _settle(tester, const Duration(seconds: 30));
      await tester.pageBack();
      await _settle(tester, const Duration(seconds: 30));

      final firstUserId = Supabase.instance.client.auth.currentUser!.id;
      await tester.tap(find.text('Profile').last);
      await _settle(tester, const Duration(seconds: 60));
      expect(find.text('Your profile'), findsOneWidget);
      expect(find.text('Synthetic Verified Student'), findsOneWidget);
      expect(find.textContaining('Python'), findsOneWidget);
      expect(find.textContaining('Communication'), findsOneWidget);
      final avatar = tester.widget<CircleAvatar>(
        find.byType(CircleAvatar).first,
      );
      expect(avatar.backgroundImage, isA<MemoryImage>());
      expect(
        find.byWidgetPredicate(
          (widget) =>
              widget is Text && _uuidPattern.hasMatch(widget.data ?? ''),
        ),
        findsNothing,
      );
      await _capture(tester, 'student-profile');

      await Supabase.instance.client.auth.signOut();
      await _settle(tester, const Duration(seconds: 15));
      expect(Supabase.instance.client.auth.currentSession, isNull);
      expect(find.text('Your campus is just the beginning.'), findsOneWidget);

      await tester.tap(find.text('Sign in').first);
      await _settle(tester, const Duration(seconds: 15));
      final secondFields = find.byType(TextFormField);
      await tester.enterText(secondFields.at(0), qaSecondStudentEmail);
      await tester.enterText(secondFields.at(1), qaSecondStudentPassword);
      await tester.tap(find.widgetWithText(FilledButton, 'Sign in'));
      await _settle(tester, const Duration(seconds: 90));
      expect(Supabase.instance.client.auth.currentUser!.id, isNot(firstUserId));
      await tester.tap(find.text('Profile').last);
      await _settle(tester, const Duration(seconds: 60));
      expect(find.text('Your profile'), findsOneWidget);
      expect(find.text('Synthetic Other Verified Student'), findsOneWidget);
      expect(find.text('Synthetic Verified Student'), findsNothing);
      expect(find.textContaining('Python'), findsOneWidget);
      expect(find.textContaining('Communication'), findsOneWidget);
      final secondAvatar = tester.widget<CircleAvatar>(
        find.byType(CircleAvatar).first,
      );
      expect(secondAvatar.backgroundImage, isA<MemoryImage>());
      await _capture(tester, 'account-switched-profile');
    },
    timeout: const Timeout(Duration(minutes: 5)),
  );
}
