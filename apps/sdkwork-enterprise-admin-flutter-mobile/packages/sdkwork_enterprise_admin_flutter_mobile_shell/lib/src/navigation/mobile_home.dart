import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_core/sdkwork_enterprise_admin_flutter_mobile_core.dart';
import 'package:sdkwork_enterprise_admin_flutter_mobile_drive/sdkwork_enterprise_admin_flutter_mobile_drive.dart';

import '../i18n/manifest.dart';
import '../pages/components_page.dart';
import '../pages/files_page.dart';
import '../pages/overview_page.dart';

/// Authenticated mobile navigation with three tab roots.
class MobileHome extends StatefulWidget {
  const MobileHome({
    required this.picker,
    required this.session,
    required this.overview,
    required this.uploader,
    required this.uploadReferences,
    required this.componentRegistry,
    this.initialTab = 0,
    super.key,
  });

  final FilePickerPort picker;
  final EnterpriseAdminSessionService session;

  /// Token-free session/runtime projection passed down by the auth gate.
  final SessionOverview? overview;

  final AttachmentUploader uploader;
  final UploadReferenceStore uploadReferences;
  final EnterpriseAdminComponentRegistry componentRegistry;
  final int initialTab;

  @override
  State<MobileHome> createState() => _MobileHomeState();
}

class _MobileHomeState extends State<MobileHome> {
  late int _index = widget.initialTab.clamp(0, 2);
  late final Set<int> _visitedTabs = <int>{_index};
  late final AttachmentUploadController _uploadController =
      AttachmentUploadController(
        picker: widget.picker,
        uploader: widget.uploader,
        uploadReferences: widget.uploadReferences,
      );
  bool _loggingOut = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      unawaited(_uploadController.initialize());
    });
  }

  @override
  void dispose() {
    _uploadController.dispose();
    super.dispose();
  }

  Future<void> _logout() async {
    if (_loggingOut) return;
    setState(() => _loggingOut = true);
    _uploadController.clearSensitiveState();
    try {
      await widget.session.logout();
    } catch (_) {
      if (!mounted) return;
      final ShellMessages messages = EnterpriseAdminLocalizations.of(
        context,
      ).messages;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(messages.states_unknownBody)));
    } finally {
      if (mounted) setState(() => _loggingOut = false);
    }
  }

  void _selectTab(int index) {
    if (_index == index) return;
    setState(() {
      _index = index;
      _visitedTabs.add(index);
    });
  }

  Widget _buildTab(int index) {
    return switch (index) {
      0 => OverviewPage(
          overview: widget.overview,
          onOpenComponents: () => _selectTab(1),
          onOpenFiles: () => _selectTab(2),
        ),
      1 => ComponentsPage(registry: widget.componentRegistry),
      _ => FilesPage(controller: _uploadController),
    };
  }

  @override
  Widget build(BuildContext context) {
    final ShellMessages messages = EnterpriseAdminLocalizations.of(
      context,
    ).messages;
    final List<Widget> pages = List<Widget>.generate(
      3,
      (int index) => _visitedTabs.contains(index)
          ? _buildTab(index)
          : const SizedBox.shrink(),
    );
    return Scaffold(
      appBar: AppBar(
        title: Text(switch (_index) {
          0 => messages.overview_title,
          1 => messages.components_title,
          _ => messages.files_title,
        }),
        actions: <Widget>[
          IconButton(
            tooltip: messages.overview_logout,
            onPressed: _loggingOut ? null : () => unawaited(_logout()),
            icon: _loggingOut
                ? const SizedBox(
                    width: 20,
                    height: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.logout_rounded),
          ),
        ],
      ),
      body: SafeArea(
        child: IndexedStack(index: _index, children: pages),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: _selectTab,
        destinations: <Widget>[
          NavigationDestination(
            icon: const Icon(Icons.dashboard_outlined),
            selectedIcon: const Icon(Icons.dashboard_rounded),
            label: messages.navigation_overview,
          ),
          NavigationDestination(
            icon: const Icon(Icons.widgets_outlined),
            selectedIcon: const Icon(Icons.widgets_rounded),
            label: messages.navigation_components,
          ),
          NavigationDestination(
            icon: const Icon(Icons.folder_outlined),
            selectedIcon: const Icon(Icons.folder_rounded),
            label: messages.navigation_files,
          ),
        ],
      ),
    );
  }
}
