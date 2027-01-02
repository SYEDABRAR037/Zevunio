import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/brand_mark.dart';
import '../../app/theme.dart';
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

bool isValidRequiredSocialProfileUrl(String value, String platform) {
  final url = value.trim();
  if (url.contains(RegExp(r'\s|[?#]'))) return false;
  final pattern = switch (platform) {
    'linkedin' => RegExp(
      r'^https://(www\.)?linkedin\.com/in/[a-z0-9][a-z0-9-]{1,99}/?$',
      caseSensitive: false,
    ),
    'instagram' => RegExp(
      r'^https://(www\.)?instagram\.com/[a-z0-9._]{1,30}/?$',
      caseSensitive: false,
    ),
    'github' => RegExp(
      r'^https://(www\.)?github\.com/[a-z0-9-]{1,39}/?$',
      caseSensitive: false,
    ),
    _ => null,
  };
  if (pattern == null || !pattern.hasMatch(url)) return false;
  final handle = url.split('/').where((part) => part.isNotEmpty).last;
  return !const {
    'username',
    'yourname',
    'example',
    'placeholder',
    'your-user',
    'test',
    'null',
    'na',
    'n-a',
    'profile',
  }.contains(handle.toLowerCase());
}

List<String> _multilineValues(String value) => value
    .split('\n')
    .map((item) => item.trim())
    .where((item) => item.isNotEmpty)
    .toList(growable: false);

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
        return _ProfileError(
          onRetry: () {
            final retry = _load();
            setState(() {
              _future = retry;
            });
          },
        );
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
                      backgroundColor: ZevunioColors.paleMint,
                      backgroundImage: photo == null
                          ? null
                          : MemoryImage(photo),
                      child: photo == null
                          ? Text(
                              _initials(name),
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                color: ZevunioColors.forestTeal,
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
            onPressed: () => context.push('/ambassadors'),
            icon: const Icon(Icons.campaign_outlined),
            label: const Text('Campus Ambassador'),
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
  const ProfileCompletionScreen({
    required this.repository,
    this.pickPhoto,
    this.uploadPhoto,
    super.key,
  });
  final ZevunioRepository repository;
  final Future<XFile?> Function()? pickPhoto;
  final Future<String> Function(XFile image)? uploadPhoto;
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
  final _customInterests = TextEditingController();
  final _achievements = TextEditingController();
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
  String? _loadedUserId;
  String? _activeUserId;
  StreamSubscription<String?>? _authSubscription;
  @override
  void initState() {
    super.initState();
    final user = widget.repository.client.auth.currentUser;
    _activeUserId = widget.repository.currentUserId;
    final meta = user?.userMetadata?['display_name'];
    _name.text = meta is String ? meta : '';
    _authSubscription = widget.repository.currentUserIdChanges.listen(
      _handleAccountChange,
    );
    _load = _initialize();
  }

  void _handleAccountChange(String? userId) {
    if (!mounted || userId == _activeUserId) return;
    _activeUserId = userId;
    setState(() {
      _loadedUserId = null;
      _hasPhoto = false;
      _photo = null;
      _progress = 0;
      _error = null;
      _name.clear();
      _bio.clear();
      _linkedin.clear();
      _instagram.clear();
      _github.clear();
      _portfolio.clear();
      _customSkill.clear();
      _customInterests.clear();
      _achievements.clear();
      _selectedSkills.clear();
      _selectedInterests.clear();
      _selectedTypes.clear();
      _explore = false;
      _load = userId == null
          ? Future<void>.error(const AuthException('Sign in to continue.'))
          : _initialize();
    });
  }

  @override
  void dispose() {
    unawaited(_authSubscription?.cancel());
    for (final controller in [
      _name,
      _bio,
      _linkedin,
      _instagram,
      _github,
      _portfolio,
      _customSkill,
      _customInterests,
      _achievements,
    ]) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _initialize() async {
    final id = widget.repository.currentUserId;
    if (id == null) throw const AuthException('Sign in to continue.');
    final data = await widget.repository.profileEditorData();
    if (!mounted) return;
    if (widget.repository.currentUserId != id) {
      throw const AuthException('Account changed while loading your profile.');
    }
    final details = jsonMap(data['details']);
    final completion = jsonMap(data['completion']);
    final social = jsonMap(data['social']);
    final skillRows = jsonRows(data['skills']);
    final interestRows = jsonRows(data['interests']);
    final customInterestRows = jsonRows(data['custom_interests']);
    final typeRows = jsonRows(data['opportunity_types']);
    final preference = jsonMap(data['preferences']);
    final achievements = social['achievements'];
    setState(() {
      _loadedUserId = id;
      _skills = jsonRows(data['skills_catalog']);
      _interests = jsonRows(data['interests_catalog']);
      _hasPhoto = details['photo_available'] == true;
      _progress = (completion['percentage'] as num?)?.toDouble() ?? 0;
      _bio.text = stringValue(details['bio']);
      _name.text = stringValue(
        jsonMap(data['profile'])['display_name'],
        _name.text,
      );
      _linkedin.text = stringValue(social['linkedin_url']);
      _instagram.text = stringValue(social['instagram_url']);
      _github.text = stringValue(social['github_url']);
      _portfolio.text = stringValue(social['portfolio_url']);
      _customInterests.text = customInterestRows
          .map((row) => stringValue(row['name']))
          .where((value) => value.isNotEmpty)
          .join('\n');
      _achievements.text = achievements is List
          ? achievements.whereType<String>().join('\n')
          : '';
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
      final photo = widget.pickPhoto == null
          ? await ImagePicker().pickImage(
              source: ImageSource.gallery,
              maxWidth: 4096,
              maxHeight: 4096,
              imageQuality: 90,
            )
          : await widget.pickPhoto!();
      if (photo != null && mounted) setState(() => _photo = photo);
    } catch (_) {
      if (mounted) {
        setState(
          () => _error =
              'Photo access was unavailable. Check your device permissions.',
        );
      }
    }
  }

  Future<void> _save() async {
    if (_saving) return;
    final userId = _loadedUserId;
    if (userId == null || widget.repository.currentUserId != userId) {
      setState(
        () => _error =
            'Your account changed. Reopen profile completion before saving.',
      );
      return;
    }
    final customInterests = _multilineValues(_customInterests.text);
    final achievements = _multilineValues(_achievements.text);
    if (_bio.text.trim().length < 20 ||
        _selectedSkills.isEmpty && _customSkill.text.trim().isEmpty ||
        _selectedInterests.isEmpty && customInterests.isEmpty && !_explore ||
        !isValidRequiredSocialProfileUrl(_linkedin.text, 'linkedin') ||
        !isValidRequiredSocialProfileUrl(_instagram.text, 'instagram') ||
        !isValidRequiredSocialProfileUrl(_github.text, 'github') ||
        !_hasPhoto && _photo == null ||
        customInterests.length > 20 ||
        customInterests.any((value) => value.length < 2 || value.length > 80) ||
        achievements.length > 10 ||
        achievements.any((value) => value.length > 200)) {
      setState(
        () => _error =
            'Complete every required field with valid HTTPS social profile links. Custom interests are limited to 20 entries and achievements to 10 entries of 200 characters or fewer.',
      );
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      if (_photo != null) {
        if (widget.uploadPhoto == null) {
          await MobileUploadApi(
            widget.repository.client.auth,
            AppConfig.fromBuild,
          ).uploadProfilePhoto(_photo!);
        } else {
          await widget.uploadPhoto!(_photo!);
        }
        if (!mounted || widget.repository.currentUserId != userId) return;
        _hasPhoto = true;
      }
      if (widget.repository.currentUserId != userId) {
        throw const AuthException('Account changed while saving your profile.');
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
        customInterests: customInterests,
        achievements: achievements,
        exploreEverything: _explore,
        opportunityTypes: _selectedTypes.toList(),
      );
      if (!mounted || widget.repository.currentUserId != userId) return;
      final state = await widget.repository.accessState();
      if (!mounted || widget.repository.currentUserId != userId) return;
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
      if (snapshot.hasError) {
        return _ProfileError(
          onRetry: () {
            final retry = _initialize();
            setState(() {
              _load = retry;
            });
          },
        );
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
                  backgroundColor: ZevunioColors.paleMint,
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
            TextField(
              controller: _customInterests,
              minLines: 1,
              maxLines: 3,
              decoration: const InputDecoration(
                labelText: 'Custom interests (optional)',
                hintText: 'Enter one interest per line',
              ),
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
            const SizedBox(height: 10),
            TextField(
              controller: _achievements,
              minLines: 1,
              maxLines: 4,
              decoration: const InputDecoration(
                labelText: 'Achievements (optional)',
                hintText: 'Enter one achievement per line',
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
