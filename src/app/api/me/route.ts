import { NextResponse } from 'next/server';
import os from 'os';
import fs from 'fs';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

function getHostLan(): { ip: string; mac: string } {
  // 1. Check if worker stored the host machine's interface
  try {
    const paths = ['/app/.host_ip', '.host_ip', '/tmp/.host_ip'];
    for (const p of paths) {
      if (fs.existsSync(p)) {
        const raw = fs.readFileSync(p, 'utf8').trim();
        if (raw) return JSON.parse(raw);
      }
    }
  } catch {}

  // 2. Inspect container network interfaces
  const ifaces = os.networkInterfaces();
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (
        addr.family === 'IPv4' &&
        !addr.internal &&
        (addr.address.startsWith('192.168.') || addr.address.startsWith('10.') || /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(addr.address))
      ) {
        return { ip: addr.address, mac: addr.mac.toLowerCase() };
      }
    }
  }

  // 3. No reliable LAN IP found from container
  return { ip: '', mac: '' };
}

export async function GET(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  let clientIp = forwarded ? forwarded.split(',')[0].trim() : realIp || '';

  if (clientIp.startsWith('::ffff:')) {
    clientIp = clientIp.substring(7);
  }

  const hostLan = getHostLan();

  // If accessing from localhost or Docker bridge, use the host's actual LAN IP
  const isLocalAccess =
    !clientIp ||
    clientIp === '127.0.0.1' ||
    clientIp === 'localhost' ||
    clientIp === '::1' ||
    clientIp.startsWith('172.17.') ||
    clientIp.startsWith('172.18.') ||
    clientIp.startsWith('172.19.');

  if (isLocalAccess) {
    clientIp = hostLan.ip;
  }

  const userAgent = request.headers.get('user-agent') || '';

  let matchedDevice: any = null;
  try {
    await ensureDbInit();
    const result = await clickhouse.query({
      query: `SELECT mac, ip, hostname, vendor, label, first_seen, last_seen
              FROM devices FINAL
              WHERE ip = '${clientIp.replace(/'/g, "\\'")}' OR mac = '${hostLan.mac}'
              LIMIT 1`,
      format: 'JSONEachRow',
    });
    const rows = await result.json<any[]>();
    if (rows.length > 0) {
      matchedDevice = rows[0];
    } else if (hostLan.ip) {
      // First time this device is seen — insert with empty label (will be assigned by AP scraper)
      matchedDevice = {
        mac: hostLan.mac,
        ip: hostLan.ip,
        hostname: 'Native Workstation',
        vendor: 'Current Device / Host',
        label: '',
        first_seen: new Date().toISOString(),
        last_seen: new Date().toISOString(),
      };
      await clickhouse.command({
        query: `INSERT INTO devices (mac, ip, hostname, vendor, label, first_seen, last_seen)
                VALUES ('${hostLan.mac}', '${hostLan.ip}', 'Native Workstation', 'Current Device / Host', '', now(), now())`,
      });
    }
  } catch (e) {
    console.error('[me] Error matching device:', e);
  }

  return NextResponse.json({
    clientIp,
    clientMac: matchedDevice?.mac || hostLan.mac,
    isLocalhost: isLocalAccess,
    userAgent,
    matchedDevice,
  });
}
