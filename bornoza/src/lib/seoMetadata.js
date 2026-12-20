import { APP_DOWNLOAD_CONFIG } from "../config/appDownload.js";
import { DEFAULT_OG_IMAGE, SITE_NAME, SITE_URL } from "../constants/seo.js";

export const DEFAULT_KEYWORDS =
  "Bornoza, Bornoza Talk, English learning platform Bangladesh, spoken English Bangladesh, Bangla to English app, IELTS speaking practice, English vocabulary Bangla, sentence patterns, listening practice, live English practice call";

export const PUBLIC_SEO_MAP = {
  "/": {
    title: "Bornoza — English Learning Platform for Bangladesh & Worldwide",
    description:
      "Master spoken English with Bornoza. SM-2 vocabulary builder with Bangla meanings, sentence patterns, reading & YouTube listening practice, courses, and live student calls.",
    keywords: DEFAULT_KEYWORDS,
    canonicalPath: "/",
    lang: "en",
    breadcrumbName: "Home",
  },
  "/english-learning-bangladesh": {
    title: "Learn Spoken English in Bangladesh (Bangla Guided) | Bornoza",
    description:
      "বাংলাদেশি শিক্ষার্থীদের জন্য ইংরেজি শেখার প্ল্যাটফর্ম Bornoza। বাংলা ব্যাখ্যাসহ স্পোকেন ইংলিশ, ভোকাবুলারি, লিসেনিং, IELTS ও চাকরির ইন্টারভিউ প্রস্তুতি এবং লাইভ প্র্যাকটিস কল।",
    keywords:
      "spoken English Bangladesh, ইংরেজি শেখার অ্যাপ, Bangla to English speaking, IELTS Bangladesh, BCS English preparation, Bornoza Bangladesh, online English course BD",
    canonicalPath: "/english-learning-bangladesh",
    lang: "en-BD",
    breadcrumbName: "English Learning Bangladesh",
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
  "/bornoza-talk": {
    title: "Bornoza Talk — Free Live English Speaking Practice & Video Calls | Bornoza",
    description:
      "Practice spoken English live on Bornoza Talk. Match with online learners or join 10–20 student rooms for voice, video & chat—free in Bangladesh & worldwide.",
    keywords:
      "Bornoza Talk, live English speaking practice, free English speaking partner, English video call practice, spoken English practice Bangladesh, IELTS speaking partner online, random English call, English speaking rooms, ইংরেজি কথা বলার অ্যাপ",
    canonicalPath: "/bornoza-talk",
    lang: "en",
    breadcrumbName: "Bornoza Talk",
  },
  "/listening": {
    title: "English Listening Practice with YouTube Videos & Bangla Notes | Bornoza",
    description:
      "Improve your English listening skills with curated A1–C2 YouTube lessons, Bangla study notes, transcripts, and watched progress tracking on web and Android.",
    keywords:
      "English listening practice, English listening practice Bangladesh, YouTube English lessons Bangla, IELTS listening practice, CEFR listening A1 C2, Bornoza listening",
    canonicalPath: "/listening",
    lang: "en",
    breadcrumbName: "Listening Practice",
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
  "/vocabulary": {
    title: "English Vocabulary List with Bangla Meanings (A1–C2) | Bornoza",
    description:
      "Browse Bornoza's complete English-to-Bangla vocabulary library organized by CEFR level A1 to C2 with pronunciation, examples, synonyms, and flashcards.",
    keywords:
      "English vocabulary list Bangla, A1 C2 English words, English to Bangla dictionary words, Bornoza vocabulary",
    canonicalPath: "/vocabulary",
    lang: "en",
    breadcrumbName: "Vocabulary",
  },
  "/patterns": {
    title: "Spoken English Sentence Patterns Library (A1–C2) | Bornoza",
    description:
      "Explore practical daily spoken English sentence patterns with Bangla explanations, pronunciation audio, and real-life example sentences.",
    keywords:
      "spoken English patterns list, daily English sentence structures Bangla, English speaking formulas, Bornoza patterns",
    canonicalPath: "/patterns",
    lang: "en",
    breadcrumbName: "Spoken Patterns",
  },
  "/reading": {
    title: "English Reading Passages Library with Bangla Translation | Bornoza",
    description:
      "Read graded CEFR A1–C2 English passages with sentence-by-sentence audio, Bangla translations, key vocabulary links, and comprehension practice.",
    keywords:
      "English reading passages Bangla, graded reading stories A1 C2, English comprehension practice, Bornoza reading",
    canonicalPath: "/reading",
    lang: "en",
    breadcrumbName: "Reading",
  },
  "/pricing": {
    title: "Pricing & Plans (bKash, Nagad, SSLCOMMERZ) | Bornoza",
    description:
      "Start learning English for free or unlock Bornoza Pro plans using SSLCOMMERZ (bKash, Nagad, Rocket, Cards) or international checkout.",
    keywords: "Bornoza pricing, English course bKash SSLCOMMERZ, Bornoza Pro plan",
    canonicalPath: "/pricing",
    lang: "en",
    breadcrumbName: "Pricing",
  },
  "/subscription": {
    title: "Subscription Plans — Paid Trial, 1 Month, 6 Months & 1 Year | Bornoza",
    description:
      "Unlock all premium spoken English sentence patterns, Bangla notes, and lessons with a 1-week paid trial, 1 month, 6 month, or 1 year plan via SSLCOMMERZ.",
    keywords:
      "Bornoza subscription, English learning subscription Bangladesh, bKash Nagad English plan, paid trial Bornoza",
    canonicalPath: "/subscription",
    lang: "en",
    breadcrumbName: "Subscription",
  },
  "/about": {
    title: "About Bornoza — English Fluency for Bangladesh & Global Learners",
    description:
      "Learn about Bornoza's mission to combine Bangla-guided lessons, spaced repetition vocabulary, listening practice, and peer speaking calls.",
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
      "Sign in to your Bornoza learner account to continue your 60-day English mastery streak, vocabulary, reading, listening, and live student calls.",
    canonicalPath: "/login",
    noindex: true,
    follow: true,
  },
  "/register": {
    title: "Create Free Account | Bornoza English Learning Platform",
    description:
      "Join Bornoza for free and start learning spoken English with Bangla-guided lessons, spaced-repetition vocabulary, listening practice, and live student calls.",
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
  const lang = overrides.lang || meta.lang || "en";
  const ogLocale = lang === "en-BD" ? "bn_BD" : "en_BD";
  const languageAlternates =
    canonicalPath === "/" || canonicalPath === "/english-learning-bangladesh"
      ? {
          en: `${SITE_URL}/`,
          "en-BD": `${SITE_URL}/`,
          "bn-BD": `${SITE_URL}/english-learning-bangladesh`,
          "x-default": `${SITE_URL}/`,
        }
      : canonicalPath === "/bornoza-talk" || canonicalPath === "/listening"
        ? {
            en: canonicalUrl,
            "en-BD": canonicalUrl,
            "x-default": canonicalUrl,
          }
        : {
            en: canonicalUrl,
            "x-default": canonicalUrl,
          };

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: canonicalUrl,
      languages: languageAlternates,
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
      locale: ogLocale,
      alternateLocale: ["bn_BD", "en_US", "en_GB"].filter((loc) => loc !== ogLocale),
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
      "Bornoza student workspace for vocabulary, patterns, reading, listening, courses, and Bornoza Talk.",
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

export function buildWebPageJsonLd(routeKey, pageType = "WebPage") {
  const meta = PUBLIC_SEO_MAP[routeKey] || PUBLIC_SEO_MAP["/"];
  const canonicalPath = meta.canonicalPath || "/";
  const canonicalUrl =
    canonicalPath === "/download"
      ? APP_DOWNLOAD_CONFIG.canonicalUrl
      : `${SITE_URL}${canonicalPath}`;

  return {
    "@context": "https://schema.org",
    "@type": pageType,
    url: canonicalUrl,
    name: meta.title,
    description: meta.description,
    inLanguage: meta.lang === "en-BD" ? ["bn", "en"] : "en",
    isPartOf: { "@id": `${SITE_URL}/#website` },
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

export function buildCourseJsonLd(course, slug) {
  if (!course) return null;
  const courseUrl = `${SITE_URL}/courses/${encodeURIComponent(slug)}`;
  const rawPrice = Number(course.price ?? course.priceBdt ?? 0);
  const isPaid = Boolean((course.isPremium ?? course.isPaid) && rawPrice > 0);
  return {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.title,
    description: course.subtitle || course.description || "Structured English learning course on Bornoza.",
    url: courseUrl,
    inLanguage: ["en", "bn"],
    educationalLevel: course.level || "Beginner to Intermediate",
    image: course.thumbnailUrl?.startsWith("http")
      ? course.thumbnailUrl
      : DEFAULT_OG_IMAGE,
    provider: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
    offers: {
      "@type": "Offer",
      category: isPaid ? "Paid" : "Free",
      price: isPaid ? String(rawPrice) : "0",
      priceCurrency: "BDT",
      availability: "https://schema.org/InStock",
      url: courseUrl,
    },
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

export function buildFaqJsonLd(faqs) {
  if (!Array.isArray(faqs) || faqs.length === 0) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };
}

export function buildBornozaTalkJsonLd() {
  const meta = PUBLIC_SEO_MAP["/bornoza-talk"];
  const url = `${SITE_URL}/bornoza-talk`;
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "@id": `${url}#app`,
    name: "Bornoza Talk",
    alternateName: "Bornoza Live English Speaking Practice",
    url,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web, Android",
    browserRequirements: "Requires JavaScript and WebRTC-compatible browser for audio/video calls",
    inLanguage: ["en", "bn"],
    description: meta.description,
    image: DEFAULT_OG_IMAGE,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "BDT",
    },
    featureList: [
      "1-on-1 live English audio and video practice calls",
      "Random match connecting only online students not in another call",
      "Group talk rooms for 10 to 20 students with built-in chat and calling",
      "Low-bandwidth audio-only mode for mobile connections",
      "Cross-platform sync between Web and Android",
    ],
    isPartOf: { "@id": `${SITE_URL}/#website` },
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

export function buildDetailBreadcrumbJsonLd(items = []) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: item.url.startsWith("http") ? item.url : `${SITE_URL}${item.url}`,
    })),
  };
}

export function buildVocabularyWordJsonLd(word) {
  if (!word?.word) return null;
  const slug = encodeURIComponent(word.slug || word.word.toLowerCase());
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTerm",
    name: word.word,
    description: `${word.meaning}${word.partOfSpeech ? ` (${word.partOfSpeech})` : ""}${word.level ? ` — CEFR ${word.level}` : ""}`,
    inDefinedTermSet: `${SITE_URL}/vocabulary-builder`,
    url: `${SITE_URL}/vocabulary/${slug}`,
    termCode: word.level || "A1",
  };
}

export function buildReadingPassageJsonLd(passage) {
  if (!passage?.title) return null;
  const slug = encodeURIComponent(passage.slug || passage.id || "");
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: passage.title,
    description: (passage.englishText || "").slice(0, 160),
    url: `${SITE_URL}/reading/${slug}`,
    inLanguage: ["en", "bn"],
    educationalLevel: passage.level || "A1",
    dateModified: passage.updatedAt || undefined,
    publisher: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  };
}

export function buildPatternJsonLd(pattern) {
  if (!pattern?.title) return null;
  const slug = encodeURIComponent(pattern.slug || pattern.id || "");
  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: pattern.title,
    description: pattern.meaning || pattern.explanation || `Spoken English pattern: ${pattern.title}`,
    url: `${SITE_URL}/patterns/${slug}`,
    inLanguage: ["en", "bn"],
    educationalLevel: pattern.level || "A1",
    learningResourceType: "Sentence Pattern",
    isAccessibleForFree: !pattern.isPremium,
    provider: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  };
}

export function buildLessonJsonLd(course, lesson, courseSlug, lessonSlug) {
  if (!course || !lesson) return null;
  const url = `${SITE_URL}/courses/${encodeURIComponent(courseSlug)}/${encodeURIComponent(lessonSlug)}`;
  return {
    "@context": "https://schema.org",
    "@type": "LearningResource",
    name: `${lesson.title} — ${course.title}`,
    description: lesson.subtitle || lesson.description || `Lesson from ${course.title} on Bornoza.`,
    url,
    inLanguage: ["en", "bn"],
    educationalLevel: course.level || "Beginner",
    learningResourceType: "Course Lesson",
    isAccessibleForFree: !lesson.isLocked && !course.isPremium && !lesson.isPremium,
    isPartOf: {
      "@type": "Course",
      name: course.title,
      url: `${SITE_URL}/courses/${encodeURIComponent(courseSlug)}`,
    },
    provider: {
      "@type": "EducationalOrganization",
      name: SITE_NAME,
      url: `${SITE_URL}/`,
    },
  };
}

