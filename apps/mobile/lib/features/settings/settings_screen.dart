import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/theme_controller.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Settings')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(
          'App preferences',
          style: Theme.of(
            context,
          ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        AnimatedBuilder(
          animation: appThemePreferences,
          builder: (context, _) => Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Appearance',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  SegmentedButton<ThemeMode>(
                    segments: const [
                      ButtonSegment(
                        value: ThemeMode.system,
                        label: Text('System'),
                        icon: Icon(Icons.brightness_auto_outlined),
                      ),
                      ButtonSegment(
                        value: ThemeMode.light,
                        label: Text('Light'),
                        icon: Icon(Icons.light_mode_outlined),
                      ),
                      ButtonSegment(
                        value: ThemeMode.dark,
                        label: Text('Dark'),
                        icon: Icon(Icons.dark_mode_outlined),
                      ),
                    ],
                    selected: {appThemePreferences.mode},
                    onSelectionChanged: (set) =>
                        appThemePreferences.setMode(set.first),
                  ),
                ],
              ),
            ),
          ),
        ),
        Card(
          child: ListTile(
            leading: const Icon(Icons.notifications_active_outlined),
            title: const Text('Notification preferences'),
            subtitle: const Text('Synchronized with your Zevunio account'),
            onTap: () => context.push('/settings/notifications'),
          ),
        ),
        Card(
          child: ListTile(
            leading: Icon(Icons.privacy_tip_outlined),
            title: const Text('Privacy and account'),
            subtitle: const Text(
              'Student profiles and media remain private in this pilot.',
            ),
            onTap: () => context.push('/settings/privacy'),
          ),
        ),
        Card(
          child: const ListTile(
            leading: Icon(Icons.help_outline_rounded),
            title: Text('Help and community guidelines'),
            subtitle: Text('Review the current web guidance before launch.'),
          ),
        ),
        Card(
          child: ListTile(
            leading: const Icon(Icons.info_outline),
            title: const Text('About Zevunio'),
            subtitle: const Text('Discover beyond your campus.'),
            trailing: const Text('Phase 8'),
          ),
        ),
        const SizedBox(height: 16),
        FilledButton.tonalIcon(
          onPressed: () async {
            await Supabase.instance.client.auth.signOut();
            if (context.mounted) context.go('/welcome');
          },
          icon: const Icon(Icons.logout),
          label: const Text('Sign out'),
        ),
        const Padding(
          padding: EdgeInsets.only(top: 18),
          child: Text(
            'Account deletion requests currently enter a review queue. Erasure processing, data-access exports, retention policy and store-specific requirements remain launch blockers.',
            style: TextStyle(fontSize: 12),
          ),
        ),
      ],
    ),
  );
}
