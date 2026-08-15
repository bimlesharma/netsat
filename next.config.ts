import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Next.js 15 internal setting for DNS rebinding protection
  allowedDevOrigins: [
    '192.168.0.112',
    'netsat.local'
  ],
};

export default nextConfig;
