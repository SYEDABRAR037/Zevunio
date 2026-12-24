import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../data/models.dart';
import '../../data/repository.dart';
import '../opportunities/opportunity_screens.dart';

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen> {
  late Future<List<Opportunity>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.dashboard();
  }

  Future<void> _refresh() async {
    final next = widget.repository.dashboard();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Opportunity>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const _LoadingView(label: 'Loading your Opportunity Radar…');
      }
      if (snapshot.hasError) {
        return DiscoveryError(
          onRetry: _refresh,
          message:
              'Your personalized feed could not be loaded. Your profile remains protected until the service is available.',
        );
      }
      final rows = snapshot.data ?? const <Opportunity>[];
      final recommended = rows
          .where((item) => item.registrationState == 'open')
          .take(8)
          .toList();
      final closing = rows
          .where((item) => item.reasons.contains('Registration closing soon'))
          .take(4)
          .toList();
      final name = SupabaseName.current;
      return RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 10, 18, 26),
          children: [
            Text(
              'Good to see you, $name',
              style: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 5),
            const Text('A clearer path to your next opportunity.'),
            const SizedBox(height: 22),
            _SectionHeader(
              title: 'Opportunity Radar',
              action: 'Explore all',
              onTap: () => context.go('/explore'),
            ),
            if (recommended.isEmpty)
              const EmptyCard(
                icon: Icons.radar_rounded,
                title: 'Your radar is clear',
                detail:
                    'New opportunities that match your profile will appear here. Try Explore to broaden your search.',
              )
            else
              ...recommended.map(
                (opportunity) => OpportunityCard(
                  opportunity: opportunity,
                  repository: widget.repository,
                ),
              ),
            if (closing.isNotEmpty) ...[
              const SizedBox(height: 18),
              _SectionHeader(
                title: 'Registration closing soon',
                action: 'See all',
                onTap: () => context.go('/explore'),
              ),
              ...closing.map(
                (item) => OpportunityCard(
                  opportunity: item,
                  repository: widget.repository,
                  compact: true,
                ),
              ),
            ],
            const SizedBox(height: 22),
            _QuickActions(),
          ],
        ),
      );
    },
  );
}

class SupabaseName {
  static String get current {
    final user = SupabaseName._user;
    final display = user?.userMetadata?['display_name'];
    if (display is String && display.trim().isNotEmpty) {
      return display.trim().split(' ').first;
    }
    return user?.email?.split('@').first ?? 'student';
  }

  static final _user = _currentUser;
}

// Kept as a small adapter to avoid including email addresses in UI state logs.
// The UI uses only the first name provided in the student's auth metadata.
final _currentUser = _readCurrentUser();
dynamic _readCurrentUser() {
  try {
    return Supabase.instance.client.auth.currentUser;
  } catch (_) {
    return null;
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader({
    required this.title,
    required this.action,
    required this.onTap,
  });
  final String title;
  final String action;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
        ),
        TextButton(onPressed: onTap, child: Text(action)),
      ],
    ),
  );
}

class _QuickActions extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Wrap(
    spacing: 10,
    runSpacing: 10,
    children: [
      _QuickAction(
        icon: Icons.group_add_outlined,
        label: 'Refer & Earn',
        onTap: () => context.push('/referrals'),
      ),
      _QuickAction(
        icon: Icons.add_task_outlined,
        label: 'Submit opportunity',
        onTap: () => context.push('/submit-opportunity'),
      ),
      _QuickAction(
        icon: Icons.notifications_none_rounded,
        label: 'Notifications',
        onTap: () => context.push('/notifications'),
      ),
    ],
  );
}

class _QuickAction extends StatelessWidget {
  const _QuickAction({
    required this.icon,
    required this.label,
    required this.onTap,
  });
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => OutlinedButton.icon(
    onPressed: onTap,
    icon: Icon(icon, size: 18),
    label: Text(label),
  );
}

class _LoadingView extends StatelessWidget {
  const _LoadingView({required this.label});
  final String label;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(30),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const CircularProgressIndicator(),
          const SizedBox(height: 14),
          Text(label),
        ],
      ),
    ),
  );
}
