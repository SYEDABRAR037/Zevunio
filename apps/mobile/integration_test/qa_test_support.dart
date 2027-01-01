import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/data/repository.dart';
import 'package:zevunio_mobile/main.dart' as app;

const qaApiPort = int.fromEnvironment(
  'ZEVUNIO_QA_API_PORT',
  defaultValue: 56321,
);
const qaAppPort = int.fromEnvironment(
  'ZEVUNIO_QA_APP_PORT',
  defaultValue: 3300,
);
const qaMailpitPort = int.fromEnvironment(
  'ZEVUNIO_QA_MAILPIT_PORT',
  defaultValue: 56324,
);

var _surfaceConverted = false;

Future<void> settleQaUi(WidgetTester tester, [int seconds = 60]) async {
  await tester.pumpAndSettle(
    const Duration(milliseconds: 100),
    EnginePhase.sendSemanticsUpdate,
    Duration(seconds: seconds),
  );
}

// Real Android IME animations can outlive a frame-settled Flutter tree.
Future<void> dismissQaKeyboard(WidgetTester tester) async {
  FocusManager.instance.primaryFocus?.unfocus();
  await SystemChannels.textInput.invokeMethod<void>('TextInput.hide');
  for (var attempt = 0; attempt < 60; attempt++) {
    await tester.pump(const Duration(milliseconds: 100));
    if (tester.view.viewInsets.bottom == 0) {
      await tester.pumpAndSettle();
      return;
    }
  }
  throw TestFailure('The Android keyboard did not close before interaction.');
}

/// Scroll to the actual widget and reject missed taps instead of ignoring
/// Flutter's nonfatal hit-test warning.
Future<void> tapVisibleQa(WidgetTester tester, Finder target) async {
  await dismissQaKeyboard(tester);
  expect(target, findsOneWidget);
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  expect(
    target.hitTestable(),
    findsOneWidget,
    reason: 'The QA interaction target must be reachable before tapping.',
  );
  await tester.tap(target);
}

Future<ZevunioRepository> launchAsQaStudent(
  WidgetTester tester, {
  required String email,
  required String password,
}) async {
  final repository = await signInQaAccount(
    tester,
    email: email,
    password: password,
  );
  expect(find.text('Opportunity Radar'), findsOneWidget);
  return repository;
}

Future<ZevunioRepository> signInQaAccount(
  WidgetTester tester, {
  required String email,
  required String password,
}) async {
  await app.main();
  await settleQaUi(tester, 90);
  if (Supabase.instance.client.auth.currentSession != null) {
    await Supabase.instance.client.auth.signOut();
    await settleQaUi(tester, 15);
  }
  expect(find.text('Your campus is just the beginning.'), findsOneWidget);
  await tester.tap(find.text('Sign in').first);
  await settleQaUi(tester, 15);
  final fields = find.byType(TextFormField);
  await tester.enterText(fields.at(0), email);
  await tester.enterText(fields.at(1), password);
  final signInButton = find.widgetWithText(FilledButton, 'Sign in');
  await tester.ensureVisible(signInButton);
  await tester.tap(signInButton);
  await settleQaUi(tester, 90);
  if (Supabase.instance.client.auth.currentSession == null) {
    final genericSignInError = find
        .text(
          'We couldn’t sign you in. Check your email and password, then try again.',
        )
        .evaluate()
        .isNotEmpty;
    throw TestFailure(
      'Synthetic sign-in did not establish a session '
      '(generic credential error shown: $genericSignInError).',
    );
  }
  return ZevunioRepository(Supabase.instance.client);
}

Future<void> captureQaScreen(WidgetTester tester, String name) async {
  if (!RegExp(r'^[a-z0-9-]+$').hasMatch(name)) {
    throw ArgumentError.value(
      name,
      'name',
      'Invalid synthetic screenshot name.',
    );
  }
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  if (Platform.isAndroid && !_surfaceConverted) {
    await binding.convertFlutterSurfaceToImage();
    _surfaceConverted = true;
  }
  await tester.pump();
  await binding.takeScreenshot(name);
}
