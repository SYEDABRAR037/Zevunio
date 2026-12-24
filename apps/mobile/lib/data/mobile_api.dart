import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:image_picker/image_picker.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/app_config.dart';

class MobileUploadApi {
  MobileUploadApi(this.auth, this.config);
  final GoTrueClient auth;
  final AppConfig config;

  Future<String> _upload(String path, XFile image, String field) async {
    final session = auth.currentSession;
    if (session == null) {
      throw const AuthException('Sign in again before uploading.');
    }
    final uri = Uri.parse('${config.siteOrigin}$path');
    if (uri.scheme != 'http' && uri.scheme != 'https') {
      throw const FormatException('Invalid application origin.');
    }
    final request = http.MultipartRequest('POST', uri)
      ..headers['Authorization'] = 'Bearer ${session.accessToken}'
      ..files.add(
        await http.MultipartFile.fromPath(
          field,
          image.path,
          filename: image.name,
        ),
      );
    final streamed = await request.send().timeout(const Duration(seconds: 40));
    final body = await streamed.stream.bytesToString();
    Map<String, dynamic> decoded = <String, dynamic>{};
    try {
      final result = jsonDecode(body);
      if (result is Map) decoded = Map<String, dynamic>.from(result);
    } catch (_) {}
    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      throw MobileUploadException(
        decoded['message'] as String? ??
            decoded['error'] as String? ??
            'Upload could not be completed.',
      );
    }
    return decoded['message'] as String? ?? 'Upload confirmed.';
  }

  Future<String> uploadVerification(XFile image) =>
      _upload('/api/verification/student', image, 'document');
  Future<String> uploadProfilePhoto(XFile image) =>
      _upload('/api/profile-photo', image, 'file');
}

class MobileUploadException implements Exception {
  const MobileUploadException(this.message);
  final String message;
  @override
  String toString() => message;
}
