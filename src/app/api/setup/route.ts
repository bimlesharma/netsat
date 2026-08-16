import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';
import { updateSettings, getSettings } from '@/lib/settings';
import { hashPassword } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * GET /api/setup
 * Returns { needsSetup: true } if no routers exist OR no admin password is set.
 */
export async function GET() {
  try {
    await ensureDbInit();

    // Check routers
    const res = await clickhouse.query({
      query: 'SELECT count() as count FROM routers',
      format: 'JSONEachRow',
    });
    const rows = await res.json<{ count: string }>();
    const count = rows.length > 0 ? parseInt(rows[0].count, 10) : 0;
    if (count === 0) return NextResponse.json({ needsSetup: true });

    // Check admin password
    const settings = await getSettings(true);
    const hasAdmin = !!(settings.admin_username && settings.admin_password_hash);
    return NextResponse.json({ needsSetup: !hasAdmin });
  } catch {
    return NextResponse.json({ needsSetup: true });
  }
}

/**
 * POST /api/setup
 * Completes initial setup: saves admin credentials, subnet, routers, and optional settings.
 */
export async function POST(req: Request) {
  try {
    await ensureDbInit();

    const body = await req.json() as {
      admin_username: string;
      admin_password: string;
      subnet: string;
      routers: Array<{ ip: string; label: string; ping_interval_sec?: number }>;
      router_admin_user?: string;
      router_admin_pass?: string;
      discord_webhook_url?: string;
      speedtest_threshold_mbps?: string;
      adguard_username?: string;
      adguard_password?: string;
      timezone?: string;
    };

    const {
      admin_username,
      admin_password,
      subnet,
      routers,
      router_admin_user,
      router_admin_pass,
      discord_webhook_url,
      speedtest_threshold_mbps,
      adguard_username,
      adguard_password,
      timezone,
    } = body;

    if (!admin_username || !admin_password) {
      return NextResponse.json({ error: 'Admin username and password are required' }, { status: 400 });
    }
    if (admin_password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters' }, { status: 400 });
    }
    if (!subnet || !routers || routers.length === 0) {
      return NextResponse.json({ error: 'Subnet and at least one router are required' }, { status: 400 });
    }

    const passwordHash = await hashPassword(admin_password);

    // ── Capture the real client LAN IP automatically ──────────────────────────
    // The browser completing setup IS on the real LAN. Docker's port-mapping
    // preserves the source IP for external connections (via iptables DNAT), so
    // the request headers reveal the actual physical LAN IP — no env var needed.
    let detectedHostLanIp = '';
    const forwarded = req.headers.get('x-forwarded-for');
    const realIp = req.headers.get('x-real-ip');
    let clientIp = forwarded ? forwarded.split(',')[0].trim() : realIp || '';
    if (clientIp.startsWith('::ffff:')) clientIp = clientIp.substring(7);

    // Accept only genuine LAN IPs — exclude Docker bridge 172.16-31.x
    const isGenuineLanIp = (ip: string) =>
      ip.startsWith('192.168.') || ip.startsWith('10.');

    if (clientIp && isGenuineLanIp(clientIp)) {
      detectedHostLanIp = clientIp;
    }

    const settingsToSave: Record<string, string> = {
      subnet,
      subnet_size: '254',
      admin_username,
      admin_password_hash: passwordHash,
    };
    // Persist the detected LAN IP so /api/me and the worker always have it —
    // zero manual configuration required for any user.
    if (detectedHostLanIp) settingsToSave.host_lan_ip = detectedHostLanIp;
    if (router_admin_user) settingsToSave.router_admin_user = router_admin_user;
    if (router_admin_pass) settingsToSave.router_admin_pass = router_admin_pass;
    if (discord_webhook_url) settingsToSave.discord_webhook_url = discord_webhook_url;
    if (speedtest_threshold_mbps) settingsToSave.speedtest_threshold_mbps = speedtest_threshold_mbps;
    if (adguard_username) settingsToSave.adguard_username = adguard_username;
    if (adguard_password) settingsToSave.adguard_password = adguard_password;
    if (timezone) settingsToSave.timezone = timezone;

    await updateSettings(settingsToSave);

    await clickhouse.insert({
      table: 'routers',
      values: routers.map((r) => ({
        ip: r.ip,
        label: r.label,
        admin_user: router_admin_user ?? '',
        admin_pass: router_admin_pass ?? '',
        ping_interval_sec: r.ping_interval_sec ?? 30,
      })),
      format: 'JSONEachRow',
    });

    return NextResponse.json({ success: true, detectedHostLanIp });
  } catch (error) {
    console.error('[setup] Error completing setup:', error);
    return NextResponse.json({ error: 'Setup failed' }, { status: 500 });
  }
}
