import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../data/models.dart';
import '../../data/repository.dart';

class OpportunitySubmissionScreen extends StatefulWidget {
  const OpportunitySubmissionScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<OpportunitySubmissionScreen> createState() =>
      _OpportunitySubmissionScreenState();
}

class _OpportunitySubmissionScreenState
    extends State<OpportunitySubmissionScreen> {
  final _form = GlobalKey<FormState>();
  final _title = TextEditingController();
  final _description = TextEditingController();
  final _host = TextEditingController();
  final _source = TextEditingController();
  final _registration = TextEditingController();
  final _state = TextEditingController();
  final _city = TextEditingController();
  final _fee = TextEditingController(text: '0');
  final _prize = TextEditingController();
  final _eligibility = TextEditingController();
  late Future<void> _load;
  List<Map<String, dynamic>> _categories = [];
  List<Map<String, dynamic>> _types = [];
  String _categoryId = '';
  String _typeId = '';
  String _format = 'online';
  String _mode = 'individual';
  DateTime _deadline = DateTime.now().add(const Duration(days: 14));
  bool _saving = false;
  String? _error;
  String? _confirmation;
  @override
  void initState() {
    super.initState();
    _load = _loadOptions();
  }

  @override
  void dispose() {
    for (final c in [
      _title,
      _description,
      _host,
      _source,
      _registration,
      _state,
      _city,
      _fee,
      _prize,
      _eligibility,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _loadOptions() async {
    final values = await Future.wait([
      widget.repository.taxonomy('categories'),
      widget.repository.taxonomy('opportunity_types'),
    ]);
    if (!mounted) return;
    setState(() {
      _categories = values[0];
      _types = values[1];
      if (_categories.isNotEmpty) {
        _categoryId = _categories.first['id'] as String;
      }
      final matched = _types.where(
        (item) => item['category_id'] == _categoryId,
      );
      if (matched.isNotEmpty) _typeId = matched.first['id'] as String;
    });
  }

  Future<void> _pickDeadline() async {
    final date = await showDatePicker(
      context: context,
      initialDate: _deadline,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 730)),
    );
    if (date != null) {
      setState(
        () => _deadline = DateTime(date.year, date.month, date.day, 23, 59),
      );
    }
  }

  Future<void> _submit() async {
    if (_saving || !_form.currentState!.validate()) return;
    final source = Uri.tryParse(_source.text.trim());
    final registration = Uri.tryParse(_registration.text.trim());
    if (source?.scheme != 'https' ||
        source?.host.isNotEmpty != true ||
        registration?.scheme != 'https' ||
        registration?.host.isNotEmpty != true ||
        source!.userInfo.isNotEmpty ||
        registration!.userInfo.isNotEmpty) {
      setState(
        () => _error =
            'Use safe HTTPS source and registration URLs without embedded credentials.',
      );
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
      _confirmation = null;
    });
    try {
      final id = await widget.repository.submitOpportunity({
        'title': _title.text.trim(),
        'description': _description.text.trim(),
        'host_name': _host.text.trim(),
        'category_id': _categoryId,
        'opportunity_type_id': _typeId,
        'source_url': source.toString(),
        'registration_url': registration.toString(),
        'registration_deadline': _deadline.toUtc().toIso8601String(),
        'registration_opens_at': '',
        'starts_at': '',
        'ends_at': '',
        'participation_format': _format,
        'participation_mode': _mode,
        'country_code': 'IN',
        'state': _state.text.trim(),
        'district': '',
        'city': _city.text.trim(),
        'venue': '',
        'registration_fee': _fee.text.trim(),
        'currency_code': 'INR',
        'prize_information': _prize.text.trim(),
        'minimum_team_size': '',
        'maximum_team_size': '',
        'host_institution_id': '',
        'eligibility_instructions': _eligibility.text.trim(),
        'interest_ids': <String>[],
        'skill_ids': <String>[],
      });
      if (mounted) {
        setState(
          () => _confirmation =
              'Submission ${id.substring(0, 8).toUpperCase()} is pending review. It will not be published until an authorized reviewer approves it.',
        );
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'The submission could not be saved. Review the details and try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<void>(
    future: _load,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Scaffold(body: Center(child: CircularProgressIndicator()));
      }
      return Scaffold(
        appBar: AppBar(title: const Text('Submit opportunity')),
        body: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.all(18),
            children: [
              Text(
                'Share an opportunity',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 7),
              const Text(
                'Student-submitted listings always enter moderation. Zevunio does not treat a submitted link as host approval.',
              ),
              const SizedBox(height: 15),
              TextFormField(
                controller: _title,
                maxLength: 240,
                decoration: const InputDecoration(
                  labelText: 'Opportunity title *',
                ),
                validator: (v) => (v?.trim().length ?? 0) < 5
                    ? 'Enter at least five characters.'
                    : null,
              ),
              const SizedBox(height: 10),
              TextFormField(
                controller: _description,
                minLines: 4,
                maxLines: 8,
                maxLength: 30000,
                decoration: const InputDecoration(labelText: 'Description *'),
                validator: (v) => (v?.trim().length ?? 0) < 20
                    ? 'Enter at least 20 characters.'
                    : null,
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _categoryId.isEmpty ? null : _categoryId,
                decoration: const InputDecoration(labelText: 'Category *'),
                items: _categories
                    .map(
                      (item) => DropdownMenuItem(
                        value: item['id'] as String,
                        child: Text(item['name'] as String),
                      ),
                    )
                    .toList(),
                onChanged: (value) {
                  setState(() {
                    _categoryId = value ?? '';
                    final options = _types.where(
                      (item) => item['category_id'] == _categoryId,
                    );
                    _typeId = options.isEmpty
                        ? ''
                        : options.first['id'] as String;
                  });
                },
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _typeId.isEmpty ? null : _typeId,
                decoration: const InputDecoration(
                  labelText: 'Opportunity type *',
                ),
                items: _types
                    .where((item) => item['category_id'] == _categoryId)
                    .map(
                      (item) => DropdownMenuItem(
                        value: item['id'] as String,
                        child: Text(item['name'] as String),
                      ),
                    )
                    .toList(),
                onChanged: (value) => setState(() => _typeId = value ?? ''),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _host,
                decoration: const InputDecoration(
                  labelText: 'Host or institution name',
                ),
              ),
              const SizedBox(height: 10),
              TextFormField(
                controller: _source,
                keyboardType: TextInputType.url,
                decoration: const InputDecoration(
                  labelText: 'Official source URL *',
                  hintText: 'https://',
                ),
                validator: _httpsValidator,
              ),
              const SizedBox(height: 10),
              TextFormField(
                controller: _registration,
                keyboardType: TextInputType.url,
                decoration: const InputDecoration(
                  labelText: 'External registration URL *',
                  hintText: 'https://',
                ),
                validator: _httpsValidator,
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: _pickDeadline,
                icon: const Icon(Icons.event_outlined),
                label: Text(
                  'Registration deadline: ${_deadline.toLocal().toString().split(' ').first}',
                ),
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _format,
                decoration: const InputDecoration(
                  labelText: 'Participation format',
                ),
                items: const [
                  DropdownMenuItem(value: 'online', child: Text('Online')),
                  DropdownMenuItem(value: 'offline', child: Text('Offline')),
                  DropdownMenuItem(value: 'hybrid', child: Text('Hybrid')),
                ],
                onChanged: (v) => setState(() => _format = v ?? 'online'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _state,
                decoration: const InputDecoration(labelText: 'State'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _city,
                decoration: const InputDecoration(labelText: 'City'),
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: _mode,
                decoration: const InputDecoration(labelText: 'Participation'),
                items: const [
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
                onChanged: (v) => setState(() => _mode = v ?? 'individual'),
              ),
              if (_mode != 'individual')
                const Padding(
                  padding: EdgeInsets.only(top: 8),
                  child: Text(
                    'Team size can be added from the Zevunio website during this phase.',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
              const SizedBox(height: 10),
              TextField(
                controller: _fee,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(labelText: 'Fee in INR'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _prize,
                maxLength: 5000,
                decoration: const InputDecoration(
                  labelText: 'Prize or benefits',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _eligibility,
                maxLength: 500,
                decoration: const InputDecoration(
                  labelText: 'Additional eligibility notes',
                ),
              ),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Text(
                    _error!,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ),
              if (_confirmation != null)
                Card(
                  color: const Color(0xFFEAF8F2),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Text(_confirmation!),
                  ),
                ),
              const SizedBox(height: 14),
              FilledButton(
                onPressed: _saving ? null : _submit,
                child: _saving
                    ? const CircularProgressIndicator(color: Colors.white)
                    : const Text('Submit for review'),
              ),
              TextButton(
                onPressed: () => context.push('/my-submissions'),
                child: const Text('View my submissions'),
              ),
              const Text(
                'Poster upload is not enabled in this native phase slice. Use the secure website workflow when a poster is required.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12),
              ),
            ],
          ),
        ),
      );
    },
  );
  String? _httpsValidator(String? value) {
    final uri = Uri.tryParse(value ?? '');
    return uri?.scheme == 'https' &&
            uri?.host.isNotEmpty == true &&
            uri!.userInfo.isEmpty
        ? null
        : 'Enter an HTTPS URL without embedded credentials.';
  }
}

class MySubmissionsScreen extends StatefulWidget {
  const MySubmissionsScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<MySubmissionsScreen> createState() => _MySubmissionsScreenState();
}

class _MySubmissionsScreenState extends State<MySubmissionsScreen> {
  late Future<List<Map<String, dynamic>>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.mySubmissions();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('My submissions')),
    body: FutureBuilder<List<Map<String, dynamic>>>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return const Center(child: Text('Submissions could not be loaded.'));
        }
        final rows = snapshot.data ?? [];
        if (rows.isEmpty) {
          return const Center(
            child: Text('You have not submitted an opportunity yet.'),
          );
        }
        return ListView(
          padding: const EdgeInsets.all(14),
          children: rows
              .map(
                (row) => Card(
                  child: ListTile(
                    title: Text(stringValue(row['title'], 'Opportunity')),
                    subtitle: Text(
                      'Submitted ${stringValue(row['created_at']).split('T').first}',
                    ),
                    trailing: Text(
                      stringValue(row['status']).replaceAll('_', ' '),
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
