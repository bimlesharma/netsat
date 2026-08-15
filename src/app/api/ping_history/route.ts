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
      SELECT router_id, timestamp, success, latency_ms 
      FROM ping_logs
      WHERE timestamp >= now() - INTERVAL 1 DAY
    `;
    
    if (routerId) {
      // Validate as UUID to prevent SQL injection
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(routerId)) {
        query += ` AND router_id = '${routerId}'`;
      }
    }
    
    query += ` ORDER BY timestamp ASC`;
    
    const logsResult = await clickhouse.query({
      query,
      format: 'JSONEachRow',
    });
    
    const logs = await logsResult.json();
    return NextResponse.json(logs);
  } catch (error) {
    console.error('Error fetching ping history:', error);
    return NextResponse.json({ error: 'Failed to fetch ping history' }, { status: 500 });
  }
}
