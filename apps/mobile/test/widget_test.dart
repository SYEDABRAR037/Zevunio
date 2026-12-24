import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zevunio_mobile/app/brand_mark.dart';
import 'package:zevunio_mobile/app/theme.dart';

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
}
