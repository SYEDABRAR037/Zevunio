plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

val releaseTaskRequested = gradle.startParameter.taskNames.any { task ->
    task.substringAfterLast(':').contains("release", ignoreCase = true)
}
val releaseApplicationId = providers.gradleProperty("zevunioReleaseApplicationId").orNull
    ?: System.getenv("ZEVUNIO_ANDROID_APPLICATION_ID")
val releaseStoreFile = providers.gradleProperty("zevunioReleaseKeystore").orNull
    ?: System.getenv("ZEVUNIO_ANDROID_KEYSTORE_PATH")
val releaseStorePassword = providers.gradleProperty("zevunioReleaseStorePassword").orNull
    ?: System.getenv("ZEVUNIO_ANDROID_KEYSTORE_PASSWORD")
val releaseKeyAlias = providers.gradleProperty("zevunioReleaseKeyAlias").orNull
    ?: System.getenv("ZEVUNIO_ANDROID_KEY_ALIAS")
val releaseKeyPassword = providers.gradleProperty("zevunioReleaseKeyPassword").orNull
    ?: System.getenv("ZEVUNIO_ANDROID_KEY_PASSWORD")
val releaseSigningConfigured = !releaseStoreFile.isNullOrBlank()
    && !releaseStorePassword.isNullOrBlank()
    && !releaseKeyAlias.isNullOrBlank()
    && !releaseKeyPassword.isNullOrBlank()
    && releaseStoreFile?.let { file(it).isFile } == true
val validApplicationId = releaseApplicationId?.matches(Regex("^[A-Za-z][A-Za-z0-9_]*(\\.[A-Za-z][A-Za-z0-9_]*)+$")) == true

if (releaseTaskRequested && (!releaseSigningConfigured || !validApplicationId)) {
    throw GradleException("Release builds require a production application ID and a complete external signing configuration. Debug signing is not permitted.")
}

android {
    namespace = "com.zevunio.mobile.dev"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    signingConfigs {
        if (releaseSigningConfigured) {
            create("zevunioRelease") {
                storeFile = file(releaseStoreFile!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    defaultConfig {
        applicationId = if (releaseTaskRequested) releaseApplicationId!! else "com.zevunio.mobile.dev"
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    buildTypes {
        release {
            if (releaseSigningConfigured) {
                signingConfig = signingConfigs.getByName("zevunioRelease")
            }
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
