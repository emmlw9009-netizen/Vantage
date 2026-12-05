import type { NextConfig } from "next";

// Preview-only build: a static copy of the site to view inside Claude. The AI coach routes are left out, so Nova uses its offline playbook.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  assetPrefix: "/nx",
};

export default nextConfig;
