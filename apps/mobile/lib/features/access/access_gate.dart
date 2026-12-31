import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/brand_mark.dart';
import '../../data/models.dart';
import '../../data/repository.dart';

ZevunioRepository repositoryForCurrentSession() =>
    ZevunioRepository(Supabase.instance.client);

class AccessGate extends StatefulWidget {
  const AccessGate({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<AccessGate> createState() => _AccessGateState();
}

class _AccessGateState extends State<AccessGate> {
  late Future<AccessState> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.accessState();
  }

  void _retry() => setState(() => _future = widget.repository.accessState());
  @override
  Widget build(BuildContext context) {
    return FutureBuilder<AccessState>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(
            body: Center(child: CircularProgressIndicator()),
          );
        }
        if (snapshot.hasError) {
          return AccessProblem(
            onRetry: _retry,
            message:
                'We couldn’t confirm your current account status. Try again while connected.',
          );
        }
        final access = snapshot.data!;
        if (access.restricted) return const RestrictedScreen();
        if (access.role == 'administrator' ||
            access.role == 'moderator' ||
            access.role == 'organiser') {
          return const WebOnlyScreen();
        }
        if (access.role != 'student') return const WebOnlyScreen();
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (!mounted) return;
          final path = !access.hasAcademicProfile
              ? '/onboarding'
              : !access.verified
              ? '/verification'
              : !access.profileComplete
              ? '/profile/complete'
              : '/home';
          if (GoRouterState.of(context).uri.path != path) context.go(path);
        });
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      },
    );
  }
}

class AccessStepCard extends StatelessWidget {
  const AccessStepCard({
    required this.title,
    required this.detail,
    required this.action,
    required this.route,
    super.key,
  });
  final String title;
  final String detail;
  final String action;
  final String route;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(26),
          child: Card(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const BrandMark(),
                  const SizedBox(height: 26),
                  Text(
                    title,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Text(detail),
                  const SizedBox(height: 22),
                  FilledButton(
                    onPressed: () => context.go(route),
                    child: Text(action),
                  ),
                  const SizedBox(height: 8),
                  TextButton(
                    onPressed: () => context.go('/verification'),
                    child: const Text('Check account status'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class AccessProblem extends StatelessWidget {
  const AccessProblem({
    required this.onRetry,
    required this.message,
    super.key,
  });
  final VoidCallback onRetry;
  final String message;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.cloud_off_outlined, size: 38),
            const SizedBox(height: 14),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Try again'),
            ),
            TextButton(
              onPressed: () => Supabase.instance.client.auth.signOut(),
              child: const Text('Sign out'),
            ),
          ],
        ),
      ),
    ),
  );
}

class RestrictedScreen extends StatelessWidget {
  const RestrictedScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(26),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const BrandMark(),
              const SizedBox(height: 26),
              Text(
                'Account access is limited',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 10),
              const Text(
                'Your current account status does not allow protected student access. Review the status on Zevunio web or contact support.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: () => context.go('/settings'),
                child: const Text('Account settings'),
              ),
              TextButton(
                onPressed: () => Supabase.instance.client.auth.signOut(),
                child: const Text('Sign out'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class WebOnlyScreen extends StatelessWidget {
  const WebOnlyScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(26),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const BrandMark(),
              const SizedBox(height: 26),
              Text(
                'Your workspace is on Zevunio web',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 10),
              const Text(
                'This mobile app currently provides the student experience. Organiser and administrative workspaces remain available on the web.',
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 20),
              OutlinedButton(
                onPressed: () => context.go('/settings'),
                child: const Text('Account settings'),
              ),
              TextButton(
                onPressed: () => Supabase.instance.client.auth.signOut(),
                child: const Text('Sign out'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}
