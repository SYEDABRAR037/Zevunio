import 'package:flutter/material.dart';

abstract final class ZevunioColors {
  static const deepJade = Color(0xFF05261F);
  static const forestTeal = Color(0xFF08453A);
  static const richJade = Color(0xFF0C6B5B);
  static const emeraldTeal = Color(0xFF12987F);
  static const freshMint = Color(0xFF3FC0A6);
  static const softAqua = Color(0xFF8CDCC9);
  static const paleMint = Color(0xFFDDF4ED);
  static const background = Color(0xFFF5FAF8);
  static const success = Color(0xFF21B889);
  static const warning = Color(0xFFA15C07);
  static const danger = Color(0xFFB42318);
  static const info = Color(0xFF175CD3);
}

ThemeData buildTheme(Brightness brightness) {
  final dark = brightness == Brightness.dark;
  final scheme = ColorScheme.fromSeed(
    seedColor: dark ? ZevunioColors.freshMint : ZevunioColors.richJade,
    brightness: brightness,
    primary: dark ? ZevunioColors.freshMint : ZevunioColors.richJade,
    onPrimary: dark ? ZevunioColors.deepJade : Colors.white,
    secondary: dark ? ZevunioColors.softAqua : ZevunioColors.forestTeal,
    onSecondary: dark ? ZevunioColors.deepJade : Colors.white,
    surface: dark ? const Color(0xFF102F28) : Colors.white,
    error: ZevunioColors.danger,
  );
  final border = dark ? const Color(0xFF35675A) : const Color(0xFFD7E8E2);
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: dark
        ? ZevunioColors.deepJade
        : ZevunioColors.background,
    textTheme: Typography.material2021(platform: TargetPlatform.android).black
        .apply(
          bodyColor: dark ? const Color(0xFFF2FAF7) : ZevunioColors.deepJade,
          displayColor: dark ? const Color(0xFFF2FAF7) : ZevunioColors.deepJade,
        ),
    appBarTheme: AppBarTheme(
      backgroundColor: dark ? ZevunioColors.deepJade : ZevunioColors.background,
      foregroundColor: dark ? const Color(0xFFF2FAF7) : ZevunioColors.deepJade,
      surfaceTintColor: Colors.transparent,
      elevation: 0,
    ),
    dividerTheme: DividerThemeData(color: border, thickness: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: dark ? const Color(0xFF173A32) : Colors.white,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: border),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: border),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(
          color: dark ? ZevunioColors.freshMint : ZevunioColors.richJade,
          width: 2,
        ),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    ),
    cardTheme: CardThemeData(
      color: dark ? const Color(0xFF102F28) : Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(22),
        side: BorderSide(color: border.withValues(alpha: .8)),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: dark
            ? ZevunioColors.freshMint
            : ZevunioColors.richJade,
        foregroundColor: dark ? ZevunioColors.deepJade : Colors.white,
        minimumSize: const Size(44, 52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        textStyle: const TextStyle(fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(44, 48),
        foregroundColor: dark
            ? ZevunioColors.softAqua
            : ZevunioColors.forestTeal,
        side: BorderSide(color: border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: dark ? const Color(0xFF102F28) : Colors.white,
      indicatorColor: (dark ? ZevunioColors.freshMint : ZevunioColors.paleMint)
          .withValues(alpha: dark ? .2 : 1),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 12,
          fontWeight: states.contains(WidgetState.selected)
              ? FontWeight.w700
              : FontWeight.w500,
        ),
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: dark ? const Color(0xFF173A32) : ZevunioColors.paleMint,
      selectedColor: dark ? ZevunioColors.forestTeal : ZevunioColors.paleMint,
      side: BorderSide(color: border),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
  );
}
