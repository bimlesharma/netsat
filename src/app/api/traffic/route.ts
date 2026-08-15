import { clickhouse } from '@/db/client';
import { NextResponse } from 'next/server';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '100', 10);
    const domain = searchParams.get('domain');
    const mac = searchParams.get('mac');
    const type = searchParams.get('type');
    const status = searchParams.get('status');

    let query = `
      SELECT
        d.timestamp,
        d.device_mac,
        d.device_ip,
        d.domain,
        d.type,
        d.action,
        dev.hostname,
        dev.vendor,
        dev.label as ap_label
      FROM dns_logs d
      LEFT JOIN (SELECT mac, hostname, vendor, label FROM devices FINAL) dev ON d.device_mac = dev.mac
      WHERE 1=1
    `;

    const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    if (domain) {
      const searchTerm = esc(domain);
      query += ` AND (d.domain ILIKE '%${searchTerm}%' OR dev.hostname ILIKE '%${searchTerm}%' OR d.device_ip ILIKE '%${searchTerm}%')`;
    }
    if (mac && mac !== 'all') query += ` AND d.device_mac = '${esc(mac)}'`;
    if (type && type !== 'all') query += ` AND d.type = '${esc(type)}'`;
    if (status && status !== 'all') {
      if (status === 'blocked') query += ` AND (d.action = 'blocked' OR d.action LIKE 'Filtered%')`;
      if (status === 'allowed') query += ` AND (d.action = 'allowed' OR d.action = 'NotFiltered')`;
    }
    
    query += ` ORDER BY timestamp DESC LIMIT ${limit}`;

    const res = await clickhouse.query({
      query,
      format: 'JSONEachRow',
    });

    const rows = await res.json();
    return NextResponse.json(rows);
  } catch (error) {
    console.error('Failed to fetch traffic logs:', error);
    return NextResponse.json({ error: 'Failed to fetch traffic logs' }, { status: 500 });
  }
}
