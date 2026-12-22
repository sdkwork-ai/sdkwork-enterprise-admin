import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';

import '../controllers/login_controller.dart';
import '../i18n/manifest.dart';

/// Login-context continuation for an explicitly offered organization or the
/// tenant-global personal lane. No choice is selected implicitly.
class OrganizationSelectionPage extends StatefulWidget {
  const OrganizationSelectionPage({required this.controller, super.key});

  final LoginController controller;

  @override
  State<OrganizationSelectionPage> createState() =>
      _OrganizationSelectionPageState();
}

class _OrganizationSelectionPageState extends State<OrganizationSelectionPage> {
  String? _selectedOrganizationId;

  Future<void> _continue() async {
    final String? organizationId = _selectedOrganizationId;
    if (organizationId == null) return;
    FocusScope.of(context).unfocus();
    await widget.controller.continueWithOrganization(organizationId);
  }

  Future<void> _back() => widget.controller.cancelOrganizationSelection();

  Future<void> _continuePersonal() async {
    FocusScope.of(context).unfocus();
    await widget.controller.continueWithPersonal();
  }

  @override
  Widget build(BuildContext context) {
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
    final bool allowPersonalLogin =
        widget.controller.accountScopePolicy?.personalLoginEnabled ?? true;
    return Scaffold(
      appBar: AppBar(title: Text(messages.auth_organizationSelectionTitle)),
      body: ListenableBuilder(
        listenable: widget.controller,
        builder: (BuildContext context, Widget? child) {
          final List<LoginContextOrganizationChoice> choices =
              widget.controller.organizationChoices;
          final bool busy = widget.controller.busy;
          final SessionFailure? failure = widget.controller.failure;
          return AppPageBody(
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    Text(
                      messages.auth_organizationSelectionBody,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    Text(
                      messages.auth_organizationSelectionInstruction,
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                    if (busy) ...<Widget>[
                      const SizedBox(height: 20),
                      const LinearProgressIndicator(),
                      const SizedBox(height: 8),
                      Text(
                        messages.auth_organizationSelectionContinuing,
                        textAlign: TextAlign.center,
                      ),
                    ],
                    if (choices.isEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 20),
                        child: AppInlineMessage(
                          kind: AppStateKind.empty,
                          title: messages.auth_organizationSelectionEmptyTitle,
                          message: messages.auth_organizationSelectionEmptyBody,
                        ),
                      )
                    else
                      Padding(
                        padding: const EdgeInsets.only(top: 12),
                        child: RadioGroup<String>(
                          groupValue: _selectedOrganizationId,
                          onChanged: (String? value) {
                            if (!busy) {
                              setState(() => _selectedOrganizationId = value);
                            }
                          },
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: <Widget>[
                              for (final LoginContextOrganizationChoice choice
                                  in choices)
                                RadioListTile<String>(
                                  key: ValueKey<String>(choice.organizationId),
                                  value: choice.organizationId,
                                  enabled: !busy,
                                  title: Text(choice.label),
                                  subtitle: Text(choice.organizationId),
                                  contentPadding: EdgeInsets.zero,
                                ),
                            ],
                          ),
                        ),
                      ),
                    if (failure case final SessionFailure error?) ...<Widget>[
                      const SizedBox(height: 16),
                      AppInlineMessage(
                        kind: error == SessionFailure.offline
                            ? AppStateKind.offline
                            : error == SessionFailure.forbidden
                            ? AppStateKind.permission
                            : AppStateKind.error,
                        title: messages.states_errorTitle,
                        message: _failureMessage(messages, error),
                        actionLabel: messages.states_retry,
                        onAction: busy || _selectedOrganizationId == null
                            ? null
                            : () => unawaited(_continue()),
                      ),
                    ],
                    if (choices.isNotEmpty) ...<Widget>[
                      const SizedBox(height: 20),
                      FilledButton.icon(
                        onPressed: busy || _selectedOrganizationId == null
                            ? null
                            : () => unawaited(_continue()),
                        icon: busy
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.business_rounded),
                        label: Text(
                          messages.auth_organizationSelectionContinue,
                        ),
                      ),
                    ],
                    if (allowPersonalLogin) ...<Widget>[
                      const SizedBox(height: 12),
                      OutlinedButton.icon(
                        onPressed: busy
                            ? null
                            : () => unawaited(_continuePersonal()),
                        icon: const Icon(Icons.person_outline_rounded),
                        label: Text(
                          messages.auth_organizationSelectionPersonal,
                        ),
                      ),
                    ],
                    const SizedBox(height: 12),
                    OutlinedButton(
                      onPressed: busy ? null : () => unawaited(_back()),
                      child: Text(messages.auth_organizationSelectionBack),
                    ),
                  ],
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
        OfflineFailure() => messages.auth_errorOffline,
        OrganizationRequiredFailure() => messages.auth_errorOrganizationRequired,
        ForbiddenFailure() => messages.auth_errorForbidden,
        UnauthenticatedFailure() => messages.auth_organizationSelectionExpired,
        InvalidResponseFailure() => messages.auth_organizationSelectionInvalid,
        _ => messages.auth_errorUnknown,
      };
}
