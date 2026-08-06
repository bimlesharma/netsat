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
            latest.success as is_online,
            latest.latency_ms as latency_ms,
            latest.last_ping as last_seen
        FROM routers r
        LEFT JOIN (
            SELECT 
                router_id,
                argMax(success, timestamp) as success,
                argMax(latency_ms, timestamp) as latency_ms,
                max(timestamp) as last_ping
            FROM ping_logs
            GROUP BY router_id
        ) AS latest ON r.id = latest.router_id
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
