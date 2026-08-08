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

  const routersResult = await clickhouse.query({
    query: 'SELECT id, ip, label FROM routers',
    format: 'JSONEachRow',
  });

  const routers = await routersResult.json<{ id: string; ip: string; label: string }>();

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
        query: `
          INSERT INTO ping_logs (id, router_id, timestamp, success, latency_ms)
          VALUES (generateUUIDv4(), '${router.id}', now(), ${success}, ${latency ?? 0})
        `,
      });

      // ── Outage detection ───────────────────────────────────────────────────
      const prev = routerStates.get(router.id);

      if (prev !== undefined) {
        if (prev.isOnline && !isNowOnline) {
          // Transition: UP → DOWN — open a new outage
          const outageId = crypto.randomUUID();
          await clickhouse.command({
            query: `
              INSERT INTO outage_events (id, router_id, started_at, note)
              VALUES ('${outageId}', '${router.id}', now(), '')
            `,
          });
          routerStates.set(router.id, { ...prev, isOnline: false, outageId });
          await sendAlert(`🔴 **${router.label}** (${router.ip}) is **DOWN**`);
          console.log(`[ping] OUTAGE STARTED: ${router.label}`);
        } else if (!prev.isOnline && isNowOnline) {
          // Transition: DOWN → UP — close the outage
          if (prev.outageId) {
            await clickhouse.command({
              query: `
                ALTER TABLE outage_events UPDATE ended_at = now()
                WHERE id = '${prev.outageId}'
              `,
            });
          }
          routerStates.set(router.id, { ...prev, isOnline: true, outageId: null });
          await sendAlert(`🟢 **${router.label}** (${router.ip}) is back **ONLINE**`);
          console.log(`[ping] OUTAGE RESOLVED: ${router.label}`);
        } else {
          routerStates.set(router.id, { ...prev, isOnline: isNowOnline });
        }
      } else {
        // First check — initialise state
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
      // arp-scan output lines: "192.168.0.x\t00:11:22:33:44:55\tVendor"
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

async function runArpScan() {
  console.log('[arp] Starting ARP scan with arp-scan...');
  try {
    const entries = await runArpScanBinary();
    console.log(`[arp] Found ${entries.length} devices.`);

    for (const { ip, mac } of entries) {
      const hostname = await resolveHostname(ip);
      await clickhouse.command({
        query: `
          INSERT INTO devices (mac, ip, hostname, label, first_seen, last_seen)
          VALUES (
            '${mac}',
            '${ip}',
            '${hostname.replace(/'/g, "\\'")}'  ,
            '',
            now(),
            now()
          )
        `,
      });
    }
    console.log(`[arp] Upserted ${entries.length} devices into DB.`);
  } catch (e) {
    console.error('[arp] ARP scan failed:', e);
  }
}

// ─── Speed Test ───────────────────────────────────────────────────────────────

async function runSpeedTest() {
  console.log('[speed] Running speed test...');
  // Skip if speedtest binary not installed (install may have failed)
  try {
    await execAsync('which speedtest', { timeout: 3000 });
  } catch {
    console.log('[speed] speedtest binary not found — skipping. Will retry on next run.');
    return;
  }

  try {
    const { stdout } = await execAsync(
      'speedtest --accept-license --accept-gdpr --format=json',
      { timeout: 120_000 }
    );

    const result = JSON.parse(stdout);

    const download = (result.download?.bandwidth ?? 0) / 125000; // bytes/s → Mbps
    const upload = (result.upload?.bandwidth ?? 0) / 125000;
    const pingMs = result.ping?.latency ?? 0;
    const jitterMs = result.ping?.jitter ?? 0;
    const serverName = (result.server?.name ?? 'Unknown').replace(/'/g, "\\'");

    await clickhouse.command({
      query: `
        INSERT INTO speed_tests (id, timestamp, download_mbps, upload_mbps, ping_ms, jitter_ms, server_name)
        VALUES (generateUUIDv4(), now(), ${download}, ${upload}, ${pingMs}, ${jitterMs}, '${serverName}')
      `,
    });

    console.log(
      `[speed] ↓${download.toFixed(1)} Mbps  ↑${upload.toFixed(1)} Mbps  ping ${pingMs}ms  via ${serverName}`
    );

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

  // Run immediately on start
  await runPingChecks();
  await runArpScan();

  // Ping every 30 seconds
  cron.schedule('*/30 * * * * *', () => {
    runPingChecks();
  });

  // ARP scan every 5 minutes
  cron.schedule('*/5 * * * *', () => {
    runArpScan();
  });

  // Speed test every 2 hours
  cron.schedule('0 */2 * * *', () => {
    runSpeedTest();
  });

  // Run first speed test after 30s so the worker starts quickly
  setTimeout(() => runSpeedTest(), 30_000);

  console.log('✅ Worker running. Ping: 30s | ARP: 5min | Speed: 2h');
}

startWorker();
