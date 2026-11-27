import 'session_failure.dart';
import 'session_service.dart';

/// Coordinates 401 recovery across every authenticated SDK adapter.
///
/// Generated transports currently expose plain exceptions, so adapters provide
/// a narrow unauthorized classifier. Refresh itself remains single-flight in
/// the one application session service. Mutations and uploads must never opt in
/// to automatic replay.
class SessionRecoveryCoordinator {
  const SessionRecoveryCoordinator(this._session);

  final EnterpriseAdminSessionService _session;

  /// Runs [operation], refreshing once when it is rejected as unauthorized.
  ///
  /// Only an explicitly idempotent read may set [replayAfterRefresh]. A second
  /// 401 invalidates the session and follows the single terminal clear path.
  Future<T> execute<T>(
    Future<T> Function() operation, {
    bool Function(Object error)? isUnauthorized,
    bool replayAfterRefresh = false,
  }) async {
    try {
      return await operation();
    } catch (error, stackTrace) {
      final bool Function(Object) classifier =
          isUnauthorized ?? _isDefaultUnauthorized;
      if (!classifier(error)) {
        Error.throwWithStackTrace(error, stackTrace);
      }
      await _session.refresh();
      if (!replayAfterRefresh) {
        Error.throwWithStackTrace(error, stackTrace);
      }
      try {
        return await operation();
      } catch (secondError, secondStackTrace) {
        if (classifier(secondError)) {
          await _session.invalidate();
          Error.throwWithStackTrace(
            SessionFailure.unauthenticated,
            secondStackTrace,
          );
        }
        Error.throwWithStackTrace(secondError, secondStackTrace);
      }
    }
  }

  static bool _isDefaultUnauthorized(Object error) {
    if (error is UnauthenticatedFailure) return true;
    final String message = error.toString();
    return message.contains('HTTP 401:') ||
        message.contains('statusCode: 401') ||
        message.contains('status: 401');
  }
}
