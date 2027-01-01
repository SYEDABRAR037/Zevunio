import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/brand_mark.dart';
import '../../app/theme.dart';
import '../../config/app_config.dart';

const _emailPattern = r'^[^\s@]+@[^\s@]+\.[^\s@]+$';
const _qaMailpitPort = String.fromEnvironment(
  'ZEVUNIO_QA_MAILPIT_PORT',
  defaultValue: '56324',
);
final RegExp _validEmail = RegExp(_emailPattern);
final RegExp _strongPassword = RegExp(
  r'^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{12,}$',
);

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: Padding(
              padding: const EdgeInsets.all(28),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const BrandHero(),
                  const SizedBox(height: 42),
                  Text(
                    'Your campus is just the beginning.',
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                      height: 1.08,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    'Find student opportunities that fit your interests and verified academic profile, all in one place.',
                    style: Theme.of(context).textTheme.bodyLarge?.copyWith(
                      height: 1.55,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 30),
                  FilledButton.icon(
                    onPressed: () => context.go('/login'),
                    icon: const Icon(Icons.login),
                    label: const Text('Sign in'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(54),
                    ),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: () => context.go('/signup'),
                    icon: const Icon(Icons.person_add_alt_1),
                    label: const Text('Create student account'),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(52),
                    ),
                  ),
                  const SizedBox(height: 24),
                  const _TrustNote(),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class BrandHero extends StatelessWidget {
  const BrandHero({super.key});
  @override
  Widget build(BuildContext context) => const BrandMark();
}

class AuthScreen extends StatefulWidget {
  const AuthScreen({
    required this.mode,
    this.referralCode,
    this.trackingCode,
    super.key,
  });
  final AuthMode mode;
  final String? referralCode;
  final String? trackingCode;
  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

enum AuthMode { login, signup, forgot }

class _AuthScreenState extends State<AuthScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  final _referral = TextEditingController();
  final _ambassadorTracking = TextEditingController();
  bool _pending = false;
  bool _hidePassword = true;
  String? _error;
  String? _message;

  @override
  void initState() {
    super.initState();
    _referral.text = widget.referralCode ?? '';
    _ambassadorTracking.text = widget.trackingCode ?? '';
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    _referral.dispose();
    _ambassadorTracking.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_pending || !_form.currentState!.validate()) return;
    setState(() {
      _pending = true;
      _error = null;
      _message = null;
    });
    final auth = Supabase.instance.client.auth;
    final email = _email.text.trim().toLowerCase();
    try {
      if (widget.mode == AuthMode.login) {
        await auth.signInWithPassword(email: email, password: _password.text);
        if (mounted) context.go('/gate');
      } else if (widget.mode == AuthMode.signup) {
        final referral = _referral.text.trim().toUpperCase();
        final ambassadorTracking = _ambassadorTracking.text
            .trim()
            .toLowerCase();
        await auth.signUp(
          email: email,
          password: _password.text,
          data: {
            'display_name': _name.text.trim(),
            if (RegExp(r'^ZEV-[A-F0-9]{16}$').hasMatch(referral))
              'zevunio_referral_code': referral,
            if (RegExp(r'^[a-f0-9]{36}$').hasMatch(ambassadorTracking))
              'zevunio_ambassador_tracking_code': ambassadorTracking,
          },
          emailRedirectTo: AppConfig.fromBuild.authCallback,
        );
        if (mounted) {
          context.go(
            '/email-confirmation',
            extra: {'email': email, 'ref': referral},
          );
        }
      } else {
        await auth.resetPasswordForEmail(
          email,
          redirectTo: AppConfig.fromBuild.authCallback,
        );
        if (mounted) {
          setState(
            () => _message =
                'If an account uses this address, reset instructions will arrive shortly.',
          );
        }
      }
    } on AuthException {
      if (mounted) {
        setState(
          () => _error = widget.mode == AuthMode.login
              ? 'We couldn’t sign you in. Check your email and password, then try again.'
              : widget.mode == AuthMode.signup
              ? 'We couldn’t start your sign-up request right now. Please try again shortly.'
              : 'We couldn’t send that request right now. Please try again shortly.',
        );
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'We couldn’t complete that request. Check your connection and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _pending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final title = switch (widget.mode) {
      AuthMode.login => 'Welcome back',
      AuthMode.signup => 'Create your account',
      AuthMode.forgot => 'Reset your password',
    };
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => context.go('/welcome'),
          icon: const Icon(Icons.arrow_back),
        ),
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 8, 24, 28),
                child: Form(
                  key: _form,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const BrandMark(),
                      const SizedBox(height: 34),
                      Text(
                        title,
                        style: Theme.of(context).textTheme.headlineMedium
                            ?.copyWith(fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        widget.mode == AuthMode.signup
                            ? 'Student accounts are verified before opportunity access.'
                            : widget.mode == AuthMode.login
                            ? 'Sign in to continue your Zevunio journey.'
                            : 'We’ll send a secure reset link if the account is eligible.',
                      ),
                      const SizedBox(height: 24),
                      if (widget.mode == AuthMode.signup) ...[
                        TextFormField(
                          controller: _name,
                          textCapitalization: TextCapitalization.words,
                          autofillHints: const [AutofillHints.name],
                          decoration: const InputDecoration(
                            labelText: 'Full name',
                            prefixIcon: Icon(Icons.person_outline),
                          ),
                          validator: (value) => (value?.trim().length ?? 0) < 2
                              ? 'Enter your name using at least two characters.'
                              : null,
                        ),
                        const SizedBox(height: 14),
                      ],
                      TextFormField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        autofillHints: const [AutofillHints.email],
                        decoration: const InputDecoration(
                          labelText: 'Email address',
                          prefixIcon: Icon(Icons.mail_outline),
                        ),
                        validator: (value) =>
                            !_validEmail.hasMatch((value ?? '').trim())
                            ? 'Enter a valid email address.'
                            : null,
                      ),
                      if (widget.mode != AuthMode.forgot) ...[
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _password,
                          obscureText: _hidePassword,
                          autofillHints: widget.mode == AuthMode.login
                              ? const [AutofillHints.password]
                              : const [AutofillHints.newPassword],
                          decoration: InputDecoration(
                            labelText: 'Password',
                            prefixIcon: const Icon(Icons.lock_outline),
                            suffixIcon: IconButton(
                              tooltip: _hidePassword
                                  ? 'Show password'
                                  : 'Hide password',
                              onPressed: () => setState(
                                () => _hidePassword = !_hidePassword,
                              ),
                              icon: Icon(
                                _hidePassword
                                    ? Icons.visibility_outlined
                                    : Icons.visibility_off_outlined,
                              ),
                            ),
                          ),
                          validator: (value) =>
                              widget.mode == AuthMode.signup &&
                                  !_strongPassword.hasMatch(value ?? '')
                              ? 'Use at least 12 characters with upper, lower and a number.'
                              : (value?.isEmpty ?? true)
                              ? 'Enter your password.'
                              : null,
                        ),
                      ],
                      if (widget.mode == AuthMode.signup) ...[
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _confirm,
                          obscureText: _hidePassword,
                          decoration: const InputDecoration(
                            labelText: 'Confirm password',
                            prefixIcon: Icon(Icons.lock_reset_outlined),
                          ),
                          validator: (value) => value != _password.text
                              ? 'The passwords don’t match.'
                              : null,
                        ),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _referral,
                          textCapitalization: TextCapitalization.characters,
                          maxLength: 20,
                          decoration: const InputDecoration(
                            labelText: 'Student referral code (optional)',
                            helperText:
                                'The server checks this code during signup.',
                            prefixIcon: Icon(Icons.group_add_outlined),
                          ),
                          validator: (value) {
                            final code = (value ?? '').trim();
                            return code.isNotEmpty &&
                                    !RegExp(
                                      r'^ZEV-[A-F0-9]{16}$',
                                      caseSensitive: false,
                                    ).hasMatch(code)
                                ? 'Enter a valid Zevunio referral code or clear this field.'
                                : null;
                          },
                        ),
                        const SizedBox(height: 12),
                        TextFormField(
                          controller: _ambassadorTracking,
                          maxLength: 36,
                          autocorrect: false,
                          enableSuggestions: false,
                          decoration: const InputDecoration(
                            labelText:
                                'Campus Ambassador invitation (optional)',
                            helperText:
                                'Use the code from a Zevunio invitation link. It is revalidated by the server.',
                            prefixIcon: Icon(Icons.campaign_outlined),
                          ),
                          validator: (value) {
                            final code = (value ?? '').trim();
                            return code.isNotEmpty &&
                                    !RegExp(r'^[a-f0-9]{36}$').hasMatch(code)
                                ? 'Enter a valid invitation code or clear this field.'
                                : null;
                          },
                        ),
                        const SizedBox(height: 14),
                        const _TrustNote(),
                      ],
                      if (widget.mode == AuthMode.login)
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(
                            onPressed: () => context.go('/forgot-password'),
                            child: const Text('Forgot password?'),
                          ),
                        ),
                      if (_error != null)
                        _FeedbackBox(text: _error!, error: true),
                      if (_message != null)
                        _FeedbackBox(text: _message!, error: false),
                      const SizedBox(height: 12),
                      FilledButton(
                        onPressed: _pending ? null : _submit,
                        child: _pending
                            ? const SizedBox.square(
                                dimension: 22,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : Text(switch (widget.mode) {
                                AuthMode.login => 'Sign in',
                                AuthMode.signup => 'Create account',
                                AuthMode.forgot => 'Send reset instructions',
                              }),
                      ),
                      if (widget.mode == AuthMode.login)
                        TextButton(
                          onPressed: () => context.go('/signup'),
                          child: const Text('New to Zevunio? Create account'),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class EmailConfirmationScreen extends StatefulWidget {
  const EmailConfirmationScreen({
    required this.email,
    required this.referralCode,
    super.key,
  });
  final String email;
  final String referralCode;
  @override
  State<EmailConfirmationScreen> createState() =>
      _EmailConfirmationScreenState();
}

class _EmailConfirmationScreenState extends State<EmailConfirmationScreen> {
  int _seconds = 0;
  Timer? _timer;
  bool _sending = false;
  String? _status;
  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _resend() async {
    if (_sending || _seconds > 0) return;
    setState(() {
      _sending = true;
      _status = null;
    });
    try {
      await Supabase.instance.client.auth.resend(
        type: OtpType.signup,
        email: widget.email,
        emailRedirectTo: AppConfig.fromBuild.authCallback,
      );
      if (mounted) {
        setState(() {
          _status =
              'If a confirmation is available for this address, it will arrive shortly.';
        });
      }
    } on AuthException {
      if (mounted) {
        setState(
          () => _status =
              'If a confirmation is available for this address, it will arrive shortly.',
        );
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _status =
              'We couldn’t send that request. Please try again when connected.',
        );
      }
    } finally {
      if (mounted) {
        _timer?.cancel();
        setState(() {
          _sending = false;
          _seconds = 60;
        });
        _timer = Timer.periodic(const Duration(seconds: 1), (timer) {
          if (!mounted) return;
          if (_seconds <= 1) {
            timer.cancel();
            setState(() => _seconds = 0);
          } else {
            setState(() => _seconds--);
          }
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      leading: IconButton(
        tooltip: 'Back to sign in',
        onPressed: () => context.go('/login'),
        icon: const Icon(Icons.arrow_back),
      ),
    ),
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: Padding(
              padding: const EdgeInsets.all(26),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const BrandMark(),
                  const SizedBox(height: 42),
                  Container(
                    width: 66,
                    height: 66,
                    decoration: BoxDecoration(
                      color: ZevunioColors.richJade.withValues(alpha: .12),
                      borderRadius: BorderRadius.circular(22),
                    ),
                    child: const Icon(
                      Icons.mark_email_read_outlined,
                      color: ZevunioColors.richJade,
                      size: 34,
                    ),
                  ),
                  const SizedBox(height: 22),
                  Text(
                    'Check your email.',
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'If your request can continue, confirmation instructions will be sent to this address. Open the link on this device to finish setting up your account.',
                  ),
                  const SizedBox(height: 14),
                  SelectableText(
                    widget.email,
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 18),
                  const Text(
                    'If you don’t see it, check your spam or junk folder. You can correct the email address by returning to sign up.',
                  ),
                  const SizedBox(height: 22),
                  if (_status != null)
                    _FeedbackBox(
                      text: _status!,
                      error: _status!.startsWith('We couldn’t'),
                    ),
                  FilledButton(
                    onPressed: _sending || _seconds > 0 ? null : _resend,
                    child: Text(
                      _sending
                          ? 'Sending…'
                          : _seconds > 0
                          ? 'Resend in ${_seconds}s'
                          : 'Resend confirmation email',
                    ),
                  ),
                  OutlinedButton(
                    onPressed: () => context.go(
                      '/signup',
                      extra: {'ref': widget.referralCode},
                    ),
                    child: const Text('Correct email address'),
                  ),
                  TextButton(
                    onPressed: () => context.go('/login'),
                    child: const Text('Back to sign in'),
                  ),
                  if (AppConfig.fromBuild.environment == 'local' ||
                      AppConfig.fromBuild.environment == 'qa')
                    const _MailpitHint(),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

class _MailpitHint extends StatelessWidget {
  const _MailpitHint();
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.developer_mode_outlined),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              'Local development only: open Mailpit in a browser at the development host on port $_qaMailpitPort (isolated QA) or 54324 (regular local).',
            ),
          ),
        ],
      ),
    ),
  );
}

class ResetPasswordScreen extends StatefulWidget {
  const ResetPasswordScreen({super.key});
  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _pending = false;
  bool _hide = true;
  String? _error;
  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_strongPassword.hasMatch(_password.text) ||
        _password.text != _confirm.text) {
      setState(
        () => _error =
            'Use a matching password of at least 12 characters with upper, lower and a number.',
      );
      return;
    }
    setState(() {
      _pending = true;
      _error = null;
    });
    try {
      await Supabase.instance.client.auth.updateUser(
        UserAttributes(password: _password.text),
      );
      if (mounted) {
        // Supabase clears the in-memory session before awaiting secure storage
        // and remote revocation. Navigate once cleanup starts so a slow
        // platform channel cannot strand the reset form.
        final signOutRequest = Supabase.instance.client.auth.signOut();
        context.go('/login');
        try {
          await signOutRequest.timeout(const Duration(seconds: 8));
        } on AuthException {
          // A remote revocation error must not strand the user after the
          // password has changed and local cleanup has started.
        } on TimeoutException {
          // Keep reset completion bounded if secure storage or Auth stalls.
        }
      }
    } on AuthException {
      if (mounted) {
        setState(
          () => _error =
              'This reset link is invalid or expired. Request another reset link.',
        );
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'Password update failed. Check your connection and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _pending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(),
    body: SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const BrandMark(),
                const SizedBox(height: 30),
                Text(
                  'Choose a new password',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 18),
                TextField(
                  controller: _password,
                  obscureText: _hide,
                  decoration: InputDecoration(
                    labelText: 'New password',
                    suffixIcon: IconButton(
                      onPressed: () => setState(() => _hide = !_hide),
                      icon: const Icon(Icons.visibility_outlined),
                    ),
                  ),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _confirm,
                  obscureText: _hide,
                  decoration: const InputDecoration(
                    labelText: 'Confirm password',
                  ),
                ),
                if (_error != null) _FeedbackBox(text: _error!, error: true),
                const SizedBox(height: 18),
                FilledButton(
                  onPressed: _pending ? null : _save,
                  child: Text(_pending ? 'Saving…' : 'Update password'),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class _FeedbackBox extends StatelessWidget {
  const _FeedbackBox({required this.text, this.error = false});
  final String text;
  final bool error;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      margin: const EdgeInsets.only(top: 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: error ? const Color(0xFFFFF1F2) : const Color(0xFFEAF8F2),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: error ? const Color(0xFFFECACA) : const Color(0xFFB7E7D4),
        ),
      ),
      child: Text(
        text,
        style: TextStyle(
          color: error ? const Color(0xFF9F1239) : const Color(0xFF116149),
        ),
      ),
    ),
  );
}

class _TrustNote extends StatelessWidget {
  const _TrustNote();
  @override
  Widget build(BuildContext context) => const Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Icon(
        Icons.verified_user_outlined,
        size: 18,
        color: ZevunioColors.richJade,
      ),
      SizedBox(width: 8),
      Expanded(
        child: Text(
          'Student opportunities unlock after email confirmation, affiliation review and profile completion.',
          style: TextStyle(fontSize: 12, height: 1.45),
        ),
      ),
    ],
  );
}
