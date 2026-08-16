import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { clickhouse } from '@/db/client';
import { ensureDbInit } from '@/db/init';

export const dynamic = 'force-dynamic';

// ─── WAN IP (cached for 5 min) ───────────────────────────────────────────────
let cachedWanIp = '';
let wanIpFetchedAt = 0;
const WAN_IP_TTL_MS = 5 * 60 * 1000;

async function getWanIp(): Promise<string> {
  if (cachedWanIp && Date.now() - wanIpFetchedAt < WAN_IP_TTL_MS) return cachedWanIp;
  try {
    const res = await fetch('https://api.ipify.org?format=json', {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const data = await res.json() as { ip: string };
      cachedWanIp = data.ip || '';
      wanIpFetchedAt = Date.now();
    }
  } catch {}
  return cachedWanIp;
}

async function getHostLan(): Promise<{ ip: string; mac: string }> {
  const isRealLan = (ip: string) =>
    ip.startsWith('192.168.') || ip.startsWith('10.');

  // ── 1. ClickHouse settings (saved automatically during setup wizard) ─────────
  // This is the primary, zero-config source. When a user on 192.168.0.x completes
  // setup in their browser, the server captures their real LAN IP and persists it.
  try {
    const res = await clickhouse.query({
      query: `SELECT value FROM settings FINAL WHERE key = 'host_lan_ip' LIMIT 1`,
      format: 'JSONEachRow',
    });
    const rows = await res.json<{ value: string }>();
    const ip = rows[0]?.value || '';
    if (ip && isRealLan(ip)) return { ip, mac: '' };
  } catch {}

  // ── 2. HOST_LAN_IP env var (optional manual override) ────────────────────────
  const envIp = process.env.HOST_LAN_IP;
  if (envIp && isRealLan(envIp)) return { ip: envIp, mac: '' };

  // ── 3. .host_ip file (written by worker on startup) ──────────────────────────
  try {
    const filePath = path.join(process.cwd(), '.host_ip');
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf8').trim();
      if (raw) {
        const parsed = JSON.parse(raw) as { ip: string; mac: string };
        if (parsed.ip && isRealLan(parsed.ip)) return parsed;
      }
    }
  } catch {}

  // ── 4. No reliable source — return empty ─────────────────────────────────────
  return { ip: '', mac: '' };
}

export async function GET(request: Request) {
  const forwarded = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  let clientIp = forwarded ? forwarded.split(',')[0].trim() : realIp || '';

  if (clientIp.startsWith('::ffff:')) {
    clientIp = clientIp.substring(7);
  }

  const hostLan = await getHostLan();

  // If accessing from localhost or any Docker bridge subnet (172.16-31.x), use the host's actual LAN IP
  const isLocalAccess =
    !clientIp ||
    clientIp === '127.0.0.1' ||
    clientIp === 'localhost' ||
    clientIp === '::1' ||
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(clientIp);

  if (isLocalAccess) {
    clientIp = hostLan.ip;
  }

  const userAgent = request.headers.get('user-agent') || '';

  // Fetch WAN IP and DB match in parallel
  let matchedDevice: any = null;
  let wanIp = '';

  try {
    [wanIp] = await Promise.all([
      getWanIp(),
      (async () => {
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
          // First time this device is seen — insert with empty label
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
      })(),
    ]);
  } catch (e) {
    console.error('[me] Error:', e);
  }

  return NextResponse.json({
    clientIp,
    wanIp,
    clientMac: matchedDevice?.mac || hostLan.mac,
    isLocalhost: isLocalAccess,
    userAgent,
    matchedDevice,
  });
}
