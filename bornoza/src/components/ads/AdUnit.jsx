"use client";

import React, { useEffect, useRef } from "react";
import { ADSENSE_CLIENT_ID } from "./AdSenseProvider";

export function AdUnit({
  slot,
  format = "auto",
  fullWidthResponsive = true,
  className = "",
}) {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!ADSENSE_CLIENT_ID || !slot || pushedRef.current) return;
    try {
      pushedRef.current = true;
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // Ignore AdSense push errors during client hydration or adblock
    }
  }, [slot]);

  if (!ADSENSE_CLIENT_ID || !slot) return null;

  return (
    <div className={`my-4 flex min-h-[100px] justify-center overflow-hidden ${className}`}>
      <ins
        className="adsbygoogle block w-full"
        style={{ display: "block" }}
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive={fullWidthResponsive ? "true" : "false"}
      />
    </div>
  );
}
