# Bornoza — 60-Day Guided English Mastery

**Bornoza** is a cross-platform English learning platform with an **Android app** (Kotlin + Jetpack Compose) and a **Next.js website & API backend** (`bornoza/`, default deployment at `https://bornoza.vercel.app`).

---

## Table of Contents

1. [Core Features](#core-features)
2. [Tech Stack](#tech-stack)
3. [Project Structure](#project-structure)
4. [System Requirements](#system-requirements)
5. [Part 1: Android App Setup (Android Studio)](#part-1-android-app-setup-android-studio)
6. [Recommended Android Emulator & Device Versions](#recommended-android-emulator--device-versions)
7. [Running on a Physical Phone & Building APK / AAB](#running-on-a-physical-phone--building-apk--aab)
8. [Part 2: Website & API Backend (`bornoza/`)](#part-2-website--api-backend-bornoza)
9. [Deploying the Website to Vercel](#deploying-the-website-to-vercel)
10. [API & Routes Overview](#api--routes-overview)
11. [Troubleshooting](#troubleshooting)

---

## Core Features

- **Vocabulary** — Guided English vocabulary with Bangla meanings, example sentences, live search, Word of the Day notifications, and offline caching on Android.
- **Sentence Patterns** — Structured speaking and writing patterns for daily practice.
- **Reading Practice** — Guided English reading passages with progress tracking.
- **Listening Practice** — Curated YouTube video lessons with Bangla notes, optional transcripts, level/topic filtering, and watched-progress tracking.
- **Bornoza Talk** — Study rooms (10–20 students) with built-in chat plus 1-on-1 and random WebRTC audio/video calls that match online learners who are not currently in another call.
- **Courses & 60-Day Track** — Structured lessons from beginner to advanced with daily session reminders.
- **Community, Progress & Profile** — Student community feed, XP/streak tracking, sessions, and account settings.
- **Admin Console** — Manage courses, lessons, vocabulary, patterns, reading, and YouTube listening videos from both the web (`/admin`) and Android admin panel.
- **Authentication** — Firebase Auth with Email/Password (including email verification & password recovery) and Google Sign-In.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Android App** | Kotlin `2.4.21`, Jetpack Compose (BOM `2024.09.00`), Material 3, Navigation Compose `2.8.9`, Hilt `2.59.2`, Room `2.7.0`, Paging 3, WorkManager, DataStore |
| **Android Networking & Media** | Retrofit `2.12.0`, OkHttp `4.10.0`, Kotlinx Serialization `1.8.1`, Coil `2.7.0`, Stream WebRTC `1.3.10` |
| **Android Auth & Services** | Firebase BOM `35.1.0` (Auth, Firestore, Messaging), Credential Manager `1.5.0` + Google ID, Google Mobile Ads `23.6.0` |
| **Android Build** | Android Gradle Plugin `9.1.1`, Gradle `9.3.1`, KSP `2.3.6`, `compileSdk 36.1`, `targetSdk 36`, `minSdk 24` |
| **Website & API** | Next.js `16.5` (App Router, JavaScript), React `19.1`, Tailwind CSS `4.1`, TanStack Query, Zustand, Zod, Tiptap, Lucide Icons |
| **Database & Backend** | MongoDB + Mongoose `8.9`, Firebase Admin SDK `12.7`, Cloudinary / Vercel Blob (optional uploads), Google Cloud TTS (optional) |
| **Hosting & CI** | Vercel (website & API, root directory `bornoza`), GitHub Actions (`.github/workflows/`), Codemagic (`codemagic.yaml`) |

---

## Project Structure

```text
Bornoza/
├── app/                         # Android application (applicationId: com.bornoza_dev.bornoza)
│   ├── build.gradle.kts         # Android SDK, signing, BuildConfig, and dependencies
│   ├── google-services.json     # Firebase Android config (gitignored — you provide this)
│   └── src/main/                # Kotlin sources, Compose UI, resources, AndroidManifest.xml
├── bornoza/                     # Active Next.js website & API backend (deploy this folder)
│   ├── package.json             # Web scripts and dependencies
│   ├── next.config.mjs          # Redirects (/calls, /chat -> /bornoza-talk), image hosts, headers
│   ├── vercel.json              # Vercel build config
│   ├── scripts/                 # Utility scripts (seed-vocabulary.mjs)
│   ├── tests/                   # Node test runner tests (*.test.mjs)
│   └── src/                     # App Router pages, components, API routes, Mongoose models
├── backend/                     # Legacy backend kept for reference (excluded from Android APK)
├── gradle/                      # Gradle Wrapper (9.3.1) and libs.versions.toml
├── .github/workflows/           # Release APK & keystore workflows
├── codemagic.yaml               # Codemagic CI configuration
├── firebase.json                # Firebase configuration
├── firestore.rules              # Firestore security rules
├── firestore.test.js            # Firestore rules tests
├── debug.keystore.base64        # Encoded debug keystore (decode to debug.keystore locally)
├── .env.example                 # Android environment variable template
├── build.gradle.kts             # Root Gradle build file
├── settings.gradle.kts          # Root project name ("Bornoza") and module includes
└── gradle.properties            # Gradle JVM heap (-Xmx4g), caching, parallel build settings
```

> **Note:** `app/build.gradle.kts` keeps `namespace = "com.example"` for internal Kotlin packages while publishing under `applicationId = "com.bornoza_dev.bornoza"`.

---

## System Requirements

| Requirement | Minimum / Recommended |
| :--- | :--- |
| **Android Studio** | Latest stable version supporting **AGP 9.1.1** (Android Studio **Panda / 2025.3** or newer). Download from [developer.android.com/studio](https://developer.android.com/studio). |
| **JDK (for Gradle)** | **JDK 17 or JDK 21** (Android Studio's bundled JetBrains Runtime works automatically; Java bytecode target is Java 11). |
| **Android SDK** | **Android 16.0 (API 36)** including minor revision **36.1**, Android SDK Build-Tools `36.x`, Android SDK Platform-Tools, and Android Emulator. |
| **RAM** | **8 GB** minimum (16 GB strongly recommended — `gradle.properties` sets `-Xmx4g` for Gradle alongside Android Studio and the emulator). |
| **Disk Space** | At least **15–20 GB** free for SDKs, Gradle caches, and an emulator image. |
| **Node.js (Website)** | **Node.js `26.x`** (as declared in `bornoza/package.json`) + `npm`. |
| **External Services** | A **Firebase** project (Auth, Firestore, Cloud Messaging) and a **MongoDB** database (e.g., MongoDB Atlas). |
| **Git** | For cloning and version control. |

---

## Part 1: Android App Setup (Android Studio)

### Step 1: Clone or Download the Repository

```bash
git clone <your-repo-url>
cd bornoza
```

*(If you exported a ZIP, extract it first to a short folder path without spaces, e.g., `C:\projects\Bornoza` or `~/projects/Bornoza`.)*

### Step 2: Open the Project in Android Studio

1. Launch **Android Studio**.
2. Click **Open** and select the **root folder** (`Bornoza` — the folder containing `settings.gradle.kts` and `gradlew`).
   - Do **not** open only `app/` or `bornoza/`.
3. If prompted to **Trust Project**, click **Trust Project**.
4. Wait for Android Studio to recognize the Gradle wrapper (`9.3.1`).

### Step 3: Install the Required Android SDK (API 36.1)

Because `app/build.gradle.kts` compiles against `compileSdk 36` with `minorApiLevel = 1`, make sure SDK **36.1** is installed:

1. Open **Settings / Preferences → Languages & Frameworks → Android SDK**.
2. On the **SDK Platforms** tab, check **Show Package Details** in the bottom-right corner.
3. Expand **Android 16.0 ("Baklava")** and select:
   - **Android SDK Platform 36.1** (and **36** if listed separately)
   - A **Google Play** system image matching your computer's CPU (see the [Emulator section](#recommended-android-emulator--device-versions) below)
4. Switch to the **SDK Tools** tab and ensure these are checked:
   - **Android SDK Build-Tools** (latest `36.x`)
   - **Android SDK Platform-Tools**
   - **Android Emulator**
   - **Android Emulator hypervisor driver** (Windows) / **KVM** (Linux)
5. Click **Apply** and **OK** to download and install.

### Step 4: Verify the Gradle JDK

1. Go to **Settings / Preferences → Build, Execution, Deployment → Build Tools → Gradle**.
2. Set **Gradle JDK** to **jbr-21** or **jbr-17** (Android Studio's embedded JetBrains Runtime).
3. Keep **Use Gradle from** set to **'gradle-wrapper.properties' file** (this automatically uses Gradle `9.3.1`).
4. For the exact AGP-to-Studio matrix if you hit a version warning, check [Android Studio and AGP compatibility](https://developer.android.com/studio/build/releases/plugin-version-mapping).

### Step 5: Restore `debug.keystore`

The `debug` build type in `app/build.gradle.kts` signs with `debug.keystore` in the repository root. Because `*.keystore` is gitignored, decode the included `debug.keystore.base64` file if `debug.keystore` is missing:

**Linux:**
```bash
base64 -d debug.keystore.base64 > debug.keystore
```

**macOS:**
```bash
base64 -D -i debug.keystore.base64 -o debug.keystore
```

**Windows (PowerShell):**
```powershell
[IO.File]::WriteAllBytes("$PWD\debug.keystore", [Convert]::FromBase64String((Get-Content -Raw debug.keystore.base64)))
```

*(Never commit `debug.keystore` back to Git, and do not modify `debug.keystore.base64` or `signingConfigs` in `app/build.gradle.kts`.)*

### Step 6: Add Firebase Configuration (`app/google-services.json`)

1. Open the [Firebase Console](https://console.firebase.google.com/) and open/create the **same** Firebase project used by the `bornoza/` website.
2. Add an **Android app** with package name:
   ```text
   com.bornoza_dev.bornoza
   ```
3. Get your debug signing certificate **SHA-1** and **SHA-256** (required for Google Sign-In) and register both in **Project Settings → Your apps → Android app**:
   ```bash
   keytool -list -v -keystore debug.keystore -alias androiddebugkey -storepass android -keypass android
   ```
4. Download `google-services.json` and place it at:
   ```text
   app/google-services.json
   ```
   *(Already listed in `.gitignore`.)*
5. In Firebase Console → **Authentication → Sign-in method**, enable **Email/Password** and **Google**.
6. Ensure **Cloud Firestore** and **Firebase Cloud Messaging** are enabled in the project.

> If `app/google-services.json` is missing, the project still compiles with a warning (`googleServices.missing.passthrough=true`), and the app displays a setup-required screen until the file is added.

### Step 7: Configure Android Environment Variables (`.env`)

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env
```

*(On Windows PowerShell: `Copy-Item .env.example .env`.)*

Available keys in root `.env`:

```dotenv
# Optional — defaults to https://bornoza.vercel.app if left blank
BACKEND_BASE_URL=https://bornoza.vercel.app

# Optional — leave blank during development to use Google's official test AdMob IDs
ADMOB_APP_ID=
ADMOB_APP_OPEN_AD_UNIT_ID=
ADMOB_FIXED_BANNER_AD_UNIT_ID=
ADMOB_HOME_BANNER_AD_UNIT_ID=
ADMOB_INLINE_BANNER_AD_UNIT_ID=
ADMOB_INTERSTITIAL_AD_UNIT_ID=
ADMOB_NATIVE_AD_UNIT_ID=
ADMOB_REWARDED_AD_UNIT_ID=
ADMOB_REWARDED_INTERSTITIAL_AD_UNIT_ID=
```

- When building inside a cloud environment, store these in its **Secrets panel** instead of committing `.env`.
- **Do not** place API keys or secrets in `local.properties` (Android Studio uses `local.properties` only for your local `sdk.dir` path).
- **Do not** put server-only secrets (`MONGODB_URI`, `FIREBASE_PRIVATE_KEY`, etc.) inside Android build configs — those belong only in `bornoza/` (see Part 2).

### Step 8: Sync Gradle & Run

1. Click **File → Sync Project with Gradle Files** (the elephant icon).
2. Wait for the sync to finish without errors.
3. Select the **`app`** run configuration and your emulator/device in the top toolbar.
4. Click **Run** (`▶`) — or press `Shift + F10` (Windows/Linux) / `Control + R` (macOS).

---

## Recommended Android Emulator & Device Versions

The app targets **Android 16 (`targetSdk = 36`)** and supports back to **Android 7.0 (`minSdk = 24`)**.

| Purpose | Device Profile | Android Version / API | System Image | CPU ABI |
| :--- | :--- | :--- | :--- | :--- |
| **Primary (Recommended)** | **Pixel 8** *(or Pixel 8a / Pixel 9)* | **Android 16 (API 36)** | **Google Play** | `arm64-v8a` (Apple Silicon Mac) / `x86_64` (Windows, Linux, Intel Mac) |
| **Balanced Alternative** | **Pixel 7** or **Pixel 8** | **Android 15 (API 35)** | **Google Play** | Same as above |
| **Lighter PC (8–16 GB RAM)** | **Medium Phone** or **Pixel 6a** | **Android 14 (API 34)** | **Google Play** | Same as above |
| **Tablet / Large Screen** | **Pixel Tablet** or **Medium Tablet** | **Android 15 or 16 (API 35–36)** | **Google Play** | Same as above |
| **Minimum Compatibility** | **Medium Phone** | **Android 7.0 (API 24)** | **Google Play** / Google APIs | Same as above *(optional)* |

### How to Create the Emulator in Android Studio

1. Open **Tools → Device Manager** and click **+ (Create Virtual Device)**.
2. Choose **Phone → Pixel 8** (look for the **Play Store** icon in the *Play Store* column) and click **Next**.
3. Pick **API 36 (Android 16)** — or **API 35 / API 34** for a lighter image — and make sure the **Target** column says **Google Play** (not bare AOSP / Android Open Source).
   - Click the download icon beside the release if it is not installed yet, then click **Next**.
4. Name the device (e.g., `Pixel_8_API_36`) and click **Additional Settings** (or **Show Advanced Settings**) to verify:
   - **RAM:** `3072 MB`–`4096 MB` (minimum `2048 MB`)
   - **Internal Storage:** `6 GB` or higher
   - **Graphics:** `Automatic` or `Hardware - GLES 2.0`
   - **Camera (Front / Back):** `Webcam0` (to use your computer's camera) or `VirtualScene` for testing **Bornoza Talk** video calls
5. Click **Finish**, then launch the emulator from Device Manager.

### Important Emulator Tips

- **Always use a Google Play system image:** Google Sign-In (`CredentialManager` + `googleid`) and Firebase Cloud Messaging require Google Play services. A bare AOSP image will fail Google Sign-In.
- **Sign into the Play Store on the emulator** once (optional, helps when testing Google Sign-In).
- **Microphone for calls & speech:** Open the emulator's **Extended Controls (`...`) → Microphone** and enable **Virtual microphone uses host audio input**.
- **Connecting to a local backend:** On an Android emulator, your computer's `localhost` is reachable at `10.0.2.2`. However, because `AndroidManifest.xml` does not enable cleartext HTTP, Android 9+ blocks plain `http://10.0.2.2:3000` by default. For local backend testing on Android, either:
  - Test against your live/preview HTTPS Vercel URL (`BACKEND_BASE_URL=https://bornoza.vercel.app`), **or**
  - Expose `localhost:3000` over HTTPS using a tunnel tool (such as Cloudflare Tunnel or ngrok) and set that `https://...` URL in root `.env`.
- **Android 13+ (API 33+) permissions:** Allow **Notifications** when prompted to test Daily Session Reminders, Word of the Day, and Bornoza Talk invites; allow **Camera** and **Microphone** when starting a call.
- **2-person video calls:** For real-world testing of WebRTC video calls, front/back camera switching, and audio routing, test on a **physical Android phone**.

---

## Running on a Physical Phone & Building APK / AAB

### Install Directly on an Android Phone (USB)

1. On your phone, go to **Settings → About phone** and tap **Build number** 7 times to enable **Developer options**.
2. Go to **Settings → System → Developer options** and enable **USB debugging**.
3. Connect the phone via USB, accept the **Allow USB debugging** prompt on the phone, select your phone in Android Studio, and click **Run (`▶`)**.

*(Wireless Debugging also works on Android 11+ via **Device Manager → Pair Devices Using Wi-Fi**.)*

### Build via Command Line

**Debug APK** (signed with `debug.keystore`):
```bash
./gradlew :app:assembleDebug
```
Output: `app/build/outputs/apk/debug/app-debug.apk`

Install onto a connected phone with ADB:
```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

**Release APK / AAB (Play Store):**

Set your release signing environment variables (never hardcode or commit your release keystore):
```bash
export KEYSTORE_PATH="/path/to/release.jks"
export STORE_PASSWORD="your-store-password"
export KEY_ALIAS="your-key-alias"
export KEY_PASSWORD="your-key-password"
export VERSION_CODE=2
export VERSION_NAME="1.0.1"
```

Then build:
```bash
# Android App Bundle (for Google Play)
./gradlew :app:bundleRelease

# Release APK (for direct install)
./gradlew :app:assembleRelease
```
Outputs:
- `app/build/outputs/bundle/release/app-release.aab`
- `app/build/outputs/apk/release/app-release.apk`

*(If release signing variables are not set, `release` builds unsigned. You can also use **Build → Generate Signed App Bundle / APK** in Android Studio, or the workflows in `.github/workflows/`.)*

### Run Android Unit Tests

```bash
# Example targeted test
./gradlew :app:testDebugUnitTest --tests "com.example.feature.listening.YouTubeUrlParserTest"

# All local JVM / Robolectric tests
./gradlew :app:testDebugUnitTest
```

### Android Permissions Summary

Declared in `app/src/main/AndroidManifest.xml`:
- `INTERNET`, `ACCESS_NETWORK_STATE` — API requests, Firebase, YouTube lessons, and calls.
- `CAMERA` *(runtime, optional hardware)* — Bornoza Talk video calls.
- `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` *(runtime)* — Bornoza Talk calls and speech recognition.
- `POST_NOTIFICATIONS` *(runtime on Android 13+)* — Daily reminders, Word of the Day, chat, and call invites.
- `RECEIVE_BOOT_COMPLETED` — Reschedules local reminders after device reboot.

---

## Part 2: Website & API Backend (`bornoza/`)

The active website and API live inside the `bornoza/` directory (Next.js App Router).

### Step 1: Install Dependencies

```bash
cd bornoza
npm install
```

*(Make sure you are using Node.js `26.x`, matching `bornoza/package.json`.)*

### Step 2: Configure Environment Variables (`bornoza/.env.local`)

Create `bornoza/.env.local` for local development (gitignored) and add placeholder-replaced values:

```dotenv
# --- Required: Database ---
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>/bornoza?retryWrites=true&w=majority

# --- Required: Site URL ---
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Leave blank for same-origin API routes (/api/...); set only if calling a separate backend host
NEXT_PUBLIC_BACKEND_BASE_URL=

# --- Required: Firebase Web Client SDK (from Firebase Console -> Web App) ---
NEXT_PUBLIC_FIREBASE_API_KEY=your-firebase-api-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=your-project-id
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
NEXT_PUBLIC_FIREBASE_APP_ID=your-web-app-id
# Optional — only needed if using a named Firestore database instead of "(default)"
NEXT_PUBLIC_FIRESTORE_DATABASE_ID=

# --- Required: Firebase Admin SDK (must match the SAME project as Android & Web) ---
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-xxxxx@your-project-id.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nYOUR_KEY_HERE\n-----END PRIVATE KEY-----\n"

# --- Required for Admin Console Access ---
ADMIN_EMAILS=admin@example.com
ADMIN_KEY=your-strong-random-admin-key

# --- Optional: AI Provider (for AI practice / OCR / feedback features) ---
# Supported: gemini (default), openai, anthropic, groq, xai, openrouter
AI_PROVIDER=gemini
AI_MODEL=gemini-2.5-flash
GEMINI_API_KEY=
# Or set the key for your chosen provider:
# OPENAI_API_KEY= / ANTHROPIC_API_KEY= / GROQ_API_KEY= / XAI_API_KEY= / OPENROUTER_API_KEY= / AI_API_KEY=

# --- Optional: Media Uploads (Cloudinary or Vercel Blob) ---
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
BLOB_READ_WRITE_TOKEN=

# --- Optional: Google Cloud Text-to-Speech ---
GOOGLE_CLOUD_PROJECT_ID=
GOOGLE_CLOUD_TTS_CREDENTIALS_JSON=
# Or use: GOOGLE_CLOUD_TTS_CLIENT_EMAIL= and GOOGLE_CLOUD_TTS_PRIVATE_KEY=

# --- Optional: Analytics & AdSense ---
NEXT_PUBLIC_GA_MEASUREMENT_ID=
NEXT_PUBLIC_ADSENSE_CLIENT_ID=
NEXT_PUBLIC_ADSENSE_BANNER_SLOT=
```

> **Tip for `FIREBASE_PRIVATE_KEY`:** Keep it wrapped in double quotes with literal `\n` line breaks so Node.js/Vercel parses the multiline PEM key properly.

### Step 3: Run Locally

From inside `bornoza/`:

```bash
# Development server (http://localhost:3000)
npm run dev

# Production build & start
npm run build
npm run start

# Run automated backend/unit tests (node --test tests/*.test.mjs)
npm test

# Seed initial vocabulary data into MongoDB (requires MONGODB_URI)
npm run seed:vocab
```

Verify the API is up by opening `http://localhost:3000/api/v1/health`.

---

## Deploying the Website to Vercel

1. Push your repository to GitHub and import it into [Vercel](https://vercel.com/).
2. In **Project Settings → General → Root Directory**, set:
   ```text
   bornoza
   ```
   *(Critical — do not leave it as the repository root, or Vercel will not build the Next.js app.)*
3. Vercel reads `bornoza/vercel.json` (`framework: "nextjs"`, `buildCommand: "npm run build"`).
4. Add all required environment variables from [Step 2](#step-2-configure-environment-variables-bornozaenvlocal) under **Project Settings → Environment Variables**, setting `NEXT_PUBLIC_SITE_URL` to your deployed domain (e.g., `https://bornoza.vercel.app`).
5. Deploy the project.
6. In **Firebase Console → Authentication → Settings → Authorized domains**, add your Vercel domain (and custom domain if you use one) so Google Sign-In works on the website.
7. Set `BACKEND_BASE_URL` in root `.env` (or your Android build Secrets panel) to your Vercel URL if it differs from `https://bornoza.vercel.app`.

---

## API & Routes Overview

### Website Routes (`bornoza/src/app/`)

- **Learning & Dashboard:** `/`, `/vocabulary`, `/patterns`, `/reading`, `/listening`, `/bornoza-talk`, `/random-video-call`, `/courses`, `/community`, `/progress`, `/profile`, `/sessions`, `/security`, `/u/[...]`
- **Authentication:** `/login`, `/register`, `/forgot-password`
- **Admin Console:** `/admin` *(includes adding, editing, publishing, and deleting YouTube listening lessons)*
- **SEO & Public Pages:** `/vocabulary-builder`, `/sentence-patterns`, `/reading-practice`, `/ai-speaking-practice`, `/english-learning-bangladesh`, `/pricing`, `/download`, `/bornoza.apk`, `/about`, `/contact`, `/privacy-policy`, `/terms`
- **Permanent Redirects:** `/calls` → `/bornoza-talk` and `/chat` → `/bornoza-talk` (configured in `bornoza/next.config.mjs`)
- **Metadata Routes:** `/robots.txt`, `/sitemap.xml`, `/ads.txt`

### Backend API (`bornoza/src/app/api/`)

- **Versioned v1 endpoints:** `/api/v1/health`, `/api/v1/auth`, `/api/v1/listening`, `/api/v1/listening/[id]/complete`, `/api/v1/admin/listening`, `/api/v1/admin/listening/[id]`, `/api/v1/patterns`, `/api/v1/reading`, `/api/v1/community`, `/api/v1/notifications`, `/api/v1/student`, `/api/v1/admin`, `/api/v1/public`, `/api/v1/site-settings`
- **Feature endpoints:** `/api/vocabulary`, `/api/vocab`, `/api/lessons`, `/api/courses`, `/api/calls`, `/api/chat`, `/api/payments`, `/api/tts`, `/api/upload`, `/api/admin`

Listening Practice routes follow a direct Next.js + Mongoose pattern using the cached connection helper `bornoza/src/lib/connectDB.js`, auth/admin guards in `bornoza/src/lib/routeAuth.js`, and `NextResponse.json` responses.

---

## Troubleshooting

| Issue | Likely Cause & Fix |
| :--- | :--- |
| **`Keystore file '.../debug.keystore' not found`** | Decode `debug.keystore.base64` into `debug.keystore` at the repository root (see [Step 5](#step-5-restore-debugkeystore)). |
| **`Failed to find target with hash string 'android-36.1'`** | Open **SDK Manager → SDK Platforms**, enable **Show Package Details**, and install **Android SDK Platform 36.1** (see [Step 3](#step-3-install-the-required-android-sdk-api-361)). |
| **`This version of the Android Support plugin cannot open this project` / AGP 9.1.1 error** | Update **Android Studio** to the latest stable version supporting AGP `9.1.1` (Panda / 2025.3+) and set **Gradle JDK** to JDK 17 or 21. |
| **Google Sign-In fails on emulator** | Recreate the emulator using a **Google Play** system image (not bare AOSP), and confirm your `debug.keystore` **SHA-1** and **SHA-256** are registered in Firebase Console. |
| **App opens on a Firebase setup-required screen** | `app/google-services.json` is missing or empty. Download it from Firebase Console for `com.bornoza_dev.bornoza` and sync/rebuild. |
| **`FIREBASE_PROJECT_MISMATCH` or `401 Unauthorized` from API** | Your Android `app/google-services.json`, web `NEXT_PUBLIC_FIREBASE_*`, and server `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` must all belong to the **same** Firebase project. |
| **Emulator cannot reach `http://10.0.2.2:3000`** | Android 9+ blocks plain HTTP cleartext traffic by default. Use an HTTPS URL (your Vercel deployment or an HTTPS tunnel pointing to `localhost:3000`). |
| **Vercel returns 404 or HTML instead of API JSON** | Set **Root Directory** to `bornoza` in Vercel Project Settings, confirm `MONGODB_URI` is set, and redeploy. |
