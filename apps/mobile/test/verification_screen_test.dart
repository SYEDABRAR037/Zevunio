import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/data/models.dart';
import 'package:zevunio_mobile/data/repository.dart';
import 'package:zevunio_mobile/features/verification/verification_screen.dart';

class _FakeVerificationRepository extends ZevunioRepository {
  _FakeVerificationRepository(
    super.client, {
    required this.userId,
    required this.readStatus,
  });

  final Future<Map<String, dynamic>> Function(String? userId, int attempt)
  readStatus;
  final StreamController<String?> _userChanges =
      StreamController<String?>.broadcast();
  String? userId;
  int reads = 0;

  @override
  String? get currentUserId => userId;

  @override
  Stream<String?> get currentUserIdChanges => _userChanges.stream;

  @override
  Future<Map<String, dynamic>> verificationStatus() {
    reads++;
    return readStatus(userId, reads);
  }

  @override
  Future<AccessState> accessState() async => AccessState(
    role: 'student',
    restricted: false,
    hasAcademicProfile: true,
    verified: true,
    profileComplete: true,
    completion: const {},
    verification: const {},
  );

  void switchAccount(String? userId) {
    this.userId = userId;
    _userChanges.add(userId);
  }

  Future<void> close() => _userChanges.close();
}

Map<String, dynamic> _approvedStatus() => {
  'status': 'approved',
  'expires_at': DateTime.now()
      .toUtc()
      .add(const Duration(days: 30))
      .toIso8601String(),
};

void main() {
  late SupabaseClient client;
  final repositories = <_FakeVerificationRepository>[];

  _FakeVerificationRepository repository(
    Future<Map<String, dynamic>> Function(String? userId, int attempt)
    readStatus, {
    String? userId = 'synthetic-student-a',
  }) {
    final value = _FakeVerificationRepository(
      client,
      userId: userId,
      readStatus: readStatus,
    );
    repositories.add(value);
    return value;
  }

  setUp(() {
    client = SupabaseClient('http://127.0.0.1:54321', 'test-publishable-key');
  });

  tearDown(() async {
    for (final value in repositories) {
      await value.close();
    }
    repositories.clear();
    await client.dispose();
  });

  testWidgets('initial status failure does not offer document upload', (
    tester,
  ) async {
    final repo = repository((_, _) async {
      throw StateError('synthetic offline failure');
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();

    expect(find.text('Verification status unavailable'), findsOneWidget);
    expect(find.text('Retry status'), findsOneWidget);
    expect(find.text('Choose synthetic test image'), findsNothing);
    expect(find.text('Submit for review'), findsNothing);
  });

  testWidgets('successful status retrieval displays pending review', (
    tester,
  ) async {
    final repo = repository((_, _) async => {'status': 'pending_review'});

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();

    expect(find.text('PENDING REVIEW'), findsOneWidget);
    expect(find.text('Check verification status'), findsOneWidget);
  });

  testWidgets('successful retry restores the current status', (tester) async {
    final repo = repository((_, attempt) async {
      if (attempt == 1) throw StateError('synthetic first attempt failure');
      return {'status': 'pending_review'};
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Retry status'));
    await tester.pumpAndSettle();

    expect(find.text('PENDING REVIEW'), findsOneWidget);
    expect(find.text('Check verification status'), findsOneWidget);
    expect(find.text('Choose synthetic test image'), findsNothing);
  });

  for (final status in [
    'not_submitted',
    'rejected',
    'approved',
    'expired',
    'revoked',
  ]) {
    testWidgets('$status remains informational while its status is stale', (
      tester,
    ) async {
      final repo = repository((_, attempt) async {
        if (attempt == 1) {
          return status == 'not_submitted'
              ? const <String, dynamic>{}
              : status == 'approved'
              ? _approvedStatus()
              : {'status': status};
        }
        throw StateError('synthetic refresh failure');
      });

      await tester.pumpWidget(
        MaterialApp(home: VerificationScreen(repository: repo)),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Refresh verification status'));
      await tester.pumpAndSettle();

      expect(
        find.text(status.replaceAll('_', ' ').toUpperCase()),
        findsOneWidget,
      );
      expect(find.text('Retry status check'), findsOneWidget);
      if (status == 'approved') {
        final action = find.text('Continue to dashboard');
        expect(action, findsOneWidget);
        expect(
          tester
              .widget<FilledButton>(
                find.ancestor(of: action, matching: find.byType(FilledButton)),
              )
              .onPressed,
          isNull,
        );
      } else if (status != 'expired' && status != 'revoked') {
        final upload = find.text('Choose synthetic test image');
        expect(upload, findsOneWidget);
        expect(
          tester
              .widget<OutlinedButton>(
                find.ancestor(
                  of: upload,
                  matching: find.byType(OutlinedButton),
                ),
              )
              .onPressed,
          isNull,
        );
      }
    });
  }

  testWidgets('a successful retry re-enables an authorized resubmission', (
    tester,
  ) async {
    final repo = repository((_, attempt) async {
      if (attempt == 1) return {'status': 'rejected'};
      if (attempt == 2) throw StateError('synthetic refresh failure');
      return {'status': 'rejected'};
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Refresh verification status'));
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<OutlinedButton>(
            find.widgetWithText(OutlinedButton, 'Choose synthetic test image'),
          )
          .onPressed,
      isNull,
    );

    await tester.tap(find.text('Retry status check'));
    await tester.pumpAndSettle();

    expect(
      tester
          .widget<OutlinedButton>(
            find.widgetWithText(OutlinedButton, 'Choose synthetic test image'),
          )
          .onPressed,
      isNotNull,
    );
  });

  testWidgets('account switching clears the prior account status', (
    tester,
  ) async {
    final secondStatus = Completer<Map<String, dynamic>>();
    final repo = repository((userId, _) async {
      if (userId == 'synthetic-student-a') return _approvedStatus();
      return secondStatus.future;
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    expect(find.text('APPROVED'), findsOneWidget);

    repo.switchAccount('synthetic-student-b');
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 20));
    expect(find.text('APPROVED'), findsNothing);
    expect(find.text('PENDING REVIEW'), findsNothing);
    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    secondStatus.complete({'status': 'pending_review'});
    await tester.pumpAndSettle();
    expect(find.text('PENDING REVIEW'), findsOneWidget);
  });

  testWidgets('an older account response cannot replace the newer status', (
    tester,
  ) async {
    final firstStatus = Completer<Map<String, dynamic>>();
    final secondStatus = Completer<Map<String, dynamic>>();
    final repo = repository((userId, _) {
      if (userId == 'synthetic-student-a') return firstStatus.future;
      return secondStatus.future;
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pump();
    repo.switchAccount('synthetic-student-b');
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 20));
    secondStatus.complete({'status': 'pending_review'});
    await tester.pumpAndSettle();
    expect(find.text('PENDING REVIEW'), findsOneWidget);

    firstStatus.complete(_approvedStatus());
    await tester.pumpAndSettle();
    expect(find.text('PENDING REVIEW'), findsOneWidget);
    expect(find.text('APPROVED'), findsNothing);
  });

  testWidgets('same-account overlapping refreshes share one request', (
    tester,
  ) async {
    final pendingRefresh = Completer<Map<String, dynamic>>();
    final repo = repository((_, attempt) {
      if (attempt == 1) return Future.value({'status': 'pending_review'});
      return pendingRefresh.future;
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Check verification status'));
    await tester.pump();
    expect(repo.reads, 2);
    expect(
      tester
          .widget<OutlinedButton>(
            find.widgetWithText(OutlinedButton, 'Retry status check'),
          )
          .onPressed,
      isNull,
    );

    pendingRefresh.complete({'status': 'approved', ..._approvedStatus()});
    await tester.pumpAndSettle();
    expect(find.text('APPROVED'), findsOneWidget);
    expect(repo.reads, 2);
  });

  testWidgets('malformed status responses fail closed', (tester) async {
    final repo = repository((_, _) async => {'status': 'unknown-state'});

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();

    expect(find.text('Verification status unavailable'), findsOneWidget);
    expect(find.text('Choose synthetic test image'), findsNothing);
    expect(find.text('Submit for review'), findsNothing);
  });

  testWidgets('disposing the page while a refresh is pending is safe', (
    tester,
  ) async {
    final pendingRefresh = Completer<Map<String, dynamic>>();
    final repo = repository((_, attempt) {
      if (attempt == 1) return Future.value({'status': 'pending_review'});
      return pendingRefresh.future;
    });

    await tester.pumpWidget(
      MaterialApp(home: VerificationScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Check verification status'));
    await tester.pump();
    await tester.pumpWidget(const SizedBox.shrink());
    pendingRefresh.complete({'status': 'approved', ..._approvedStatus()});
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
  });
}
