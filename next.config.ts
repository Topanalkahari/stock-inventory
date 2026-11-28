import type { NextConfig } from "next";

// The FastAPI server is separate from Next.js. Proxying it through a rewrite
// keeps browser calls same-origin, which removes the CORS preflight (about
// 150-450ms per request with an Authorization header) and needs no CORS config
// in the client. Override the target with API_PROXY_TARGET for other hosts.
const apiTarget = process.env.API_PROXY_TARGET ?? "http://127.0.0.1:8010";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${apiTarget}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
