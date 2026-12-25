import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

String? recoverableSessionString(Object? storedValue) {
  if (storedValue is! String) return null;
  try {
    final decoded = jsonDecode(storedValue);
    if (decoded is Map<String, dynamic> &&
        decoded['access_token'] is String &&
        decoded['refresh_token'] is String) {
      return storedValue;
    }
  } on FormatException {
    return null;
  }
  return null;
}

/// Supabase session and PKCE state are stored using platform-protected storage.
class SecureSessionStorage extends LocalStorage implements GotrueAsyncStorage {
  SecureSessionStorage({this._namespace = 'zevunio.auth'});

  static const _storage = FlutterSecureStorage(
    aOptions: AndroidOptions(),
    iOptions: IOSOptions(accessibility: KeychainAccessibility.first_unlock),
  );
  final String _namespace;
  String get _sessionKey => '$_namespace.session';
  String _pkceKey(String key) => '$_namespace.pkce.$key';

  @override
  Future<void> initialize() async {}

  @override
  Future<bool> hasAccessToken() async => (await accessToken()) != null;

  @override
  Future<String?> accessToken() async {
    final session = await _storage.read(key: _sessionKey);
    if (session == null) return null;
    if (recoverableSessionString(session) != null) return session;
    await removePersistedSession();
    return null;
  }

  @override
  Future<void> removePersistedSession() => _storage.delete(key: _sessionKey);

  @override
  Future<void> persistSession(String persistSessionString) =>
      _storage.write(key: _sessionKey, value: persistSessionString);

  @override
  Future<String?> getItem({required String key}) =>
      _storage.read(key: _pkceKey(key));

  @override
  Future<void> setItem({required String key, required String value}) =>
      _storage.write(key: _pkceKey(key), value: value);

  @override
  Future<void> removeItem({required String key}) =>
      _storage.delete(key: _pkceKey(key));
}
