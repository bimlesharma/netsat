import { clickhouse } from './client';

export async function initDb() {
  console.log('Initializing database schema...');

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS routers (
        id UUID DEFAULT generateUUIDv4(),
        ip String,
        label String,
        admin_user String DEFAULT '',
        admin_pass String DEFAULT '',
        created_at DateTime DEFAULT now()
      ) ENGINE = MergeTree()
      ORDER BY id
    `,
  });

  // Add credentials columns to existing routers table if not present
  await clickhouse.command({
    query: `ALTER TABLE routers ADD COLUMN IF NOT EXISTS admin_user String DEFAULT ''`,
  }).catch(() => {});
  await clickhouse.command({
    query: `ALTER TABLE routers ADD COLUMN IF NOT EXISTS admin_pass String DEFAULT ''`,
  }).catch(() => {});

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
      TTL timestamp + INTERVAL 90 DAY
    `,
  });

  // Apply TTL to existing ping_logs table in case it was created without TTL
  await clickhouse.command({
    query: `ALTER TABLE ping_logs MODIFY TTL timestamp + INTERVAL 90 DAY`,
  }).catch(() => { /* table may not support this; ignore */ });

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS outage_events (
        id UUID DEFAULT generateUUIDv4(),
        router_id UUID,
        started_at DateTime,
        note String
      ) ENGINE = MergeTree()
      ORDER BY (router_id, started_at)
    `,
  });

  // Separate resolution table — avoids slow async MergeTree mutations
  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS outage_resolutions (
        outage_id UUID,
        ended_at  DateTime
      ) ENGINE = ReplacingMergeTree(ended_at)
      ORDER BY outage_id
    `,
  });

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS devices (
        mac        String,
        ip         String,
        hostname   String,
        vendor     String DEFAULT '',
        label      String,
        first_seen DateTime DEFAULT now(),
        last_seen  DateTime DEFAULT now()
      ) ENGINE = ReplacingMergeTree(last_seen)
      ORDER BY mac
    `,
  });

  // Add columns to existing devices table if not present
  await clickhouse.command({ query: `ALTER TABLE devices ADD COLUMN IF NOT EXISTS vendor String DEFAULT ''` }).catch(() => {});
  await clickhouse.command({ query: `ALTER TABLE devices ADD COLUMN IF NOT EXISTS download_speed String DEFAULT ''` }).catch(() => {});
  await clickhouse.command({ query: `ALTER TABLE devices ADD COLUMN IF NOT EXISTS upload_speed String DEFAULT ''` }).catch(() => {});
  await clickhouse.command({ query: `ALTER TABLE devices ADD COLUMN IF NOT EXISTS download_limit String DEFAULT ''` }).catch(() => {});
  await clickhouse.command({ query: `ALTER TABLE devices ADD COLUMN IF NOT EXISTS upload_limit String DEFAULT ''` }).catch(() => {});
  await clickhouse.command({ query: `ALTER TABLE devices ADD COLUMN IF NOT EXISTS conn_type String DEFAULT ''` }).catch(() => {});

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS speed_tests (
        id            UUID DEFAULT generateUUIDv4(),
        timestamp     DateTime DEFAULT now(),
        download_mbps Float64,
        upload_mbps   Float64,
        ping_ms       Float64,
        jitter_ms     Float64,
        server_name   String
      ) ENGINE = MergeTree()
      ORDER BY timestamp
    `,
  });

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS dns_logs (
        timestamp  DateTime DEFAULT now(),
        device_mac String,
        device_ip  String,
        domain     String,
        type       String,
        action     String
      ) ENGINE = MergeTree()
      ORDER BY timestamp
      TTL timestamp + INTERVAL 30 DAY
    `,
  });

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS device_ip_history (
        timestamp DateTime DEFAULT now(),
        mac       String,
        ip        String
      ) ENGINE = MergeTree()
      ORDER BY (mac, timestamp)
    `,
  });

  await clickhouse.command({
    query: `
      CREATE TABLE IF NOT EXISTS settings (
        key String,
        value String,
        updated_at DateTime DEFAULT now()
      ) ENGINE = ReplacingMergeTree(updated_at)
      ORDER BY key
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
