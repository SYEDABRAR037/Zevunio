import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'qa_credentials.dart';
import 'qa_test_support.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'Android keeps a rejected student outside protected discovery',
    (tester) async {
      final repository = await signInQaAccount(
        tester,
        email: qaRejectedEmail,
        password: qaRejectedPassword,
      );

      final state = await repository.accessState();
      expect(state.role, 'student');
      expect(state.restricted, isFalse);
      expect(state.hasAcademicProfile, isTrue);
      expect(state.verified, isFalse);
      expect(state.canDiscover, isFalse);
      expect(find.text('Student verification'), findsOneWidget);
      expect(find.text('Your verification needs attention'), findsOneWidget);
      expect(find.text('Opportunity Radar'), findsNothing);

      await expectLater(
        repository.search(pageSize: 12),
        throwsA(isA<PostgrestException>()),
      );
      await captureQaScreen(tester, 'verification-not-submitted');
    },
    timeout: const Timeout(Duration(minutes: 3)),
  );
}
