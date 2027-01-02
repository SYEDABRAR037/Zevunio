import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/features/dashboard/dashboard_screen.dart';

import 'qa_credentials.dart';
import 'qa_test_support.dart';

Future<void> _enterSubmissionField(
  WidgetTester tester,
  String label,
  String value,
) async {
  final field = find.byWidgetPredicate(
    (widget) => widget is TextField && widget.decoration?.labelText == label,
  );
  if (field.evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      field,
      240,
      scrollable: find.byType(Scrollable).first,
    );
  }
  await tester.ensureVisible(field);
  await tester.enterText(field, value);
  expect(tester.widget<TextField>(field).controller?.text, value);
  await dismissQaKeyboard(tester);
}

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
      // ListView recycles off-screen fields. Select by the actual label,
      // not a changing index into the currently mounted text fields.
      await _enterSubmissionField(tester, 'Opportunity title *', title);
      await _enterSubmissionField(
        tester,
        'Description *',
        'Fictional mobile integration fixture for moderation testing.',
      );
      await _enterSubmissionField(
        tester,
        'Official source URL *',
        'https://example.invalid/source',
      );
      await _enterSubmissionField(
        tester,
        'External registration URL *',
        'https://example.invalid/register',
      );
      await tester.scrollUntilVisible(
        find.text('Submit for review'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tapVisibleQa(tester, find.text('Submit for review'));
      await settleQaUi(tester, 90);

      final submissions = await repository.mySubmissions();
      final matching = submissions.where((row) => row['title'] == title);
      expect(
        matching,
        hasLength(1),
        reason: 'The UI submission must persist exactly one owned record. '
            'Server rejection displayed: '
            '${find.text('The submission could not be saved. Review the details and try again.').evaluate().isNotEmpty}.',
      );
      final submission = matching.single;
      final confirmation = find.textContaining('is pending review');
      if (confirmation.evaluate().isEmpty) {
        await tester.scrollUntilVisible(
          confirmation,
          -180,
          scrollable: find.byType(Scrollable).first,
        );
      }
      await tester.ensureVisible(confirmation);
      expect(confirmation, findsOneWidget);
      await captureQaScreen(tester, 'submission-pending-review');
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
