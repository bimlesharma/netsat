import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureDbInit();
    const result = await clickhouse.query({
      query: `
        SELECT mac, ip, hostname, vendor, label, download_speed, upload_speed, download_limit, upload_limit, conn_type, first_seen, last_seen
        FROM devices FINAL
        ORDER BY last_seen DESC
      `,
      format: 'JSONEachRow',
    });
    const devices = await result.json();
    return NextResponse.json(devices);
  } catch (error) {
    console.error('Error fetching devices:', error);
    return NextResponse.json({ error: 'Failed to fetch devices' }, { status: 500 });
  }
}
