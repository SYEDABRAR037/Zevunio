import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class PrivacyRequest {
  const PrivacyRequest({
    required this.id,
    required this.type,
    required this.state,
    required this.createdAt,
    this.history = const [],
  });
  final String id;
  final String type;
  final String state;
  final DateTime createdAt;
  final List<String> history;

  factory PrivacyRequest.fromJson(Map<String, dynamic> json) => PrivacyRequest(
    id: json['id'] as String,
    type: json['request_type'] as String,
    state: json['state'] as String,
    createdAt:
        DateTime.tryParse(json['created_at'] as String? ?? '') ??
        DateTime.fromMillisecondsSinceEpoch(0),
    history: (json['history'] is List ? json['history'] as List : const [])
        .whereType<Map>()
        .map(
          (event) =>
              '${event['event_type'] ?? 'status update'} · ${event['created_at'] ?? ''}',
        )
        .toList(growable: false),
  );
}

abstract interface class PrivacyRequestRepository {
  Future<List<PrivacyRequest>> load();
  Future<void> create(String type, String phrase);
  Future<bool> cancel(String id);
}

class SupabasePrivacyRequestRepository implements PrivacyRequestRepository {
  SupabasePrivacyRequestRepository(this.client);
  final SupabaseClient client;

  @override
  Future<List<PrivacyRequest>> load() async {
    final result = await client.rpc('my_account_privacy_requests');
    if (result is! List) {
      throw const FormatException('Privacy request response was invalid.');
    }
    return result
        .whereType<Map>()
        .map((row) => PrivacyRequest.fromJson(Map<String, dynamic>.from(row)))
        .toList(growable: false);
  }

  @override
  Future<void> create(String type, String phrase) async {
    await client.rpc(
      'create_account_privacy_request',
      params: {'p_request_type': type, 'p_confirmation_text': phrase},
    );
  }

  @override
  Future<bool> cancel(String id) async =>
      await client.rpc(
        'cancel_account_privacy_request',
        params: {'p_request_id': id},
      ) ==
      true;
}

class PrivacyScreen extends StatefulWidget {
  const PrivacyScreen({super.key, required this.repository, this.accountEmail});
  final PrivacyRequestRepository repository;
  final String? accountEmail;
  @override
  State<PrivacyScreen> createState() => _PrivacyScreenState();
}

class _PrivacyScreenState extends State<PrivacyScreen> {
  final _dataPhrase = TextEditingController();
  final _deletePhrase = TextEditingController();
  List<PrivacyRequest> _requests = const [];
  String? _error;
  String? _status;
  bool _loading = true;
  bool _busy = false;
  bool _confirmDataRequest = false;
  bool _confirmDeletionRequest = false;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  @override
  void dispose() {
    _dataPhrase.dispose();
    _deletePhrase.dispose();
    super.dispose();
  }

  Future<void> _refresh() async {
    if (mounted) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final requests = await widget.repository.load();
      if (!mounted) return;
      setState(() {
        _requests = requests;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = 'Privacy request status is unavailable. Try again.';
      });
    }
  }

  Future<void> _create(
    String type,
    TextEditingController controller,
    String expected,
  ) async {
    if ((type == 'account_deletion' && !_confirmDeletionRequest) ||
        (type == 'data_access' && !_confirmDataRequest)) {
      setState(() {
        _error = 'Confirm the explanation before submitting this request.';
        _status = null;
      });
      return;
    }
    if (controller.text.trim() != expected) {
      setState(() {
        _error = 'Enter the confirmation phrase exactly as shown.';
        _status = null;
      });
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _status = null;
    });
    try {
      await widget.repository.create(type, expected);
      controller.clear();
      setState(() {
        _status =
            'Request recorded for review. No account data was deleted or exported.';
      });
      await _refresh();
    } catch (_) {
      if (mounted) {
        setState(() {
          _error =
              'Request could not be submitted. Sign in again if your session is old, then retry.';
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel(String id) async {
    setState(() {
      _busy = true;
      _error = null;
      _status = null;
    });
    try {
      final cancelled = await widget.repository.cancel(id);
      if (!cancelled) throw StateError('Request is no longer cancellable.');
      if (mounted) {
        setState(() {
          _status = 'Request cancelled. No account data was deleted.';
        });
      }
      await _refresh();
    } catch (_) {
      if (mounted) {
        setState(() {
          _error =
              'Request could not be cancelled. Refresh its status and try again.';
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  bool _active(String type) => _requests.any(
    (request) =>
        request.type == type &&
        (request.state == 'requested' || request.state == 'under_review'),
  );
  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Privacy and account'),
        actions: [
          IconButton(
            tooltip: 'Refresh request status',
            onPressed: _loading ? null : _refresh,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  'Privacy controls',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Student profiles and social links are not public directory profiles. Notification preferences and Campus Ambassador consent remain available in their existing settings.',
                ),
                const SizedBox(height: 16),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Account information',
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Text(
                          'Signed-in email: ${widget.accountEmail?.isNotEmpty == true ? widget.accountEmail : 'Not available'}',
                        ),
                        const SizedBox(height: 6),
                        const Text('Student profile visibility: private.'),
                      ],
                    ),
                  ),
                ),
                Card(
                  child: Column(
                    children: [
                      ListTile(
                        leading: const Icon(Icons.notifications_outlined),
                        title: const Text('Notification preferences'),
                        subtitle: const Text(
                          'Review synchronized notification settings.',
                        ),
                        onTap: () => context.push('/settings/notifications'),
                      ),
                      const Divider(height: 1),
                      ListTile(
                        leading: const Icon(Icons.workspace_premium_outlined),
                        title: const Text(
                          'Recognition and leaderboard consent',
                        ),
                        subtitle: const Text(
                          'Manage optional Campus Ambassador visibility and recognition.',
                        ),
                        onTap: () => context.push('/ambassadors'),
                      ),
                    ],
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      _error!,
                      style: TextStyle(color: theme.colorScheme.error),
                    ),
                  ),
                ],
                if (_status != null) ...[
                  const SizedBox(height: 12),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      _status!,
                      style: TextStyle(color: theme.colorScheme.primary),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _confirmDataRequest,
                  onChanged: _busy
                      ? null
                      : (value) => setState(
                          () => _confirmDataRequest = value ?? false,
                        ),
                  title: const Text(
                    'I understand this creates a review request, not a data export.',
                  ),
                  controlAffinity: ListTileControlAffinity.leading,
                ),
                _requestCard(
                  context,
                  title: 'Personal-data access request',
                  description:
                      'Records a request for review. A complete data export is not implemented yet.',
                  type: 'data_access',
                  phrase: 'REQUEST MY DATA',
                  controller: _dataPhrase,
                ),
                const SizedBox(height: 12),
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: _confirmDeletionRequest,
                  onChanged: _busy
                      ? null
                      : (value) => setState(
                          () => _confirmDeletionRequest = value ?? false,
                        ),
                  title: const Text(
                    'I understand this submits a review request and does not currently delete my account.',
                  ),
                  controlAffinity: ListTileControlAffinity.leading,
                ),
                _requestCard(
                  context,
                  title: 'Account deletion request',
                  description:
                      'Records a review request only. It does not delete or restrict your account, media, profile, referrals or history.',
                  type: 'account_deletion',
                  phrase: 'DELETE MY ACCOUNT',
                  controller: _deletePhrase,
                  destructive: true,
                ),
                const SizedBox(height: 20),
                Text(
                  'Request history',
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (_requests.isEmpty)
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: Text('No privacy requests yet.'),
                  ),
                for (final request in _requests)
                  Card(
                    child: ListTile(
                      title: Text(
                        '${request.type == 'account_deletion' ? 'Account deletion' : 'Personal-data access'} · ${request.state.replaceAll('_', ' ')}',
                      ),
                      subtitle: Text(
                        'Submitted ${request.createdAt.toLocal().toString().split(' ').first}${request.history.isEmpty ? '' : '\nHistory: ${request.history.join(' · ')}'}',
                      ),
                      trailing:
                          request.state == 'requested' ||
                              request.state == 'under_review'
                          ? TextButton(
                              onPressed: _busy
                                  ? null
                                  : () => _cancel(request.id),
                              child: const Text('Cancel'),
                            )
                          : null,
                    ),
                  ),
                const SizedBox(height: 10),
                const Text(
                  'A recent sign-in is required. Privacy request completion and legal contact details are not yet configured.',
                  style: TextStyle(fontSize: 12),
                ),
              ],
            ),
    );
  }

  Widget _requestCard(
    BuildContext context, {
    required String title,
    required String description,
    required String type,
    required String phrase,
    required TextEditingController controller,
    bool destructive = false,
  }) {
    final active = _active(type);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 6),
            Text(description),
            const SizedBox(height: 12),
            TextField(
              controller: controller,
              enabled: !_busy && !active,
              autocorrect: false,
              decoration: InputDecoration(
                labelText: 'Type $phrase',
                border: const OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 10),
            FilledButton.tonal(
              onPressed:
                  _busy ||
                      active ||
                      (type == 'account_deletion'
                          ? !_confirmDeletionRequest
                          : !_confirmDataRequest)
                  ? null
                  : () => _create(type, controller, phrase),
              child: Text(
                active
                    ? 'Request already active'
                    : destructive
                    ? 'Submit deletion request'
                    : 'Request review',
              ),
            ),
          ],
        ),
      ),
    );
  }
}
