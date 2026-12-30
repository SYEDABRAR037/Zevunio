import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zevunio_mobile/app/brand_mark.dart';
import 'package:zevunio_mobile/app/theme.dart';
import 'package:zevunio_mobile/features/auth/auth_screens.dart';

void main() {
  testWidgets('brand mark exposes the Zevunio name and tagline', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildTheme(Brightness.light),
        home: const Scaffold(body: BrandMark()),
      ),
    );

    expect(find.text('Zevunio'), findsOneWidget);
    expect(find.text('Discover beyond your campus.'), findsOneWidget);
    expect(find.byIcon(Icons.explore_rounded), findsOneWidget);
  });

  testWidgets('welcome actions meet Android touch target and label checks', (
    tester,
  ) async {
    final semantics = tester.ensureSemantics();
    try {
      await tester.pumpWidget(
        MaterialApp(
          theme: buildTheme(Brightness.light),
          home: const WelcomeScreen(),
        ),
      );

      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      expect(
        tester.getSemantics(find.widgetWithText(FilledButton, 'Sign in')).label,
        contains('Sign in'),
      );
      expect(
        tester
            .getSemantics(
              find.widgetWithText(OutlinedButton, 'Create student account'),
            )
            .label,
        contains('Create student account'),
      );
    } finally {
      semantics.dispose();
    }
  });
}
