import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'qa_credentials.dart';
import 'qa_test_support.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'Android bookmark and notification preference mutations persist and restore',
    (tester) async {
      final repository = await launchAsQaStudent(
        tester,
        email: qaStudentEmail,
        password: qaStudentPassword,
      );

      await tester.tap(find.text('Explore').last);
      await settleQaUi(tester, 90);
      final opportunities = await repository.search(
        query: '[SYNTHETIC DEMO]',
        pageSize: 20,
      );
      expect(opportunities, isNotEmpty);
      final opportunity = opportunities.first;
      await tester.tap(find.text(opportunity.title).first);
      await settleQaUi(tester, 60);
      expect(find.text('Opportunity details'), findsOneWidget);

      Future<bool> isSaved() async {
        final rows = await Supabase.instance.client
            .from('saved_opportunities')
            .select('opportunity_id')
            .eq('opportunity_id', opportunity.id);
        return (rows as List).isNotEmpty;
      }

      final wasSaved = await isSaved();
      await tester.tap(find.byTooltip('Save opportunity'));
      await settleQaUi(tester, 30);
      expect(await isSaved(), isNot(wasSaved));
      await tester.tap(find.byTooltip('Save opportunity'));
      await settleQaUi(tester, 30);
      expect(await isSaved(), wasSaved);

      await tester.pageBack();
      await settleQaUi(tester, 30);
      await tester.tap(find.byTooltip('More options'));
      await settleQaUi(tester, 30);
      await tester.tap(find.text('Notification preferences'));
      await settleQaUi(tester, 60);
      expect(find.text('Choose what Zevunio shows'), findsOneWidget);
      await captureQaScreen(tester, 'notification-preferences');

      final before = (await repository.notificationPreferences()).single;
      final originalValue = before['in_app_opportunity_alerts'] == true;
      final switchTile = find.widgetWithText(
        SwitchListTile,
        'Relevant opportunities',
      );
      await tester.scrollUntilVisible(
        find.text('Relevant opportunities'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(switchTile, findsOneWidget);
      await tester.tap(switchTile);
      await tester.scrollUntilVisible(
        find.text('Save preferences'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('Save preferences'));
      await settleQaUi(tester, 60);
      expect(
        find.text('Notification preferences saved to your account.'),
        findsOneWidget,
      );
      final changed = (await repository.notificationPreferences()).single;
      expect(changed['in_app_opportunity_alerts'], isNot(originalValue));

      await Supabase.instance.client
          .from('notification_preferences')
          .update({'in_app_opportunity_alerts': originalValue})
          .eq('user_id', Supabase.instance.client.auth.currentUser!.id);
      final restored = (await repository.notificationPreferences()).single;
      expect(restored['in_app_opportunity_alerts'], originalValue);

      await tester.pageBack();
      await settleQaUi(tester, 30);
      await tester.pageBack();
      await settleQaUi(tester, 30);
      await tester.tap(find.byTooltip('Notifications'));
      await settleQaUi(tester, 60);
      expect(find.text('Notifications'), findsOneWidget);
      await captureQaScreen(tester, 'notification-inbox');
      final availableNotifications = await repository.notifications();
      expect(availableNotifications, isNotEmpty);
      final unread = availableNotifications
          .where((item) => item['read_at'] == null)
          .toList();
      if (unread.isNotEmpty) {
        final notification = unread.first;
        final title = '${notification['title']}';
        final tile = find
            .ancestor(of: find.text(title), matching: find.byType(ListTile))
            .first;
        await tester.tap(
          find.descendant(
            of: tile,
            matching: find.byTooltip('Notification options'),
          ),
        );
        await settleQaUi(tester, 15);
        await tester.tap(find.text('Mark read'));
        await settleQaUi(tester, 30);
        final readRow = await Supabase.instance.client
            .from('notifications')
            .select('read_at')
            .eq('id', notification['id'])
            .maybeSingle();
        expect(readRow?['read_at'], isNotNull);

        await Supabase.instance.client
            .from('notifications')
            .update({'read_at': null})
            .eq('id', notification['id']);
        await tester.tap(find.text('Mark all read'));
        await settleQaUi(tester, 30);
        expect(await repository.unreadCount(), 0);
        await Supabase.instance.client
            .from('notifications')
            .update({'read_at': null})
            .eq('id', notification['id']);
      }
    },
    timeout: const Timeout(Duration(minutes: 6)),
  );
}
