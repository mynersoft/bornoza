"use client";

import React from "react";
import Script from "next/script";

export const ADSENSE_CLIENT_ID = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || "";

export function AdSenseProvider() {
  if (!ADSENSE_CLIENT_ID) return null;

  return (
    <Script
      id="bornoza-adsense-script"
      async
      strategy="afterInteractive"
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
        ADSENSE_CLIENT_ID
      )}`}
      crossOrigin="anonymous"
    />
  );
}
