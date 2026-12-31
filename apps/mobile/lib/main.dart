import 'dart:async';

import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app/router.dart';
import 'app/brand_mark.dart';
import 'app/theme_controller.dart';
import 'app/theme.dart';
import 'config/app_config.dart';
import 'core/secure_session_storage.dart';
import 'data/repository.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  const config = AppConfig.fromBuild;
  final issue = config.configurationProblem;
  if (issue != null) {
    runApp(MobileConfigurationApp(message: issue));
    return;
  }

  await Supabase.initialize(
    url: config.supabaseUrl,
    publishableKey: config.publishableKey,
    debug: false,
    authOptions: FlutterAuthClientOptions(
      authFlowType: AuthFlowType.pkce,
      localStorage: SecureSessionStorage(),
      pkceAsyncStorage: SecureSessionStorage(namespace: 'zevunio.pkce'),
      detectSessionInUriPredicate: (uri) =>
          uri.scheme == 'zevunio-dev' &&
          uri.host == 'auth' &&
          uri.path == '/callback',
    ),
  );
  runApp(ZevunioMobileApp(config: config));
}

class ZevunioMobileApp extends StatefulWidget {
  const ZevunioMobileApp({required this.config, super.key});
  final AppConfig config;
  @override
  State<ZevunioMobileApp> createState() => _ZevunioMobileAppState();
}

class _ZevunioMobileAppState extends State<ZevunioMobileApp> {
  late final ZevunioRepository _repository = ZevunioRepository(
    Supabase.instance.client,
  );
  late final _router = createRouter(_repository);
  StreamSubscription<AuthState>? _authSubscription;

  @override
  void initState() {
    super.initState();
    appThemePreferences.load();
    _authSubscription = Supabase.instance.client.auth.onAuthStateChange.listen((
      state,
    ) {
      if (state.event == AuthChangeEvent.signedOut) {
        PaintingBinding.instance.imageCache.clear();
        PaintingBinding.instance.imageCache.clearLiveImages();
      }
    });
  }

  @override
  void dispose() {
    _authSubscription?.cancel();
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: appThemePreferences,
    builder: (context, _) => MaterialApp.router(
      title: 'Zevunio',
      debugShowCheckedModeBanner: false,
      theme: buildTheme(Brightness.light),
      darkTheme: buildTheme(Brightness.dark),
      themeMode: appThemePreferences.mode,
      routerConfig: _router,
    ),
  );
}

class MobileConfigurationApp extends StatelessWidget {
  const MobileConfigurationApp({required this.message, super.key});
  final String message;
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'Zevunio',
    theme: buildTheme(Brightness.light),
    home: Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const BrandMark(),
                  const SizedBox(height: 32),
                  Text(
                    'Connect a development backend',
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(message),
                  const SizedBox(height: 20),
                  const Text(
                    'Pass SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, ZEVUNIO_ENV and ZEVUNIO_SITE_ORIGIN using --dart-define. Never pass a Supabase secret key.',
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
