import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:zevunio_mobile/features/settings/settings_screen.dart';

void main() {
  testWidgets('privacy and account settings opens the privacy workspace', (
    tester,
  ) async {
    final router = GoRouter(
      initialLocation: '/settings',
      routes: [
        GoRoute(path: '/settings', builder: (_, _) => const SettingsScreen()),
        GoRoute(
          path: '/settings/privacy',
          builder: (_, _) => const Scaffold(body: Text('Privacy workspace')),
        ),
      ],
    );
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Privacy and account'));
    await tester.pumpAndSettle();

    expect(find.text('Privacy workspace'), findsOneWidget);
    router.dispose();
  });
}
