import type { NextConfig } from "next";

// Allow dev origins from any private LAN subnet so netsat works across
// different home network configurations (192.168.x.x, 10.x.x.x, 172.16-31.x.x)
const nextConfig: NextConfig = {
  allowedDevOrigins: [
    // 192.168.x.x
    '192.168.0.*', '192.168.1.*', '192.168.2.*', '192.168.3.*',
    '192.168.4.*', '192.168.5.*', '192.168.100.*', '192.168.10.*',
    // 10.x.x.x
    '10.0.0.*', '10.0.1.*', '10.10.0.*',
    // custom hostname
    'netsat.local',
  ],
  output: 'standalone',
};

export default nextConfig;
