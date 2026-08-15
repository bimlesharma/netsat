import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureDbInit();
    const routersResult = await clickhouse.query({
      query: `
        SELECT
            r.id,
            r.ip,
            r.label,
            r.admin_user,
            r.admin_pass,
            r.ping_interval_sec,
            latest.success     AS is_online,
            latest.latency_ms  AS latency_ms,
            latest.last_ping   AS last_seen,
            uptime.uptime_24h  AS uptime_24h
        FROM routers r
        LEFT JOIN (
            SELECT
                router_id,
                argMax(success, timestamp)   AS success,
                argMax(latency_ms, timestamp) AS latency_ms,
                max(timestamp)               AS last_ping
            FROM ping_logs
            GROUP BY router_id
        ) AS latest ON r.id = latest.router_id
        LEFT JOIN (
            SELECT
                router_id,
                round(countIf(success = 1) * 100.0 / count(), 1) AS uptime_24h
            FROM ping_logs
            WHERE timestamp >= now() - INTERVAL 24 HOUR
            GROUP BY router_id
        ) AS uptime ON r.id = uptime.router_id
      `,
      format: 'JSONEachRow',
    });
    const routers = await routersResult.json();
    return NextResponse.json(routers);
  } catch (error) {
    console.error('Error fetching routers:', error);
    return NextResponse.json({ error: 'Failed to fetch routers' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { ip, label, admin_user = '', admin_pass = '', ping_interval_sec = 30 } = await req.json();
    if (!ip || !label) {
      return NextResponse.json({ error: 'IP and label are required' }, { status: 400 });
    }
    await ensureDbInit();
    // basic escape
    const safeIp = ip.replace(/'/g, "''");
    const safeLabel = label.replace(/'/g, "''");
    const safeAdminUser = admin_user.replace(/'/g, "''");
    const safeAdminPass = admin_pass.replace(/'/g, "''");
    
    await clickhouse.command({
      query: `INSERT INTO routers (id, ip, label, admin_user, admin_pass, ping_interval_sec) VALUES (generateUUIDv4(), '${safeIp}', '${safeLabel}', '${safeAdminUser}', '${safeAdminPass}', ${Number(ping_interval_sec) || 30})`
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error adding router:', error);
    return NextResponse.json({ error: 'Failed to add router' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const ip = searchParams.get('ip');
    
    if (!ip || ip === '192.168.0.1') {
      return NextResponse.json({ error: 'Invalid or protected IP' }, { status: 400 });
    }
    
    await ensureDbInit();
    const safeIp = ip.replace(/'/g, "''");
    
    // Note: Mutating MergeTree using ALTER TABLE DELETE
    await clickhouse.command({
      query: `ALTER TABLE routers DELETE WHERE ip = '${safeIp}'`
    });
    
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error removing router:', error);
    return NextResponse.json({ error: 'Failed to remove router' }, { status: 500 });
  }
}
