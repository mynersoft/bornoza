import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function readSrc(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

test("SESSION_CACHE_QUERY_OPTIONS enforces fetch-once-per-session settings and is applied across content pages", () => {
  const queryClientSrc = readSrc("src/lib/queryClient.js");
  assert.match(queryClientSrc, /export const SESSION_CACHE_QUERY_OPTIONS = \{/);
  assert.match(queryClientSrc, /staleTime:\s*Infinity/);
  assert.match(queryClientSrc, /gcTime:\s*Infinity/);
  assert.match(queryClientSrc, /refetchOnMount:\s*false/);
  assert.match(queryClientSrc, /refetchOnWindowFocus:\s*false/);
  assert.match(queryClientSrc, /refetchOnReconnect:\s*false/);
  assert.match(queryClientSrc, /refetchInterval:\s*false/);

  for (const page of [
    "src/features/dashboard/VocabularyPage.jsx",
    "src/features/dashboard/ReadingPage.jsx",
    "src/features/dashboard/CoursesPage.jsx",
    "src/features/dashboard/PatternsPage.jsx",
    "src/features/website/PublicWebsitePages.jsx",
    "src/features/website/DownloadPage.jsx",
  ]) {
    const src = readSrc(page);
    assert.match(src, /SESSION_CACHE_QUERY_OPTIONS/, `${page} should apply SESSION_CACHE_QUERY_OPTIONS`);
  }

  const vocabSrc = readSrc("src/features/dashboard/VocabularyPage.jsx");
  assert.doesNotMatch(
    vocabSrc,
    /screen === "dashboard" \|\| screen === "categories"/,
    "categoriesQuery must not fire on Vocabulary dashboard"
  );
  assert.doesNotMatch(
    vocabSrc,
    /screen === "dashboard" \|\|\s*screen === "word_detail"/,
    "settingsQuery must not fire on Vocabulary dashboard"
  );
});

test("AppShell, AuthContext, HomePage, and public pages stop route prefetches and redundant boot API calls", () => {
  const appShellSrc = readSrc("src/components/layout/AppShell.jsx");
  assert.doesNotMatch(appShellSrc, /\/api\/chat\/notifications/);
  assert.match(appShellSrc, /enabled:\s*false/);
  assert.match(appShellSrc, /enabled:\s*Boolean\(firebaseUser\?\.uid && wotdOpen\)/);

  const authSrc = readSrc("src/components/providers/AuthContext.jsx");
  assert.doesNotMatch(authSrc, /\/api\/v1\/admin\/me/);
  assert.match(authSrc, /res\.user\?\.role === "admin"/);

  const homeSrc = readSrc("src/features/dashboard/HomePage.jsx");
  assert.doesNotMatch(homeSrc, /\/api\/vocabulary\/dashboard/);
  assert.doesNotMatch(homeSrc, /dueReviews/);
  assert.match(homeSrc, /Smart SRS Flashcards/);

  for (const file of [
    "src/components/layout/AppShell.jsx",
    "src/features/website/PublicSeoPages.jsx",
    "src/features/website/PublicWebsitePages.jsx",
    "src/features/website/DownloadPage.jsx",
    "src/features/admin/AdminDashboardPage.jsx",
    "src/features/admin/AdminApkSection.jsx",
  ]) {
    const src = readSrc(file);
    const linkOpenings = src.match(/<Link\b[^>]*>/gs) || [];
    for (const tag of linkOpenings) {
      assert.match(tag, /prefetch=\{false\}/, `Every <Link> in ${file} should set prefetch={false}`);
    }
  }
});

test("CallSessionContext stops idle invite polling on non-call pages and ActiveCallStage shows minimized call ring", () => {
  const callCtxSrc = readSrc("src/components/providers/CallSessionContext.jsx");
  assert.match(callCtxSrc, /\(onCallsRoute \|\| onChatRoute \|\| listenCallsAnywhere\)/);
  assert.match(callCtxSrc, /BroadcastChannel\(CALL_SYNC_CHANNEL\)/);
  assert.match(callCtxSrc, /syncIncomingInvites/);

  const callsPageSrc = readSrc("src/features/dashboard/CallsPage.jsx");
  assert.match(callsPageSrc, /syncIncomingInvites\(lobbyQuery\.data\.incomingInvites\)/);
  assert.match(callsPageSrc, /toggleListenCallsAnywhere/);

  const stageSrc = readSrc("src/components/calls/ActiveCallStage.jsx");
  assert.match(stageSrc, /aria-label="Incoming call ring"/);
  assert.match(stageSrc, /Random Video Match/);
  assert.match(stageSrc, /Incoming Call/);
  assert.match(stageSrc, /fixed bottom-20 right-4/);
  assert.match(callCtxSrc, /\/random-video-call/);
  assert.match(callCtxSrc, /randomQueueWaiting/);
  assert.match(callCtxSrc, /\/api\/calls\/random\?searching=1/);

  const randomPageSrc = readSrc("src/features/dashboard/RandomVideoCallPage.jsx");
  assert.match(randomPageSrc, /\/api\/calls\/random\?searching=0/);
  assert.match(randomPageSrc, /keepWaiting:\s*true/);
});

test("Authenticated navigation keeps AppShell persistent at root without full-screen route refresh loaders", () => {
  const layoutSrc = readSrc("src/app/layout.js");
  assert.match(layoutSrc, /PersistentAppShell/);

  const persistentSrc = readSrc("src/components/layout/PersistentAppShell.jsx");
  assert.match(persistentSrc, /pathname === "\/" \|\| pathname === "\/courses"/);
  assert.match(persistentSrc, /"\/vocabulary"/);
  assert.match(persistentSrc, /"\/patterns"/);
  assert.match(persistentSrc, /"\/reading"/);
  assert.match(persistentSrc, /<AppShell>\{children\}<\/AppShell>/);

  const dualViewsSrc = readSrc("src/features/website/DualRouteViews.jsx");
  assert.doesNotMatch(dualViewsSrc, /<AppShell>/);

  const authGateSrc = readSrc("src/components/common/AuthGate.jsx");
  assert.match(authGateSrc, /isPersistentShellPath\(pathname\)/);

  for (const loaderFile of [
    "src/app/loading.js",
    "src/app/(dashboard)/loading.js",
    "src/app/admin/loading.js",
  ]) {
    const loaderSrc = readSrc(loaderFile);
    assert.doesNotMatch(loaderSrc, /FullScreenLoader/, `${loaderFile} must not render full-screen overlay`);
  }

  const nextConfigSrc = readSrc("next.config.mjs");
  assert.match(nextConfigSrc, /staleTimes:\s*\{/);
});

