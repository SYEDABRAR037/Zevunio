// Synthetic credentials are supplied only through the marker-guarded QA
// wrapper's ignored, owner-only `--dart-define-from-file` input.
const qaStudentEmail = String.fromEnvironment(
  'QA_STUDENT_EMAIL',
  defaultValue: 'runner-required@example.invalid',
);
const qaStudentPassword = String.fromEnvironment(
  'QA_STUDENT_PASSWORD',
  defaultValue: 'not-a-real-qa-password',
);
const qaSecondStudentEmail = String.fromEnvironment(
  'QA_SECOND_STUDENT_EMAIL',
  defaultValue: 'second-runner-required@example.invalid',
);
const qaSecondStudentPassword = String.fromEnvironment(
  'QA_SECOND_STUDENT_PASSWORD',
  defaultValue: 'not-a-real-second-qa-password',
);
const qaOnboardingEmail = String.fromEnvironment(
  'QA_ONBOARDING_EMAIL',
  defaultValue: 'onboarding-runner-required@example.invalid',
);
const qaOnboardingPassword = String.fromEnvironment(
  'QA_ONBOARDING_PASSWORD',
  defaultValue: 'not-a-real-onboarding-qa-password',
);
const qaRejectedEmail = String.fromEnvironment(
  'QA_REJECTED_EMAIL',
  defaultValue: 'rejected-runner-required@example.invalid',
);
const qaRejectedPassword = String.fromEnvironment(
  'QA_REJECTED_PASSWORD',
  defaultValue: 'not-a-real-rejected-qa-password',
);
