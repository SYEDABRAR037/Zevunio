import 'dart:async';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'package:zevunio_mobile/data/models.dart';
import 'package:zevunio_mobile/data/repository.dart';
import 'package:zevunio_mobile/features/profile/profile_screens.dart';

class _FakeProfileRepository extends ZevunioRepository {
  _FakeProfileRepository(super.client, {required this.loadData});

  final Future<Map<String, dynamic>> Function() loadData;
  final StreamController<String?> _userChanges =
      StreamController<String?>.broadcast();
  String? userId = 'synthetic-profile-student';
  int saveCount = 0;
  Map<String, dynamic>? savedValues;

  @override
  String? get currentUserId => userId;

  @override
  Stream<String?> get currentUserIdChanges => _userChanges.stream;

  void switchAccount(String? nextUserId) {
    userId = nextUserId;
    _userChanges.add(nextUserId);
  }

  Future<void> close() => _userChanges.close();

  @override
  Future<Map<String, dynamic>> profileEditorData() => loadData();

  @override
  Future<void> saveProfile({
    required String name,
    required String bio,
    required String linkedin,
    required String instagram,
    required String github,
    String? portfolio,
    required List<String> skills,
    required List<String> customSkills,
    required List<String> interests,
    required List<String> customInterests,
    required List<String> achievements,
    required bool exploreEverything,
    required List<String> opportunityTypes,
  }) async {
    saveCount++;
    savedValues = {
      'name': name,
      'bio': bio,
      'linkedin': linkedin,
      'instagram': instagram,
      'github': github,
      'portfolio': portfolio,
      'skills': skills,
      'custom_skills': customSkills,
      'interests': interests,
      'custom_interests': customInterests,
      'achievements': achievements,
      'explore_everything': exploreEverything,
      'opportunity_types': opportunityTypes,
    };
  }

  @override
  Future<AccessState> accessState() async => AccessState(
    role: 'student',
    restricted: false,
    hasAcademicProfile: true,
    verified: true,
    profileComplete: true,
    completion: const {'complete': true},
    verification: const {'status': 'approved'},
  );
}

Map<String, dynamic> _completeProfileData({bool photoAvailable = true}) => {
  'skills_catalog': [
    {'id': 'skill-writing', 'name': 'Writing'},
  ],
  'interests_catalog': [
    {'id': 'interest-research', 'name': 'Science and Research'},
  ],
  'details': {
    'photo_available': photoAvailable,
    'bio': 'A synthetic biography with enough characters to be valid.',
  },
  'completion': {'percentage': 100, 'complete': true},
  'skills': [
    {'skill_id': 'skill-writing'},
  ],
  'interests': [
    {'interest_id': 'interest-research'},
  ],
  'custom_interests': [
    {'name': 'Synthetic community research'},
  ],
  'opportunity_types': [
    {'opportunity_type_id': 'type-workshop'},
  ],
  'preferences': {'explore_everything': false},
  'profile': {'display_name': 'Synthetic Student'},
  'social': {
    'linkedin_url': 'https://linkedin.com/in/synthetic-student',
    'instagram_url': 'https://instagram.com/synthetic.student',
    'github_url': 'https://github.com/synthetic-student',
    'portfolio_url': 'https://synthetic.example/portfolio',
    'achievements': ['Synthetic research award'],
  },
};

Finder _field(String label) => find.byWidgetPredicate(
  (widget) => widget is TextField && widget.decoration?.labelText == label,
);

Future<void> _reveal(WidgetTester tester, Finder target) async {
  await tester.scrollUntilVisible(
    target,
    260,
    scrollable: find.byType(Scrollable).first,
  );
  await tester.ensureVisible(target);
}

Future<void> _tapSave(WidgetTester tester) async {
  final save = find.text('Save and continue');
  await _reveal(tester, save);
  await tester.tap(save);
  await tester.pumpAndSettle();
}

GoRouter _router(
  _FakeProfileRepository repository, {
  Future<XFile?> Function()? pickPhoto,
  Future<String> Function(XFile image)? uploadPhoto,
}) => GoRouter(
  initialLocation: '/profile/complete',
  routes: [
    GoRoute(
      path: '/profile/complete',
      builder: (_, _) => ProfileCompletionScreen(
        repository: repository,
        pickPhoto: pickPhoto,
        uploadPhoto: uploadPhoto,
      ),
    ),
    GoRoute(
      path: '/home',
      builder: (_, _) => const Scaffold(body: Text('Protected dashboard')),
    ),
  ],
);

void main() {
  late SupabaseClient client;
  final repositories = <_FakeProfileRepository>[];
  final routers = <GoRouter>[];

  _FakeProfileRepository repository(
    Future<Map<String, dynamic>> Function() loadData,
  ) {
    final value = _FakeProfileRepository(client, loadData: loadData);
    repositories.add(value);
    return value;
  }

  setUp(() {
    client = SupabaseClient('http://127.0.0.1:54321', 'test-publishable-key');
  });

  tearDown(() async {
    for (final router in routers) {
      router.dispose();
    }
    routers.clear();
    for (final repository in repositories) {
      await repository.close();
    }
    repositories.clear();
    await client.dispose();
  });

  testWidgets('editing loads existing social links and optional profile data', (
    tester,
  ) async {
    final repo = repository(() async => _completeProfileData());
    await tester.pumpWidget(
      MaterialApp(home: ProfileCompletionScreen(repository: repo)),
    );
    await tester.pumpAndSettle();

    await _reveal(tester, _field('LinkedIn profile URL *'));
    expect(
      tester
          .widget<TextField>(_field('LinkedIn profile URL *'))
          .controller!
          .text,
      'https://linkedin.com/in/synthetic-student',
    );
    await _reveal(tester, _field('Instagram profile URL *'));
    expect(
      tester
          .widget<TextField>(_field('Instagram profile URL *'))
          .controller!
          .text,
      'https://instagram.com/synthetic.student',
    );
    await _reveal(tester, _field('GitHub profile URL *'));
    expect(
      tester.widget<TextField>(_field('GitHub profile URL *')).controller!.text,
      'https://github.com/synthetic-student',
    );
    await _reveal(tester, _field('Portfolio (optional)'));
    expect(
      tester.widget<TextField>(_field('Portfolio (optional)')).controller!.text,
      'https://synthetic.example/portfolio',
    );
    await _reveal(tester, _field('Achievements (optional)'));
    expect(
      tester
          .widget<TextField>(_field('Achievements (optional)'))
          .controller!
          .text,
      'Synthetic research award',
    );
    await _reveal(tester, _field('Custom interests (optional)'));
    expect(
      tester
          .widget<TextField>(_field('Custom interests (optional)'))
          .controller!
          .text,
      'Synthetic community research',
    );
  });

  testWidgets('saving an edited profile preserves optional values', (
    tester,
  ) async {
    final repo = repository(() async => _completeProfileData());
    final router = _router(repo);
    routers.add(router);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.pumpAndSettle();
    await _tapSave(tester);

    expect(repo.saveCount, 1);
    expect(
      repo.savedValues?['portfolio'],
      'https://synthetic.example/portfolio',
    );
    expect(repo.savedValues?['custom_interests'], [
      'Synthetic community research',
    ]);
    expect(repo.savedValues?['achievements'], ['Synthetic research award']);
    expect(find.text('Protected dashboard'), findsOneWidget);
  });

  testWidgets('missing required profile information blocks saving', (
    tester,
  ) async {
    final data = _completeProfileData(photoAvailable: false)
      ..['details'] = {'photo_available': false, 'bio': ''}
      ..['skills'] = <Map<String, dynamic>>[]
      ..['interests'] = <Map<String, dynamic>>[]
      ..['custom_interests'] = <Map<String, dynamic>>[]
      ..['preferences'] = {'explore_everything': false}
      ..['social'] = <String, dynamic>{};
    final repo = repository(() async => data);
    await tester.pumpWidget(
      MaterialApp(home: ProfileCompletionScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    await _tapSave(tester);

    expect(repo.saveCount, 0);
    expect(
      find.textContaining('Complete every required field'),
      findsOneWidget,
    );
  });

  testWidgets('invalid required social URLs are rejected before saving', (
    tester,
  ) async {
    final repo = repository(() async => _completeProfileData());
    await tester.pumpWidget(
      MaterialApp(home: ProfileCompletionScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    await _reveal(tester, _field('LinkedIn profile URL *'));
    await tester.enterText(
      _field('LinkedIn profile URL *'),
      'http://linkedin.com/in/synthetic',
    );
    await _tapSave(tester);

    expect(repo.saveCount, 0);
    expect(
      find.textContaining('valid HTTPS social profile links'),
      findsOneWidget,
    );
  });

  testWidgets('failed synthetic photo upload does not save profile fields', (
    tester,
  ) async {
    final repo = repository(
      () async => _completeProfileData(photoAvailable: false),
    );
    var uploadAttempts = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: ProfileCompletionScreen(
          repository: repo,
          pickPhoto: () async => XFile.fromData(
            Uint8List.fromList([0xFF, 0xD8, 0xFF, 0xD9]),
            name: 'synthetic-profile.jpg',
          ),
          uploadPhoto: (_) async {
            uploadAttempts++;
            throw StateError('synthetic upload failure');
          },
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.add_a_photo_outlined));
    await tester.pumpAndSettle();
    await _tapSave(tester);

    expect(uploadAttempts, 1);
    expect(repo.saveCount, 0);
    expect(
      find.textContaining('profile could not be confirmed'),
      findsOneWidget,
    );
  });

  testWidgets('a successful synthetic photo upload allows profile completion', (
    tester,
  ) async {
    final repo = repository(
      () async => _completeProfileData(photoAvailable: false),
    );
    var uploadAttempts = 0;
    final router = _router(
      repo,
      pickPhoto: () async => XFile.fromData(
        Uint8List.fromList([0xFF, 0xD8, 0xFF, 0xD9]),
        name: 'synthetic-profile.jpg',
      ),
      uploadPhoto: (_) async {
        uploadAttempts++;
        return 'synthetic-profile-photos/profile.jpg';
      },
    );
    routers.add(router);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.pumpAndSettle();
    await tester.tap(find.byIcon(Icons.add_a_photo_outlined));
    await tester.pumpAndSettle();
    await _tapSave(tester);

    expect(uploadAttempts, 1);
    expect(repo.saveCount, 1);
    expect(find.text('Protected dashboard'), findsOneWidget);
  });

  testWidgets('a changed account cannot save the previous account draft', (
    tester,
  ) async {
    final repo = repository(() async => _completeProfileData());
    await tester.pumpWidget(
      MaterialApp(home: ProfileCompletionScreen(repository: repo)),
    );
    await tester.pumpAndSettle();
    repo.userId = 'synthetic-profile-student-b';
    await _tapSave(tester);

    expect(repo.saveCount, 0);
    expect(find.textContaining('Your account changed'), findsOneWidget);
  });

  testWidgets('account switching clears and reloads profile data', (
    tester,
  ) async {
    var loads = 0;
    final repo = repository(() async {
      loads++;
      final data = _completeProfileData();
      if (loads > 1) {
        data['profile'] = {'display_name': 'Second Synthetic Student'};
        data['social'] = {
          'linkedin_url': 'https://linkedin.com/in/second-student',
          'instagram_url': 'https://instagram.com/second.student',
          'github_url': 'https://github.com/second-student',
          'portfolio_url': null,
          'achievements': <String>[],
        };
      }
      return data;
    });
    await tester.pumpWidget(
      MaterialApp(home: ProfileCompletionScreen(repository: repo)),
    );
    await tester.pumpAndSettle();

    repo.switchAccount('synthetic-profile-student-b');
    await tester.pump();
    expect(
      find.text('https://linkedin.com/in/synthetic-student'),
      findsNothing,
    );
    await tester.pumpAndSettle();

    expect(
      tester.widget<TextField>(_field('Full name *')).controller!.text,
      'Second Synthetic Student',
    );
    await _reveal(tester, _field('LinkedIn profile URL *'));
    expect(
      tester
          .widget<TextField>(_field('LinkedIn profile URL *'))
          .controller!
          .text,
      'https://linkedin.com/in/second-student',
    );
    expect(loads, 2);
  });

  testWidgets(
    'profile load network failure offers retry instead of blank form',
    (tester) async {
      var attempts = 0;
      final repo = repository(() async {
        attempts++;
        if (attempts == 1) throw StateError('synthetic network failure');
        return _completeProfileData();
      });
      await tester.pumpWidget(
        MaterialApp(home: ProfileCompletionScreen(repository: repo)),
      );
      await tester.pumpAndSettle();

      expect(
        find.text('Your profile is temporarily unavailable.'),
        findsOneWidget,
      );
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();
      expect(find.text('Complete your profile'), findsWidgets);
      expect(attempts, 2);
    },
  );
}
