import { loadOrCreateSettingsDoc } from "@/lib/adminSettings";
import { DEFAULT_SITE_SETTINGS } from "@/lib/adminSettingsUtils";
import { getOrSetServerCache } from "@/lib/connectDB";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getPublicSiteSettings() {
  try {
    return await getOrSetServerCache("public:site-settings", 60_000, async () => {
      const settings = await loadOrCreateSettingsDoc();
      return {
        siteName: settings.siteName,
        tagline: settings.tagline,
        supportEmail: settings.supportEmail,
        regionLabel: settings.regionLabel,
        announcementBanner: settings.announcementBanner,
        seoTitle: settings.seoTitle,
        seoDescription: settings.seoDescription,
        seoKeywords: settings.seoKeywords,
        ogImageUrl: settings.ogImageUrl,
        maintenanceMode: settings.maintenanceMode,
        registrationEnabled: settings.registrationEnabled,
        features: settings.features,
        subscriptionConfig: settings.subscriptionConfig,
      };
    });
  } catch {
    return { ...DEFAULT_SITE_SETTINGS };
  }
}

export async function GET() {
  const settings = await getPublicSiteSettings();
  return Response.json(
    { success: true, data: settings },
    {
      headers: {
        "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120",
      },
    }
  );
}
