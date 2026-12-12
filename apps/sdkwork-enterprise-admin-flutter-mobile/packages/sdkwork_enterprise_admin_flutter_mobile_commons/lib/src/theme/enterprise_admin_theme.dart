import 'package:material_ui/material_ui.dart';

/// Application theme authority shared by every shell route.
abstract final class EnterpriseAdminTheme {
  static ThemeData light() => _build(Brightness.light);

  static ThemeData dark() => _build(Brightness.dark);

  static ThemeData _build(Brightness brightness) {
    final ColorScheme seedScheme = ColorScheme.fromSeed(
      seedColor: const Color(0xFF3157A4),
      brightness: brightness,
    );
    final ColorScheme scheme = brightness == Brightness.dark
        ? seedScheme.copyWith(
            surface: const Color(0xFF000000),
            primary: const Color(0xFF3157A4),
            onPrimary: const Color(0xFFFFFFFF),
          )
        : seedScheme;
    return ThemeData(
      colorScheme: scheme,
      useMaterial3: true,
      scaffoldBackgroundColor: scheme.surface,
      appBarTheme: AppBarTheme(
        backgroundColor: scheme.surface,
        foregroundColor: scheme.onSurface,
        scrolledUnderElevation: 0,
      ),
      cardTheme: CardThemeData(
        color: scheme.surfaceContainerLow,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(12),
          side: BorderSide(color: scheme.outlineVariant),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(minimumSize: const Size(64, 48)),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(minimumSize: const Size(64, 48)),
      ),
      inputDecorationTheme: const InputDecorationTheme(
        border: OutlineInputBorder(),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: scheme.surfaceContainer,
        indicatorColor: scheme.secondaryContainer,
        labelTextStyle: WidgetStatePropertyAll<TextStyle?>(null),
      ),
      listTileTheme: const ListTileThemeData(minVerticalPadding: 20),
    );
  }
}
