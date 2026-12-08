export const APP_DOWNLOAD_CONFIG = {
  appName: "Bornoza",
  packageName: "com.mynersoft.bornoza",
  fileName: "bornoza.apk",
  platform: "Android",
  minAndroidVersion: "Android 8.0+",
  formatLabel: "Android APK",
  approximateFileSize: "45 MB",
  githubRepoUrl: "https://github.com/mynersoft/bornoza",
  publicApkDownloadPath: "/api/v1/public/download/bornoza.apk",
  directRootApkPath: "/bornoza.apk",
  apkDownloadUrl:
    "https://github.com/mynersoft/bornoza/releases/latest/download/bornoza.apk",
  releasesUrl: "https://github.com/mynersoft/bornoza/releases",
  canonicalUrl: "https://bornoza.vercel.app/download",
  iconUrl: "/icon-192.png",
  largeIconUrl: "/icon-512.png",
} as const;
