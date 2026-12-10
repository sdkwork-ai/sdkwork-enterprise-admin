import 'package:material_ui/material_ui.dart';

/// Full-width page body with vertical-only outer spacing.
///
/// Cards and list surfaces therefore span the viewport width; inner surfaces
/// own their content inset instead of a shared horizontal page gutter.
class AppPageBody extends StatelessWidget {
  const AppPageBody({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.symmetric(vertical: 16),
      children: <Widget>[
        for (int index = 0; index < children.length; index++) ...<Widget>[
          if (index > 0) const SizedBox(height: 12),
          children[index],
        ],
      ],
    );
  }
}
