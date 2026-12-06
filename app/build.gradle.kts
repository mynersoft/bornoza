
import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy
import java.net.URI

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.google.devtools.ksp)
    alias(libs.plugins.hilt.android)
    alias(libs.plugins.secrets)
    alias(libs.plugins.google.services)
}

// GitHub Actions automatic versioning
val autoVersionCode = System.getenv("VERSION_CODE")
    ?.toIntOrNull() ?: 1

val autoVersionName = System.getenv("VERSION_NAME")
    ?.takeIf { it.isNotBlank() } ?: "1.0.0"

// Release signing environment
val releaseKeystorePath = System.getenv("KEYSTORE_PATH")
val releaseStorePassword = System.getenv("STORE_PASSWORD")
val releaseKeyPassword = System.getenv("KEY_PASSWORD")
val releaseKeyAlias = System.getenv("KEY_ALIAS")

val releaseSigningAvailable =
    !releaseKeystorePath.isNullOrBlank() &&
    !releaseStorePassword.isNullOrBlank() &&
    !releaseKeyPassword.isNullOrBlank() &&
    !releaseKeyAlias.isNullOrBlank() &&
    file(releaseKeystorePath).exists()

android {
    namespace = "com.example"

    compileSdk {
        version = release(36) {
            minorApiLevel = 1
        }
    }

    defaultConfig {
        applicationId = "com.bornoza_dev.bornoza"

        minSdk = 24
        targetSdk = 36

        versionCode = autoVersionCode
        versionName = autoVersionName

        testInstrumentationRunner =
            "androidx.test.runner.AndroidJUnitRunner"

        // Backend URL configuration
        val backendBaseUrl = run {
            val defaultUrl = "https://bornoza.vercel.app"

            fun readKey(file: java.io.File, key: String): String? {
                if (!file.exists()) return null

                return file.readLines()
                    .firstOrNull { line ->
                        val trimmed = line.trimStart()
                        !trimmed.startsWith("#") && trimmed.startsWith("$key=")
                    }
                    ?.substringAfter("=")
                    ?.trim()
                    ?.trim('"', '\'')
            }

            fun normalizeBackendUrl(raw: String): String {
                val trimmed = raw.trim().trim('"', '\'').trimEnd('/')
                if (trimmed.isBlank()) return ""
                val withScheme = if (trimmed.startsWith("http://", ignoreCase = true) ||
                    trimmed.startsWith("https://", ignoreCase = true)
                ) {
                    trimmed
                } else {
                    val isLocal = trimmed.startsWith("localhost", ignoreCase = true) ||
                        trimmed.startsWith("127.0.0.1")
                    "${if (isLocal) "http" else "https"}://$trimmed"
                }
                val fixed = try {
                    val uri = URI(withScheme)
                    val rawHost = uri.host?.lowercase().orEmpty()
                    if (rawHost == "engwithai.vercel.app") {
                        logger.warn("Retired BACKEND_BASE_URL host 'engwithai.vercel.app' detected; using '$defaultUrl'. Update BACKEND_BASE_URL secret to '$defaultUrl'.")
                        return defaultUrl
                    }
                    val fixedHost = if (rawHost.endsWith(".vercel.cpp")) {
                        rawHost.removeSuffix(".vercel.cpp") + ".vercel.app"
                    } else {
                        uri.host.orEmpty()
                    }
                    val cleanPath = (uri.path ?: "")
                        .trimEnd('/')
                        .let { p ->
                            if (p.equals("/api", ignoreCase = true)) ""
                            else if (p.endsWith("/api", ignoreCase = true)) p.dropLast(4)
                            else p
                        }
                        .trimEnd('/')
                    val portPart = if (uri.port != -1) ":${uri.port}" else ""
                    val scheme = (uri.scheme ?: "https").lowercase()
                    if (fixedHost.isNotBlank()) "$scheme://$fixedHost$portPart$cleanPath" else withScheme
                } catch (_: Exception) {
                    withScheme
                }
                return fixed.trimEnd('/')
            }

            val candidates = listOfNotNull(
                readKey(rootProject.file(".env"), "BACKEND_BASE_URL"),
                System.getenv("BACKEND_BASE_URL"),
                readKey(rootProject.file(".env.example"), "BACKEND_BASE_URL"),
                readKey(rootProject.file(".env"), "API_BASE_URL"),
                System.getenv("API_BASE_URL"),
                readKey(rootProject.file(".env.example"), "API_BASE_URL"),
                defaultUrl
            )

            candidates
                .map(::normalizeBackendUrl)
                .firstOrNull { it.isNotBlank() }
                ?: defaultUrl
        }

        val escapedBackendUrl = backendBaseUrl
            .replace("\\", "\\\\")
            .replace("\"", "\\\"")

        buildConfigField(
            "String",
            "BACKEND_BASE_URL",
            "\"$escapedBackendUrl\""
        )

        // Google AdMob configuration (defaults to Google's official test IDs for safe dev testing;
        // override ADMOB_APP_ID and ADMOB_HOME_BANNER_AD_UNIT_ID via Secrets / .env for production)
        fun readEnvConfigValue(key: String, defaultValue: String): String {
            fun readKey(file: java.io.File): String? {
                if (!file.exists()) return null
                return file.readLines()
                    .firstOrNull { line ->
                        val trimmed = line.trimStart()
                        !trimmed.startsWith("#") && trimmed.startsWith("$key=")
                    }
                    ?.substringAfter("=")
                    ?.trim()
                    ?.trim('"', '\'')
            }
            val fromEnv = readKey(rootProject.file(".env"))
            val fromSystem = System.getenv(key)?.trim()
            val fromExample = readKey(rootProject.file(".env.example"))
            return listOfNotNull(fromEnv, fromSystem, fromExample, defaultValue)
                .map { it.trim() }
                .firstOrNull { it.isNotBlank() }
                ?: defaultValue
        }

        val admobAppId = readEnvConfigValue(
            key = "ADMOB_APP_ID",
            defaultValue = "ca-app-pub-3940256099942544~3347511713"
        )
        fun adUnitBuildConfig(fieldName: String, defaultTestId: String) {
            val resolved = readEnvConfigValue(key = fieldName, defaultValue = defaultTestId)
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
            buildConfigField("String", fieldName, "\"$resolved\"")
        }
        manifestPlaceholders["admobAppId"] = admobAppId
        adUnitBuildConfig("ADMOB_HOME_BANNER_AD_UNIT_ID", "ca-app-pub-3940256099942544/9214589741")
        adUnitBuildConfig("ADMOB_INLINE_BANNER_AD_UNIT_ID", "ca-app-pub-3940256099942544/9214589741")
        adUnitBuildConfig("ADMOB_FIXED_BANNER_AD_UNIT_ID", "ca-app-pub-3940256099942544/6300978111")
        adUnitBuildConfig("ADMOB_INTERSTITIAL_AD_UNIT_ID", "ca-app-pub-3940256099942544/1033173712")
        adUnitBuildConfig("ADMOB_REWARDED_AD_UNIT_ID", "ca-app-pub-3940256099942544/5224354917")
        adUnitBuildConfig("ADMOB_REWARDED_INTERSTITIAL_AD_UNIT_ID", "ca-app-pub-3940256099942544/5354046379")
        adUnitBuildConfig("ADMOB_NATIVE_AD_UNIT_ID", "ca-app-pub-3940256099942544/2247696110")
        adUnitBuildConfig("ADMOB_APP_OPEN_AD_UNIT_ID", "ca-app-pub-3940256099942544/9257395921")
    }

    // Signing configurations
    signingConfigs {

        create("release") {
            if (releaseSigningAvailable) {
                storeFile = file(releaseKeystorePath!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }

        create("debugConfig") {
            storeFile = file("${rootProject.projectDir}/debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {

        release {
            isCrunchPngs = false
            isMinifyEnabled = false

            proguardFiles(
                getDefaultProguardFile(
                    "proguard-android-optimize.txt"
                ),
                "proguard-rules.pro"
            )

            if (releaseSigningAvailable) {
                signingConfig =
                    signingConfigs.getByName("release")
            }
        }

        debug {
            signingConfig =
                signingConfigs.getByName("debugConfig")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests {
            isIncludeAndroidResources = true
        }
    }

    dependenciesInfo {
        includeInApk = false
        includeInBundle = true
    }

    packaging {
        resources {
            excludes += listOf(
                "backend/**",
                "**/backend/**"
            )
        }
        jniLibs {
            excludes += listOf(
                "backend/**",
                "**/backend/**"
            )
        }
    }
}

// Secrets Gradle Plugin
secrets {
    propertiesFileName = ".env"
    defaultPropertiesFileName = ".env.example"

    ignoreList.addAll(
        listOf(
            "FIREBASE_APPCHECK_DEBUG_TOKEN",
            "FIREBASE_PRIVATE_KEY",
            "FIREBASE_CLIENT_EMAIL",
            "FIREBASE_PROJECT_ID",
            "MONGODB_URI",
            "AI_PROVIDER",
            "AI_API_KEY",
            "API_BASE_URL",
            "BACKEND_BASE_URL",
            "CLOUDINARY_API_KEY",
            "CLOUDINARY_API_SECRET",
            "CLOUDINARY_CLOUD_NAME",
            "CALL_PROVIDER",
            "CALL_P2P_MAX_PARTICIPANTS",
            "CALL_SFU_MAX_PARTICIPANTS",
            "TURN_SERVER_URL",
            "TURN_USERNAME",
            "TURN_CREDENTIAL",
            "LIVEKIT_URL",
            "LIVEKIT_API_KEY",
            "LIVEKIT_API_SECRET",
            "AGORA_APP_ID",
            "DAILY_API_KEY",
            "DAILY_DOMAIN",
            "SSLCOMMERZ_STORE_ID",
            "SSLCOMMERZ_STORE_PASSWORD",
            "SSLCOMMERZ_SANDBOX",
            "SSLCOMMERZ_CURRENCY",
            "SSLCOMMERZ_DEFAULT_PRICE",
            "ADMOB_APP_ID",
            "ADMOB_HOME_BANNER_AD_UNIT_ID",
            "ADMOB_INLINE_BANNER_AD_UNIT_ID",
            "ADMOB_FIXED_BANNER_AD_UNIT_ID",
            "ADMOB_INTERSTITIAL_AD_UNIT_ID",
            "ADMOB_REWARDED_AD_UNIT_ID",
            "ADMOB_REWARDED_INTERSTITIAL_AD_UNIT_ID",
            "ADMOB_NATIVE_AD_UNIT_ID",
            "ADMOB_APP_OPEN_AD_UNIT_ID"
        )
    )
}

// Firebase Google Services
googleServices {
    missingGoogleServicesStrategy =
        MissingGoogleServicesStrategy.WARN
}

configurations.configureEach {
    resolutionStrategy.force("org.jetbrains.kotlin:kotlin-metadata-jvm:${libs.versions.kotlin.get()}")
}

// Dependencies
dependencies {

    implementation(platform(libs.androidx.compose.bom))
    implementation(platform(libs.firebase.bom))

    // AndroidX Compose
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.material.icons.core)
    implementation(libs.androidx.compose.material.icons.extended)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)

    // AndroidX Core and Lifecycle
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)

    // Navigation
    implementation(libs.androidx.navigation.compose)

    // Firebase
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.auth)
    implementation(libs.firebase.messaging)

    // Google Credentials
    implementation(libs.androidx.credentials)
    implementation(libs.androidx.credentials.play.services)
    implementation(libs.googleid)

    // Kotlin Coroutines
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.core)

    // Network, Serialization, Media & Home AdMob
    implementation(libs.okhttp)
    implementation(libs.logging.interceptor)
    implementation(libs.retrofit)
    implementation(libs.converter.kotlinx.serialization)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.coil.compose)
    implementation(libs.stream.webrtc.android)
    implementation(libs.play.services.ads)

    // Hilt Dependency Injection
    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)
    implementation(libs.androidx.hilt.work)
    implementation(libs.androidx.hilt.navigation.compose)
    ksp(libs.androidx.hilt.compiler)

    // WorkManager, DataStore & Paging 3
    implementation(libs.androidx.work.runtime.ktx)
    implementation(libs.androidx.datastore.preferences)
    implementation(libs.androidx.paging.runtime.ktx)
    implementation(libs.androidx.paging.compose)

    // Room Offline Storage & Paging
    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    implementation(libs.androidx.room.paging)
    ksp(libs.androidx.room.compiler)

    // Unit Testing
    testImplementation(libs.androidx.compose.ui.test.junit4)
    testImplementation(libs.androidx.core)
    testImplementation(libs.androidx.junit)
    testImplementation(libs.junit)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.robolectric)
    testImplementation(libs.androidx.room.testing)
    testImplementation(libs.androidx.work.testing)
    testImplementation(libs.androidx.paging.testing)
    testImplementation(libs.mockwebserver)
    testImplementation(libs.hilt.android.testing)
    kspTest(libs.hilt.compiler)

    // Instrumentation Testing
    androidTestImplementation(
        platform(libs.androidx.compose.bom)
    )
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.runner)

    // Debug Tools
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)
}
