export interface PricingPlan {
  id: string;
  name: string;
  priceMonthlyBdt: number;
  priceMonthlyUsd: number;
  badge: string;
  description: string;
  features: string[];
  ctaLabel: string;
  ctaHref: string;
  highlighted: boolean;
}

export interface StarterCourseLesson {
  id: string;
  title: string;
  subtitle: string;
  estimatedDurationMinutes: number;
  isPremium: boolean;
  content: Array<{ id: string; type: string; title: string; text: string }>;
}

export interface StarterCourseModule {
  id: string;
  title: string;
  order: number;
  lessons: StarterCourseLesson[];
}

export interface StarterCourse {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  level: string;
  category: string;
  durationDays: number;
  isPremium: boolean;
  price: number;
  totalModules: number;
  totalLessons: number;
  thumbnailUrl: string;
  modules?: StarterCourseModule[];
}

export interface StarterReadingPassage {
  id: string;
  slug: string;
  title: string;
  level: string;
  categoryName: string;
  estimatedMinutes: number;
  englishText: string;
  bengaliTranslation: string;
  sentences: Array<{ sentenceId: string; order: number; en: string; bn: string }>;
  vocabulary: Array<{
    word: string;
    meaningBn: string;
    pronunciation: string;
    partOfSpeech: string;
    example: string;
  }>;
  questions: Array<{
    questionId: string;
    type: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanationBn: string;
  }>;
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "free",
    name: "60-Day Free Starter",
    priceMonthlyBdt: 0,
    priceMonthlyUsd: 0,
    badge: "Always Free",
    description:
      "Start building daily fluency with core spoken patterns, starter vocabulary, and guided reading.",
    features: [
      "Daily Word of the Day & SM-2 starter deck",
      "Free spoken sentence patterns with Bangla notes",
      "A1–A2 CEFR interactive reading passages",
      "Web + Android progress sync via Firebase",
      "Browser pronunciation & voice accuracy practice",
    ],
    ctaLabel: "Start Free Account",
    ctaHref: "/register",
    highlighted: false,
  },
  {
    id: "pro-monthly",
    name: "Bornoza Pro Monthly",
    priceMonthlyBdt: 499,
    priceMonthlyUsd: 5,
    badge: "Most Popular",
    description:
      "Unlock the full 60-day curriculum, unlimited AI Bangla grammar coaching, and all IELTS & career courses.",
    features: [
      "Full 60-Day Spoken English & IELTS curriculum",
      "Unlimited AI Speaking Partner turns with Bangla explanations",
      "Complete A1–C2 CEFR reading & vocabulary library",
      "Downloadable lesson PDFs & audio drills",
      "Local SSLCOMMERZ (bKash, Nagad, Rocket, Cards) & global cards",
    ],
    ctaLabel: "Unlock Pro Access",
    ctaHref: "/register",
    highlighted: true,
  },
  {
    id: "pro-yearly",
    name: "Bornoza Pro Annual",
    priceMonthlyBdt: 3990,
    priceMonthlyUsd: 39,
    badge: "Save 33%",
    description:
      "Best value for university students, BCS & job seekers, and long-term IELTS preparation.",
    features: [
      "Everything in Bornoza Pro Monthly for 12 months",
      "Priority AI conversation & sentence feedback",
      "Complete career & office communication tracks",
      "Full progress analytics across Web & Android",
    ],
    ctaLabel: "Choose Annual Plan",
    ctaHref: "/register",
    highlighted: false,
  },
];

export const STARTER_COURSES: StarterCourse[] = [
  {
    id: "starter-spoken-60",
    slug: "60-day-spoken-english-mastery",
    title: "60-Day Spoken English Mastery",
    subtitle: "Think in English and speak confidently without word-by-word Bangla translation.",
    description:
      "A structured 60-day track built for Bangladeshi and ESL learners. Practice high-frequency sentence frames, pronunciation, daily conversation roleplays, and practical listening drills.",
    level: "Beginner",
    category: "Spoken English",
    durationDays: 60,
    isPremium: false,
    price: 0,
    totalModules: 4,
    totalLessons: 60,
    thumbnailUrl: "/images/courses/course-spoken-60.svg",
    modules: [
      {
        id: "mod-1",
        title: "Days 1–15: Everyday Confidence & Introductions",
        order: 1,
        lessons: [
          {
            id: "les-1",
            title: "Day 1: Introducing Yourself Naturally",
            subtitle: "Speak smoothly in classes, interviews, and social meetups.",
            estimatedDurationMinutes: 12,
            isPremium: false,
            content: [
              {
                id: "b1",
                type: "text",
                title: "Key Spoken Frame",
                text: "Instead of only saying 'My name is...', try: 'Hi, I am [Name]. Currently I am focusing on improving my spoken English for work and study.'",
              },
              {
                id: "b2",
                type: "text",
                title: "Bangla Explanation (বাংলা ব্যাখ্যা)",
                text: "নিজের পরিচয় দেওয়ার সময় শুধু নাম না বলে বর্তমান কাজ বা লক্ষ্য যুক্ত করলে আপনার ইংরেজি অনেক বেশি স্বাভাবিক শোনায়।",
              },
            ],
          },
          {
            id: "les-2",
            title: "Day 2: Talking About Your Daily Routine",
            subtitle: "Present simple fluency with natural time connectors.",
            estimatedDurationMinutes: 15,
            isPremium: false,
            content: [
              {
                id: "b3",
                type: "text",
                title: "Time Connectors",
                text: "Use 'Right after waking up', 'Around midday', and 'Before calling it a day' to connect routine sentences smoothly.",
              },
            ],
          },
        ],
      },
      {
        id: "mod-2",
        title: "Days 16–30: Polite Requests & Workplace Communication",
        order: 2,
        lessons: [
          {
            id: "les-3",
            title: "Day 16: Asking Politely with Would & Could",
            subtitle: "Sound respectful and professional in office and university settings.",
            estimatedDurationMinutes: 14,
            isPremium: false,
            content: [
              {
                id: "b4",
                type: "text",
                title: "Polite Request Pattern",
                text: "I would appreciate it if you could review my draft when you have a moment.",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "starter-ielts-vocab",
    slug: "ielts-speaking-and-band-7-vocabulary",
    title: "IELTS Speaking & Band 7+ Vocabulary",
    subtitle: "Master cue cards, collocations, and opinion frames with Bangla clarity.",
    description:
      "Prepare for IELTS Speaking Parts 1, 2, and 3 using topic-clustered vocabulary, natural idiomatic expressions, and structured fluency templates.",
    level: "Intermediate",
    category: "IELTS",
    durationDays: 45,
    isPremium: true,
    price: 499,
    totalModules: 3,
    totalLessons: 36,
    thumbnailUrl: "/images/courses/course-ielts-vocab.svg",
    modules: [
      {
        id: "mod-ielts-1",
        title: "Part 1 & 2 Cue Card Foundations",
        order: 1,
        lessons: [
          {
            id: "les-ielts-1",
            title: "Structuring a 2-Minute Cue Card Answer",
            subtitle: "Free preview lesson with 4-part storytelling framework.",
            estimatedDurationMinutes: 18,
            isPremium: false,
            content: [
              {
                id: "bi-1",
                type: "text",
                title: "4-Step Cue Card Formula",
                text: "1) Direct context 2) Specific detail 3) Personal feeling 4) Future reflection.",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "starter-business-english",
    slug: "job-interview-and-office-english",
    title: "Job Interview & Office English",
    subtitle: "Ace interviews, meetings, client calls, and formal email writing.",
    description:
      "Practical career English tailored for graduates, software engineers, remote workers, and corporate professionals.",
    level: "Advanced",
    category: "Career",
    durationDays: 30,
    isPremium: true,
    price: 499,
    totalModules: 3,
    totalLessons: 24,
    thumbnailUrl: "/images/courses/course-business-english.svg",
    modules: [
      {
        id: "mod-biz-1",
        title: "Interview Storytelling (STAR Method)",
        order: 1,
        lessons: [
          {
            id: "les-biz-1",
            title: "Answering 'Tell Me About Yourself' Confidently",
            subtitle: "Present-Past-Future formula for interviews.",
            estimatedDurationMinutes: 15,
            isPremium: false,
            content: [
              {
                id: "bb-1",
                type: "text",
                title: "Present-Past-Future Frame",
                text: "Start with your current role, mention one concrete achievement, and connect why you are excited about this team.",
              },
            ],
          },
        ],
      },
    ],
  },
];

export const STARTER_READING_PASSAGES: StarterReadingPassage[] = [
  {
    id: "read-daily-habit",
    slug: "building-a-15-minute-english-habit",
    title: "Building a 15-Minute Daily English Habit",
    level: "A2",
    categoryName: "Study & Productivity",
    estimatedMinutes: 3,
    englishText:
      "Speaking English confidently does not require studying for four hours every night. When you practice aloud for just fifteen minutes each morning, your brain starts recognizing natural sentence patterns automatically.",
    bengaliTranslation:
      "আত্মবিশ্বাসের সাথে ইংরেজি বলার জন্য প্রতি রাতে চার ঘণ্টা পড়াশোনা করার প্রয়োজন নেই। আপনি যখন প্রতিদিন সকালে মাত্র পনেরো মিনিট জোরে জোরে অনুশীলন করেন, তখন আপনার মস্তিষ্ক স্বয়ংক্রিয়ভাবে স্বাভাবিক বাক্যের গঠন চিনতে শুরু করে।",
    sentences: [
      {
        sentenceId: "s1",
        order: 1,
        en: "Speaking English confidently does not require studying for four hours every night.",
        bn: "আত্মবিশ্বাসের সাথে ইংরেজি বলার জন্য প্রতি রাতে চার ঘণ্টা পড়াশোনা করার প্রয়োজন নেই।",
      },
      {
        sentenceId: "s2",
        order: 2,
        en: "When you practice aloud for just fifteen minutes each morning, your brain starts recognizing natural sentence patterns automatically.",
        bn: "আপনি যখন প্রতিদিন সকালে মাত্র পনেরো মিনিট জোরে জোরে অনুশীলন করেন, তখন আপনার মস্তিষ্ক স্বয়ংক্রিয়ভাবে স্বাভাবিক বাক্যের গঠন চিনতে শুরু করে।",
      },
    ],
    vocabulary: [
      {
        word: "confidently",
        meaningBn: "আত্মবিশ্বাসের সাথে",
        pronunciation: "/ˈkɒn.fɪ.dənt.li/",
        partOfSpeech: "adverb",
        example: "She answered every interview question confidently.",
      },
      {
        word: "automatically",
        meaningBn: "স্বয়ংক্রিয়ভাবে",
        pronunciation: "/ˌɔː.təˈmæt.ɪ.kəl.i/",
        partOfSpeech: "adverb",
        example: "Your progress syncs automatically across devices.",
      },
    ],
    questions: [
      {
        questionId: "q1",
        type: "mcq",
        prompt: "How much daily aloud practice is recommended in the passage?",
        options: ["15 minutes", "4 hours", "2 hours", "Once a month"],
        correctAnswer: "15 minutes",
        explanationBn: "প্যাসেজে প্রতিদিন সকালে মাত্র ১৫ মিনিট অনুশীলনের কথা বলা হয়েছে।",
      },
    ],
  },
  {
    id: "read-remote-work",
    slug: "effective-communication-in-remote-teams",
    title: "Effective Communication in Global Remote Teams",
    level: "B1",
    categoryName: "Career & Technology",
    estimatedMinutes: 4,
    englishText:
      "Remote collaboration across Dhaka, London, and Singapore relies on clear written updates and concise voice meetings. Summarizing decisions at the end of each call prevents misunderstandings and builds professional trust.",
    bengaliTranslation:
      "ঢাকা, লন্ডন এবং সিঙ্গাপুরজুড়ে রিমোট টিমে কাজের জন্য স্পষ্ট লিখিত আপডেট এবং সংক্ষিপ্ত ভয়েস মিটিং খুবই গুরুত্বপূর্ণ। প্রতিটি কলের শেষে সিদ্ধান্তগুলো সংক্ষেপে লিখে রাখলে ভুল বোঝাবুঝি কমে এবং পেশাদার আস্থা তৈরি হয়।",
    sentences: [
      {
        sentenceId: "s1",
        order: 1,
        en: "Remote collaboration across Dhaka, London, and Singapore relies on clear written updates and concise voice meetings.",
        bn: "ঢাকা, লন্ডন এবং সিঙ্গাপুরজুড়ে রিমোট টিমে কাজের জন্য স্পষ্ট লিখিত আপডেট এবং সংক্ষিপ্ত ভয়েস মিটিং খুবই গুরুত্বপূর্ণ।",
      },
      {
        sentenceId: "s2",
        order: 2,
        en: "Summarizing decisions at the end of each call prevents misunderstandings and builds professional trust.",
        bn: "প্রতিটি কলের শেষে সিদ্ধান্তগুলো সংক্ষেপে লিখে রাখলে ভুল বোঝাবুঝি কমে এবং পেশাদার আস্থা তৈরি হয়।",
      },
    ],
    vocabulary: [
      {
        word: "concise",
        meaningBn: "সংক্ষিপ্ত ও স্পষ্ট",
        pronunciation: "/kənˈsaɪs/",
        partOfSpeech: "adjective",
        example: "Keep your status update concise and actionable.",
      },
    ],
    questions: [
      {
        questionId: "q1",
        type: "mcq",
        prompt: "What helps prevent misunderstandings after a remote team call?",
        options: [
          "Summarizing decisions at the end",
          "Skipping written updates",
          "Speaking as fast as possible",
          "Avoiding team meetings",
        ],
        correctAnswer: "Summarizing decisions at the end",
        explanationBn: "কলের শেষে সিদ্ধান্তগুলো সংক্ষেপে তুলে ধরলে ভুল বোঝাবুঝি এড়ানো যায়।",
      },
    ],
  },
];
