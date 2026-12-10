import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The lyrics index is read from disk at runtime, so ship it with the API function.
  // Relax became Present, then Soul; keep old links and home-screen shortcuts working.
  async redirects() {
    return [
      { source: "/relax", destination: "/soul", permanent: true },
      { source: "/present", destination: "/soul", permanent: true },
      { source: "/present/:path*", destination: "/soul/:path*", permanent: true },
    ];
  },
  outputFileTracingIncludes: {
    "/api/playlist": ["./data/lyrics-index.json"],
  },
};

export default nextConfig;
