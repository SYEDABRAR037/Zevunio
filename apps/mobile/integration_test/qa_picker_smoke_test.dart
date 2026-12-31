import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/data/repository.dart';
import 'package:zevunio_mobile/features/verification/verification_screen.dart';

const _expectedNamesValue = String.fromEnvironment('QA_PICKER_EXPECTED_NAMES');

class _PickerSmokeRepository extends ZevunioRepository {
  _PickerSmokeRepository(super.client);

  final StreamController<String?> _userChanges =
      StreamController<String?>.broadcast();

  @override
  String? get currentUserId => 'synthetic-picker-smoke';

  @override
  Stream<String?> get currentUserIdChanges => _userChanges.stream;

  @override
  Future<Map<String, dynamic>> verificationStatus() async => const {};

  Future<void> close() => _userChanges.close();
}

Future<void> _waitForPickerPreview(
  WidgetTester tester,
  String expectedName,
) async {
  final deadline = DateTime.now().add(const Duration(seconds: 90));
  final expectedFile = find.text(expectedName);
  final pickerError = find.text(
    'Photo access was unavailable. You can update permissions in device settings.',
  );
  while (DateTime.now().isBefore(deadline)) {
    await tester.pump(const Duration(milliseconds: 100));
    if (expectedFile.evaluate().isNotEmpty ||
        pickerError.evaluate().isNotEmpty) {
      break;
    }
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 250)),
    );
  }
  expect(
    pickerError,
    findsNothing,
    reason: 'The real Android picker returned an application error.',
  );
  expect(
    expectedFile,
    findsOneWidget,
    reason: 'The exact synthetic image was not returned by the native picker.',
  );
  expect(
    find.byType(Image),
    findsOneWidget,
    reason: 'The selected image preview did not render.',
  );
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'actual Android picker selects and previews three indexed synthetic images without upload',
    (tester) async {
      final expectedNames = _expectedNamesValue
          .split(',')
          .where((name) => name.isNotEmpty)
          .toList(growable: false);
      expect(expectedNames, hasLength(3));
      expect(
        expectedNames.every(
          (name) => RegExp(
            r'^zevunio-picker-[0-9]+-[a-f0-9]+-[1-3]\.png$',
          ).hasMatch(name),
        ),
        isTrue,
        reason:
            'The smoke runner must provide only its per-run synthetic image names.',
      );

      final client = SupabaseClient(
        'http://127.0.0.1:54321',
        'synthetic-picker-smoke-placeholder',
      );
      final repository = _PickerSmokeRepository(client);
      addTearDown(() async {
        await repository.close();
        await client.dispose();
      });

      await tester.pumpWidget(
        MaterialApp(home: VerificationScreen(repository: repository)),
      );
      await tester.pumpAndSettle();
      expect(find.text('Verify your student affiliation'), findsOneWidget);

      final binding = IntegrationTestWidgetsFlutterBinding.instance;
      for (var index = 0; index < expectedNames.length; index++) {
        final chooseImage = find.text(
          index == 0
              ? 'Choose synthetic test image'
              : 'Choose a different image',
        );
        expect(chooseImage, findsOneWidget);
        await tester.tap(chooseImage);
        await _waitForPickerPreview(tester, expectedNames[index]);
        await binding.takeScreenshot('picker-smoke-preview-${index + 1}');
      }

      expect(find.text('Submit for review'), findsOneWidget);
      expect(
        find.textContaining('Aadhaar is not accepted.'),
        findsOneWidget,
        reason:
            'The picker-only test must remain on the existing verification instructions.',
      );
      // Intentionally do not tap Submit for review. This smoke test validates
      // native selection and preview only, without uploading a document.
    },
  );
}
