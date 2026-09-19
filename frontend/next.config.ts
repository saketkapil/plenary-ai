import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  compiler: {
    styledComponents: true,
  },

  // Allow images from localhost backend and external sources
  images: {
    remotePatterns: [
      { protocol: "http",  hostname: "localhost" },
      { protocol: "https", hostname: "**" },
    ],
  },

  // Proxy API calls to backend during development
  async rewrites() {
    return [];
  },
};

export default nextConfig;
