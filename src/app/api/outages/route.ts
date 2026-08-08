import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const routerId = searchParams.get('router_id');

  try {
    await ensureDbInit();

    // Join with outage_resolutions (INSERT-based — immediately consistent)
    // rather than relying on async MergeTree mutations via ALTER TABLE UPDATE
    let query = `
      SELECT
        o.id,
        o.router_id,
        r.label      AS router_label,
        r.ip         AS router_ip,
        o.started_at,
        res.ended_at AS ended_at,
        o.note,
        dateDiff('second', o.started_at, coalesce(res.ended_at, now())) AS duration_seconds
      FROM outage_events o
      JOIN routers r ON r.id = o.router_id
      LEFT JOIN (
        SELECT outage_id, max(ended_at) AS ended_at
        FROM outage_resolutions FINAL
        GROUP BY outage_id
      ) res ON res.outage_id = o.id
    `;

    if (routerId) {
      query += ` WHERE o.router_id = '${routerId.replace(/'/g, "\\'")}'`;
    }

    query += ` ORDER BY o.started_at DESC LIMIT 200`;

    const result = await clickhouse.query({ query, format: 'JSONEachRow' });
    const data = await result.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching outages:', error);
    return NextResponse.json({ error: 'Failed to fetch outages' }, { status: 500 });
  }
}
