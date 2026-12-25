import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/brand_mark.dart';
import '../../config/app_config.dart';
import '../../data/mobile_api.dart';
import '../../data/models.dart';
import '../../data/repository.dart';

String _profileSkillLabel(Map<String, dynamic> item) {
  final custom = stringValue(item['custom_skill_name']).trim();
  if (custom.isNotEmpty) return custom;
  final catalogSkill = jsonMap(item['skill']);
  return stringValue(catalogSkill['name'], 'Skill unavailable');
}

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<Map<String, dynamic>> _load() async {
    final client = widget.repository.client;
    final id = client.auth.currentUser!.id;
    final results = await Future.wait<dynamic>([
      client
          .from('profiles')
          .select('display_name')
          .eq('user_id', id)
          .maybeSingle(),
      client.rpc('my_student_profile_details'),
      client.rpc('student_profile_completion'),
      client
          .from('student_verifications')
          .select('status,expires_at')
          .eq('user_id', id)
          .maybeSingle(),
      client
          .from('student_social_profiles')
          .select(
            'linkedin_url,instagram_url,github_url,portfolio_url,achievements',
          )
          .eq('user_id', id)
          .maybeSingle(),
      client
          .from('student_profile_skills')
          .select(
            'skill_id,custom_skill_name,skill:skills!student_profile_skills_skill_id_fkey(name)',
          )
          .eq('user_id', id),
      client.from('student_interests').select('interest_id').eq('user_id', id),
      client.from('student_custom_interests').select('name').eq('user_id', id),
      client
          .from('student_opportunity_preferences')
          .select('opportunity_type_id')
          .eq('user_id', id),
      client
          .from('student_discovery_preferences')
          .select('explore_everything,all_opportunity_types')
          .eq('user_id', id)
          .maybeSingle(),
      MobileUploadApi(client.auth, AppConfig.fromBuild).loadProfilePhoto(),
    ]);
    final completion = jsonMap(results[2]);
    final status = jsonMap(results[3]);
    final social = jsonMap(results[4]);
    final skills = jsonRows(results[5]);
    final interestIds = jsonRows(results[6 - 0]);
    return {
      'profile': jsonMap(results[0]),
      'details': jsonMap(results[1]),
      'completion': completion,
      'verification': status,
      'social': social,
      'skills': skills,
      'interests': jsonRows(results[6]),
      'custom_interests': jsonRows(results[7]),
      'types': jsonRows(results[8]),
      'preference': jsonMap(results[9]),
      'selected_interests': interestIds,
      'photo': results[10] as Uint8List?,
    };
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ProfileError(onRetry: () => setState(() => _future = _load()));
      }
      final data = snapshot.data!;
      final name = stringValue(
        jsonMap(data['profile'])['display_name'],
        'Student',
      );
      final completion = jsonMap(data['completion']);
      final verification = jsonMap(data['verification']);
      final social = jsonMap(data['social']);
      final details = jsonMap(data['details']);
      final skills = jsonRows(data['skills']);
      final skillLabels = skills.map(_profileSkillLabel).toList();
      final interests = jsonRows(data['interests']);
      final custom = jsonRows(data['custom_interests']);
      final types = jsonRows(data['types']);
      final photo = data['photo'] as Uint8List?;
      return ListView(
        padding: const EdgeInsets.fromLTRB(18, 10, 18, 28),
        children: [
          Text(
            'Your profile',
            style: Theme.of(
              context,
            ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          const Text('Private to you and authorized Zevunio administrators.'),
          const SizedBox(height: 18),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Row(
                children: [
                  Semantics(
                    image: true,
                    label: 'Profile photo of $name',
                    child: CircleAvatar(
                      radius: 28,
                      backgroundColor: const Color(0xFFECE9FF),
                      backgroundImage: photo == null
                          ? null
                          : MemoryImage(photo),
                      child: photo == null
                          ? Text(
                              _initials(name),
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                color: Color(0xFF594EC1),
                              ),
                            )
                          : null,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          name,
                          style: Theme.of(context).textTheme.titleLarge
                              ?.copyWith(fontWeight: FontWeight.w800),
                        ),
                        Text(
                          Supabase.instance.client.auth.currentUser?.email ??
                              '',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Edit profile',
                    onPressed: () => context.push('/profile/complete'),
                    icon: const Icon(Icons.edit_outlined),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          _InfoRow(
            label: 'Student verification',
            value: stringValue(
              verification['status'],
              'Not submitted',
            ).replaceAll('_', ' '),
          ),
          _InfoRow(
            label: 'Profile completion',
            value: completion['complete'] == true
                ? 'Complete'
                : 'Incomplete · ${completion['percentage'] ?? 0}%',
          ),
          if (details['bio'] is String && (details['bio'] as String).isNotEmpty)
            _InfoRow(label: 'About me', value: details['bio'] as String),
          _InfoRow(
            label: 'Skills',
            value: skillLabels.isEmpty
                ? 'No skills added yet'
                : skillLabels.join(', '),
          ),
          _InfoRow(
            label: 'Interests',
            value: interests.isEmpty && custom.isEmpty
                ? (jsonMap(data['preference'])['explore_everything'] == true
                      ? 'Explore Everything'
                      : 'No interests selected')
                : '${interests.length + custom.length} selected',
          ),
          _InfoRow(
            label: 'Opportunity preferences',
            value:
                jsonMap(data['preference'])['all_opportunity_types'] == true ||
                    types.isEmpty
                ? 'All opportunity types'
                : '${types.length} selected',
          ),
          _InfoRow(
            label: 'LinkedIn',
            value: stringValue(social['linkedin_url'], 'Not provided yet'),
          ),
          _InfoRow(
            label: 'Instagram',
            value: stringValue(social['instagram_url'], 'Not provided yet'),
          ),
          _InfoRow(
            label: 'GitHub',
            value: stringValue(social['github_url'], 'Not provided yet'),
          ),
          _InfoRow(
            label: 'Portfolio',
            value: stringValue(social['portfolio_url'], 'Not provided'),
          ),
          const SizedBox(height: 10),
          OutlinedButton.icon(
            onPressed: () => context.push('/profile/complete'),
            icon: const Icon(Icons.manage_accounts_outlined),
            label: const Text('Edit profile'),
          ),
          OutlinedButton.icon(
            onPressed: () => context.push('/referrals'),
            icon: const Icon(Icons.group_add_outlined),
            label: const Text('Refer & Earn and Z Points'),
          ),
          OutlinedButton.icon(
            onPressed: () => context.push('/settings'),
            icon: const Icon(Icons.settings_outlined),
            label: const Text('Settings'),
          ),
        ],
      );
    },
  );
}

String _initials(String name) =>
    name
        .trim()
        .split(RegExp(r'\s+'))
        .take(2)
        .map((part) => part.isEmpty ? '' : part[0].toUpperCase())
        .join()
        .isEmpty
    ? 'Z'
    : name
          .trim()
          .split(RegExp(r'\s+'))
          .take(2)
          .map((part) => part.isEmpty ? '' : part[0].toUpperCase())
          .join();

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: Theme.of(
                context,
              ).textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 4),
            Text(value, maxLines: 3, overflow: TextOverflow.ellipsis),
          ],
        ),
      ),
    ),
  );
}

class _ProfileError extends StatelessWidget {
  const _ProfileError({required this.onRetry});
  final VoidCallback onRetry;
  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Text('Your profile is temporarily unavailable.'),
        const SizedBox(height: 10),
        FilledButton(onPressed: onRetry, child: const Text('Retry')),
      ],
    ),
  );
}

class ProfileCompletionScreen extends StatefulWidget {
  const ProfileCompletionScreen({required this.repository, super.key});
  final ZevunioRepository repository;
  @override
  State<ProfileCompletionScreen> createState() =>
      _ProfileCompletionScreenState();
}

class _ProfileCompletionScreenState extends State<ProfileCompletionScreen> {
  final _name = TextEditingController();
  final _bio = TextEditingController();
  final _linkedin = TextEditingController();
  final _instagram = TextEditingController();
  final _github = TextEditingController();
  final _portfolio = TextEditingController();
  final _customSkill = TextEditingController();
  late Future<void> _load;
  List<Map<String, dynamic>> _skills = [];
  List<Map<String, dynamic>> _interests = [];
  final Set<String> _selectedSkills = {};
  final Set<String> _selectedInterests = {};
  final Set<String> _selectedTypes = {};
  bool _explore = false;
  bool _hasPhoto = false;
  XFile? _photo;
  bool _saving = false;
  String? _error;
  double _progress = 0;
  @override
  void initState() {
    super.initState();
    final user = Supabase.instance.client.auth.currentUser;
    final meta = user?.userMetadata?['display_name'];
    _name.text = meta is String ? meta : '';
    _load = _initialize();
  }

  @override
  void dispose() {
    for (final controller in [
      _name,
      _bio,
      _linkedin,
      _instagram,
      _github,
      _portfolio,
      _customSkill,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _initialize() async {
    final id = widget.repository.client.auth.currentUser!.id;
    final results = await Future.wait<dynamic>([
      widget.repository.taxonomy('skills'),
      widget.repository.taxonomy('interests'),
      widget.repository.profileDetails(),
      widget.repository.client.rpc('student_profile_completion'),
      widget.repository.client
          .from('student_profile_skills')
          .select('skill_id,custom_skill_name')
          .eq('user_id', id),
      widget.repository.client
          .from('student_interests')
          .select('interest_id')
          .eq('user_id', id),
      widget.repository.client
          .from('student_opportunity_preferences')
          .select('opportunity_type_id')
          .eq('user_id', id),
      widget.repository.client
          .from('student_discovery_preferences')
          .select('explore_everything')
          .eq('user_id', id)
          .maybeSingle(),
      widget.repository.client
          .from('profiles')
          .select('display_name')
          .eq('user_id', id)
          .maybeSingle(),
    ]);
    if (!mounted) return;
    final details = jsonMap(results[2]);
    final completion = jsonMap(results[3]);
    final skillRows = jsonRows(results[4]);
    final interestRows = jsonRows(results[5]);
    final typeRows = jsonRows(results[6]);
    final preference = jsonMap(results[7]);
    setState(() {
      _skills = results[0] as List<Map<String, dynamic>>;
      _interests = results[1] as List<Map<String, dynamic>>;
      _hasPhoto = details['photo_available'] == true;
      _progress = (completion['percentage'] as num?)?.toDouble() ?? 0;
      _bio.text = stringValue(details['bio']);
      _name.text = stringValue(jsonMap(results[8])['display_name'], _name.text);
      for (final row in skillRows) {
        if (row['skill_id'] is String) {
          _selectedSkills.add(row['skill_id'] as String);
        }
        if (row['custom_skill_name'] is String) {
          _customSkill.text = row['custom_skill_name'] as String;
        }
      }
      for (final row in interestRows) {
        if (row['interest_id'] is String) {
          _selectedInterests.add(row['interest_id'] as String);
        }
      }
      for (final row in typeRows) {
        if (row['opportunity_type_id'] is String) {
          _selectedTypes.add(row['opportunity_type_id'] as String);
        }
      }
      _explore = preference['explore_everything'] == true;
    });
  }

  Future<void> _pickPhoto() async {
    try {
      final photo = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: 4096,
        maxHeight: 4096,
        imageQuality: 90,
      );
      if (photo != null) setState(() => _photo = photo);
    } catch (_) {
      setState(
        () => _error =
            'Photo access was unavailable. Check your device permissions.',
      );
    }
  }

  Future<void> _save() async {
    if (_saving) return;
    if (_bio.text.trim().length < 20 ||
        _selectedSkills.isEmpty && _customSkill.text.trim().isEmpty ||
        _selectedInterests.isEmpty && !_explore ||
        _linkedin.text.trim().isEmpty ||
        _instagram.text.trim().isEmpty ||
        _github.text.trim().isEmpty ||
        !_hasPhoto && _photo == null) {
      setState(
        () => _error =
            'Complete every required field, including a photo, 20-character biography, one skill, an interest preference and all three social links.',
      );
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      if (_photo != null) {
        await MobileUploadApi(
          Supabase.instance.client.auth,
          AppConfig.fromBuild,
        ).uploadProfilePhoto(_photo!);
        _hasPhoto = true;
      }
      await widget.repository.saveProfile(
        name: _name.text.trim(),
        bio: _bio.text.trim(),
        linkedin: _linkedin.text.trim(),
        instagram: _instagram.text.trim(),
        github: _github.text.trim(),
        portfolio: _portfolio.text.trim().isEmpty
            ? null
            : _portfolio.text.trim(),
        skills: _selectedSkills.toList(),
        customSkills: _customSkill.text.trim().isEmpty
            ? []
            : [_customSkill.text.trim()],
        interests: _selectedInterests.toList(),
        exploreEverything: _explore,
        opportunityTypes: _selectedTypes.toList(),
      );
      final state = await widget.repository.accessState();
      if (!mounted) return;
      if (state.profileComplete && state.verified) {
        context.go('/home');
      } else {
        setState(
          () => _error =
              'The saved profile still has required items. Review the completion status and try again.',
        );
      }
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'The profile could not be confirmed. Review the fields and retry.',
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
        appBar: AppBar(
          leading: IconButton(
            tooltip: 'Back',
            onPressed: () => context.go('/verification'),
            icon: const Icon(Icons.arrow_back),
          ),
          title: const Text('Complete your profile'),
        ),
        body: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const BrandMark(),
            const SizedBox(height: 14),
            Text(
              'Complete your profile',
              style: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 7),
            LinearProgressIndicator(value: (_progress / 100).clamp(0, 1)),
            const SizedBox(height: 18),
            Center(
              child: InkWell(
                onTap: _pickPhoto,
                borderRadius: BorderRadius.circular(60),
                child: CircleAvatar(
                  radius: 50,
                  backgroundColor: const Color(0xFFECE9FF),
                  backgroundImage: _photo == null
                      ? null
                      : FileImage(File(_photo!.path)),
                  child: _photo == null
                      ? const Icon(Icons.add_a_photo_outlined, size: 29)
                      : null,
                ),
              ),
            ),
            const Center(
              child: Padding(
                padding: EdgeInsets.only(top: 7),
                child: Text('Profile photograph *'),
              ),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _name,
              textCapitalization: TextCapitalization.words,
              decoration: const InputDecoration(labelText: 'Full name *'),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _bio,
              minLines: 4,
              maxLines: 6,
              maxLength: 500,
              decoration: const InputDecoration(
                labelText: 'Biography *',
                hintText:
                    'Tell the Zevunio community what you are interested in (20–500 characters).',
              ),
            ),
            const SizedBox(height: 10),
            Text(
              'Skills *',
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
            ),
            Wrap(
              spacing: 7,
              children: _skills.take(40).map((item) {
                final id = item['id'] as String;
                return FilterChip(
                  label: Text(item['name'] as String),
                  selected: _selectedSkills.contains(id),
                  onSelected: (value) => setState(() {
                    if (value) {
                      _selectedSkills.add(id);
                    } else {
                      _selectedSkills.remove(id);
                    }
                  }),
                );
              }).toList(),
            ),
            TextField(
              controller: _customSkill,
              decoration: const InputDecoration(
                labelText: 'Custom skill (optional)',
              ),
            ),
            const SizedBox(height: 12),
            Text(
              'Interests *',
              style: Theme.of(
                context,
              ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
            ),
            Wrap(
              spacing: 7,
              children: _interests.take(65).map((item) {
                final id = item['id'] as String;
                return FilterChip(
                  label: Text(item['name'] as String),
                  selected: _selectedInterests.contains(id),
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
              value: _explore,
              onChanged: (value) => setState(() => _explore = value),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _linkedin,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                labelText: 'LinkedIn profile URL *',
                hintText: 'https://linkedin.com/in/your-name',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _instagram,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                labelText: 'Instagram profile URL *',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _github,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                labelText: 'GitHub profile URL *',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _portfolio,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                labelText: 'Portfolio (optional)',
              ),
            ),
            if (_error != null)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Text(
                  _error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: _saving
                  ? const CircularProgressIndicator(color: Colors.white)
                  : const Text('Save and continue'),
            ),
          ],
        ),
      );
    },
  );
}
