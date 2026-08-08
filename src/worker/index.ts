import cron from 'node-cron';
import ping from 'ping';
import dns from 'dns/promises';
import { exec } from 'child_process';
import { promisify } from 'util';
import { clickhouse } from '../db/client';
import { initDb } from '../db/init';

const execAsync = promisify(exec);

// ─── Types ───────────────────────────────────────────────────────────────────

type RouterState = {
  id: string;
  ip: string;
  label: string;
  isOnline: boolean;
  outageId: string | null;
};

type RouterRecord = { id: string; ip: string; label: string };

// ─── Router cache (static data — no need to query every 30s) ─────────────────

let cachedRouters: RouterRecord[] | null = null;

async function getRouters(): Promise<RouterRecord[]> {
  if (cachedRouters) return cachedRouters;
  const res = await clickhouse.query({
    query: 'SELECT id, ip, label FROM routers',
    format: 'JSONEachRow',
  });
  cachedRouters = await res.json<RouterRecord>();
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
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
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

async function runPingChecks() {
  console.log('[ping] Running ping checks...');
  const routers = await getRouters();

  if (routers.length === 0) {
    console.log('[ping] No routers found in DB. Skipping.');
    return;
  }

  for (const router of routers) {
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

async function runArpScan() {
  console.log('[arp] Starting ARP scan with arp-scan...');
  try {
    const [entries, knownMacs] = await Promise.all([
      runArpScanBinary(),
      getKnownMacs(),
    ]);
    console.log(`[arp] Found ${entries.length} devices.`);

    for (const { ip, mac } of entries) {
      const isNew = !knownMacs.has(mac);
      const [hostname, vendor] = await Promise.all([
        resolveHostname(ip),
        lookupVendor(mac),
      ]);
      // Rate-limit OUI API: 1 req/s
      await sleep(1100);

      await clickhouse.command({
        query: `INSERT INTO devices (mac, ip, hostname, vendor, label, first_seen, last_seen)
                VALUES (
                  '${esc(mac)}',
                  '${esc(ip)}',
                  '${esc(hostname)}',
                  '${esc(vendor)}',
                  '',
                  now(),
                  now()
                )`,
      });

      if (isNew) {
        const displayName = hostname || vendor || ip;
        await sendAlert(
          `🆕 **New device** on the network!\n**IP**: \`${ip}\`  **MAC**: \`${mac}\`  **Name**: ${displayName}`
        );
        console.log(`[arp] New device detected: ${ip} (${mac}) ${vendor}`);
      }
    }
    console.log(`[arp] Upserted ${entries.length} devices into DB.`);
  } catch (e) {
    console.error('[arp] ARP scan failed:', e);
  }
}

// ─── Per-AP Device Association ────────────────────────────────────────────────
// Scrapes each router admin page to discover which devices are connected to
// which access point. Different firmware have different endpoints.

type ApClient = { mac: string; ip: string; ap_ip: string; ap_label: string };

async function scrapeRouterClients(router: RouterRecord): Promise<ApClient[]> {
  const user = process.env.ROUTER_ADMIN_USER ?? 'admin';
  const pass = process.env.ROUTER_ADMIN_PASS ?? 'admin';
  const base = `http://${router.ip}`;
  const auth = Buffer.from(`${user}:${pass}`).toString('base64');
  const headers = {
    Authorization: `Basic ${auth}`,
    'User-Agent': 'Mozilla/5.0',
  };

  const candidates = [
    // Tenda — common AJAX endpoint
    { url: `${base}/goform/WifiClientList`, extract: tendaClients },
    // TP-Link Archer — common API endpoint
    { url: `${base}/cgi-bin/luci/;stok=/rpc?form=wireless_controller_wl_info`, extract: tplinkClients },
    // D-Link — HNAP endpoint
    { url: `${base}/HNAP1/`, extract: dlinkClients, method: 'POST' as const },
    // Generic: try the stationinfo API used by many OpenWRT-derived firmwares
    { url: `${base}/cgi-bin/api.cgi?cmd=getHostList`, extract: genericJsonClients },
  ];

  for (const { url, extract, method } of candidates) {
    try {
      const res = await fetch(url, {
        method: method ?? 'GET',
        headers,
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const text = await res.text();
      const clients = extract(text, router);
      if (clients.length > 0) {
        console.log(`[ap-scrape] ${router.label}: found ${clients.length} clients via ${url}`);
        return clients;
      }
    } catch {
      // try next endpoint
    }
  }
  return [];
}

function tendaClients(text: string, router: RouterRecord): ApClient[] {
  try {
    const data = JSON.parse(text);
    const list: ApClient[] = [];
    for (const client of (data?.clientList ?? data?.wifiClientList ?? [])) {
      const mac = (client.mac ?? client.MAC ?? '').toLowerCase();
      if (mac) list.push({ mac, ip: client.ip ?? '', ap_ip: router.ip, ap_label: router.label });
    }
    return list;
  } catch { return []; }
}

function tplinkClients(text: string, router: RouterRecord): ApClient[] {
  try {
    const data = JSON.parse(text);
    const list: ApClient[] = [];
    for (const client of (data?.result?.assoc_list ?? [])) {
      const mac = (client.mac ?? '').toLowerCase();
      if (mac) list.push({ mac, ip: client.ip ?? '', ap_ip: router.ip, ap_label: router.label });
    }
    return list;
  } catch { return []; }
}

function dlinkClients(text: string, router: RouterRecord): ApClient[] {
  // D-Link returns XML — extract MAC addresses with regex
  const macs = [...text.matchAll(/<MACAddress>([0-9A-Fa-f:]+)<\/MACAddress>/g)];
  return macs.map(m => ({
    mac: m[1].toLowerCase(),
    ip: '',
    ap_ip: router.ip,
    ap_label: router.label,
  }));
}

function genericJsonClients(text: string, router: RouterRecord): ApClient[] {
  try {
    const data = JSON.parse(text);
    const list: ApClient[] = [];
    for (const client of (data?.hostList ?? data?.clients ?? data?.devices ?? [])) {
      const mac = (client.mac ?? client.macAddr ?? '').toLowerCase();
      if (mac) list.push({ mac, ip: client.ip ?? '', ap_ip: router.ip, ap_label: router.label });
    }
    return list;
  } catch { return []; }
}

async function runApScrape() {
  console.log('[ap-scrape] Checking per-AP client lists...');
  try {
    const routers = await getRouters();
    const allClients: ApClient[] = [];

    for (const router of routers) {
      const clients = await scrapeRouterClients(router);
      allClients.push(...clients);
    }

    if (allClients.length === 0) {
      console.log('[ap-scrape] No clients found — router admin pages may not expose a client API.');
      return;
    }

    // Update devices table with AP association stored in label field
    for (const client of allClients) {
      await clickhouse.command({
        query: `ALTER TABLE devices UPDATE label = '${esc(client.ap_label)}'
                WHERE mac = '${esc(client.mac)}'`,
      });
    }

    console.log(`[ap-scrape] Updated AP association for ${allClients.length} clients.`);
  } catch (e) {
    console.error('[ap-scrape] Failed:', e);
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

    const threshold = parseFloat(process.env.SPEEDTEST_THRESHOLD_MBPS ?? '10');
    if (download < threshold) {
      await sendAlert(
        `⚠️ **Speed Alert**: Download is only **${download.toFixed(1)} Mbps** (threshold: ${threshold} Mbps)`
      );
    }
  } catch (e) {
    console.error('[speed] Speed test failed:', e);
  }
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

  // Pre-load router cache
  await getRouters();

  // Run immediately on start
  await runPingChecks();
  await runArpScan();

  // Ping every 30 seconds
  cron.schedule('*/30 * * * * *', () => { runPingChecks(); });

  // ARP scan every 5 minutes
  cron.schedule('*/5 * * * *', () => { runArpScan(); });

  // Per-AP client scrape every 5 minutes (offset by 1 minute from ARP)
  cron.schedule('1-59/5 * * * *', () => { runApScrape(); });

  // Speed test every 2 hours
  cron.schedule('0 */2 * * *', () => { runSpeedTest(); });

  // First speed test after 30s
  setTimeout(() => runSpeedTest(), 30_000);

  console.log('✅ Worker running. Ping: 30s | ARP: 5min | AP-scrape: 5min | Speed: 2h');
}

startWorker();
