import 'package:material_ui/material_ui.dart';

/// Full-bleed content card whose children own their internal inset.
class AppContentCard extends StatelessWidget {
  const AppContentCard({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context) => Card(child: child);
}
