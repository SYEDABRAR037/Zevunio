import 'package:flutter/material.dart';

import 'theme.dart';

class BrandMark extends StatelessWidget {
  const BrandMark({super.key, this.compact = false});
  final bool compact;
  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Container(
        width: compact ? 34 : 42,
        height: compact ? 34 : 42,
        decoration: BoxDecoration(
          color: ZevunioColors.richJade,
          borderRadius: BorderRadius.circular(compact ? 11 : 14),
        ),
        child: const Center(
          child: Icon(Icons.explore_rounded, color: Colors.white),
        ),
      ),
      const SizedBox(width: 10),
      Flexible(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Zevunio',
              style: TextStyle(
                fontWeight: FontWeight.w900,
                letterSpacing: -.4,
                fontSize: 20,
              ),
            ),
            if (!compact)
              Text(
                'Discover beyond your campus.',
                style: TextStyle(
                  fontSize: 11,
                  color: Theme.of(context).colorScheme.onSurfaceVariant,
                ),
              ),
          ],
        ),
      ),
    ],
  );
}
