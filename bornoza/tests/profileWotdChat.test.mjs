import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

const ROOT = path.resolve(import.meta.dirname, "..");

function readRel(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

describe("Direct chat voice-to-text and keyboard dismissal", () => {
  it("supports SpeechRecognition voice-to-text and hides soft keyboard on send", () => {
    const src = readRel("src/components/calls/DirectChatStage.jsx");
    assert.match(src, /SpeechRecognition\s*\|\|\s*window\.webkitSpeechRecognition/);
    assert.match(src, /toggleVoiceInput/);
    assert.match(src, /hideSoftKeyboard/);
    assert.match(src, /inputRef\.current\.blur\(\)/);
    assert.match(src, /<MicOff|<Mic/);

    const handleSendIdx = src.indexOf("const handleSend");
    assert.ok(handleSendIdx >= 0, "handleSend should exist");
    const handleSendBlock = src.slice(handleSendIdx, handleSendIdx + 1200);
    assert.doesNotMatch(handleSendBlock, /inputRef\.current\??\.focus\(\)/);
    assert.match(handleSendBlock, /hideSoftKeyboard\(\)/);
  });
});

describe("Profile vocabulary progress, Weekly Activity, and Daily Goal cleanup", () => {
  it("widens vocabulary progress aggregation and forces stale cache resync", () => {
    const src = readRel("src/lib/studentHelpers.js");
    assert.match(src, /status:\s*\{\s*\$in:\s*\["learning",\s*"review",\s*"mastered"\]\s*\}/);
    assert.match(src, /reviewCount:\s*\{\s*\$gt:\s*0\s*\}/);
    assert.match(src, /freshLevelProgressSnapshot/);
  });

  it("removes Weekly Activity section and adds vocabulary fallback in ProgressPage", () => {
    const src = readRel("src/features/dashboard/ProgressPage.jsx");
    assert.doesNotMatch(src, /Compact Weekly Activity/);
    assert.doesNotMatch(src, /const weeklyActivity\s*=/);
    assert.match(src, /stats\.vocabularyLearned/);
  });

  it("removes Daily Goal UI from profile, hub, sidebar, and dashboard home", () => {
    const account = readRel("src/features/dashboard/AccountPages.jsx");
    const hub = readRel("src/features/dashboard/ProfileDashboardHub.jsx");
    const shell = readRel("src/components/layout/AppShell.jsx");
    const home = readRel("src/features/dashboard/HomePage.jsx");

    assert.doesNotMatch(account, /Daily Goal \(Minutes\)/i);
    assert.doesNotMatch(account, /dailyGoalMinutes/);
    assert.doesNotMatch(hub, /Profile\s*&\s*Goal/i);
    assert.doesNotMatch(shell, /dailyGoalMinutes/);
    assert.doesNotMatch(home, /Daily Goal/i);
  });
});

describe("Word of the Day 3x daily notifications & Admin CEFR selection", () => {
  it("adds word_of_the_day notification type and SiteSettings config schema", () => {
    const notif = readRel("src/models/Notification.js");
    const settings = readRel("src/models/SiteSettings.js");
    assert.match(notif, /"word_of_the_day"/);
    assert.match(settings, /wordOfTheDayConfig/);
    assert.match(settings, /selectedCefrLevel/);
    assert.match(settings, /morningTime/);
    assert.match(settings, /lunchTime/);
    assert.match(settings, /eveningTime/);
  });

  it("configures Vercel cron for morning, lunch, and evening UTC equivalents", () => {
    const vercel = JSON.parse(readRel("vercel.json"));
    const crons = Array.isArray(vercel.crons) ? vercel.crons : [];
    const wotdCron = crons.find((c) => c.path === "/api/v1/admin/word-of-the-day/cron");
    assert.ok(wotdCron, "Expected Word of the Day cron entry in vercel.json");
    assert.equal(wotdCron.schedule, "0 2,7,13 * * *");
  });

  it("uses auth.adminUid from requireAdmin in admin Word of the Day route", () => {
    const route = readRel("src/app/api/v1/admin/word-of-the-day/route.js");
    assert.match(route, /auth\.adminUid/);
    assert.doesNotMatch(route, /auth\.decoded\?\.uid/);
    assert.match(route, /dispatchWordOfTheDayNotifications/);
    assert.match(route, /requireAdmin/);
  });

  it("protects cron route with requireCronOrSuperAdmin", () => {
    const cronRoute = readRel("src/app/api/v1/admin/word-of-the-day/cron/route.js");
    assert.match(cronRoute, /requireCronOrSuperAdmin/);
    assert.match(cronRoute, /resolveCurrentWotdSlot/);
    assert.match(cronRoute, /dispatchWordOfTheDayNotifications/);
  });

  it("exposes Word of the Day management section in Admin Dashboard", () => {
    const adminPage = readRel("src/features/admin/AdminDashboardPage.jsx");
    const section = readRel("src/features/admin/AdminWordOfTheDaySection.jsx");
    assert.match(adminPage, /word_of_the_day/);
    assert.match(adminPage, /AdminWordOfTheDaySection/);
    assert.match(section, /selectedCefrLevel|CEFR/);
    assert.match(section, /morning|Morning/);
    assert.match(section, /lunch|Lunch/);
    assert.match(section, /evening|Evening/);
  });

  it("wires Word of the Day service to deduplicate per slot and clean invalid FCM tokens", () => {
    const svc = readRel("src/lib/wordOfTheDayService.js");
    assert.match(svc, /WOTD_SLOTS = \["morning", "lunch", "evening"\]/);
    assert.match(svc, /extractInvalidFcmTokens/);
    assert.match(svc, /channelId:\s*"word_of_the_day"/);
    assert.match(svc, /resolveCurrentWotdSlot/);
    assert.match(svc, /lastSentSlotKey === slotKey/);
  });
});

describe("Admin edit vocabulary, offline missed calls, word lookup, and chat Bangla translate", () => {
  it("enables Admin inline vocabulary editing on both Learn Word deck and SEO word page", () => {
    const modal = readRel("src/components/vocabulary/VocabWordEditModal.jsx");
    const deck = readRel("src/components/vocabulary/VocabLearnAndFlashcards.jsx");
    const vocabPage = readRel("src/features/dashboard/VocabularyPage.jsx");
    const seoViews = readRel("src/features/seo/SeoDetailViews.jsx");

    assert.match(modal, /updateVocabWord/);
    assert.match(deck, /isAdmin && onEditWord/);
    assert.match(deck, /Pencil/);
    assert.match(vocabPage, /VocabWordEditModal/);
    assert.match(seoViews, /VocabWordEditModal/);
    assert.match(seoViews, /setLocalWord/);
  });

  it("logs missed calls instead of showing offline error messages", () => {
    const notif = readRel("src/models/Notification.js");
    const roomsRoute = readRel("src/app/api/calls/rooms/route.js");
    const callCtx = readRel("src/components/providers/CallSessionContext.jsx");

    assert.match(notif, /"call_missed"/);
    assert.doesNotMatch(roomsRoute, /offline right now/i);
    assert.match(roomsRoute, /missedCall:\s*true/);
    assert.match(roomsRoute, /status:\s*"missed"/);
    assert.match(roomsRoute, /firebaseUid/);
    assert.match(callCtx, /Missed call/);
  });

  it("wires reusable WordLookupModal and public-safe word-lookup endpoint across pages", () => {
    const lookupRoute = readRel("src/app/api/v1/reading/word-lookup/route.js");
    const readingHelpers = readRel("src/lib/readingHelpers.js");
    const deck = readRel("src/components/vocabulary/VocabLearnAndFlashcards.jsx");
    const seoViews = readRel("src/features/seo/SeoDetailViews.jsx");
    const chat = readRel("src/components/calls/DirectChatStage.jsx");

    assert.match(lookupRoute, /resolveOptionalStudent/);
    assert.match(lookupRoute, /requireRateLimit/);
    assert.match(readingHelpers, /if \(vocabDoc && userId\)/);
    assert.match(deck, /ClickableWordsText/);
    assert.match(seoViews, /ClickableWordsText/);
    assert.match(seoViews, /WordLookupModal/);
    assert.match(chat, /ClickableWordsText/);
    assert.match(chat, /WordLookupModal/);
  });

  it("adds authenticated English-to-Bangla translation endpoint and chat language icon button", () => {
    const route = readRel("src/app/api/chat/translate/route.js");
    const chat = readRel("src/components/calls/DirectChatStage.jsx");

    assert.match(route, /requireStudent/);
    assert.match(route, /MAX_TEXT_LENGTH = 1000/);
    assert.match(route, /alreadyBangla/);
    assert.match(route, /translateViaGoogleGtx/);
    assert.match(route, /translateViaMyMemory/);
    assert.match(chat, /\/api\/chat\/translate/);
    assert.match(chat, /<Languages/);
    assert.match(chat, /Translate to Bangla/);
  });
});

