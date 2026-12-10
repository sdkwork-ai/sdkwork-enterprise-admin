import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_commons/sdkwork_enterprise_admin_flutter_mobile_commons.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';

import '../i18n/manifest.dart';

/// Attachment selection and upload presentation over injected host ports.
class FilesPage extends StatelessWidget {
  const FilesPage({required this.controller, super.key});

  final AttachmentUploadController controller;

  @override
  Widget build(BuildContext context) {
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
    return ListenableBuilder(
      listenable: controller,
      builder: (BuildContext context, Widget? child) =>
          switch (controller.state) {
            UploadIdleState() => AppStateView(
              kind: AppStateKind.empty,
              title: messages.files_emptyTitle,
              message: messages.files_emptyBody,
              onRetry: () => unawaited(controller.pickAndUpload()),
              retryLabel: messages.files_choose,
            ),
            UploadPickingState() => AppStateView(
              kind: AppStateKind.loading,
              title: messages.states_loadingTitle,
              message: messages.files_choose,
            ),
            UploadReadyState() => AppStateView(
              kind: AppStateKind.loading,
              title: messages.files_uploading,
              message: messages.files_subtitle,
              onRetry: controller.cancel,
              retryLabel: messages.files_cancel,
            ),
            UploadUploadingState(
              :final SelectedFile file,
              :final UploadProgress progress,
            ) =>
              AppPageBody(
                children: <Widget>[
                  AppContentCard(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: <Widget>[
                          Text(
                            file.fileName,
                            style: Theme.of(context).textTheme.titleMedium,
                          ),
                          const SizedBox(height: 8),
                          Text(
                            messages.files_progress.replaceAll(
                              '{progress}',
                              (progress.fraction * 100).round().toString(),
                            ),
                          ),
                          const SizedBox(height: 16),
                          LinearProgressIndicator(value: progress.fraction),
                          const SizedBox(height: 16),
                          OutlinedButton.icon(
                            onPressed: controller.cancel,
                            icon: const Icon(Icons.close_rounded),
                            label: Text(messages.files_cancel),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            UploadSuccessState(
              :final SelectedFile file,
              :final AttachmentUploadResult result,
            ) =>
              AppPageBody(
                children: <Widget>[
                  AppContentCard(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: <Widget>[
                          Text(
                            messages.files_successTitle,
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          const SizedBox(height: 8),
                          Text(file.fileName),
                          const SizedBox(height: 12),
                          SelectableText(
                            messages.files_successBody.replaceAll(
                              '{uri}',
                              result.driveUri,
                            ),
                          ),
                          const SizedBox(height: 20),
                          FilledButton.icon(
                            onPressed: () =>
                                unawaited(controller.pickAndUpload()),
                            icon: const Icon(Icons.add_rounded),
                            label: Text(messages.files_chooseAnother),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            UploadFailureState(
              :final SelectedFile? file,
              :final UploadViewFailureKind failure,
            ) =>
              _failureView(context, messages, controller, file, failure),
          },
    );
  }

  Widget _failureView(
    BuildContext context,
    ShellMessages messages,
    AttachmentUploadController controller,
    SelectedFile? file,
    UploadViewFailureKind failure,
  ) {
    final (AppStateKind kind, String title, String message) = switch (failure) {
      UploadViewFailureKind.permission => (
        AppStateKind.permission,
        messages.files_permissionTitle,
        messages.files_permissionBody,
      ),
      UploadViewFailureKind.offline => (
        AppStateKind.offline,
        messages.files_offlineTitle,
        messages.files_offlineBody,
      ),
      UploadViewFailureKind.rejected => (
        AppStateKind.error,
        messages.files_rejectedTitle,
        messages.files_rejectedBody,
      ),
      UploadViewFailureKind.unknown => (
        AppStateKind.unknown,
        messages.files_unknownTitle,
        messages.files_unknownBody,
      ),
    };
    return AppPageBody(
      children: <Widget>[
        if (file != null)
          AppContentCard(
            child: ListTile(
              leading: const Icon(Icons.insert_drive_file_outlined),
              title: Text(file.fileName),
              subtitle: Text('${file.sizeBytes} bytes'),
            ),
          ),
        AppContentCard(
          child: AppStateView(
            kind: kind,
            title: title,
            message: message,
            onRetry: () => unawaited(controller.retry()),
            retryLabel: messages.files_retry,
          ),
        ),
      ],
    );
  }
}
