import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "TapTrust Wallet",
    short_name: "TapTrust",
    description: "Consent-first identity wallet for smart physical access.",
    start_url: "/wallet",
    display: "standalone",
    background_color: "#F4F3EF",
    theme_color: "#0F5132",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
