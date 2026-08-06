import { clickhouse } from './client';

export async function initDb() {
  console.log('Initializing database schema...');
  
  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS routers (
        id UUID DEFAULT generateUUIDv4(),
        ip String,
        label String,
        created_at DateTime DEFAULT now()
      ) ENGINE = MergeTree()
      ORDER BY id
    `,
  });

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS ping_logs (
        id UUID DEFAULT generateUUIDv4(),
        router_id UUID,
        timestamp DateTime DEFAULT now(),
        success UInt8,
        latency_ms Float32
      ) ENGINE = MergeTree()
      ORDER BY (router_id, timestamp)
    `,
  });

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS outage_events (
        id UUID DEFAULT generateUUIDv4(),
        router_id UUID,
        started_at DateTime,
        ended_at Nullable(DateTime),
        note String
      ) ENGINE = MergeTree()
      ORDER BY (router_id, started_at)
    `,
  });

  // Seed the routers if they don't exist
  const existingRouters = await clickhouse.query({
    query: 'SELECT count() as count FROM routers',
    format: 'JSONEachRow',
  });
  
  const result = await existingRouters.json<{ count: string }>();
  
  if (result.length > 0 && parseInt(result[0].count, 10) === 0) {
    console.log('Seeding initial routers...');
    await clickhouse.command({
      query: `
        INSERT INTO routers (id, ip, label) VALUES
        (generateUUIDv4(), '192.168.0.1', 'Tenda 301 (Main)'),
        (generateUUIDv4(), '192.168.0.2', 'D-Link R15 (AP2)'),
        (generateUUIDv4(), '192.168.0.3', 'TP-Link Archer C50 (AP3)'),
        (generateUUIDv4(), '192.168.0.4', 'TP-Link Archer C20 (AP4)')
      `
    });
  }

  console.log('Database schema initialized.');
}

let isInitialized = false;
let initPromise: Promise<void> | null = null;

export async function ensureDbInit() {
  if (isInitialized) return;
  if (!initPromise) {
    initPromise = initDb().then(() => {
      isInitialized = true;
    }).catch(err => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}
