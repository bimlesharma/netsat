'use client';

import { useState, useEffect } from 'react';

export type CurrentDeviceInfo = {
  ip: string | null;
  mac: string | null;
  hostname: string | null;
  vendor: string | null;
  isNative: boolean;
};

/**
 * Attempts to discover the local client's LAN IP using WebRTC candidate parsing.
 * Runs 100% locally in the browser with 0 external network calls.
 */
export async function getBrowserLocalIp(): Promise<string | null> {
  if (typeof window === 'undefined' || !window.RTCPeerConnection) {
    return null;
  }

  return new Promise(resolve => {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] });
      pc.createDataChannel('');
      pc.createOffer()
        .then(offer => pc.setLocalDescription(offer))
        .catch(() => resolve(null));

      const timer = setTimeout(() => {
        try { pc.close(); } catch {}
        resolve(null);
      }, 1200);

      pc.onicecandidate = ice => {
        if (!ice || !ice.candidate || !ice.candidate.candidate) return;
        // Search for 192.168.0.X or RFC1918 private IPv4
        const match = ice.candidate.candidate.match(/\b((?:192\.168|10)\.(\d+\.){1,2}\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)\b/);
        if (match) {
          clearTimeout(timer);
          try { pc.close(); } catch {}
          resolve(match[1]);
        }
      };
    } catch {
      resolve(null);
    }
  });
}

/**
 * React hook that identifies the client device accessing the web UI
 * and matches it with a device record in the network database.
 * Also returns the WAN (public) IP from the server.
 */
export function useCurrentDevice(devices: Array<{ ip: string; mac: string; hostname?: string; vendor?: string }>) {
  const [currentIp, setCurrentIp] = useState<string | null>(null);
  const [wanIp, setWanIp] = useState<string | null>(null);

  useEffect(() => {
    async function detect() {
      // 1. Check server-detected client IP (also fetches WAN IP)
      try {
        const res = await fetch('/api/me');
        const data = await res.json();
        const isPrivate = (ip: string) =>
          ip.startsWith('192.168.') || ip.startsWith('10.') || /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(ip);
        if (data.wanIp) setWanIp(data.wanIp);
        if (data.clientIp && isPrivate(data.clientIp)) {
          setCurrentIp(data.clientIp);
          return;
        }
      } catch {}

      // 2. Try browser local WebRTC LAN candidate
      const localIp = await getBrowserLocalIp();
      if (localIp) {
        setCurrentIp(localIp);
        return;
      }

      // 3. Fallback: check if accessing via LAN IP directly
      if (typeof window !== 'undefined') {
        const h = window.location.hostname;
        const isLanHost = h.startsWith('192.168.') || h.startsWith('10.') || /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(h);
        if (isLanHost) setCurrentIp(h);
      }
    }

    detect();
  }, []);

  const matchedDevice = devices.find(d => d.ip === currentIp) ?? null;

  return {
    currentIp,
    wanIp,
    matchedDevice,
    isCurrentDevice: (ipOrMac: string) =>
      Boolean(
        (currentIp && ipOrMac === currentIp) ||
        (matchedDevice && (ipOrMac === matchedDevice.mac || ipOrMac === matchedDevice.ip))
      ),
  };
}
