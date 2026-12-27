import 'dart:io';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../app/brand_mark.dart';
import '../../config/app_config.dart';
import '../../data/mobile_api.dart';
import '../../data/repository.dart';

class VerificationScreen extends StatefulWidget {
  const VerificationScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<VerificationScreen> createState() => _VerificationScreenState();
}

class _VerificationScreenState extends State<VerificationScreen>
    with WidgetsBindingObserver {
  late Future<void> _load;
  Map<String, dynamic> _verification = {};
  bool _uploading = false;
  String? _error;
  String? _message;
  XFile? _picked;
  Timer? _poll;
  bool _statusLoaded = false;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _load = _refresh();
    _poll = Timer.periodic(const Duration(seconds: 30), (_) {
      if (mounted &&
          WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed &&
          _statusLoaded &&
          _status == 'pending_review') {
        _refresh();
      }
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refresh();
  }

  String get _status {
    final raw = _verification['status'];
    if (raw == 'approved' &&
        _verification['expires_at'] is String &&
        DateTime.tryParse(
              _verification['expires_at'] as String,
            )?.isBefore(DateTime.now().toUtc()) ==
            true) {
      return 'expired';
    }
    return raw as String? ?? 'not_submitted';
  }

  Future<void> _refresh() async {
    try {
      final row = await widget.repository.verificationStatus();
      if (mounted) {
        setState(() {
          _verification = row;
          _statusLoaded = true;
          _error = null;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'Current verification status is unavailable. Try refreshing while online.',
        );
      }
    }
  }

  Future<void> _choose() async {
    try {
      final image = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 4096,
        maxHeight: 4096,
        imageQuality: 92,
      );
      if (image != null && mounted) {
        setState(() {
          _picked = image;
          _error = null;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'Photo access was unavailable. You can update permissions in device settings.',
        );
      }
    }
  }

  Future<void> _submit() async {
    final image = _picked;
    if (image == null || _uploading) return;
    setState(() {
      _uploading = true;
      _error = null;
      _message = null;
    });
    try {
      final response = await MobileUploadApi(
        widget.repository.client.auth,
        AppConfig.fromBuild,
      ).uploadVerification(image);
      if (!mounted) return;
      setState(() {
        _message = response;
        _picked = null;
      });
      await _refresh();
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error is MobileUploadException
              ? error.message
              : 'The image could not be submitted. Check your connection and retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<void>(
    future: _load,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      }
      if (!_statusLoaded) return _statusUnavailable(context);
      return Scaffold(
        appBar: AppBar(
          leading: IconButton(
            tooltip: 'Back',
            onPressed: () => context.go('/gate'),
            icon: const Icon(Icons.arrow_back),
          ),
          title: const Text('Student verification'),
        ),
        body: SafeArea(
          child: ListView(
            padding: const EdgeInsets.all(22),
            children: [
              const BrandMark(),
              const SizedBox(height: 24),
              Text(
                _heading,
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 9),
              Text(_messageForStatus),
              const SizedBox(height: 18),
              _StatusCard(
                status: _status,
                submittedAt: _verification['submitted_at'] as String?,
              ),
              if (_status == 'pending_review') ...[
                const SizedBox(height: 18),
                FilledButton.icon(
                  onPressed: _refresh,
                  icon: const Icon(Icons.refresh),
                  label: const Text('Check verification status'),
                ),
                const SizedBox(height: 8),
                const Text(
                  'A reviewer will check your student affiliation. No review time is guaranteed.',
                ),
              ],
              if (_status == 'rejected') ...[
                const SizedBox(height: 16),
                Text(
                  'Reason: ${_verification['rejection_reason_code'] ?? 'Please review the submitted details'}',
                ),
                const SizedBox(height: 12),
                _uploadForm(context),
              ],
              if (_status == 'not_submitted' ||
                  _status == 'expired' ||
                  _status == 'revoked') ...[
                const SizedBox(height: 18),
                _uploadForm(context),
              ],
              if (_status == 'approved') ...[
                const SizedBox(height: 18),
                FutureBuilder(
                  future: widget.repository.accessState(),
                  builder: (context, access) {
                    if (!access.hasData) return const LinearProgressIndicator();
                    final complete = access.data!.profileComplete;
                    return FilledButton(
                      onPressed: () =>
                          context.go(complete ? '/home' : '/profile/complete'),
                      child: Text(
                        complete
                            ? 'Continue to dashboard'
                            : 'Complete your profile',
                      ),
                    );
                  },
                ),
              ],
              if (_error != null) _Notice(text: _error!, error: true),
              if (_message != null) _Notice(text: _message!, error: false),
              const SizedBox(height: 18),
              const _PrivacyNote(),
            ],
          ),
        ),
      );
    },
  );

  Widget _statusUnavailable(BuildContext context) => Scaffold(
    appBar: AppBar(
      leading: IconButton(
        tooltip: 'Back',
        onPressed: () => context.go('/gate'),
        icon: const Icon(Icons.arrow_back),
      ),
      title: const Text('Student verification'),
    ),
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.cloud_off_outlined, size: 44),
              const SizedBox(height: 14),
              Text(
                'Verification status unavailable',
                textAlign: TextAlign.center,
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              const Text(
                'We could not confirm your current status. Try again while online before submitting or resubmitting an image.',
                textAlign: TextAlign.center,
              ),
              if (_error != null) _Notice(text: _error!, error: true),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: _refresh,
                icon: const Icon(Icons.refresh),
                label: const Text('Retry status'),
              ),
            ],
          ),
        ),
      ),
    ),
  );

  String get _heading => switch (_status) {
    'pending_review' => 'You’re almost there!',
    'approved' => 'You’re verified!',
    'rejected' => 'Your verification needs attention',
    'expired' => 'Your verification has expired',
    'revoked' => 'Verification access is no longer active',
    _ => 'Verify your student affiliation',
  };
  String get _messageForStatus => switch (_status) {
    'pending_review' =>
      'We’ve received your verification details. Our team will review your student affiliation.',
    'approved' =>
      'Your student affiliation has been approved. Continue to your profile or dashboard.',
    'rejected' =>
      'Review the decision and submit a new image if resubmission is available.',
    'expired' =>
      'A current approval is required to use protected student features. Submit updated evidence for review.',
    'revoked' =>
      'Protected student features are unavailable while verification is revoked. Contact Zevunio support for permitted next steps.',
    _ =>
      'Submit a clear image of a current institution-issued student ID. Aadhaar is not accepted.',
  };
  Widget _uploadForm(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      OutlinedButton.icon(
        onPressed: _uploading ? null : _choose,
        icon: const Icon(Icons.photo_outlined),
        label: Text(
          _picked == null
              ? 'Choose synthetic test image'
              : 'Choose a different image',
        ),
      ),
      if (_picked != null)
        Padding(
          padding: const EdgeInsets.only(top: 12),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: Image.file(
              File(_picked!.path),
              height: 200,
              fit: BoxFit.contain,
              errorBuilder: (_, _, _) => const SizedBox(
                height: 80,
                child: Center(child: Text('Preview unavailable')),
              ),
            ),
          ),
        ),
      if (_picked != null)
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text(_picked!.name, textAlign: TextAlign.center),
        ),
      const SizedBox(height: 12),
      FilledButton(
        onPressed: _picked == null || _uploading ? null : _submit,
        child: _uploading
            ? const CircularProgressIndicator(color: Colors.white)
            : const Text('Submit for review'),
      ),
    ],
  );
}

class _StatusCard extends StatelessWidget {
  const _StatusCard({required this.status, required this.submittedAt});
  final String status;
  final String? submittedAt;
  @override
  Widget build(BuildContext context) {
    final colors = status == 'approved'
        ? const Color(0xFF21B889)
        : status == 'rejected' || status == 'revoked' || status == 'expired'
        ? Colors.deepOrange
        : const Color(0xFF7165E8);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(
          children: [
            Container(
              width: 44,
              height: 44,
              decoration: BoxDecoration(
                color: colors.withValues(alpha: .12),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(
                status == 'approved'
                    ? Icons.verified_outlined
                    : status == 'pending_review'
                    ? Icons.hourglass_top_rounded
                    : Icons.fact_check_outlined,
                color: colors,
              ),
            ),
            const SizedBox(width: 13),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    status.replaceAll('_', ' ').toUpperCase(),
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      color: colors,
                    ),
                  ),
                  if (submittedAt != null)
                    Text(
                      'Submitted ${DateTime.tryParse(submittedAt!)?.toLocal().toString().split('.').first ?? submittedAt}',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _PrivacyNote extends StatelessWidget {
  const _PrivacyNote();
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: const Text(
        'Use fictional test images only in this development app. Verification images are private, validated on the server and removed under provisional retention rules. Never upload Aadhaar or real student documents to this local pilot.',
      ),
    ),
  );
}

class _Notice extends StatelessWidget {
  const _Notice({required this.text, required this.error});
  final String text;
  final bool error;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Text(
        text,
        style: TextStyle(
          color: error ? Colors.red.shade800 : Colors.green.shade800,
        ),
      ),
    ),
  );
}
