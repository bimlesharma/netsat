import { NextResponse } from 'next/server';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

function esc(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/**
 * POST /api/devices/assign
 * Body: { mac: string, routerIp?: string, label: string }
 */
export async function POST(request: Request) {
  try {
    const { mac, routerIp, label } = await request.json();
    if (!mac) {
      return NextResponse.json({ error: 'Missing mac address' }, { status: 400 });
    }

    const assignedLabel = label || routerIp || '';

    await ensureDbInit();
    await clickhouse.command({
      query: `ALTER TABLE devices UPDATE label = '${esc(assignedLabel)}'
              WHERE mac = '${esc(mac.toLowerCase())}'`,
    });

    console.log(`[devices] Assigned MAC ${mac} to AP "${assignedLabel}"`);
    return NextResponse.json({ success: true, mac, label: assignedLabel, routerIp });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error('[devices] Failed to assign device AP:', msg);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
