import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const routerId = searchParams.get('router_id');

  try {
    await ensureDbInit();

    let query = `
      SELECT
        o.id,
        o.router_id,
        r.label      AS router_label,
        r.ip         AS router_ip,
        o.started_at,
        o.ended_at,
        o.note,
        dateDiff('second', o.started_at, coalesce(o.ended_at, now())) AS duration_seconds
      FROM outage_events o
      JOIN routers r ON r.id = o.router_id
    `;

    if (routerId) {
      query += ` WHERE o.router_id = '${routerId}'`;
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
