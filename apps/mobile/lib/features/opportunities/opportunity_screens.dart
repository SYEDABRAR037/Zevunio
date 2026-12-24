import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../data/models.dart';
import '../../data/repository.dart';

class ExploreScreen extends StatefulWidget {
  const ExploreScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  final _query = TextEditingController();
  Timer? _debounce;
  List<Opportunity> _rows = [];
  List<Map<String, dynamic>> _categories = [];
  List<Map<String, dynamic>> _types = [];
  String? _category;
  String? _type;
  String? _format;
  String? _mode;
  String? _pricing;
  String _registration = 'all';
  String _sort = 'recommended';
  int _offset = 0;
  bool _loading = true;
  bool _more = false;
  String? _error;
  @override
  void initState() {
    super.initState();
    _loadTaxonomy();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _query.dispose();
    super.dispose();
  }

  Future<void> _loadTaxonomy() async {
    try {
      final categories = await widget.repository.taxonomy('categories');
      final types = await widget.repository.taxonomy('opportunity_types');
      if (!mounted) return;
      setState(() {
        _categories = categories;
        _types = types;
      });
      await _search(reset: true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = 'Filters are unavailable. Check your connection and retry.';
        });
      }
    }
  }

  void _onQuery(String _) {
    _debounce?.cancel();
    _debounce = Timer(
      const Duration(milliseconds: 350),
      () => _search(reset: true),
    );
  }

  Future<void> _search({bool reset = false}) async {
    if (reset) _offset = 0;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await widget.repository.search(
        query: _query.text,
        categoryId: _category,
        typeId: _type,
        format: _format,
        mode: _mode,
        pricing: _pricing,
        registration: _registration,
        sort: _sort,
        offset: _offset,
        pageSize: 20,
      );
      if (!mounted) return;
      setState(() {
        _rows = reset ? rows : [..._rows, ...rows];
        _more = rows.length == 20;
        _loading = false;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = 'Search is temporarily unavailable. Try again.';
        });
      }
    }
  }

  Future<void> _filters() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (context) => StatefulBuilder(
        builder: (context, setSheet) => SafeArea(
          child: Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              20,
              20,
              MediaQuery.viewInsetsOf(context).bottom + 24,
            ),
            child: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'Filter opportunities',
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 16),
                  DropdownButtonFormField<String?>(
                    initialValue: _category,
                    decoration: const InputDecoration(labelText: 'Category'),
                    items: [
                      const DropdownMenuItem(
                        value: null,
                        child: Text('All categories'),
                      ),
                      ..._categories.map(
                        (item) => DropdownMenuItem<String?>(
                          value: item['id'] as String?,
                          child: Text(item['name'] as String? ?? 'Category'),
                        ),
                      ),
                    ],
                    onChanged: (value) => setSheet(() => _category = value),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String?>(
                    initialValue: _type,
                    decoration: const InputDecoration(
                      labelText: 'Opportunity type',
                    ),
                    items: [
                      const DropdownMenuItem(
                        value: null,
                        child: Text('All opportunity types'),
                      ),
                      ..._types.map(
                        (item) => DropdownMenuItem<String?>(
                          value: item['id'] as String?,
                          child: Text(item['name'] as String? ?? 'Type'),
                        ),
                      ),
                    ],
                    onChanged: (value) => setSheet(() => _type = value),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String?>(
                    initialValue: _format,
                    decoration: const InputDecoration(
                      labelText: 'Participation format',
                    ),
                    items: const [
                      DropdownMenuItem(value: null, child: Text('Any format')),
                      DropdownMenuItem(value: 'online', child: Text('Online')),
                      DropdownMenuItem(
                        value: 'offline',
                        child: Text('Offline'),
                      ),
                      DropdownMenuItem(value: 'hybrid', child: Text('Hybrid')),
                    ],
                    onChanged: (value) => setSheet(() => _format = value),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String?>(
                    initialValue: _mode,
                    decoration: const InputDecoration(
                      labelText: 'Participation mode',
                    ),
                    items: const [
                      DropdownMenuItem(
                        value: null,
                        child: Text('Any participation'),
                      ),
                      DropdownMenuItem(
                        value: 'individual',
                        child: Text('Individual'),
                      ),
                      DropdownMenuItem(value: 'team', child: Text('Team')),
                      DropdownMenuItem(
                        value: 'either',
                        child: Text('Individual or team'),
                      ),
                    ],
                    onChanged: (value) => setSheet(() => _mode = value),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String?>(
                    initialValue: _pricing,
                    decoration: const InputDecoration(labelText: 'Fee'),
                    items: const [
                      DropdownMenuItem(value: null, child: Text('Any fee')),
                      DropdownMenuItem(value: 'free', child: Text('Free')),
                      DropdownMenuItem(value: 'paid', child: Text('Paid')),
                    ],
                    onChanged: (value) => setSheet(() => _pricing = value),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _registration,
                    decoration: const InputDecoration(
                      labelText: 'Registration',
                    ),
                    items: const [
                      DropdownMenuItem(
                        value: 'all',
                        child: Text('All statuses'),
                      ),
                      DropdownMenuItem(value: 'open', child: Text('Open')),
                      DropdownMenuItem(
                        value: 'opening_soon',
                        child: Text('Opening soon'),
                      ),
                    ],
                    onChanged: (value) =>
                        setSheet(() => _registration = value ?? 'all'),
                  ),
                  const SizedBox(height: 12),
                  DropdownButtonFormField<String>(
                    initialValue: _sort,
                    decoration: const InputDecoration(labelText: 'Sort by'),
                    items: const [
                      DropdownMenuItem(
                        value: 'recommended',
                        child: Text('Recommended'),
                      ),
                      DropdownMenuItem(
                        value: 'recent',
                        child: Text('Recently published'),
                      ),
                      DropdownMenuItem(
                        value: 'closing',
                        child: Text('Closing soon'),
                      ),
                      DropdownMenuItem(
                        value: 'upcoming',
                        child: Text('Upcoming events'),
                      ),
                    ],
                    onChanged: (value) =>
                        setSheet(() => _sort = value ?? 'recommended'),
                  ),
                  const SizedBox(height: 18),
                  FilledButton(
                    onPressed: () {
                      Navigator.pop(context);
                      _search(reset: true);
                    },
                    child: const Text('Show results'),
                  ),
                  TextButton(
                    onPressed: () {
                      setSheet(() {
                        _category = null;
                        _type = null;
                        _format = null;
                        _mode = null;
                        _pricing = null;
                        _registration = 'all';
                        _sort = 'recommended';
                      });
                    },
                    child: const Text('Clear filters'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
        child: Row(
          children: [
            Expanded(
              child: TextField(
                controller: _query,
                onChanged: _onQuery,
                textInputAction: TextInputAction.search,
                onSubmitted: (_) => _search(reset: true),
                decoration: const InputDecoration(
                  prefixIcon: Icon(Icons.search),
                  hintText: 'Search opportunities, hosts or skills',
                  labelText: 'Search',
                ),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filledTonal(
              tooltip: 'Filter opportunities',
              onPressed: _filters,
              icon: const Icon(Icons.tune_rounded),
            ),
          ],
        ),
      ),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        child: Row(
          children: [
            Expanded(
              child: Text(
                '${_rows.length} results loaded',
                style: Theme.of(context).textTheme.labelMedium,
              ),
            ),
            TextButton(
              onPressed: () {
                _query.clear();
                _category = null;
                _type = null;
                _format = null;
                _mode = null;
                _pricing = null;
                _registration = 'all';
                _sort = 'recommended';
                _search(reset: true);
              },
              child: const Text('Reset'),
            ),
          ],
        ),
      ),
      Expanded(
        child: _loading && _rows.isEmpty
            ? const Center(child: CircularProgressIndicator())
            : _error != null
            ? DiscoveryError(
                onRetry: () => _search(reset: true),
                message: _error!,
              )
            : _rows.isEmpty
            ? const EmptyCard(
                icon: Icons.search_off_rounded,
                title: 'No opportunities match',
                detail:
                    'Adjust your search or clear filters to see more results.',
              )
            : RefreshIndicator(
                onRefresh: () => _search(reset: true),
                child: ListView.builder(
                  padding: const EdgeInsets.fromLTRB(16, 2, 16, 22),
                  itemCount: _rows.length + (_more ? 1 : 0),
                  itemBuilder: (context, index) {
                    if (index == _rows.length) {
                      return Padding(
                        padding: const EdgeInsets.all(14),
                        child: OutlinedButton(
                          onPressed: _loading
                              ? null
                              : () {
                                  _offset += 20;
                                  _search();
                                },
                          child: _loading
                              ? const Text('Loading…')
                              : const Text('Load more'),
                        ),
                      );
                    }
                    return OpportunityCard(
                      opportunity: _rows[index],
                      repository: widget.repository,
                    );
                  },
                ),
              ),
      ),
    ],
  );
}

class SavedScreen extends StatefulWidget {
  const SavedScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<SavedScreen> createState() => _SavedScreenState();
}

class _SavedScreenState extends State<SavedScreen> {
  late Future<List<Opportunity>> _future;
  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<List<Opportunity>> _load() async {
    final ids = await widget.repository.savedIds();
    final list = await Future.wait(
      ids.map(
        (row) => widget.repository.opportunity(row['opportunity_id'] as String),
      ),
    );
    return list.whereType<Opportunity>().toList();
  }

  Future<void> _refresh() async {
    final future = _load();
    setState(() => _future = future);
    await future;
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Opportunity>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return DiscoveryError(
          onRetry: _refresh,
          message: 'Saved opportunities could not be refreshed.',
        );
      }
      final items = snapshot.data ?? [];
      if (items.isEmpty) {
        return const EmptyCard(
          icon: Icons.bookmark_border_rounded,
          title: 'Nothing saved yet',
          detail: 'Save an opportunity to keep it handy here.',
        );
      }
      return RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: items
              .map(
                (item) => OpportunityCard(
                  opportunity: item,
                  repository: widget.repository,
                ),
              )
              .toList(),
        ),
      );
    },
  );
}

class OpportunityDetailScreen extends StatefulWidget {
  const OpportunityDetailScreen({
    required this.repository,
    required this.id,
    super.key,
  });
  final ZevunioRepository repository;
  final String id;
  @override
  State<OpportunityDetailScreen> createState() =>
      _OpportunityDetailScreenState();
}

class _OpportunityDetailScreenState extends State<OpportunityDetailScreen> {
  late Future<Opportunity?> _future;
  bool _saved = false;
  bool _saving = false;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.opportunity(widget.id);
    _loadSaved();
  }

  Future<void> _loadSaved() async {
    try {
      final rows = await widget.repository.savedIds();
      if (mounted) {
        setState(
          () => _saved = rows.any((row) => row['opportunity_id'] == widget.id),
        );
      }
    } catch (_) {}
  }

  Future<void> _toggleSave() async {
    setState(() => _saving = true);
    try {
      if (_saved) {
        await widget.repository.removeSavedOpportunity(widget.id);
      } else {
        await widget.repository.saveOpportunity(widget.id);
      }
      if (mounted) setState(() => _saved = !_saved);
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Could not update your saved list. Try again.'),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Opportunity details'),
      actions: [
        IconButton(
          tooltip: 'Save opportunity',
          onPressed: _saving ? null : _toggleSave,
          icon: Icon(_saved ? Icons.bookmark : Icons.bookmark_border),
        ),
      ],
    ),
    body: FutureBuilder<Opportunity?>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError || snapshot.data == null) {
          return DiscoveryError(
            onRetry: () => setState(
              () => _future = widget.repository.opportunity(widget.id),
            ),
            message: 'This opportunity is unavailable or no longer accessible.',
          );
        }
        final item = snapshot.data!;
        return ListView(
          padding: const EdgeInsets.all(18),
          children: [
            _Banner(path: item.bannerPath, repository: widget.repository),
            const SizedBox(height: 18),
            Text(
              item.title,
              style: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            Text(item.host, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                Chip(label: Text(item.category)),
                if (item.type.isNotEmpty) Chip(label: Text(item.type)),
                Chip(label: Text(item.locationLabel)),
                Chip(
                  label: Text(
                    item.fee == 0 ? 'Free' : '${item.currency} ${item.fee}',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),
            _DetailSection(
              title: 'About this opportunity',
              child: Text(
                item.description.isEmpty
                    ? 'Description unavailable.'
                    : item.description,
              ),
            ),
            _DetailSection(
              title: 'Dates',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.deadlineLabel),
                  if (item.startsAt != null)
                    Text('Event begins ${item.startsAt!.toLocal()}'),
                ],
              ),
            ),
            _DetailSection(
              title: 'Eligibility',
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (item.eligibility.isEmpty)
                    const Text(
                      'Review the host’s full requirements before applying.',
                    )
                  else
                    ...item.eligibility.map(Text.new),
                  if (item.selfAssessment)
                    const Padding(
                      padding: EdgeInsets.only(top: 8),
                      child: Text(
                        'Some requirements need your own confirmation. Zevunio cannot establish those criteria.',
                      ),
                    ),
                ],
              ),
            ),
            _DetailSection(
              title: 'Participation',
              child: Text(
                '${item.mode} · ${item.format}${item.minimumTeamSize != null ? ' · teams ${item.minimumTeamSize}–${item.maximumTeamSize}' : ''}',
              ),
            ),
            if (item.prize.isNotEmpty)
              _DetailSection(
                title: 'Prize or benefits',
                child: Text(item.prize),
              ),
            const SizedBox(height: 8),
            FilledButton.icon(
              onPressed: item.registrationOpen
                  ? () => _openExternal(context, item.registrationUrl)
                  : null,
              icon: const Icon(Icons.open_in_new),
              label: Text(
                item.registrationOpen
                    ? 'Register on host website'
                    : 'Registration unavailable',
              ),
            ),
            TextButton.icon(
              onPressed: () => _report(context, widget.repository, item.id),
              icon: const Icon(Icons.flag_outlined),
              label: const Text('Report this opportunity'),
            ),
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 10),
              child: Text(
                'Registration takes place on an external website. Zevunio does not complete registrations or payments.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12),
              ),
            ),
          ],
        );
      },
    ),
  );
}

Future<void> _openExternal(BuildContext context, String value) async {
  final uri = Uri.tryParse(value);
  if (uri == null ||
      uri.scheme != 'https' ||
      uri.userInfo.isNotEmpty ||
      uri.host.isEmpty ||
      uri.host.endsWith('.invalid')) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text(
          'This registration destination is not available for testing.',
        ),
      ),
    );
    return;
  }
  final accepted = await showDialog<bool>(
    context: context,
    builder: (context) => AlertDialog(
      title: const Text('Continue to the host website?'),
      content: Text(
        'You are leaving Zevunio for ${uri.host}. Review the external site before sharing information or making any payment.',
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, false),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, true),
          child: const Text('Continue'),
        ),
      ],
    ),
  );
  if (accepted == true) {
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }
}

Future<void> _report(
  BuildContext context,
  ZevunioRepository repository,
  String id,
) async {
  const reasons = {
    'fake_opportunity': 'Fake opportunity',
    'incorrect_information': 'Incorrect information',
    'broken_registration_link': 'Broken registration link',
    'expired_opportunity': 'Expired opportunity',
    'suspicious_payment_request': 'Suspicious payment request',
    'duplicate_listing': 'Duplicate listing',
    'incorrect_eligibility': 'Misleading eligibility',
    'other': 'Other concern',
  };
  String reason = reasons.keys.first;
  final explanation = TextEditingController();
  final submit = await showDialog<bool>(
    context: context,
    builder: (context) => StatefulBuilder(
      builder: (context, setDialog) => AlertDialog(
        title: const Text('Report opportunity'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            DropdownButtonFormField<String>(
              initialValue: reason,
              items: reasons.entries
                  .map(
                    (e) => DropdownMenuItem(value: e.key, child: Text(e.value)),
                  )
                  .toList(),
              onChanged: (value) => setDialog(() => reason = value ?? reason),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: explanation,
              maxLength: 1000,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Additional context (optional)',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Send report'),
          ),
        ],
      ),
    ),
  );
  if (submit == true) {
    try {
      await repository.submitReport(id, reason, explanation.text.trim());
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Thanks. Your report was sent to the review team.'),
          ),
        );
      }
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('The report could not be sent. Try again later.'),
          ),
        );
      }
    }
  }
  explanation.dispose();
}

class OpportunityCard extends StatelessWidget {
  const OpportunityCard({
    required this.opportunity,
    required this.repository,
    this.compact = false,
    super.key,
  });
  final Opportunity opportunity;
  final ZevunioRepository repository;
  final bool compact;
  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: 12),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: () => context.push('/opportunities/${opportunity.id}'),
      child: Padding(
        padding: EdgeInsets.all(compact ? 14 : 16),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _Banner(
              path: opportunity.bannerPath,
              repository: repository,
              small: compact,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    opportunity.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 16,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    opportunity.host,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      Chip(
                        visualDensity: VisualDensity.compact,
                        label: Text(opportunity.category),
                      ),
                      if (opportunity.format.isNotEmpty)
                        Chip(
                          visualDensity: VisualDensity.compact,
                          label: Text(opportunity.format),
                        ),
                    ],
                  ),
                  Text(
                    opportunity.deadlineLabel,
                    style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      color: const Color(0xFF5B4CC4),
                    ),
                  ),
                  if (opportunity.reasons.isNotEmpty)
                    ...opportunity.reasons
                        .take(2)
                        .map(
                          (reason) => Text(
                            reason,
                            style: Theme.of(context).textTheme.labelSmall
                                ?.copyWith(color: const Color(0xFF116149)),
                          ),
                        ),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _Banner extends StatelessWidget {
  const _Banner({
    required this.path,
    required this.repository,
    this.small = false,
  });
  final String? path;
  final ZevunioRepository repository;
  final bool small;
  @override
  Widget build(BuildContext context) {
    final size = small ? 56.0 : 70.0;
    if (path == null) {
      return Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          color: const Color(0xFFF0EEFF),
          borderRadius: BorderRadius.circular(14),
        ),
        child: const Icon(Icons.auto_awesome, color: Color(0xFF7165E8)),
      );
    }
    return FutureBuilder<String?>(
      future: Supabase.instance.client.storage
          .from('opportunity-banners')
          .createSignedUrl(path!, 180)
          .then((result) => result),
      builder: (context, snapshot) => ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: SizedBox(
          width: size,
          height: size,
          child: snapshot.hasData
              ? Image.network(
                  snapshot.data!,
                  fit: BoxFit.cover,
                  errorBuilder: (_, _, _) => const _BannerFallback(),
                )
              : const _BannerFallback(),
        ),
      ),
    );
  }
}

class _BannerFallback extends StatelessWidget {
  const _BannerFallback();
  @override
  Widget build(BuildContext context) => Container(
    color: const Color(0xFFF0EEFF),
    child: const Icon(Icons.auto_awesome, color: Color(0xFF7165E8)),
  );
}

class _DetailSection extends StatelessWidget {
  const _DetailSection({required this.title, required this.child});
  final String title;
  final Widget child;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 10),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: Theme.of(
            context,
          ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 7),
        child,
      ],
    ),
  );
}

class EmptyCard extends StatelessWidget {
  const EmptyCard({
    required this.icon,
    required this.title,
    required this.detail,
    super.key,
  });
  final IconData icon;
  final String title;
  final String detail;
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        children: [
          Icon(icon, size: 34, color: Theme.of(context).colorScheme.primary),
          const SizedBox(height: 12),
          Text(
            title,
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 6),
          Text(detail, textAlign: TextAlign.center),
        ],
      ),
    ),
  );
}

class DiscoveryError extends StatelessWidget {
  const DiscoveryError({
    required this.onRetry,
    required this.message,
    super.key,
  });
  final VoidCallback onRetry;
  final String message;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.cloud_off_outlined, size: 36),
          const SizedBox(height: 12),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 16),
          FilledButton.icon(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh),
            label: const Text('Retry'),
          ),
        ],
      ),
    ),
  );
}
