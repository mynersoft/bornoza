"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/apiClient";
import { queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import { AdUnit } from "./AdUnit";
import { ADSENSE_CLIENT_ID } from "./AdSenseProvider";

export function AdBanner({
  slot = process.env.NEXT_PUBLIC_ADSENSE_BANNER_SLOT || "",
  className = "",
}) {
  const canShowAds = Boolean(ADSENSE_CLIENT_ID && slot);
  const { data: siteSettings } = useQuery({
    queryKey: queryKeys.publicSiteSettings(),
    queryFn: () => apiRequest("/api/v1/site-settings", { skipAuth: true }),
    ...SESSION_CACHE_QUERY_OPTIONS,
    enabled: canShowAds,
    retry: false,
  });

  const adsEnabled = siteSettings?.features?.adsEnabled !== false;
  if (!canShowAds || !adsEnabled) return null;

  return (
    <aside
      aria-label="Sponsored advertisement"
      className={`rounded-2xl border border-slate-200/70 bg-white/80 p-3 dark:border-slate-800 dark:bg-[#131C31]/70 ${className}`}
    >
      <p className="mb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Advertisement
      </p>
      <AdUnit slot={slot} format="auto" fullWidthResponsive />
    </aside>
  );
}
