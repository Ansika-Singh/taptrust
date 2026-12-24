import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TapTrust Wallet",
    short_name: "TapTrust",
    description: "Consent-first identity wallet for smart physical access.",
    start_url: "/wallet",
    display: "standalone",
    background_color: "#0A1020",
    theme_color: "#2DD4BF",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
