import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/features/dashboard/dashboard_screen.dart';

import 'qa_credentials.dart';
import 'qa_test_support.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'Android student submission stays pending and report protection persists',
    (tester) async {
      final repository = await launchAsQaStudent(
        tester,
        email: qaStudentEmail,
        password: qaStudentPassword,
      );

      await tester.tap(find.byType(NavigationDestination).first);
      await settleQaUi(tester, 30);
      expect(find.text('Opportunity Radar'), findsOneWidget);
      final submitAction = find.widgetWithText(
        OutlinedButton,
        'Submit opportunity',
      );
      await tester.scrollUntilVisible(
        submitAction,
        300,
        scrollable: find
            .descendant(
              of: find.byType(DashboardScreen),
              matching: find.byWidgetPredicate(
                (widget) =>
                    widget is Scrollable &&
                    widget.axisDirection == AxisDirection.down,
              ),
            )
            .first,
      );
      await tester.ensureVisible(submitAction);
      await captureQaScreen(tester, 'submission-entry-point');
      await tester.tap(submitAction);
      await settleQaUi(tester, 60);
      await captureQaScreen(tester, 'submission-form');
      expect(find.text('Share an opportunity'), findsOneWidget);

      final title =
          '[SYNTHETIC MOBILE QA] ${DateTime.now().microsecondsSinceEpoch}';
      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), title);
      await tester.enterText(
        fields.at(1),
        'Fictional mobile integration fixture for moderation testing.',
      );
      await tester.enterText(fields.at(2), 'https://example.invalid/source');
      await tester.enterText(fields.at(3), 'https://example.invalid/register');
      await tester.scrollUntilVisible(
        find.text('Submit for review'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('Submit for review'));
      await settleQaUi(tester, 90);
      expect(find.textContaining('is pending review'), findsOneWidget);
      await captureQaScreen(tester, 'submission-pending-review');

      final submission = (await repository.mySubmissions()).firstWhere(
        (row) => row['title'] == title,
      );
      expect(submission['status'], 'pending_review');
      final visible = await repository.search(query: title, pageSize: 10);
      expect(visible.any((item) => item.id == submission['id']), isFalse);

      await tester.pageBack();
      await settleQaUi(tester, 30);
      final publishedFixtures = await repository.search(
        query: '[SYNTHETIC DEMO]',
        pageSize: 50,
      );
      expect(publishedFixtures, isNotEmpty);
      final reportTarget = publishedFixtures.first;

      await tester.tap(find.text('Explore').last);
      await settleQaUi(tester, 60);
      await tester.tap(find.text(reportTarget.title).first);
      await settleQaUi(tester, 60);
      await tester.scrollUntilVisible(
        find.text('Report this opportunity'),
        350,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('Report this opportunity'));
      await settleQaUi(tester, 15);
      await tester.tap(find.widgetWithText(FilledButton, 'Send report'));
      await settleQaUi(tester, 60);

      // The student API deliberately does not expose reviewer triage fields
      // or grant direct report-table writes. Verify duplicate idempotency
      // through the narrowly authorized RPC instead of reading private rows.
      final retry = await Supabase.instance.client.rpc(
        'submit_opportunity_report',
        params: {
          'p_opportunity_id': reportTarget.id,
          'p_reason_code': 'fake_opportunity',
          'p_description': '',
        },
      );
      expect((retry as Map)['duplicate'], isTrue);
      // Repeating the same report is an idempotent success, with no second
      // report row and the same student-facing confirmation.
      expect(
        find.text('Thanks. Your report was sent to the review team.'),
        findsOneWidget,
      );
      await captureQaScreen(tester, 'opportunity-report-confirmation');
    },
    timeout: const Timeout(Duration(minutes: 6)),
  );
}
