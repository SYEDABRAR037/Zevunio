import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:share_plus/share_plus.dart';

import '../../config/app_config.dart';
import '../../data/models.dart';
import '../../data/repository.dart';

class ReferralScreen extends StatefulWidget {
  const ReferralScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<ReferralScreen> createState() => _ReferralScreenState();
}

class _ReferralScreenState extends State<ReferralScreen> {
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<Map<String, dynamic>> _load() async {
    final summary = await widget.repository.referralSummary();
    final referrals = await widget.repository.myReferrals();
    return {'summary': summary, 'referrals': referrals};
  }

  Future<void> _refresh() async {
    final next = _load();
    setState(() => _future = next);
    await next;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Refer & Earn')),
    body: FutureBuilder<Map<String, dynamic>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text(
                    'Referral information is available to eligible, verified students with complete profiles.',
                  ),
                  TextButton(onPressed: _refresh, child: const Text('Retry')),
                ],
              ),
            ),
          );
        }
        final data = snapshot.data!;
        final summary = jsonMap(data['summary']);
        final referralRows = jsonRows(data['referrals']);
        final code = stringValue(summary['referral_code']);
        final link = '${AppConfig.fromBuild.referralSignupUrl}?ref=$code';
        final milestones = summary['milestone_progress'] is List
            ? summary['milestone_progress'] as List
            : const [];
        return RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(
            padding: const EdgeInsets.all(18),
            children: [
              Text(
                'Grow the student community',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 7),
              const Text(
                'A referral qualifies after a new student confirms email, receives current student approval and completes their required profile.',
              ),
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Available balance',
                        style: Theme.of(context).textTheme.labelLarge,
                      ),
                      Text(
                        '${summary['points_balance'] ?? 0} Z Points',
                        style: Theme.of(context).textTheme.headlineMedium
                            ?.copyWith(fontWeight: FontWeight.w900),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'Your referral code',
                        style: Theme.of(context).textTheme.labelLarge,
                      ),
                      SelectableText(
                        code,
                        style: Theme.of(context).textTheme.titleLarge?.copyWith(
                          fontFamily: 'monospace',
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 7),
                      SelectableText(
                        link,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        children: [
                          OutlinedButton.icon(
                            onPressed: () async {
                              await Clipboard.setData(
                                ClipboardData(text: code),
                              );
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text('Referral code copied.'),
                                  ),
                                );
                              }
                            },
                            icon: const Icon(Icons.copy),
                            label: const Text('Copy code'),
                          ),
                          FilledButton.icon(
                            onPressed: () => SharePlus.instance.share(
                              ShareParams(
                                text:
                                    'Discover beyond your campus with Zevunio. Join here: $link',
                              ),
                            ),
                            icon: const Icon(Icons.share_outlined),
                            label: const Text('Share link'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),
              _metric('Pending referrals', summary['pending_count']),
              _metric('Successful referrals', summary['successful_count']),
              _metric('Reversed referrals', summary['reversed_count']),
              const SizedBox(height: 14),
              Text(
                'Community milestones',
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              ...milestones.map((raw) {
                final milestone = jsonMap(raw);
                final target = (milestone['target'] as num?)?.toInt() ?? 0;
                final completed =
                    (milestone['completed'] as num?)?.toInt() ?? 0;
                return Card(
                  child: ListTile(
                    title: Text('$target successful referrals'),
                    subtitle: LinearProgressIndicator(
                      value: target > 0 ? (completed / target).clamp(0, 1) : 0,
                    ),
                    trailing: Text('$completed / $target'),
                  ),
                );
              }),
              const SizedBox(height: 14),
              Text(
                'Referral activity',
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              if (referralRows.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(16),
                    child: Text(
                      'No referrals are recorded yet. Link visits are not counted as referrals.',
                    ),
                  ),
                )
              else
                ...referralRows.map(
                  (row) => Card(
                    child: ListTile(
                      title: Text(
                        'Referral ${stringValue(row['referral_id']).substring(0, 8).toUpperCase()}',
                      ),
                      subtitle: Text(
                        stringValue(row['progress']).replaceAll('_', ' '),
                      ),
                      trailing: Text('${row['points_awarded'] ?? 0} points'),
                    ),
                  ),
                ),
              const SizedBox(height: 14),
              OutlinedButton.icon(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute<void>(
                    builder: (_) =>
                        PointsHistoryScreen(repository: widget.repository),
                  ),
                ),
                icon: const Icon(Icons.receipt_long_outlined),
                label: const Text('View Z Points history'),
              ),
              const Padding(
                padding: EdgeInsets.all(12),
                child: Text(
                  'The current programme is provisional. 100 Z Points per qualifying referral is a configurable initial policy. Points have no cash value, withdrawal, transfer or redemption.',
                  style: TextStyle(fontSize: 12),
                ),
              ),
            ],
          ),
        );
      },
    ),
  );
  Widget _metric(String label, Object? value) => Card(
    child: ListTile(
      title: Text(label),
      trailing: Text(
        '${value ?? 0}',
        style: const TextStyle(fontWeight: FontWeight.w800),
      ),
    ),
  );
}

class PointsHistoryScreen extends StatefulWidget {
  const PointsHistoryScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<PointsHistoryScreen> createState() => _PointsHistoryScreenState();
}

class _PointsHistoryScreenState extends State<PointsHistoryScreen> {
  late Future<List<Map<String, dynamic>>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.pointsHistory();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Z Points history')),
    body: FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return const Center(
            child: Text('Points history is available to eligible students.'),
          );
        }
        final items = snapshot.data ?? [];
        if (items.isEmpty) {
          return const Center(
            child: Text(
              'No Z Points transactions yet. Pending referrals are not rewards.',
            ),
          );
        }
        return ListView(
          padding: const EdgeInsets.all(14),
          children: items
              .map(
                (item) => Card(
                  child: ListTile(
                    title: Text(stringValue(item['description'])),
                    subtitle: Text(
                      stringValue(item['transaction_at']).split('T').first,
                    ),
                    trailing: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(
                          '${item['points_delta']} points',
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                        Text('Balance ${item['running_balance']}'),
                      ],
                    ),
                  ),
                ),
              )
              .toList(),
        );
      },
    ),
  );
}
