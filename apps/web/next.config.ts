import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@taptrust/core"],
  serverExternalPackages: ["@electric-sql/pglite", "xml-crypto", "@neondatabase/serverless"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
