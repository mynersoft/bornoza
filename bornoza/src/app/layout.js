
import React from "react";
import Script from "next/script";

import { Hind_Siliguri, Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

import { AppProviders } from "@/components/providers/AppProviders";
import { PersistentAppShell } from "@/components/layout/PersistentAppShell";
import { AdSenseProvider } from "@/components/ads/AdSenseProvider";
import GoogleAnalytics from "@/components/GoogleAnalytics";

import {
  DEFAULT_OG_IMAGE,
  SITE_NAME,
  SITE_URL,
} from "@/constants/seo";

import {
  DEFAULT_KEYWORDS,
  PUBLIC_SEO_MAP,
} from "@/lib/seoMetadata";

// ============================================
// GOOGLE ANALYTICS
// ============================================

const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

// ============================================
// FONTS
// ============================================

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-hind-siliguri",
  display: "swap",
});

// ============================================
// SEO METADATA
// ============================================

const homeMeta = PUBLIC_SEO_MAP["/"];

export const viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0E6B3B" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1120" },
  ],
};

export const metadata = {
  metadataBase: new URL(SITE_URL),

  title: {
    default: homeMeta.title,
    template: "%s",
  },

  description: homeMeta.description,
  keywords: DEFAULT_KEYWORDS,
  applicationName: SITE_NAME,
  authors: [{ name: SITE_NAME }],
  manifest: "/site.webmanifest",

  verification: {
    google: "jkcvWTPKRi17hjLnVZKgbpajXnEkfGPFFT127o6bsfU",
  },

  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },

  alternates: {
    canonical: SITE_URL,
    languages: {
      en: `${SITE_URL}/`,
      "en-BD": `${SITE_URL}/`,
      "bn-BD": `${SITE_URL}/english-learning-bangladesh`,
      "x-default": `${SITE_URL}/`,
    },
  },

  robots: {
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
    url: `${SITE_URL}/`,
    locale: "en_BD",
    alternateLocale: ["bn_BD", "en_US", "en_GB"],

    title: homeMeta.title,

    description:
      "Speak, read, and master English with Bornoza: AI grammar coaching with Bangla explanations, SM-2 vocabulary flashcards, sentence patterns, courses, and live peer practice calls.",

    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: "Bornoza English Learning Platform — AI Speaking, Vocabulary, Reading & Live Student Calls",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: homeMeta.title,

    description:
      "AI Speaking Partner with Bangla explanations, SM-2 vocabulary builder, spoken sentence patterns, interactive reading & live English practice calls.",

    images: [DEFAULT_OG_IMAGE],
  },
};

// ============================================
// STRUCTURED DATA / JSON-LD
// ============================================

const ROOT_GRAPH_JSON_LD = {
  "@context": "https://schema.org",

  "@graph": [
    {
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,

      name: "Bornoza",

      alternateName: [
        "Bornoza English",
        "Bornoza AI English Learning Platform",
      ],

      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icon-512.png`,

      description:
        "Bornoza is an AI-powered English learning platform tailored for Bangladesh and global learners, combining Bangla grammar coaching, spaced-repetition vocabulary, spoken sentence patterns, reading comprehension, structured courses, and live student calls.",

      areaServed: [
        { "@type": "Country", name: "Bangladesh" },
        "Worldwide",
      ],

      knowsLanguage: ["English", "Bengali"],
    },

    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,

      url: `${SITE_URL}/`,
      name: "Bornoza — English Learning Platform",

      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },

      inLanguage: ["en", "bn"],
    },

    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,

      name: "Bornoza English Learning App & Web Platform",
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web, Android",

      inLanguage: ["en", "bn"],

      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "BDT",
      },

      featureList: [
        "AI Speaking Partner with Bangla Grammar Explanations",
        "SM-2 Spaced Repetition Vocabulary Builder & Quizzes",
        "Daily Spoken English Sentence Patterns",
        "Interactive Reading Comprehension with Bangla Translations",
        "Bornoza Talk — Live 10–20 Student Rooms, Chat & WebRTC Video/Audio Practice Calls",
        "60-Day Guided English Mastery & Structured Courses",
      ],

      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
    },

    {
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,

      mainEntity: [
        {
          "@type": "Question",

          name: "How does Bornoza help learners in Bangladesh speak fluent English?",

          acceptedAnswer: {
            "@type": "Answer",

            text: "Bornoza teaches practical spoken English sentence patterns, daily SM-2 vocabulary with Bangla meanings, and provides a real-time AI Speaking Partner that explains grammar mistakes clearly in Bangla alongside live student practice calls.",
          },
        },

        {
          "@type": "Question",

          name: "Is Bornoza useful for learners outside Bangladesh too?",

          acceptedAnswer: {
            "@type": "Answer",

            text: "Yes. International learners worldwide use Bornoza for CEFR A1-C1 reading passages, AI conversation coaching for job interviews, travel, and IELTS speaking, spaced-repetition vocabulary mastery, and live peer English calls.",
          },
        },

        {
          "@type": "Question",

          name: "Can I use Bornoza on both Website and Android app with the same account?",

          acceptedAnswer: {
            "@type": "Answer",

            text: "Yes. Your learning streak, vocabulary SRS progress, completed sentence patterns, reading scores, courses, chat rooms, and video call sessions sync seamlessly across the Bornoza website and Android app.",
          },
        },

        {
          "@type": "Question",

          name: "Is Bornoza free to start?",

          acceptedAnswer: {
            "@type": "Answer",

            text: "Yes. You can create a free account with Google or Email to start daily vocabulary, spoken patterns, AI speaking practice, reading passages, chat rooms, and peer practice calls.",
          },
        },
      ],
    },
  ],
};

// ============================================
// ROOT LAYOUT
// ============================================

export default function RootLayout({ children }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${inter.variable} ${hindSiliguri.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">

        {/* Structured Data */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(ROOT_GRAPH_JSON_LD),
          }}
        />

        {/* Application Providers */}
        <AppProviders>
          <AdSenseProvider />
          <PersistentAppShell>{children}</PersistentAppShell>
        </AppProviders>

        {/* Google Analytics 4 */}
        {GA_MEASUREMENT_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />

            <Script
              id="google-analytics"
              strategy="afterInteractive"
            >
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag() {
                  window.dataLayer.push(arguments);
                }

                window.gtag = gtag;

                gtag('js', new Date());

                gtag('config', '${GA_MEASUREMENT_ID}', {
                  send_page_view: false
                });
              `}
            </Script>

            {/* Next.js Client-side Route Tracking */}
            <GoogleAnalytics />
          </>
        )}

      </body>
    </html>
  );
}
