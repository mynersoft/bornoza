import { APP_DOWNLOAD_CONFIG } from "@/config/appDownload";
import { DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "@/constants/seo";

export const DEFAULT_KEYWORDS =
  "Bornoza, English learning platform Bangladesh, spoken English Bangladesh, Bangla to English app, AI English tutor, IELTS speaking practice, English vocabulary Bangla, sentence patterns, live English practice call";

export const PUBLIC_SEO_MAP = {
  "/": {
    title: "Bornoza — AI English Learning Platform for Bangladesh & Worldwide",
    description:
      "Master spoken English with Bornoza. AI speaking partner with Bangla explanations, SM-2 vocabulary builder, sentence patterns, reading practice & live student calls.",
    keywords: DEFAULT_KEYWORDS,
    canonicalPath: "/",
    lang: "en",
    breadcrumbName: "Home",
  },
  "/english-learning-bangladesh": {
    title: "Learn Spoken English in Bangladesh (Bangla AI Tutor) | Bornoza",
    description:
      "বাংলাদেশি শিক্ষার্থীদের জন্য এআই ইংরেজি শেখার প্ল্যাটফর্ম Bornoza। বাংলা ব্যাখ্যাসহ স্পোকেন ইংলিশ, ভোকাবুলারি, IELTS ও চাকরির ইন্টারভিউ প্রস্তুতি এবং লাইভ প্র্যাকটিস কল।",
    keywords:
      "spoken English Bangladesh, ইংরেজি শেখার অ্যাপ, Bangla to English speaking, IELTS Bangladesh, BCS English preparation, Bornoza Bangladesh, online English course BD",
    canonicalPath: "/english-learning-bangladesh",
    lang: "en-BD",
    breadcrumbName: "English Learning Bangladesh",
  },
  "/ai-speaking-practice": {
    title: "AI English Speaking Partner & Grammar Coach | Bornoza",
    description:
      "Practice real-time English conversation with Bornoza AI Speaking Partner. Instant grammar correction in Bangla & English for interviews, travel, meetings & IELTS.",
    keywords:
      "AI English speaking partner, English conversation practice AI, IELTS speaking AI tutor, spoken English grammar correction Bangla, Bornoza AI speaking",
    canonicalPath: "/ai-speaking-practice",
    lang: "en",
    breadcrumbName: "AI Speaking Practice",
  },
  "/vocabulary-builder": {
    title: "SM-2 English Vocabulary Builder with Bangla Meanings | Bornoza",
    description:
      "Memorize English words permanently with Bornoza SM-2 spaced repetition flashcards, Word of the Day, matching quizzes, pronunciation audio & Bangla meanings.",
    keywords:
      "English vocabulary Bangla meaning, spaced repetition vocabulary app, SM-2 English flashcards, Word of the Day English Bangla, Bornoza vocabulary",
    canonicalPath: "/vocabulary-builder",
    lang: "en",
    breadcrumbName: "Vocabulary Builder",
  },
  "/sentence-patterns": {
    title: "Daily Spoken English Sentence Patterns & Voice Drills | Bornoza",
    description:
      "Speak natural English fast with Bornoza spoken sentence patterns, Bangla usage notes, voice pronunciation scoring, and interactive speaking drills.",
    keywords:
      "spoken English sentence patterns, English structures with Bangla meaning, daily English speaking formulas, Bornoza sentence patterns",
    canonicalPath: "/sentence-patterns",
    lang: "en",
    breadcrumbName: "Sentence Patterns",
  },
  "/courses": {
    title: "English Courses & 60-Day Syllabi | Bornoza",
    description:
      "Browse Bornoza structured spoken English, IELTS Band 7+ vocabulary, and career interview courses with Bangla-friendly notes.",
    keywords:
      "English speaking course Bangladesh, 60 day spoken English, IELTS course Bangla, Bornoza courses",
    canonicalPath: "/courses",
    lang: "en",
    breadcrumbName: "Courses",
  },
  "/reading-practice": {
    title: "CEFR A1–C2 Interactive English Reading Practice | Bornoza",
    description:
      "Practice interactive English reading passages with sentence audio, Bangla translations, key vocabulary, and quizzes.",
    keywords: "English reading practice Bangla, CEFR reading passages, Bornoza reading",
    canonicalPath: "/reading-practice",
    lang: "en",
    breadcrumbName: "Reading Practice",
  },
  "/pricing": {
    title: "Pricing & Plans (bKash, Nagad, SSLCOMMERZ) | Bornoza",
    description:
      "Start learning English for free or unlock Bornoza Pro courses using SSLCOMMERZ (bKash, Nagad, Rocket, Cards) or international checkout.",
    keywords: "Bornoza pricing, English course bKash SSLCOMMERZ, Bornoza Pro plan",
    canonicalPath: "/pricing",
    lang: "en",
    breadcrumbName: "Pricing",
  },
  "/about": {
    title: "About Bornoza — English Fluency for Bangladesh & Global Learners",
    description:
      "Learn about Bornoza's mission to combine Bangla-guided AI coaching, spaced repetition vocabulary, and peer speaking calls.",
    canonicalPath: "/about",
    lang: "en",
    breadcrumbName: "About",
  },
  "/contact": {
    title: "Contact Bornoza Support",
    description:
      "Contact Bornoza support for course access, SSLCOMMERZ payments, Android sync, or institutional inquiries.",
    canonicalPath: "/contact",
    lang: "en",
    breadcrumbName: "Contact",
  },
  "/privacy-policy": {
    title: "Privacy Policy | Bornoza",
    description: "Read how Bornoza protects learner data across Web and Android.",
    canonicalPath: "/privacy-policy",
    lang: "en",
    breadcrumbName: "Privacy Policy",
  },
  "/download": {
    title: "Download Bornoza Android App (APK) — Learn English. Speak Confidently.",
    description:
      "Download the official Bornoza Android APK. Your personal English learning companion for daily speaking practice, vocabulary, reading, listening, and sentence patterns.",
    keywords:
      "Bornoza APK, Download Bornoza Android app, Bornoza English learning app, com.mynersoft.bornoza, English speaking app Android",
    canonicalPath: "/download",
    lang: "en",
    breadcrumbName: "Download Android App",
  },
  "/terms": {
    title: "Terms of Service | Bornoza",
    description: "Bornoza platform terms of service and course enrollment policies.",
    canonicalPath: "/terms",
    lang: "en",
    breadcrumbName: "Terms of Service",
  },
  "/login": {
    title: "Sign In to Bornoza — English Learning Platform",
    description:
      "Sign in to your Bornoza learner account to continue your 60-day English mastery streak, AI speaking, vocabulary, and live student calls.",
    canonicalPath: "/login",
    noindex: true,
    follow: true,
  },
  "/register": {
    title: "Create Free Account | Bornoza English Learning Platform",
    description:
      "Join Bornoza for free and start learning spoken English with Bangla AI explanations, spaced-repetition vocabulary, and live student calls.",
    canonicalPath: "/register",
    noindex: true,
    follow: true,
  },
  "/forgot-password": {
    title: "Reset Password | Bornoza",
    description: "Reset your Bornoza English learning account password.",
    canonicalPath: "/forgot-password",
    noindex: true,
    follow: true,
  },
};

export function buildPublicMetadata(routeKey, overrides = {}) {
  const meta = PUBLIC_SEO_MAP[routeKey] || PUBLIC_SEO_MAP["/"];
  const title = overrides.title || meta.title;
  const description = overrides.description || meta.description;
  const canonicalPath = overrides.canonicalPath || meta.canonicalPath || "/";
  const canonicalUrl =
    canonicalPath === "/download"
      ? APP_DOWNLOAD_CONFIG.canonicalUrl
      : `${SITE_URL}${canonicalPath}`;
  const keywords = overrides.keywords || meta.keywords || DEFAULT_KEYWORDS;
  const noindex = overrides.noindex ?? meta.noindex ?? false;
  const follow = overrides.follow ?? meta.follow ?? true;

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: noindex
      ? { index: false, follow }
      : {
          index: true,
          follow: true,
          googleBot: {
            index: true,
            follow: true,
            "max-image-preview": "large",
            "max-snippet": -1,
            "max-video-preview": -1,
          },
        },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      url: canonicalUrl,
      title,
      description,
      images: [
        {
          url: overrides.image || DEFAULT_OG_IMAGE,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [overrides.image || DEFAULT_OG_IMAGE],
    },
  };
}

export function buildPrivateMetadata(title, description) {
  return {
    title,
    description:
      description ||
      "Bornoza student workspace for AI English speaking, vocabulary, patterns, reading, courses, chat, and live calls.",
    robots: {
      index: false,
      follow: false,
    },
  };
}

export function buildBreadcrumbJsonLd(routeKey) {
  const meta = PUBLIC_SEO_MAP[routeKey];
  if (!meta?.breadcrumbName || meta.canonicalPath === "/") return null;
  const canonicalUrl =
    meta.canonicalPath === "/download"
      ? APP_DOWNLOAD_CONFIG.canonicalUrl
      : `${SITE_URL}${meta.canonicalPath}`;
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Bornoza Home",
        item: `${SITE_URL}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: meta.breadcrumbName,
        item: canonicalUrl,
      },
    ],
  };
}

export function buildDownloadAppJsonLd() {
  const meta = PUBLIC_SEO_MAP["/download"];
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: APP_DOWNLOAD_CONFIG.appName,
    operatingSystem: APP_DOWNLOAD_CONFIG.platform,
    applicationCategory: "EducationalApplication",
    softwareRequirements: "Android",
    fileSize: APP_DOWNLOAD_CONFIG.approximateFileSize,
    downloadUrl: APP_DOWNLOAD_CONFIG.apkDownloadUrl,
    url: APP_DOWNLOAD_CONFIG.canonicalUrl,
    description: meta.description,
    image: `${SITE_URL}${APP_DOWNLOAD_CONFIG.largeIconUrl}`,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    publisher: {
      "@type": "Organization",
      name: APP_DOWNLOAD_CONFIG.appName,
      url: APP_DOWNLOAD_CONFIG.githubRepoUrl,
    },
  };
}
