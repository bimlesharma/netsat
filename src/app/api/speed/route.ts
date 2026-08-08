import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const hours = parseInt(searchParams.get('hours') ?? '168', 10); // default 7 days

  try {
    await ensureDbInit();
    const result = await clickhouse.query({
      query: `
        SELECT
          id,
          timestamp,
          download_mbps,
          upload_mbps,
          ping_ms,
          jitter_ms,
          server_name
        FROM speed_tests
        WHERE timestamp >= now() - INTERVAL ${hours} HOUR
        ORDER BY timestamp ASC
      `,
      format: 'JSONEachRow',
    });
    const data = await result.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching speed tests:', error);
    return NextResponse.json({ error: 'Failed to fetch speed tests' }, { status: 500 });
  }
}
