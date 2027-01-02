import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../data/models.dart';
import '../../data/repository.dart';

class NotificationScreen extends StatefulWidget {
  const NotificationScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<NotificationScreen> createState() => _NotificationScreenState();
}

class _NotificationScreenState extends State<NotificationScreen> {
  late Future<List<Map<String, dynamic>>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.notifications();
  }

  Future<void> _refresh() async {
    final value = widget.repository.notifications();
    setState(() => _future = value);
    await value;
  }

  Future<void> _read(String id) async {
    try {
      await widget.repository.markNotificationRead(id);
      await _refresh();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not update notification state.')),
        );
      }
    }
  }

  Future<void> _archive(String id) async {
    try {
      await widget.repository.archiveNotification(id);
      await _refresh();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not archive this notification.')),
        );
      }
    }
  }

  void _open(Map<String, dynamic> item) {
    final path = stringValue(item['target_path']);
    final id = stringValue(item['opportunity_id']);
    if (id.isNotEmpty) {
      context.push('/opportunities/$id');
      return;
    }
    if (path == '/referrals' ||
        path == '/settings/notifications' ||
        path == '/profile' ||
        path == '/ambassadors' ||
        path == '/home' ||
        path == '/explore' ||
        path == '/verification') {
      context.push(path);
    } else {
      context.go('/home');
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Notifications'),
      actions: [
        TextButton(
          onPressed: () async {
            try {
              await widget.repository.markAllNotificationsRead();
              await _refresh();
            } catch (_) {
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(
                    content: Text('Could not mark notifications as read.'),
                  ),
                );
              }
            }
          },
          child: const Text('Mark all read'),
        ),
      ],
    ),
    body: FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) return _NotificationError(onRetry: _refresh);
        final rows = snapshot.data ?? [];
        if (rows.isEmpty) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'You’re all caught up. New account updates will appear here.',
              ),
            ),
          );
        }
        return RefreshIndicator(
          onRefresh: _refresh,
          child: ListView.separated(
            padding: const EdgeInsets.all(14),
            itemCount: rows.length,
            separatorBuilder: (_, _) => const SizedBox(height: 8),
            itemBuilder: (context, index) {
              final item = rows[index];
              final read = item['read_at'] != null;
              final id = stringValue(item['id']);
              return Card(
                child: ListTile(
                  leading: Icon(
                    read
                        ? Icons.notifications_none
                        : Icons.notifications_active_outlined,
                    color: read ? null : Theme.of(context).colorScheme.primary,
                  ),
                  title: Text(
                    stringValue(item['title'], 'Zevunio update'),
                    style: TextStyle(
                      fontWeight: read ? FontWeight.w500 : FontWeight.w800,
                    ),
                  ),
                  subtitle: Text(
                    stringValue(item['body']),
                    maxLines: 3,
                    overflow: TextOverflow.ellipsis,
                  ),
                  onTap: () {
                    if (!read) _read(id);
                    _open(item);
                  },
                  trailing: PopupMenuButton<String>(
                    tooltip: 'Notification options',
                    onSelected: (value) =>
                        value == 'archive' ? _archive(id) : _read(id),
                    itemBuilder: (_) => [
                      if (!read)
                        const PopupMenuItem(
                          value: 'read',
                          child: Text('Mark read'),
                        ),
                      const PopupMenuItem(
                        value: 'archive',
                        child: Text('Archive'),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        );
      },
    ),
  );
}

class NotificationPreferencesScreen extends StatefulWidget {
  const NotificationPreferencesScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<NotificationPreferencesScreen> createState() =>
      _NotificationPreferencesScreenState();
}

class _NotificationPreferencesScreenState
    extends State<NotificationPreferencesScreen> {
  late Future<Map<String, dynamic>> _future;
  final Map<String, bool> _draft = {};
  String _digest = 'off';
  bool _saving = false;
  String? _message;
  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<Map<String, dynamic>> _load() async {
    final rows = await widget.repository.notificationPreferences();
    final row = rows.isEmpty ? <String, dynamic>{} : rows.first;
    for (final key in [
      'in_app_opportunity_alerts',
      'deadline_reminders_enabled',
      'in_app_deadline_reminders',
      'in_app_event_reminders',
      'in_app_material_updates',
      'email_enabled',
      'email_deadline_reminders',
      'email_event_reminders',
      'email_opportunity_alerts',
      'email_digests',
    ]) {
      _draft[key] = row[key] == true;
    }
    _digest = stringValue(row['digest_frequency'], 'off');
    return row;
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      await widget.repository.saveNotificationPreferences({
        ..._draft,
        'digest_frequency': _digest,
      });
      if (mounted) {
        setState(
          () => _message = 'Notification preferences saved to your account.',
        );
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _message =
              'Preferences could not be saved. Try again while connected.',
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Notification preferences')),
    body: FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return const Center(
            child: Text('Notification preferences are unavailable.'),
          );
        }
        return ListView(
          padding: const EdgeInsets.all(18),
          children: [
            Text(
              'Choose what Zevunio shows',
              style: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            const Text(
              'These choices sync with the website. Email is optional and stays off unless you enable it.',
            ),
            const SizedBox(height: 16),
            _toggle(
              'in_app_opportunity_alerts',
              'Relevant opportunities',
              'In-app alerts for opportunities that match your profile',
            ),
            _toggle(
              'deadline_reminders_enabled',
              'Deadline reminders',
              'Allow configured registration deadline reminders',
            ),
            _toggle(
              'in_app_deadline_reminders',
              'In-app deadline reminders',
              'Show deadline updates in Zevunio',
            ),
            _toggle(
              'in_app_event_reminders',
              'Upcoming event reminders',
              'Show event reminders in Zevunio',
            ),
            _toggle(
              'in_app_material_updates',
              'Saved opportunity updates',
              'Show material updates for saved items',
            ),
            _toggle(
              'email_enabled',
              'Email delivery',
              'Optional email messages',
            ),
            _toggle(
              'email_deadline_reminders',
              'Email deadline reminders',
              'Send reminders by email',
            ),
            _toggle(
              'email_event_reminders',
              'Email event reminders',
              'Send event reminders by email',
            ),
            _toggle(
              'email_opportunity_alerts',
              'Email opportunity alerts',
              'Send relevant opportunity alerts by email',
            ),
            _toggle('email_digests', 'Email digest', 'Send a summary email'),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
              initialValue: _digest,
              decoration: const InputDecoration(labelText: 'Digest frequency'),
              items: const [
                DropdownMenuItem(value: 'off', child: Text('Off')),
                DropdownMenuItem(value: 'daily', child: Text('Daily')),
                DropdownMenuItem(value: 'weekly', child: Text('Weekly')),
              ],
              onChanged: (value) => setState(() => _digest = value ?? 'off'),
            ),
            if (_message != null)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(_message!),
              ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: Text(_saving ? 'Saving…' : 'Save preferences'),
            ),
            const SizedBox(height: 14),
            const Text(
              'Native push delivery is not configured. This inbox is backed by Zevunio’s current in-app notification records.',
              style: TextStyle(fontSize: 12),
            ),
          ],
        );
      },
    ),
  );
  Widget _toggle(String key, String title, String subtitle) => SwitchListTile(
    contentPadding: EdgeInsets.zero,
    title: Text(title),
    subtitle: Text(subtitle),
    value: _draft[key] ?? false,
    onChanged: (value) => setState(() => _draft[key] = value),
  );
}

class _NotificationError extends StatelessWidget {
  const _NotificationError({required this.onRetry});
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Text('Notifications could not be loaded.'),
        TextButton(onPressed: onRetry, child: const Text('Retry')),
      ],
    ),
  );
}
