import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';
import { updateSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

/**
 * GET /api/setup
 * Returns { needsSetup: true } if no routers exist yet (first run),
 * or { needsSetup: false } if already configured.
 */
export async function GET() {
  try {
    await ensureDbInit();
    const res = await clickhouse.query({
      query: 'SELECT count() as count FROM routers',
      format: 'JSONEachRow',
    });
    const rows = await res.json<{ count: string }>();
    const count = rows.length > 0 ? parseInt(rows[0].count, 10) : 0;
    return NextResponse.json({ needsSetup: count === 0 });
  } catch {
    // If DB isn't ready yet, treat as needs setup
    return NextResponse.json({ needsSetup: true });
  }
}

/**
 * POST /api/setup
 * Completes initial setup: saves subnet + routers + optional settings.
 */
export async function POST(req: Request) {
  try {
    await ensureDbInit();

    const body = await req.json() as {
      subnet: string;
      routers: Array<{ ip: string; label: string }>;
      discord_webhook_url?: string;
      adguard_username?: string;
      adguard_password?: string;
      timezone?: string;
    };

    const { subnet, routers, discord_webhook_url, adguard_username, adguard_password, timezone } = body;

    if (!subnet || !routers || routers.length === 0) {
      return NextResponse.json({ error: 'subnet and at least one router are required' }, { status: 400 });
    }

    // Save subnet and optional settings
    const settingsToSave: Record<string, string> = {
      subnet,
      subnet_size: '254',
    };
    if (discord_webhook_url) settingsToSave.discord_webhook_url = discord_webhook_url;
    if (adguard_username) settingsToSave.adguard_username = adguard_username;
    if (adguard_password) settingsToSave.adguard_password = adguard_password;
    if (timezone) settingsToSave.timezone = timezone;

    await updateSettings(settingsToSave);

    // Insert routers
    const values = routers.map((r) => {
      const safeIp = r.ip.replace(/'/g, "''");
      const safeLabel = r.label.replace(/'/g, "''");
      return `(generateUUIDv4(), '${safeIp}', '${safeLabel}', '', '', 30)`;
    });

    await clickhouse.command({
      query: `INSERT INTO routers (id, ip, label, admin_user, admin_pass, ping_interval_sec) VALUES ${values.join(', ')}`,
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('[setup] Error completing setup:', error);
    return NextResponse.json({ error: 'Setup failed' }, { status: 500 });
  }
}
