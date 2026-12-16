"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FileText,
  Globe2,
  GraduationCap,
  Headphones,
  MapPin,
  MessageSquare,
  Moon,
  Puzzle,
  Sparkles,
  Sun,
  Video,
  Volume2,
} from "lucide-react";
import { AuthFormCard } from "@/components/auth/AuthScreens";
import { AdBanner } from "@/components/ads/AdBanner";
import { useAuth } from "@/components/providers/AuthContext";
import { useTheme } from "@/components/providers/ThemeContext";
import { BORNOZA_TALK_FAQS, LISTENING_FAQS } from "@/constants/seo";
import { STARTER_COURSES } from "@/data/starterContent";
import { speakText } from "@/lib/speech";

const TOPIC_GUIDES = {
  "/english-learning-bangladesh": {
    slug: "/english-learning-bangladesh",
    badge: "BANGLADESH ENGLISH LEARNING GUIDE • বাংলাদেশ গাইড",
    title: "Learn Spoken English Online from Bangladesh with Bangla AI Coaching",
    subtitle:
      "Bornoza helps students, job seekers, BCS & university candidates, and IELTS learners across Dhaka, Chattogram, Sylhet, and every district speak natural English with confidence.",
    banglaSubtitle:
      "বাংলাদেশি শিক্ষার্থীদের জন্য সহজ বাংলা ব্যাখ্যাসহ এআই ইংরেজি স্পিকিং, ভোকাবুলারি, রিডিং এবং লাইভ স্টুডেন্ট কল।",
    highlights: [
      "Instant AI grammar corrections explained clearly in Bangla (বাংলা ব্যাখ্যা)",
      "Daily Word of the Day & SM-2 spaced-repetition English-to-Bangla vocabulary",
      "Low-bandwidth audio-only 1-on-1 practice calls alongside HD video rooms",
      "Structured paid & free courses supporting local SSLCOMMERZ (bKash, Nagad, Cards)",
    ],
    sections: [
      {
        heading: "Why Traditional Memorization Fails in Bangladesh",
        body: "Most learners study grammar rules for years yet hesitate when speaking in job interviews, university presentations, or IELTS Speaking tests. Bornoza replaces passive rule-reading with daily 15-minute spoken sentence patterns, voice drills, and real-time AI conversation coaching.",
      },
      {
        heading: "Built for Real Practice Across All 64 Districts",
        body: "Whether you practice from Dhaka, Chattogram, Rajshahi, Khulna, Sylhet, or on mobile data outside major cities, Bornoza adapts with lightweight audio-only speaking rooms, instant Bangla meaning tooltips while reading, and full progress sync between Website and Android app.",
      },
    ],
    examples: [
      {
        en: "I am looking forward to hearing from you soon.",
        bn: "আমি শীঘ্রই আপনার কাছ থেকে উত্তর পাওয়ার আশা করছি।",
        note: "Polite job interview & email closing pattern",
      },
      {
        en: "Could you please explain that point once more?",
        bn: "আপনি কি দয়া করে ওই বিষয়টি আরেকবার বুঝিয়ে বলবেন?",
        note: "Natural classroom & office meeting question",
      },
    ],
  },
  "/ai-speaking-practice": {
    slug: "/ai-speaking-practice",
    badge: "AI SPEAKING PARTNER • REAL-TIME COACH",
    title: "AI English Speaking Partner with Instant Grammar & Pronunciation Feedback",
    subtitle:
      "Speak or type freely about Daily Conversation, Job Interviews, Office Meetings, Travel, or Academic Study—and receive natural replies with gentle Bangla grammar tips.",
    banglaSubtitle:
      "ভয় ছাড়াই প্রতিদিন এআই পার্টনারের সাথে ইংরেজিতে কথা বলুন এবং সাথে সাথে গ্রামার ও উচ্চারণের সঠিক গাইডলাইন পান।",
    highlights: [
      "Beginner, Intermediate, and Advanced conversation modes",
      "Roleplay scenarios: Job Interview, Airport, Restaurant, Office Meeting",
      "Auto-voice English playback with adjustable speaking speed",
      "Inline mistake highlighting with clear Bangla & English explanations",
    ],
    sections: [
      {
        heading: "Practice Without Embarrassment, Anytime",
        body: "Many learners know what they want to say but freeze out of fear of making mistakes in front of others. Bornoza AI Speaking Partner gives you a patient, 24/7 speaking environment where every sentence gets constructive correction.",
      },
      {
        heading: "Turn AI Coaching Into Real Human Confidence",
        body: "Once you warm up with the AI partner, hop straight into Bornoza Student Chat Rooms or 1-on-1 Random Match practice calls to test your fluency with real learners from Bangladesh and worldwide.",
      },
    ],
    examples: [
      {
        en: "I have been working on my communication skills for two months.",
        bn: "আমি দুই মাস ধরে আমার যোগাযোগ দক্ষতা উন্নতির ওপর কাজ করছি।",
        note: "Present Perfect Continuous for ongoing experience",
      },
      {
        en: "In my opinion, consistent daily practice matters more than speed.",
        bn: "আমার মতে, গতির চেয়ে নিয়মিত প্রতিদিনের অনুশীলন বেশি গুরুত্বপূর্ণ।",
        note: "IELTS Speaking Part 3 opinion frame",
      },
    ],
  },
  "/vocabulary-builder": {
    slug: "/vocabulary-builder",
    badge: "SM-2 SPACED REPETITION • WORD OF THE DAY",
    title: "Memorize English Vocabulary Permanently with Bangla Meanings & Quizzes",
    subtitle:
      "Stop forgetting words after one day. Bornoza combines science-backed SM-2 spaced repetition intervals with flashcards, matching pairs, listening quizzes, and AI speaking checks.",
    banglaSubtitle:
      "SM-2 স্পেসড রিপিটেশন ফ্ল্যাশকার্ড, ম্যাচিং কুইজ এবং বাংলা অর্থসহ ইংরেজি ভোকাবুলারি মনে রাখার বৈজ্ঞানিক পদ্ধতি।",
    highlights: [
      "Personalized daily word goal (5 to 500 words/day) with zero missed-day backlog stress",
      "5 interactive quiz modes: Mixed, En→Bn, Bn→En, Fill-in-the-Blank, Listening & Matching Pairs",
      "Tap any word for instant US/UK pronunciation and example sentences",
      "AI Speaking Coach inside Vocabulary verifies that you can actually use learned words",
    ],
    sections: [
      {
        heading: "Learn Words Inside Real Sentences",
        body: "Isolated word lists fade quickly. Every Bornoza flashcard includes parts of speech, clear Bangla meaning, real-life English & Bangla example sentences, and audio pronunciation so your brain connects meaning to natural usage.",
      },
      {
        heading: "Smart Review Schedule (Day 1, 3, 7, 14, 30)",
        body: "Words you mark 'Hard' return sooner, while 'Easy' words stretch across longer SM-2 intervals until mastered—saving time while boosting long-term recall.",
      },
    ],
    examples: [
      {
        en: "Resilient — Able to recover quickly from difficulties.",
        bn: "দৃঢ়চেতা / স্থিতিস্থাপক — কঠিন পরিস্থিতি থেকে দ্রুত ঘুরে দাঁড়াতে সক্ষম।",
        note: "High-frequency academic & IELTS word",
      },
      {
        en: "Articulate — Expressing ideas clearly and effectively.",
        bn: "স্পষ্টভাষী — নিজের ধারণা পরিষ্কারভাবে প্রকাশ করতে পারা।",
        note: "Essential interview & workplace adjective",
      },
    ],
  },
  "/sentence-patterns": {
    slug: "/sentence-patterns",
    badge: "SPOKEN SENTENCE FORMULAS • VOICE DRILLS",
    title: "Daily Spoken English Sentence Patterns with Bangla Notes & Voice Drills",
    subtitle:
      "Speak full English sentences naturally by mastering high-utility sentence templates instead of translating word by word from Bengali.",
    banglaSubtitle:
      "শব্দ ধরে অনুবাদ না করে, দৈনন্দিন স্পোকেন ইংলিশের প্যাটার্ন শিখে দ্রুত ও সাবলীলভাবে ইংরেজি বলুন।",
    highlights: [
      "Curated spoken patterns organized by real-life situations",
      "Clear Bangla grammar & usage explanation for each formula",
      "Interactive speaking drill with live microphone accuracy scoring",
      "Syncs completed patterns directly to your 60-Day Mastery streak",
    ],
    sections: [
      {
        heading: "Stop Translating Word-by-Word",
        body: "Bengali and English follow different sentence orders. By practicing reusable English sentence structures aloud with voice matching, your mouth builds muscle memory for fluent everyday conversation.",
      },
      {
        heading: "Speak, Compare, and Master",
        body: "Tap 'Listen' to hear native rhythm, speak into your microphone, and get instant accuracy feedback on every example sentence before marking the pattern complete.",
      },
    ],
    examples: [
      {
        en: "I would appreciate it if you could share the schedule.",
        bn: "আপনি যদি সময়সূচিটি শেয়ার করেন তবে আমি কৃতজ্ঞ থাকব।",
        note: "Pattern: I would appreciate it if + subject + could + verb",
      },
      {
        en: "It takes me about twenty minutes to get ready.",
        bn: "আমার তৈরি হতে প্রায় বিশ মিনিট সময় লাগে।",
        note: "Pattern: It takes + person + time + to + verb",
      },
    ],
  },
  "/bornoza-talk": {
    slug: "/bornoza-talk",
    breadcrumbLabel: "Bornoza Talk",
    badge: "BORNOZA TALK • LIVE ENGLISH SPEAKING ROOMS",
    title: "Bornoza Talk — Free Live English Speaking Practice & Video Calls",
    subtitle:
      "Stop practicing English alone in your head. Join Bornoza Talk to speak live with online learners who are free right now—through 1-on-1 calls, instant random matches, or 10–20 student group rooms with built-in chat and calling.",
    banglaSubtitle:
      "বর্নজা টক (Bornoza Talk)-এ ফ্রি ও অনলাইন শিক্ষার্থীদের সাথে সরাসরি ইংরেজিতে কথা বলুন। ১-টু-১ অডিও/ভিডিও কল, র‍্যান্ডম ম্যাচ এবং ১০–২০ জনের গ্রুপ টক রুমে চ্যাট ও কল—সব একসাথে ওয়েব ও অ্যান্ড্রয়েডে।",
    highlights: [
      "1-on-1 live English audio & video practice calls directly in your browser or Android app",
      "Smart random match that connects only with online students who are not already in a call",
      "Create public or private talk rooms for 10–20 students with built-in room chat and group calls",
      "Audio-only mode and camera switching designed for smooth 3G/4G calls across Bangladesh and globally",
    ],
    sections: [
      {
        heading: "Practice with Real Online English Partners Anytime",
        body: "Fluency grows fastest when you listen and respond to real people. Bornoza Talk shows active learners who are currently online and free, so you can start a friendly 1-on-1 call or tap Start Match to pair up without calling someone who is busy or offline.",
      },
      {
        heading: "10–20 Student Talk Rooms with Chat & Calling",
        body: "Preparing for IELTS Speaking, a university presentation, or a job interview with friends? Spin up a Bornoza Talk room for 10 to 20 students, share your room code for private sessions, exchange notes or vocabulary in the room chat, and jump into a live call together.",
      },
      {
        heading: "Built for Bangladesh & International Learners",
        body: "Whether you are joining from Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, or anywhere in the world, Bornoza Talk adapts to everyday mobile networks. Toggle between video and low-bandwidth audio-only calls while syncing seamlessly with your Bornoza Android app.",
      },
    ],
    examples: [
      {
        en: "Hi! Nice to meet you on Bornoza Talk. What topic would you like to practice today?",
        bn: "হাই! বর্নজা টকে আপনার সাথে পরিচিত হয়ে ভালো লাগলো। আজ কোন বিষয়ে কথা বলার প্র্যাকটিস করতে চান?",
        note: "Friendly 1-on-1 call icebreaker",
      },
      {
        en: "Could you speak a little more slowly? I am practicing my listening and pronunciation.",
        bn: "আপনি কি একটু ধীরে বলতে পারবেন? আমি আমার লিসেনিং এবং উচ্চারণ প্র্যাকটিস করছি।",
        note: "Polite phrase for beginners on live calls",
      },
      {
        en: "Let's take turns answering an IELTS Part 2 cue card for two minutes each.",
        bn: "চলুন পালাক্রমে প্রত্যেকে দুই মিনিট করে একটি IELTS Part 2 কিউ কার্ডের উত্তর দিই।",
        note: "Great prompt for IELTS & group talk rooms",
      },
    ],
    faqs: BORNOZA_TALK_FAQS,
  },
  "/listening": {
    slug: "/listening",
    breadcrumbLabel: "Listening Practice",
    badge: "YOUTUBE ENGLISH LISTENING • লিসেনিং প্র্যাকটিস",
    title: "English Listening Practice with Curated YouTube Videos & Bangla Notes",
    subtitle:
      "Train your ears to understand natural English with focused A1–C2 YouTube lessons, Bangla study notes, full transcripts, and synced watched progress on web and Android.",
    banglaSubtitle:
      "সহজ বাংলা নোট ও ট্রান্সক্রিপ্টসহ বাছাই করা YouTube ভিডিও দিয়ে প্রতিদিন ইংরেজি লিসেনিং প্র্যাকটিস করুন।",
    highlights: [
      "Curated YouTube English videos organized by CEFR level (A1–C2) and topic",
      "Distraction-free privacy-enhanced player with optional Open on YouTube link",
      "Bangla study notes, summaries, and readable transcripts with Read Aloud support",
      "Mark videos as watched and sync progress across Web and Android",
    ],
    sections: [
      {
        heading: "Focused Listening Without Endless Scrolling",
        body: "Instead of losing time searching across playlists, every lesson inside Bornoza Listening Practice is organized by level and everyday topic—from daily conversations and pronunciation to IELTS listening and interviews.",
      },
      {
        heading: "Learn Faster with Bangla Notes & Transcripts",
        body: "Watch once for general meaning, then check the Bangla study note and English transcript to catch phrases you missed. Mark each lesson watched to track your progress over time.",
      },
    ],
    examples: [
      {
        en: "Listen for key words first instead of pausing on every unfamiliar word.",
        bn: "প্রতিটি অপরিচিত শব্দে না থেমে প্রথমে মূল শব্দগুলো বোঝার চেষ্টা করুন।",
        note: "Active listening habit",
      },
      {
        en: "Replay a short clip while reading the transcript aloud to boost pronunciation.",
        bn: "উচ্চারণ উন্নত করতে ট্রান্সক্রিপ্ট পড়ে ছোট ক্লিপটি আবার শুনুন।",
        note: "Shadowing tip",
      },
    ],
    faqs: LISTENING_FAQS,
  },
};

const CORE_MODULES = [
  {
    title: "Listening Practice",
    desc: "Curated YouTube English lessons with Bangla notes, transcripts & watched tracking.",
    to: "/listening",
    icon: Headphones,
    color: "from-rose-600 to-orange-500",
  },
  {
    title: "SM-2 Vocabulary Builder",
    desc: "Smart flashcards, Word of the Day, matching quizzes & AI speaking usage check.",
    to: "/vocabulary-builder",
    icon: BookOpen,
    color: "from-emerald-600 to-teal-600",
  },
  {
    title: "Spoken Sentence Patterns",
    desc: "Master everyday spoken English structures with Bangla notes & voice drills.",
    to: "/sentence-patterns",
    icon: Puzzle,
    color: "from-indigo-600 to-violet-600",
  },
  {
    title: "Interactive Reading",
    desc: "CEFR A1–C1 passages with tap-for-Bangla meaning, audio playback & quizzes.",
    to: "/reading-practice",
    icon: FileText,
    color: "from-teal-600 to-cyan-600",
  },
  {
    title: "Structured Courses",
    desc: "Guided lessons with PDFs, audio, and local SSLCOMMERZ support in Bangladesh.",
    to: "/courses",
    icon: GraduationCap,
    color: "from-blue-600 to-indigo-600",
  },
  {
    title: "Bornoza Talk — Live Calls",
    desc: "Practice live in 1-on-1 calls, random matches, and 10–20 student talk rooms with chat.",
    to: "/bornoza-talk",
    icon: Video,
    color: "from-purple-600 to-pink-600",
  },
];

const FAQS = [
  {
    q: "How does Bornoza help learners in Bangladesh speak fluent English?",
    a: "Bornoza pairs practical spoken English sentence patterns, SM-2 spaced-repetition vocabulary, interactive reading, and YouTube listening practice with Bornoza Talk rooms and 1-on-1 practice calls.",
  },
  {
    q: "Is Bornoza useful for students and professionals outside Bangladesh?",
    a: "Yes. Learners globally use Bornoza for CEFR A1–C2 reading and listening comprehension, US/UK pronunciation practice, IELTS & job interview preparation, and live peer English conversations.",
  },
  {
    q: "Does my progress sync between the Bornoza Website and Android App?",
    a: "Yes. Sign in with the same Google or Email account on both Web and Android to keep your streak, vocabulary SRS schedule, reading, listening progress, courses, and Bornoza Talk calls synchronized.",
  },
  {
    q: "Is Bornoza free to start, and what payment methods work in Bangladesh?",
    a: "Core modules—including daily vocabulary, spoken patterns, reading passages, listening practice, and Bornoza Talk rooms—are free to start. Optional premium courses support local Bangladesh checkout via SSLCOMMERZ (bKash, Nagad, Rocket, and cards).",
  },
];

export function PublicHeader() {
  const { isDark, toggleLightDark } = useTheme();
  const { firebaseUser, isAdmin } = useAuth();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B1120]/90">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" prefetch={false} className="flex items-center gap-2.5">
          <Image
            src="/icon-192.png"
            alt="Bornoza logo"
            width={38}
            height={38}
            priority
            className="h-9 w-9 rounded-xl shadow-xs"
          />
          <div>
            <span className="block font-display text-lg font-extrabold leading-none text-slate-900 dark:text-white">
              Bornoza
            </span>
            <span className="block text-[11px] font-semibold text-[#0E6B3B] dark:text-emerald-400">
              English Learning Platform
            </span>
          </div>
        </Link>

        <nav
          aria-label="Primary public navigation"
          className="hidden items-center gap-4 text-xs font-bold text-slate-600 dark:text-slate-300 lg:flex"
        >
          <Link href="/courses" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Courses
          </Link>
          <Link href="/vocabulary-builder" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Vocabulary
          </Link>
          <Link href="/reading-practice" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Reading
          </Link>
          <Link href="/sentence-patterns" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Patterns
          </Link>
          <Link href="/listening" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Listening
          </Link>
          <Link href="/bornoza-talk" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Bornoza Talk
          </Link>
          <Link href="/pricing" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Pricing
          </Link>
          <Link href="/about" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            About
          </Link>
          <Link href="/contact" prefetch={false} className="hover:text-[#0E6B3B] dark:hover:text-emerald-400">
            Contact
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLightDark}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
            aria-label="Toggle color theme"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
          {firebaseUser ? (
            <>
              {isAdmin && (
                <Link
                  href="/admin"
                  prefetch={false}
                  className="hidden rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#0E6B3B] transition hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 sm:inline-flex"
                >
                  Admin Console
                </Link>
              )}
              <Link
                href="/"
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0B552F]"
              >
                Learning Hub
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                prefetch={false}
                className="hidden rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 sm:inline-flex"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#0B552F]"
              >
                Start Free
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Image
              src="/icon-192.png"
              alt="Bornoza emblem"
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg"
            />
            <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Bornoza
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            English learning platform designed for Bangladesh and global learners. Learn vocabulary, patterns, reading, listening, courses, and live peer conversation on Bornoza Talk.
          </p>
        </div>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
            Courses &amp; Modules
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
            <li>
              <Link href="/courses" prefetch={false} className="hover:text-[#0E6B3B]">
                All Courses Catalog
              </Link>
            </li>
            <li>
              <Link href="/english-learning-bangladesh" prefetch={false} className="hover:text-[#0E6B3B]">
                English Learning in Bangladesh
              </Link>
            </li>
            <li>
              <Link href="/ai-speaking-practice" prefetch={false} className="hover:text-[#0E6B3B]">
                AI Speaking Partner
              </Link>
            </li>
            <li>
              <Link href="/bornoza-talk" prefetch={false} className="hover:text-[#0E6B3B]">
                Bornoza Talk (Live Calls)
              </Link>
            </li>
            <li>
              <Link href="/vocabulary-builder" prefetch={false} className="hover:text-[#0E6B3B]">
                SM-2 Vocabulary Builder
              </Link>
            </li>
            <li>
              <Link href="/reading-practice" prefetch={false} className="hover:text-[#0E6B3B]">
                CEFR Reading Practice
              </Link>
            </li>
            <li>
              <Link href="/listening" prefetch={false} className="hover:text-[#0E6B3B]">
                Listening Practice (YouTube)
              </Link>
            </li>
            <li>
              <Link href="/sentence-patterns" prefetch={false} className="hover:text-[#0E6B3B]">
                Spoken Sentence Patterns
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
            Platform &amp; Legal
          </h3>
          <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
            <li>
              <Link href="/pricing" prefetch={false} className="hover:text-[#0E6B3B]">
                Pricing &amp; Plans
              </Link>
            </li>
            <li>
              <Link href="/download" prefetch={false} className="hover:text-[#0E6B3B]">
                Android App (APK)
              </Link>
            </li>
            <li>
              <Link href="/about" prefetch={false} className="hover:text-[#0E6B3B]">
                About Bornoza
              </Link>
            </li>
            <li>
              <Link href="/contact" prefetch={false} className="hover:text-[#0E6B3B]">
                Contact Support
              </Link>
            </li>
            <li>
              <Link href="/privacy-policy" prefetch={false} className="hover:text-[#0E6B3B]">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/terms" prefetch={false} className="hover:text-[#0E6B3B]">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href="/login" prefetch={false} className="hover:text-[#0E6B3B]">
                Sign In (Web &amp; Android Sync)
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
            Regions Supported
          </h3>
          <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Bangladesh (Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, Barishal, Rangpur, Mymensingh) &amp; International ESL learners worldwide.
          </p>
          <p className="mt-2 text-xs font-semibold text-[#0E6B3B] dark:text-emerald-400">
            Languages: English + বাংলা (Bangla)
          </p>
        </div>
      </div>
      <div className="border-t border-slate-100 py-5 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        © {new Date().getFullYear()} Bornoza English Learning Platform. Built for Bangladesh &amp; Global Fluency.
      </div>
    </footer>
  );
}

export function PublicHomePage({ initialAuthView = "login", initialCatalog = null }) {
  const [openFaq, setOpenFaq] = useState(0);
  const featuredCourses =
    Array.isArray(initialCatalog?.courses) && initialCatalog.courses.length > 0
      ? initialCatalog.courses.slice(0, 3).map((c) => ({
          ...c,
          thumbnailUrl: c.thumbnailUrl || "/images/courses/course-spoken-60.svg",
        }))
      : STARTER_COURSES;

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />

      <main>
        {/* Above-the-Fold Hero + Instant Auth Card */}
        <section className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 lg:pt-12">
          <div className="grid items-start gap-8 lg:grid-cols-12">
            {/* Left SEO Value Proposition */}
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-emerald-200 bg-[#E6F4EC] px-3.5 py-1.5 text-xs font-extrabold text-[#0E6B3B] dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                BANGLADESH &amp; GLOBAL • 60-DAY ENGLISH MASTERY
              </div>

              <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-5xl">
                Speak English Fluently with{" "}
                <span className="text-[#0E6B3B] dark:text-emerald-400">Bornoza AI</span>
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                An all-in-one English learning platform built for Bangladesh and international learners. Master spoken English with Bangla-guided AI coaching, spaced-repetition vocabulary, interactive reading, and live student video &amp; audio practice calls.
              </p>

              <p className="rounded-2xl border border-emerald-200/80 bg-white px-4 py-3 text-sm font-medium text-emerald-950 shadow-2xs dark:border-emerald-900/50 dark:bg-[#131C31] dark:text-emerald-200">
                বাংলা ব্যাখ্যাসহ এআই স্পিকিং পার্টনার, দৈনিক স্পোকেন প্যাটার্ন, ভোকাবুলারি এবং লাইভ প্র্যাকটিস কল—সব একসাথে ওয়েব ও অ্যান্ড্রয়েড অ্যাপে।
              </p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: "Guided Path", value: "60 Days" },
                  { label: "Vocabulary", value: "SM-2 SRS" },
                  { label: "AI Coach", value: "En + বাংলা" },
                  { label: "Peer Calls", value: "HD & Audio" },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#131C31]"
                  >
                    <p className="font-display text-lg font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                      {stat.value}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/courses"
                  prefetch={false}
                  className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700"
                >
                  <GraduationCap className="h-4 w-4 text-emerald-400" />
                  Browse Courses
                </Link>
                <Link
                  href="/english-learning-bangladesh"
                  prefetch={false}
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-200"
                >
                  <MapPin className="h-4 w-4 text-[#0E6B3B]" />
                  Bangladesh Guide
                </Link>
                <a
                  href="#try-preview"
                  className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-200"
                >
                  <Volume2 className="h-4 w-4 text-[#0E6B3B]" />
                  Try Sample Lesson
                </a>
              </div>

              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-2 shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
                <Image
                  src="/images/banners/hero-banner.svg"
                  alt="Bornoza 60-Day AI Spoken English Learning Ecosystem"
                  width={1200}
                  height={630}
                  priority
                  className="h-auto w-full rounded-2xl object-cover"
                />
              </div>
            </div>

            {/* Right Instant Auth Portal Card */}
            <section
              id="auth-portal"
              aria-label="Sign in or create free Bornoza account"
              className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-xl shadow-emerald-950/5 dark:border-slate-800 dark:bg-[#131C31] sm:p-8 lg:col-span-5"
            >
              <AuthFormCard initialView={initialAuthView} />
            </section>
          </div>
        </section>

        {/* Featured Guided Courses */}
        <section id="featured-courses" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
                Featured Guided Courses
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Structured daily syllabi with PDFs, audio drills, and Bangla-friendly explanations.
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                href="/courses"
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-200"
              >
                All Courses <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/pricing"
                prefetch={false}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
              >
                View Pricing
              </Link>
            </div>
          </div>

          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {featuredCourses.map((course) => (
              <Link
                key={course.id}
                href={`/courses/${course.slug}`}
                prefetch={false}
                className="group overflow-hidden rounded-3xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-[#131C31]"
              >
                <div className="relative aspect-[16/9] overflow-hidden bg-emerald-50 dark:bg-slate-900">
                  <Image
                    src={course.thumbnailUrl || "/images/courses/course-spoken-60.svg"}
                    alt={course.title}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    className="object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="rounded-full bg-[#E6F4EC] px-2.5 py-0.5 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                      {course.level} • {course.durationDays}d
                    </span>
                    <span className={course.isPremium ? "text-amber-600 dark:text-amber-300" : "text-emerald-600 dark:text-emerald-400"}>
                      {course.isPremium ? `৳${course.price}` : "Free"}
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {course.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {course.subtitle}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 6 Core Modules */}
        <section id="modules" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
              Complete Spoken English &amp; Fluency Ecosystem
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Every tool you need to move from hesitation to confident daily conversation—synced across Website and Android.
            </p>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CORE_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <Link
                  key={mod.title}
                  href={mod.to}
                  prefetch={false}
                  className="group rounded-3xl border border-slate-200 bg-white p-6 transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-[#131C31]"
                >
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br ${mod.color} text-white shadow-sm`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    {mod.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {mod.desc}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#0E6B3B] group-hover:underline dark:text-emerald-400">
                    Explore module <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Bangladesh + Global Audience Comparison */}
        <section
          id="bangladesh-global"
          className="mx-auto max-w-7xl px-4 py-10 sm:px-6"
        >
          <div className="grid gap-6 lg:grid-cols-2">
            <article className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-[#ECFDF5] to-white p-7 dark:border-emerald-900/60 dark:from-[#064E3B]/40 dark:to-[#131C31]">
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#0E6B3B] shadow-2xs dark:bg-slate-900 dark:text-emerald-300">
                <MapPin className="h-3.5 w-3.5" />
                BUILT FOR BANGLADESH (BD)
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                বাংলাদেশি শিক্ষার্থীদের জন্য সেরা ইংরেজি শেখার প্ল্যাটফর্ম
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                {[
                  "প্রতিটি গ্রামার ভুলের সহজ বাংলা ব্যাখ্যা (AI Bangla Grammar Coach)",
                  "BCS, University Admission, Job Interview ও IELTS Speaking প্রস্তুতি",
                  "Audio-only কল মোড—কম ইন্টারনেট স্পিডেও নির্বিঘ্নে কথা বলার প্র্যাকটিস",
                  "SSLCOMMERZ (bKash, Nagad, Rocket, Cards) সাপোর্টসহ স্ট্রাকচার্ড কোর্স",
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </article>

            <article className="rounded-3xl border border-slate-200 bg-white p-7 dark:border-slate-800 dark:bg-[#131C31]">
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Globe2 className="h-3.5 w-3.5" />
                FOR LEARNERS WORLDWIDE
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                Global CEFR Fluency &amp; Live Peer Practice
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {[
                  "CEFR A1 to C1 graded reading passages with Bangla translations",
                  "US & UK speech synthesis with adjustable playback speeds",
                  "Real-time 1-on-1 random speaking partner matching & group topic rooms",
                  "Handwriting OCR image scanning inside student study chat rooms",
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>
        </section>

        {/* Interactive Sample Lesson Preview */}
        <section id="try-preview" className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31] sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  Interactive Lesson Preview
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Tap Listen to hear natural pronunciation right in your browser.
                </p>
              </div>
              <a
                href="#auth-portal"
                className="rounded-full bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
              >
                Unlock All 60 Days Free
              </a>
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-amber-200/80 bg-amber-50/60 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Sample Word of the Day
                </span>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                    Articulate
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        "Articulate. She gave an articulate presentation during the interview."
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Listen
                  </button>
                </div>
                <p className="mt-1 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                  স্পষ্টভাষী — নিজের চিন্তা পরিষ্কার ও গুছিয়ে প্রকাশ করতে পারা
                </p>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                  “She gave an articulate presentation during the interview.”
                </p>
              </div>

              <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/60 p-5 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Sample Spoken Pattern
                </span>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    I would appreciate it if...
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        "I would appreciate it if you could share the details with me."
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Listen
                  </button>
                </div>
                <p className="mt-1 text-sm font-bold text-indigo-900 dark:text-indigo-200">
                  আপনি যদি ... করেন, তবে আমি খুবই কৃতজ্ঞ থাকব
                </p>
                <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                  “I would appreciate it if you could share the details with me.”
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Ad Banner (renders only if AdSense client/slot configured) */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <AdBanner />
        </section>

        {/* FAQ Accordion */}
        <section id="faq" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          <h2 className="text-center font-display text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <div className="mt-6 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                    aria-expanded={isOpen}
                  >
                    <span className="font-display text-sm font-extrabold text-slate-900 dark:text-white sm:text-base">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 transition ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="border-t border-slate-100 px-5 py-4 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:text-slate-300">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

export function PublicTopicPage({ path }) {
  const guide = TOPIC_GUIDES[path] || TOPIC_GUIDES["/english-learning-bangladesh"];

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-xs text-slate-500">
          <Link href="/" prefetch={false} className="font-semibold hover:text-[#0E6B3B]">
            Home
          </Link>
          <span>/</span>
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {guide.breadcrumbLabel || guide.title}
          </span>
        </nav>

        <div className="grid items-start gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <span className="inline-flex rounded-full bg-[#E6F4EC] px-3.5 py-1 text-xs font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
              {guide.badge}
            </span>

            <h1 className="font-display text-3xl font-extrabold leading-tight text-slate-900 dark:text-white sm:text-4xl">
              {guide.title}
            </h1>

            <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {guide.subtitle}
            </p>

            <p className="rounded-2xl border border-emerald-200 bg-white p-4 text-sm font-medium text-emerald-950 dark:border-emerald-900/50 dark:bg-[#131C31] dark:text-emerald-200">
              {guide.banglaSubtitle}
            </p>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
              <h2 className="font-display text-lg font-extrabold">What You Get Inside Bornoza</h2>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                {guide.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>

            {guide.sections.map((sec) => (
              <article
                key={sec.heading}
                className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]"
              >
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  {sec.heading}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {sec.body}
                </p>
              </article>
            ))}

            <section className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
              <h2 className="font-display text-lg font-extrabold">Practice Examples (Listen Live)</h2>
              <div className="mt-4 space-y-3">
                {guide.examples.map((ex) => (
                  <div
                    key={ex.en}
                    className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {ex.en}
                      </p>
                      <button
                        type="button"
                        onClick={() => speakText(ex.en)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0E6B3B] px-3 py-1 text-[11px] font-bold text-white"
                      >
                        <Volume2 className="h-3 w-3" /> Listen
                      </button>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-[#0E6B3B] dark:text-emerald-400">
                      {ex.bn}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">{ex.note}</p>
                  </div>
                ))}
              </div>
            </section>
            {Array.isArray(guide.faqs) && guide.faqs.length > 0 && (
              <section
                aria-label="Frequently asked questions"
                className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]"
              >
                <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Frequently Asked Questions
                </h2>
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {guide.faqs.map((item) => (
                    <div key={item.q} className="py-3.5 first:pt-0 last:pb-0">
                      <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {item.q}
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.a}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="rounded-[28px] border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#131C31] sm:p-8 lg:sticky lg:top-24 lg:col-span-5">
            <div className="mb-4 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0E6B3B] dark:text-emerald-400">
              <MessageSquare className="h-4 w-4" />
              Start Free on Bornoza
            </div>
            <AuthFormCard initialView="register" />
          </aside>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export function PublicBornozaTalkPage() {
  return <PublicTopicPage path="/bornoza-talk" />;
}

export function PublicListeningPage() {
  return <PublicTopicPage path="/listening" />;
}
