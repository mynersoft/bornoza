"use client";

import React from "react";
import { AdUnit } from "./AdUnit";
import { ADSENSE_CLIENT_ID } from "./AdSenseProvider";

export function AdBanner({
  slot = process.env.NEXT_PUBLIC_ADSENSE_BANNER_SLOT || "",
  className = "",
}) {
  if (!ADSENSE_CLIENT_ID || !slot) return null;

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
