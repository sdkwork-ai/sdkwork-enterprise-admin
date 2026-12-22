import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../controllers/login_controller.dart';
import '../i18n/manifest.dart';
import 'organization_selection_page.dart';

/// Password-login screen driven by the application session service.
class LoginPage extends StatefulWidget {
  const LoginPage({required this.controller, super.key});

  final LoginController controller;

  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _account = TextEditingController();
  final TextEditingController _password = TextEditingController();
  bool _obscurePassword = true;
  String _loginScope = 'ORGANIZATION';

  @override
  void initState() {
    super.initState();
    unawaited(widget.controller.loadAccountScopePolicy());
  }

  @override
  void dispose() {
    _account.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    widget.controller.clearFailure();
    if (!(_formKey.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    final IamAccountScopePolicy? policy = widget.controller.accountScopePolicy;
    final List<String> allowedScopes =
        policy?.allowedLoginScopes ?? const <String>['ORGANIZATION', 'TENANT'];
    final String effectiveScope = allowedScopes.contains(_loginScope)
        ? _loginScope
        : (allowedScopes.isEmpty ? 'ORGANIZATION' : allowedScopes.first);
    await widget.controller.login(
      account: _account.text,
      password: _password.text,
      loginScope: effectiveScope,
    );
    if (widget.controller.requiresOrganizationSelection) {
      _password.clear();
    }
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: widget.controller,
    builder: (BuildContext context, Widget? child) => _buildContent(context),
  );

  Widget _buildContent(BuildContext context) {
    if (widget.controller.requiresOrganizationSelection) {
      return OrganizationSelectionPage(controller: widget.controller);
    }
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
    if (widget.controller.accountScopeUnavailable) {
      final bool busy = widget.controller.busy;
      return Scaffold(
        appBar: AppBar(title: Text(messages.auth_title)),
        body: AppPageBody(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.all(24),
              child: AppInlineMessage(
                kind: AppStateKind.error,
                title: messages.states_errorTitle,
                message: messages.auth_errorUnknown,
                actionLabel: messages.states_retry,
                onAction: busy
                    ? null
                    : () => unawaited(
                        widget.controller.loadAccountScopePolicy(),
                      ),
              ),
            ),
          ],
        ),
      );
    }
    final IamAccountScopePolicy? policy = widget.controller.accountScopePolicy;
    final List<String> allowedScopes =
        policy?.allowedLoginScopes ?? const <String>['ORGANIZATION', 'TENANT'];
    final String effectiveScope = allowedScopes.contains(_loginScope)
        ? _loginScope
        : (allowedScopes.isEmpty ? 'ORGANIZATION' : allowedScopes.first);
    return Scaffold(
      appBar: AppBar(title: Text(messages.auth_title)),
      body: ListenableBuilder(
        listenable: widget.controller,
        builder: (BuildContext context, Widget? child) {
          final bool busy = widget.controller.busy;
          return AppPageBody(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.all(24),
                child: Form(
                  key: _formKey,
                  autovalidateMode: AutovalidateMode.onUserInteraction,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      Text(
                        messages.auth_subtitle,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 24),
                      if (allowedScopes.length > 1) ...<Widget>[
                        Text(
                          messages.auth_accountTypeLabel,
                          style: Theme.of(context).textTheme.labelLarge,
                        ),
                        const SizedBox(height: 8),
                        SegmentedButton<String>(
                          segments: <ButtonSegment<String>>[
                            if (allowedScopes.contains('ORGANIZATION'))
                              ButtonSegment<String>(
                                value: 'ORGANIZATION',
                                label: Text(
                                  messages.auth_accountTypeEnterprise,
                                ),
                              ),
                            if (allowedScopes.contains('TENANT'))
                              ButtonSegment<String>(
                                value: 'TENANT',
                                label: Text(messages.auth_accountTypePersonal),
                              ),
                          ],
                          selected: <String>{effectiveScope},
                          onSelectionChanged: busy
                              ? null
                              : (Set<String> selection) {
                                  if (selection.isNotEmpty) {
                                    setState(
                                      () => _loginScope = selection.first,
                                    );
                                  }
                                },
                        ),
                        const SizedBox(height: 16),
                      ],
                      TextFormField(
                        controller: _account,
                        enabled: !busy,
                        autofillHints: const <String>[AutofillHints.username],
                        keyboardType: TextInputType.emailAddress,
                        textInputAction: TextInputAction.next,
                        decoration: InputDecoration(
                          labelText: messages.auth_accountLabel,
                          hintText: messages.auth_accountHint,
                        ),
                        validator: (String? value) =>
                            value == null || value.trim().isEmpty
                            ? messages.auth_validationAccountRequired
                            : null,
                      ),
                      const SizedBox(height: 16),
                      TextFormField(
                        controller: _password,
                        enabled: !busy,
                        autofillHints: const <String>[AutofillHints.password],
                        obscureText: _obscurePassword,
                        textInputAction: TextInputAction.done,
                        decoration: InputDecoration(
                          labelText: messages.auth_passwordLabel,
                          hintText: messages.auth_passwordHint,
                          suffixIcon: IconButton(
                            tooltip: _obscurePassword
                                ? messages.auth_showPassword
                                : messages.auth_hidePassword,
                            onPressed: busy
                                ? null
                                : () => setState(
                                    () => _obscurePassword = !_obscurePassword,
                                  ),
                            icon: Icon(
                              _obscurePassword
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                            ),
                          ),
                        ),
                        validator: (String? value) =>
                            value == null || value.isEmpty
                            ? messages.auth_validationPasswordRequired
                            : null,
                        onFieldSubmitted: (String value) {
                          if (!busy) unawaited(_submit());
                        },
                      ),
                      const SizedBox(height: 24),
                      FilledButton.icon(
                        onPressed: busy ? null : () => unawaited(_submit()),
                        icon: busy
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.login_rounded),
                        label: Text(
                          busy
                              ? messages.auth_submitting
                              : messages.auth_submit,
                        ),
                      ),
                      if (widget.controller.failure
                          case final SessionFailure failure?) ...<Widget>[
                        const SizedBox(height: 16),
                        AppInlineMessage(
                          kind: failure == SessionFailure.offline
                              ? AppStateKind.offline
                              : failure == SessionFailure.forbidden
                              ? AppStateKind.permission
                              : AppStateKind.error,
                          title: messages.states_errorTitle,
                          message: _failureMessage(messages, failure),
                          actionLabel: messages.states_retry,
                          onAction: busy ? null : () => unawaited(_submit()),
                        ),
                      ],
                      const SizedBox(height: 20),
                      Text(
                        messages.auth_privacyNote,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: Theme.of(context).colorScheme.onSurfaceVariant,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  String _failureMessage(ShellMessages messages, SessionFailure failure) =>
      switch (failure) {
        InvalidCredentialsFailure() => messages.auth_errorInvalidCredentials,
        OrganizationRequiredFailure() => messages.auth_errorOrganizationRequired,
        ContextSelectionFailure() => messages.auth_errorContextSelection,
        OfflineFailure() => messages.auth_errorOffline,
        ForbiddenFailure() => messages.auth_errorForbidden,
        _ => messages.auth_errorUnknown,
      };
}
