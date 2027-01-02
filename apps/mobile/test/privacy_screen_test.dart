import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zevunio_mobile/features/privacy/privacy_screen.dart';

class FakePrivacyRepository implements PrivacyRequestRepository {
  final List<PrivacyRequest> requests = [];
  @override
  Future<List<PrivacyRequest>> load() async => List.unmodifiable(requests);
  @override
  Future<void> create(String type, String phrase) async {
    requests.add(
      PrivacyRequest(
        id: 'synthetic-$type',
        type: type,
        state: 'requested',
        createdAt: DateTime.utc(2026, 12, 31),
      ),
    );
  }

  @override
  Future<bool> cancel(String id) async {
    final index = requests.indexWhere((request) => request.id == id);
    if (index < 0) return false;
    final old = requests[index];
    requests[index] = PrivacyRequest(
      id: old.id,
      type: old.type,
      state: 'cancelled',
      createdAt: old.createdAt,
    );
    return true;
  }
}

void main() {
  Future<void> scrollTo(WidgetTester tester, Finder finder) async {
    await tester.scrollUntilVisible(
      finder,
      100,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(finder);
    await tester.pumpAndSettle();
  }

  testWidgets(
    'privacy screen explains request-only deletion and access limits',
    (tester) async {
      final repository = FakePrivacyRepository();
      await tester.pumpWidget(
        MaterialApp(home: PrivacyScreen(repository: repository)),
      );
      await tester.pumpAndSettle();
      expect(find.text('Privacy and account'), findsOneWidget);
      await scrollTo(tester, find.text('Account deletion request'));
      expect(find.text('Account deletion request'), findsOneWidget);
      expect(
        find.textContaining('It does not delete or restrict your account'),
        findsOneWidget,
      );
      await scrollTo(tester, find.text('No privacy requests yet.'));
      expect(find.text('No privacy requests yet.'), findsOneWidget);
    },
  );

  testWidgets(
    'request creation, shared status and cancellation update through repository',
    (tester) async {
      final repository = FakePrivacyRepository();
      await tester.pumpWidget(
        MaterialApp(home: PrivacyScreen(repository: repository)),
      );
      await tester.pumpAndSettle();
      final acknowledgement = find.text(
        'I understand this submits a review request and does not currently delete my account.',
      );
      await scrollTo(tester, acknowledgement);
      await tester.tap(acknowledgement);
      await tester.pumpAndSettle();
      final phraseField = find.widgetWithText(
        TextField,
        'Type DELETE MY ACCOUNT',
      );
      await scrollTo(tester, phraseField);
      await tester.enterText(phraseField, 'DELETE MY ACCOUNT');
      final submitButton = find.text('Submit deletion request');
      await scrollTo(tester, submitButton);
      await tester.tap(submitButton);
      await tester.pumpAndSettle();
      expect(repository.requests.single.state, 'requested');
      final requestedStatus = find.textContaining(
        'Account deletion · requested',
      );
      await scrollTo(tester, requestedStatus);
      expect(requestedStatus, findsOneWidget);
      await tester.drag(find.byType(ListView), const Offset(0, 600));
      await tester.pumpAndSettle();
      expect(
        find.textContaining('No account data was deleted or exported.'),
        findsOneWidget,
      );
      final cancelButton = find.text('Cancel');
      await scrollTo(tester, cancelButton);
      await tester.tap(cancelButton);
      await tester.pumpAndSettle();
      expect(repository.requests.single.state, 'cancelled');
      final cancelledStatus = find.textContaining(
        'Account deletion · cancelled',
      );
      await scrollTo(tester, cancelledStatus);
      expect(cancelledStatus, findsOneWidget);
    },
  );

  testWidgets(
    'wrong confirmation phrase is rejected before repository mutation',
    (tester) async {
      final repository = FakePrivacyRepository();
      await tester.pumpWidget(
        MaterialApp(home: PrivacyScreen(repository: repository)),
      );
      await tester.pumpAndSettle();
      final acknowledgement = find.text(
        'I understand this creates a review request, not a data export.',
      );
      await scrollTo(tester, acknowledgement);
      await tester.tap(acknowledgement);
      await tester.pumpAndSettle();
      final phraseField = find.widgetWithText(
        TextField,
        'Type REQUEST MY DATA',
      );
      await scrollTo(tester, phraseField);
      await tester.enterText(phraseField, 'request my data');
      final submitButton = find.text('Request review');
      await scrollTo(tester, submitButton);
      await tester.tap(submitButton);
      await tester.pumpAndSettle();
      expect(repository.requests, isEmpty);
      await tester.drag(find.byType(ListView), const Offset(0, 600));
      await tester.pumpAndSettle();
      expect(
        find.text('Enter the confirmation phrase exactly as shown.'),
        findsOneWidget,
      );
    },
  );
}
