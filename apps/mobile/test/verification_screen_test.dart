import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/data/repository.dart';
import 'package:zevunio_mobile/features/verification/verification_screen.dart';

class _FakeVerificationRepository extends ZevunioRepository {
  _FakeVerificationRepository(super.client, this.readStatus);

  final Future<Map<String, dynamic>> Function() readStatus;

  @override
  Future<Map<String, dynamic>> verificationStatus() => readStatus();
}

void main() {
  late SupabaseClient client;

  setUp(() {
    client = SupabaseClient('http://127.0.0.1:54321', 'test-publishable-key');
  });

  tearDown(() async {
    await client.dispose();
  });

  testWidgets('initial status failure does not offer document upload', (
    tester,
  ) async {
    final repository = _FakeVerificationRepository(client, () async {
      throw StateError('synthetic offline failure');
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repository)),
    );
    await tester.pumpAndSettle();

    expect(find.text('Verification status unavailable'), findsOneWidget);
    expect(find.text('Retry status'), findsOneWidget);
    expect(find.text('Choose synthetic test image'), findsNothing);
    expect(find.text('Submit for review'), findsNothing);
  });

  testWidgets('retry can load current status after an initial failure', (
    tester,
  ) async {
    var attempt = 0;
    final repository = _FakeVerificationRepository(client, () async {
      attempt += 1;
      if (attempt == 1) throw StateError('synthetic first attempt failure');
      return {'status': 'pending_review'};
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repository)),
    );
    await tester.pumpAndSettle();
    expect(find.text('Verification status unavailable'), findsOneWidget);

    await tester.tap(find.text('Retry status'));
    await tester.pumpAndSettle();

    expect(find.text('PENDING REVIEW'), findsOneWidget);
    expect(find.text('Check verification status'), findsOneWidget);
    expect(find.text('Choose synthetic test image'), findsNothing);
  });

  testWidgets('later refresh failure preserves previously loaded status', (
    tester,
  ) async {
    var attempt = 0;
    final repository = _FakeVerificationRepository(client, () async {
      attempt += 1;
      if (attempt == 1) return {'status': 'pending_review'};
      throw StateError('synthetic refresh failure');
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repository)),
    );
    await tester.pumpAndSettle();
    expect(find.text('PENDING REVIEW'), findsOneWidget);

    await tester.tap(find.text('Check verification status'));
    await tester.pumpAndSettle();

    expect(find.text('PENDING REVIEW'), findsOneWidget);
    expect(find.text('Verification status unavailable'), findsNothing);
    expect(find.text('Choose synthetic test image'), findsNothing);
    expect(
      find.text(
        'Current verification status is unavailable. Try refreshing while online.',
      ),
      findsOneWidget,
    );
  });
}
