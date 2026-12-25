import 'dart:io';

import 'package:integration_test/integration_test_driver_extended.dart';

Future<void> main() async {
  final outputDirectory = Platform.environment['ZEVUNIO_NATIVE_EVIDENCE_DIR'];
  if (outputDirectory == null || outputDirectory.isEmpty) {
    throw StateError('The ignored native QA evidence directory is required.');
  }
  await Directory(outputDirectory).create(recursive: true);
  await integrationDriver(
    onScreenshot: (name, image, [args]) async {
      if (!RegExp(r'^[a-z0-9-]+$').hasMatch(name)) {
        throw StateError('The native screenshot name is invalid.');
      }
      await File('$outputDirectory/$name.png').writeAsBytes(image, flush: true);
      return true;
    },
  );
}
