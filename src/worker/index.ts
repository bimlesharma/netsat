import fs from 'fs';
import os from 'os';
import cron from 'node-cron';
import ping from 'ping';
import dns from 'dns/promises';
import { exec } from 'child_process';
import { promisify } from 'util';
import * as http from 'http';
import { clickhouse } from '../db/client';
import { initDb } from '../db/init';
import { getSetting } from '../lib/settings';
import crypto from 'crypto';

const execAsync = promisify(exec);

// ─── Types ───────────────────────────────────────────────────────────────────

type RouterState = {
  id: string;
  ip: string;
  label: string;
  isOnline: boolean;
  outageId: string | null;
};

type RouterRecord = { id: string; ip: string; label: string; admin_user?: string; admin_pass?: string; ping_interval_sec: number };

// ─── Router cache (refreshed every 5 min to pick up label changes) ────────────

let cachedRouters: RouterRecord[] | null = null;
let cachedRoutersAt = 0;
const ROUTER_CACHE_TTL_MS = 15 * 1000; // 15 seconds

async function getRouters(): Promise<RouterRecord[]> {
  if (cachedRouters && Date.now() - cachedRoutersAt < ROUTER_CACHE_TTL_MS) return cachedRouters;
  const res = await clickhouse.query({
    query: 'SELECT id, ip, label, admin_user, admin_pass, ping_interval_sec FROM routers',
    format: 'JSONEachRow',
  });
  const rows = await res.json<any>();
  cachedRouters = rows.map((r: any) => ({ ...r, ping_interval_sec: r.ping_interval_sec || 30 }));
  cachedRoutersAt = Date.now();
  console.log(`[cache] Loaded ${cachedRouters.length} routers.`);
  return cachedRouters;
}

// ─── SQL helpers ─────────────────────────────────────────────────────────────

/** Escape a string value for safe embedding in a ClickHouse SQL string literal */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

// ─── Alerts ──────────────────────────────────────────────────────────────────

async function sendAlert(message: string) {
  const webhookUrl = await getSetting('discord_webhook_url');
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: message }),
    });
  } catch (e) {
    console.error('Failed to send Discord alert:', e);
  }
}

// ─── Ping / Uptime Check ─────────────────────────────────────────────────────

const routerStates = new Map<string, RouterState>();
const lastPingTime = new Map<string, number>();

async function runPingChecks() {
  const routers = await getRouters();

  if (routers.length === 0) {
    return;
  }

  const now = Date.now();
  for (const router of routers) {
    const intervalMs = (router.ping_interval_sec || 30) * 1000;
    const lastPing = lastPingTime.get(router.id) || 0;
    if (now - lastPing < intervalMs - 500) { // 500ms leeway
      continue;
    }
    lastPingTime.set(router.id, now);

    try {
      const res = await ping.promise.probe(router.ip, { timeout: 2 });
      const latency =
        typeof res.time === 'number'
          ? res.time
          : typeof res.time === 'string' && res.time !== 'unknown'
          ? parseFloat(res.time)
          : null;
      const isNowOnline = res.alive;
      const success = isNowOnline ? 1 : 0;

      await clickhouse.command({
        query: `INSERT INTO ping_logs (router_id, timestamp, success, latency_ms)
                VALUES ('${router.id}', now(), ${success}, ${latency ?? 0})`,
      });

      // ── Outage detection ───────────────────────────────────────────────────
      const prev = routerStates.get(router.id);

      if (prev !== undefined) {
        if (prev.isOnline && !isNowOnline) {
          // UP → DOWN — open a new outage
          const outageId = crypto.randomUUID();
          await clickhouse.command({
            query: `INSERT INTO outage_events (id, router_id, started_at, note)
                    VALUES ('${outageId}', '${router.id}', now(), '')`,
          });
          routerStates.set(router.id, { ...prev, isOnline: false, outageId });
          await sendAlert(`🔴 **${router.label}** (${router.ip}) is **DOWN**`);
          console.log(`[ping] OUTAGE STARTED: ${router.label}`);
        } else if (!prev.isOnline && isNowOnline) {
          // DOWN → UP — resolve the outage via resolution table (no async mutation)
          if (prev.outageId) {
            await clickhouse.command({
              query: `INSERT INTO outage_resolutions (outage_id, ended_at)
                      VALUES ('${prev.outageId}', now())`,
            });
          }
          routerStates.set(router.id, { ...prev, isOnline: true, outageId: null });
          await sendAlert(`🟢 **${router.label}** (${router.ip}) is back **ONLINE**`);
          console.log(`[ping] OUTAGE RESOLVED: ${router.label}`);
        } else {
          routerStates.set(router.id, { ...prev, isOnline: isNowOnline });
        }
      } else {
        routerStates.set(router.id, {
          id: router.id,
          ip: router.ip,
          label: router.label,
          isOnline: isNowOnline,
          outageId: null,
        });
      }

      console.log(
        `[ping] ${router.label} (${router.ip}): ${isNowOnline ? 'UP' : 'DOWN'} (${latency ?? '?'}ms)`
      );
    } catch (error) {
      console.error(`[ping] Failed to check ${router.label}:`, error);
    }
  }
}

// ─── MAC Vendor (OUI) Lookup ─────────────────────────────────────────────────

const ouiCache = new Map<string, string>();

async function lookupVendor(mac: string): Promise<string> {
  const prefix = mac.substring(0, 8).toUpperCase(); // e.g. "AA:BB:CC"
  if (ouiCache.has(prefix)) return ouiCache.get(prefix)!;

  try {
    // Use macvendors.com free API (1 req/s limit — we rate-limit below)
    const res = await fetch(`https://api.macvendors.com/${encodeURIComponent(prefix)}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (res.ok) {
      const vendor = (await res.text()).trim().substring(0, 64);
      ouiCache.set(prefix, vendor);
      return vendor;
    }
  } catch {
    // no-op — vendor stays empty
  }
  ouiCache.set(prefix, '');
  return '';
}

/** Sleep for ms milliseconds */
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ─── ARP Scanner / Device Discovery ─────────────────────────────────────────

interface ArpEntry {
  ip: string;
  mac: string;
}

async function resolveHostname(ip: string): Promise<string> {
  try {
    const result = await dns.reverse(ip);
    return result[0] ?? '';
  } catch {
    return '';
  }
}

/** Run arp-scan -l and parse output into {ip, mac} pairs */
async function runArpScanBinary(): Promise<ArpEntry[]> {
  try {
    const { stdout } = await execAsync('arp-scan -l --retry=2 --timeout=500', { timeout: 60_000 });
    const entries: ArpEntry[] = [];
    for (const line of stdout.split('\n')) {
      const match = line.match(/^(\d+\.\d+\.\d+\.\d+)\s+([0-9a-fA-F:]{17})/);
      if (match) {
        entries.push({ ip: match[1], mac: match[2].toLowerCase() });
      }
    }
    return entries;
  } catch (e) {
    console.error('[arp] arp-scan failed:', e);
    return [];
  }
}

/** Get set of known MACs from DB for new-device detection */
async function getKnownMacs(): Promise<Set<string>> {
  try {
    const res = await clickhouse.query({
      query: 'SELECT DISTINCT mac FROM devices FINAL',
      format: 'JSONEachRow',
    });
    const rows = await res.json<{ mac: string }>();
    return new Set(rows.map(r => r.mac));
  } catch {
    return new Set();
  }
}

function getHostInterfaces(): ArpEntry[] {
  const ifaces = os.networkInterfaces();
  const list: ArpEntry[] = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue;
    // Ignore Docker virtual bridge interfaces AND the container's own eth0/docker bridge IPs.
    // Docker bridge networks are typically on 172.16–31.x — those are NOT real LAN hosts.
    if (
      name.startsWith('br-') ||
      name.startsWith('docker') ||
      name.startsWith('veth') ||
      name.startsWith('tailscale')
    ) continue;

    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;

      // Accept only genuine residential LAN ranges: 192.168.x.x and 10.x.x.x
      // Explicitly EXCLUDE 172.16-31.x — that entire block is used by Docker bridge networks
      // and will never be a real physical LAN device on a home/office network.
      const isLan =
        addr.address.startsWith('192.168.') ||
        addr.address.startsWith('10.');

      if (isLan) {
        list.push({ ip: addr.address, mac: addr.mac.toLowerCase() });
      }
    }
  }
  return list;
}

async function upsertDevice(
  mac: string, 
  ip: string, 
  providedHostname: string = '', 
  isHost: boolean = false,
  extra?: { downSpeed: string; upSpeed: string; downLimit: string; upLimit: string; connType: string }
) {
  if (!mac || !ip) return;
  mac = mac.toLowerCase();
  const [vendorRes, existingRes, resolvedHostname] = await Promise.all([
    isHost ? 'Native Host (Current Device)' : lookupVendor(mac),
    clickhouse.query({
      query: `SELECT ip, label, hostname FROM devices FINAL WHERE mac = '${esc(mac)}' LIMIT 1`,
      format: 'JSONEachRow',
    }).then(r => r.json<{ ip: string; label: string; hostname: string }>()),
    providedHostname ? providedHostname : isHost ? (os.hostname() || 'Native Device') : resolveHostname(ip)
  ]);

  const existing = existingRes.length > 0 ? existingRes[0] : null;
  const existingIp = existing?.ip || '';
  const existingLabel = existing?.label || '';
  const existingHostname = existing?.hostname || '';
  const vendor = isHost ? vendorRes : existing ? vendorRes || '' : vendorRes;

  if (existingIp && existingIp !== ip) {
    console.log(`[discovery] IP changed for ${mac}: ${existingIp} -> ${ip}`);
    await clickhouse.command({
      query: `INSERT INTO device_ip_history (timestamp, mac, ip) VALUES (now(), '${esc(mac)}', '${esc(ip)}')`
    }).catch(() => {});
  } else if (!existing) {
    // New device first time seen
    await clickhouse.command({
      query: `INSERT INTO device_ip_history (timestamp, mac, ip) VALUES (now(), '${esc(mac)}', '${esc(ip)}')`
    }).catch(() => {});
  }

  const finalHostname = resolvedHostname || existingHostname || (isHost ? (os.hostname() || 'Native Workstation') : '');

  await clickhouse.insert({
    table: 'devices',
    values: [{
      mac,
      ip,
      hostname: finalHostname,
      vendor,
      label: existingLabel,
      download_speed: extra?.downSpeed || '',
      upload_speed: extra?.upSpeed || '',
      download_limit: extra?.downLimit || '',
      upload_limit: extra?.upLimit || '',
      conn_type: extra?.connType || ''
    }],
    format: 'JSONEachRow'
  });

  deviceIpToMac.set(ip, mac);
  
  if (!existing) {
    const displayName = finalHostname || vendor || ip;
    await sendAlert(`🆕 **New device** detected!\n**IP**: \`${ip}\`  **MAC**: \`${mac}\`  **Name**: ${displayName}`);
    console.log(`[discovery] New device detected: ${ip} (${mac}) ${vendor}`);
  }

  return !existing;
}

async function runArpScan() {
  console.log('[arp] Starting ARP scan with arp-scan...');
  try {
    // Priority: DB settings (saved during setup wizard) > env var > interface detection.
    // The DB value is set automatically when the user completes setup — zero config needed.
    const isRealLan = (ip: string) => ip.startsWith('192.168.') || ip.startsWith('10.');
    let knownHostIp = '';
    try {
      const savedIp = await getSetting('host_lan_ip');
      if (savedIp && isRealLan(savedIp)) knownHostIp = savedIp;
    } catch {}
    if (!knownHostIp) {
      const envIp = process.env.HOST_LAN_IP;
      if (envIp && isRealLan(envIp)) knownHostIp = envIp;
    }

    let hostIfaces = getHostInterfaces();
    if (knownHostIp) {
      const envEntry: ArpEntry = { ip: knownHostIp, mac: hostIfaces[0]?.mac || '' };
      hostIfaces = [envEntry, ...hostIfaces.filter(h => h.ip !== knownHostIp)];
    }
    if (hostIfaces.length > 0) {
      try { fs.writeFileSync('/app/.host_ip', JSON.stringify(hostIfaces[0])); } catch {}
    }


    const [scannedEntries, knownMacs] = await Promise.all([
      runArpScanBinary(),
      getKnownMacs(),
    ]);

    // Merge host interface so native machine is always present in device list
    const entries = [...hostIfaces, ...scannedEntries.filter(s => !hostIfaces.some(h => h.mac === s.mac))];
    console.log(`[arp] Found ${entries.length} devices (including ${hostIfaces.length} host interfaces).`);

    for (const { ip, mac } of entries) {
      deviceIpToMac.set(ip, mac);
      await upsertDevice(mac, ip, '', hostIfaces.some(h => h.mac === mac));
    }
    console.log(`[arp] Upserted ${entries.length} devices into DB.`);
  } catch (e) {
    console.error('[arp] ARP scan failed:', e);
  }
}

// ─── Tenda DHCP Scraper (Primary Discovery) ───────────────────────────────────

async function runTendaDiscovery() {
  console.log('[tenda] Fetching network DHCP state from Main Router...');
  const routers = await getRouters();
  // Use the first LAN router in the DB as the Tenda discovery target.
  // This avoids hardcoding any specific IP.
  const main = routers.find(r =>
    r.ip.startsWith('192.168.') || r.ip.startsWith('10.') || /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(r.ip)
  );
  if (!main) {
    console.log('[tenda] No LAN router found in DB — skipping Tenda discovery.');
    return;
  }
  const user = main.admin_user || (await getSetting('router_admin_user')) || 'admin';
  const pass = main.admin_pass || (await getSetting('router_admin_pass')) || 'admin';
  
  try {
    const base = `http://${main.ip}`;
    
    // Step 1: Get challenge token
    const tokenRes = await fetch(`${base}/goform/getstok`, { signal: AbortSignal.timeout(5000) });
    const tokenData = await tokenRes.json() as { random?: string };
    const token = tokenData.random || '';

    // Step 2: Compute hash: MD5( Base64(password) + token )
    const b64Pass = Buffer.from(pass).toString('base64');
    const hash = crypto.createHash('md5').update(b64Pass + token).digest('hex');

    // Step 3: Login
    const loginRes = await fetch(`${base}/login/Auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0' },
      body: `password=${encodeURIComponent(hash)}`,
      signal: AbortSignal.timeout(6000),
      redirect: 'manual',
    });
    const cookie = loginRes.headers.get('set-cookie') ?? '';
    console.log(`[tenda] Login status: ${loginRes.status}, Cookie: ${cookie}`);
    const sessionCookie = cookie.split(';')[0];
    if (!sessionCookie && loginRes.status !== 200) return;
    
    let clients: any[] = [];
    const timestamp = Date.now();
    for (const path of [`/goform/getQos?random=${timestamp}&modules=localhost,onlineList,blackList,macFilter`, '/goform/DhcpList']) {
      try {
        const cookieOpt = sessionCookie ? `-b "${sessionCookie}"` : '';
        const cmd = `curl -s ${cookieOpt} "${base}${path}"`;
        const { stdout } = await execAsync(cmd, { timeout: 5000 });
        if (stdout && !stdout.includes('login.html')) {
          const parsed = JSON.parse(stdout);
          const list = parsed.onlineList ?? parsed.dhcpList ?? parsed.clientList ?? [];
          if (list.length > 0) {
            clients = list;
            break;
          }
        }
      } catch (e) {
        // Try next path
      }
    }
    
    if (clients.length > 0) {
      console.log(`[tenda] Found ${clients.length} devices from DHCP list.`);
      const hostIfaces = getHostInterfaces();
      for (const c of clients) {
        const mac = (c.qosListMac ?? c.mac ?? c.MAC ?? c.macAddr ?? '').toLowerCase();
        const ip = c.qosListIP ?? c.ip ?? '';
        const hostname = c.qosListRemark || c.qosListHostname || c.hostname || c.hostName || c.devName || '';
        
        const extra = {
          downSpeed: c.qosListDownSpeed || '',
          upSpeed: c.qosListUpSpeed || '',
          downLimit: c.qosListDownLimit || '',
          upLimit: c.qosListUpLimit || '',
          connType: c.qosListConnectType || c.connType || ''
        };

        if (mac && ip) {
          const isHost = hostIfaces.some(h => h.mac === mac);
          await upsertDevice(mac, ip, hostname, isHost, extra);
          if (!isHost) await sleep(1100); // Rate limit OUI lookups
        }
      }
    } else {
      console.log('[tenda] DHCP list empty or endpoint not found.');
    }
  } catch (e) {
    console.error('[tenda] Scrape failed:', e);
  }
}


// ─── Speed Test ───────────────────────────────────────────────────────────────

async function runSpeedTest() {
  console.log('[speed] Running speed test...');
  try {
    await execAsync('which speedtest', { timeout: 3000 });
  } catch {
    console.log('[speed] speedtest binary not found — skipping.');
    return;
  }

  try {
    const { stdout } = await execAsync(
      'speedtest --accept-license --accept-gdpr --format=json',
      { timeout: 120_000 }
    );
    let result: any = null;
    for (const line of stdout.trim().split('\n')) {
      try {
        const parsed = JSON.parse(line.trim());
        if (parsed.type === 'result' || parsed.download) {
          result = parsed;
          break;
        }
      } catch {
        // ignore non-json line
      }
    }
    if (!result) {
      result = JSON.parse(stdout.trim());
    }

    const download = (result.download?.bandwidth ?? 0) / 125000;
    const upload = (result.upload?.bandwidth ?? 0) / 125000;
    const pingMs = result.ping?.latency ?? 0;
    const jitterMs = result.ping?.jitter ?? 0;
    const serverName = esc(result.server?.name ?? 'Unknown');

    await clickhouse.command({
      query: `INSERT INTO speed_tests (timestamp, download_mbps, upload_mbps, ping_ms, jitter_ms, server_name)
              VALUES (now(), ${download}, ${upload}, ${pingMs}, ${jitterMs}, '${serverName}')`,
    });

    console.log(`[speed] ↓${download.toFixed(1)} Mbps  ↑${upload.toFixed(1)} Mbps  ping ${pingMs}ms`);

    const thresholdStr = await getSetting('speedtest_threshold_mbps');
    const threshold = parseFloat(thresholdStr || '10');
    if (download < threshold) {
      await sendAlert(
        `⚠️ **Speed Alert**: Download is only **${download.toFixed(1)} Mbps** (threshold: ${threshold} Mbps)`
      );
    }
  } catch (e) {
    console.error('[speed] Speed test failed:', e);
  }
}

// ─── DNS Interceptor ──────────────────────────────────────────────────────────

const deviceIpToMac = new Map<string, string>();

async function loadDeviceCache() {
  try {
    const res = await clickhouse.query({ query: 'SELECT mac, ip FROM devices FINAL', format: 'JSONEachRow' });
    const rows = await res.json<{mac: string, ip: string}>();
    for (const row of rows) {
      if (row.ip && row.mac) deviceIpToMac.set(row.ip, row.mac);
    }
    console.log(`[cache] Loaded ${deviceIpToMac.size} device IP mappings.`);
  } catch (e) {
    console.error('[cache] Failed to load device cache:', e);
  }
}

// ─── AdGuard Home Integration ────────────────────────────────────────────────

async function updateAdguardDNS() {
  const adguardUser = (await getSetting('adguard_username')) || process.env.ADGUARD_USERNAME || 'admin';
  const adguardPass = (await getSetting('adguard_password')) || process.env.ADGUARD_PASSWORD || 'admin1089';
  if (!adguardUser || !adguardPass) return;

  // Find the genuine host LAN IP (from DB settings, env, or interfaces)
  let hostIp = '';
  try {
    const savedIp = await getSetting('host_lan_ip');
    if (savedIp && (savedIp.startsWith('192.168.') || savedIp.startsWith('10.'))) {
      hostIp = savedIp;
    }
  } catch {}

  if (!hostIp) {
    const envIp = process.env.HOST_LAN_IP;
    if (envIp && (envIp.startsWith('192.168.') || envIp.startsWith('10.'))) {
      hostIp = envIp;
    }
  }

  if (!hostIp) {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name] || []) {
        if (iface.family === 'IPv4' && !iface.internal) {
          if (iface.address.startsWith('192.168.') || iface.address.startsWith('10.')) {
            hostIp = iface.address;
            break;
          }
        }
      }
      if (hostIp) break;
    }
  }
  if (!hostIp) return;


  const domain = 'netsat.local';
  const target = hostIp;

  const adguardUrl = process.env.ADGUARD_URL || 'http://adguardhome:80';

  try {
    const auth = Buffer.from(`${adguardUser}:${adguardPass}`).toString('base64');
    const res = await fetch(`${adguardUrl}/control/rewrite/list`, {
      headers: { 'Authorization': `Basic ${auth}` }
    });
    if (!res.ok) return;
    let existingRewrites: any[] = [];
    const data = await res.json() as any;
    if (Array.isArray(data)) { existingRewrites = data; }
    else if (data && Array.isArray(data.rewrites)) { existingRewrites = data.rewrites; }
    
    const existing = existingRewrites.find((r: any) => r.domain === domain);
    
    if (existing && existing.answer === target) {
      return; // Already correct
    }
    
    if (existing) {
      await fetch(`${adguardUrl}/control/rewrite/delete`, {
        method: 'POST',
        headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(existing)
      });
    }

    await fetch(`${adguardUrl}/control/rewrite/add`, {
      method: 'POST',
      headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, answer: target })
    });
    console.log(`[adguard] Updated rewrite rule: ${domain} -> ${target}`);
  } catch (e) {
    console.error('[adguard] Failed to update DNS rewrite:', e);
  }
}

let lastLogTime = new Date(0);

async function syncAdguardLogs() {
  const adguardUser = (await getSetting('adguard_username')) || process.env.ADGUARD_USERNAME || 'admin';
  const adguardPass = (await getSetting('adguard_password')) || process.env.ADGUARD_PASSWORD || 'admin1089';
  if (!adguardUser || !adguardPass) return;

  const adguardUrl = process.env.ADGUARD_URL || 'http://adguardhome:80';

  try {
    const auth = Buffer.from(`${adguardUser}:${adguardPass}`).toString('base64');
    const res = await fetch(`${adguardUrl}/control/querylog?limit=1000`, {
      headers: { 'Authorization': `Basic ${auth}` }
    });
    if (!res.ok) return;
    const data = await res.json() as any;
    
    const logs = data.data || [];
    if (logs.length === 0) return;

    // Logs are newest first
    const newLogs = logs.filter((log: any) => new Date(log.time).getTime() > lastLogTime.getTime());
    if (newLogs.length === 0) return;

    // Update lastLogTime with the newest entry we process
    lastLogTime = new Date(newLogs[0].time);

    // Prepare insert query
    const rows = newLogs.map((log: any) => {
      // Convert '2026-08-08T14:00:00.000Z' to ClickHouse DateTime '2026-08-08 14:00:00'
      const timestamp = new Date(log.time).toISOString().replace('T', ' ').substring(0, 19);
      const ip = log.client || '';
      const domain = log.question?.name || '';
      const typeStr = log.question?.type || 'UNKNOWN';
      const action = log.reason || 'allowed';
      const mac = deviceIpToMac.get(ip) || '';
      return `('${timestamp}', '${esc(mac)}', '${esc(ip)}', '${esc(domain)}', '${esc(typeStr)}', '${esc(action)}')`;
    });

    if (rows.length > 0) {
      for (let i = 0; i < rows.length; i += 100) {
        const chunk = rows.slice(i, i + 100);
        await clickhouse.command({
          query: `INSERT INTO dns_logs (timestamp, device_mac, device_ip, domain, type, action) VALUES ${chunk.join(', ')}`
        });
      }
      console.log(`[adguard-logs] Synced ${rows.length} new DNS logs to ClickHouse.`);
    }
  } catch (e) {
    console.error('[adguard-logs] Failed to sync logs:', e);
  }
}

// ─── Local API Server for On-Demand Scanning ────────────────────────────────
function initLocalApiServer() {
  const server = http.createServer(async (req, res) => {
    if (req.method === 'POST' && req.url === '/api/scan') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.write(JSON.stringify({ status: 'scanning' }));
      res.end();
      // Run synchronously, but don't block response
      await runTendaDiscovery();
      await runArpScan();
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });

  server.listen(3001, '0.0.0.0', () => {
    console.log('[api] Local API server listening on port 3001');
  });
}

// ─── Boot ─────────────────────────────────────────────────────────────────────

async function startWorker() {
  console.log('🚀 Starting Network Monitor Worker...');

  // Wait for ClickHouse
  let ready = false;
  while (!ready) {
    try {
      await clickhouse.query({ query: 'SELECT 1' });
      ready = true;
    } catch {
      console.log('[boot] ClickHouse not ready, waiting 2s...');
      await new Promise((r) => setTimeout(r, 2000));
    }
  }

  await initDb();

  // Pre-load caches
  await getRouters();
  await loadDeviceCache();

  // Update AdGuard Home DNS on boot and sync logs
  updateAdguardDNS();
  syncAdguardLogs();
  cron.schedule('*/1 * * * *', () => { 
    updateAdguardDNS(); 
    syncAdguardLogs();
  });
  initLocalApiServer();

  // Run immediately on start
  await runPingChecks();
  await runArpScan();

  // Ping dispatcher runs every 2 seconds to check intervals
  cron.schedule('*/2 * * * * *', () => { runPingChecks(); });

  // ARP scan every 5 minutes
  cron.schedule('*/5 * * * *', () => { runArpScan(); });


  // Speed test every 2 hours
  cron.schedule('0 */2 * * *', () => { runSpeedTest(); });

  // First speed test after 30s
  setTimeout(() => runSpeedTest(), 30_000);

  // Tenda Discovery every 2 minutes, and once immediately
  setTimeout(() => runTendaDiscovery(), 5000);
  cron.schedule('*/2 * * * *', () => { runTendaDiscovery(); });

  console.log('✅ Worker running. Ping: 30s | Tenda: 2m | ARP: 5min | AP-scrape: 5min | Speed: 2h');
}

startWorker();
