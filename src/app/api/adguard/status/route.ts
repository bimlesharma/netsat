import { NextResponse } from 'next/server';
import { getSetting } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const host = request.headers.get('host') || 'localhost:31420';
  const hostname = host.split(':')[0];

  const adguardUrl = process.env.ADGUARD_URL || 'http://adguardhome:80';
  const adguardUser = (await getSetting('adguard_username')) || process.env.ADGUARD_USERNAME || 'admin';
  const adguardPass = (await getSetting('adguard_password')) || process.env.ADGUARD_PASSWORD || 'admin1089';
  const hostLanIp = (await getSetting('host_lan_ip')) || process.env.HOST_LAN_IP || hostname;

  // External URL for the client's browser to open the AdGuard dashboard
  const clientDashboardUrl = `http://${hostname}:31421`;

  try {
    const auth = Buffer.from(`${adguardUser}:${adguardPass}`).toString('base64');
    const [statusRes, statsRes] = await Promise.all([
      fetch(`${adguardUrl}/control/status`, {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(3000),
      }),
      fetch(`${adguardUrl}/control/stats`, {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(3000),
      }).catch(() => null),
    ]);

    if (!statusRes.ok) {
      return NextResponse.json({
        isOnline: false,
        adguardUrl: clientDashboardUrl,
        dnsHostIp: hostLanIp,
        error: `AdGuard returned HTTP ${statusRes.status}`,
      });
    }

    const status = await statusRes.json();
    const stats = statsRes && statsRes.ok ? await statsRes.json() : null;

    return NextResponse.json({
      isOnline: true,
      version: status.version || 'unknown',
      protectionEnabled: Boolean(status.protection_enabled),
      running: Boolean(status.running),
      adguardUrl: clientDashboardUrl,
      dnsHostIp: hostLanIp,
      stats: stats
        ? {
            numDnsQueries: stats.num_dns_queries || 0,
            numBlockedFiltering: stats.num_blocked_filtering || 0,
            avgProcessingTimeMs: stats.avg_processing_time ? (stats.avg_processing_time * 1000).toFixed(1) : '0',
          }
        : null,
    });
  } catch (error) {
    return NextResponse.json({
      isOnline: false,
      adguardUrl: clientDashboardUrl,
      dnsHostIp: hostLanIp,
      error: error instanceof Error ? error.message : 'AdGuard unreachable',
    });
  }
}
