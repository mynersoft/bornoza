export function getSiteUrl() {
  return String(
    process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.SITE_URL ||
      process.env.VITE_SITE_URL ||
      "https://bornoza.vercel.app"
  )
    .trim()
    .replace(/\/+$/, "");
}

export function getBackendBaseUrl() {
  const configured = String(
    process.env.NEXT_PUBLIC_BACKEND_BASE_URL ||
      process.env.VITE_BACKEND_BASE_URL ||
      ""
  )
    .trim()
    .replace(/\/+$/, "");
  return configured;
}

export function getAdSenseClientId() {
  return String(process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || "").trim();
}
