import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../data/repository.dart';
import '../features/access/access_gate.dart';
import '../features/auth/auth_screens.dart';
import '../features/ambassadors/ambassador_repository.dart';
import '../features/ambassadors/campus_ambassador_screen.dart';
import '../config/app_config.dart';
import '../features/dashboard/dashboard_screen.dart';
import '../features/notifications/notification_screens.dart';
import '../features/opportunities/opportunity_screens.dart';
import '../features/opportunities/submission_screens.dart';
import '../features/onboarding/onboarding_screen.dart';
import '../features/profile/profile_screens.dart';
import '../features/referrals/referral_screen.dart';
import '../features/settings/settings_screen.dart';
import '../features/privacy/privacy_screen.dart';
import '../features/verification/verification_screen.dart';
import 'shell.dart';

class AuthRouterRefresh extends ChangeNotifier {
  bool passwordRecoveryActive = false;
  AuthRouterRefresh() {
    _subscription = Supabase.instance.client.auth.onAuthStateChange.listen((
      state,
    ) {
      if (state.event == AuthChangeEvent.passwordRecovery) {
        passwordRecoveryActive = true;
      }
      if (state.event == AuthChangeEvent.userUpdated ||
          state.event == AuthChangeEvent.signedOut) {
        passwordRecoveryActive = false;
      }
      notifyListeners();
    });
  }
  late final StreamSubscription<AuthState> _subscription;
  @override
  void dispose() {
    _subscription.cancel();
    super.dispose();
  }
}

GoRouter createRouter(ZevunioRepository repository) {
  final refresh = AuthRouterRefresh();
  return GoRouter(
    initialLocation: Supabase.instance.client.auth.currentSession == null
        ? '/welcome'
        : '/gate',
    refreshListenable: refresh,
    redirect: (context, state) {
      final authenticated =
          Supabase.instance.client.auth.currentSession != null;
      final path = state.uri.path;
      if (refresh.passwordRecoveryActive && path != '/reset-password') {
        if (!authenticated && (path == '/login' || path == '/welcome')) {
          // Leaving recovery for ordinary sign-in is safe and also handles a
          // just-cleared local session before the signedOut stream is handled.
          refresh.passwordRecoveryActive = false;
        } else {
          return '/reset-password';
        }
      }
      if (path == '/callback') {
        return authenticated ? '/gate' : '/welcome';
      }
      final authPath =
          path == '/welcome' ||
          path == '/login' ||
          path == '/signup' ||
          path == '/forgot-password' ||
          path == '/email-confirmation' ||
          path == '/reset-password';
      final publicTrackingEntry = path.startsWith('/g/');
      if (!authenticated && !authPath && !publicTrackingEntry) {
        return '/welcome';
      }
      if (authenticated &&
          (path == '/welcome' ||
              path == '/login' ||
              path == '/signup' ||
              path == '/email-confirmation' ||
              path == '/forgot-password')) {
        return '/gate';
      }
      return null;
    },
    routes: [
      GoRoute(path: '/welcome', builder: (_, _) => const WelcomeScreen()),
      GoRoute(
        path: '/login',
        builder: (_, _) => const AuthScreen(mode: AuthMode.login),
      ),
      GoRoute(
        path: '/signup',
        builder: (_, state) {
          final extra = state.extra is Map
              ? Map<String, dynamic>.from(state.extra as Map)
              : const <String, dynamic>{};
          return AuthScreen(
            mode: AuthMode.signup,
            referralCode:
                state.uri.queryParameters['ref'] ?? extra['ref'] as String?,
            trackingCode:
                state.uri.queryParameters['ambassador'] ??
                extra['ambassador'] as String?,
          );
        },
      ),
      GoRoute(
        path: '/g/:code',
        builder: (_, state) => CampusAmbassadorTrackingEntry(
          repository: AmbassadorRepository(
            repository.client,
            AppConfig.fromBuild,
          ),
          code: state.pathParameters['code'] ?? '',
        ),
      ),
      GoRoute(
        path: '/forgot-password',
        builder: (_, _) => const AuthScreen(mode: AuthMode.forgot),
      ),
      GoRoute(
        path: '/email-confirmation',
        builder: (_, state) {
          final extra = state.extra is Map
              ? Map<String, dynamic>.from(state.extra as Map)
              : const <String, dynamic>{};
          return EmailConfirmationScreen(
            email: extra['email'] as String? ?? '',
            referralCode: extra['ref'] as String? ?? '',
          );
        },
      ),
      GoRoute(
        path: '/reset-password',
        builder: (_, _) => const ResetPasswordScreen(),
      ),
      GoRoute(
        path: '/callback',
        redirect: (_, _) {
          if (refresh.passwordRecoveryActive) return '/reset-password';
          return Supabase.instance.client.auth.currentSession == null
              ? '/welcome'
              : '/gate';
        },
        builder: (_, _) =>
            const Scaffold(body: Center(child: CircularProgressIndicator())),
      ),
      GoRoute(
        path: '/gate',
        builder: (_, _) => AccessGate(repository: repository),
      ),
      GoRoute(
        path: '/verification',
        builder: (_, _) => VerificationScreen(repository: repository),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (_, _) => OnboardingScreen(repository: repository),
      ),
      GoRoute(
        path: '/profile/complete',
        builder: (_, _) => ProfileCompletionScreen(repository: repository),
      ),
      GoRoute(path: '/restricted', builder: (_, _) => const RestrictedScreen()),
      GoRoute(path: '/web-only', builder: (_, _) => const WebOnlyScreen()),
      ShellRoute(
        builder: (context, state, child) =>
            StudentShell(location: state.uri.path, child: child),
        routes: [
          GoRoute(
            path: '/home',
            builder: (_, _) => DashboardScreen(repository: repository),
          ),
          GoRoute(
            path: '/explore',
            builder: (_, _) => ExploreScreen(repository: repository),
          ),
          GoRoute(
            path: '/saved',
            builder: (_, _) => SavedScreen(repository: repository),
          ),
          GoRoute(
            path: '/profile',
            builder: (_, _) => ProfileScreen(repository: repository),
          ),
          GoRoute(
            path: '/ambassadors',
            builder: (_, _) => CampusAmbassadorScreen(
              repository: AmbassadorRepository(
                repository.client,
                AppConfig.fromBuild,
              ),
            ),
          ),
        ],
      ),
      GoRoute(
        path: '/opportunities/:id',
        builder: (_, state) => OpportunityDetailScreen(
          repository: repository,
          id: state.pathParameters['id']!,
        ),
      ),
      GoRoute(
        path: '/notifications',
        builder: (_, _) => NotificationScreen(repository: repository),
      ),
      GoRoute(
        path: '/settings/notifications',
        builder: (_, _) =>
            NotificationPreferencesScreen(repository: repository),
      ),
      GoRoute(
        path: '/referrals',
        builder: (_, _) => ReferralScreen(repository: repository),
      ),
      GoRoute(
        path: '/points',
        builder: (_, _) => PointsHistoryScreen(repository: repository),
      ),
      GoRoute(
        path: '/submit-opportunity',
        builder: (_, _) => OpportunitySubmissionScreen(repository: repository),
      ),
      GoRoute(
        path: '/my-submissions',
        builder: (_, _) => MySubmissionsScreen(repository: repository),
      ),
      GoRoute(path: '/settings', builder: (_, _) => SettingsScreen()),
      GoRoute(
        path: '/settings/privacy',
        builder: (_, _) => PrivacyScreen(
          repository: SupabasePrivacyRequestRepository(repository.client),
          accountEmail: repository.client.auth.currentUser?.email,
        ),
      ),
    ],
  );
}
