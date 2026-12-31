import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../app/brand_mark.dart';
import '../data/models.dart';
import '../features/access/access_gate.dart';

class StudentShell extends StatefulWidget {
  const StudentShell({required this.location, required this.child, super.key});
  final String location;
  final Widget child;
  @override
  State<StudentShell> createState() => _StudentShellState();
}

class _StudentShellState extends State<StudentShell>
    with WidgetsBindingObserver {
  late Future<AccessState> _access;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) setState(_refresh);
  }

  void _refresh() => _access = repositoryForCurrentSession().accessState();
  int _index(String path) => path.startsWith('/explore')
      ? 1
      : path.startsWith('/saved')
      ? 2
      : path.startsWith('/profile')
      ? 3
      : 0;
  @override
  Widget build(BuildContext context) => FutureBuilder<AccessState>(
    future: _access,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const _ShellLoading();
      }
      if (snapshot.hasError) {
        return AccessProblem(
          onRetry: () => setState(_refresh),
          message:
              'We couldn’t confirm your current access. Your protected information remains hidden.',
        );
      }
      final access = snapshot.data!;
      if (access.restricted) return const RestrictedScreen();
      if (access.role != 'student') return const WebOnlyScreen();
      if (!access.hasAcademicProfile) {
        return const AccessStepCard(
          title: 'Finish academic onboarding',
          detail: 'Add your institution and academic details to continue.',
          action: 'Start onboarding',
          route: '/onboarding',
        );
      }
      if (!access.verified) {
        return const AccessStepCard(
          title: 'Student verification needed',
          detail:
              'Submit your student affiliation for reviewer approval before exploring opportunities.',
          action: 'View verification',
          route: '/verification',
        );
      }
      if (!access.profileComplete) {
        return const AccessStepCard(
          title: 'Complete your student profile',
          detail:
              'Add the remaining required details to unlock protected discovery.',
          action: 'Complete profile',
          route: '/profile/complete',
        );
      }
      return Scaffold(
        appBar: AppBar(
          automaticallyImplyLeading: false,
          title: const BrandMark(compact: true),
          actions: [
            IconButton(
              tooltip: 'Notifications',
              onPressed: () => context.push('/notifications'),
              icon: const Icon(Icons.notifications_none_rounded),
            ),
            IconButton(
              tooltip: 'More options',
              onPressed: () => context.push('/settings'),
              icon: const Icon(Icons.more_horiz_rounded),
            ),
          ],
        ),
        body: widget.child,
        bottomNavigationBar: NavigationBar(
          selectedIndex: _index(widget.location),
          onDestinationSelected: (index) => context.go(switch (index) {
            0 => '/home',
            1 => '/explore',
            2 => '/saved',
            _ => '/profile',
          }),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.home_outlined),
              selectedIcon: Icon(Icons.home_rounded),
              label: 'Home',
            ),
            NavigationDestination(
              icon: Icon(Icons.search_rounded),
              label: 'Explore',
            ),
            NavigationDestination(
              icon: Icon(Icons.bookmark_border_rounded),
              selectedIcon: Icon(Icons.bookmark_rounded),
              label: 'Saved',
            ),
            NavigationDestination(
              icon: Icon(Icons.person_outline_rounded),
              selectedIcon: Icon(Icons.person_rounded),
              label: 'Profile',
            ),
          ],
        ),
      );
    },
  );
}

class _ShellLoading extends StatelessWidget {
  const _ShellLoading();
  @override
  Widget build(BuildContext context) =>
      const Scaffold(body: Center(child: CircularProgressIndicator()));
}
