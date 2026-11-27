import 'package:flutter/foundation.dart';

/// Canonical route contribution owned by the Flutter mobile surface.
@immutable
class SdkworkRouteContribution {
  const SdkworkRouteContribution({
    required this.authMode,
    required this.capability,
    required this.domain,
    required this.id,
    required this.permissionHints,
    required this.screen,
    required this.surface,
    required this.titleKey,
  });

  /// Authentication policy for this destination.
  final String authMode;

  /// Capability segment of the canonical route id.
  final String capability;

  /// Business domain segment of the canonical route id.
  final String domain;

  /// Stable SDKWork route id, also used as the Flutter route name.
  final String id;

  /// Permission hints; authorization remains server-owned.
  final List<String> permissionHints;

  /// Screen identifier inside the capability.
  final String screen;

  /// Client runtime surface.
  final String surface;

  /// Localization key used for the destination title.
  final String titleKey;
}

/// Registry of routes contributed by this application.
abstract final class EnterpriseAdminRouteCatalog {
  static const String overviewId = 'flutter.enterprise.admin.overview';
  static const String componentsId = 'flutter.enterprise.admin.components';
  static const String filesId = 'flutter.enterprise.admin.files';
  static const String loginId = 'flutter.enterprise.admin.login';

  static const SdkworkRouteContribution overview = SdkworkRouteContribution(
    authMode: 'required',
    capability: 'overview',
    domain: 'enterprise',
    id: overviewId,
    permissionHints: <String>[],
    screen: 'overview',
    surface: 'flutter-mobile',
    titleKey: 'navigation.overview',
  );

  static const SdkworkRouteContribution components = SdkworkRouteContribution(
    authMode: 'required',
    capability: 'components',
    domain: 'enterprise',
    id: componentsId,
    permissionHints: <String>[],
    screen: 'components',
    surface: 'flutter-mobile',
    titleKey: 'navigation.components',
  );

  static const SdkworkRouteContribution files = SdkworkRouteContribution(
    authMode: 'required',
    capability: 'files',
    domain: 'enterprise',
    id: filesId,
    permissionHints: <String>['drive.upload'],
    screen: 'files',
    surface: 'flutter-mobile',
    titleKey: 'navigation.files',
  );

  static const SdkworkRouteContribution login = SdkworkRouteContribution(
    authMode: 'public',
    capability: 'login',
    domain: 'enterprise',
    id: loginId,
    permissionHints: <String>[],
    screen: 'login',
    surface: 'flutter-mobile',
    titleKey: 'navigation.login',
  );

  static const List<SdkworkRouteContribution> all = <SdkworkRouteContribution>[
    overview,
    components,
    files,
    login,
  ];
}
