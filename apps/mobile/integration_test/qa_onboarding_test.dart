import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'qa_credentials.dart';
import 'qa_test_support.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'native onboarding saves a custom institution and higher-secondary stream without granting verification',
    (tester) async {
      final repository = await signInQaAccount(
        tester,
        email: qaOnboardingEmail,
        password: qaOnboardingPassword,
      );
      await settleQaUi(tester, 90);
      expect(find.text('Build your student profile'), findsOneWidget);

      final nameField = tester.widget<TextField>(find.byType(TextField).first);
      expect(nameField.controller?.text, isNotEmpty);

      await tester.tap(find.text('Other — Add my institution'));
      await settleQaUi(tester, 15);
      final institutionField = find.byWidgetPredicate(
        (widget) =>
            widget is TextField &&
            widget.decoration?.labelText == 'College or institution *',
      );
      await tester.enterText(institutionField, 'Synthetic Pune Junior College');
      await tester.enterText(
        find.byWidgetPredicate(
          (widget) =>
              widget is TextField &&
              widget.decoration?.labelText == 'City or town *',
        ),
        'Pune',
      );
      final yearField = find.byWidgetPredicate(
        (widget) =>
            widget is DropdownButtonFormField<String> &&
            widget.decoration.labelText == 'Current class or academic year *',
      );
      expect(yearField, findsOneWidget);
      final yearButton = tester.widget<DropdownButton<String>>(
        find.descendant(
          of: yearField,
          matching: find.byType(DropdownButton<String>),
        ),
      );
      final yearLabels = yearButton.items!
          .map((item) => (item.child as Text).data)
          .toList();
      expect(yearLabels, const [
        'Class 11',
        'Class 12',
        '1st Year',
        '2nd Year',
        '3rd Year',
        '4th Year',
      ]);
      await tapVisibleQa(tester, yearField);
      await settleQaUi(tester, 15);
      await captureQaScreen(tester, 'onboarding-academic-year-options');
      await tester.tap(find.text('Class 11').last);
      await settleQaUi(tester, 15);
      expect(find.text('Class 11'), findsOneWidget);
      await captureQaScreen(tester, 'onboarding-after-class-selection');

      await tester.drag(find.byType(ListView).first, const Offset(0, 520));
      await settleQaUi(tester, 10);
      final institutionTypeField = find.byWidgetPredicate(
        (widget) =>
            widget is DropdownButtonFormField<String> &&
            widget.decoration.labelText == 'Institution type *',
      );
      expect(institutionTypeField, findsOneWidget);
      await tester.tap(institutionTypeField);
      await settleQaUi(tester, 15);
      await captureQaScreen(tester, 'onboarding-institution-type-options');
      await tester.tap(find.text('Junior College').last);
      await settleQaUi(tester, 15);
      await tester.drag(find.byType(ListView).first, const Offset(0, 220));
      await settleQaUi(tester, 10);
      final stateField = find.byWidgetPredicate(
        (widget) =>
            widget is DropdownButtonFormField<String> &&
            widget.decoration.labelText == 'State or union territory *',
      );
      expect(stateField, findsOneWidget);
      await tester.tap(stateField);
      await settleQaUi(tester, 15);
      await tester.tap(find.text('Maharashtra').last);
      await settleQaUi(tester, 15);

      expect(find.text('Stream *'), findsOneWidget);
      final streamField = find.byWidgetPredicate(
        (widget) =>
            widget is TextField && widget.decoration?.labelText == 'Stream *',
      );
      await tester.enterText(streamField, 'Science');
      await tester.pump(const Duration(milliseconds: 350));
      await settleQaUi(tester, 45);
      final scienceRows = await repository.searchCourses(
        'Science',
        streamsOnly: true,
      );
      final scienceId = scienceRows.singleWhere(
        (row) => row['name'] == 'Science',
      )['id'];
      final scienceOption = find.widgetWithText(ListTile, 'Science');
      expect(scienceOption, findsWidgets);
      await tapVisibleQa(tester, scienceOption.first);
      await settleQaUi(tester, 15);
      // Selecting a result removes its tile and may unmount the search
      // field. The persisted course ID below proves the actual selection.
      await tester.scrollUntilVisible(
        find.text('Expected completion year *'),
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Expected completion year *'), findsOneWidget);

      final exploreEverything = find.widgetWithText(
        SwitchListTile,
        'Explore Everything',
      );
      await tester.scrollUntilVisible(
        exploreEverything,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tapVisibleQa(tester, exploreEverything);
      await settleQaUi(tester, 15);
      expect(tester.widget<SwitchListTile>(exploreEverything).value, isTrue);
      final adultAttestation = find.widgetWithText(
        CheckboxListTile,
        'I confirm that I am 18 or older for this provisional local pilot. *',
      );
      await tester.scrollUntilVisible(
        adultAttestation,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tapVisibleQa(tester, adultAttestation);
      await settleQaUi(tester, 15);
      expect(tester.widget<CheckboxListTile>(adultAttestation).value, isTrue);
      final saveButton = find.text('Save onboarding and continue');
      await tester.scrollUntilVisible(
        saveButton,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      await tapVisibleQa(tester, saveButton);
      await settleQaUi(tester, 90);

      expect(find.text('Student verification'), findsOneWidget);
      final access = await repository.accessState();
      expect(access.hasAcademicProfile, isTrue);
      expect(access.verified, isFalse);
      expect(access.canDiscover, isFalse);

      final profile = await Supabase.instance.client
          .from('student_profiles')
          .select(
            'custom_institution_name,custom_institution_type,custom_institution_state,custom_institution_city,college_id,verified_college_id,education_level,academic_year,course_id',
          )
          .eq('user_id', Supabase.instance.client.auth.currentUser!.id)
          .single();
      expect(
        profile['custom_institution_name'],
        'Synthetic Pune Junior College',
      );
      expect(profile['custom_institution_type'], 'junior_college');
      expect(profile['custom_institution_state'], 'Maharashtra');
      expect(profile['custom_institution_city'], 'Pune');
      expect(profile['college_id'], isNull);
      expect(profile['verified_college_id'], isNull);
      expect(profile['education_level'], 'higher_secondary');
      expect(profile['course_id'], scienceId);
      expect(profile['academic_year'], 1);
    },
  );
}
