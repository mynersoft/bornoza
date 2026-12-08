import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { APP_DOWNLOAD_CONFIG } from "../../config/appDownload";

interface RouteSeoMeta {
  title: string;
  description: string;
  keywords?: string;
  canonicalPath: string;
  robots: string;
  lang?: string;
  breadcrumbName?: string;
}

const DEFAULT_KEYWORDS =
  "Bornoza, English learning platform Bangladesh, spoken English Bangladesh, Bangla to English app, AI English tutor, IELTS speaking practice, English vocabulary Bangla, sentence patterns, live English practice call";

const PUBLIC_SEO_MAP: Record<string, RouteSeoMeta> = {
  "/": {
    title: "Bornoza — AI English Learning Platform for Bangladesh & Worldwide",
    description:
      "Master spoken English with Bornoza. AI speaking partner with Bangla explanations, SM-2 vocabulary builder, sentence patterns, reading practice & live student calls.",
    keywords: DEFAULT_KEYWORDS,
    canonicalPath: "/",
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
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
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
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
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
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
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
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
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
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
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    lang: "en",
    breadcrumbName: "Courses",
  },
  "/reading-practice": {
    title: "CEFR A1–C2 Interactive English Reading Practice | Bornoza",
    description:
      "Practice interactive English reading passages with sentence audio, Bangla translations, key vocabulary, and quizzes.",
    keywords: "English reading practice Bangla, CEFR reading passages, Bornoza reading",
    canonicalPath: "/reading-practice",
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    lang: "en",
    breadcrumbName: "Reading Practice",
  },
  "/pricing": {
    title: "Pricing & Plans (bKash, Nagad, SSLCOMMERZ) | Bornoza",
    description:
      "Start learning English for free or unlock Bornoza Pro courses using SSLCOMMERZ (bKash, Nagad, Rocket, Cards) or international checkout.",
    keywords: "Bornoza pricing, English course bKash SSLCOMMERZ, Bornoza Pro plan",
    canonicalPath: "/pricing",
    robots: "index, follow",
    lang: "en",
    breadcrumbName: "Pricing",
  },
  "/about": {
    title: "About Bornoza — English Fluency for Bangladesh & Global Learners",
    description:
      "Learn about Bornoza's mission to combine Bangla-guided AI coaching, spaced repetition vocabulary, and peer speaking calls.",
    canonicalPath: "/about",
    robots: "index, follow",
    lang: "en",
    breadcrumbName: "About",
  },
  "/contact": {
    title: "Contact Bornoza Support",
    description:
      "Contact Bornoza support for course access, SSLCOMMERZ payments, Android sync, or institutional inquiries.",
    canonicalPath: "/contact",
    robots: "index, follow",
    lang: "en",
    breadcrumbName: "Contact",
  },
  "/privacy-policy": {
    title: "Privacy Policy | Bornoza",
    description: "Read how Bornoza protects learner data across Web and Android.",
    canonicalPath: "/privacy-policy",
    robots: "index, follow",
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
    robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
    lang: "en",
    breadcrumbName: "Download Android App",
  },
  "/terms": {
    title: "Terms of Service | Bornoza",
    description: "Bornoza platform terms of service and course enrollment policies.",
    canonicalPath: "/terms",
    robots: "index, follow",
    lang: "en",
    breadcrumbName: "Terms of Service",
  },
  "/login": {
    title: "Sign In to Bornoza — English Learning Platform",
    description:
      "Sign in to your Bornoza learner account to continue your 60-day English mastery streak, AI speaking, vocabulary, and live student calls.",
    canonicalPath: "/login",
    robots: "noindex, follow",
    lang: "en",
  },
  "/register": {
    title: "Create Free Account | Bornoza English Learning Platform",
    description:
      "Join Bornoza for free and start learning spoken English with Bangla AI explanations, spaced-repetition vocabulary, and live student calls.",
    canonicalPath: "/register",
    robots: "noindex, follow",
    lang: "en",
  },
  "/forgot-password": {
    title: "Reset Password | Bornoza",
    description: "Reset your Bornoza English learning account password.",
    canonicalPath: "/forgot-password",
    robots: "noindex, follow",
    lang: "en",
  },
};

const PRIVATE_TITLES: Record<string, string> = {
  "/": "Dashboard | Bornoza",
  "/vocabulary": "Vocabulary & Quizzes | Bornoza",
  "/patterns": "Spoken Sentence Patterns | Bornoza",
  "/speaking": "AI Speaking Partner | Bornoza",
  "/reading": "Reading Comprehension | Bornoza",
  "/courses": "Structured Courses | Bornoza",
  "/chat": "Student Chat Rooms | Bornoza",
  "/calls": "Live Practice Calls | Bornoza",
  "/progress": "Activity & Progress | Bornoza",
  "/profile": "Profile & Goal | Bornoza",
  "/sessions": "Devices & Sessions | Bornoza",
  "/security": "Security & Password | Bornoza",
  "/admin": "Admin Console | Bornoza",
  "/pricing": "Pricing & Plans | Bornoza",
  "/about": "About Bornoza",
  "/contact": "Contact Support | Bornoza",
  "/privacy-policy": "Privacy Policy | Bornoza",
  "/terms": "Terms of Service | Bornoza",
};

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertLink(rel: string, href: string) {
  let el = document.head.querySelector(`link[rel="${rel}"]`) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", rel);
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function getSiteOrigin(): string {
  const configured = (import.meta.env.VITE_SITE_URL as string | undefined)?.trim();
  if (configured) {
    const clean = configured.replace(/\/+$/, "");
    return /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
  }
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin.replace(/\/+$/, "");
  }
  return "https://bornoza.com";
}

export function SeoManager({ isAuthenticated }: { isAuthenticated: boolean }) {
  const { pathname } = useLocation();

  useEffect(() => {
    const origin = getSiteOrigin();
    const normalizedPath = pathname === "/" ? "/" : pathname.replace(/\/+$/, "");

    if (isAuthenticated && normalizedPath !== "/download") {
      const appTitle =
        PRIVATE_TITLES[normalizedPath] ||
        (normalizedPath.startsWith("/admin")
          ? "Admin Console | Bornoza"
          : normalizedPath.startsWith("/courses/")
            ? "Course Syllabus | Bornoza"
            : "Bornoza — English Learning Platform");
      document.title = appTitle;
      document.documentElement.lang = "en";
      upsertMeta("name", "robots", "noindex, nofollow");
      upsertMeta(
        "name",
        "description",
        "Bornoza student workspace for AI English speaking, vocabulary, patterns, reading, courses, chat, and live calls."
      );
      upsertLink("canonical", `${origin}${normalizedPath}`);
      document.getElementById("bornoza-download-app-ld")?.remove();
      return;
    }

    const meta =
      PUBLIC_SEO_MAP[normalizedPath] ||
      (normalizedPath.startsWith("/courses/")
        ? {
            ...PUBLIC_SEO_MAP["/courses"],
            canonicalPath: normalizedPath,
            breadcrumbName: "Course Details",
          }
        : {
            ...PUBLIC_SEO_MAP["/"],
            canonicalPath: "/",
          });

    const canonicalUrl =
      normalizedPath === "/download"
        ? APP_DOWNLOAD_CONFIG.canonicalUrl
        : `${origin}${meta.canonicalPath}`;
    document.title = meta.title;
    document.documentElement.lang = meta.lang || "en";

    upsertMeta("name", "title", meta.title);
    upsertMeta("name", "description", meta.description);
    upsertMeta("name", "keywords", meta.keywords || DEFAULT_KEYWORDS);
    upsertMeta("name", "robots", meta.robots);

    upsertLink("canonical", canonicalUrl);

    upsertMeta("property", "og:title", meta.title);
    upsertMeta("property", "og:description", meta.description);
    upsertMeta("property", "og:url", canonicalUrl);
    upsertMeta("property", "og:image", `${origin}/og-cover.png`);

    upsertMeta("name", "twitter:title", meta.title);
    upsertMeta("name", "twitter:description", meta.description);
    upsertMeta("name", "twitter:image", `${origin}/og-cover.png`);

    // Inject/update route-specific BreadcrumbList JSON-LD
    const scriptId = "bornoza-route-ld";
    let ldEl = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (meta.breadcrumbName && meta.canonicalPath !== "/") {
      if (!ldEl) {
        ldEl = document.createElement("script");
        ldEl.id = scriptId;
        ldEl.type = "application/ld+json";
        document.head.appendChild(ldEl);
      }
      ldEl.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Bornoza Home",
            item: `${origin}/`,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: meta.breadcrumbName,
            item: canonicalUrl,
          },
        ],
      });
    } else if (ldEl) {
      ldEl.remove();
    }

    const downloadLdId = "bornoza-download-app-ld";
    let downloadLdEl = document.getElementById(downloadLdId) as HTMLScriptElement | null;
    if (normalizedPath === "/download") {
      if (!downloadLdEl) {
        downloadLdEl = document.createElement("script");
        downloadLdEl.id = downloadLdId;
        downloadLdEl.type = "application/ld+json";
        document.head.appendChild(downloadLdEl);
      }
      downloadLdEl.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: APP_DOWNLOAD_CONFIG.appName,
        operatingSystem: APP_DOWNLOAD_CONFIG.platform,
        applicationCategory: "EducationalApplication",
        softwareRequirements: "Android",
        fileSize: APP_DOWNLOAD_CONFIG.approximateFileSize,
        downloadUrl: APP_DOWNLOAD_CONFIG.apkDownloadUrl,
        url: canonicalUrl,
        description: meta.description,
        image: `${origin}${APP_DOWNLOAD_CONFIG.largeIconUrl}`,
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
      });
    } else if (downloadLdEl) {
      downloadLdEl.remove();
    }
  }, [pathname, isAuthenticated]);

  return null;
}
