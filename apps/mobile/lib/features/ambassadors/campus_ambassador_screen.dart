import 'dart:async';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../config/app_config.dart';
import '../../data/models.dart';
import 'ambassador_models.dart';
import 'ambassador_repository.dart';

enum AmbassadorPanel {
  overview('Overview', Icons.space_dashboard_outlined),
  applications('Programmes and applications', Icons.assignment_outlined),
  training('Training centre', Icons.school_outlined),
  campaigns('Campaigns', Icons.campaign_outlined),
  tasks('Tasks and contributions', Icons.task_alt_outlined),
  growth('Growth links and analytics', Icons.qr_code_2_outlined),
  impact('Impact Score and Z Points', Icons.insights_outlined),
  recognition(
    'Achievements and certificates',
    Icons.workspace_premium_outlined,
  ),
  leaderboard('Leaderboard', Icons.leaderboard_outlined),
  resources('Approved resources', Icons.folder_open_outlined),
  partnerships('Campus proposals', Icons.handshake_outlined);

  const AmbassadorPanel(this.label, this.icon);
  final String label;
  final IconData icon;
}

class CampusAmbassadorScreen extends StatefulWidget {
  const CampusAmbassadorScreen({required this.repository, super.key});
  final AmbassadorRepository repository;

  @override
  State<CampusAmbassadorScreen> createState() => _CampusAmbassadorScreenState();
}

class _CampusAmbassadorScreenState extends State<CampusAmbassadorScreen> {
  late Future<_AmbassadorWorkspace> _workspace;
  late String? _accountId;
  StreamSubscription<AuthState>? _auth;
  String? _membershipId;
  AmbassadorPanel _panel = AmbassadorPanel.overview;

  @override
  void initState() {
    super.initState();
    _accountId = widget.repository.client.auth.currentUser?.id;
    _workspace = _load();
    _auth = widget.repository.client.auth.onAuthStateChange.listen((state) {
      final next = state.session?.user.id;
      if (next != _accountId && mounted) {
        setState(() {
          _accountId = next;
          _membershipId = null;
          _panel = AmbassadorPanel.overview;
          _workspace = _load();
        });
      }
    });
  }

  @override
  void dispose() {
    _auth?.cancel();
    super.dispose();
  }

  Future<_AmbassadorWorkspace> _load() async {
    final account = widget.repository.client.auth.currentUser?.id;
    if (account == null) throw const AuthException('Sign in to continue.');
    final values = await Future.wait<Object>([
      widget.repository.publicProgrammes(),
      widget.repository.availableCohorts(),
      widget.repository.applications(),
      widget.repository.memberships(),
    ]);
    if (widget.repository.client.auth.currentUser?.id != account) {
      throw const AuthException(
        'Account changed while loading this workspace.',
      );
    }
    final memberships = values[3] as List<Map<String, dynamic>>;
    final selected = memberships.cast<Map<String, dynamic>?>().firstWhere(
      (item) => item?['membership_id'] == _membershipId,
      orElse: () => null,
    );
    final memberId = stringValue(selected?['membership_id']);
    return _AmbassadorWorkspace(
      programmes: values[0] as List<Map<String, dynamic>>,
      cohorts: values[1] as List<Map<String, dynamic>>,
      applications: values[2] as List<Map<String, dynamic>>,
      memberships: memberships,
      membershipId: memberId.isEmpty
          ? (memberships.isEmpty
                ? null
                : stringValue(memberships.first['membership_id']))
          : memberId,
    );
  }

  Future<void> _refresh() async {
    final future = _load();
    setState(() => _workspace = future);
    try {
      final value = await future;
      if (mounted) setState(() => _membershipId = value.membershipId);
    } catch (_) {
      // The FutureBuilder presents a retry state. No data is retained across
      // account changes, and authorization errors remain visible as errors.
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Campus Ambassador'),
      actions: [
        IconButton(
          tooltip: 'Refresh ambassador information',
          onPressed: _refresh,
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: FutureBuilder<_AmbassadorWorkspace>(
      future: _workspace,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return _ErrorPanel(
            message:
                'Ambassador information could not be loaded. Your access remains protected.',
            retry: _refresh,
          );
        }
        final workspace = snapshot.data!;
        final memberships = workspace.memberships;
        final membership = memberships.cast<Map<String, dynamic>?>().firstWhere(
          (item) => item?['membership_id'] == _membershipId,
          orElse: () => null,
        );
        final activeMembership =
            membership ?? (memberships.isEmpty ? null : memberships.first);
        final activeId = stringValue(activeMembership?['membership_id']);
        final normalized = workspace.withMembership(
          activeId.isEmpty ? null : activeId,
        );
        return RefreshIndicator(
          onRefresh: _refresh,
          child: ListView(
            key: const PageStorageKey('ambassador-workspace'),
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 32),
            children: [
              Text(
                'Campus Ambassador',
                style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 5),
              const Text(
                'Programme applications, contributions and verified campus impact.',
              ),
              if (memberships.length > 1) ...[
                const SizedBox(height: 14),
                DropdownButtonFormField<String>(
                  key: ValueKey('ambassador-membership-$activeId'),
                  initialValue: activeId,
                  decoration: const InputDecoration(
                    labelText: 'Programme membership',
                  ),
                  items: memberships.map((item) {
                    final id = stringValue(item['membership_id']);
                    return DropdownMenuItem(
                      value: id,
                      child: Text(
                        '${item['programme_name']} · ${item['cohort_name']}',
                      ),
                    );
                  }).toList(),
                  onChanged: (id) => setState(() {
                    _membershipId = id;
                    _panel = AmbassadorPanel.overview;
                  }),
                ),
              ],
              const SizedBox(height: 12),
              DropdownButtonFormField<AmbassadorPanel>(
                key: ValueKey('ambassador-panel-${_panel.name}'),
                initialValue: _panel,
                decoration: const InputDecoration(
                  labelText: 'Campus Ambassador workspace',
                ),
                items: AmbassadorPanel.values
                    .map(
                      (panel) => DropdownMenuItem(
                        value: panel,
                        child: Text(
                          panel.label,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    )
                    .toList(),
                onChanged: (panel) =>
                    setState(() => _panel = panel ?? AmbassadorPanel.overview),
              ),
              const SizedBox(height: 14),
              _PanelBody(
                panel: _panel,
                workspace: normalized,
                repository: widget.repository,
                onChanged: _refresh,
                onPanel: (panel) => setState(() => _panel = panel),
              ),
            ],
          ),
        );
      },
    ),
  );
}

class _AmbassadorWorkspace {
  const _AmbassadorWorkspace({
    required this.programmes,
    required this.cohorts,
    required this.applications,
    required this.memberships,
    required this.membershipId,
  });
  final List<Map<String, dynamic>> programmes;
  final List<Map<String, dynamic>> cohorts;
  final List<Map<String, dynamic>> applications;
  final List<Map<String, dynamic>> memberships;
  final String? membershipId;

  _AmbassadorWorkspace withMembership(String? id) => _AmbassadorWorkspace(
    programmes: programmes,
    cohorts: cohorts,
    applications: applications,
    memberships: memberships,
    membershipId: id,
  );
}

class _PanelBody extends StatelessWidget {
  const _PanelBody({
    required this.panel,
    required this.workspace,
    required this.repository,
    required this.onChanged,
    required this.onPanel,
  });
  final AmbassadorPanel panel;
  final _AmbassadorWorkspace workspace;
  final AmbassadorRepository repository;
  final Future<void> Function() onChanged;
  final ValueChanged<AmbassadorPanel> onPanel;

  @override
  Widget build(BuildContext context) {
    final member = workspace.memberships
        .cast<Map<String, dynamic>?>()
        .firstWhere(
          (item) => item?['membership_id'] == workspace.membershipId,
          orElse: () => null,
        );
    final memberId = workspace.membershipId;
    if (panel == AmbassadorPanel.applications) {
      return _ApplicationsPanel(
        workspace: workspace,
        repository: repository,
        onChanged: onChanged,
      );
    }
    if (panel == AmbassadorPanel.overview) {
      return _OverviewPanel(
        workspace: workspace,
        member: member,
        repository: repository,
        onChanged: onChanged,
        onPanel: onPanel,
      );
    }
    if (memberId == null || member == null) {
      return _EmptyPanel(
        title: 'No membership workspace yet',
        detail:
            'You can review programme information and your application status while applications are available.',
        action: 'Open programmes and applications',
        onPressed: () => onPanel(AmbassadorPanel.applications),
      );
    }
    final status = stringValue(member['status']);
    final workspaceAuthorized = member['currently_authorized'] == true;
    final trainingAllowed =
        status == 'training_pending' ||
        stringValue(member['training_review_status']) == 'changes_requested';
    if (!workspaceAuthorized &&
        panel != AmbassadorPanel.recognition &&
        panel != AmbassadorPanel.applications &&
        !(panel == AmbassadorPanel.training && trainingAllowed)) {
      return _StatusCard(
        title: 'This workspace section is restricted',
        detail:
            'Current membership status is ${ambassadorStatusLabel(status)} and training review is ${ambassadorStatusLabel(member['training_review_status'])}. Programme access is checked again by the server.',
        icon: Icons.lock_outline,
        warning: true,
      );
    }
    return switch (panel) {
      AmbassadorPanel.training => _TrainingPanel(
        repository: repository,
        membershipId: memberId,
        onChanged: onChanged,
      ),
      AmbassadorPanel.campaigns => _CampaignPanel(
        repository: repository,
        membershipId: memberId,
        onPanel: onPanel,
      ),
      AmbassadorPanel.tasks => _TasksPanel(
        repository: repository,
        membershipId: memberId,
        onChanged: onChanged,
      ),
      AmbassadorPanel.growth => _GrowthPanel(
        repository: repository,
        membershipId: memberId,
        campaignsFuture: repository.campaigns(memberId),
      ),
      AmbassadorPanel.impact => _ImpactPanel(
        repository: repository,
        membershipId: memberId,
      ),
      AmbassadorPanel.recognition => _RecognitionPanel(
        repository: repository,
        membershipId: memberId,
        onChanged: onChanged,
      ),
      AmbassadorPanel.leaderboard => _LeaderboardPanel(
        repository: repository,
        membershipId: memberId,
        member: member,
        onChanged: onChanged,
      ),
      AmbassadorPanel.resources => _ResourcesPanel(
        repository: repository,
        membershipId: memberId,
      ),
      AmbassadorPanel.partnerships => _PartnershipPanel(
        repository: repository,
        membershipId: memberId,
        onChanged: onChanged,
      ),
      _ => const SizedBox.shrink(),
    };
  }
}

class _OverviewPanel extends StatefulWidget {
  const _OverviewPanel({
    required this.workspace,
    required this.member,
    required this.repository,
    required this.onChanged,
    required this.onPanel,
  });
  final _AmbassadorWorkspace workspace;
  final Map<String, dynamic>? member;
  final AmbassadorRepository repository;
  final Future<void> Function() onChanged;
  final ValueChanged<AmbassadorPanel> onPanel;
  @override
  State<_OverviewPanel> createState() => _OverviewPanelState();
}

class _OverviewPanelState extends State<_OverviewPanel> {
  late Future<Map<String, dynamic>>? _growth;
  late Future<Map<String, dynamic>>? _training;

  @override
  void initState() {
    super.initState();
    _loadMember();
  }

  @override
  void didUpdateWidget(covariant _OverviewPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.workspace.membershipId != widget.workspace.membershipId) {
      _loadMember();
    }
  }

  void _loadMember() {
    final id = widget.workspace.membershipId;
    _growth = id == null ? null : widget.repository.growth(id);
    _training = id == null ? null : widget.repository.training(id);
  }

  @override
  Widget build(BuildContext context) {
    final member = widget.member;
    if (member == null) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const _StatusCard(
            title: 'Explore the programme',
            detail:
                'Learn about current cohorts, eligibility and responsibilities. Application intake remains controlled by programme settings.',
            icon: Icons.explore_outlined,
          ),
          const SizedBox(height: 10),
          FilledButton.icon(
            onPressed: () => widget.onPanel(AmbassadorPanel.applications),
            icon: const Icon(Icons.assignment_outlined),
            label: const Text('View programmes and applications'),
          ),
          const SizedBox(height: 18),
          Text(
            'Your applications',
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          if (widget.workspace.applications.isEmpty)
            const _QuietEmpty('No application records yet.'),
          ...widget.workspace.applications.map(
            (item) => _ApplicationStatusCard(item: item),
          ),
        ],
      );
    }
    final status = stringValue(member['status'], 'unknown');
    final authorized = member['currently_authorized'] == true;
    final trainingStatus = stringValue(
      member['training_review_status'],
      'pending',
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _StatusCard(
          title: '${stringValue(member['programme_name'])} · $status',
          detail:
              '${stringValue(member['college_name'], 'Institution unavailable')} · ${stringValue(member['cohort_name'])}\nProgramme dates ${_date(member['starts_at'])} – ${_date(member['ends_at'])}.',
          icon: authorized ? Icons.verified_outlined : Icons.pending_outlined,
          warning: !authorized,
        ),
        if (const {'training_pending', 'active', 'suspended'}.contains(status))
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () =>
                  _withdraw(context, stringValue(member['membership_id'])),
              icon: const Icon(Icons.logout),
              label: const Text('Withdraw from this programme'),
            ),
          ),
        const SizedBox(height: 12),
        if (status == 'training_pending' || trainingStatus != 'approved') ...[
          _StatusCard(
            title: 'Membership onboarding',
            detail:
                'Training review is ${ambassadorStatusLabel(trainingStatus)}. Completing training does not activate membership. An authorized reviewer decides activation.',
            icon: Icons.school_outlined,
            warning: true,
          ),
          const SizedBox(height: 8),
        ],
        if (status == 'expired' ||
            status == 'revoked' ||
            status == 'suspended' ||
            status == 'withdrawn')
          const _StatusCard(
            title: 'Workspace access is limited',
            detail:
                'Your current membership state controls which programme actions are available. Contact programme support if you need clarification.',
            icon: Icons.lock_outline,
            warning: true,
          ),
        if (_growth != null)
          FutureBuilder<Map<String, dynamic>>(
            future: _growth,
            builder: (context, snapshot) {
              if (!snapshot.hasData) {
                return const Card(
                  child: ListTile(
                    title: Text('Impact and referrals'),
                    subtitle: Text('Loading current totals…'),
                  ),
                );
              }
              final data = snapshot.data!;
              if (data['enabled'] != true) {
                return Card(
                  child: ListTile(
                    leading: const Icon(Icons.insights_outlined),
                    title: const Text('Growth reporting'),
                    subtitle: Text(
                      stringValue(
                        data['message'],
                        'This feature is currently unavailable.',
                      ),
                    ),
                  ),
                );
              }
              return Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _MetricCard(
                    label: 'Impact Score',
                    value: data['impact_score'],
                    icon: Icons.insights_outlined,
                  ),
                  _MetricCard(
                    label: 'Qualified referrals',
                    value: data['qualified_referrals'],
                    icon: Icons.group_outlined,
                  ),
                  _MetricCard(
                    label: 'Approved contributions',
                    value: data['approved_contributions'],
                    icon: Icons.task_alt_outlined,
                  ),
                  _MetricCard(
                    label: 'Z Points',
                    value: data['z_points_balance'],
                    icon: Icons.stars_outlined,
                  ),
                ],
              );
            },
          ),
        const SizedBox(height: 12),
        Text(
          'Your workspace',
          style: Theme.of(
            context,
          ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 5),
        ...AmbassadorPanel.values
            .where(
              (item) =>
                  item != AmbassadorPanel.overview &&
                  item != AmbassadorPanel.applications,
            )
            .map(
              (item) => Card(
                child: ListTile(
                  leading: Icon(item.icon),
                  title: Text(item.label),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => widget.onPanel(item),
                ),
              ),
            ),
        if (_training != null)
          FutureBuilder<Map<String, dynamic>>(
            future: _training,
            builder: (context, snapshot) {
              if (!snapshot.hasData) return const SizedBox.shrink();
              final modules = jsonRows(snapshot.data!['modules']);
              final required = modules
                  .where((item) => item['required'] == true)
                  .toList();
              final done = required
                  .where((item) => item['status'] == 'completed')
                  .length;
              return Semantics(
                label:
                    'Required training progress, $done of ${required.length} modules complete',
                child: LinearProgressIndicator(
                  value: required.isEmpty ? 0 : done / required.length,
                  minHeight: 7,
                ),
              );
            },
          ),
      ],
    );
  }

  Future<void> _withdraw(BuildContext context, String membershipId) async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Withdraw from the programme?'),
        content: const Text(
          'This ends your current membership. Programme access will not be restored automatically.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Keep membership'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Withdraw'),
          ),
        ],
      ),
    );
    if (confirm != true || !context.mounted) return;
    try {
      await widget.repository.withdrawMembership(membershipId);
      await widget.onChanged();
      if (context.mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Membership withdrawn.')));
      }
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Membership could not be withdrawn.')),
        );
      }
    }
  }
}

class _ApplicationsPanel extends StatefulWidget {
  const _ApplicationsPanel({
    required this.workspace,
    required this.repository,
    required this.onChanged,
  });
  final _AmbassadorWorkspace workspace;
  final AmbassadorRepository repository;
  final Future<void> Function() onChanged;
  @override
  State<_ApplicationsPanel> createState() => _ApplicationsPanelState();
}

class _ApplicationsPanelState extends State<_ApplicationsPanel> {
  bool _busy = false;
  String? _feedback;

  Future<void> _edit(
    Map<String, dynamic> cohort, {
    Map<String, dynamic>? existing,
  }) async {
    final motivation = TextEditingController(
      text: stringValue(existing?['motivation']),
    );
    final leadership = TextEditingController(
      text: stringValue(existing?['leadership_experience']),
    );
    final outreach = TextEditingController(
      text: stringValue(existing?['campus_outreach_proposal']),
    );
    bool terms = false;
    bool conduct = false;
    var error = '';
    await showDialog<void>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialog) => AlertDialog(
          title: Text(
            existing == null ? 'Application draft' : 'Revise application',
          ),
          content: SizedBox(
            width: 520,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(
                    controller: motivation,
                    maxLength: 3000,
                    minLines: 3,
                    maxLines: 6,
                    decoration: const InputDecoration(
                      labelText: 'Why do you want to join?',
                    ),
                  ),
                  TextField(
                    controller: leadership,
                    maxLength: 3000,
                    minLines: 3,
                    maxLines: 6,
                    decoration: const InputDecoration(
                      labelText: 'Leadership experience',
                    ),
                  ),
                  TextField(
                    controller: outreach,
                    maxLength: 3000,
                    minLines: 3,
                    maxLines: 6,
                    decoration: const InputDecoration(
                      labelText: 'Campus outreach proposal',
                    ),
                  ),
                  const SizedBox(height: 8),
                  CheckboxListTile(
                    value: terms,
                    onChanged: (value) =>
                        setDialog(() => terms = value == true),
                    title: const Text('I acknowledge the programme terms'),
                    controlAffinity: ListTileControlAffinity.leading,
                    contentPadding: EdgeInsets.zero,
                  ),
                  CheckboxListTile(
                    value: conduct,
                    onChanged: (value) =>
                        setDialog(() => conduct = value == true),
                    title: const Text('I acknowledge the code of conduct'),
                    controlAffinity: ListTileControlAffinity.leading,
                    contentPadding: EdgeInsets.zero,
                  ),
                  if (error.isNotEmpty)
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        error,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: _busy
                  ? null
                  : () async {
                      if (motivation.text.trim().length < 20 ||
                          leadership.text.trim().length < 20 ||
                          outreach.text.trim().length < 20) {
                        setDialog(
                          () => error =
                              'Each response needs at least 20 characters.',
                        );
                        return;
                      }
                      setState(() => _busy = true);
                      try {
                        final id = await widget.repository.saveApplication(
                          cohortId: stringValue(cohort['cohort_id']),
                          motivation: motivation.text.trim(),
                          leadershipExperience: leadership.text.trim(),
                          campusProposal: outreach.text.trim(),
                          applicationId:
                              stringValue(existing?['application_id']).isEmpty
                              ? null
                              : stringValue(existing?['application_id']),
                        );
                        if (terms && conduct) {
                          final policies = _policyIds(cohort);
                          if (policies.$1 == null || policies.$2 == null) {
                            throw const FormatException(
                              'Current programme policy details are unavailable. Draft saved without submission.',
                            );
                          }
                          await widget.repository.submitApplication(
                            applicationId: id,
                            termsPolicyId: policies.$1!,
                            conductPolicyId: policies.$2!,
                          );
                        }
                        if (dialogContext.mounted) Navigator.pop(dialogContext);
                        await widget.onChanged();
                        if (mounted) {
                          setState(
                            () => _feedback = terms && conduct
                                ? 'Application submitted for review.'
                                : 'Draft saved. Select both policy acknowledgements before submitting.',
                          );
                        }
                      } catch (exception) {
                        setDialog(
                          () => error =
                              'The application could not be saved. ${_safeError(exception)}',
                        );
                      } finally {
                        if (mounted) setState(() => _busy = false);
                      }
                    },
              child: _busy
                  ? const SizedBox.square(
                      dimension: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Save draft / submit'),
            ),
          ],
        ),
      ),
    );
    motivation.dispose();
    leadership.dispose();
    outreach.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      const _SectionIntro(
        title: 'Programmes and applications',
        description:
            'Application intake is controlled by current programme settings. Your verified institution and student details are reused by the review workflow.',
      ),
      if (_feedback != null) _FeedbackNote(_feedback!),
      if (widget.workspace.cohorts.isEmpty)
        const _EmptyPanel(
          title: 'No open cohorts',
          detail:
              'There are no application cohorts available to your account right now.',
        ),
      ...widget.workspace.cohorts.map((cohort) {
        final application = widget.workspace.applications
            .where((item) => item['cohort_id'] == cohort['cohort_id'])
            .firstOrNull;
        return Card(
          margin: const EdgeInsets.only(top: 10),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${cohort['programme_name']} · ${cohort['cohort_name']}',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 5),
                Text(stringValue(cohort['programme_description'])),
                if (stringValue(
                  cohort['eligibility_description'],
                ).isNotEmpty) ...[
                  const SizedBox(height: 7),
                  Text('Eligibility · ${cohort['eligibility_description']}'),
                ],
                if (stringValue(cohort['cohort_description']).isNotEmpty) ...[
                  const SizedBox(height: 5),
                  Text(stringValue(cohort['cohort_description'])),
                ],
                const SizedBox(height: 8),
                Text(
                  'Applications ${_date(cohort['application_opens_at'])} – ${_date(cohort['application_closes_at'])}',
                ),
                Text(
                  'Programme ${_date(cohort['starts_at'])} – ${_date(cohort['ends_at'])}',
                ),
                _PolicyText(
                  title: 'Terms',
                  body: stringValue(
                    jsonMap(cohort['terms'])['body'],
                    'Terms are unavailable.',
                  ),
                ),
                _PolicyText(
                  title: 'Code of conduct',
                  body: stringValue(
                    jsonMap(cohort['conduct'])['body'],
                    'Conduct policy is unavailable.',
                  ),
                ),
                if (application != null) ...[
                  const SizedBox(height: 8),
                  _ApplicationStatusCard(item: application),
                  if (const {
                    'draft',
                    'changes_requested',
                  }.contains(application['status']))
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: () => _edit(cohort, existing: application),
                        icon: const Icon(Icons.edit_outlined),
                        label: const Text('Revise application'),
                      ),
                    ),
                ] else ...[
                  const SizedBox(height: 8),
                  FilledButton.icon(
                    onPressed: () => _edit(cohort),
                    icon: const Icon(Icons.edit_note),
                    label: const Text('Start application draft'),
                  ),
                ],
              ],
            ),
          ),
        );
      }),
      if (widget.workspace.applications.isNotEmpty) ...[
        const SizedBox(height: 15),
        Text(
          'Application history',
          style: Theme.of(
            context,
          ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
        ),
        ...widget.workspace.applications.map(
          (item) => _ApplicationStatusCard(item: item),
        ),
      ],
    ],
  );
}

(String?, String?) _policyIds(Map<String, dynamic> cohort) => (
  stringValue(jsonMap(cohort['terms'])['id']).isEmpty
      ? null
      : stringValue(jsonMap(cohort['terms'])['id']),
  stringValue(jsonMap(cohort['conduct'])['id']).isEmpty
      ? null
      : stringValue(jsonMap(cohort['conduct'])['id']),
);

class _TrainingPanel extends StatefulWidget {
  const _TrainingPanel({
    required this.repository,
    required this.membershipId,
    required this.onChanged,
  });
  final AmbassadorRepository repository;
  final String membershipId;
  final Future<void> Function() onChanged;
  @override
  State<_TrainingPanel> createState() => _TrainingPanelState();
}

class _TrainingPanelState extends State<_TrainingPanel> {
  late Future<Map<String, dynamic>> _future;
  final Map<String, List<int?>> _answers = {};
  bool _busy = false;
  String? _message;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.training(widget.membershipId);
  }

  @override
  void didUpdateWidget(covariant _TrainingPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) {
      setState(() {
        _answers.clear();
        _future = widget.repository.training(widget.membershipId);
      });
    }
  }

  Future<void> _submit(Map<String, dynamic> module) async {
    final key = stringValue(module['module_key']);
    final answers = _answers[key] ?? const [];
    if (answers.isEmpty || answers.any((item) => item == null)) {
      setState(
        () => _message =
            'Answer every knowledge-check question before submitting.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final result = await widget.repository.completeTraining(
        membershipId: widget.membershipId,
        moduleKey: key,
        answers: answers.cast<int>(),
      );
      if (mounted) {
        setState(
          () => _message = stringValue(
            result['message'],
            'Your answers were submitted for server evaluation.',
          ),
        );
      }
      setState(() => _future = widget.repository.training(widget.membershipId));
      await widget.onChanged();
    } catch (exception) {
      if (mounted) {
        setState(
          () =>
              _message = 'Training submission failed. ${_safeError(exception)}',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(
          child: Padding(
            padding: EdgeInsets.all(28),
            child: CircularProgressIndicator(),
          ),
        );
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Training information is unavailable.',
          retry: () => setState(
            () => _future = widget.repository.training(widget.membershipId),
          ),
        );
      }
      final data = snapshot.data!;
      final modules = jsonRows(data['modules']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _StatusCard(
            title:
                'Training review · ${ambassadorStatusLabel(data['training_review_status'])}',
            detail: data['training_review_status'] == 'approved'
                ? 'Your training was approved. Membership activation remains a separate reviewer-controlled decision.'
                : 'Knowledge checks are evaluated by the server. Correct answers are not sent to this device.',
            icon: Icons.school_outlined,
            warning: data['training_review_status'] != 'approved',
          ),
          if (_message != null) _FeedbackNote(_message!),
          if (modules.isEmpty)
            const _EmptyPanel(
              title: 'No training modules',
              detail:
                  'Training modules will appear here when assigned to this membership.',
            ),
          ...modules.map((module) {
            final key = stringValue(module['module_key']);
            final questions = jsonRows(module['questions']);
            _answers.putIfAbsent(
              key,
              () => List<int?>.filled(questions.length, null),
            );
            final completed = module['status'] == 'completed';
            return Card(
              margin: const EdgeInsets.only(top: 10),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      stringValue(module['title']),
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(
                      '${module['required'] == true ? 'Required' : 'Optional'} · ${module['status']} · attempts ${module['attempts'] ?? 0}',
                    ),
                    const SizedBox(height: 8),
                    SelectableText(stringValue(module['body'])),
                    for (var i = 0; i < questions.length; i++) ...[
                      const SizedBox(height: 12),
                      Text(
                        'Question ${i + 1} · ${stringValue(questions[i]['prompt'])}',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      RadioGroup<int>(
                        groupValue: _answers[key]![i],
                        onChanged: (value) {
                          if (!completed && value != null) {
                            setState(() => _answers[key]![i] = value);
                          }
                        },
                        child: Column(
                          children: _stringList(questions[i]['options'])
                              .asMap()
                              .entries
                              .map(
                                (option) => RadioListTile<int>(
                                  dense: true,
                                  enabled: !completed,
                                  value: option.key,
                                  title: Text(option.value),
                                ),
                              )
                              .toList(),
                        ),
                      ),
                    ],
                    if (questions.isNotEmpty)
                      Align(
                        alignment: Alignment.centerLeft,
                        child: FilledButton(
                          onPressed: _busy || completed
                              ? null
                              : () => _submit(module),
                          child: Text(
                            completed
                                ? 'Module complete'
                                : _busy
                                ? 'Submitting…'
                                : 'Submit knowledge check',
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            );
          }),
        ],
      );
    },
  );
}

class _CampaignPanel extends StatefulWidget {
  const _CampaignPanel({
    required this.repository,
    required this.membershipId,
    required this.onPanel,
  });
  final AmbassadorRepository repository;
  final String membershipId;
  final ValueChanged<AmbassadorPanel> onPanel;
  @override
  State<_CampaignPanel> createState() => _CampaignPanelState();
}

class _CampaignPanelState extends State<_CampaignPanel> {
  late Future<List<Map<String, dynamic>>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.campaigns(widget.membershipId);
  }

  @override
  void didUpdateWidget(covariant _CampaignPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) {
      _future = widget.repository.campaigns(widget.membershipId);
    }
  }

  @override
  Widget build(
    BuildContext context,
  ) => FutureBuilder<List<Map<String, dynamic>>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Campaigns are unavailable for this membership.',
          retry: () => setState(
            () => _future = widget.repository.campaigns(widget.membershipId),
          ),
        );
      }
      final rows = snapshot.data!;
      if (rows.isEmpty) {
        return const _EmptyPanel(
          title: 'No campaigns available',
          detail:
              'Campaign assignments appear here only when the programme grants access.',
        );
      }
      return Column(
        children: rows
            .map(
              (item) => Card(
                margin: const EdgeInsets.only(bottom: 10),
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        stringValue(item['title']),
                        style: Theme.of(context).textTheme.titleMedium
                            ?.copyWith(fontWeight: FontWeight.w800),
                      ),
                      Text(
                        '${_date(item['starts_at'])} – ${_date(item['ends_at'])} · ${item['status']}',
                      ),
                      const SizedBox(height: 8),
                      _LabeledText(
                        label: 'Objective',
                        body: stringValue(item['objective']),
                      ),
                      _LabeledText(
                        label: 'Instructions',
                        body: stringValue(item['instructions']),
                      ),
                      _LabeledText(
                        label: 'Task requirements',
                        body: stringValue(item['task_requirements']),
                      ),
                      _LabeledText(
                        label: 'Approval requirements',
                        body: stringValue(item['approval_requirements']),
                      ),
                      Text(
                        'Approved channels · ${_stringList(item['approved_channels']).join(', ')}',
                      ),
                      Wrap(
                        spacing: 8,
                        children: [
                          TextButton.icon(
                            onPressed: () =>
                                widget.onPanel(AmbassadorPanel.resources),
                            icon: const Icon(Icons.folder_open_outlined),
                            label: const Text('Approved resources'),
                          ),
                          TextButton.icon(
                            onPressed: () =>
                                widget.onPanel(AmbassadorPanel.tasks),
                            icon: const Icon(Icons.task_alt_outlined),
                            label: const Text('Associated tasks'),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            )
            .toList(),
      );
    },
  );
}

class _TasksPanel extends StatefulWidget {
  const _TasksPanel({
    required this.repository,
    required this.membershipId,
    required this.onChanged,
  });
  final AmbassadorRepository repository;
  final String membershipId;
  final Future<void> Function() onChanged;
  @override
  State<_TasksPanel> createState() => _TasksPanelState();
}

class _TasksPanelState extends State<_TasksPanel> {
  late Future<Map<String, dynamic>> _future;
  int _offset = 0;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.tasks(widget.membershipId);
  }

  @override
  void didUpdateWidget(covariant _TasksPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) {
      _offset = 0;
      _future = widget.repository.tasks(widget.membershipId);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Assigned tasks are unavailable.',
          retry: () => setState(
            () => _future = widget.repository.tasks(widget.membershipId),
          ),
        );
      }
      final data = snapshot.data!;
      final rows = jsonRows(data['rows']);
      final counts = jsonMap(data['counts']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            'Assigned ${counts['assigned'] ?? 0} · Under review ${counts['under_review'] ?? 0} · Approved ${counts['approved'] ?? 0} · Changes requested ${counts['changes_requested'] ?? 0}',
          ),
          if (rows.isEmpty)
            const _EmptyPanel(
              title: 'No assigned tasks',
              detail:
                  'Tasks become available after an authorized campaign assignment.',
            ),
          ...rows.map(
            (task) => Card(
              margin: const EdgeInsets.only(top: 10),
              child: ListTile(
                leading: const Icon(Icons.assignment_outlined),
                title: Text(stringValue(task['title'])),
                subtitle: Text(
                  '${task['category']} · ${task['submission_status'] ?? task['status']} · due ${_date(task['due_at'])}',
                ),
                isThreeLine: true,
                onTap: () => _TaskEditor.show(
                  context,
                  repository: widget.repository,
                  membershipId: widget.membershipId,
                  task: task,
                  onChanged: () {
                    setState(
                      () => _future = widget.repository.tasks(
                        widget.membershipId,
                        offset: _offset,
                      ),
                    );
                    return widget.onChanged();
                  },
                ),
              ),
            ),
          ),
          if ((data['total'] as num? ?? 0) > 25)
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                TextButton.icon(
                  onPressed: _offset == 0
                      ? null
                      : () => setState(() {
                          _offset = (_offset - 25).clamp(0, 10000);
                          _future = widget.repository.tasks(
                            widget.membershipId,
                            offset: _offset,
                          );
                        }),
                  icon: const Icon(Icons.chevron_left),
                  label: const Text('Previous'),
                ),
                Text(
                  'Showing ${_offset + 1}–${_offset + rows.length} of ${data['total']}',
                ),
                TextButton.icon(
                  onPressed: _offset + 25 >= (data['total'] as num).toInt()
                      ? null
                      : () => setState(() {
                          _offset = (_offset + 25).clamp(0, 10000);
                          _future = widget.repository.tasks(
                            widget.membershipId,
                            offset: _offset,
                          );
                        }),
                  icon: const Icon(Icons.chevron_right),
                  label: const Text('Next'),
                ),
              ],
            ),
        ],
      );
    },
  );
}

class _TaskEditor {
  static Future<void> show(
    BuildContext context, {
    required AmbassadorRepository repository,
    required String membershipId,
    required Map<String, dynamic> task,
    required Future<void> Function() onChanged,
  }) async {
    final postUrl = TextEditingController(
      text: stringValue(task['public_post_url']),
    );
    final summary = TextEditingController(
      text: stringValue(task['text_summary']),
    );
    final collaboration = TextEditingController(
      text: stringValue(task['collaboration_summary']),
    );
    final attendance = TextEditingController(
      text: task['attendance_count']?.toString() ?? '',
    );
    bool busy = false;
    String error = '';
    await showDialog<void>(
      context: context,
      builder: (dialog) => StatefulBuilder(
        builder: (context, setDialog) => AlertDialog(
          title: Text(stringValue(task['title'])),
          content: SizedBox(
            width: 540,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _LabeledText(
                    label: 'Instructions',
                    body: stringValue(task['instructions']),
                  ),
                  _LabeledText(
                    label: 'Evidence requirements',
                    body: stringValue(task['evidence_requirements']),
                  ),
                  _LabeledText(
                    label: 'Review criteria',
                    body: stringValue(task['review_criteria']),
                  ),
                  TextField(
                    controller: postUrl,
                    keyboardType: TextInputType.url,
                    decoration: const InputDecoration(
                      labelText: 'Public promotional URL (optional)',
                    ),
                  ),
                  TextField(
                    controller: summary,
                    minLines: 3,
                    maxLines: 6,
                    maxLength: 4000,
                    decoration: const InputDecoration(
                      labelText: 'Contribution summary',
                    ),
                  ),
                  TextField(
                    controller: attendance,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Aggregate attendance count (optional)',
                    ),
                  ),
                  TextField(
                    controller: collaboration,
                    minLines: 2,
                    maxLines: 4,
                    maxLength: 2000,
                    decoration: const InputDecoration(
                      labelText: 'Collaboration summary (optional)',
                    ),
                  ),
                  if (error.isNotEmpty)
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        error,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                  ...jsonRows(task['review_history']).map(
                    (review) => ListTile(
                      dense: true,
                      title: Text('Review · ${review['decision']}'),
                      subtitle: Text(
                        '${review['reason']} · ${_date(review['reviewed_at'])}',
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: const Text('Close'),
            ),
            OutlinedButton(
              onPressed: busy
                  ? null
                  : () async {
                      final url = postUrl.text.trim();
                      if (url.isNotEmpty && safeExternalHttpsUri(url) == null) {
                        setDialog(
                          () => error =
                              'Use a valid public HTTPS URL without embedded credentials.',
                        );
                        return;
                      }
                      final attendeeCount = attendance.text.trim().isEmpty
                          ? null
                          : int.tryParse(attendance.text.trim());
                      if (attendance.text.trim().isNotEmpty &&
                          (attendeeCount == null ||
                              attendeeCount < 0 ||
                              attendeeCount > 1000000)) {
                        setDialog(
                          () => error = 'Enter a valid aggregate count.',
                        );
                        return;
                      }
                      setDialog(() {
                        busy = true;
                        error = '';
                      });
                      try {
                        final revision = await repository.saveTaskDraft(
                          assignmentId: stringValue(task['assignment_id']),
                          expectedRevision:
                              (task['revision'] as num?)?.toInt() ?? 0,
                          publicPostUrl: url.isEmpty ? null : url,
                          summary: summary.text.trim(),
                          attendanceCount: attendeeCount,
                          collaborationSummary: collaboration.text.trim(),
                        );
                        if (dialog.mounted) {
                          setDialog(
                            () => error = 'Draft saved at revision $revision.',
                          );
                        }
                      } catch (exception) {
                        if (dialog.mounted) {
                          setDialog(
                            () => error =
                                'Draft save failed. ${_safeError(exception)}',
                          );
                        }
                      } finally {
                        if (dialog.mounted) setDialog(() => busy = false);
                      }
                    },
              child: const Text('Save draft'),
            ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      if (summary.text.trim().length < 20) {
                        setDialog(
                          () => error =
                              'Add a contribution summary of at least 20 characters.',
                        );
                        return;
                      }
                      setDialog(() {
                        busy = true;
                        error = '';
                      });
                      try {
                        final revision = await repository.saveTaskDraft(
                          assignmentId: stringValue(task['assignment_id']),
                          expectedRevision:
                              (task['revision'] as num?)?.toInt() ?? 0,
                          publicPostUrl: postUrl.text.trim().isEmpty
                              ? null
                              : postUrl.text.trim(),
                          summary: summary.text.trim(),
                          attendanceCount: int.tryParse(attendance.text.trim()),
                          collaborationSummary: collaboration.text.trim(),
                        );
                        await repository.submitTask(
                          stringValue(task['assignment_id']),
                          revision,
                        );
                        if (dialog.mounted) Navigator.pop(dialog);
                        await onChanged();
                      } catch (exception) {
                        if (dialog.mounted) {
                          setDialog(
                            () => error =
                                'Submission failed. The task may have changed or reached its submission limit. ${_safeError(exception)}',
                          );
                        }
                      } finally {
                        if (dialog.mounted) setDialog(() => busy = false);
                      }
                    },
              child: const Text('Submit for review'),
            ),
          ],
        ),
      ),
    );
    postUrl.dispose();
    summary.dispose();
    collaboration.dispose();
    attendance.dispose();
  }
}

class _GrowthPanel extends StatefulWidget {
  const _GrowthPanel({
    required this.repository,
    required this.membershipId,
    required this.campaignsFuture,
  });
  final AmbassadorRepository repository;
  final String membershipId;
  final Future<List<Map<String, dynamic>>> campaignsFuture;
  @override
  State<_GrowthPanel> createState() => _GrowthPanelState();
}

class _GrowthPanelState extends State<_GrowthPanel> {
  String _period = '30';
  String? _campaign;
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant _GrowthPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) _load();
  }

  void _load() {
    final days = int.tryParse(_period);
    _future = widget.repository.growth(
      widget.membershipId,
      since: days == null
          ? null
          : DateTime.now().subtract(Duration(days: days)),
      until: DateTime.now(),
      campaignId: _campaign,
    );
  }

  Future<void> _shareLink(Map<String, dynamic> link) async {
    final code = stringValue(link['public_code']);
    final uri = campusAmbassadorTrackingUri(
      AppConfig.fromBuild.siteOrigin,
      code,
    );
    if (uri == null) return;
    await SharePlus.instance.share(
      ShareParams(
        text: 'Discover beyond your campus with Zevunio. Join here: $uri',
      ),
    );
  }

  Future<void> _showQr(Map<String, dynamic> link) async {
    final code = stringValue(link['public_code']);
    final uri = campusAmbassadorTrackingUri(
      AppConfig.fromBuild.siteOrigin,
      code,
    );
    if (uri == null) return;
    await showDialog<void>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Campus Ambassador QR code'),
        content: SizedBox(
          width: 270,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              QrImageView(
                data: uri.toString(),
                size: 220,
                semanticsLabel:
                    'QR code for a Zevunio campus ambassador tracking link',
              ),
              const SizedBox(height: 8),
              SelectableText(uri.toString(), textAlign: TextAlign.center),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: const Text('Close'),
          ),
          OutlinedButton.icon(
            onPressed: () async {
              final painter = QrPainter(
                data: uri.toString(),
                version: QrVersions.auto,
                gapless: true,
                errorCorrectionLevel: QrErrorCorrectLevel.M,
              );
              final data = await painter.toImageData(
                1024,
                format: ui.ImageByteFormat.png,
              );
              if (data == null) return;
              final png = data.buffer.asUint8List(
                data.offsetInBytes,
                data.lengthInBytes,
              );
              await SharePlus.instance.share(
                ShareParams(
                  files: [
                    XFile.fromData(
                      png,
                      mimeType: 'image/png',
                      name: 'zevunio-ambassador-qr.png',
                    ),
                  ],
                  text: 'Zevunio campus ambassador link',
                ),
              );
            },
            icon: const Icon(Icons.ios_share_outlined),
            label: const Text('Share QR image'),
          ),
        ],
      ),
    );
  }

  Future<void> _createLink() async {
    String kind = 'personal_referral';
    String channel = 'campus';
    String path = '/signup/student';
    String? campaignId;
    String error = '';
    final campaigns = await widget.campaignsFuture;
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (dialog) => StatefulBuilder(
        builder: (context, setDialog) => AlertDialog(
          title: const Text('Create a tracking link'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: kind,
                decoration: const InputDecoration(labelText: 'Link type'),
                items: const [
                  DropdownMenuItem(
                    value: 'personal_referral',
                    child: Text('Personal referral'),
                  ),
                  DropdownMenuItem(value: 'campaign', child: Text('Campaign')),
                  DropdownMenuItem(
                    value: 'opportunity_awareness',
                    child: Text('Opportunity awareness'),
                  ),
                  DropdownMenuItem(
                    value: 'campus_awareness',
                    child: Text('Campus awareness'),
                  ),
                ],
                onChanged: (value) => setDialog(() {
                  kind = value ?? kind;
                  if (kind != 'campaign') campaignId = null;
                }),
              ),
              if (kind == 'campaign')
                DropdownButtonFormField<String>(
                  decoration: const InputDecoration(
                    labelText: 'Active campaign',
                  ),
                  items: campaigns
                      .map(
                        (item) => DropdownMenuItem(
                          value: stringValue(item['campaign_id']),
                          child: Text(stringValue(item['title'])),
                        ),
                      )
                      .toList(),
                  onChanged: (value) => setDialog(() => campaignId = value),
                ),
              DropdownButtonFormField<String>(
                initialValue: channel,
                decoration: const InputDecoration(
                  labelText: 'Approved channel',
                ),
                items:
                    const [
                          'campus',
                          'instagram',
                          'linkedin',
                          'reels',
                          'clubs',
                          'sessions',
                          'other',
                        ]
                        .map(
                          (value) => DropdownMenuItem(
                            value: value,
                            child: Text(value),
                          ),
                        )
                        .toList(),
                onChanged: (value) =>
                    setDialog(() => channel = value ?? channel),
              ),
              DropdownButtonFormField<String>(
                initialValue: path,
                decoration: const InputDecoration(labelText: 'Destination'),
                items: const [
                  DropdownMenuItem(
                    value: '/signup/student',
                    child: Text('Student signup'),
                  ),
                  DropdownMenuItem(
                    value: '/explore',
                    child: Text('Explore opportunities'),
                  ),
                ],
                onChanged: (value) => setDialog(() => path = value ?? path),
              ),
              if (error.isNotEmpty)
                Text(
                  error,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () async {
                if (kind == 'campaign' && campaignId == null) {
                  setDialog(() => error = 'Select a campaign.');
                  return;
                }
                try {
                  await widget.repository.createTrackingLink(
                    membershipId: widget.membershipId,
                    kind: kind,
                    campaignId: campaignId,
                    channel: channel,
                    destinationPath: path,
                  );
                  if (dialog.mounted) Navigator.pop(dialog);
                  if (mounted) setState(_load);
                } catch (exception) {
                  setDialog(
                    () => error =
                        'Link creation is unavailable. ${_safeError(exception)}',
                  );
                }
              },
              child: const Text('Create link'),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Growth reporting is unavailable.',
          retry: () => setState(_load),
        );
      }
      final data = snapshot.data!;
      return FutureBuilder<List<Map<String, dynamic>>>(
        future: widget.repository.trackingLinks(widget.membershipId),
        builder: (context, linksSnapshot) {
          final campaignsFuture = widget.campaignsFuture;
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _SectionIntro(
                title: 'Growth analytics',
                description: stringValue(
                  data['message'],
                  'Aggregated activity only. Individual referred students are not shown.',
                ),
              ),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _period,
                      decoration: const InputDecoration(
                        labelText: 'Date range',
                      ),
                      items: const [
                        DropdownMenuItem(
                          value: '30',
                          child: Text('Last 30 days'),
                        ),
                        DropdownMenuItem(
                          value: '90',
                          child: Text('Last 90 days'),
                        ),
                        DropdownMenuItem(
                          value: '365',
                          child: Text('Last year'),
                        ),
                        DropdownMenuItem(
                          value: 'all',
                          child: Text('All available'),
                        ),
                      ],
                      onChanged: (value) => setState(() {
                        _period = value ?? '30';
                        _load();
                      }),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: FutureBuilder<List<Map<String, dynamic>>>(
                      future: campaignsFuture,
                      builder: (context, cs) =>
                          DropdownButtonFormField<String?>(
                            initialValue: _campaign,
                            decoration: const InputDecoration(
                              labelText: 'Campaign',
                            ),
                            items: [
                              const DropdownMenuItem(
                                value: null,
                                child: Text('All campaigns'),
                              ),
                              ...?cs.data?.map(
                                (item) => DropdownMenuItem(
                                  value: stringValue(item['campaign_id']),
                                  child: Text(
                                    stringValue(item['title']),
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                              ),
                            ],
                            onChanged: (value) => setState(() {
                              _campaign = value;
                              _load();
                            }),
                          ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              if (data['enabled'] != true)
                _StatusCard(
                  title: 'Growth reporting disabled',
                  detail: stringValue(
                    data['message'],
                    'This feature is not available for this account.',
                  ),
                  icon: Icons.lock_outline,
                  warning: true,
                )
              else ...[
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _MetricCard(
                      label: 'Campaign visits',
                      value: data['visits'],
                      icon: Icons.open_in_new,
                    ),
                    _MetricCard(
                      label: 'Attributed signups',
                      value: data['attributed_signups'],
                      icon: Icons.person_add_alt_1,
                    ),
                    _MetricCard(
                      label: 'Email confirmed',
                      value: data['email_confirmed'],
                      icon: Icons.mark_email_read_outlined,
                    ),
                    _MetricCard(
                      label: 'Verified students',
                      value: data['verified_students'],
                      icon: Icons.verified_outlined,
                    ),
                    _MetricCard(
                      label: 'Qualified referrals',
                      value: data['qualified_referrals'],
                      icon: Icons.group_outlined,
                    ),
                    _MetricCard(
                      label: 'Pending referrals',
                      value: data['pending_referrals'],
                      icon: Icons.hourglass_bottom,
                    ),
                    _MetricCard(
                      label: 'Reversed referrals',
                      value: data['reversed_referrals'],
                      icon: Icons.undo,
                    ),
                    _MetricCard(
                      label: 'Approved contributions',
                      value: data['approved_contributions'],
                      icon: Icons.task_alt,
                    ),
                    _MetricCard(
                      label: 'Campus Impact Score',
                      value: data['impact_score'],
                      icon: Icons.insights,
                    ),
                    _MetricCard(
                      label: 'Z Points balance',
                      value: data['z_points_balance'],
                      icon: Icons.stars_outlined,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  'Conversion rates',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                _ConversionRow(
                  label: 'Visits → attributed signups',
                  numerator: data['attributed_signups'],
                  denominator: data['visits'],
                ),
                _ConversionRow(
                  label: 'Signups → verified students',
                  numerator: data['verified_students'],
                  denominator: data['attributed_signups'],
                ),
                _ConversionRow(
                  label: 'Verified → qualified referrals',
                  numerator: data['qualified_referrals'],
                  denominator: data['verified_students'],
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Tracking links',
                        style: Theme.of(context).textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    FilledButton.icon(
                      onPressed: _createLink,
                      icon: const Icon(Icons.add_link),
                      label: const Text('Create'),
                    ),
                  ],
                ),
                if (linksSnapshot.connectionState != ConnectionState.done)
                  const LinearProgressIndicator(),
                if (linksSnapshot.hasError)
                  const _QuietEmpty('Tracking links could not be loaded.'),
                if (linksSnapshot.hasData && linksSnapshot.data!.isEmpty)
                  const _QuietEmpty('No tracking links created yet.'),
                ...?linksSnapshot.data?.map((link) {
                  final code = stringValue(link['public_code']);
                  final uri = campusAmbassadorTrackingUri(
                    AppConfig.fromBuild.siteOrigin,
                    code,
                  );
                  return Card(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${ambassadorStatusLabel(link['link_kind'])} · ${ambassadorStatusLabel(link['channel'])}',
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          Text(
                            '${link['status']} · ${link['visits'] ?? 0} visits · expires ${_date(link['expires_at'])}',
                          ),
                          if (uri != null)
                            SelectableText(
                              uri.toString(),
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          Wrap(
                            spacing: 4,
                            children: [
                              IconButton(
                                tooltip: 'Copy tracking link',
                                onPressed: uri == null
                                    ? null
                                    : () async {
                                        await Clipboard.setData(
                                          ClipboardData(text: uri.toString()),
                                        );
                                        if (context.mounted) {
                                          ScaffoldMessenger.of(
                                            context,
                                          ).showSnackBar(
                                            const SnackBar(
                                              content: Text(
                                                'Tracking link copied.',
                                              ),
                                            ),
                                          );
                                        }
                                      },
                                icon: const Icon(Icons.copy_outlined),
                              ),
                              IconButton(
                                tooltip: 'Share tracking link',
                                onPressed: uri == null
                                    ? null
                                    : () => _shareLink(link),
                                icon: const Icon(Icons.share_outlined),
                              ),
                              IconButton(
                                tooltip: 'Show QR code',
                                onPressed: uri == null
                                    ? null
                                    : () => _showQr(link),
                                icon: const Icon(Icons.qr_code_2),
                              ),
                              if (link['status'] == 'active')
                                TextButton(
                                  onPressed: () async {
                                    final ok = await widget.repository
                                        .revokeTrackingLink(code);
                                    if (!ok) return;
                                    if (mounted) setState(_load);
                                  },
                                  child: const Text('Revoke'),
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                }),
              ],
            ],
          );
        },
      );
    },
  );
}

class _ImpactPanel extends StatefulWidget {
  const _ImpactPanel({required this.repository, required this.membershipId});
  final AmbassadorRepository repository;
  final String membershipId;
  @override
  State<_ImpactPanel> createState() => _ImpactPanelState();
}

class _ImpactPanelState extends State<_ImpactPanel> {
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.growth(widget.membershipId);
  }

  @override
  void didUpdateWidget(covariant _ImpactPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) {
      _future = widget.repository.growth(widget.membershipId);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Impact information is unavailable.',
          retry: () => setState(
            () => _future = widget.repository.growth(widget.membershipId),
          ),
        );
      }
      final data = snapshot.data!;
      if (data['enabled'] != true) {
        return _StatusCard(
          title: 'Impact reporting is disabled',
          detail: stringValue(data['message'], 'No impact data is available.'),
          icon: Icons.lock_outline,
          warning: true,
        );
      }
      final rows = jsonRows(data['recent_contributions']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          _StatusCard(
            title:
                'Campus Impact Score · ${ambassadorMetricLabel(data['impact_score'])}',
            detail:
                'This score is calculated from approved programme contributions. Reversals are shown as separate ledger entries. It is distinct from Z Points and has no cash value or redemption.',
            icon: Icons.insights_outlined,
          ),
          const SizedBox(height: 10),
          _MetricCard(
            label: 'Z Points balance',
            value: data['z_points_balance'],
            icon: Icons.stars_outlined,
          ),
          const SizedBox(height: 12),
          Text(
            'Contribution and award history',
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          if (rows.isEmpty)
            const _QuietEmpty(
              'No approved contribution or point history is available yet.',
            ),
          ...rows.map(
            (row) => Card(
              child: ListTile(
                leading: Icon(
                  row['entry_type'] == 'reversal'
                      ? Icons.undo
                      : Icons.add_circle_outline,
                ),
                title: Text(ambassadorStatusLabel(row['type'])),
                subtitle: Text(
                  '${row['entry_type']} · ${_date(row['created_at'])}',
                ),
                trailing: Text('${row['points_delta'] ?? 0}'),
              ),
            ),
          ),
          const _QuietEmpty(
            'A reversal corrects the original award and is not a transfer or redemption.',
          ),
        ],
      );
    },
  );
}

class _RecognitionPanel extends StatefulWidget {
  const _RecognitionPanel({
    required this.repository,
    required this.membershipId,
    required this.onChanged,
  });
  final AmbassadorRepository repository;
  final String membershipId;
  final Future<void> Function() onChanged;
  @override
  State<_RecognitionPanel> createState() => _RecognitionPanelState();
}

class _RecognitionPanelState extends State<_RecognitionPanel> {
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.recognition(widget.membershipId);
  }

  @override
  void didUpdateWidget(covariant _RecognitionPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) {
      _future = widget.repository.recognition(widget.membershipId);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Recognition records are unavailable.',
          retry: () => setState(
            () => _future = widget.repository.recognition(widget.membershipId),
          ),
        );
      }
      final data = snapshot.data!;
      final achievements = jsonRows(data['achievements']);
      final certificates = jsonRows(data['certificates']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (data['enabled'] != true)
            const _StatusCard(
              title: 'Recognition is disabled',
              detail:
                  'Achievement and certificate records are not available at this time.',
              icon: Icons.lock_outline,
              warning: true,
            ),
          Text(
            'Verified achievements',
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          if (achievements.isEmpty)
            const _QuietEmpty('No verified achievements have been issued.'),
          ...achievements.map(
            (item) => Card(
              child: ListTile(
                leading: Icon(
                  item['status'] == 'revoked'
                      ? Icons.workspace_premium_outlined
                      : Icons.verified_outlined,
                ),
                title: Text(stringValue(item['title'])),
                subtitle: Text(
                  '${stringValue(item['description'])}\n${item['status']} · ${_date(item['issued_at'])}${stringValue(item['reason']).isEmpty ? '' : '\n${item['reason']}'}',
                ),
                isThreeLine: true,
              ),
            ),
          ),
          const SizedBox(height: 16),
          Text(
            'Certificates',
            style: Theme.of(
              context,
            ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
          ),
          if (certificates.isEmpty)
            const _QuietEmpty('No certificate records are available.'),
          ...certificates.map(
            (item) => Card(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${ambassadorStatusLabel(item['type'])} · ${item['status']}',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    Text(
                      'Issued ${_date(item['issued_at'])} · ${stringValue(item['certificate_number'], 'Number pending')}',
                    ),
                    if (stringValue(item['review_feedback']).isNotEmpty)
                      Text('Feedback · ${item['review_feedback']}'),
                    Wrap(
                      spacing: 6,
                      children: [
                        if (item['status'] == 'issued')
                          OutlinedButton.icon(
                            onPressed: () async {
                              try {
                                final bytes = await widget.repository
                                    .certificatePdf(stringValue(item['id']));
                                await SharePlus.instance.share(
                                  ShareParams(
                                    files: [
                                      XFile.fromData(
                                        bytes,
                                        mimeType: 'application/pdf',
                                        name: 'zevunio-certificate.pdf',
                                      ),
                                    ],
                                    text: 'Zevunio certificate',
                                  ),
                                );
                              } catch (_) {
                                if (context.mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    const SnackBar(
                                      content: Text(
                                        'The issued certificate could not be retrieved securely.',
                                      ),
                                    ),
                                  );
                                }
                              }
                            },
                            icon: const Icon(Icons.picture_as_pdf_outlined),
                            label: const Text('Open or share PDF'),
                          ),
                        if (item['status'] == 'correction_requested' ||
                            item['status'] == 'rejected')
                          TextButton(
                            onPressed: () =>
                                _appeal(context, stringValue(item['id'])),
                            child: const Text('Request review'),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (data['certificates_enabled'] == true)
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                onPressed: () async {
                  final ok = await widget.repository.requestCertificate(
                    widget.membershipId,
                    'participation',
                  );
                  if (ok) {
                    setState(
                      () => _future = widget.repository.recognition(
                        widget.membershipId,
                      ),
                    );
                    await widget.onChanged();
                  }
                },
                icon: const Icon(Icons.request_page_outlined),
                label: const Text('Request eligible certificate'),
              ),
            ),
          if (data['certificates_enabled'] != true)
            const _QuietEmpty(
              'Certificate issuance is disabled by programme configuration. No certificate can be issued from this screen.',
            ),
          const _QuietEmpty(
            'Public certificate verification and certificate QR codes are not available.',
          ),
        ],
      );
    },
  );

  Future<void> _appeal(BuildContext context, String certificateId) async {
    final message = TextEditingController();
    String category = 'other';
    await showDialog<void>(
      context: context,
      builder: (dialog) => StatefulBuilder(
        builder: (context, setDialog) => AlertDialog(
          title: const Text('Request certificate review'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: category,
                decoration: const InputDecoration(labelText: 'Request type'),
                items: campusAmbassadorCertificateAppealCategories
                    .map(
                      (item) => DropdownMenuItem(
                        value: item,
                        child: Text(item.replaceAll('_', ' ')),
                      ),
                    )
                    .toList(),
                onChanged: (value) =>
                    setDialog(() => category = value ?? category),
              ),
              TextField(
                controller: message,
                minLines: 3,
                maxLines: 6,
                maxLength: 2000,
                decoration: const InputDecoration(
                  labelText: 'Explain what needs review',
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () async {
                if (message.text.trim().length < 20 ||
                    !isValidCampusAmbassadorCertificateAppealCategory(
                      category,
                    )) {
                  return;
                }
                await widget.repository.submitCertificateAppeal(
                  certificateId: certificateId,
                  category: category,
                  message: message.text.trim(),
                );
                if (dialog.mounted) Navigator.pop(dialog);
                if (mounted) {
                  setState(
                    () => _future = widget.repository.recognition(
                      widget.membershipId,
                    ),
                  );
                }
              },
              child: const Text('Submit request'),
            ),
          ],
        ),
      ),
    );
    message.dispose();
  }
}

class _LeaderboardPanel extends StatefulWidget {
  const _LeaderboardPanel({
    required this.repository,
    required this.membershipId,
    required this.member,
    required this.onChanged,
  });
  final AmbassadorRepository repository;
  final String membershipId;
  final Map<String, dynamic> member;
  final Future<void> Function() onChanged;
  @override
  State<_LeaderboardPanel> createState() => _LeaderboardPanelState();
}

class _LeaderboardPanelState extends State<_LeaderboardPanel> {
  late Future<Map<String, dynamic>> _scopes;
  late Future<Map<String, dynamic>> _prefs;
  String? _scope;
  String? _scopeId;
  bool _saving = false;
  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _scopes = widget.repository.leaderboardScopes();
    _prefs = widget.repository.leaderboardPreferences();
  }

  @override
  void didUpdateWidget(covariant _LeaderboardPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) setState(_load);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _scopes,
    builder: (context, scopeSnapshot) {
      if (scopeSnapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (scopeSnapshot.hasError) {
        return _ErrorPanel(
          message: 'Leaderboard settings are unavailable.',
          retry: () => setState(_load),
        );
      }
      final data = scopeSnapshot.data!;
      final scopes = jsonRows(data['rows']);
      return FutureBuilder<Map<String, dynamic>>(
        future: _prefs,
        builder: (context, prefSnapshot) {
          if (prefSnapshot.connectionState != ConnectionState.done) {
            return const LinearProgressIndicator();
          }
          if (prefSnapshot.hasError) {
            return _ErrorPanel(
              message: 'Leaderboard consent could not be loaded.',
              retry: () => setState(_load),
            );
          }
          final preference =
              jsonRows(prefSnapshot.data!['rows'])
                  .where((row) => row['membership_id'] == widget.membershipId)
                  .firstOrNull ??
              const <String, dynamic>{};
          final opted = preference['opted_in'] == true;
          final alias = stringValue(preference['public_alias']);
          final scopeId =
              _scopeId ??
              (scopes.isEmpty ? null : stringValue(scopes.first['id']));
          final scope =
              _scope ??
              (scopes.isEmpty ? null : stringValue(scopes.first['scope']));
          return Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _StatusCard(
                title: 'Privacy-first leaderboard',
                detail:
                    'Participation is opt-in and uses a public alias. Scores are suppressed until the programme reaches the minimum group size. Legal names and private profiles are not displayed.',
                icon: Icons.privacy_tip_outlined,
              ),
              const SizedBox(height: 8),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    children: [
                      SwitchListTile(
                        value: opted,
                        onChanged: _saving
                            ? null
                            : (value) async {
                                setState(() => _saving = true);
                                try {
                                  await widget.repository.setLeaderboardConsent(
                                    membershipId: widget.membershipId,
                                    optedIn: value,
                                    alias: alias.isEmpty
                                        ? 'Campus member'
                                        : alias,
                                    showCampus:
                                        value &&
                                        preference['show_campus'] == true,
                                  );
                                  if (mounted) setState(_load);
                                } finally {
                                  if (mounted) setState(() => _saving = false);
                                }
                              },
                        title: const Text('Show my public alias'),
                        subtitle: const Text('You can opt out at any time.'),
                      ),
                      Text(
                        'Current alias · ${alias.isEmpty ? 'Not set' : alias}',
                      ),
                      TextButton(
                        onPressed: opted
                            ? () => _editAlias(
                                alias,
                                preference['show_campus'] == true,
                              )
                            : null,
                        child: const Text('Change alias and campus display'),
                      ),
                      if (!opted) const Text('You are not listed publicly.'),
                    ],
                  ),
                ),
              ),
              if (data['enabled'] != true || scopes.isEmpty)
                const _EmptyPanel(
                  title: 'Leaderboard unavailable',
                  detail:
                      'Leaderboard access is disabled or there are no authorized scopes.',
                ),
              if (data['enabled'] == true && scopes.isNotEmpty) ...[
                DropdownButtonFormField<String>(
                  initialValue: scopeId,
                  decoration: const InputDecoration(labelText: 'Ranking scope'),
                  items: scopes
                      .map(
                        (item) => DropdownMenuItem(
                          value: stringValue(item['id']),
                          child: Text('${item['label']} · ${item['scope']}'),
                        ),
                      )
                      .toList(),
                  onChanged: (value) {
                    final selected = scopes
                        .where((row) => row['id'] == value)
                        .firstOrNull;
                    setState(() {
                      _scopeId = value;
                      _scope = stringValue(selected?['scope']);
                    });
                  },
                ),
                if (scope != null && scopeId != null)
                  FutureBuilder<Map<String, dynamic>>(
                    future: widget.repository.leaderboard(
                      scope: scope,
                      scopeId: scopeId,
                    ),
                    builder: (context, board) {
                      if (board.connectionState != ConnectionState.done) {
                        return const LinearProgressIndicator();
                      }
                      if (board.hasError) {
                        return const _QuietEmpty(
                          'Leaderboard data is unavailable.',
                        );
                      }
                      final result = board.data!;
                      if (result['enabled'] != true) {
                        return const _QuietEmpty(
                          'This leaderboard is currently disabled.',
                        );
                      }
                      if (result['suppressed'] == true) {
                        return _QuietEmpty(
                          'Results are privacy-suppressed until at least ${result['minimum'] ?? 5} eligible opted-in participants are available.',
                        );
                      }
                      final rows = jsonRows(result['rows']);
                      return Column(
                        children: rows
                            .map(
                              (row) => ListTile(
                                leading: CircleAvatar(
                                  child: Text('${row['rank']}'),
                                ),
                                title: Text(stringValue(row['alias'])),
                                subtitle: Text(
                                  [
                                        stringValue(row['campus']),
                                        ..._stringList(row['badges']),
                                      ]
                                      .where((item) => item.isNotEmpty)
                                      .join(' · '),
                                ),
                                trailing: Text('${row['score']}'),
                              ),
                            )
                            .toList(),
                      );
                    },
                  ),
              ],
            ],
          );
        },
      );
    },
  );

  Future<void> _editAlias(String initial, bool showCampus) async {
    final controller = TextEditingController(text: initial);
    String? error;
    await showDialog<void>(
      context: context,
      builder: (dialog) => StatefulBuilder(
        builder: (context, setDialog) => AlertDialog(
          title: const Text('Leaderboard privacy settings'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: controller,
                maxLength: 40,
                decoration: const InputDecoration(
                  labelText: 'Public alias',
                  helperText: 'Do not use your legal name or contact details.',
                ),
              ),
              SwitchListTile(
                value: showCampus,
                onChanged: (value) => setDialog(() => showCampus = value),
                title: const Text('Show my campus'),
              ),
              if (error != null)
                Text(
                  error!,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: _saving
                  ? null
                  : () async {
                      if (!isValidCampusAmbassadorAlias(controller.text)) {
                        setDialog(
                          () => error =
                              'Use 3–40 letters, numbers, spaces, dots, underscores or hyphens.',
                        );
                        return;
                      }
                      setState(() => _saving = true);
                      try {
                        await widget.repository.setLeaderboardConsent(
                          membershipId: widget.membershipId,
                          optedIn: true,
                          alias: controller.text.trim(),
                          showCampus: showCampus,
                        );
                        if (dialog.mounted) Navigator.pop(dialog);
                        if (mounted) setState(_load);
                      } catch (_) {
                        setDialog(
                          () => error =
                              'Your privacy settings could not be updated.',
                        );
                      } finally {
                        if (mounted) setState(() => _saving = false);
                      }
                    },
              child: const Text('Save'),
            ),
          ],
        ),
      ),
    );
    controller.dispose();
  }
}

class _ResourcesPanel extends StatefulWidget {
  const _ResourcesPanel({required this.repository, required this.membershipId});
  final AmbassadorRepository repository;
  final String membershipId;
  @override
  State<_ResourcesPanel> createState() => _ResourcesPanelState();
}

class _ResourcesPanelState extends State<_ResourcesPanel> {
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.resources(widget.membershipId);
  }

  @override
  void didUpdateWidget(covariant _ResourcesPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) {
      _future = widget.repository.resources(widget.membershipId);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Approved resources are unavailable.',
          retry: () => setState(
            () => _future = widget.repository.resources(widget.membershipId),
          ),
        );
      }
      final data = snapshot.data!;
      final rows = jsonRows(data['rows']);
      if (data['enabled'] != true) {
        return const _StatusCard(
          title: 'Resource access unavailable',
          detail:
              'Your current scoped permissions or programme settings do not allow resource access.',
          icon: Icons.lock_outline,
          warning: true,
        );
      }
      if (rows.isEmpty) {
        return const _EmptyPanel(
          title: 'No approved resources',
          detail:
              'Approved campaign resources will appear here with their usage rights and expiry information.',
        );
      }
      return Column(
        children: rows.map((item) {
          final url = safeExternalHttpsUri(stringValue(item['url']));
          return Card(
            margin: const EdgeInsets.only(bottom: 10),
            child: Padding(
              padding: const EdgeInsets.all(13),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    stringValue(item['label']),
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  Text(
                    '${item['category']} · version ${item['version']} · expires ${_date(item['expires_at'])}',
                  ),
                  Text(stringValue(item['description'])),
                  _LabeledText(
                    label: 'Usage rights',
                    body: stringValue(item['usage_rights']),
                  ),
                  _LabeledText(
                    label: 'Source provenance',
                    body: stringValue(item['source_provenance']),
                  ),
                  _LabeledText(
                    label: 'Instructions',
                    body: stringValue(item['instructions']),
                  ),
                  if (stringValue(item['accessibility_text']).isNotEmpty)
                    _LabeledText(
                      label: 'Accessible description',
                      body: stringValue(item['accessibility_text']),
                    ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: OutlinedButton.icon(
                      onPressed: url == null
                          ? null
                          : () => launchUrl(
                              url,
                              mode: LaunchMode.externalApplication,
                            ),
                      icon: const Icon(Icons.open_in_new),
                      label: const Text('Open approved resource'),
                    ),
                  ),
                ],
              ),
            ),
          );
        }).toList(),
      );
    },
  );
}

class _PartnershipPanel extends StatefulWidget {
  const _PartnershipPanel({
    required this.repository,
    required this.membershipId,
    required this.onChanged,
  });
  final AmbassadorRepository repository;
  final String membershipId;
  final Future<void> Function() onChanged;
  @override
  State<_PartnershipPanel> createState() => _PartnershipPanelState();
}

class _PartnershipPanelState extends State<_PartnershipPanel> {
  late Future<Map<String, dynamic>> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.partnerships(widget.membershipId);
  }

  @override
  void didUpdateWidget(covariant _PartnershipPanel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.membershipId != widget.membershipId) {
      _future = widget.repository.partnerships(widget.membershipId);
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<Map<String, dynamic>>(
    future: _future,
    builder: (context, snapshot) {
      if (snapshot.connectionState != ConnectionState.done) {
        return const Center(child: CircularProgressIndicator());
      }
      if (snapshot.hasError) {
        return _ErrorPanel(
          message: 'Partnership proposal information is unavailable.',
          retry: () => setState(
            () => _future = widget.repository.partnerships(widget.membershipId),
          ),
        );
      }
      final data = snapshot.data!;
      final rows = jsonRows(data['rows']);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const _StatusCard(
            title: 'Campus collaboration proposals',
            detail:
                'An approved internal proposal does not establish a formal institutional partnership. External outreach and public partner claims remain disabled.',
            icon: Icons.handshake_outlined,
          ),
          if (data['enabled'] != true)
            const _EmptyPanel(
              title: 'Proposal access is disabled',
              detail:
                  'Current membership permissions or programme settings do not allow proposal submissions.',
            ),
          if (data['enabled'] == true)
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton.icon(
                onPressed: () => _editor(),
                icon: const Icon(Icons.add),
                label: const Text('New proposal draft'),
              ),
            ),
          if (rows.isEmpty) const _QuietEmpty('No proposal records yet.'),
          ...rows.map(
            (item) => Card(
              child: Column(
                children: [
                  ListTile(
                    title: Text(
                      '${item['organisation_name']} · ${item['category']}',
                    ),
                    subtitle: Text(
                      '${item['status']} · ${item['objective']}\n${stringValue(item['feedback'])}',
                    ),
                    isThreeLine: true,
                    onTap:
                        const {
                          'draft',
                          'changes_requested',
                        }.contains(item['status'])
                        ? () => _editor(existing: item)
                        : null,
                  ),
                  if (const {
                    'draft',
                    'submitted',
                    'changes_requested',
                  }.contains(item['status']))
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: () async {
                          final ok = await widget.repository
                              .withdrawPartnership(stringValue(item['id']));
                          if (ok && mounted) {
                            setState(
                              () => _future = widget.repository.partnerships(
                                widget.membershipId,
                              ),
                            );
                          }
                        },
                        child: const Text('Withdraw proposal'),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ],
      );
    },
  );

  Future<void> _editor({Map<String, dynamic>? existing}) async {
    final organisation = TextEditingController(
      text: stringValue(existing?['organisation_name']),
    );
    final objective = TextEditingController(
      text: stringValue(existing?['objective']),
    );
    final activities = TextEditingController(
      text: stringValue(existing?['activities']),
    );
    final website = TextEditingController(
      text: stringValue(existing?['website']),
    );
    final summary = TextEditingController(
      text: stringValue(existing?['summary']),
    );
    final participation = TextEditingController(
      text: existing?['expected_participation']?.toString() ?? '',
    );
    final month = TextEditingController(
      text: stringValue(existing?['expected_month']),
    );
    String category = stringValue(
      existing?['category'],
      'opportunity_workshop',
    );
    if (!isValidCampusAmbassadorPartnershipCategory(category)) {
      category = 'opportunity_workshop';
    }
    bool busy = false;
    String error = '';
    await showDialog<void>(
      context: context,
      builder: (dialog) => StatefulBuilder(
        builder: (context, setDialog) => AlertDialog(
          title: Text(existing == null ? 'Proposal draft' : 'Revise proposal'),
          content: SizedBox(
            width: 520,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DropdownButtonFormField<String>(
                    initialValue: category,
                    decoration: const InputDecoration(
                      labelText: 'Collaboration category',
                    ),
                    items:
                        const [
                              'student_club',
                              'technical_society',
                              'entrepreneurship_cell',
                              'placement_awareness',
                              'college_fest',
                              'hackathon',
                              'opportunity_workshop',
                              'campus_launch',
                            ]
                            .map(
                              (item) => DropdownMenuItem(
                                value: item,
                                child: Text(item.replaceAll('_', ' ')),
                              ),
                            )
                            .toList(),
                    onChanged: (value) =>
                        setDialog(() => category = value ?? category),
                  ),
                  TextField(
                    controller: organisation,
                    maxLength: 160,
                    decoration: const InputDecoration(
                      labelText: 'Institution or organisation name',
                    ),
                  ),
                  TextField(
                    controller: objective,
                    minLines: 3,
                    maxLines: 5,
                    maxLength: 2000,
                    decoration: const InputDecoration(
                      labelText: 'Student benefit and objective',
                    ),
                  ),
                  TextField(
                    controller: activities,
                    minLines: 3,
                    maxLines: 5,
                    maxLength: 3000,
                    decoration: const InputDecoration(
                      labelText: 'Proposed activities',
                    ),
                  ),
                  TextField(
                    controller: month,
                    decoration: const InputDecoration(
                      labelText: 'Expected month (optional)',
                    ),
                  ),
                  TextField(
                    controller: participation,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Estimated participation (optional)',
                    ),
                  ),
                  TextField(
                    controller: website,
                    keyboardType: TextInputType.url,
                    decoration: const InputDecoration(
                      labelText: 'Public website (optional)',
                    ),
                  ),
                  TextField(
                    controller: summary,
                    maxLength: 2000,
                    decoration: const InputDecoration(
                      labelText: 'Additional summary (optional)',
                    ),
                  ),
                  if (error.isNotEmpty)
                    Semantics(
                      liveRegion: true,
                      child: Text(
                        error,
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.error,
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: busy
                  ? null
                  : () async {
                      if (organisation.text.trim().length < 2 ||
                          objective.text.trim().length < 20 ||
                          activities.text.trim().length < 20) {
                        setDialog(
                          () => error =
                              'Add the organisation, a clear student benefit and proposed activities.',
                        );
                        return;
                      }
                      final url = website.text.trim();
                      if (url.isNotEmpty && safeExternalHttpsUri(url) == null) {
                        setDialog(
                          () => error = 'Use a valid public HTTPS website.',
                        );
                        return;
                      }
                      final count = participation.text.trim().isEmpty
                          ? null
                          : int.tryParse(participation.text.trim());
                      if (participation.text.trim().isNotEmpty &&
                          (count == null || count < 0 || count > 1000000)) {
                        setDialog(
                          () => error = 'Enter a valid estimated count.',
                        );
                        return;
                      }
                      final expectedMonth = month.text.trim();
                      if (expectedMonth.isNotEmpty &&
                          !RegExp(
                            r'^\d{4}-(0[1-9]|1[0-2])$',
                          ).hasMatch(expectedMonth)) {
                        setDialog(
                          () => error = 'Use a month in YYYY-MM format.',
                        );
                        return;
                      }
                      setDialog(() {
                        busy = true;
                        error = '';
                      });
                      try {
                        final id = await widget.repository.savePartnershipDraft(
                          membershipId: widget.membershipId,
                          proposalId: stringValue(existing?['id']).isEmpty
                              ? null
                              : stringValue(existing?['id']),
                          idempotencyKey: _newIdempotencyKey(),
                          category: category,
                          organisation: organisation.text.trim(),
                          objective: objective.text.trim(),
                          activities: activities.text.trim(),
                          expectedMonth: expectedMonth.isEmpty
                              ? null
                              : '$expectedMonth-01',
                          expectedParticipation: count,
                          website: url.isEmpty ? null : url,
                          summary: summary.text.trim(),
                        );
                        if (!mounted) return;
                        if (dialog.mounted) Navigator.pop(dialog);
                        final shouldSubmit = await showDialog<bool>(
                          context: this.context,
                          builder: (confirm) => AlertDialog(
                            title: const Text('Submit proposal?'),
                            content: const Text(
                              'The proposal will be sent for authorized review. Approval does not create a formal partnership.',
                            ),
                            actions: [
                              TextButton(
                                onPressed: () => Navigator.pop(confirm, false),
                                child: const Text('Keep as draft'),
                              ),
                              FilledButton(
                                onPressed: () => Navigator.pop(confirm, true),
                                child: const Text('Submit'),
                              ),
                            ],
                          ),
                        );
                        if (shouldSubmit == true) {
                          await widget.repository.submitPartnership(id);
                        }
                        if (mounted) {
                          setState(
                            () => _future = widget.repository.partnerships(
                              widget.membershipId,
                            ),
                          );
                        }
                        await widget.onChanged();
                      } catch (exception) {
                        if (dialog.mounted) {
                          setDialog(
                            () => error =
                                'Proposal could not be saved. ${_safeError(exception)}',
                          );
                        }
                      } finally {
                        if (dialog.mounted) setDialog(() => busy = false);
                      }
                    },
              child: const Text('Save draft'),
            ),
          ],
        ),
      ),
    );
    organisation.dispose();
    objective.dispose();
    activities.dispose();
    website.dispose();
    summary.dispose();
    participation.dispose();
    month.dispose();
  }
}

class CampusAmbassadorTrackingEntry extends StatefulWidget {
  const CampusAmbassadorTrackingEntry({
    required this.repository,
    required this.code,
    super.key,
  });
  final AmbassadorRepository repository;
  final String code;
  @override
  State<CampusAmbassadorTrackingEntry> createState() =>
      _TrackingEntryScreenState();
}

class _TrackingEntryScreenState extends State<CampusAmbassadorTrackingEntry> {
  late Future<Map<String, dynamic>?> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.repository.resolveTrackingLink(widget.code);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Zevunio invitation')),
    body: FutureBuilder<Map<String, dynamic>?>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Center(child: CircularProgressIndicator());
        }
        if (snapshot.hasError) {
          return _ErrorPanel(
            message: 'This invitation could not be checked.',
            retry: () => setState(
              () =>
                  _future = widget.repository.resolveTrackingLink(widget.code),
            ),
          );
        }
        final data = snapshot.data;
        if (data == null) {
          return const _EmptyPanel(
            title: 'Invitation unavailable',
            detail:
                'This invitation may have expired or been withdrawn. No signup attribution was recorded.',
          );
        }
        final safeDestination = campusAmbassadorAppDestination(
          data['destination_path'],
        );
        return Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.explore_outlined, size: 54),
                const SizedBox(height: 12),
                Text(
                  'Discover beyond your campus.',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                const Text(
                  'Continue through Zevunio. Referral attribution is checked again by the server during account creation.',
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 18),
                FilledButton(
                  onPressed: () => context.go(
                    '/signup?ambassador=${widget.code}&ref=${Uri.encodeQueryComponent(stringValue(data['referral_code']))}',
                  ),
                  child: const Text('Create a student account'),
                ),
                TextButton(
                  onPressed: () => context.go(safeDestination),
                  child: const Text('Continue to Zevunio'),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
}

class _ApplicationStatusCard extends StatelessWidget {
  const _ApplicationStatusCard({required this.item});
  final Map<String, dynamic> item;
  @override
  Widget build(BuildContext context) => Card(
    child: ListTile(
      leading: const Icon(Icons.assignment_turned_in_outlined),
      title: Text(stringValue(item['programme_name'])),
      subtitle: Text(
        '${item['cohort_name']} · ${ambassadorStatusLabel(item['status'])}\n${stringValue(item['latest_feedback']).isEmpty ? 'Updated ${_date(item['updated_at'])}' : 'Reviewer feedback · ${item['latest_feedback']}'}',
      ),
      isThreeLine: true,
    ),
  );
}

class _MetricCard extends StatelessWidget {
  const _MetricCard({
    required this.label,
    required this.value,
    required this.icon,
  });
  final String label;
  final Object? value;
  final IconData icon;
  @override
  Widget build(BuildContext context) => SizedBox(
    width: 164,
    child: Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 21),
            const SizedBox(height: 8),
            Text(
              ambassadorMetricLabel(value),
              style: Theme.of(
                context,
              ).textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w900),
            ),
            Text(label, style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
    ),
  );
}

class _ConversionRow extends StatelessWidget {
  const _ConversionRow({
    required this.label,
    required this.numerator,
    required this.denominator,
  });
  final String label;
  final Object? numerator;
  final Object? denominator;
  @override
  Widget build(BuildContext context) {
    final top = numerator is num ? (numerator as num).toInt() : 0;
    final bottom = denominator is num ? (denominator as num).toInt() : 0;
    final suppressed = numerator == null || denominator == null;
    final ratio = bottom == 0 ? 0.0 : (top / bottom).clamp(0.0, 1.0);
    final labelText =
        '$label · ${suppressed
            ? 'Suppressed'
            : bottom == 0
            ? 'Not available'
            : '${(ratio * 100).toStringAsFixed(1)}%'}';
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Semantics(
        label: labelText,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(labelText),
            LinearProgressIndicator(value: ratio, minHeight: 7),
          ],
        ),
      ),
    );
  }
}

class _StatusCard extends StatelessWidget {
  const _StatusCard({
    required this.title,
    required this.detail,
    required this.icon,
    this.warning = false,
  });
  final String title;
  final String detail;
  final IconData icon;
  final bool warning;
  @override
  Widget build(BuildContext context) => Card(
    color: warning ? Theme.of(context).colorScheme.tertiaryContainer : null,
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon),
          const SizedBox(width: 11),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 4),
                Text(detail),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class _SectionIntro extends StatelessWidget {
  const _SectionIntro({required this.title, required this.description});
  final String title;
  final String description;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: Theme.of(
            context,
          ).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800),
        ),
        Text(description),
      ],
    ),
  );
}

class _LabeledText extends StatelessWidget {
  const _LabeledText({required this.label, required this.body});
  final String label;
  final String body;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
        SelectableText(body.isEmpty ? 'Not provided.' : body),
      ],
    ),
  );
}

class _PolicyText extends StatelessWidget {
  const _PolicyText({required this.title, required this.body});
  final String title;
  final String body;
  @override
  Widget build(BuildContext context) => ExpansionTile(
    title: Text(title),
    children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
        child: SelectableText(body),
      ),
    ],
  );
}

class _FeedbackNote extends StatelessWidget {
  const _FeedbackNote(this.message);
  final String message;
  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Card(
      color: Theme.of(context).colorScheme.secondaryContainer,
      child: Padding(padding: const EdgeInsets.all(12), child: Text(message)),
    ),
  );
}

class _QuietEmpty extends StatelessWidget {
  const _QuietEmpty(this.message);
  final String message;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(12),
    child: Text(
      message,
      style: Theme.of(context).textTheme.bodyMedium?.copyWith(
        color: Theme.of(context).colorScheme.onSurfaceVariant,
      ),
    ),
  );
}

class _EmptyPanel extends StatelessWidget {
  const _EmptyPanel({
    required this.title,
    required this.detail,
    this.action,
    this.onPressed,
  });
  final String title;
  final String detail;
  final String? action;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            title,
            style: Theme.of(
              context,
            ).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 5),
          Text(detail),
          if (action != null && onPressed != null)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(onPressed: onPressed, child: Text(action!)),
            ),
        ],
      ),
    ),
  );
}

class _ErrorPanel extends StatelessWidget {
  const _ErrorPanel({required this.message, required this.retry});
  final String message;
  final VoidCallback retry;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.cloud_off_outlined, size: 38),
          const SizedBox(height: 8),
          Text(message, textAlign: TextAlign.center),
          TextButton.icon(
            onPressed: retry,
            icon: const Icon(Icons.refresh),
            label: const Text('Retry'),
          ),
        ],
      ),
    ),
  );
}

String _date(Object? value) {
  if (value is! String || value.isEmpty) return 'not set';
  final parsed = DateTime.tryParse(value);
  if (parsed == null) return 'not set';
  final local = parsed.toLocal();
  return '${local.year}-${local.month.toString().padLeft(2, '0')}-${local.day.toString().padLeft(2, '0')}';
}

List<String> _stringList(Object? value) => value is List
    ? value.whereType<String>().toList(growable: false)
    : const [];

String _safeError(Object error) {
  if (error is AuthException) return 'Please sign in again and retry.';
  return error is FormatException
      ? error.message
      : 'Please retry after checking your connection.';
}

String _newIdempotencyKey() {
  final random = Random.secure();
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = bytes
      .map((value) => value.toRadixString(16).padLeft(2, '0'))
      .join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}
