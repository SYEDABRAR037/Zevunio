import { runPhotoPickerSmoke } from './mobile-qa-student-journey.mjs';

const deviceId = process.argv.slice(2).find((value) => !value.startsWith('--')) ?? 'emulator-5554';

try {
  await runPhotoPickerSmoke({ deviceId, repetitions: 3 });
} catch (error) {
  const message = error instanceof Error ? error.message : 'Unknown native picker smoke-test failure.';
  process.stderr.write(`Android picker smoke test failed: ${message}\n`);
  process.exitCode = 1;
}
