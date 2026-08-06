import cron from 'node-cron';
import ping from 'ping';
import { clickhouse } from '../db/client';
import { initDb } from '../db/init';

// Optional: send Discord webhook
async function sendAlert(message: string) {
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: message })
    });
  } catch (e) {
    console.error('Failed to send Discord alert:', e);
  }
}

async function runPingChecks() {
  console.log('Running ping checks...');
  
  // Get all routers from DB
  const routersResult = await clickhouse.query({
    query: 'SELECT id, ip, label FROM routers',
    format: 'JSONEachRow',
  });
  
  const routers = await routersResult.json<{ id: string, ip: string, label: string }>();
  
  if (routers.length === 0) {
    console.log('No routers found in DB. Skipping check.');
    return;
  }

  for (const router of routers) {
    try {
      const res = await ping.promise.probe(router.ip, { timeout: 2 });
      
      const latency = typeof res.time === 'number' ? res.time : (typeof res.time === 'string' && res.time !== 'unknown' ? parseFloat(res.time) : null);
      const success = res.alive ? 1 : 0;
      
      await clickhouse.command({
        query: `
          INSERT INTO ping_logs (id, router_id, timestamp, success, latency_ms)
          VALUES (generateUUIDv4(), '${router.id}', now(), ${success}, ${latency !== null ? latency : 0})
        `
      });

      console.log(`Pinged ${router.label} (${router.ip}): ${res.alive ? 'UP' : 'DOWN'} (${latency}ms)`);
      
    } catch (error) {
      console.error(`Failed to ping ${router.label}:`, error);
    }
  }
}

async function startWorker() {
  console.log('Starting Network Monitor Worker...');
  
  // Wait for ClickHouse to be ready
  let ready = false;
  while (!ready) {
    try {
      await clickhouse.query({ query: 'SELECT 1' });
      ready = true;
    } catch (e) {
      console.log('ClickHouse not ready, waiting 2s...');
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  
  // Initialize DB schema
  await initDb();
  
  // Run immediately once
  await runPingChecks();
  
  // Schedule every 30 seconds
  cron.schedule('*/30 * * * * *', () => {
    runPingChecks();
  });
}

startWorker();
