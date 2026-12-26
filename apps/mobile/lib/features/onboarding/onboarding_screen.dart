import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/brand_mark.dart';
import '../../data/models.dart';
import '../../data/repository.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _name = TextEditingController();
  final _collegeQuery = TextEditingController();
  final _courseQuery = TextEditingController();
  final _branchQuery = TextEditingController();
  final _city = TextEditingController();
  final _website = TextEditingController();
  final _customCourse = TextEditingController();
  final _customBranch = TextEditingController();
  Timer? _collegeTimer;
  Timer? _courseTimer;
  Timer? _branchTimer;
  List<Map<String, dynamic>> _colleges = [];
  List<Map<String, dynamic>> _courses = [];
  List<Map<String, dynamic>> _branches = [];
  List<Map<String, dynamic>> _interests = [];
  List<Map<String, dynamic>> _types = [];
  List<String> _states = [];
  Map<String, dynamic>? _college;
  Map<String, dynamic>? _course;
  Map<String, dynamic>? _branch;
  String _institutionType = '';
  String _state = '';
  String _yearChoice = '';
  String _duration = '';
  int _graduationYear = DateTime.now().year + 4;
  final Set<String> _selectedInterests = {};
  final Set<String> _selectedTypes = {};
  bool _otherInstitution = false;
  bool _exploreEverything = false;
  bool _adultAttested = false;
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _message;
  @override
  void initState() {
    super.initState();
    final meta = Supabase
        .instance
        .client
        .auth
        .currentUser
        ?.userMetadata?['display_name'];
    _name.text = meta is String ? meta : '';
    _load();
  }

  @override
  void dispose() {
    _collegeTimer?.cancel();
    _courseTimer?.cancel();
    _branchTimer?.cancel();
    for (final c in [
      _name,
      _collegeQuery,
      _courseQuery,
      _branchQuery,
      _city,
      _website,
      _customCourse,
      _customBranch,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final futures = await Future.wait<dynamic>([
        widget.repository.taxonomy('interests'),
        widget.repository.taxonomy('opportunity_types'),
        widget.repository.client
            .from('indian_states')
            .select('name')
            .order('name'),
      ]);
      if (!mounted) return;
      setState(() {
        _interests = futures[0] as List<Map<String, dynamic>>;
        _types = futures[1] as List<Map<String, dynamic>>;
        _states = jsonRows(
          futures[2],
        ).map((row) => row['name'] as String).toList();
        _loading = false;
      });
    } catch (_) {
      if (mounted) {
        setState(() {
          _loading = false;
          _error = 'Academic options are unavailable. Try again while online.';
        });
      }
    }
  }

  void _searchCollege(String query) {
    _collegeTimer?.cancel();
    _collegeTimer = Timer(const Duration(milliseconds: 300), () async {
      if (query.trim().length < 2) {
        if (mounted) setState(() => _colleges = []);
        return;
      }
      try {
        final rows = await widget.repository.searchColleges(query);
        if (mounted) setState(() => _colleges = rows);
      } catch (_) {
        if (mounted) {
          setState(
            () => _error =
                'Institution search failed. Check your connection and retry.',
          );
        }
      }
    });
  }

  void _searchCourse(String query) {
    _courseTimer?.cancel();
    _courseTimer = Timer(const Duration(milliseconds: 300), () async {
      if (query.trim().isEmpty) {
        if (mounted) setState(() => _courses = []);
        return;
      }
      try {
        final rows = await widget.repository.searchCourses(
          query,
          streamsOnly: _isHigherSecondary,
        );
        if (mounted) setState(() => _courses = rows);
      } catch (_) {
        if (mounted) {
          setState(() => _error = 'Course search failed. Try again.');
        }
      }
    });
  }

  void _searchBranch(String query) {
    final course = _course;
    if (course == null) return;
    _branchTimer?.cancel();
    _branchTimer = Timer(const Duration(milliseconds: 300), () async {
      if (query.trim().isEmpty) {
        if (mounted) setState(() => _branches = []);
        return;
      }
      try {
        final rows = await widget.repository.searchSpecialisations(
          course['id'] as String,
          query,
        );
        if (mounted) setState(() => _branches = rows);
      } catch (_) {
        if (mounted) {
          setState(() => _error = 'Specialisation search failed. Try again.');
        }
      }
    });
  }

  bool get _isHigherSecondary =>
      _yearChoice == 'class_11' || _yearChoice == 'class_12';
  bool get _requiresBranch => _course?['requires_specialisation'] == true;
  bool get _isOtherCourse =>
      (_course?['code'] == 'other-course' ||
      _course?['code'] == 'stream-other');
  bool get _isOtherBranch =>
      (_branch?['name'] as String? ?? '').toLowerCase() == 'other';
  int? get _yearValue => _yearChoice.isEmpty
      ? null
      : _yearChoice == 'class_11'
      ? 1
      : _yearChoice == 'class_12'
      ? 2
      : int.tryParse(_yearChoice.replaceAll('year_', ''));
  int? get _durationValue => int.tryParse(_duration);
  Future<void> _submit() async {
    final course = _course;
    if (_saving) return;
    if (_name.text.trim().length < 2) {
      setState(() => _error = 'Enter your full name.');
      return;
    }
    if ((!_otherInstitution && _college == null) ||
        (_otherInstitution &&
            (_collegeQuery.text.trim().length < 3 ||
                _institutionType.isEmpty ||
                _state.isEmpty ||
                _city.text.trim().length < 2))) {
      setState(
        () => _error =
            'Choose an institution or complete the custom institution details.',
      );
      return;
    }
    if (course == null ||
        (_requiresBranch && _branch == null) ||
        (_isOtherCourse && _customCourse.text.trim().length < 2) ||
        (_isOtherBranch && _customBranch.text.trim().length < 2)) {
      setState(
        () => _error =
            'Choose a course or stream and its required specialisation.',
      );
      return;
    }
    if (_yearValue == null ||
        _graduationYear < DateTime.now().year ||
        !_adultAttested ||
        (!_exploreEverything && _selectedInterests.isEmpty)) {
      setState(
        () => _error =
            'Choose an academic year, a discovery interest, and confirm the pilot terms.',
      );
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
      _message = null;
    });
    try {
      final duration = _isHigherSecondary
          ? null
          : _durationValue ??
                (course['typical_duration_years'] as num?)?.toInt();
      await widget.repository.saveOnboarding(
        name: _name.text.trim(),
        collegeId: _otherInstitution ? null : _college?['id'] as String?,
        courseId: course['id'] as String,
        branchId: _branch?['id'] as String?,
        academicYear: _yearValue,
        graduationYear: _graduationYear,
        duration: duration,
        customInstitutionName: _otherInstitution
            ? _collegeQuery.text.trim()
            : null,
        customInstitutionType: _otherInstitution ? _institutionType : null,
        customInstitutionState: _otherInstitution ? _state : null,
        customInstitutionCity: _otherInstitution ? _city.text.trim() : null,
        customInstitutionWebsite:
            _otherInstitution && _website.text.trim().isNotEmpty
            ? _website.text.trim()
            : null,
        customCourseName: _isOtherCourse ? _customCourse.text.trim() : null,
        customSpecialisationName: _isOtherBranch
            ? _customBranch.text.trim()
            : null,
        interests: _selectedInterests.toList(),
        exploreEverything: _exploreEverything,
        opportunityTypes: _selectedTypes.toList(),
        adultAttested: _adultAttested,
      );
      if (mounted) context.go('/verification');
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'We could not save these details. Check your selections and retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      leading: IconButton(
        tooltip: 'Back',
        onPressed: () => context.go('/gate'),
        icon: const Icon(Icons.arrow_back),
      ),
      title: const Text('Student onboarding'),
    ),
    body: _loading
        ? const Center(child: CircularProgressIndicator())
        : ListView(
            padding: const EdgeInsets.fromLTRB(18, 8, 18, 30),
            children: [
              const BrandMark(),
              const SizedBox(height: 20),
              Text(
                'Build your student profile',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 6),
              const Text(
                'Your academic details stay unverified until a reviewer checks your student affiliation.',
              ),
              const SizedBox(height: 18),
              TextField(
                controller: _name,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(
                  labelText: 'Full name *',
                  prefixIcon: Icon(Icons.person_outline),
                ),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _collegeQuery,
                onChanged: (value) {
                  _college = null;
                  // Keep manual mode active while the student types its
                  // institution name. Selecting a directory result below
                  // explicitly switches back to a canonical institution.
                  _searchCollege(value);
                },
                decoration: InputDecoration(
                  labelText: _isHigherSecondary
                      ? 'School or junior college *'
                      : 'College or institution *',
                  prefixIcon: const Icon(Icons.account_balance_outlined),
                  hintText: 'Search name, alias, city or state',
                ),
              ),
              if (_college != null)
                Padding(
                  padding: const EdgeInsets.only(top: 7),
                  child: Text(
                    'Selected: ${_college!['name']} · ${[_college!['city'], _college!['state']].whereType<String>().where((v) => v.isNotEmpty).join(', ')}',
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
              if (_colleges.isNotEmpty && !_otherInstitution)
                ..._colleges
                    .take(6)
                    .map(
                      (college) => ListTile(
                        dense: true,
                        leading: const Icon(Icons.school_outlined),
                        title: Text(college['name'] as String),
                        subtitle: Text(
                          [college['city'], college['state']]
                              .whereType<String>()
                              .where((v) => v.isNotEmpty)
                              .join(', '),
                        ),
                        onTap: () => setState(() {
                          _college = college;
                          _otherInstitution = false;
                          _colleges = [];
                        }),
                      ),
                    ),
              TextButton.icon(
                onPressed: () => setState(() {
                  _otherInstitution = true;
                  _college = null;
                }),
                icon: const Icon(Icons.add_circle_outline),
                label: const Text('Other — Add my institution'),
              ),
              if (_otherInstitution) ...[
                DropdownButtonFormField<String>(
                  initialValue: _institutionType.isEmpty
                      ? null
                      : _institutionType,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    labelText: 'Institution type *',
                  ),
                  items: const [
                    DropdownMenuItem(value: 'school', child: Text('School')),
                    DropdownMenuItem(
                      value: 'junior_college',
                      child: Text('Junior College'),
                    ),
                    DropdownMenuItem(value: 'college', child: Text('College')),
                    DropdownMenuItem(
                      value: 'university',
                      child: Text('University'),
                    ),
                    DropdownMenuItem(
                      value: 'institute',
                      child: Text('Institute'),
                    ),
                    DropdownMenuItem(value: 'other', child: Text('Other')),
                  ],
                  onChanged: (value) =>
                      setState(() => _institutionType = value ?? ''),
                ),
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _state.isEmpty ? null : _state,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    labelText: 'State or union territory *',
                  ),
                  items: _states
                      .map(
                        (value) =>
                            DropdownMenuItem(value: value, child: Text(value)),
                      )
                      .toList(),
                  onChanged: (value) => setState(() => _state = value ?? ''),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _city,
                  decoration: const InputDecoration(
                    labelText: 'City or town *',
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _website,
                  keyboardType: TextInputType.url,
                  decoration: const InputDecoration(
                    labelText: 'Official website (optional)',
                    hintText: 'https://',
                  ),
                ),
              ],
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                initialValue: _yearChoice.isEmpty ? null : _yearChoice,
                isExpanded: true,
                decoration: const InputDecoration(
                  labelText: 'Current class or academic year *',
                ),
                items: const [
                  DropdownMenuItem(value: 'class_11', child: Text('Class 11')),
                  DropdownMenuItem(value: 'class_12', child: Text('Class 12')),
                  DropdownMenuItem(value: 'year_1', child: Text('1st Year')),
                  DropdownMenuItem(value: 'year_2', child: Text('2nd Year')),
                  DropdownMenuItem(value: 'year_3', child: Text('3rd Year')),
                  DropdownMenuItem(value: 'year_4', child: Text('4th Year')),
                ],
                onChanged: (value) => setState(() {
                  _yearChoice = value ?? '';
                  _course = null;
                  _branch = null;
                  _courses = [];
                  _branches = [];
                  _courseQuery.clear();
                  _branchQuery.clear();
                }),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _courseQuery,
                onChanged: _searchCourse,
                decoration: InputDecoration(
                  labelText: _isHigherSecondary
                      ? 'Stream *'
                      : 'Course or degree *',
                  prefixIcon: const Icon(Icons.menu_book_outlined),
                  hintText: _isHigherSecondary
                      ? 'Science, commerce, humanities…'
                      : 'B.Tech, BA, B.Com, MBA…',
                ),
              ),
              if (_courses.isNotEmpty)
                ..._courses
                    .take(8)
                    .map(
                      (course) => ListTile(
                        dense: true,
                        leading: const Icon(Icons.book_outlined),
                        title: Text(course['name'] as String),
                        subtitle: Text(
                          '${course['discipline'] ?? course['education_level'] ?? 'General directory'} · Duration ${course['minimum_duration_years'] ?? '—'}–${course['maximum_duration_years'] ?? '—'} years',
                        ),
                        onTap: () => setState(() {
                          _course = course;
                          _branch = null;
                          _branches = [];
                          _duration =
                              '${course['typical_duration_years'] ?? ''}';
                          _graduationYear =
                              DateTime.now().year +
                              ((_duration.isEmpty
                                          ? 4
                                          : int.tryParse(_duration) ?? 4) -
                                      (_yearValue ?? 1))
                                  .clamp(0, 8);
                          _courseQuery.text = course['name'] as String;
                          _courses = [];
                        }),
                      ),
                    ),
              if (_isOtherCourse)
                Padding(
                  padding: const EdgeInsets.only(top: 10),
                  child: TextField(
                    controller: _customCourse,
                    decoration: const InputDecoration(
                      labelText: 'Course or stream name *',
                    ),
                  ),
                ),
              if (_requiresBranch) ...[
                const SizedBox(height: 12),
                TextField(
                  controller: _branchQuery,
                  onChanged: _searchBranch,
                  decoration: const InputDecoration(
                    labelText: 'Branch or specialisation *',
                    prefixIcon: Icon(Icons.account_tree_outlined),
                    hintText: 'Search course-linked options',
                  ),
                ),
                if (_branches.isNotEmpty)
                  ..._branches
                      .take(8)
                      .map(
                        (branch) => ListTile(
                          dense: true,
                          leading: const Icon(Icons.tune),
                          title: Text(branch['name'] as String),
                          subtitle: Text(
                            branch['discipline'] as String? ??
                                'General reference option',
                          ),
                          onTap: () => setState(() {
                            _branch = branch;
                            _branchQuery.text = branch['name'] as String;
                            _branches = [];
                          }),
                        ),
                      ),
                if (_isOtherBranch)
                  Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: TextField(
                      controller: _customBranch,
                      decoration: const InputDecoration(
                        labelText: 'Specialisation name *',
                      ),
                    ),
                  ),
              ],
              if (!_isHigherSecondary &&
                  _course != null &&
                  (_course!['minimum_duration_years'] as num?) != null &&
                  (_course!['maximum_duration_years'] as num?) != null) ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: _duration.isEmpty ? null : _duration,
                  decoration: const InputDecoration(
                    labelText: 'Programme duration',
                  ),
                  items:
                      List.generate(
                            (_course!['maximum_duration_years'] as num)
                                    .toInt() -
                                (_course!['minimum_duration_years'] as num)
                                    .toInt() +
                                1,
                            (i) =>
                                (_course!['minimum_duration_years'] as num)
                                    .toInt() +
                                i,
                          )
                          .map(
                            (duration) => DropdownMenuItem(
                              value: '$duration',
                              child: Text(
                                '$duration years${duration == (_course!['typical_duration_years'] as num?)?.toInt() ? ' · typical' : ''}',
                              ),
                            ),
                          )
                          .toList(),
                  onChanged: (value) => setState(() {
                    _duration = value ?? '';
                    _graduationYear =
                        DateTime.now().year +
                        ((int.tryParse(_duration) ?? 4) - (_yearValue ?? 1))
                            .clamp(0, 8);
                  }),
                ),
              ],
              const SizedBox(height: 12),
              TextFormField(
                initialValue: '$_graduationYear',
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: _isHigherSecondary
                      ? 'Expected completion year *'
                      : 'Expected graduation year *',
                ),
                onChanged: (value) =>
                    _graduationYear = int.tryParse(value) ?? _graduationYear,
              ),
              const SizedBox(height: 22),
              Text(
                'What interests you?',
                style: Theme.of(
                  context,
                ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 5),
              const Text(
                'Interests help personalize discovery. They do not determine academic eligibility.',
              ),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: _interests.take(36).map((interest) {
                  final id = interest['id'] as String;
                  final selected = _selectedInterests.contains(id);
                  return FilterChip(
                    label: Text(interest['name'] as String),
                    selected: selected,
                    onSelected: (value) => setState(() {
                      if (value) {
                        _selectedInterests.add(id);
                      } else {
                        _selectedInterests.remove(id);
                      }
                    }),
                  );
                }).toList(),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Explore Everything'),
                subtitle: const Text(
                  'Show all eligible opportunity types and topics.',
                ),
                value: _exploreEverything,
                onChanged: (value) =>
                    setState(() => _exploreEverything = value),
              ),
              const SizedBox(height: 12),
              Text(
                'Opportunity types (optional)',
                style: Theme.of(
                  context,
                ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
              Wrap(
                spacing: 8,
                children: _types.take(20).map((type) {
                  final id = type['id'] as String;
                  return FilterChip(
                    label: Text(type['name'] as String),
                    selected: _selectedTypes.contains(id),
                    onSelected: (value) => setState(() {
                      if (value) {
                        _selectedTypes.add(id);
                      } else {
                        _selectedTypes.remove(id);
                      }
                    }),
                  );
                }).toList(),
              ),
              const SizedBox(height: 12),
              Card(
                child: CheckboxListTile(
                  value: _adultAttested,
                  onChanged: (value) =>
                      setState(() => _adultAttested = value ?? false),
                  controlAffinity: ListTileControlAffinity.leading,
                  title: const Text(
                    'I confirm that I am 18 or older for this provisional local pilot. *',
                  ),
                  subtitle: const Text(
                    'Academic year is not used as proof of age. This acknowledgement stores no date of birth.',
                  ),
                ),
              ),
              if (_error != null)
                Semantics(
                  liveRegion: true,
                  child: Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: Text(
                      _error!,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.error,
                      ),
                    ),
                  ),
                ),
              if (_message != null)
                Text(_message!, style: const TextStyle(color: Colors.green)),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _saving ? null : _submit,
                child: _saving
                    ? const CircularProgressIndicator(color: Colors.white)
                    : const Text('Save onboarding and continue'),
              ),
              const Padding(
                padding: EdgeInsets.only(top: 12),
                child: Text(
                  'Manual institution details remain unverified until review. General courses do not confirm institution availability.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 12),
                ),
              ),
            ],
          ),
  );
}
