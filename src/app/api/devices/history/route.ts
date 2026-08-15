import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const res = await clickhouse.query({
      query: `
        SELECT 
          h.timestamp as timestamp, 
          h.mac as mac, 
          h.ip as ip,
          d.hostname as hostname,
          d.vendor as vendor
        FROM device_ip_history h
        LEFT JOIN (
            SELECT mac, anyLast(hostname) as hostname, anyLast(vendor) as vendor
            FROM devices
            GROUP BY mac
        ) d ON h.mac = d.mac
        ORDER BY h.timestamp DESC
        LIMIT 500
      `,
      format: 'JSONEachRow',
    });
    const rows = await res.json();
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Failed to fetch device history:', error);
    return NextResponse.json({ error: 'Failed to fetch device history' }, { status: 500 });
  }
}
